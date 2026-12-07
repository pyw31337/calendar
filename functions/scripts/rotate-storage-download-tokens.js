// One-time privacy migration after deploying registered-user Storage rules and secure-media-access.
// Run from the repository root: node functions/scripts/rotate-storage-download-tokens.js
// Uses the active Firebase Admin Application Default Credentials. This intentionally revokes all
// existing long-lived Firebase download URLs and prevents browser/CDN reuse of cached media.
const { getApps, initializeApp } = require('firebase-admin/app');
const { getStorage } = require('firebase-admin/storage');

if (!getApps().length) initializeApp();

async function main() {
  const bucket = getStorage().bucket('letscalendar-app.firebasestorage.app');
  const [files] = await bucket.getFiles({ autoPaginate: true });
  let changed = 0;
  let cursor = 0;
  const workers = Array.from({ length: 8 }, async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      const [metadata] = await file.getMetadata();
      const custom = { ...(metadata.metadata || {}) };
      if (!custom.firebaseStorageDownloadTokens && metadata.cacheControl === 'private, no-store, max-age=0') continue;
      delete custom.firebaseStorageDownloadTokens;
      await file.setMetadata({
        metadata: custom,
        cacheControl: 'private, no-store, max-age=0'
      });
      changed += 1;
    }
  });
  await Promise.all(workers);
  console.log(`Secured ${changed} Storage objects; revoked download tokens from ${files.length} objects.`);
}

main().catch(error => {
  console.error('Storage privacy migration failed:', error);
  process.exitCode = 1;
});
