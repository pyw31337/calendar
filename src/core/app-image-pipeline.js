import { withTimeout, getConfirmedMeetings } from './app-domain-helpers.js';
import {
  buildMetadataTags as buildPhotoMetadataTags,
  parseNominatimLocation
} from './photo-metadata-tags.js';
import { reverseGeocodeCoords } from './app-place-search.js';
import { firebaseConfig, ensureFirebaseStorageReady, checkFirebaseStorageHealth, writeCollectionDocumentWithFallback, fetchMessageRest } from './app-firebase-data.js';
import { uploadBlobWithWatchdog, retryMediaTask, getAdaptiveMediaUploadConcurrency, getTokenlessStorageUrl } from './app-media-upload.js';
import { stampCompressedIntake, intakeFromCompressed, markFileIntakeSource } from './upload-intake.js';
import { CHAT_THUMB_MAX_EDGE, CHAT_THUMB_QUALITY, SMALL_THUMB_MAX_EDGE, SMALL_THUMB_QUALITY } from './image-variants.js';
import { showUndoableToast } from './undo-toast.js';
import { canonicalPhotoAssetKey } from './photo-asset.js';

// Same live-getter pattern as chat-file-attachments.js's own getLiveFirebaseStorage -- reads the
// global __setFirebaseDb-adjacent Storage instance set by app-firebase-data.js, rather than a
// one-time snapshot, so it reflects the SDK actually connecting after this module first evaluates.
function getLiveFirebaseStorage() {
  try {
    if (typeof window !== 'undefined' && window.__gatherFirebaseStorage) return window.__gatherFirebaseStorage;
  } catch (_) {}
  try {
    if (typeof firebase !== 'undefined' && typeof firebase.storage === 'function') return firebase.storage();
  } catch (_) {}
  return null;
}

// Same live-getter pattern as chat-file-attachments.js's own getLiveFirestore -- window.
// __gatherFirebaseDb is the real, live-updated global (set by __setFirebaseDb in
// app-firebase-data.js); window.GATHER_APP_FIREBASE_DATA is never assigned anywhere in this
// codebase and would always read back null.
function getLiveFirestore() {
  try {
    if (typeof window !== 'undefined' && window.__gatherFirebaseDb) return window.__gatherFirebaseDb;
  } catch (_) {}
  return null;
}

const GATHER_APP_CHAT_DATA = window.GATHER_APP_CHAT_DATA || {};

// HEIC/HEIF (the default photo format on iPhone) has no native decode support in canvas/Image()
// on any browser except some Safari versions -- a raw .heic/.heif file (e.g. picked via the
// Files app, which unlike Safari's usual photo picker doesn't auto-convert to JPEG on select)
// fails outright everywhere else. heic2any is a WASM-based client-side HEIC->JPEG converter;
// it's ~1.3MB so it's loaded lazily, only the first time an actual HEIC/HEIF file shows up.
// Bounds any promise that might otherwise hang forever (a stalled network request that never
// fires error/complete, a CDN script tag whose load/error events never trigger on a flaky
// mobile connection) so a single stuck operation can't freeze the whole upload/processing
// flow indefinitely -- without this, callers awaiting it never reach their finally block, so a
// submit button or progress overlay would stay stuck on-screen with no way to recover.

let heicToLoadPromise = null;
// heic-to bundles a current libheif build (1.22.2 as of writing) inside a single self-contained
// file -- no separate .wasm fetch, it spins up its decoder as an inline Worker built from a
// string embedded in this same file. heic2any (below) is kept only as a second-chance fallback:
// it hasn't been updated since 2023, and its own Emscripten build has been unreliable on some
// mobile browsers in the wild for reasons that never surface a clear error (it's caught and
// collapsed into one generic failure), which is exactly the profile of this bug report.
const HEIC_TO_CDN_URLS = Array.isArray(GATHER_APP_CHAT_DATA.HEIC_TO_CDN_URLS) ? GATHER_APP_CHAT_DATA.HEIC_TO_CDN_URLS : [
  'https://cdn.jsdelivr.net/npm/heic-to@1.5.2/dist/heic-to.js',
  'https://unpkg.com/heic-to@1.5.2/dist/heic-to.js'
];
function loadHeicTo(timeoutMs = 15000) {
  if (heicToLoadPromise) return heicToLoadPromise;
  heicToLoadPromise = (async () => {
    let lastErr = null;
    for (const src of HEIC_TO_CDN_URLS) {
      try {
        const mod = await withTimeout(import(/* @vite-ignore */ src), timeoutMs, `heic-to import timed out: ${src}`);
        if (mod && typeof mod.heicTo === 'function') return mod.heicTo;
        lastErr = new Error('heic-to module missing heicTo export');
      } catch (err) {
        lastErr = err;
      }
    }
    heicToLoadPromise = null; // allow retrying on a later file instead of caching the failure forever
    throw lastErr || new Error('heic-to failed to load from all CDNs');
  })();
  return heicToLoadPromise;
}

let heic2anyLoadPromise = null;
// Two independent CDNs -- some mobile carrier/corporate networks block one but not the other,
// and a single hardcoded host with no fallback turns any CDN hiccup into a hard HEIC failure.
const HEIC2ANY_CDN_URLS = Array.isArray(GATHER_APP_CHAT_DATA.HEIC2ANY_CDN_URLS) ? GATHER_APP_CHAT_DATA.HEIC2ANY_CDN_URLS : [
  'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js',
  'https://unpkg.com/heic2any@0.0.4/dist/heic2any.min.js'
];
function loadScriptOnce(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`script load timed out: ${src}`));
    }, timeoutMs);
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      resolve();
    };
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      reject(new Error(`script failed to load: ${src}`));
    };
    document.head.appendChild(script);
  });
}
function loadHeic2any(timeoutMs = 15000) {
  if (window.heic2any) return Promise.resolve(window.heic2any);
  if (heic2anyLoadPromise) return heic2anyLoadPromise;
  heic2anyLoadPromise = (async () => {
    let lastErr = null;
    for (const src of HEIC2ANY_CDN_URLS) {
      try {
        await loadScriptOnce(src, timeoutMs);
        if (window.heic2any) return window.heic2any;
        lastErr = new Error('heic2any failed to initialize');
      } catch (err) {
        lastErr = err;
      }
    }
    heic2anyLoadPromise = null; // allow retrying on a later file instead of caching the failure forever
    throw lastErr || new Error('heic2any failed to load from all CDNs');
  })();
  return heic2anyLoadPromise;
}

async function sniffImageFormat(file) {
  if (!file || typeof file.slice !== 'function') return null;
  try {
    const buf = await file.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { mime: 'image/jpeg', ext: 'jpg', kind: 'jpeg' };
    }
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return { mime: 'image/png', ext: 'png', kind: 'png' };
    }
    if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return { mime: 'image/gif', ext: 'gif', kind: 'gif' };
    }
    if (bytes.length >= 12
      && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
      return { mime: 'image/webp', ext: 'webp', kind: 'webp' };
    }
    // ISO BMFF brands: HEIC/HEIF/AVIF often arrive from messengers with a .png/.jpg name.
    if (bytes.length >= 12) {
      const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
      if (brand === 'heic' || brand === 'heif' || brand === 'mif1' || brand === 'msf1') {
        return { mime: 'image/heic', ext: 'heic', kind: 'heic' };
      }
      if (brand === 'avif' || brand === 'avis') {
        return { mime: 'image/avif', ext: 'avif', kind: 'avif' };
      }
    }
  } catch (_) { /* ignore sniff failures */ }
  return null;
}

function withCorrectedImageFile(file, sniff) {
  if (!file || !sniff?.mime) return file;
  const currentType = String(file.type || '').toLowerCase();
  if (currentType === sniff.mime) return file;
  const rawName = String(file.name || 'image').trim() || 'image';
  const base = rawName.includes('.') ? rawName.replace(/\.[^.]+$/, '') : rawName;
  const nextName = `${base}.${sniff.ext}`;
  try {
    if (typeof File === 'function') {
      return new File([file], nextName, { type: sniff.mime, lastModified: file.lastModified || Date.now() });
    }
  } catch (_) { /* fall through to Blob */ }
  const blob = file.slice ? file.slice(0, file.size, sniff.mime) : new Blob([file], { type: sniff.mime });
  try { blob.name = nextName; } catch (_) { /* Blob.name is read-only in some engines */ }
  return blob;
}

function isHeicFile(file) {
  const type = (file.type || '').toLowerCase();
  if (type === 'image/heic' || type === 'image/heif' || type === 'image/heic-sequence' || type === 'image/heif-sequence') return true;
  // file.type is often empty for HEIC on browsers/OSes with no MIME association registered,
  // so also fall back to the extension.
  const name = (file.name || '').toLowerCase();
  return name.endsWith('.heic') || name.endsWith('.heif');
}

// Google Photos and the iOS/macOS share sheet occasionally expose an otherwise normal JPEG
// with an empty MIME type.  MIME alone therefore makes a multiple-selection look as though the
// later photos disappeared before compression even started.  Keep the allowlist explicit (no
// video/document catch-all), but let a recognised filename participate in the same pipeline.
const IMAGE_UPLOAD_FILE_EXTENSION = /\.(?:avif|bmp|gif|heic|heif|jpe?g|png|webp)$/i;
function isImageUploadFile(file) {
  if (!file) return false;
  return /^image\//i.test(String(file.type || ''))
    || isHeicFile(file)
    || IMAGE_UPLOAD_FILE_EXTENSION.test(String(file.name || ''));
}

// Wraps Image() decoding with a timeout so one stuck/malformed file can't hang a whole batch
// indefinitely (the caller is otherwise waiting on onload/onerror, which some browsers never
// fire for certain corrupt inputs).
function loadImageElement(objectUrl, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(Object.assign(new Error('IMAGE_DECODE_TIMEOUT'), { code: 'IMAGE_DECODE_TIMEOUT' }));
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      reject(Object.assign(new Error('IMAGE_DECODE_FAILED'), { code: 'IMAGE_DECODE_FAILED' }));
    };
    img.src = objectUrl;
  });
}

// Exposed so compressImageToDataUrls (still in app-main.js, U7b scope) can force a fresh load
// attempt when the actual HEIC conversion call fails after a successful module load (as opposed
// to loadHeicTo/loadHeic2any's own internal reset, which only covers a load failure) -- same
// "don't cache a transient failure forever" reasoning as those functions' own resets.
function resetHeicToLoader() {
  heicToLoadPromise = null;
}
function resetHeic2anyLoader() {
  heic2anyLoadPromise = null;
  window.heic2any = null;
}

// A filename, MIME type, size, and EXIF fields are useful diagnostics, but none of them is a
// safe duplicate key on its own: a user can rename a photo, a messenger can rewrite its MIME,
// and two different frames can share every EXIF value.  Keep that descriptor for traceability,
// then use a SHA-256 of the original bytes as the actual identity.  This intentionally happens
// before any resize/re-encode, so the same original is recognised even when a browser would
// produce slightly different compressed JPEG bytes on a later upload.
function imageFingerprintFallback(file, metadata, sniffed) {
  const name = String(file?.name || '').trim().toLowerCase();
  const type = String(sniffed?.mime || file?.type || '').trim().toLowerCase();
  const capturedAt = String(metadata?.capturedAt || '').trim();
  const device = String(metadata?.device || '').trim().toLowerCase();
  const coordinates = Number.isFinite(Number(metadata?.latitude)) && Number.isFinite(Number(metadata?.longitude))
    ? `${Number(metadata.latitude).toFixed(6)},${Number(metadata.longitude).toFixed(6)}`
    : '';
  return [name, type, Number(file?.size) || 0, Number(file?.lastModified) || 0, capturedAt, device, coordinates].join('|');
}

async function buildImageFingerprint(file, metadata, sniffed) {
  const fallback = imageFingerprintFallback(file, metadata, sniffed);
  try {
    if (file?.arrayBuffer && globalThis.crypto?.subtle?.digest) {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (hex) return { value: `sha256:${hex}`, strength: 'content', fallback };
    }
  } catch (error) {
    // A file can disappear while an iOS share sheet is closing.  The descriptor fallback still
    // prevents an immediate identical retry from being uploaded twice; never fail a valid photo
    // merely because the optional fingerprint read lost its source handle.
    console.warn('Image fingerprint digest unavailable; using descriptor fallback.', error);
  }
  return { value: `descriptor:${fallback}`, strength: 'descriptor', fallback };
}

async function compressImageToDataUrls(file) {
  // Messengers often rewrite the bytes (JPEG/HEIC) while keeping a .png name or a wrong MIME.
  // Sniff the header so decode/encode follow the real format instead of the filename.
  const sniffed = await sniffImageFormat(file).catch(() => null);
  const workingFile = withCorrectedImageFile(file, sniffed) || file;
  let sourceBlob = workingFile;
  const metadata = await extractPhotoMetadata(workingFile).catch(() => null);
  const imageFingerprint = await buildImageFingerprint(workingFile, metadata, sniffed);
  let img = null;
  const treatAsHeic = isHeicFile(workingFile) || sniffed?.kind === 'heic';

  if (treatAsHeic) {
    // Try every native decode path the platform might offer before falling back to a CDN
    // library. Different engines expose HEIC support through different APIs -- some Chrome
    // builds decode via createImageBitmap using the OS's own HEIF codec without supporting
    // <img> for the same file, while Safari typically supports both. Trying both costs nothing
    // on browsers that support neither: createImageBitmap rejects immediately for an
    // undecodable blob, and <img> reports onerror almost instantly (no network wait, the file
    // is already a local blob). This also sidesteps heic2any's bundled libheif (last published
    // 2020) failing to parse newer HDR/gain-map HEIC variants some iPhones now produce, which
    // the platform's own decoder often still handles fine -- and avoids the ~1.3MB CDN fetch
    // entirely on capable browsers.
    if (typeof createImageBitmap === 'function') {
      try {
        img = await withTimeout(createImageBitmap(workingFile), 6000, 'createImageBitmap timed out');
      } catch (err) {
        img = null;
      }
    }
    if (!img) {
      const probeUrl = URL.createObjectURL(workingFile);
      try {
        img = await loadImageElement(probeUrl, 6000);
      } catch (err) {
        img = null;
      } finally {
        URL.revokeObjectURL(probeUrl);
      }
    }

    if (!img) {
      let converted = null;
      let lastErr = null;

      // Primary: heic-to, a self-contained, actively-maintained current-libheif build. Try it
      // twice -- the first conversion call right after the decoder's Worker spins up can
      // transiently fail in some browsers, and one retry recovers most of those.
      for (let attempt = 0; attempt < 2 && !converted; attempt++) {
        try {
          const heicTo = await loadHeicTo();
          converted = await withTimeout(
            heicTo({ blob: workingFile, type: 'image/jpeg', quality: 0.85 }),
            45000,
            'HEIC conversion timed out'
          );
        } catch (err) {
          lastErr = err;
          resetHeicToLoader(); // force a fresh load attempt on retry, not a cached failure
        }
      }

      // Fallback: heic2any, an older/differently-built decoder kept only as a second opinion in
      // case heic-to's specific CDN or Worker/WASM path is the one having trouble on a given
      // device -- a genuinely different implementation succeeding where the first one failed is
      // exactly the case this is here for.
      if (!converted) {
        for (let attempt = 0; attempt < 2 && !converted; attempt++) {
          try {
            const heic2any = await loadHeic2any();
            // A 24MP+ HEIC on a slower mobile device can genuinely take a while to decode, but
            // must not be allowed to hang forever -- bound it generously (45s) rather than leave
            // the attach flow stuck with no way to recover.
            converted = await withTimeout(
              heic2any({ blob: workingFile, toType: 'image/jpeg', quality: 0.85 }),
              45000,
              'HEIC conversion timed out'
            );
          } catch (err) {
            lastErr = err;
            resetHeic2anyLoader(); // force a fresh load attempt on retry, not a cached failure
          }
        }
      }

      if (!converted) {
        throw Object.assign(new Error('HEIC 이미지를 변환하지 못했습니다.'), { code: 'HEIC_CONVERT_FAILED', fileName: workingFile.name || file.name, cause: lastErr });
      }
      sourceBlob = Array.isArray(converted) ? converted[0] : converted;
    }
  }

  if (!img) {
    // Prefer createImageBitmap for ordinary images too -- some mobile WebViews decode JPEG/PNG
    // via bitmap even when <img> onerror fires for a MIME/extension mismatch.
    if (typeof createImageBitmap === 'function') {
      try {
        img = await withTimeout(createImageBitmap(sourceBlob), 8000, 'createImageBitmap timed out');
      } catch (_) {
        img = null;
      }
    }
  }
  if (!img) {
    const objectUrl = URL.createObjectURL(sourceBlob);
    try {
      img = await loadImageElement(objectUrl);
    } catch (err) {
      throw Object.assign(
        new Error('이미지를 불러오지 못했습니다. 지원하지 않는 형식이거나 손상된 파일일 수 있습니다.'),
        { code: err.code || 'IMAGE_DECODE_FAILED', fileName: workingFile.name || file.name, sniffedKind: sniffed?.kind || null }
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  // A failed health probe must not switch this photo onto an inline data URL. iPhone often
  // fails the startup probe while Storage itself is fine; skipping the Storage-sized encode
  // was what made a large photo get thrown away. Always build the Storage blobs.
  const getHighQualityBlob = () => {
    // 1440px/quality 0.72 was noticeably blurring dense small text (scanned notices, flyers).
    // Storage uploads aren't bounded by Firestore's 1MiB doc limit the way inline base64 is,
    // so every stored still-image original uses this 2000px / WebP 0.85 encode. A camera
    // JPG/PNG is not uploaded once that WebP blob exists. Animated GIF cannot survive a
    // canvas re-encode, so a GIF that already fit the old small-file rule stays the original
    // bytes; oversized GIFs still follow the canvas path below.
    const maxDimHigh = 2000;
    const isOversized = img.width > maxDimHigh || img.height > maxDimHigh;
    const gifName = (workingFile.name || file.name || '').toLowerCase();
    const isGif = sniffed?.kind === 'gif' || (!sniffed && (workingFile.type === 'image/gif' || gifName.endsWith('.gif')));
    if (isGif && !isOversized && workingFile.size <= 1.5 * 1024 * 1024) {
      return Promise.resolve(workingFile);
    }
    return new Promise(res => {
      let w = img.width, h = img.height;
      const isPng = sniffed?.kind === 'png' || (!sniffed && (workingFile.type === 'image/png' || (workingFile.name || file.name || '').toLowerCase().endsWith('.png')));
      if (isOversized) {
        if (w > h) { h = Math.round(h * maxDimHigh / w); w = maxDimHigh; }
        else { w = Math.round(w * maxDimHigh / h); h = maxDimHigh; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      try {
        canvas.toBlob(webpBlob => {
          if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
            res(webpBlob);
          } else if (isPng) {
            canvas.toBlob(pngBlob => res(pngBlob), 'image/png');
          } else {
            canvas.toBlob(jpgBlob => res(jpgBlob), 'image/jpeg', 0.85);
          }
        }, 'image/webp', 0.85);
      } catch (_) {
        if (isPng) canvas.toBlob(blob => res(blob), 'image/png');
        else canvas.toBlob(blob => res(blob), 'image/jpeg', 0.85);
      }
    });
  };

  const encodeScaledWebpBlob = (maxEdge, quality) => {
    return new Promise(res => {
      let w = img.width, h = img.height;
      if (w > maxEdge || h > maxEdge) {
        if (w > h) { h = Math.round(h * maxEdge / w); w = maxEdge; }
        else { w = Math.round(w * maxEdge / h); h = maxEdge; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const isPng = sniffed?.kind === 'png' || (!sniffed && (workingFile.type === 'image/png' || (workingFile.name || file.name || '').toLowerCase().endsWith('.png')));
      try {
        canvas.toBlob(webpBlob => {
          if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
            res(webpBlob);
          } else if (isPng) {
            canvas.toBlob(pngBlob => res(pngBlob), 'image/png');
          } else {
            canvas.toBlob(jpgBlob => res(jpgBlob), 'image/jpeg', 0.82);
          }
        }, 'image/webp', quality);
      } catch (_) {
        if (isPng) canvas.toBlob(blob => res(blob), 'image/png');
        else canvas.toBlob(blob => res(blob), 'image/jpeg', 0.82);
      }
    });
  };
  // 512px is the tile thumb (grids, cards, chat bubbles); 160px is for tiny surfaces only.
  const getHighQualityThumbBlob = () => encodeScaledWebpBlob(CHAT_THUMB_MAX_EDGE, CHAT_THUMB_QUALITY);
  const getSmallThumbBlob = () => encodeScaledWebpBlob(SMALL_THUMB_MAX_EDGE, SMALL_THUMB_QUALITY);

  const highQualityBlob = await getHighQualityBlob();
  const highQualityThumbBlob = await getHighQualityThumbBlob();
  const highQualitySmallBlob = await getSmallThumbBlob();

  return new Promise((resolve) => {
    const objectUrls = [];
    const finish = (origBlob, thumbBlob, smallBlob) => {
      let originalStr = '';
      let thumbnailStr = '';
      const previewBlob = thumbBlob || origBlob || file;
      try {
        const previewUrl = URL.createObjectURL(previewBlob);
        objectUrls.push(previewUrl);
        originalStr = previewUrl;
        thumbnailStr = previewUrl;
      } catch (_) { /* preview is optional; the Storage upload uses the blobs */ }
      resolve({
        original: originalStr,
        thumbnail: thumbnailStr,
        originalBlob: origBlob,
        thumbnailBlob: thumbBlob,
        smallThumbBlob: smallBlob || null,
        needsBase64Fallback: true,
        metadata,
        // Persisted beside the eventual URL in the message/memo record.  Tags and comments are
        // still keyed to their asset URL; this field is only for duplicate prevention.
        fingerprint: imageFingerprint.value,
        fingerprintStrength: imageFingerprint.strength,
        _objectUrls: objectUrls
      });
    };

    const getOrig = (cb) => {
      if (highQualityBlob) cb(highQualityBlob);
      else cb(file);
    };
    const getThumb = (cb) => {
      if (highQualityThumbBlob) cb(highQualityThumbBlob);
      else getOrig(cb);
    };
    const getSmall = (cb) => {
      if (highQualitySmallBlob) cb(highQualitySmallBlob);
      else cb(null);
    };
    getOrig(origBlob => getThumb(thumbBlob => getSmall(smallBlob => finish(origBlob, thumbBlob, smallBlob))));
  });
}

// Extract only the small, user-facing subset of EXIF. The original EXIF block is never stored.
// GPS is reverse-geocoded on a best-effort basis and cached by rounded coordinates so a batch
// from one place does not issue one request per image.
const photoLocationCache = new Map();
let photoLocationRequestAt = 0;
// exifr (~75KB) is only needed once someone actually uploads a photo, so it is loaded on first
// use instead of riding in the boot bundle every visitor downloads before the first screen.
let exifrModulePromise = null;
function loadExifr() {
  if (!exifrModulePromise) {
    exifrModulePromise = import('exifr')
      .then(mod => mod?.default || mod)
      .catch(err => { exifrModulePromise = null; throw err; });
  }
  return exifrModulePromise;
}
async function extractPhotoMetadata(file) {
  if (!file) return null;
  const exifr = await loadExifr();
  if (typeof exifr?.parse !== 'function') return null;
  // `exifr.gps()` is the library's dedicated, computed-coordinate reader.  A selective `parse`
  // call only sees raw EXIF fields and can miss GPS blocks exported by Google Photos, so read the
  // compact general metadata and the coordinate-only view independently.  Either result is useful
  // on its own (for example, a privacy-stripped file can retain the capture date but no GPS).
  const [exif, gps] = await Promise.all([
    exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate', 'Make', 'Model'] }).catch(() => null),
    typeof exifr.gps === 'function' ? exifr.gps(file).catch(() => null) : Promise.resolve(null)
  ]);
  if (!exif && !gps) return null;
  const result = {};
  const date = exif?.DateTimeOriginal || exif?.CreateDate;
  if (date instanceof Date && !Number.isNaN(date.getTime())) result.capturedAt = date.toISOString();
  const make = String(exif?.Make || '').trim();
  const model = String(exif?.Model || '').trim();
  if (make || model) result.device = [make, model].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 100);
  const lat = Number(gps?.latitude ?? exif?.latitude), lon = Number(gps?.longitude ?? exif?.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    result.latitude = Number(lat.toFixed(6)); result.longitude = Number(lon.toFixed(6));
    const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (photoLocationCache.has(key)) {
      const cached = photoLocationCache.get(key);
      if (cached && typeof cached === 'object') {
        if (cached.location) result.location = cached.location;
        if (Array.isArray(cached.locationTags) && cached.locationTags.length) result.locationTags = cached.locationTags.slice();
      } else if (cached) {
        result.location = cached;
      }
    } else {
      try {
        let parsed = null;
        if (typeof reverseGeocodeCoords === 'function') {
          parsed = await reverseGeocodeCoords(lat, lon, {
            firebaseConfig: typeof firebaseConfig !== 'undefined' ? firebaseConfig : {}
          });
        } else {
          const waitMs = Math.max(0, 1100 - (Date.now() - photoLocationRequestAt));
          if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
          photoLocationRequestAt = Date.now();
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&addressdetails=1&accept-language=ko&zoom=18`,
            { headers: { Accept: 'application/json', 'User-Agent': 'GatherCalendar/1.0 (https://github.com/pyw31337/calendar)' } }
          );
          if (response.ok) parsed = parseNominatimLocation(await response.json());
        }
        if (parsed && (parsed.location || (parsed.locationTags && parsed.locationTags.length))) {
          photoLocationCache.set(key, parsed);
          if (parsed.location) result.location = parsed.location;
          if (parsed.locationTags.length) result.locationTags = parsed.locationTags;
        }
      } catch (_) {}
    }
  }
  return result;
}

function buildMetadataTags(metadata, scheduledDateOrOptions = '') {
  return buildPhotoMetadataTags(metadata, scheduledDateOrOptions);
}

async function buildBase64FallbackFromCompressed(compressed) {
  const blob = compressed.thumbnailBlob || compressed.originalBlob;
  if (!blob) {
    return {
      original: typeof compressed.original === 'string' && compressed.original.startsWith('data:') ? compressed.original : null,
      thumbnail: typeof compressed.thumbnail === 'string' && compressed.thumbnail.startsWith('data:') ? compressed.thumbnail : null
    };
  }
  let bitmap = null;
  try {
    if (typeof createImageBitmap === 'function') bitmap = await createImageBitmap(blob);
  } catch (_) { bitmap = null; }
  if (!bitmap) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { original: dataUrl, thumbnail: dataUrl };
  }
  const encode = (maxDim, quality, budget) => {
    let w = bitmap.width, h = bitmap.height;
    if (w > maxDim || h > maxDim) {
      if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
      else { w = Math.round(w * maxDim / h); h = maxDim; }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    let best = canvas.toDataURL('image/jpeg', quality);
    if (best.length > budget) best = canvas.toDataURL('image/jpeg', Math.max(0.35, quality - 0.2));
    return best;
  };
  const original = encode(600, 0.7, 48 * 1024);
  const thumbnail = encode(360, 0.65, 24 * 1024);
  try { bitmap.close && bitmap.close(); } catch (_) {}
  return { original, thumbnail };
}

function revokeCompressedObjectUrls(compressed) {
  if (!compressed || !Array.isArray(compressed._objectUrls)) return;
  compressed._objectUrls.forEach(u => {
    try { URL.revokeObjectURL(u); } catch (_) {}
  });
  compressed._objectUrls = [];
}

// Successful image preprocessing is reusable across a retry. Selecting the same files again
// creates new File objects, so use stable browser metadata rather than object identity. Failed
// items are never cached; the bounded map prevents a long-lived page from retaining unlimited
// full-size blobs.
const imagePreprocessCache = new Map();
const IMAGE_PREPROCESS_CACHE_LIMIT = 80;
export const MAX_IMAGE_UPLOADS_PER_ACTION = 200;

function getImageUploadCandidates(files) {
  return Array.from(files || []).filter(isImageUploadFile);
}

// Keep the product limit at the selection boundary.  The subsequent 50-photo batching is only a
// Firestore *record* constraint, never an upload/action limit.
function limitImageUploadSelection(files, maxImages = MAX_IMAGE_UPLOADS_PER_ACTION) {
  const candidates = getImageUploadCandidates(files);
  const limit = Math.max(1, Number(maxImages) || MAX_IMAGE_UPLOADS_PER_ACTION);
  return {
    candidates,
    selected: candidates.slice(0, limit),
    omittedCount: Math.max(0, candidates.length - limit)
  };
}
// The page hydrates this index from already-saved message and memo records.  It is deliberately
// calendar-scoped: the same stock photo may be useful in two different family calendars, while a
// second copy in one calendar only creates another gallery asset with ambiguous tags/comments.
const knownImageFingerprintsByCalendar = new Map();
const KNOWN_IMAGE_FINGERPRINT_LIMIT = 6000;
const FINGERPRINT_QUERY_CHUNK_SIZE = 30;

function normalizeImageFingerprint(value) {
  const fingerprint = String(value || '').trim();
  return /^(?:sha256|descriptor):.+$/i.test(fingerprint) ? fingerprint : '';
}

function rememberKnownImageFingerprints(calendarId, values) {
  const id = String(calendarId || '').trim();
  if (!id) return;
  const next = new Set(knownImageFingerprintsByCalendar.get(id) || []);
  Array.from(values || []).forEach(value => {
    const fingerprint = normalizeImageFingerprint(value);
    if (fingerprint) next.add(fingerprint);
  });
  // Preserve the most recently seen values without allowing a long-running gallery session to
  // grow without bound.  A server reload rebuilds the complete index from persisted data.
  while (next.size > KNOWN_IMAGE_FINGERPRINT_LIMIT) next.delete(next.values().next().value);
  knownImageFingerprintsByCalendar.set(id, next);
}

function getKnownImageFingerprintSet(calendarId) {
  return knownImageFingerprintsByCalendar.get(String(calendarId || '').trim()) || new Set();
}

// fingerprint -> the stored original ({ imageUrl, thumbUrl }) of that photo, per calendar. A
// re-upload of the same bytes then points at this file instead of storing a second copy.
// Only slot-aligned records are trusted: a legacy record whose imageFingerprints lost a slot
// (photo deletes used to leave it behind) would map a fingerprint onto its neighbour's file.
const knownImageOriginalsByCalendar = new Map();
function rememberKnownImageOriginals(calendarId, records) {
  const id = String(calendarId || '').trim();
  if (!id) return;
  const map = knownImageOriginalsByCalendar.get(id) || new Map();
  Array.from(records || []).forEach(record => {
    const urls = Array.isArray(record?.imageUrls) ? record.imageUrls : [];
    const thumbs = Array.isArray(record?.thumbUrls) ? record.thumbUrls : [];
    const fingerprints = Array.isArray(record?.imageFingerprints) ? record.imageFingerprints : [];
    if (!urls.length || fingerprints.length !== urls.length) return;
    fingerprints.forEach((value, index) => {
      const fingerprint = normalizeImageFingerprint(value);
      const imageUrl = String(urls[index] || '');
      if (!fingerprint || !/^https:\/\//.test(imageUrl) || map.has(fingerprint)) return;
      map.set(fingerprint, { imageUrl, thumbUrl: String(thumbs[index] || '') || imageUrl });
    });
  });
  while (map.size > KNOWN_IMAGE_FINGERPRINT_LIMIT) map.delete(map.keys().next().value);
  knownImageOriginalsByCalendar.set(id, map);
}

// The stored original is reused only while its file is really there (a lightbox delete may
// have removed it); otherwise the photo uploads normally.
async function findReusableOriginal(calendarId, fingerprint) {
  const original = knownImageOriginalsByCalendar.get(String(calendarId || '').trim())?.get(normalizeImageFingerprint(fingerprint));
  if (!original || typeof fetch !== 'function') return null;
  try {
    const response = await withTimeout(fetch(original.imageUrl, { method: 'HEAD', cache: 'no-store' }), 6000, 'original check');
    return response.ok ? original : null;
  } catch (_) {
    return null;
  }
}

// The same photo carries the same tags everywhere. A re-upload that reuses the stored original
// takes that photo's current tags (its photoIndex row) instead of fresh upload-date tags: the
// new copy is the photo's newest editable owner, so its tags replaced the photo's tags in the
// gallery (functions/photo-index-tag-contract.js picks the newest editable owner).
async function readStoredPhotoTags(calendarId, imageUrl) {
  const projectId = String(firebaseConfig?.projectId || '').trim();
  const key = canonicalPhotoAssetKey({ imageUrl });
  if (!projectId || !key || typeof fetch !== 'function') return '';
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/calendars/cal_${encodeURIComponent(String(calendarId || ''))}/photoIndex/${key}?mask.fieldPaths=tags`;
    const response = await withTimeout(fetch(url, { cache: 'no-store' }), 6000, 'stored photo tags');
    if (!response.ok) return '';
    const document = await response.json();
    return String(document?.fields?.tags?.stringValue || '').trim();
  } catch (_) {
    return '';
  }
}

// A photo deleted from every record leaves a note naming its stored file, keyed by its sha256
// fingerprint (functions/photo-tombstones.js). Originals are never deleted, so picking that photo
// again points the new record at the file instead of storing a second copy. Only an exact sha256
// match counts, the file must still answer, and any failure just lets the photo upload.
const TOMBSTONE_FINGERPRINT = /^sha256:([0-9a-f]{64})$/;
async function storedFileAnswers(url) {
  try {
    const response = await withTimeout(fetch(url, { method: 'HEAD', cache: 'no-store' }), 6000, 'stored file check');
    return response.ok;
  } catch (_) {
    return false;
  }
}
async function findTombstonedOriginals(calendarId, fingerprints) {
  const found = new Map();
  const projectId = String(firebaseConfig?.projectId || '').trim();
  const id = String(calendarId || '').trim();
  const ids = Array.from(new Set(Array.from(fingerprints || [])
    .map(value => (normalizeImageFingerprint(value).match(TOMBSTONE_FINGERPRINT) || [])[1]).filter(Boolean)));
  if (!projectId || !id || !ids.length || typeof fetch !== 'function') return found;
  const database = `projects/${projectId}/databases/(default)`;
  const notes = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    try {
      const response = await withTimeout(fetch(`https://firestore.googleapis.com/v1/${database}/documents:batchGet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ documents: ids.slice(offset, offset + 100).map(hex => `${database}/documents/calendars/cal_${id}/photoTombstones/${hex}`) })
      }), 6000, 'deleted photo lookup');
      if (!response.ok) continue;
      const rows = await response.json();
      (Array.isArray(rows) ? rows : []).forEach(row => {
        const fields = row?.found?.fields || {};
        const fingerprint = normalizeImageFingerprint(fields.fingerprint?.stringValue);
        const imageUrl = String(fields.imageUrl?.stringValue || '');
        if (TOMBSTONE_FINGERPRINT.test(fingerprint) && /^https:\/\//.test(imageUrl)) {
          notes.push({ fingerprint, imageUrl, thumbUrl: String(fields.thumbUrl?.stringValue || '') || imageUrl });
        }
      });
    } catch (error) {
      console.warn('Deleted photo lookup skipped:', error);
    }
  }
  await Promise.all(notes.map(async note => {
    const [original, thumb] = await Promise.all([storedFileAnswers(note.imageUrl), note.thumbUrl === note.imageUrl ? true : storedFileAnswers(note.thumbUrl)]);
    if (original) found.set(note.fingerprint, { imageUrl: note.imageUrl, thumbUrl: thumb ? note.thumbUrl : note.imageUrl });
  }));
  return found;
}

function readFirestoreFingerprintValues(document) {
  const values = document?.fields?.imageFingerprints?.arrayValue?.values;
  return Array.isArray(values)
    ? values.map(value => value?.stringValue || '').filter(Boolean)
    : [];
}

// The normal chat and gallery windows are deliberately paginated, so duplicate detection also
// needs to see older media.  The previous approach listed *every* message and memo field on the
// first upload in each browser tab.  Field masks reduce bytes, not Firestore document reads;
// a long-running calendar therefore paid one read per historic record for every fresh client.
//
// Query only the submitted fingerprints instead.  `array-contains-any` supports 30 values, so
// a 200-photo selection makes at most 14 small queries (two collections) and returns only
// matched records.  This preserves exact historical duplicate protection without a full scan.
async function lookupKnownImageFingerprintsForCalendar(calendarId, candidateValues) {
  const id = String(calendarId || '').trim();
  if (!id) return;
  const projectId = String(firebaseConfig?.projectId || '').trim();
  if (!projectId || typeof fetch !== 'function') return;
  const known = getKnownImageFingerprintSet(id);
  const candidates = Array.from(new Set(Array.from(candidateValues || [])
    .map(normalizeImageFingerprint)
    .filter(fingerprint => fingerprint && !known.has(fingerprint))));
  if (candidates.length === 0) return;

  const queryCollection = async (collection, fingerprints) => {
    const parent = `projects/${encodeURIComponent(projectId)}/databases/(default)/documents/calendars/cal_${encodeURIComponent(id)}`;
    const response = await fetch(`https://firestore.googleapis.com/v1/${parent}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collection }],
          select: { fields: ['imageFingerprints', 'imageUrls', 'thumbUrls'].map(fieldPath => ({ fieldPath })) },
          where: {
            fieldFilter: {
              field: { fieldPath: 'imageFingerprints' },
              op: 'ARRAY_CONTAINS_ANY',
              value: { arrayValue: { values: fingerprints.map(value => ({ stringValue: value })) } }
            }
          }
        }
      })
    });
    if (!response.ok) throw new Error(`fingerprint lookup ${collection} status ${response.status}`);
    const rows = await response.json();
    (Array.isArray(rows) ? rows : [rows])
      .filter(row => row?.document)
      .forEach(row => {
        rememberKnownImageFingerprints(id, readFirestoreFingerprintValues(row.document));
        const strings = field => (row.document.fields?.[field]?.arrayValue?.values || []).map(value => value?.stringValue || '');
        rememberKnownImageOriginals(id, [{ imageUrls: strings('imageUrls'), thumbUrls: strings('thumbUrls'), imageFingerprints: strings('imageFingerprints') }]);
      });
  };

  const chunks = [];
  for (let offset = 0; offset < candidates.length; offset += FINGERPRINT_QUERY_CHUNK_SIZE) {
    chunks.push(candidates.slice(offset, offset + FINGERPRINT_QUERY_CHUNK_SIZE));
  }
  const requests = [];
  chunks.forEach(chunk => {
    requests.push(queryCollection('messages', chunk), queryCollection('memos', chunk));
  });
  await Promise.all(requests).catch(error => {
    // Do not turn a read-only duplicate check into an upload blocker.  The selection-level hash
    // dedupe still runs and any loaded records remain in the local index.
    console.warn('Image fingerprint lookup skipped:', error);
  });
}

// Compatibility export for older integration code.  An empty candidate set is intentionally a
// no-op: a blind collection hydration would recreate the read-amplification bug above.
async function hydrateKnownImageFingerprintsForCalendar(calendarId) {
  return lookupKnownImageFingerprintsForCalendar(calendarId, []);
}

function selectNonDuplicateCompressedImages(calendarId, compressedList) {
  const known = getKnownImageFingerprintSet(calendarId);
  const seen = new Set();
  const accepted = [];
  const duplicateIndexes = [];
  Array.from(compressedList || []).forEach((item, index) => {
    // Existing assets are an edit form's own retained slots, not uploads.  They must never be
    // filtered even though their fingerprint can already appear in the saved-record index.
    if (item?.isExisting) {
      accepted.push({ item, index });
      return;
    }
    // The same photo twice in one selection is one photo. A photo already stored in this calendar
    // is kept, and resolveImageBatch points it at the stored original instead of uploading it.
    const fingerprint = normalizeImageFingerprint(item?.fingerprint);
    if (fingerprint && seen.has(fingerprint)) {
      duplicateIndexes.push(index);
      return;
    }
    if (fingerprint) seen.add(fingerprint);
    accepted.push({ item, index, alreadyStored: Boolean(fingerprint && known.has(fingerprint)) });
  });
  return { accepted, duplicateIndexes };
}

function getImagePreprocessCacheKey(file) {
  if (!file) return '';
  return [file.name || '', file.size || 0, file.lastModified || 0, file.type || ''].join('::');
}
function rememberPreprocessedImage(file, compressed) {
  const key = getImagePreprocessCacheKey(file);
  if (!key || !compressed) return;
  imagePreprocessCache.delete(key);
  imagePreprocessCache.set(key, compressed);
  while (imagePreprocessCache.size > IMAGE_PREPROCESS_CACHE_LIMIT) {
    const oldest = imagePreprocessCache.keys().next().value;
    imagePreprocessCache.delete(oldest);
  }
}
function forgetPreprocessedImages(files) {
  Array.from(files || []).forEach(file => {
    const key = getImagePreprocessCacheKey(file);
    if (key) imagePreprocessCache.delete(key);
  });
}

let activeMediaUploadCount = 0;
let mediaUploadWakeLock = null;
let mediaUploadWakeLockVisibilityHandler = null;
async function acquireMediaUploadWakeLock() {
  activeMediaUploadCount += 1;
  if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) return;
  const request = async () => {
    if (activeMediaUploadCount <= 0 || document.visibilityState !== 'visible' || mediaUploadWakeLock) return;
    try {
      mediaUploadWakeLock = await navigator.wakeLock.request('screen');
      mediaUploadWakeLock.addEventListener?.('release', () => { mediaUploadWakeLock = null; request(); });
    } catch (_) { /* unsupported, permission denied, or document hidden */ }
  };
  await request();
  if (!mediaUploadWakeLockVisibilityHandler) {
    mediaUploadWakeLockVisibilityHandler = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', mediaUploadWakeLockVisibilityHandler);
  }
}
function releaseMediaUploadWakeLock() {
  activeMediaUploadCount = Math.max(0, activeMediaUploadCount - 1);
  if (activeMediaUploadCount > 0) return;
  try { mediaUploadWakeLock?.release?.(); } catch (_) {}
  mediaUploadWakeLock = null;
  if (mediaUploadWakeLockVisibilityHandler) {
    document.removeEventListener('visibilitychange', mediaUploadWakeLockVisibilityHandler);
    mediaUploadWakeLockVisibilityHandler = null;
  }
}

async function processImageFilesSequentially(files, onProgress) {
  await acquireMediaUploadWakeLock();
  try {
  await checkFirebaseStorageHealth().catch(() => {});
  const list = Array.from(files || [])
    .map((file, sourceIndex) => ({ file, sourceIndex }))
    .sort((a, b) => String(a.file && a.file.name || '').localeCompare(String(b.file && b.file.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
  const succeeded = new Array(list.length);
  const failed = [];
  const startedAt = Date.now();
  let completed = 0;
  let cursor = 0;
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const CONCURRENCY = /Mobi|Android|iPhone|iPad/i.test(nav.userAgent || '') || (nav.hardwareConcurrency || 8) <= 4 ? 1 : Math.min(2, Math.max(1, list.length));

  const report = (fileName) => {
    if (!onProgress) return;
    const elapsedSec = (Date.now() - startedAt) / 1000;
    const pct = list.length ? Math.round((completed / list.length) * 100) : 100;
    const remainingSec = completed > 0
      ? Math.max(0, Math.round((elapsedSec / completed) * (list.length - completed)))
      : null;
    onProgress({
      current: Math.min(list.length, completed + 1),
      total: list.length,
      fileName: fileName || null,
      pct,
      remainingSec
    });
  };

  async function worker() {
    while (true) {
      const i = cursor++;
      if (i >= list.length) return;
      const source = list[i];
      const file = source.file;
      report(file && file.name);
      try {
        await new Promise(resolve => setTimeout(resolve, 0));
        const cacheKey = getImagePreprocessCacheKey(file);
        const cached = cacheKey ? imagePreprocessCache.get(cacheKey) : null;
        if (cached) {
          succeeded[i] = cached;
        } else {
          succeeded[i] = await compressImageToDataUrls(file);
          rememberPreprocessedImage(file, succeeded[i]);
        }
        // `failed` retries and upload chunks must retain the original picker identity even though
        // processing is name-sorted for a stable progress order.  Non-enumerable bookkeeping is
        // deliberately excluded from Firestore/queue payloads.
        Object.defineProperties(succeeded[i], {
          sourceIndex: { value: source.sourceIndex, writable: true, configurable: true, enumerable: false },
          sourceFile: { value: file, writable: true, configurable: true, enumerable: false }
        });
        stampCompressedIntake(succeeded[i], file);
        await new Promise(resolve => setTimeout(resolve, 0));
      } catch (err) {
        failed.push({ fileName: file && file.name, index: source.sourceIndex, file, error: err });
        succeeded[i] = null;
      }
      completed += 1;
      report(file && file.name);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  if (onProgress) onProgress({ current: list.length, total: list.length, fileName: null, pct: 100, remainingSec: 0 });
  // File pickers and share sheets can hand us the exact same byte stream twice (especially when
  // a single photo is selected from both "recent" and "files").  Filter after preprocessing so
  // every format, including HEIC converted for preview, has the same original-byte identity.
  const batchFingerprints = new Set();
  const duplicates = [];
  const uniqueSucceeded = succeeded.filter((item, index) => {
    if (!item) return false;
    const fingerprint = normalizeImageFingerprint(item.fingerprint);
    if (!fingerprint || !batchFingerprints.has(fingerprint)) {
      if (fingerprint) batchFingerprints.add(fingerprint);
      return true;
    }
    duplicates.push({ fileName: list[index]?.file?.name || '', fingerprint });
    revokeCompressedObjectUrls(item);
    return false;
  });
  return { succeeded: uniqueSucceeded, failed, duplicates };
  } finally {
    releaseMediaUploadWakeLock();
  }
}

// Chunk resolved images so a base64-fallback batch never exceeds Firestore's 1MiB/doc limit.
const CHAT_MESSAGE_SAFE_BYTE_BUDGET = 120000; // large images must use Storage URLs, not Firestore
// Firestore rules cap each parallel media array at 50 slots. A user may select more photos in
// one action, but they must be split into separate message documents before the write so an
// otherwise valid Storage-url batch cannot be rejected just because its URLs are small.
const CHAT_MESSAGE_MAX_IMAGE_SLOTS = 50;
function chunkResolvedImagesForMessages(resolvedImages) {
  const chunks = [];
  let current = [];
  let currentBytes = 0;
  for (const img of resolvedImages) {
    const imgBytes = (img.imageUrl?.length || 0) + (img.thumbUrl?.length || 0);
    if (current.length > 0 && (
      current.length >= CHAT_MESSAGE_MAX_IMAGE_SLOTS
      || currentBytes + imgBytes > CHAT_MESSAGE_SAFE_BYTE_BUDGET
    )) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(img);
    currentBytes += imgBytes;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function describeImageProcessingFailures(failed) {
  if (failed.length === 0) return '';
  const first = failed[0];
  const reason = first.error?.code === 'HEIC_CONVERT_FAILED'
    ? 'HEIC/HEIF 변환 실패'
    : first.error?.code === 'IMAGE_DECODE_TIMEOUT'
    ? '처리 시간 초과'
    : first.error?.code === 'IMAGE_DECODE_FAILED'
    ? '이미지 디코드 실패'
    : '지원하지 않는 형식';
  if (failed.length === 1) return `${first.fileName} 첨부 실패 (${reason})`;
  return `${failed.length}장 첨부 실패 (${reason} 등)`;
}

function getImageFilesFromClipboardEvent(event) {
  const clipboard = event?.clipboardData;
  if (!clipboard) return [];
  const files = [];
  const seen = new Set();
  const appendFile = file => {
    if (!file) return;
    const isImageLike = /^image\//i.test(file.type || '') || isHeicFile(file);
    if (!isImageLike) return;
    // Deduplicate pasted images (some browsers expose the same file via items and files).
    const stableKey = `${file.type || 'image'}:${file.size || 0}`;
    const fallbackKey = `${file.name || 'clipboard-image'}:${file.size || 0}:${file.type || ''}:${file.lastModified || 0}`;
    const key = file.size ? stableKey : fallbackKey;
    if (seen.has(key) || seen.has(fallbackKey)) return;
    seen.add(key);
    seen.add(fallbackKey);
    files.push(file);
  };

  Array.from(clipboard.items || []).forEach(item => {
    if (item?.kind === 'file' && /^image\//i.test(item.type || '')) {
      appendFile(item.getAsFile());
    }
  });
  Array.from(clipboard.files || []).forEach(appendFile);
  return files;
}

async function appendChatImageFiles({
  files,
  currentCount,
  setImageProcessing,
  setChatImages,
  showToast,
  intakeSource = 'clip'
}) {
  markFileIntakeSource(files, intakeSource);
  const imageFiles = getImageUploadCandidates(files);
  if (imageFiles.length === 0) return { handled: false, succeeded: 0, failed: 0 };

  const remainingSlots = MAX_IMAGE_UPLOADS_PER_ACTION - currentCount;
  if (remainingSlots <= 0) {
    if (showToast) showToast(`사진 최대 ${MAX_IMAGE_UPLOADS_PER_ACTION}장`, 'error');
    return { handled: true, succeeded: 0, failed: 0 };
  }

  const filesToProcess = imageFiles.slice(0, remainingSlots);
  if (imageFiles.length > remainingSlots && showToast) {
    showToast(`${remainingSlots}장만 추가됨 (최대 ${MAX_IMAGE_UPLOADS_PER_ACTION}장)`, 'info');
  }

  setImageProcessing({ current: 0, total: filesToProcess.length });
  const { succeeded, failed, duplicates } = await processImageFilesSequentially(
    filesToProcess,
    progress => setImageProcessing(progress)
  );

  if (succeeded.length > 0) {
    setChatImages(prev => [...prev, ...succeeded]);
  }
  if (failed.length > 0) {
    console.error('Image compression failed for:', failed.map(f => f.fileName));
    if (showToast) showToast(describeImageProcessingFailures(failed), 'error', 5000);
  } else if (succeeded.length > 0 && showToast) {
    const duplicateSuffix = duplicates?.length ? ` · 중복 ${duplicates.length}장 제외` : '';
    // Only the unsent draft changes: 되돌리기 takes exactly these photos back out.
    showUndoableToast(showToast, `${succeeded.length}장 첨부완료${duplicateSuffix}`, () => { setChatImages(prev => prev.filter(item => !succeeded.includes(item))); return '첨부를 취소했습니다.'; });
  } else if (duplicates?.length && showToast) {
    showToast(`이미 선택한 사진과 같은 ${duplicates.length}장을 제외했습니다.`, 'info', 4000);
  }

  return { handled: true, succeeded: succeeded.length, failed: failed.length, duplicates: duplicates?.length || 0 };
}

function getUploadImageBlobMeta(blob, fallbackExt = 'jpg') {
  const mime = String(blob?.type || '').toLowerCase();
  const extByMime = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
    'image/bmp': 'bmp'
  };
  const contentTypeByExt = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    avif: 'image/avif',
    bmp: 'image/bmp'
  };
  const ext = extByMime[mime] || fallbackExt || 'jpg';
  return {
    ext,
    contentType: /^image\//.test(mime) ? mime : (contentTypeByExt[ext] || 'image/jpeg')
  };
}

// Uploads a compressed image pair to Firebase Storage and returns download URLs, or null if
// the upload fails. Chat sends treat null as failure (requireStorage) and do not embed the
// photo in Firestore. `onBytes(taskKey, transferred, total)` reports progress for one blob.

function isHttpsDownloadUrl(url) {
  return typeof url === 'string' && url.startsWith('https://');
}

async function readExistingDownloadUrl(ref) {
  try {
    // A tokenless URL is only a stable object address, not proof the upload completed.
    // Confirm the object survived before returning it after a watchdog timeout.
    await ref.getMetadata();
  } catch (_) {
    return '';
  }
  const url = getTokenlessStorageUrl(ref);
  return isHttpsDownloadUrl(url) ? url : '';
}

// One Storage put, then a read of the same ref. A watchdog timeout can fire after the bytes
// landed; the read is how we know a complete original survived before anyone deletes anything.
async function uploadBlobOnce(blob, ref, taskKey, contentType, onBytes, timeoutMs) {
  const uploaded = await uploadBlobWithWatchdog({ ref, blob, contentType, taskKey, onBytes, timeoutMs });
  if (isHttpsDownloadUrl(uploaded)) return uploaded;
  return readExistingDownloadUrl(ref);
}

const VARIANT_RETRY_BACKOFF_MS = [200, 400];

async function uploadBlobWithShortRetries(blob, ref, taskKey, contentType, onBytes, timeoutMs, attempts) {
  const tries = Math.max(1, attempts);
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, VARIANT_RETRY_BACKOFF_MS[Math.min(attempt - 1, VARIANT_RETRY_BACKOFF_MS.length - 1)]));
    const url = await uploadBlobOnce(blob, ref, taskKey, contentType, onBytes, timeoutMs);
    if (url) return url;
  }
  return '';
}

// Uploads a compressed image pair to Firebase Storage and returns download URLs, or null if
// the original never landed. Chat sends treat null as failure (requireStorage) and do not
// embed the photo in Firestore. A thumb that fails does not delete an original that already
// uploaded — the message is sent with the original URL instead. `onBytes(taskKey, transferred,
// total)` reports progress for one blob. Compressed blobs stay on `compressed` for this send
// so a later retry reuses the same bytes. Nothing here writes a data: URL.

function uploadImageAssetSet(basePath, compressed, index, onBytes, timeoutMs, profile) {
  return (async () => {
    // The health probe can run before the lazy Storage SDK finishes loading on iPhone.
    // Load it here instead of giving up and falling through to an inline data URL.
    if (!getLiveFirebaseStorage()) await ensureFirebaseStorageReady().catch(() => null);
    const storage = getLiveFirebaseStorage();
    const grid = profile === 'grid';
    const originalBlob = compressed?.originalBlob || null;
    const chatBlob = compressed?.thumbnailBlob || null;
    const smallBlob = compressed?.smallThumbBlob || null;
    const smallSource = smallBlob || (grid ? chatBlob : null);
    // Every profile keeps the 512px thumb: tiles show it (image-variants.js). Grid uploads
    // used to skip it and fell back to the 160px file, which looked blurry on 2x/3x screens.
    if (!storage || !originalBlob || (grid ? !smallSource : !chatBlob)) return null;
    const originalMeta = getUploadImageBlobMeta(originalBlob, originalBlob?.type === 'image/webp' ? 'webp' : 'jpg');
    const originalRef = storage.ref(`${basePath}_original_${originalBlob.size}b.${originalMeta.ext}`);
    // Original first. Thumbs are not started until a complete original URL exists, so a failed
    // original does not leave thumb objects to clean up — and this function never deletes the
    // original ref just because a later variant failed.
    const originalUrl = await uploadBlobWithShortRetries(
      originalBlob, originalRef, `${index}-orig`, originalMeta.contentType, onBytes, timeoutMs, 3
    );
    if (!originalUrl) return null;
    const jobs = [];
    if (chatBlob && chatBlob !== smallSource) {
      const thumbMeta = getUploadImageBlobMeta(chatBlob, 'webp');
      jobs.push({
        role: 'chatThumb',
        blob: chatBlob,
        ref: storage.ref(`${basePath}_thumb_${chatBlob.size}b.${thumbMeta.ext}`),
        key: `${index}-thumb`,
        contentType: thumbMeta.contentType
      });
    }
    if (smallSource) {
      const smallMeta = getUploadImageBlobMeta(smallSource, 'webp');
      jobs.push({
        role: 'small',
        blob: smallSource,
        ref: storage.ref(`${basePath}_small.webp`),
        key: `${index}-small`,
        contentType: smallMeta.contentType || 'image/webp'
      });
    }
    const urls = {};
    const failedRoles = [];
    for (const job of jobs) {
      const url = await uploadBlobWithShortRetries(job.blob, job.ref, job.key, job.contentType, onBytes, timeoutMs, 3);
      if (url) urls[job.role] = url;
      else failedRoles.push(job.role === 'chatThumb' ? 'thumb' : job.role);
    }
    const thumbUrl = urls.chatThumb || urls.small || originalUrl;
    const intakeFail = failedRoles.length ? failedRoles.join('+') : '';
    if (intakeFail) console.warn('Image Storage variant failed; keeping original', profile, basePath, intakeFail);
    return {
      imageUrl: originalUrl,
      thumbUrl,
      smallThumbUrl: urls.small || '',
      ...(intakeFail ? { intakeFail } : {})
    };
  })();
}

function uploadChatImageAssets(calendarId, compressed, index, onBytes, timeoutMs = 45000) {
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const profile = compressed?.variantProfile === 'grid' ? 'grid' : 'chat';
  const basePath = `chatImages/${calendarId}/${stamp}_${rand}_${index}`;
  return uploadImageAssetSet(basePath, compressed, index, onBytes, timeoutMs, profile);
}

async function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
  const match = dataUrl.match(/^data:([^;,]+)?(;base64)?,(.*)$/);
  if (!match) return null;
  const mimeType = match[1] || 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const payload = match[3] || '';
  try {
    if (isBase64) {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type: mimeType });
    }
    return new Blob([decodeURIComponent(payload)], { type: mimeType });
  } catch (err) {
    console.warn('dataUrlToBlob failed:', err);
    return null;
  }
}

async function uploadInlineChatImageToStorage(calendarId, imageUrl, thumbUrl, index = 0, onBytes, timeoutMs = 45000) {
  if (!(getLiveFirebaseStorage() || await ensureFirebaseStorageReady())) return null;
  if (onBytes) onBytes(`${index}-prepare`, 1, 10);
  const originalBlob = await dataUrlToBlob(imageUrl);
  if (onBytes) onBytes(`${index}-prepare`, 5, 10);
  const thumbnailBlob = await dataUrlToBlob(thumbUrl && thumbUrl.startsWith('data:') ? thumbUrl : imageUrl);
  if (onBytes) onBytes(`${index}-prepare`, 10, 10);
  if (!originalBlob || !thumbnailBlob) return null;
  return uploadChatImageAssets(calendarId, {
    original: imageUrl,
    thumbnail: thumbUrl || imageUrl,
    originalBlob,
    thumbnailBlob
  }, `share_${index}`, onBytes, timeoutMs);
}

async function readClipboardImageFiles(showToast) {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    if (typeof showToast === 'function') showToast('클립보드 접근을 지원하지 않는 브라우저입니다.', 'error');
    return [];
  }
  try {
    const files = [];
    if (typeof navigator.clipboard.read === 'function') {
      // Some mobile browsers (notably Android Chrome when Permissions-Policy silently withholds
      // clipboard-read for this context) neither resolve nor reject this promise -- they just
      // hang forever with no error and no data. Without a bound, that reads to the user as the
      // 붙여넣기 button doing literally nothing when pressed (no toast, no preview, no error).
      // Bounding it guarantees the catch block's error toast fires within a few seconds either
      // way, so a press always produces some visible reaction.
      const items = await withTimeout(navigator.clipboard.read(), 5000, 'clipboard read timed out');
      for (const item of items) {
        for (const type of item.types) {
          if (type.startsWith('image/')) {
            const blob = await item.getType(type);
            const ext = type.split('/')[1] || 'png';
            const file = new File([blob], `paste_${Date.now()}.${ext}`, { type });
            files.push(file);
          }
        }
      }
    }
    if (files.length === 0) {
      if (typeof showToast === 'function') showToast('클립보드에 이미지가 없습니다.', 'info');
    }
    return files;
  } catch (err) {
    console.warn('readClipboardImageFiles failed:', err);
    if (typeof showToast === 'function') showToast('클립보드 이미지를 읽을 수 없거나 접근 권한이 없습니다.', 'error');
    return [];
  }
}


async function migrateBase64ChatImagesForCalendar(calId, { maxMessages = 40 } = {}) {
  const firestoreDb = getLiveFirestore();
  if (!calId || !firestoreDb || !(getLiveFirebaseStorage() || await ensureFirebaseStorageReady())) return { migrated: 0, failed: 0, scanned: 0 };
  const storageOk = await checkFirebaseStorageHealth();
  if (!storageOk) return { migrated: 0, failed: 0, scanned: 0, reason: 'storage-unavailable' };
  let migrated = 0, failed = 0, scanned = 0;
  try {
    const snap = await firestoreDb.collection('calendars').doc(`cal_${calId}`).collection('messages')
      .orderBy('timestamp', 'asc').limit(200).get();
    const docs = [];
    snap.forEach(doc => docs.push({ id: doc.id, ...doc.data() }));
    for (const msg of docs) {
      if (migrated + failed >= maxMessages) break;
      scanned += 1;
      const urls = Array.isArray(msg.imageUrls) && msg.imageUrls.length ? msg.imageUrls : (msg.imageUrl ? [msg.imageUrl] : []);
      const thumbs = Array.isArray(msg.thumbUrls) && msg.thumbUrls.length ? msg.thumbUrls : (msg.thumbUrl ? [msg.thumbUrl] : []);
      if (!urls.some(u => typeof u === 'string' && u.startsWith('data:image'))) continue;
      const newUrls = [], newThumbs = [];
      let anyFail = false;
      for (let i = 0; i < urls.length; i++) {
        const u = urls[i], t = thumbs[i] || u;
        if (typeof u === 'string' && u.startsWith('http')) {
          newUrls.push(u);
          newThumbs.push(typeof t === 'string' && t.startsWith('http') ? t : u);
          continue;
        }
        if (typeof u !== 'string' || !u.startsWith('data:image')) { anyFail = true; break; }
        try {
          const uploaded = await uploadInlineChatImageToStorage(calId, u, t, i);
          if (!uploaded || !uploaded.imageUrl) { anyFail = true; break; }
          newUrls.push(uploaded.imageUrl);
          newThumbs.push(uploaded.thumbUrl || uploaded.imageUrl);
        } catch (e) {
          console.warn('migrate image failed', msg.id, e);
          anyFail = true; break;
        }
      }
      if (anyFail || !newUrls.length) { failed += 1; continue; }
      try {
        const updated = await writeCollectionDocumentWithFallback('messages', calId, msg.id, {
          imageUrl: newUrls[0] || '',
          thumbUrl: newThumbs[0] || '',
          imageUrls: newUrls,
          thumbUrls: newThumbs
        }, 'update', '기존 이미지 마이그레이션');
        if (!updated) throw new Error('Migration update failed');
        migrated += 1;
      } catch (e) {
        console.warn('migrate update failed', msg.id, e);
        failed += 1;
      }
    }
  } catch (e) {
    console.warn('migrateBase64ChatImagesForCalendar', e);
    return { migrated, failed, scanned, reason: String(e && e.message || e) };
  }
  return { migrated, failed, scanned };
}

async function backfillMeetingUploadSourcesForCalendar(calId, calendar, { maxMessages = 40 } = {}) {
  if (!calId) return { migrated: 0, failed: 0, scanned: 0 };
  const fn = typeof getConfirmedMeetings === 'function' ? getConfirmedMeetings : (typeof window !== 'undefined' && window.GATHER_APP_UTILS ? window.GATHER_APP_UTILS.getConfirmedMeetings : null);
  const meetings = typeof fn === 'function' ? fn(calendar) : [];
  const messageIds = [];
  const seen = new Set();
  meetings.forEach(meeting => {
    (Array.isArray(meeting?.photos) ? meeting.photos : []).forEach(photo => {
      const messageId = String(photo?.sourceMessageId || '').trim();
      if (!messageId || seen.has(messageId)) return;
      const mediaKey = String(photo?.mediaKey || photo?.assetKey || '').trim().toLowerCase();
      const uploadSource = String(photo?.uploadSource || '').trim().toLowerCase();
      const source = String(photo?.source || '').trim().toLowerCase();
      if (!(mediaKey.startsWith('meeting:') || uploadSource === 'meeting' || source === 'meeting')) return;
      seen.add(messageId);
      messageIds.push(messageId);
    });
  });
  if (messageIds.length === 0) return { migrated: 0, failed: 0, scanned: 0 };
  let migrated = 0, failed = 0, scanned = 0;
  try {
    for (const messageId of messageIds) {
      if (migrated + failed >= maxMessages) break;
      scanned += 1;
      try {
        const msg = await fetchMessageRest(calId, messageId);
        if (!msg) continue;
        const currentSource = String(msg.uploadSource || '').trim().toLowerCase();
        if (currentSource === 'meeting' || currentSource === 'gallery') continue;
        const updated = await writeCollectionDocumentWithFallback('messages', calId, messageId, {
          uploadSource: 'meeting'
        }, 'update', '일정 사진 메타 복구');
        if (!updated) throw new Error('Meeting uploadSource update failed');
        migrated += 1;
      } catch (e) {
        console.warn('backfillMeetingUploadSourcesForCalendar failed', messageId, e);
        failed += 1;
      }
    }
  } catch (e) {
    console.warn('backfillMeetingUploadSourcesForCalendar', e);
    return { migrated, failed, scanned, reason: String(e && e.message || e) };
  }
  return { migrated, failed, scanned };
}

// Resolves the {imageUrl, thumbUrl} pair a message/memo should store. Both have to be https
// Storage download URLs. A miss throws PHOTO_NOT_STORED — this path does not embed a data:
// URL in Firestore. uploadFn is uploadChatImageAssets or uploadMemoImageAssets.
// A slow network can make a user think a send failed and resend the exact same file, and a
// caller-level retry can re-invoke this with the same compressed object too. Both reach here
// with the very same `compressed` object as an earlier, already-fully-uploaded attempt --
// imagePreprocessCache above caches by stable file identity (name+size+lastModified+type), not
// object identity, so a re-selected/resent file resolves to the same object. Reusing that
// upload's result instead of uploading again avoids creating a second Storage object (and
// therefore a duplicate gallery photo) for exactly this case; a freshly-compressed file (new
// object identity, e.g. a fresh camera capture) is unaffected and still uploads normally.
// Bounded by both a time window and imagePreprocessCache's own size cap, so a stale/deleted
// Storage URL can't be reused indefinitely.
const IMAGE_UPLOAD_REUSE_WINDOW_MS = 30 * 60 * 1000;

function photoNotStoredError(cause) {
  const err = new Error('사진이 안 올라갔어요. 다시 보내 주세요.', cause ? { cause } : undefined);
  err.code = 'PHOTO_NOT_STORED';
  return err;
}

function resolvedFromUpload(compressed, uploaded) {
  const imageUrl = uploaded?.imageUrl || '';
  const thumbUrl = isStorageDownloadUrl(uploaded?.thumbUrl) ? uploaded.thumbUrl : imageUrl;
  if (!isStorageDownloadUrl(imageUrl) || !isStorageDownloadUrl(thumbUrl)) return null;
  const intake = intakeFromCompressed(compressed, uploaded?.intakeFail || '');
  return {
    imageUrl,
    thumbUrl,
    smallThumbUrl: uploaded?.smallThumbUrl || '',
    metadata: compressed?.metadata || null,
    fingerprint: compressed?.fingerprint || '',
    ...(intake ? { intake } : {}),
    ...(uploaded?.intakeFail ? { intakeFail: uploaded.intakeFail } : {})
  };
}

async function resolveImageUrls(calendarId, compressed, index, onBytes, uploadFn, options = {}) {
  const reusable = compressed?.uploadedUrls;
  if (reusable && Date.now() - reusable.uploadedAt < IMAGE_UPLOAD_REUSE_WINDOW_MS && isStorageDownloadUrl(reusable.imageUrl)) {
    const thumbUrl = isStorageDownloadUrl(reusable.thumbUrl) ? reusable.thumbUrl : reusable.imageUrl;
    const intake = intakeFromCompressed(compressed, '');
    return {
      imageUrl: reusable.imageUrl,
      thumbUrl,
      smallThumbUrl: reusable.smallThumbUrl || '',
      metadata: compressed?.metadata || null,
      fingerprint: compressed?.fingerprint || '',
      ...(intake ? { intake } : {})
    };
  }
  // uploadImageAssetSet already retries each blob a few times with a short backoff, reusing
  // the compressed blobs kept on `compressed`. Preview object URLs stay until the send clears
  // them. There is no data: URL fallback — a miss throws and the caller must not write.
  let uploaded;
  try {
    uploaded = await retryMediaTask(() => uploadFn(calendarId, compressed, index, onBytes), Math.max(1, Number(options.attempts) || 1));
  } catch (e) {
    throw photoNotStoredError(e);
  }
  const resolved = resolvedFromUpload(compressed, uploaded);
  if (!resolved) throw photoNotStoredError();
  if (compressed && typeof compressed === 'object') {
    compressed.uploadedUrls = {
      imageUrl: resolved.imageUrl,
      thumbUrl: resolved.thumbUrl,
      smallThumbUrl: resolved.smallThumbUrl || '',
      uploadedAt: Date.now()
    };
  }
  return resolved;
}

async function resolveImageBatch(calendarId, compressedList, onProgress, uploadFn, options = {}) {
  await acquireMediaUploadWakeLock();
  try {
  await lookupKnownImageFingerprintsForCalendar(calendarId, Array.from(compressedList || [])
    .filter(item => !item?.isExisting)
    .map(item => item?.fingerprint));
  const { accepted, duplicateIndexes } = selectNonDuplicateCompressedImages(calendarId, compressedList);
  // A photo already stored in this calendar is never stored again: its slot gets the existing
  // original's URLs (reuseStoredOriginals: false opts out).
  const reuseByIndex = new Map();
  if (options.reuseStoredOriginals !== false) {
    await Promise.all(accepted.filter(entry => entry.alreadyStored && !entry.item?.isExisting).map(async entry => {
      const original = await findReusableOriginal(calendarId, entry.item.fingerprint);
      if (original) reuseByIndex.set(entry.index, { ...original, tags: await readStoredPhotoTags(calendarId, original.imageUrl) });
    }));
    // Not in any record now, but deleted earlier: its file is still stored. It comes back as a
    // new photo (its old tags went with it), on the same file.
    const deletedBefore = accepted.filter(entry => !entry.item?.isExisting && !reuseByIndex.has(entry.index)
      && TOMBSTONE_FINGERPRINT.test(normalizeImageFingerprint(entry.item?.fingerprint)));
    if (deletedBefore.length) {
      const stored = await findTombstonedOriginals(calendarId, deletedBefore.map(entry => entry.item.fingerprint));
      deletedBefore.forEach(entry => {
        const original = stored.get(normalizeImageFingerprint(entry.item.fingerprint));
        if (original) reuseByIndex.set(entry.index, { ...original, tags: '' });
      });
    }
  }
  const reusedResult = (item, index) => {
    revokeCompressedObjectUrls(item);
    const original = reuseByIndex.get(index);
    const intake = intakeFromCompressed(item, '');
    // buildMetadataTags returns inheritedTags as the slot's tags (photo-metadata-tags.js).
    const metadata = original.tags ? { ...(item.metadata || {}), inheritedTags: original.tags } : (item.metadata || null);
    return { imageUrl: original.imageUrl, thumbUrl: original.thumbUrl, smallThumbUrl: '', metadata, fingerprint: item.fingerprint || '', reused: true, sourceIndex: Number.isInteger(item.sourceIndex) ? item.sourceIndex : index, ...(intake ? { intake } : {}) };
  };
  const reusedIndexes = Array.from(reuseByIndex.keys());
  const uploadIndexes = accepted.filter(({ item, index }) => !item.isExisting && !reuseByIndex.has(index));

  await checkFirebaseStorageHealth().catch(() => false);
  if (uploadIndexes.length === 0) {
    if (onProgress) onProgress({ pct: 100, remainingSec: 0, current: accepted.length, total: accepted.length });
    const existingResults = accepted.map(({ item, index }) => (reuseByIndex.has(index) ? reusedResult(item, index) : {
      imageUrl: item.original,
      thumbUrl: item.thumbnail,
      metadata: item.metadata || null,
      fingerprint: item.fingerprint || '',
      isExisting: true,
      sourceIndex: Number.isInteger(item.sourceIndex) ? item.sourceIndex : index,
      ...(intakeFromCompressed(item, '') ? { intake: intakeFromCompressed(item, '') } : {})
    }));
    Object.defineProperty(existingResults, 'failed', { value: [], enumerable: false, configurable: true });
    Object.defineProperty(existingResults, 'duplicateIndexes', { value: duplicateIndexes, enumerable: false, configurable: true });
    Object.defineProperty(existingResults, 'reusedIndexes', { value: reusedIndexes, enumerable: false, configurable: true });
    return existingResults;
  }

  const startedAt = Date.now();
  const total = accepted.length;
  let compressionDone = 0;
  let currentIndex = 0;

  const reportCompressionProgress = () => {
    if (!onProgress) return;
    const pct = Math.min(44, Math.round((compressionDone / total) * 45));
    const elapsedSec = (Date.now() - startedAt) / 1000;
    const remainingSec = compressionDone > 0
      ? Math.max(0, Math.round((elapsedSec / compressionDone) * (total - compressionDone) * 2))
      : null;
    onProgress({ pct, remainingSec, current: currentIndex, total });
  };

  const progressByTask = new Map();
  const reportUploadProgress = () => {
    if (!onProgress) return;
    let transferred = 0, totalBytes = 0;
    progressByTask.forEach(p => { transferred += p.transferred; totalBytes += p.total; });
    const uploadPct = totalBytes > 0 ? Math.min(54, Math.round((transferred / totalBytes) * 54)) : 0;
    const pct = Math.min(99, 45 + uploadPct);
    const elapsedSec = (Date.now() - startedAt) / 1000;
    const remainingSec = pct > 46 ? Math.max(0, Math.round(elapsedSec * (100 - pct) / pct)) : null;
    onProgress({ pct, remainingSec, current: currentIndex, total });
  };
  const onBytes = (taskKey, transferred, total) => {
    progressByTask.set(taskKey, { transferred, total });
    reportUploadProgress();
  };

  const results = new Array(accepted.length);
  let uploadCursor = 0;
  const UPLOAD_CONCURRENCY = getAdaptiveMediaUploadConcurrency(accepted.length, typeof navigator !== 'undefined' ? navigator : {});
  const failed = [];

  async function uploadWorker() {
    while (true) {
      const idx = uploadCursor++;
      if (idx >= accepted.length) return;
      currentIndex = idx + 1;
      const { item: c, index: originalIndex } = accepted[idx];
      const sourceIndex = Number.isInteger(c?.sourceIndex) ? c.sourceIndex : originalIndex;
      if (c.isExisting) {
        compressionDone++;
        reportCompressionProgress();
        const existingIntake = intakeFromCompressed(c, '');
        results[idx] = { imageUrl: c.original, thumbUrl: c.thumbnail, metadata: c.metadata || null, fingerprint: c.fingerprint || '', isExisting: true, sourceIndex, ...(existingIntake ? { intake: existingIntake } : {}) };
      } else if (reuseByIndex.has(originalIndex)) {
        compressionDone++;
        reportCompressionProgress();
        results[idx] = reusedResult(c, originalIndex);
      } else {
        let result = null;
        try {
          result = await resolveImageUrls(calendarId, c, sourceIndex, onBytes, uploadFn, options);
        } catch (error) {
          if (!options.continueOnError) throw error;
          const failure = { index: sourceIndex, file: c?.sourceFile || null, fileName: c?.sourceFile?.name || '', error };
          failed.push(failure);
          if (typeof options.onItemError === 'function') options.onItemError({ ...failure, item: c });
        }
        compressionDone++;
        reportCompressionProgress();
        results[idx] = result ? { ...result, sourceIndex } : null;
      }
    }
  }

  await Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, () => uploadWorker()));
  if (onProgress) onProgress({ pct: 100, remainingSec: 0, current: total, total });
  Object.defineProperty(results, 'failed', { value: failed, enumerable: false, configurable: true });
  Object.defineProperty(results, 'duplicateIndexes', { value: duplicateIndexes, enumerable: false, configurable: true });
  Object.defineProperty(results, 'reusedIndexes', { value: reusedIndexes, enumerable: false, configurable: true });
  return results;
  } finally {
    releaseMediaUploadWakeLock();
  }
}

async function resolveChatImageBatch(calendarId, compressedList, onProgress, options = {}) {
  const profile = options?.profile === 'grid' ? 'grid' : 'chat';
  const tagged = Array.from(compressedList || []).map(item => (
    item && typeof item === 'object' && !item.variantProfile
      ? { ...item, variantProfile: profile }
      : item
  ));
  // Chat photos are Storage files (original + thumb). Never an inline data URL in Firestore.
  return resolveImageBatch(calendarId, tagged, onProgress, uploadChatImageAssets, { requireStorage: true, ...options });
}

async function resolveMemoImageBatch(calendarId, compressedList, onProgress, options = {}) {
  return resolveImageBatch(calendarId, compressedList, onProgress, uploadMemoImageAssets, { requireStorage: true, ...options });
}

// A Storage download URL looks like https://firebasestorage.googleapis.com/...; a fallback
// image is an embedded data: URL. Only the former needs cleanup when a message is deleted.
function isStorageDownloadUrl(url) {
  return typeof url === 'string' && /^https:\/\//.test(url);
}

async function deleteChatImageFromStorage(url) {
  if (!isStorageDownloadUrl(url)) return;
  const storage = getLiveFirebaseStorage() || await ensureFirebaseStorageReady();
  if (!storage) return;
  try {
    await storage.refFromURL(url).delete();
  } catch (e) {
    console.warn('Failed to delete chat image from Storage:', e);
  }
}

// Cleans up every Storage object attached to a message being deleted, covering both the
// legacy single-image fields and the imageUrls/thumbUrls arrays used by multi-image messages.
function deleteAllChatImagesFromStorage(msg) {
  if (!msg) return;
  const urls = new Set();
  if (msg.imageUrl) urls.add(msg.imageUrl);
  if (msg.thumbUrl) urls.add(msg.thumbUrl);
  if (Array.isArray(msg.imageUrls)) msg.imageUrls.forEach(u => u && urls.add(u));
  if (Array.isArray(msg.thumbUrls)) msg.thumbUrls.forEach(u => u && urls.add(u));
  if (msg.smallThumbUrl) urls.add(msg.smallThumbUrl);
  if (Array.isArray(msg.smallThumbUrls)) msg.smallThumbUrls.forEach(u => u && urls.add(u));
  urls.forEach(url => deleteChatImageFromStorage(url));
}

// REST fallback helper for uploading memo image assets to Firebase Storage
function uploadMemoImageAssets(calendarId, compressed, index, onBytes, timeoutMs = 45000) {
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const basePath = `memoImages/${calendarId}/${stamp}_${rand}_${index}`;
  // Memo cards show the photo ~270 CSS px wide (540-800 device px on phones), so the 160px small
  // thumb looked blurry. Memos keep the chat set -- original + 512px card thumb + 160px small --
  // and the card uses the 512px thumb; tiny grid tiles still derive the 160px sibling.
  return uploadImageAssetSet(basePath, compressed, index, onBytes, timeoutMs, 'chat');
}

function uploadAnniversaryImageAssets(calendarId, compressed, index, onBytes, timeoutMs = 45000) {
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const basePath = `anniversaryImages/${calendarId}/${stamp}_${rand}_${index}`;
  return uploadImageAssetSet(basePath, compressed, index, onBytes, timeoutMs, 'grid');
}

// Anniversary photos and culture posters link a stored original like every other upload: photo
// files are never deleted from the app, and the server GC sweep keeps any file an anniversary or
// culture item still points at.
async function resolveAnniversaryImageBatch(calendarId, compressedList, onProgress) {
  return resolveImageBatch(calendarId, compressedList, onProgress, uploadAnniversaryImageAssets, { requireStorage: true });
}

export {
  loadHeicTo, loadHeic2any, sniffImageFormat, withCorrectedImageFile, isHeicFile, isImageUploadFile, getImageUploadCandidates, limitImageUploadSelection, loadImageElement, resetHeicToLoader, resetHeic2anyLoader,
  compressImageToDataUrls, buildMetadataTags, buildBase64FallbackFromCompressed, revokeCompressedObjectUrls,
  imagePreprocessCache, getImagePreprocessCacheKey, rememberPreprocessedImage, forgetPreprocessedImages,
  buildImageFingerprint, rememberKnownImageFingerprints, rememberKnownImageOriginals, hydrateKnownImageFingerprintsForCalendar, lookupKnownImageFingerprintsForCalendar, findTombstonedOriginals, selectNonDuplicateCompressedImages,
  acquireMediaUploadWakeLock, releaseMediaUploadWakeLock, processImageFilesSequentially, chunkResolvedImagesForMessages,
  describeImageProcessingFailures, getImageFilesFromClipboardEvent, appendChatImageFiles, getUploadImageBlobMeta,
  uploadChatImageAssets, uploadInlineChatImageToStorage, readClipboardImageFiles,
  migrateBase64ChatImagesForCalendar, backfillMeetingUploadSourcesForCalendar,
  resolveImageUrls, resolveImageBatch, resolveChatImageBatch, resolveMemoImageBatch,
  isStorageDownloadUrl, deleteChatImageFromStorage, deleteAllChatImagesFromStorage,
  uploadMemoImageAssets, uploadAnniversaryImageAssets, resolveAnniversaryImageBatch
};
