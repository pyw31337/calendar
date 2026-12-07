export const firebaseConfig = {
  apiKey: "AIzaSyArgk0sbRtkktyg_eo7CwTxt9hrfIdXTXQ",
  authDomain: "letscalendar-app.firebaseapp.com",
  projectId: "letscalendar-app",
  storageBucket: "letscalendar-app.firebasestorage.app",
  messagingSenderId: "514184946878",
  appId: "1:514184946878:web:32ea83b5d81752c6c9aaef"
};

/** Initialize the default Firebase app once when the compat SDK is loaded. */
export function ensureFirebaseApp(firebaseGlobal = () => globalThis.firebase) {
  const fb = typeof firebaseGlobal === 'function' ? firebaseGlobal() : firebaseGlobal;
  if (!fb || !Array.isArray(fb.apps)) return fb || null;
  if (typeof globalThis !== 'undefined' && !globalThis.__gatherFirebaseConfig) {
    globalThis.__gatherFirebaseConfig = firebaseConfig;
  }
  if (!fb.apps.length && typeof fb.initializeApp === 'function') {
    fb.initializeApp(firebaseConfig);
  }
  return fb;
}

/** Apply Firestore transport settings once before the first Firestore read/listener. */
export function applyFirestoreTransportSettings(fb) {
  if (!fb || typeof fb.firestore !== 'function') return;
  if (typeof globalThis !== 'undefined' && globalThis.__gatherFirestoreSettingsApplied) return;
  const db = fb.firestore();
  if (!db || typeof db.settings !== 'function') return;
  try {
    const userAgent = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
    const isAppleWebKit = /AppleWebKit/i.test(userAgent)
      && !/(Chrome|Chromium|Edg|OPR|Whale|SamsungBrowser)/i.test(userAgent);
    db.settings({
      merge: true,
      experimentalForceLongPolling: !isAppleWebKit,
      experimentalAutoDetectLongPolling: isAppleWebKit
    });
    if (typeof globalThis !== 'undefined') globalThis.__gatherFirestoreSettingsApplied = true;
  } catch (_) {}
}
