import { getIdTokenSafe } from './app-auth.js';

// Firebase Storage download URLs include bearer tokens. Fetch Storage assets using the signed-in
// user's Firebase ID token (`Authorization: Firebase <token>`) against the tokenless media URL so
// registered-account Storage rules apply to every read, without requiring `ref.getBlob()` (which
// @firebase/storage-compat does not implement).
const STORAGE_HOST = 'firebasestorage.googleapis.com';
const MAX_CACHED_OBJECT_URLS = 160;
const MAX_FAILED_MEDIA_CACHE = 400;
const MAX_CONCURRENT_READS = 8;
const FAILED_403_COOLDOWN_MS = 20_000;
const FAILED_404_COOLDOWN_MS = 300_000;
const activeObjectUrls = new WeakMap();
const requestedSources = new WeakMap();
const failedSources = new WeakMap();
const pendingImages = new WeakMap();
const objectUrlCache = new Map();
const failedMediaCache = new Map();
const inflightBlobs = new Map();
const readWaiters = [];
let activeReads = 0;
let cachedAuthUid = '';
let rawFetchRef = null;
let inflightTokenRefresh = null;
let lastTokenRefreshAt = 0;
const TOKEN_REFRESH_COOLDOWN_MS = 10_000;

function getRawFetch() {
  if (rawFetchRef) return rawFetchRef;
  if (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function') {
    return globalThis.fetch.bind(globalThis);
  }
  return null;
}

export function isFirebaseStorageUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (raw.startsWith('gs://')) return raw.length > 5;
  try {
    const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : 'https://localhost/';
    const url = new URL(raw, base);
    return url.hostname === STORAGE_HOST && url.pathname.includes('/o/');
  } catch (_) { return false; }
}

/**
 * Strip any legacy bearer `token=` query param and return the canonical `?alt=media` endpoint.
 * Supports both `https://firebasestorage.googleapis.com/v0/b/.../o/...` and `gs://bucket/path`.
 */
export function toAuthenticatedStorageMediaUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('gs://')) {
    const rest = raw.slice(5).replace(/^\/+/, '');
    const slash = rest.indexOf('/');
    if (slash <= 0 || slash === rest.length - 1) return '';
    const bucket = rest.slice(0, slash);
    const objectPath = rest.slice(slash + 1).split('/').map(encodeURIComponent).join('%2F');
    return `https://${STORAGE_HOST}/v0/b/${encodeURIComponent(bucket)}/o/${objectPath}?alt=media`;
  }
  try {
    const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : 'https://localhost/';
    const url = new URL(raw, base);
    if (url.hostname !== STORAGE_HOST || !url.pathname.includes('/o/')) return '';
    url.searchParams.delete('token');
    url.searchParams.set('alt', 'media');
    return url.toString();
  } catch (_) {
    return '';
  }
}

async function resolveAuthToken(forceRefresh = false) {
  if (forceRefresh) {
    if (inflightTokenRefresh) return inflightTokenRefresh;
    if (Date.now() - lastTokenRefreshAt < TOKEN_REFRESH_COOLDOWN_MS) {
      return resolveAuthToken(false);
    }
    inflightTokenRefresh = (async () => {
      try {
        const currentUser = globalThis.firebase?.auth?.()?.currentUser;
        if (currentUser && typeof currentUser.getIdToken === 'function') {
          const token = await currentUser.getIdToken(true);
          lastTokenRefreshAt = Date.now();
          if (token) return token;
        }
      } catch (_) {}
      return '';
    })();
    try {
      return await inflightTokenRefresh;
    } finally {
      inflightTokenRefresh = null;
    }
  }
  try {
    const currentUser = globalThis.firebase?.auth?.()?.currentUser;
    if (currentUser && typeof currentUser.getIdToken === 'function') {
      const token = await currentUser.getIdToken(false);
      if (token) return token;
    }
  } catch (_) {}
  return (await getIdTokenSafe()) || '';
}

function rememberObjectUrl(mediaUrl, blob) {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return '';
  const existing = objectUrlCache.get(mediaUrl);
  if (existing) {
    objectUrlCache.delete(mediaUrl);
    objectUrlCache.set(mediaUrl, existing);
    return existing;
  }
  const objectUrl = URL.createObjectURL(blob);
  objectUrlCache.set(mediaUrl, objectUrl);
  while (objectUrlCache.size > MAX_CACHED_OBJECT_URLS) {
    const oldestKey = objectUrlCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = objectUrlCache.get(oldestKey);
    objectUrlCache.delete(oldestKey);
    try { if (oldestUrl) URL.revokeObjectURL(oldestUrl); } catch (_) {}
  }
  return objectUrl;
}

async function withReadSlot(taskFn) {
  if (activeReads >= MAX_CONCURRENT_READS) {
    await new Promise(resolve => readWaiters.push(resolve));
  }
  activeReads += 1;
  try {
    return await taskFn();
  } finally {
    activeReads = Math.max(0, activeReads - 1);
    const next = readWaiters.shift();
    if (next) next();
  }
}

export async function readSecureStorageBlob(raw, maxBytes = 32 * 1024 * 1024) {
  const mediaUrl = toAuthenticatedStorageMediaUrl(raw);
  if (!mediaUrl) throw new Error('invalid storage media url');
  const existing = inflightBlobs.get(mediaUrl);
  if (existing) return existing;

  const task = withReadSlot(async () => {
    const fetchFn = getRawFetch();
    if (!fetchFn) throw new Error('fetch unavailable');
    let token = await resolveAuthToken(false);
    if (!token) throw new Error('authenticated media reader unavailable');
    let response = await fetchFn(mediaUrl, {
      method: 'GET',
      headers: { Authorization: `Firebase ${token}` }
    });
    if (response.status === 401) {
      const refreshed = await resolveAuthToken(true);
      if (refreshed && refreshed !== token) {
        token = refreshed;
        response = await fetchFn(mediaUrl, {
          method: 'GET',
          headers: { Authorization: `Firebase ${token}` }
        });
      }
    }
    if (!response.ok) {
      const err = new Error(`storage read failed (${response.status})`);
      err.status = response.status;
      throw err;
    }
    const contentLength = Number(response.headers?.get?.('content-length') || 0);
    if (maxBytes > 0 && contentLength > maxBytes) {
      throw new Error(`storage object exceeds maxBytes (${contentLength} > ${maxBytes})`);
    }
    const blob = await response.blob();
    if (maxBytes > 0 && blob?.size > maxBytes) {
      throw new Error(`storage blob exceeds maxBytes (${blob.size} > ${maxBytes})`);
    }
    return blob;
  });

  inflightBlobs.set(mediaUrl, task);
  try {
    return await task;
  } finally {
    if (inflightBlobs.get(mediaUrl) === task) inflightBlobs.delete(mediaUrl);
  }
}

function syncAuthFailureScope() {
  const currentUid = String(globalThis.firebase?.auth?.()?.currentUser?.uid || '');
  if (currentUid !== cachedAuthUid) {
    cachedAuthUid = currentUid;
    failedMediaCache.clear();
  }
}

function rememberFailedMedia(mediaUrl, status, message) {
  const cooldownMs = status === 403 ? FAILED_403_COOLDOWN_MS : FAILED_404_COOLDOWN_MS;
  failedMediaCache.delete(mediaUrl);
  failedMediaCache.set(mediaUrl, { status, message, expiresAt: Date.now() + cooldownMs });
  while (failedMediaCache.size > MAX_FAILED_MEDIA_CACHE) {
    const oldestKey = failedMediaCache.keys().next().value;
    if (oldestKey === undefined) break;
    failedMediaCache.delete(oldestKey);
  }
}

export async function resolveCachedObjectUrl(raw) {
  const mediaUrl = toAuthenticatedStorageMediaUrl(raw);
  if (!mediaUrl) throw new Error('invalid storage media url');
  syncAuthFailureScope();
  const cached = objectUrlCache.get(mediaUrl);
  if (cached) {
    objectUrlCache.delete(mediaUrl);
    objectUrlCache.set(mediaUrl, cached);
    return cached;
  }
  const failed = failedMediaCache.get(mediaUrl);
  if (failed) {
    if (failed.expiresAt > Date.now()) {
      const err = new Error(failed.message);
      err.status = failed.status;
      err.silent = true;
      throw err;
    }
    failedMediaCache.delete(mediaUrl);
  }
  try {
    const blob = await readSecureStorageBlob(mediaUrl);
    return rememberObjectUrl(mediaUrl, blob);
  } catch (error) {
    const status = Number(error?.status || 0);
    if (status === 403 || status === 404 || status === 410) {
      rememberFailedMedia(mediaUrl, status, error?.message || `storage read failed (${status})`);
    }
    throw error;
  }
}

function installSecureMediaFetch(target) {
  if (!target || typeof target.fetch !== 'function' || target.fetch.__gatherSecureMediaWrapped) return;
  const baseFetch = target.fetch.bind(target);
  if (!rawFetchRef) rawFetchRef = baseFetch;
  const wrapped = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url;
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    if (!url || !isFirebaseStorageUrl(url) || !['GET', 'HEAD'].includes(method)) return baseFetch(input, init);
    const blob = await readSecureStorageBlob(url);
    const headers = new Headers({ 'Content-Type': blob.type || 'application/octet-stream', 'Content-Length': String(blob.size) });
    return new Response(method === 'HEAD' ? null : blob, { status: 200, headers });
  };
  wrapped.__gatherSecureMediaWrapped = true;
  target.fetch = wrapped;
}

function installSecureImageSource(target) {
  const prototype = target?.HTMLImageElement?.prototype;
  const descriptor = prototype && Object.getOwnPropertyDescriptor(prototype, 'src');
  if (!descriptor?.get || !descriptor?.set || descriptor.set.__gatherSecureMediaWrapped) return;
  const nativeSet = descriptor.set;
  const nativeSetAttribute = prototype.setAttribute;
  const nativeRemoveAttribute = prototype.removeAttribute;
  const setSecureSource = function setSecureSource(value) {
    const raw = String(value || '');
    if (!isFirebaseStorageUrl(raw)) {
      requestedSources.delete(this);
      failedSources.delete(this);
      nativeSet.call(this, value);
      return;
    }
    const mediaUrl = toAuthenticatedStorageMediaUrl(raw);
    const cached = mediaUrl ? objectUrlCache.get(mediaUrl) : '';
    if (cached) {
      requestedSources.delete(this);
      failedSources.delete(this);
      activeObjectUrls.set(this, cached);
      nativeSet.call(this, cached);
      return;
    }
    if (failedSources.get(this) === raw || requestedSources.get(this) === raw) return;
    failedSources.delete(this);
    requestedSources.set(this, raw);
    // Remove `src` while fetching instead of assigning `''`: setting `src=""` resolves to the
    // HTML document URL and fires an immediate `error` event that makes MediaThumb unmount the
    // <img> before the authenticated Storage fetch finishes.
    nativeRemoveAttribute.call(this, 'src');
    resolveCachedObjectUrl(raw).then(objectUrl => {
      if (requestedSources.get(this) !== raw) return;
      requestedSources.delete(this);
      failedSources.delete(this);
      activeObjectUrls.set(this, objectUrl);
      nativeSet.call(this, objectUrl);
    }).catch(error => {
      if (requestedSources.get(this) === raw) {
        requestedSources.delete(this);
        failedSources.set(this, raw);
        nativeRemoveAttribute.call(this, 'src');
        try { this.dispatchEvent(new Event('error')); } catch (_) {}
      }
      if (!error?.silent) {
        console.warn('[secure-media] authenticated image read failed', error?.code || error?.message || error);
      }
    });
  };
  setSecureSource.__gatherSecureMediaWrapped = true;
  Object.defineProperty(prototype, 'src', { ...descriptor, set: setSecureSource });
  prototype.setAttribute = function setAttribute(name, value) {
    if (String(name).toLowerCase() === 'src' && isFirebaseStorageUrl(String(value || ''))) {
      this.src = String(value);
      return;
    }
    return nativeSetAttribute.call(this, name, value);
  };
}

async function secureImage(image) {
  const raw = image.getAttribute('src');
  if (!raw || !isFirebaseStorageUrl(raw) || pendingImages.get(image) === raw) return;
  pendingImages.set(image, raw);
  try {
    image.src = raw;
  } finally {
    if (pendingImages.get(image) === raw) pendingImages.delete(image);
  }
}

export function installSecureMediaAccess(root = document) {
  if (typeof window === 'undefined' || !window.MutationObserver || root.__gatherSecureMediaObserver) return () => {};
  installSecureMediaFetch(window);
  installSecureImageSource(window);
  window.__gatherReadSecureMediaBlob = readSecureStorageBlob;
  const scan = node => {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === 'IMG') void secureImage(node);
    node.querySelectorAll?.('img').forEach(image => void secureImage(image));
  };
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes' && record.target.tagName === 'IMG') void secureImage(record.target);
      else record.addedNodes.forEach(scan);
    }
  });
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  root.__gatherSecureMediaObserver = observer;
  scan(root.documentElement || root);
  return () => {
    observer.disconnect();
    delete root.__gatherSecureMediaObserver;
    for (const url of objectUrlCache.values()) {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }
    objectUrlCache.clear();
  };
}

// Test-only reset.
export function __resetSecureMediaForTests(customFetch = null) {
  rawFetchRef = customFetch;
  inflightTokenRefresh = null;
  lastTokenRefreshAt = 0;
  cachedAuthUid = '';
  activeReads = 0;
  readWaiters.length = 0;
  failedMediaCache.clear();
  inflightBlobs.clear();
  for (const url of objectUrlCache.values()) {
    try { if (typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(url); } catch (_) {}
  }
  objectUrlCache.clear();
}
