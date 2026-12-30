/**
 * Registered-user Firebase Auth (P2).
 *
 * The Firestore/Storage SDKs pick the signed-in user up by themselves once the auth component
 * is registered; the app's direct REST calls (firestore.googleapis.com) get the ID token via a
 * fetch wrapper installed here, so none of the ~50 call sites need to change.
 */

import { applyFirestoreTransportSettings, ensureFirebaseApp, firebaseConfig } from './firebase-config.js';

const FIRESTORE_REST_PREFIX = 'https://firestore.googleapis.com/';
// A REST call made while sign-in is still in flight waits at most this long for the token.
const TOKEN_WAIT_MS = 1500;

const state = {
  status: 'idle', // idle | loading | signed-in | unavailable
  ready: null,
  auth: null,
  // accountAccess/{uid} 문서 스냅샷(활성 상태·배정된 캘린더 calendarDocIds). 로그인 직후
  // waitForActiveAccount 가 읽은 값을 보관해, 캘린더 진입 게이트(calendar-access-resolver)가
  // 추가 읽기 없이 배정 여부를 알 수 있게 한다.
  accountAccess: null
};

function withTimeout(promise, ms) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise(resolve => { timer = setTimeout(() => resolve(null), ms); })
  ]).finally(() => clearTimeout(timer));
}

export function getAuthStatus() {
  return state.status;
}

/** Current ID token, or '' when there is no signed-in user (never throws). */
export async function getIdTokenSafe() {
  try {
    if (state.status === 'loading' && state.ready) await withTimeout(state.ready, TOKEN_WAIT_MS);
    const user = state.auth && state.auth.currentUser;
    if (!user) return '';
    return (await withTimeout(user.getIdToken(), TOKEN_WAIT_MS)) || '';
  } catch (_) {
    return '';
  }
}

function isFirestoreRestRequest(input) {
  const url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
  return url.startsWith(FIRESTORE_REST_PREFIX);
}

function hasAuthorizationHeader(init) {
  const headers = init && init.headers;
  if (!headers) return false;
  if (typeof headers.has === 'function') return headers.has('Authorization');
  return Object.keys(headers).some(key => key.toLowerCase() === 'authorization');
}

function withAuthorization(init, token) {
  const next = { ...(init || {}) };
  const headers = init && init.headers;
  if (headers && typeof headers.set === 'function') {
    const copy = new Headers(headers);
    copy.set('Authorization', `Bearer ${token}`);
    next.headers = copy;
  } else {
    next.headers = { ...(headers || {}), Authorization: `Bearer ${token}` };
  }
  return next;
}

/**
 * Wrap `target.fetch` so Firestore REST calls carry the signed-in user's ID token. Other
 * requests (Storage download URLs, map tiles, the app's own chunks) pass through untouched.
 */
export function installFirestoreAuthFetch(target = globalThis, getToken = getIdTokenSafe) {
  if (!target || typeof target.fetch !== 'function' || target.fetch.__gatherAuthWrapped) return;
  const baseFetch = target.fetch.bind(target);
  const wrapped = async (input, init) => {
    if (!isFirestoreRestRequest(input) || hasAuthorizationHeader(init) || typeof input !== 'string') {
      return baseFetch(input, init);
    }
    const token = await getToken();
    if (!token) return baseFetch(input, init);
    return baseFetch(input, withAuthorization(init, token));
  };
  wrapped.__gatherAuthWrapped = true;
  target.fetch = wrapped;
}

/**
 * Load Firebase Auth and wait for a registered account. Anonymous sessions are signed out.
 * `loadScript(src)` loads a same-origin vendor script (the app's existing retrying loader).
 */
export function startRegisteredAuth({ loadScript, firebaseGlobal = () => globalThis.firebase } = {}) {
  if (state.ready) return state.ready;
  state.status = 'loading';
  state.ready = (async () => {
    try {
      let fb = ensureFirebaseApp(firebaseGlobal);
      if (!fb || !fb.apps || !fb.apps.length) throw new Error('firebase app not initialized');
      if (typeof fb.auth !== 'function') {
        if (typeof loadScript !== 'function') throw new Error('no script loader');
        await loadScript('vendor/firebase-auth-compat.js');
        fb = firebaseGlobal();
      }
      if (!fb || typeof fb.auth !== 'function') throw new Error('auth sdk unavailable');
      const auth = fb.auth();
      state.auth = auth;
      // The account-management mails (password reset, verification) render in the SDK's
      // language, and this app is Korean-only. Without this the mail follows the browser's
      // Accept-Language, which arrived as English ("Reset your password for ...") on the
      // owner's phone even though the app itself is Korean.
      try { auth.languageCode = 'ko'; } catch (_) {}
      // The SDK keeps the anonymous session on this device, so the same user comes back on
      // every visit instead of a new one per page load.
      if (!auth.currentUser) {
        const initialized = await withTimeout(new Promise((resolve, reject) => {
          let stop = () => {};
          let settled = false;
          const finish = callback => value => {
            if (settled) return;
            settled = true;
            stop();
            callback(value);
          };
          stop = auth.onAuthStateChanged(finish(resolve), finish(reject));
          if (settled) stop();
        }).then(() => true), 10000);
        if (initialized !== true) throw new Error('Firebase Auth 초기 상태 확인 시간이 초과되었습니다.');
      }
      if (auth.currentUser?.isAnonymous) await auth.signOut();
      const user = auth.currentUser;
      if (!user) {
        state.status = 'signed-out';
        state.accountAccess = null;
        return state.status;
      }
      // Firestore compat is loaded lazily only for signed-in users. main.jsx no longer
      // puts it on the critical path of a signed-out landing visit; it is awaited here before
      // waitForActiveAccount() reads accountAccess/{uid} (and before app-main's data layer).
      if (typeof fb.firestore !== 'function') {
        if (typeof loadScript !== 'function') throw new Error('no script loader');
        await loadScript('vendor/firebase-firestore-compat.js');
        fb = firebaseGlobal();
        if (!fb || typeof fb.firestore !== 'function') throw new Error('firestore sdk unavailable');
      }
      state.status = await waitForActiveAccount(fb, user);
    } catch (err) {
      state.status = 'unavailable';
      try { console.info('[auth] registered sign-in unavailable:', err && (err.code || err.message)); } catch (_) {}
    }
    return state.status;
  })();
  return state.ready;
}

async function waitForActiveAccount(firebase, user) {
  applyFirestoreTransportSettings(firebase);
  const db = firebase.firestore();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      const snapshot = await db.collection('accountAccess').doc(user.uid).get();
      if (snapshot.exists) {
        const data = snapshot.data() || {};
        state.accountAccess = data;
        if (data.active === true) {
          // 가입은 승인 없이 바로 활성화된다. 다만 calendarDocIds 가 빈 배열이면(이름이 어느 캘린더
          // 참여자와도 맞지 않은 새 가입자) 관리자가 배정할 때까지 열 수 있는 캘린더가 없다.
          return data.fullAccess === true || (Array.isArray(data.calendarDocIds) && data.calendarDocIds.length > 0) ? 'authorized' : 'no-calendar';
        }
        return 'disabled';
      }
    } catch (_) {
      return 'unavailable';
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return 'registration-pending';
}

/**
 * 가입 화면용: 입력한 이름이 어느 캘린더 참여자와 맞는지 캘린더 제목만 받아 온다 (로그인 전 호출).
 * 반환: { status: 'matched', titles } | { status: 'unmatched', titles: [] }
 *      | { status: 'short', titles: [] } | { status: 'unavailable', titles: [] }
 * 서버가 응답하지 못하면 'unavailable' — 호출한 쪽은 이 경우 가입을 막지 않는다.
 */
export async function lookupCalendarsByName(name, { fetchImpl = globalThis.fetch, projectId = firebaseConfig.projectId, signal } = {}) {
  const trimmed = String(name || '').trim();
  // 전체 이름이 정확히 3자 이상이어야 자동 매칭된다(함수 쪽 MIN_NAME_LENGTH 와 같다).
  // 두 글자 이하 이름은 서버에 묻지 않고 짧은 이름으로 처리한다.
  if (trimmed.replace(/[\s·•._-]+/g, '').length < 3) return { status: 'short', titles: [] };
  if (typeof fetchImpl !== 'function') return { status: 'unavailable', titles: [] };
  try {
    const response = await fetchImpl(`https://asia-northeast3-${encodeURIComponent(projectId)}.cloudfunctions.net/lookupCalendarsByName`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
      signal
    });
    if (!response || !response.ok) return { status: 'unavailable', titles: [] };
    const data = await response.json();
    if (!data || data.ok !== true) return { status: 'unavailable', titles: [] };
    if (data.tooShort) return { status: 'short', titles: [] };
    const titles = (Array.isArray(data.matches) ? data.matches : []).map(item => String(item?.title || '').trim()).filter(Boolean);
    return titles.length ? { status: 'matched', titles } : { status: 'unmatched', titles: [] };
  } catch (_) {
    return { status: 'unavailable', titles: [] };
  }
}

export function getFirebaseAuth() {
  return state.auth;
}

/** 로그인 직후 읽어 둔 accountAccess/{uid} 문서 데이터(없으면 null). */
export function getAccountAccess() {
  return state.accountAccess;
}

export async function signInWithEmail(email, password) {
  if (!state.auth) throw new Error('Firebase Authentication is not ready');
  return state.auth.signInWithEmailAndPassword(String(email || '').trim(), String(password || ''));
}

export async function createEmailAccount(email, password, displayName = '') {
  if (!state.auth) throw new Error('Firebase Authentication is not ready');
  // 이름은 필수다. 화면(auth-gate)에서만 막으면 다른 호출 경로가 이름 없는 계정을 만든다.
  // 계정을 만들기 전에 검사한다.
  const name = String(displayName || '').trim().slice(0, 80);
  if (!name) {
    const error = new Error('이름을 입력해 주세요.');
    error.code = 'auth/missing-display-name';
    throw error;
  }
  const credential = await state.auth.createUserWithEmailAndPassword(String(email || '').trim(), String(password || ''));
  try {
    if (typeof credential.user?.updateProfile !== 'function') throw new Error('profile update unavailable');
    await credential.user.updateProfile({ displayName: name });
  } catch (error) {
    // 이름을 저장하지 못했다면 이름 없는 계정이 남지 않도록 방금 만든 계정을 되돌린다.
    try { await credential.user.delete(); } catch (_) { try { await state.auth.signOut(); } catch (__) { /* best-effort */ } }
    const failure = new Error('이름을 저장하지 못해 가입을 완료하지 못했습니다. 다시 시도해 주세요.');
    failure.code = 'auth/display-name-not-saved';
    throw failure;
  }
  if (credential.user && !credential.user.emailVerified && typeof credential.user.sendEmailVerification === 'function') {
    credential.user.sendEmailVerification().catch(() => {});
  }
  return credential;
}

export async function sendVerificationEmail() {
  const user = state.auth?.currentUser;
  if (!user || typeof user.sendEmailVerification !== 'function') {
    throw new Error('이메일 인증을 보낼 로그인 계정이 없습니다.');
  }
  await user.sendEmailVerification();
}

/**
 * Where the reset mail's "continue" button lands. Without this Firebase keeps the user on
 * letscalendar-app.firebaseapp.com after the change, which is a dead "Site Not Found" page —
 * the reset looked like it had failed. Coming back to /calendar/?reset=1 puts them on the
 * login screen with a confirmation instead.
 */
function passwordResetActionCodeSettings() {
  const loc = globalThis.location;
  if (!loc || typeof loc.origin !== 'string' || !/^https?:/.test(loc.origin)) return undefined;
  const path = typeof loc.pathname === 'string' ? loc.pathname : '/';
  const url = `${loc.origin}${path}${path.includes('?') ? '&' : '?'}reset=1`;
  return { url, handleCodeInApp: false };
}

export async function sendPasswordReset(email) {
  if (!state.auth) throw new Error('Firebase Authentication is not ready');
  const trimmed = String(email || '').trim();
  if (!trimmed) throw new Error('비밀번호를 재설정할 이메일을 입력해 주세요.');
  const actionCodeSettings = passwordResetActionCodeSettings();
  await state.auth.sendPasswordResetEmail(trimmed, actionCodeSettings);
}

/**
 * "로그인 상태 유지" 체크박스용 세션 지속 방식(auth-gate.js에서 호출).
 * Firebase 기본값은 local(브라우저를 닫아도 로그인 유지)이므로, 체크 해제는
 * 로그인/회원가입/Google 팝업 전에 setPersistence('session')으로 명시해야
 * 한다. compat SDK의 Persistence enum이 있으면 쓰고, 없으면 문자열
 * ('local'/'session')을 그대로 넘긴다. 이 SDK도 같은 문자열 값을 쓴다.
 */
export async function setAuthPersistence(kind = 'local') {
  if (!state.auth) throw new Error('Firebase Authentication is not ready');
  if (typeof state.auth.setPersistence !== 'function') return;
  const Persistence = globalThis.firebase?.auth?.Auth?.Persistence;
  const value = Persistence
    ? (kind === 'session' ? Persistence.SESSION : Persistence.LOCAL)
    : (kind === 'session' ? 'session' : 'local');
  await state.auth.setPersistence(value);
}

export async function signInWithGoogle() {
  if (!state.auth) throw new Error('Firebase Authentication is not ready');
  const firebase = globalThis.firebase;
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return state.auth.signInWithPopup(provider);
}

export async function signOutRegisteredUser() {
  if (state.auth) await state.auth.signOut();
  else await globalThis.firebase?.auth?.()?.signOut?.();
  state.status = 'signed-out';
  state.accountAccess = null;
}

export async function signOutToAuthGate(baseUrl = '') {
  await signOutRegisteredUser();
  try { globalThis.localStorage?.removeItem('gather_last_active_cal_id'); } catch (_) {}
  if (typeof globalThis.location !== 'undefined') {
    if (baseUrl) globalThis.location.assign(baseUrl);
    else globalThis.location.reload();
  }
}

export function watchAccountAccess(onRevoked) {
  const user = state.auth?.currentUser;
  if (!user || user.isAnonymous || typeof onRevoked !== 'function') return () => {};
  try {
    return globalThis.firebase.firestore().collection('accountAccess').doc(user.uid).onSnapshot(snapshot => {
      if (snapshot.exists) state.accountAccess = snapshot.data() || null;
      if (!snapshot.exists || snapshot.data()?.active !== true) {
        state.status = 'disabled';
        Promise.resolve(state.auth.signOut()).finally(onRevoked);
      }
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

// Test-only reset.
export function __resetAuthStateForTests() {
  state.status = 'idle';
  state.ready = null;
  state.auth = null;
  state.accountAccess = null;
}
