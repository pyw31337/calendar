import test from 'node:test';
import assert from 'node:assert/strict';

const media = await import('../src/core/secure-media-access.js');

test('toAuthenticatedStorageMediaUrl strips legacy bearer tokens and normalizes gs:// URLs', () => {
  assert.equal(
    media.toAuthenticatedStorageMediaUrl('https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fkkot%2Fthumb.webp?alt=media&token=old-secret-token'),
    'https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fkkot%2Fthumb.webp?alt=media'
  );
  assert.equal(
    media.toAuthenticatedStorageMediaUrl('gs://metro-live-2918e.firebasestorage.app/memoImages/cw/pic.webp'),
    'https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/memoImages%2Fcw%2Fpic.webp?alt=media'
  );
  assert.equal(media.toAuthenticatedStorageMediaUrl('https://example.com/photo.jpg'), '');
});

test('readSecureStorageBlob fetches Storage object with Firebase ID token and retries once on 401', async () => {
  const calls = [];
  let tokenVersion = 1;
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = {
    auth: () => ({
      currentUser: {
        async getIdToken(forceRefresh) {
          if (forceRefresh) tokenVersion = 2;
          return `id-tok-${tokenVersion}`;
        }
      }
    })
  };
  media.__resetSecureMediaForTests(async (url, init) => {
    calls.push({ url, auth: init?.headers?.Authorization });
    if (calls.length === 1) {
      return { ok: false, status: 401, headers: { get: () => '0' } };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => '4' },
      async blob() {
        return new Blob(['webp'], { type: 'image/webp' });
      }
    };
  });
  try {
    const blob = await media.readSecureStorageBlob(
      'https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2F1.webp?alt=media&token=revoked'
    );
    assert.equal(blob.size, 4);
    assert.deepEqual(calls, [
      {
        url: 'https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2F1.webp?alt=media',
        auth: 'Firebase id-tok-1'
      },
      {
        url: 'https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2F1.webp?alt=media',
        auth: 'Firebase id-tok-2'
      }
    ]);
  } finally {
    media.__resetSecureMediaForTests(null);
    globalThis.firebase = prevFirebase;
  }
});

test('readSecureStorageBlob fails without a signed-in user token', async () => {
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = { auth: () => ({ currentUser: null }) };
  media.__resetSecureMediaForTests(async () => ({ ok: true, status: 200 }));
  try {
    await assert.rejects(
      () => media.readSecureStorageBlob('https://firebasestorage.googleapis.com/v0/b/x/o/a.webp?alt=media'),
      /authenticated media reader unavailable/
    );
  } finally {
    media.__resetSecureMediaForTests(null);
    globalThis.firebase = prevFirebase;
  }
});
