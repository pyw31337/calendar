import './react-globals.js';
// Pretendard is the only UI typeface; hierarchy comes from weights (400-800), not families.
// The variable dynamic-subset face is bundled (no font CDN): each of its unicode-range subsets
// is fetched only when the page uses those glyphs, with font-display: swap so the system
// fallback in --font-sans renders immediately when offline or while a subset is loading.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './app.css';
import './ui/celebrate-confetti.js';
import { installStaleChunkRecovery } from './core/stale-chunk-recovery.js';
import { installOverlayExitMotion } from './core/overlay-exit-motion.js';
import { installFieldShape } from './core/field-shape.js';
import { installCanonicalAddress } from './core/app-address.js';

// One short address per page with only this calendar's id in it (/calendar/app/cw/content/);
// tidies old bookmarks (?shell=v2&id=…&tab=records&sub=content) before anything reads the URL.
installCanonicalAddress(window);

// A deploy while this tab was open leaves it asking for chunk names that no longer exist the
// first time it opens a lazy screen; reload once to pick up the current build.
const reloadForStaleChunk = installStaleChunkRecovery(window);
function recoverStaleChunk(err) {
  try { reloadForStaleChunk(err); } catch (_) {}
}

const BOOT_RETRY_KEY = 'gather_boot_auto_retry';
const FIREBASE_SDK_VERSION = (() => {
  if (typeof window !== 'undefined' && window.__GATHER_FIREBASE_SDK_VERSION) {
    return window.__GATHER_FIREBASE_SDK_VERSION;
  }
  let version;
  try {
    const url = new URL(import.meta.url, window.location.href);
    version = `${url.pathname.split('/').pop() || ''}${url.search || ''}`;
  } catch (_) {
    version = String(Date.now());
  }
  if (typeof window !== 'undefined') window.__GATHER_FIREBASE_SDK_VERSION = version;
  return version;
})();
const firebaseScriptLoadPromises = new Map();

function resolveFirebaseSdkUrl(src) {
  // document.baseURI: under /app/<id>/ the page's <base> points vendor/ at the site root.
  const absolute = new URL(src, document.baseURI || window.location.href);
  absolute.searchParams.set('v', FIREBASE_SDK_VERSION);
  return absolute.toString();
}

function dismissSplashScreen() {
  const splash = document.getElementById('app-splash');
  if (!splash) return;
  // If PC / desktop, dismiss and remove immediately without 1s splash delay to avoid flickering
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isPC = !isMobile ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('is-pc-device')) ||
    (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)').matches);
  const isSplashDemo = typeof window !== 'undefined' && (window.location.search.includes('splash') || window.location.search.includes('demo'));
  if (isPC && !isSplashDemo) {
    try { splash.remove(); } catch (_) {}
    return;
  }
  // Splash timing: at least ~1s for the glint flare and shimmer title, then an extra 0.5s hold
  // once the app is ready so the splash never flashes by (2026-10 request: show it 0.5s longer).
  const MIN_SPLASH_MS = 1050;
  const READY_HOLD_MS = 500;
  const startTime = (typeof window !== 'undefined' && window.__GATHER_SPLASH_START__) || Date.now();
  const elapsed = Date.now() - startTime;
  const remaining = Math.max(0, MIN_SPLASH_MS - elapsed) + READY_HOLD_MS;
  setTimeout(() => {
    splash.classList.add('is-hidden');
    setTimeout(() => {
      try { splash.remove(); } catch (_) {}
    }, 580);
  }, remaining);
}

// `keepSplash`: the ordinary "loading" status sits behind the splash (index.html), which
// dismissSplashScreen() fades out once the app is ready. boot() used to call this first thing
// and that removed the splash ~0.2-0.5s after launch, so phones saw a gray "불러오는 중…" line
// instead of the splash. Retry/failure messages still take the splash down so they are seen.
function showBootStatus(msg, { keepSplash = false } = {}) {
  const splash = document.getElementById('app-splash');
  if (splash && !keepSplash) {
    try { splash.remove(); } catch (_) {}
  }
  const root = document.getElementById('root');
  if (!root || root.dataset.booted === '1') return;
  root.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;color:#64748B;font-size:0.88rem;">${msg}</div>`;
}

// index.html used to load these as plain synchronous <head> <script src> tags, which browsers
// never retry on failure -- one transient network hiccup meant window.firebase stayed undefined
// for the rest of that page load, with no error surfaced anywhere (app-firebase-data.js's own
// firebase.initializeApp() call is wrapped in a try/catch that just console.warns and lets the
// app boot in a silently Firebase-less state: no calendar data, no chat, no gallery, nothing
// that reads from Firestore, but otherwise a normally-rendering page). A cold app launch (Android
// "홈 화면에 추가" WebAPK icon, opened after the OS froze/killed the process) is far more likely
// to hit exactly that kind of brief network-not-ready window than a tab in an already-warm
// browser, which is why this consistently showed up as "installed app can't load anything" while
// the same site in a regular tab worked fine. Retrying (like the HEIC CDN fallbacks and boot()'s
// own dynamic-import reload already do elsewhere in this app) turns that transient failure into a
// short delay instead of a silent, permanent no-data state.
// Bounded so a script request that neither fires onload nor onerror (stalls indefinitely on a
// bad connection instead of failing outright) can't hang loadFirebaseSdk forever -- without this
// a single stuck request meant boot() never reached __gatherStartApp() at all.
function loadScriptOnce(src, timeoutMs = 8000) {
  const resolvedSrc = resolveFirebaseSdkUrl(src);
  const inflight = firebaseScriptLoadPromises.get(resolvedSrc);
  if (inflight) return inflight;
  const promise = new Promise((resolve, reject) => {
    let settled = false;
    const el = document.createElement('script');
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      // A PC Whale user's console showed "Firebase is already defined in the global scope"
      // followed by Firestore permanently refusing to reapply its transport settings -- traced
      // to exactly this: a slow-but-not-actually-failed request outliving its timeout, so
      // loadScriptWithRetry fires a second <script> tag for the same file while the first is
      // still in flight, and BOTH eventually execute (each redefining window.firebase from
      // scratch). Detaching this element's handlers and removing it from the document before
      // rejecting stops it from executing later if the response does eventually arrive.
      el.onload = null;
      el.onerror = null;
      el.remove();
      firebaseScriptLoadPromises.delete(resolvedSrc);
      reject(new Error(`script load timed out: ${resolvedSrc}`));
    }, timeoutMs);
    el.src = resolvedSrc;
    el.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      firebaseScriptLoadPromises.delete(resolvedSrc);
      resolve();
    };
    el.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      firebaseScriptLoadPromises.delete(resolvedSrc);
      reject(new Error(`script load failed: ${resolvedSrc}`));
    };
    document.head.appendChild(el);
  });
  firebaseScriptLoadPromises.set(resolvedSrc, promise);
  return promise;
}
async function loadScriptWithRetry(src, timeoutMs, attempts = 3, delayMs = 700) {
  let lastErr;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await loadScriptOnce(src, timeoutMs);
      return;
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  console.warn('[P6] Firebase SDK script failed to load after retries -- app will boot without Firestore/Storage:', lastErr);
}
// firebase-app-compat.js must finish (it defines window.firebase itself) before the other two
// compat scripts, which only extend that existing global, can run -- kept sequential to match the
// same execution order the removed <head> <script> tags guaranteed by HTML parse order.
//
// Vendored under vendor/ (see public-vite/vendor/, copied into dist/ by
// copy-static-to-dist.mjs) and loaded as a same-origin relative path instead of from
// www.gstatic.com. A live diagnostic report (the "연결 오류" toast now includes the actual
// failure reason -- see app-firebase-data.js's attemptFirebaseInit) confirmed a real device
// consistently got `window.firebase undefined` even after every timeout/retry adjustment tried
// here, meaning the SDK script itself was never reaching that browser at all -- something on
// that network path (DNS-level filtering, a privacy resolver, an extension) was blocking
// www.gstatic.com specifically, while the site's own origin loaded fine. No amount of waiting or
// retrying fixes a route that's actually blocked; serving these files from the same origin as
// the rest of the app removes the separate CDN dependency entirely. Per-file timeouts are kept
// (not one flat value) since firebase-firestore-compat.js is ~340KB, about 8-12x the other two
// files (~29KB / ~40KB).
async function loadFirebaseSdk() {
  // index.html preloads firebase-app-compat.js with defer. Only load a missing piece here;
  // injecting every file again used to race the deferred tags and could replace window.firebase
  // while app-firebase-data.js was initializing, leaving some browsers with no usable SDK.
  //
  // firebase-firestore-compat.js (~344 KB / ~101 KB gzip) is deliberately NOT loaded here:
  // a signed-out visit only needs Auth to determine the landing/auth-gate screen. app-auth.js
  // loads the Firestore compat bundle once a signed-in user actually exists, right before it
  // reads accountAccess/{uid}. That keeps the bundle off the landing path without changing the
  // signed-in boot sequence (it is still awaited before app-main imports app-firebase-data).
  if (typeof window.firebase === 'undefined') {
    await loadScriptWithRetry('vendor/firebase-app-compat.js', 12000);
  }
}

// Storage is upload-only and is not required to render or read any screen. Loading it during
// every cold start added another script request to the critical path, even for read-only users.
// Keep one shared lazy loader so the first image upload can initialize it without racing or
// duplicating requests.
let firebaseStorageSdkLoadPromise = null;
function loadFirebaseStorageSdk() {
  if (typeof window.firebase !== 'undefined' && typeof window.firebase.storage === 'function') {
    return Promise.resolve();
  }
  if (!firebaseStorageSdkLoadPromise) {
    firebaseStorageSdkLoadPromise = loadScriptWithRetry('vendor/firebase-storage-compat.js', 15000)
      .catch(err => {
        firebaseStorageSdkLoadPromise = null;
        throw err;
      });
  }
  return firebaseStorageSdkLoadPromise;
}
window.__gatherLoadFirebaseStorageSdk = loadFirebaseStorageSdk;

// Admin UI is not needed for the initial calendar view, but it is also reachable from
// the main screen's side menu. Keep it lazy while exposing the same loader to app-main so
// opening "캘린더 설정" can load the modal before rendering it.
let adminUiLoadPromise = null;
function loadAdminUi() {
  if (window.GATHER_UI_COMPONENTS && typeof window.GATHER_UI_COMPONENTS.AdminModal === 'function') {
    return Promise.resolve();
  }
  if (!adminUiLoadPromise) {
    adminUiLoadPromise = Promise.all([
      import('./ui/ui-admin-modals.js'),
      import('./ui/ui-admin-dashboard.js')
    ]).catch(err => {
      adminUiLoadPromise = null;
      recoverStaleChunk(err);
      throw err;
    });
  }
  return adminUiLoadPromise;
}
window.__gatherLoadAdminUi = loadAdminUi;

let manualUiLoadPromise = null;
function loadManualUi() {
  if (window.GATHER_UI_COMPONENTS && typeof window.GATHER_UI_COMPONENTS.UserManualOverlay === 'function') {
    return Promise.resolve();
  }
  if (!manualUiLoadPromise) {
    manualUiLoadPromise = import('./ui/ui-user-manual.js').catch(err => {
      manualUiLoadPromise = null;
      recoverStaleChunk(err);
      throw err;
    });
  }
  return manualUiLoadPromise;
}
window.__gatherLoadManualUi = loadManualUi;

let eventUiLoadPromise = null;
function loadEventUi() {
  const components = window.GATHER_UI_COMPONENTS || {};
  if (typeof components.AnniversaryModal === 'function'
    && typeof components.PollModal === 'function'
    && typeof components.SettlementSummaryModal === 'function') {
    return Promise.resolve();
  }
  if (!eventUiLoadPromise) {
    eventUiLoadPromise = import('./ui/ui-event-modals.js').catch(error => {
      eventUiLoadPromise = null;
      recoverStaleChunk(error);
      throw error;
    });
  }
  return eventUiLoadPromise;
}
window.__gatherLoadEventUi = loadEventUi;

let chatUiLoadPromise = null;
function loadChatUi() {
  const components = window.GATHER_UI_COMPONENTS || {};
  if (typeof components.ChatRoomView === 'function' && typeof components.ChatGalleryModal === 'function') {
    return Promise.resolve();
  }
  if (!chatUiLoadPromise) {
    chatUiLoadPromise = Promise.all([
      import('./ui/ui-chat-sheets.js'),
      import('./ui/ui-chat-gallery.js'),
      import('./ui/ui-chat-files.js'),
      import('./ui/ui-chat-room.js')
    ]).catch(err => {
      chatUiLoadPromise = null;
      recoverStaleChunk(err);
      throw err;
    });
  }
  return chatUiLoadPromise;
}
window.__gatherLoadChatUi = loadChatUi;

const viewUiLoaders = {
  memo: () => import('./ui/ui-memo-view.js'),
  places: () => import('./ui/ui-places.js')
};
const viewUiLoadPromises = new Map();
function loadViewUi(view) {
  const loader = viewUiLoaders[view];
  if (!loader) return Promise.resolve();
  const componentName = view === 'memo' ? 'MemoView' : 'PlacesView';
  if (window.GATHER_UI_COMPONENTS && typeof window.GATHER_UI_COMPONENTS[componentName] === 'function') {
    return Promise.resolve();
  }
  if (!viewUiLoadPromises.has(view)) {
    viewUiLoadPromises.set(view, loader().catch(err => {
      viewUiLoadPromises.delete(view);
      recoverStaleChunk(err);
      throw err;
    }));
  }
  return viewUiLoadPromises.get(view);
}
window.__gatherLoadViewUi = loadViewUi;

async function boot() {
  try {
    showBootStatus('렛츠 캘린더 불러오는 중…', { keepSplash: true });
    // Loaded and awaited FIRST, before any of the dynamic imports below -- an earlier version
    // kicked this off in parallel with them to save a little latency, but that meant it was
    // competing for bandwidth with ~30 concurrent chunk fetches on a slow/cold mobile connection
    // (exactly the condition this retry logic exists for), which made Firebase fail to load more
    // often, not less. Loading it first and alone most closely matches the original behavior
    // (a render-blocking <script> in <head>, which reliably worked) while still adding retries.
    await loadFirebaseSdk();
    // P2: Firestore REST calls carry the registered user's ID token.
    // Requests made before authentication will be rejected by the production rules. Never
    // continue into the calendar UI without an active registered account.
    const appAuth = await import('./core/app-auth.js');
    appAuth.installFirestoreAuthFetch(window);
    const authStatus = await appAuth.startRegisteredAuth({
      loadScript: src => loadScriptWithRetry(src, /firestore/i.test(src) ? 30000 : 15000)
    });
    if (authStatus !== 'authorized') {
      // 비밀번호 재설정 직후(?reset=1)에는 소개 랜딩이 아니라 로그인 화면으로
      // 바로 간다. 재설정 완료 안내("비밀번호가 변경되었습니다...")는
      // auth-gate가 보여주는 기존 동작을 그대로 유지한다.
      const resetJustDone = (() => {
        try { return new URLSearchParams(window.location.search).get('reset') === '1'; } catch (_) { return false; }
      })();
      // 관리자 URL(/admin, /app/<id>/admin, ?admin=1)로 들어온 비로그인 방문자에게 서비스 소개
      // 랜딩을 보여 주면 "관리자 페이지가 안 열린다"로 보인다. 곧바로 로그인 화면을 띄운다
      // (로그인 성공 시 auth-gate가 reload 하므로 같은 관리자 URL로 돌아온다).
      const adminEntry = (() => {
        try {
          const q = new URLSearchParams(window.location.search);
          return /(?:^|\/)admin(?:\/|$)/.test(window.location.pathname)
            || q.get('admin') === '1' || q.get('mode') === 'admin';
        } catch (_) { return false; }
      })();
      // 로그인은 됐지만 계정 상태 확인이 필요한 경우(배정된 캘린더 없음·이용 중지·가입 확인 중)도
      // 소개 랜딩이 아니라 안내와 "다시 확인/다른 계정으로 로그인" 버튼이 있는 게이트 화면을 보여 준다.
      const accountStatusGate = authStatus === 'no-calendar' || authStatus === 'disabled' || authStatus === 'registration-pending';
      if (resetJustDone || adminEntry || accountStatusGate) {
        const { renderAuthGate } = await import('./ui/auth-gate.js');
        renderAuthGate(document.getElementById('root'), appAuth, authStatus);
      } else {
        // 비로그인 진입 화면: 서비스 소개 랜딩. 랜딩 안의 로그인 버튼이
        // 기존 auth-gate로 전환하고, 로그인 성공 시 auth-gate가
        // location.reload()로 boot를 처음부터 다시 돌려 앱으로 직행한다.
        // 로그인한 사용자는 이 분기에 들어오지 않으므로 기존 직행 흐름은 그대로이다.
        const { renderLanding } = await import('./ui/landing.js');
        renderLanding(document.getElementById('root'), appAuth, authStatus);
      }
      const root = document.getElementById('root');
      if (root) root.dataset.booted = '1';
      window.__GATHER_BOOT_READY__ = true;
      dismissSplashScreen();
      return;
    }
    const { installSecureMediaAccess } = await import('./core/secure-media-access.js');
    installSecureMediaAccess(document);
    // Firestore listener guard (src/core/firestore-listener-guard.js): defer real unlistens so an
    // identical query re-attached by the next effect reuses the target instead of racing it, and
    // surface the SDK's unrecoverable "INTERNAL ASSERTION FAILED" once so the app can offer a reload.
    const listenerGuard = await import('./core/firestore-listener-guard.js');
    if (window.firebase && window.firebase.firestore) listenerGuard.installDeferredUnsubscribe(window.firebase.firestore);
    listenerGuard.watchFirestoreAssertion(window, message => {
      window.__gatherFirestoreBroken = message;
      try { window.dispatchEvent(new CustomEvent('gather:firestore-broken', { detail: { message } })); } catch (_) {}
    });
    await Promise.all([
      import('./core/app-constants.js'),
      import('./core/app-config.js'),
      import('./core/app-calendar-data.js'),
      import('./core/app-chat-data.js'),
      import('./core/chat-file-attachments.js'),
      import('./core/app-utils.js'),
      import('./core/app-place-search.js'),
      import('./core/app-notifications.js'),
      import('./core/firebase-services.js')
    ]);
    // DateModal (tap a date) and Lightbox (open a photo) are not needed to paint the first
    // screen. Register placeholders that load their chunks on first use; do not idle-prefetch
    // them, because a calendar visit must not compete with archive/gallery media work.
    const { registerLazyUiComponents } = await import('./core/lazy-ui-proxy.js');
    registerLazyUiComponents(window.React, {
      dateModal: { load: () => import('./ui/ui-date-modal.js'), components: ['DateModal'] },
      lightbox: { load: () => import('./ui/ui-lightbox.js'), components: ['Lightbox', 'LightboxInfoPanel', 'LightboxTagPanel'] }
    });
    // component-aliases.js fetches each owning module when React first renders the component.
    // This replaces the old all-at-once UI Promise.all, so archive/gallery/admin modules cannot
    // block calendar startup or consume memory before the user navigates to them.
    // Admin dashboard/modals are normally loaded only for a direct admin route. The main
    // screen can also request AdminModal from its side menu; that path uses loadAdminUi above.
    const params = new URLSearchParams(window.location.search);
    // `/admin` is the canonical staff route. Keep the legacy query form working while
    // loading the admin chunk early enough that a direct `/calendar/admin` visit never
    // paints the regular calendar shell first.
    const isAdminRoute = /(?:^|\/)admin(?:\/|$)/.test(window.location.pathname)
      || params.get('admin') === '1' || params.get('mode') === 'admin';
    const initialView = params.get('view') || 'calendar';
    if (initialView === 'chat' || initialView === 'gallery') {
      await loadChatUi();
    }
    if (initialView === 'memo' || initialView === 'places') {
      await loadViewUi(initialView);
    }
    if (initialView === 'settlement') {
      await loadEventUi();
    }
    if (isAdminRoute) {
      await loadAdminUi();
    }
    const finishAppBoot = async () => {
      // firebase SDK is already fully loaded (awaited above, before any imports started), so
      // app-firebase-data.js's top-level firebase.initializeApp() call (evaluated as part of this
      // import) can safely assume window.firebase exists.
      const { __gatherStartApp: startApp } = await import('./core/app-main.js');
      startApp();
      appAuth.watchAccountAccess(() => window.location.reload());
      // Closing sheets/modals fade and slide out instead of vanishing in one frame (V2 only).
      installOverlayExitMotion(document, { isEnabled: () => !!document.querySelector('.renewal-shell.v2-design') });
      // Text fields: capsule when one line, rounded box sized to a wrapped placeholder (V2).
      installFieldShape(document, { isEnabled: () => !!document.querySelector('.renewal-shell.v2-design') });
      // The ready contract means app-main has bound all shared helpers and started the React tree,
      // not merely that its prerequisite chunks finished. Vite 8/Rolldown made the final dynamic
      // import boundary visible enough for tests and fast clients to observe the old premature flag.
      const root = document.getElementById('root');
      if (root) root.dataset.booted = '1';
      window.__GATHER_BOOT_READY__ = true;
      dismissSplashScreen();
      try { sessionStorage.removeItem(BOOT_RETRY_KEY); } catch (_) {}
    };

    const { getCalendarIdFromURL } = await import('./core/app-domain-helpers.js');
    const explicitCalId = !isAdminRoute ? getCalendarIdFromURL() : null;
    const forceChooser = !isAdminRoute && params.get('choose') === '1';
    const user = appAuth.getFirebaseAuth()?.currentUser || null;
    const db = window.firebase?.firestore?.() || null;
    const accountAccess = appAuth.getAccountAccess?.() || null;
    // 하드 규칙: fullAccess === true 일 때만 전체 열람, 그 외에는 calendarDocIds 에 포함된 캘린더만. 필드 없음·빈 배열은 아무 캘린더도 열 수 없다.
    const calendarDocIds = accountAccess && Array.isArray(accountAccess.calendarDocIds) ? accountAccess.calendarDocIds : undefined;
    const fullAccess = accountAccess?.fullAccess === true;
    const allCalendarIds = window.GATHER_APP_CONFIG?.PUBLIC_CALENDAR_IDS || [];
    const { resolveCalendarLanding, filterAllowedCalendarIds } = await import('./core/calendar-access-resolver.js');
    const allowedCalendarIds = filterAllowedCalendarIds(allCalendarIds, calendarDocIds, fullAccess);
    let lastActiveCalId = '';
    try { lastActiveCalId = window.localStorage?.getItem('gather_last_active_cal_id') || ''; } catch (_) {}
    const isAdminSessionActive = (() => {
      try {
        const raw = window.sessionStorage?.getItem('gather_admin_session_v1');
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return Boolean(parsed?.password && parsed?.authenticatedAt && (Date.now() - parsed.authenticatedAt <= 24 * 60 * 60 * 1000));
      } catch (_) {
        return false;
      }
    })();
    const enterCalendar = async (calId, participantId = '') => {
      try { window.localStorage?.setItem('gather_last_active_cal_id', calId); } catch (_) {}
      if (participantId) {
        try {
          const chosen = window.GATHER_APP_NOTIFICATIONS?.getChosenChatParticipantId?.(calId);
          if (!chosen) window.GATHER_APP_NOTIFICATIONS?.setStoredChatParticipantId?.(calId, participantId);
        } catch (_) {}
      }
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('cal');
        nextUrl.searchParams.delete('choose');
        nextUrl.searchParams.set('id', calId);
        window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      } catch (_) {}
      await finishAppBoot();
    };
    const showCalendarAccessNotice = async requestedId => {
      const landing = await resolveCalendarLanding({
        user, db, calendarIds: allowedCalendarIds, lastActiveCalId, isAdminSessionActive, calendarDocIds, fullAccess
      }).catch(() => null);
      const { renderCalendarAccessNotice } = await import('./ui/calendar-chooser.js');
      const root = document.getElementById('root');
      renderCalendarAccessNotice(root, {
        requestedCalendarId: requestedId || '',
        landing: landing || { all: [] },
        user,
        onSelectCalendar: enterCalendar,
        onSignOut: async () => {
          await appAuth.signOutRegisteredUser();
          window.location.reload();
        }
      });
      if (root) root.dataset.booted = '1';
      window.__GATHER_BOOT_READY__ = true;
      dismissSplashScreen();
    };
    // 계정에 배정되지 않은 캘린더 주소(?id=cw 등)로 직접 들어오면 앱 셸을 열어 Firestore
    // 권한 오류가 반복되게 두지 않고, 안내 화면에서 열 수 있는 캘린더로 유도한다.
    if (!isAdminRoute && explicitCalId && !forceChooser && !allowedCalendarIds.includes(explicitCalId)) {
      await showCalendarAccessNotice(explicitCalId);
      return;
    }
    if (!isAdminRoute && (!explicitCalId || forceChooser)) {
      const landing = await resolveCalendarLanding({
        user, db, calendarIds: allCalendarIds, lastActiveCalId, isAdminSessionActive, calendarDocIds, fullAccess
      }).catch(() => null);
      if (forceChooser) {
        try {
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('choose');
          window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
        } catch (_) {}
      }
      if (landing?.autoSelectCalId && (!forceChooser || !landing?.canChoose)) {
        await enterCalendar(landing.autoSelectCalId, landing.autoParticipantId);
        return;
      }
      if (landing && Array.isArray(landing.all) && landing.all.length > 0) {
        const { renderCalendarChooser } = await import('./ui/calendar-chooser.js');
        const root = document.getElementById('root');
        renderCalendarChooser(root, {
          user,
          landing,
          onSelectCalendar: enterCalendar,
          onSignOut: async () => {
            await appAuth.signOutRegisteredUser();
            window.location.reload();
          }
        });
        if (root) root.dataset.booted = '1';
        window.__GATHER_BOOT_READY__ = true;
        dismissSplashScreen();
        return;
      }
      if (!fullAccess && allowedCalendarIds.length === 0) {
        await showCalendarAccessNotice('');
        return;
      }
    }
    await finishAppBoot();
  } catch (err) {
    console.error('[P6] boot failed', err);
    const splash = document.getElementById('app-splash');
    if (splash) {
      try { splash.remove(); } catch (_) {}
    }
    // The most common real cause here is a stale cached index.html (from before this tab was
    // backgrounded) still pointing at content-hashed chunk files a newer deploy has since
    // replaced -- every deploy fully replaces the site, so those old chunk URLs 404 and the
    // dynamic imports above reject. sw.js's own fix (forcing navigations to bypass the HTTP
    // cache) should prevent that at the source, but this is the fallback for whatever still slips
    // through (a mid-navigation deploy race, a browser that ignores the no-store hint, etc.): one
    // automatic hard reload, which fetches this same page fresh and gets the chunk hashes that
    // are actually live right now. Guarded by a per-tab flag so a genuinely offline device or a
    // real bug doesn't reload-loop forever -- it gets exactly one free retry, then the manual
    // message.
    let alreadyRetried = false;
    try { alreadyRetried = sessionStorage.getItem(BOOT_RETRY_KEY) === '1'; } catch (_) {}
    if (!alreadyRetried) {
      try { sessionStorage.setItem(BOOT_RETRY_KEY, '1'); } catch (_) {}
      showBootStatus('불러오는 중… (자동 재시도)');
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('_boot', String(Date.now()));
        window.location.replace(u.toString());
      } catch (_) {
        window.location.reload();
      }
      return;
    }
    const detail = (err && (err.message || String(err))) || '';
    showBootStatus('로딩 실패. 새로고침 해주세요.' + (detail ? `<div style="margin-top:8px;font-size:0.75rem;opacity:.75;max-width:320px;text-align:center;word-break:break-word;">${detail.replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]))}</div>` : ''));
  }
}

boot();

if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const d = e.target?.closest?.('[data-author-name]'), o = document.querySelector('.is-tooltip-open');
    if (o && o !== d) o.classList.remove('is-tooltip-open');
    if (d) d.classList.toggle('is-tooltip-open');
  }, true);
  // 다른 점에 마우스를 올리면 래치된 말풍선을 닫는다 — 래치와 호버 말풍선이 동시에 뜨지 않게.
  document.addEventListener('mouseover', e => {
    const d = e.target?.closest?.('[data-author-name]'), o = document.querySelector('.is-tooltip-open');
    if (o && o !== d) o.classList.remove('is-tooltip-open');
  }, true);
}
