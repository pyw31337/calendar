import test from 'node:test';
import assert from 'node:assert/strict';

const auth = await import('../src/core/app-auth.js');

function fakeTarget(statusFor = () => 200) {
  const calls = [];
  const target = {
    fetch: async (input, init) => {
      calls.push({ input, headers: { ...((init && init.headers) || {}) } });
      return { status: statusFor(input, init) };
    }
  };
  return { target, calls };
}

const FS = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/calendars/cal_x:runQuery';

test('Firestore REST calls get the ID token; everything else passes through untouched', async () => {
  const { target, calls } = fakeTarget();
  auth.installFirestoreAuthFetch(target, async () => 'tok');
  await target.fetch(FS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  await target.fetch('https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media&token=t');
  await target.fetch('/calendar/assets/app.js');
  assert.equal(calls[0].headers.Authorization, 'Bearer tok');
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
  assert.equal(calls[1].headers.Authorization, undefined);
  assert.equal(calls[2].headers.Authorization, undefined);
});

test('no signed-in user: the request is sent exactly as before', async () => {
  const { target, calls } = fakeTarget();
  auth.installFirestoreAuthFetch(target, async () => '');
  await target.fetch(FS, { method: 'POST', body: '{}' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.Authorization, undefined);
});

test('a rejected token is never retried without authentication', async () => {
  const { target, calls } = fakeTarget((input, init) => (init && init.headers && init.headers.Authorization ? 401 : 200));
  auth.installFirestoreAuthFetch(target, async () => 'expired');
  const res = await target.fetch(FS, { method: 'POST', body: '{}' });
  assert.equal(res.status, 401);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.Authorization, 'Bearer expired');
});

test('the wrapper installs once and keeps caller-provided Authorization headers', async () => {
  const { target, calls } = fakeTarget();
  auth.installFirestoreAuthFetch(target, async () => 'tok');
  const first = target.fetch;
  auth.installFirestoreAuthFetch(target, async () => 'other');
  assert.equal(target.fetch, first);
  await target.fetch(FS, { headers: { Authorization: 'Bearer admin' } });
  assert.equal(calls[0].headers.Authorization, 'Bearer admin');
});

test('registered sign-in failure resolves to "unavailable" instead of throwing', async () => {
  auth.__resetAuthStateForTests();
  const status = await auth.startRegisteredAuth({ firebaseGlobal: () => undefined });
  assert.equal(status, 'unavailable');
  assert.equal(await auth.getIdTokenSafe(), '');
});

test('anonymous sessions are signed out and never receive service access', async () => {
  auth.__resetAuthStateForTests();
  const fakeAuth = {
    currentUser: { isAnonymous: true },
    async signOut() { this.currentUser = null; },
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; }
  };
  const fb = { apps: [{}], auth: () => fakeAuth };
  const status = await auth.startRegisteredAuth({ firebaseGlobal: () => fb });
  assert.equal(status, 'signed-out');
  assert.equal(await auth.getIdTokenSafe(), '');
});

test('an active registered account is required before the app can start', async () => {
  auth.__resetAuthStateForTests();
  const user = { uid: 'member-1', isAnonymous: false, getIdToken: async () => 'member-token' };
  const fakeAuth = { currentUser: user, onAuthStateChanged() { return () => {}; } };
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ active: true, calendarDocIds: ['cal_cw'] }) }) }) }) };
  const fb = { apps: [{}], auth: () => fakeAuth, firestore: () => db };
  const status = await auth.startRegisteredAuth({ firebaseGlobal: () => fb });
  assert.equal(status, 'authorized');
  assert.equal(await auth.getIdTokenSafe(), 'member-token');
});

test('startRegisteredAuth initializes Firebase app when compat SDK is loaded but uninitialized', async () => {
  auth.__resetAuthStateForTests();
  let initializedWith = null;
  const user = { uid: 'member-2', isAnonymous: false, getIdToken: async () => 'google-token' };
  const fakeAuth = { currentUser: user, onAuthStateChanged() { return () => {}; } };
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ active: true, calendarDocIds: ['cal_cw'] }) }) }) }) };
  const fb = {
    apps: [],
    initializeApp(cfg) {
      initializedWith = cfg;
      this.apps.push({ options: cfg });
    },
    auth: () => fakeAuth,
    firestore: () => db
  };
  const status = await auth.startRegisteredAuth({ firebaseGlobal: () => fb });
  assert.equal(status, 'authorized');
  assert.equal(initializedWith?.projectId, 'letscalendar-app');
});

test('signInWithGoogle invokes GoogleAuthProvider with account selection prompt', async () => {
  auth.__resetAuthStateForTests();
  const calls = [];
  class FakeGoogleAuthProvider {
    setCustomParameters(params) { calls.push(['params', params]); }
  }
  const fakeAuth = {
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; },
    async signInWithPopup(provider) {
      calls.push(['popup', provider instanceof FakeGoogleAuthProvider]);
      return { user: { uid: 'g-1' } };
    }
  };
  const prevFirebase = globalThis.firebase;
  globalThis.firebase = {
    apps: [{}],
    auth: Object.assign(() => fakeAuth, { GoogleAuthProvider: FakeGoogleAuthProvider })
  };
  try {
    const status = await auth.startRegisteredAuth();
    assert.equal(status, 'signed-out');
    const result = await auth.signInWithGoogle();
    assert.equal(result.user.uid, 'g-1');
    assert.deepEqual(calls, [
      ['params', { prompt: 'select_account' }],
      ['popup', true]
    ]);
  } finally {
    globalThis.firebase = prevFirebase;
  }
});

test('sendPasswordReset trims email and rejects blank input', async () => {
  auth.__resetAuthStateForTests();
  const sent = [];
  const fakeAuth = {
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; },
    async sendPasswordResetEmail(email, settings) { sent.push([email, settings]); }
  };
  await auth.startRegisteredAuth({ firebaseGlobal: () => ({ apps: [{}], auth: () => fakeAuth }) });
  await assert.rejects(() => auth.sendPasswordReset('   '), /이메일/);
  const prevLocation = globalThis.location;
  globalThis.location = { origin: 'https://pyw31337.github.io', pathname: '/calendar/' };
  try {
    await auth.sendPasswordReset('  user@example.com ');
  } finally {
    globalThis.location = prevLocation;
  }
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'user@example.com');
  // The reset mail must return the user to the app (not Firebase's bare action page).
  const settings = sent[0][1];
  assert.equal(settings.handleCodeInApp, false);
  assert.equal(settings.url, 'https://pyw31337.github.io/calendar/?reset=1');
});

test('setAuthPersistence maps remember-me to Firebase persistence', async () => {
  auth.__resetAuthStateForTests();
  const persisted = [];
  const fakeAuth = {
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; },
    async setPersistence(value) { persisted.push(value); }
  };
  await auth.startRegisteredAuth({ firebaseGlobal: () => ({ apps: [{}], auth: () => fakeAuth }) });
  await auth.setAuthPersistence('session');
  await auth.setAuthPersistence('local');
  assert.deepEqual(persisted, ['session', 'local']);
});

test('setAuthPersistence is a no-op when the SDK has no setPersistence', async () => {
  auth.__resetAuthStateForTests();
  const fakeAuth = {
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; }
  };
  await auth.startRegisteredAuth({ firebaseGlobal: () => ({ apps: [{}], auth: () => fakeAuth }) });
  await auth.setAuthPersistence('session');
});

async function authWith(fakeAuth) {
  auth.__resetAuthStateForTests();
  await auth.startRegisteredAuth({ firebaseGlobal: () => ({ apps: [{}], auth: () => fakeAuth }) });
}

test('email sign-up requires a name and creates no account without one', async () => {
  let created = 0;
  await authWith({
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; },
    async createUserWithEmailAndPassword() { created += 1; return { user: {} }; }
  });
  for (const blank of ['', '   ', undefined, null]) {
    await assert.rejects(() => auth.createEmailAccount('a@b.co', 'secret1', blank), { code: 'auth/missing-display-name' });
  }
  assert.equal(created, 0);
});

test('email sign-up saves the trimmed name on the new account', async () => {
  const profiles = [];
  await authWith({
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; },
    async createUserWithEmailAndPassword() {
      return { user: { emailVerified: true, async updateProfile(p) { profiles.push(p); } } };
    }
  });
  await auth.createEmailAccount('a@b.co', 'secret1', '  박영우  ');
  assert.deepEqual(profiles, [{ displayName: '박영우' }]);
});

test('a failed name save removes the just-created account instead of leaving a nameless one', async () => {
  let deleted = false;
  await authWith({
    currentUser: null,
    onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; },
    async createUserWithEmailAndPassword() {
      return { user: { async updateProfile() { throw new Error('offline'); }, async delete() { deleted = true; } } };
    }
  });
  await assert.rejects(() => auth.createEmailAccount('a@b.co', 'secret1', '박영우'), { code: 'auth/display-name-not-saved' });
  assert.equal(deleted, true);
});

function fetchReturning(body, ok = true) {
  return async () => ({ ok, json: async () => body });
}

test('lookupCalendarsByName reports matched calendar titles, no match, short and unavailable', async () => {
  const run = (impl, name = '송은혜') => auth.lookupCalendarsByName(name, { fetchImpl: impl, projectId: 'p' });
  assert.deepEqual(await run(fetchReturning({ ok: true, matches: [{ title: '모아엘가' }] })), { status: 'matched', titles: ['모아엘가'] });
  assert.deepEqual(await run(fetchReturning({ ok: true, matches: [] })), { status: 'unmatched', titles: [] });
  assert.deepEqual(await run(fetchReturning({ ok: true, matches: [], tooShort: true })), { status: 'short', titles: [] });
  assert.deepEqual(await run(fetchReturning({}, false)), { status: 'unavailable', titles: [] });
  assert.deepEqual(await run(async () => { throw new Error('offline'); }), { status: 'unavailable', titles: [] });
  let called = false;
  assert.deepEqual(await run(async () => { called = true; }, '김'), { status: 'short', titles: [] });
  assert.deepEqual(await run(async () => { called = true; }, '유리'), { status: 'short', titles: [] });
  assert.equal(called, false);
});

test('lookupCalendarsByName posts only the name to the Seoul function', async () => {
  let seen;
  await auth.lookupCalendarsByName('  송은혜 ', {
    projectId: 'proj', fetchImpl: async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ ok: true, matches: [] }) }; }
  });
  assert.equal(seen.url, 'https://asia-northeast3-proj.cloudfunctions.net/lookupCalendarsByName');
  assert.equal(seen.init.method, 'POST');
  assert.deepEqual(JSON.parse(seen.init.body), { name: '송은혜' });
});

test('an active account with an empty calendar assignment reports no-calendar; inactive stays disabled', async () => {
  for (const [data, expected] of [
    [{ active: true, calendarDocIds: [] }, 'no-calendar'],
    [{ active: true, calendarDocIds: ['cal_a'] }, 'authorized'],
    [{ active: false }, 'disabled'],
    [{ active: true }, 'no-calendar'],
    [{ active: true, fullAccess: true }, 'authorized']
  ]) {
    auth.__resetAuthStateForTests();
    const user = { uid: 'x', isAnonymous: false, getIdToken: async () => 't' };
    const fakeAuth = { currentUser: user, onAuthStateChanged() { return () => {}; } };
    const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => data }) }) }) };
    const status = await auth.startRegisteredAuth({ firebaseGlobal: () => ({ apps: [{}], auth: () => fakeAuth, firestore: () => db }) });
    assert.equal(status, expected, JSON.stringify(data));
    assert.deepEqual(auth.getAccountAccess() || null, data, 'accountAccess snapshot is kept for the calendar gate');
  }
  auth.__resetAuthStateForTests();
});

test('signed-out visits never request the Firestore compat bundle', async () => {
  auth.__resetAuthStateForTests();
  const seen = [];
  const fakeAuth = { currentUser: null, onAuthStateChanged(cb) { Promise.resolve().then(() => cb(null)); return () => {}; } };
  const status = await auth.startRegisteredAuth({
    loadScript: async src => { seen.push(src); },
    firebaseGlobal: () => ({ apps: [{}], auth: () => fakeAuth })
  });
  assert.equal(status, 'signed-out');
  assert.deepEqual(seen, [], 'the landing/auth-gate path must not load firestore');
});

test('a signed-in user loads Firestore compat lazily before reading accountAccess', async () => {
  auth.__resetAuthStateForTests();
  const user = { uid: 'member-3', isAnonymous: false, getIdToken: async () => 'tok' };
  const fakeAuth = { currentUser: user, onAuthStateChanged() { return () => {}; } };
  const calls = [];
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ active: true, calendarDocIds: ['cal_cw'] }) }) }) }) };
  let fb = { apps: [{}], auth: () => fakeAuth };
  const status = await auth.startRegisteredAuth({
    firebaseGlobal: () => fb,
    loadScript: async src => {
      calls.push(src);
      if (src.includes('firebase-firestore-compat')) fb = { ...fb, firestore: () => db };
    }
  });
  assert.equal(status, 'authorized');
  assert.deepEqual(calls, ['vendor/firebase-firestore-compat.js']);
});
