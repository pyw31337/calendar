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

test('readSecureStorageBlob does not force-refresh auth token on 403', async () => {
  const forceFlags = [];
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = {
    auth: () => ({
      currentUser: {
        async getIdToken(forceRefresh) {
          forceFlags.push(Boolean(forceRefresh));
          return 'id-tok-1';
        }
      }
    })
  };
  media.__resetSecureMediaForTests(async () => ({
    ok: false,
    status: 403,
    headers: { get: () => '0' }
  }));
  try {
    await assert.rejects(
      () => media.readSecureStorageBlob('https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2F403.webp?alt=media'),
      /storage read failed \(403\)/
    );
    assert.deepEqual(forceFlags, [false]);
  } finally {
    media.__resetSecureMediaForTests(null);
    globalThis.firebase = prevFirebase;
  }
});

test('concurrent 401 reads share a single forced getIdToken refresh', async () => {
  let forcedCount = 0;
  let version = 1;
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = {
    auth: () => ({
      currentUser: {
        async getIdToken(forceRefresh) {
          if (forceRefresh) {
            forcedCount += 1;
            await new Promise((r) => setTimeout(r, 15));
            version = 2;
          }
          return `id-tok-${version}`;
        }
      }
    })
  };
  media.__resetSecureMediaForTests(async (_url, init) => {
    if (init?.headers?.Authorization === 'Firebase id-tok-1') {
      return { ok: false, status: 401, headers: { get: () => '0' } };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => '2' },
      async blob() {
        return new Blob(['ok'], { type: 'image/webp' });
      }
    };
  });
  try {
    const blobs = await Promise.all([
      media.readSecureStorageBlob('https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2Fa.webp?alt=media'),
      media.readSecureStorageBlob('https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2Fb.webp?alt=media'),
      media.readSecureStorageBlob('https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2Fc.webp?alt=media')
    ]);
    assert.equal(blobs.length, 3);
    assert.equal(forcedCount, 1);
  } finally {
    media.__resetSecureMediaForTests(null);
    globalThis.firebase = prevFirebase;
  }
});

test('resolveCachedObjectUrl memoizes 403/404 failures and resets when signed-in uid changes', async () => {
  let currentUid = 'uid-a';
  let fetchCount = 0;
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = {
    auth: () => ({
      currentUser: {
        uid: currentUid,
        async getIdToken() {
          return `tok-${currentUid}`;
        }
      }
    })
  };
  media.__resetSecureMediaForTests(async () => {
    fetchCount += 1;
    return { ok: false, status: 403, headers: { get: () => '0' } };
  });
  try {
    const url = 'https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2Fdeny.webp?alt=media';
    await assert.rejects(() => media.resolveCachedObjectUrl(url), /storage read failed \(403\)/);
    await assert.rejects(() => media.resolveCachedObjectUrl(url), /storage read failed \(403\)/);
    assert.equal(fetchCount, 1);

    currentUid = 'uid-b';
    await assert.rejects(() => media.resolveCachedObjectUrl(url), /storage read failed \(403\)/);
    assert.equal(fetchCount, 2);
  } finally {
    media.__resetSecureMediaForTests(null);
    globalThis.firebase = prevFirebase;
  }
});

test('readSecureStorageBlob bounds concurrent fetches to prevent tab freezes', async () => {
  let inflight = 0;
  let peakInflight = 0;
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = {
    auth: () => ({
      currentUser: {
        uid: 'uid-conc',
        async getIdToken() {
          return 'tok-conc';
        }
      }
    })
  };
  media.__resetSecureMediaForTests(async () => {
    inflight += 1;
    if (inflight > peakInflight) peakInflight = inflight;
    await new Promise(r => setTimeout(r, 10));
    inflight -= 1;
    return {
      ok: true,
      status: 200,
      headers: { get: () => '2' },
      async blob() {
        return new Blob(['ok'], { type: 'image/webp' });
      }
    };
  });
  try {
    const requests = Array.from({ length: 20 }, (_, i) =>
      media.readSecureStorageBlob(`https://firebasestorage.googleapis.com/v0/b/metro-live-2918e.firebasestorage.app/o/chatImages%2Fjhair%2Fitem-${i}.webp?alt=media`)
    );
    const blobs = await Promise.all(requests);
    assert.equal(blobs.length, 20);
    assert.ok(peakInflight <= 8, `expected peak concurrency <= 8, got ${peakInflight}`);
    assert.ok(peakInflight >= 2, `expected concurrent batching, got ${peakInflight}`);
  } finally {
    media.__resetSecureMediaForTests(null);
    globalThis.firebase = prevFirebase;
  }
});
