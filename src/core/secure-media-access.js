// Firebase Storage download URLs include bearer tokens. Render Storage images through the
// authenticated SDK instead, so the bucket's registered-account rules apply to every read.
const STORAGE_HOST = 'firebasestorage.googleapis.com';
const activeObjectUrls = new WeakMap();
const pendingImages = new WeakMap();
const requestedSources = new WeakMap();

function isFirebaseStorageUrl(value) {
  try {
    const url = new URL(value, document.baseURI);
    return url.hostname === STORAGE_HOST && url.pathname.includes('/o/');
  } catch (_) { return false; }
}

export async function readSecureStorageBlob(raw, maxBytes = 32 * 1024 * 1024) {
  const storage = window.__gatherFirebaseStorage || window.firebase?.storage?.();
  const ref = storage?.refFromURL(raw);
  if (!ref || typeof ref.getBlob !== 'function') throw new Error('authenticated media reader unavailable');
  return ref.getBlob(maxBytes);
}

function installSecureMediaFetch(target) {
  if (!target || typeof target.fetch !== 'function' || target.fetch.__gatherSecureMediaWrapped) return;
  const baseFetch = target.fetch.bind(target);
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
  const setSecureSource = function setSecureSource(value) {
    const raw = String(value || '');
    if (!isFirebaseStorageUrl(raw)) { nativeSet.call(this, value); return; }
    requestedSources.set(this, raw);
    nativeSet.call(this, '');
    readSecureStorageBlob(raw).then(blob => {
      if (requestedSources.get(this) !== raw) return;
      const previous = activeObjectUrls.get(this);
      if (previous) URL.revokeObjectURL(previous);
      const objectUrl = URL.createObjectURL(blob);
      activeObjectUrls.set(this, objectUrl);
      nativeSet.call(this, objectUrl);
    }).catch(error => {
      if (requestedSources.get(this) === raw) nativeSet.call(this, '');
      console.warn('[secure-media] authenticated image read failed', error?.code || error?.message || error);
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
    const blob = await readSecureStorageBlob(raw);
    if (pendingImages.get(image) !== raw || !image.isConnected || image.getAttribute('src') !== raw) return;
    const objectUrl = URL.createObjectURL(blob);
    const previousObjectUrl = activeObjectUrls.get(image);
    if (previousObjectUrl) URL.revokeObjectURL(previousObjectUrl);
    activeObjectUrls.set(image, objectUrl);
    image.setAttribute('src', objectUrl);
    pendingImages.delete(image);
  } catch (error) {
    // Keep a broken image placeholder instead of leaving a bearer URL in the DOM or retrying it
    // anonymously. The account gate and Storage rules remain the access boundary.
    if (pendingImages.get(image) === raw) {
      image.removeAttribute('src');
      pendingImages.delete(image);
    }
    console.warn('[secure-media] authenticated image read failed', error?.code || error?.message || error);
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
    root.querySelectorAll?.('img').forEach(image => {
      const objectUrl = activeObjectUrls.get(image);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      activeObjectUrls.delete(image);
    });
  };
}
