import test from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { getInitialAppView, buildAppViewUrl } from '../src/core/app-routing-state.js';
import { photoLightbox, timestampMs } from '../src/ui/v2/view-data.js';
import { resolveV2Destination, resolveShellTab, V2_PRIMARY } from '../src/ui/v2/shell-nav.js';

const location = search => ({ pathname: '/calendar/', search });
test('V2 is the only shell: tab/sub routing with or without a shell param', () => {
  assert.equal(getInitialAppView(location('?id=example&tab=records&sub=memo')), 'memo');
  assert.equal(getInitialAppView(location('?tab=chat')), 'chat');
  const url = buildAppViewUrl(location('?id=example'), 'memo');
  const params = new URL(url, 'https://example.test').searchParams;
  assert.equal(params.get('tab'), 'memo');
  assert.equal(params.has('sub'), false);
  assert.equal(params.get('id'), 'example');
});
test('calendar-scoped paths never preserve a conflicting query id during navigation', () => {
  const scoped = { pathname: '/calendar/app/jhair/', search: '?id=cw&cal=cw&shell=v2&tab=records&sub=content' };
  const url = buildAppViewUrl(scoped, 'content', new Date(2026, 10, 1));
  const parsed = new URL(url, 'https://example.test');
  // The page is the short path (core/app-address.js); nothing else is left in the query.
  assert.equal(parsed.pathname, '/calendar/app/jhair/content/');
  assert.equal(parsed.search, '');
});
test('an old ?shell=v1 bookmark opens V2 routing (the V1 fallback was removed)', () => {
  assert.equal(getInitialAppView(location('?shell=v1&id=example&tab=records&sub=memo')), 'memo');
  assert.equal(getInitialAppView(location('?shell=v1&view=chat')), 'chat');
  const url = buildAppViewUrl(location('?shell=v1&id=example'), 'memo');
  assert.equal(new URL(url, 'https://example.test').searchParams.get('tab'), 'memo');
});
test('V2 first-class destinations use ?tab=memo|places (not records sub)', () => {
  assert.equal(getInitialAppView(location('?shell=v2&tab=memo')), 'memo');
  assert.equal(getInitialAppView(location('?shell=v2&tab=places')), 'places');
  assert.equal(getInitialAppView(location('?shell=v2&tab=chat')), 'chat');
  assert.equal(getInitialAppView(location('?shell=v2&tab=settlement')), 'settlement');
  // Legacy bookmark still resolves to the same data view, then shell promotes tab.
  assert.equal(getInitialAppView(location('?shell=v2&tab=records&sub=memo&view=chat')), 'memo');
  assert.equal(getInitialAppView(location('?shell=v2&tab=records&sub=places')), 'places');
  for (const view of ['memo', 'places', 'chat', 'settlement']) {
    const url = buildAppViewUrl(location('?id=example&shell=v2&tab=chat'), view);
    const params = new URL(url, 'https://example.test').searchParams;
    assert.equal(params.get('tab'), view);
    assert.equal(params.has('sub'), false);
    assert.equal(params.get('id'), 'example');
  }
});
test('V2 records subs remain for gallery/history/content only', () => {
  for (const [sub, view] of Object.entries({ media: 'gallery', archive: 'history', content: 'content' })) {
    assert.equal(getInitialAppView(location(`?shell=v2&tab=records&sub=${sub}&view=chat`)), view);
    const url = buildAppViewUrl(location('?id=example&shell=v2&tab=chat'), view);
    const params = new URL(url, 'https://example.test').searchParams;
    assert.equal(params.get('tab'), 'records');
    assert.equal(params.get('sub'), sub);
  }
  assert.equal(getInitialAppView(location('?shell=v2&tab=more')), 'calendar');
});
test('chat and memo deep links survive the view switch and drop when leaving', () => {
  const chat = buildAppViewUrl(location('?id=example&view=chat&msg=msg_1&img=0&comment=cmt'), 'chat');
  const chatParams = new URL(chat, 'https://example.test').searchParams;
  assert.equal(chatParams.get('tab'), 'chat');
  assert.equal(chatParams.get('msg'), 'msg_1');
  assert.equal(chatParams.get('img'), '0');
  assert.equal(chatParams.get('comment'), null);
  const memo = buildAppViewUrl(location('?id=example&view=memo&memo=memo_1&comment=cmt_1&msg=msg_1'), 'memo');
  const memoParams = new URL(memo, 'https://example.test').searchParams;
  assert.equal(memoParams.get('tab'), 'memo');
  assert.equal(memoParams.get('memo'), 'memo_1');
  assert.equal(memoParams.get('comment'), 'cmt_1');
  assert.equal(memoParams.get('msg'), null);
  const home = buildAppViewUrl(location('?id=example&tab=chat&msg=msg_1&memo=memo_1&comment=cmt_1'), 'calendar');
  const homeParams = new URL(home, 'https://example.test').searchParams;
  for (const key of ['msg', 'memo', 'comment', 'tab', 'view']) assert.equal(homeParams.has(key), false);
  assert.equal(homeParams.get('id'), 'example');
});

test('V2 home clears stale detail routes while retaining calendar identity', () => {
  const result = buildAppViewUrl(location('?shell=v2&id=example&tab=memo&view=memo'), 'calendar');
  const params = new URL(result, 'https://example.test').searchParams;
  for (const key of ['tab', 'sub', 'view']) assert.equal(params.has(key), false);
  // ?shell= switched V1/V2; with V1 gone it is never written back into the address.
  assert.equal(params.has('shell'), false);
  assert.equal(params.get('id'), 'example');
});
test('direct share views remain authoritative', () => {
  assert.equal(getInitialAppView(location('?shell=v2&tab=chat'), () => ({ view: 'memo' })), 'memo');
});
test('shell-nav resolves Bento IA to first-class destinations', () => {
  assert.deepEqual(resolveV2Destination('memo'), { tab: 'memo', sub: null });
  assert.deepEqual(resolveV2Destination('places'), { tab: 'places', sub: null });
  assert.deepEqual(resolveV2Destination('gallery'), { tab: 'records', sub: 'media' });
  assert.equal(V2_PRIMARY.some(i => i.id === 'memo'), true);
  assert.equal(V2_PRIMARY.some(i => i.id === 'places'), true);
});
test('shared view links open the records destination instead of the calendar', () => {
  assert.equal(getInitialAppView(location('?id=example&view=gallery')), 'gallery');
  assert.equal(resolveShellTab('?id=example&view=gallery', 'gallery'), 'records');
  assert.equal(resolveShellTab('?id=example&view=history', 'history'), 'records');
  assert.equal(resolveShellTab('?id=example&view=content', 'content'), 'records');
  assert.equal(resolveShellTab('?tab=records&sub=media', 'gallery'), 'records');
  assert.equal(resolveShellTab('?tab=records&sub=memo', 'memo'), 'memo');
  assert.equal(resolveShellTab('?tab=records', 'calendar'), 'calendar');
  assert.equal(resolveShellTab('?view=chat', 'chat'), 'chat');
});
test('gallery preview uses the shared lightbox URL and identity contract', () => {
  const photos = [{ full: 'https://example.test/a.jpg', messageId: 'm1', imageIndex: 0, assetKey: 'asset-1', thumb: 'thumb-1' }, { url: 'https://example.test/b.jpg', memoId: 'memo2', refKey: 'ref-2' }];
  const lightbox = photoLightbox(photos[1], photos);
  assert.deepEqual(lightbox.urls, photos.map(p => p.full || p.url));
  assert.equal(lightbox.index, 1);
  assert.equal(lightbox.meta[0].assetKey, 'asset-1');
  assert.equal(lightbox.meta[1].memoId, 'memo2');
  assert.equal(lightbox.meta[1].refKey, 'ref-2');
});
test('timestamps normalize without turning Firestore seconds into 1970 dates', () => {
  const ms = 1780000000000;
  for (const input of [ms, String(ms), { seconds: ms / 1000 }, { toMillis: () => ms }, { toDate: () => new Date(ms) }, new Date(ms).toISOString()]) assert.equal(timestampMs(input), ms);
  assert.equal(timestampMs(null), 0);
});

test('V2 places screen does not reparent Leaflet map slots (removeChild crash)', async () => {
  const { readFileSync } = await import('node:fs');
  const screens = readFileSync(new URL('../src/ui/v2/screens.js', import.meta.url), 'utf8');
  assert.match(screens, /v2-places-legacy/);
  assert.doesNotMatch(screens, /slots\.list \|\| slots\.map/);
  assert.match(screens, /Same React element in two parents/);
});

test('V2 destination panes load only their requested UI and never stall on 불러오는 중 copy', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const screens = readFileSync(new URL('../src/ui/v2/screens.js', import.meta.url), 'utf8');
  assert.match(shell, /function useLazyUi/);
  assert.doesNotMatch(shell, /prefetchDestinationUi/);
  assert.match(shell, /function HomePlaceCard/);
  assert.match(shell, /homePlaceVisitLine/);
  assert.match(shell, /TABLER_ICONS\.externalLink/);
  assert.doesNotMatch(shell, /title: '메모 불러오는 중'/);
  assert.doesNotMatch(shell, /title: '장소 불러오는 중'/);
  assert.doesNotMatch(screens, /prefetchDestinationStyles/);
  assert.match(screens, /import '\.\/dest-chrome-late\.css';/, 'shared destination chrome has one static source of truth');
  assert.doesNotMatch(screens, /import\('\.\/dest-chrome-late\.css'\)/, 'the shared chrome is not requested again by every destination prefetch');
  assert.doesNotMatch(shell, /import '\.\/v2\/dest-chrome-late\.css';/, 'the shell does not duplicate the screens chrome import');
});

test('places map reuses the shared chat composer resize handle', async () => {
  const { readFileSync } = await import('node:fs');
  const places = readFileSync(new URL('../src/ui/ui-places.js', import.meta.url), 'utf8');
  const widgets = readFileSync(new URL('../src/ui/ui-widgets.js', import.meta.url), 'utf8');
  const chat = readFileSync(new URL('../src/ui/ui-chat-room.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/ui/v2/screens.css', import.meta.url), 'utf8');
  assert.match(widgets, /export function PanelResizeHandle/);
  assert.match(chat, /import \{ PanelResizeHandle \} from '\.\/ui-widgets\.js'/);
  assert.match(places, /import \{ PanelResizeHandle \} from '\.\/ui-widgets\.js'/);
  assert.match(places, /PanelResizeHandle/);
  assert.match(places, /panel-resize-bar/);
  assert.match(css, /\.places-category-sticky-tabs[\s\S]{0,160}padding:\s*0 !important/);
  assert.match(css, /\.places-category-sticky-tabs[\s\S]{0,220}border-bottom:\s*none !important/);
});

test('V2 date modal opts into bento sheet chrome without changing default export signature defaults', async () => {
  const { readFileSync } = await import('node:fs');
  const modal = readFileSync(new URL('../src/ui/ui-date-modal.js', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const shellNav = readFileSync(new URL('../src/ui/v2/shell-nav.js', import.meta.url), 'utf8');
  assert.match(modal, /shellChrome\s*=\s*null/);
  assert.match(modal, /shellChrome === 'bento'/);
  assert.match(modal, /bp-event-sheet bp-is-open/);
  assert.match(modal, /\.renewal-shell\.v2-design/);
  assert.match(shell, /shellChrome:\s*'bento'/);
  assert.equal((shell.match(/shellChrome:\s*'bento'/g) || []).length >= 3, true);
  // First-class destination tabs present in shell.
  assert.match(shell, /activeTab === 'memo'/);
  assert.match(shell, /activeTab === 'places'/);
  assert.match(shell, /resolveV2Destination/);
  // Legacy ?tab=records&sub=memo|places bookmarks promote to first-class tabs; sub is stripped.
  assert.match(shellNav, /sub === 'memo' \|\| sub === 'places'/);
  assert.match(shell, /Only gallery\/content\/archive \(records\) keep \?sub=/);
});

test('V2 PC polish keeps wider rail, fluid content, 12-photo home gallery pages, and participant memos', async () => {
  const { readFileSync } = await import('node:fs');
  const design = readFileSync(new URL('../src/ui/v2/design.css', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  assert.match(design, /--v2-side-nav-width:\s*280px/);
  assert.match(design, /--v2-content-max:\s*1600px/);
  assert.match(design, /grid-template-columns:\s*repeat\(3, 1fr\)/);
  assert.match(design, /bp-day-cell\.bp-today \.bp-day-num/);
  assert.match(design, /bp-day-bar-stack/);
  assert.match(design, /\.bp-p-dot::after[\s\S]*font-size:\s*(?:(?:max\(12px,\s*)?0\.75rem|var\(--lds-fs-caption,\s*12px\))/);
  assert.match(design, /\.festival-bar-desktop \.bp-day-anniversary-label/);
  assert.match(design, /--v2-fs-base:\s*(?:0\.94rem|var\(--lds-fs-body,\s*15px\))/);
  assert.match(design, /--v2-fs-md:\s*(?:0\.90rem|var\(--lds-fs-body,\s*15px\))/);
  assert.match(design, /--v2-fs-title:\s*(?:1\.2rem|var\(--lds-fs-h3,\s*20px\))/);

  assert.match(shell, /resolveHomeGalleryStripState/);
  assert.match(shell, /limit: HOME_GALLERY_PAGE_SIZE \* 2,/);
  assert.match(shell, /navigateV2Destination/);
  assert.match(shell, /gallery-thumb/);
  assert.match(shell, /dday-participant-memos/);
  assert.match(shell, /participantMemosFor/);
  assert.match(shell, /day-bar-stack/);
  assert.match(shell, /anns\.slice\(0, 4\)\.map/);
  assert.match(shell, /day-head-row/);
  assert.match(shell, /day-meeting-pill/);
  assert.match(shell, /computeFestivalBars/);
  assert.match(shell, /ann-range/);
  assert.match(shell, /is-start/);
  assert.match(shell, /is-mid/);
  assert.match(shell, /rowRangeDepth/);
  assert.match(shell, /chat-bubble-modules/);
  assert.match(shell, /ChatBubbleFrame/);
  // 모임확정 stays --cal-schedule. Anniversary bars use per-category colors,
  // not one shared --cal-anniversary fill.
  assert.match(design, /bp-day-meeting-pill/);
  assert.match(design, /--cal-schedule:\s*(?:var\(--a-brand, )?#7C2FE5/);
  assert.match(design, /--cal-anniversary:\s*#F76AAD/);
  assert.match(design, /background:\s*var\(--cal-schedule/);
  assert.match(design, /background:\s*var\(--cal-anniversary/);
  assert.match(shell, /cal-schedule/);
  assert.match(shell, /ANNIVERSARY_BAR_COLORS/);
  assert.match(shell, /anniversaryBarPaint/);
  assert.match(shell, /event:\s*'#3B82F6'/);
  assert.match(shell, /travel:\s*'#10B981'/);
  assert.match(shell, /dday-compact-prefix/);
  assert.doesNotMatch(design, /#F472B6/);
  assert.doesNotMatch(design, /background:\s*var\(--status-green/);
});


test('V2 destination screens keep live feature entry points', async () => {
  const { readFileSync } = await import('node:fs');
  const screens = readFileSync(new URL('../src/ui/v2/screens.js', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../src/ui/v2/screens.css', import.meta.url), 'utf8');
  // Search / share / FAB / map / composer remain wired (design is chrome-only).
  assert.match(screens, /searchLabel: '장소 검색'|placeholder: '장소 검색'/);
  assert.match(screens, /placeholder: '메모 검색'|메모 검색/);
  assert.match(screens, /Fab\(/);
  assert.match(screens, /label: '메모 등록'|label: '메모 작성'/);
  assert.match(screens, /label: '장소 등록'/);
  // Settlement compose moved off the purple FAB onto header IconButtons (정산 생성 /
  // 정산 목록); the FAB is now the shared page menu, same as memo/places.
  assert.match(screens, /label: '정산 생성'/);
  assert.match(screens, /label: '지도보기'|label: '지도로 보기'|icon: 'map'/);
  assert.match(screens, /onShare/);
  assert.match(screens, /bp-composer-input|composer/);
  assert.match(screens, /대화 검색/);
  // Gallery/media keeps share + lightbox plumbing; v2 wrapper is presentation-only.
  assert.match(shell, /v2-records-media/);
  assert.match(shell, /onOpenGalleryShare/);
  assert.match(shell, /galleryActionsRef\.current\.search|onSearchQuery: setGallerySearchQuery/);
  assert.match(shell, /contentActionsRef\.current\.search|onSearchQuery: setContentSearchQuery/);
  assert.match(shell, /historyActionsRef\.current\.search|onSearchQuery: setArchiveSearchQuery/);
  assert.match(screens, /icon: 'search'/);
  assert.match(screens, /v2-memo-active-tag/);
  assert.match(screens, /searchLabel: '갤러리 검색'|label: '갤러리 검색'/);
  assert.match(shell, /setActiveLightbox/);
  assert.match(shell, /dday-participant-memos/);
  assert.match(styles, /chat-reply-quote-card/);
  assert.match(styles, /v2-records-media/);
});

// Regression: RenewalAppShell returns before CalendarApp's own withStickyVideo() wrapper (see
// app-main.js's `if (renewalShellEl) return renewalShellEl;`), which is where v1 renders
// ImageUploadOverlay/OperationProgressOverlay. v2 had no equivalent for a long stretch, so an
// upload was actually running (shared upload code path with v1) with zero visual progress
// feedback -- indistinguishable from a stalled/failed upload to whoever was watching it.
test('V2 shell renders the same upload/operation progress overlays as v1', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const appMain = readFileSync(new URL('../src/core/app-main.js', import.meta.url), 'utf8');
  assert.match(shell, /chatUploadProgress/, 'RenewalAppShell must accept chatUploadProgress as a prop');
  assert.match(shell, /ImageUploadOverlay/, 'RenewalAppShell must render ImageUploadOverlay when uploading');
  assert.match(shell, /OperationProgressOverlay/, 'RenewalAppShell must render OperationProgressOverlay too');
  assert.match(appMain, /renderRenewalShellIfEnabled\([\s\S]*?\{\s*chatUploadProgress,\s*operationProgress/, 'CalendarApp must pass its live chatUploadProgress/operationProgress state into the v2 shell');
});

// Regression: the app-wide toast (success/error banner from showToast(), used by nearly every
// action -- uploads, deletes, tag saves, shares, network status) renders via the SAME
// withStickyVideo() tree as the overlays above (app-main.js: `toast && <div className="toast...">`).
// v2 never reached it either, so every showToast() call already made from v2 screens was updating
// state with nothing on screen to show it -- indistinguishable from the action silently no-oping.
// Regression: ui-chat-room.js's "OO님에게 답장" reply-preview card (rendered as a plain child
// of .chat-composer when chatReplyTarget is set) carries no className -- it's styled purely via
// an inline --reply-accent custom property. extractChatSlots's className-based walk never
// matched it, so slots.reply was always undefined; ChatScreen's composer clone() then replaced
// the composer's children wholesale (resize, slots.reply, photos, files, ...), silently dropping
// the reply banner and its cancel button even though chatReplyTarget/setChatReplyTarget kept
// working and the reply still attached to the sent message. Users under ?shell=v2 had no way to
// see or cancel a pending reply.
test('extractChatSlots captures the reply-preview card by its --reply-accent marker', async () => {
  const { readFileSync } = await import('node:fs');
  const shellNav = readFileSync(new URL('../src/ui/v2/shell-nav.js', import.meta.url), 'utf8');
  const screens = readFileSync(new URL('../src/ui/v2/screens.js', import.meta.url), 'utf8');
  assert.match(shellNav, /--reply-accent/, 'extractChatSlots must detect the reply card by its --reply-accent style marker (it has no className)');
  assert.match(shellNav, /bag\.reply\s*=\s*node/, 'a matched reply card must be assigned to bag.reply');
  assert.match(screens, /slots\.reply/, 'ChatScreen must place the captured reply slot back into the rebuilt composer');
});

test('V2 shell renders the same app-wide toast as v1', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const appMain = readFileSync(new URL('../src/core/app-main.js', import.meta.url), 'utf8');
  assert.match(shell, /\btoast\b[\s\S]{0,40}dismissToast|dismissToast[\s\S]{0,40}\btoast\b/, 'RenewalAppShell must accept toast + dismissToast as props');
  assert.match(shell, /className:\s*`toast \$\{/, 'RenewalAppShell must render the same .toast markup v1 uses');
  // globalOverlays may grow (confirmDialog/setConfirmDialog were appended after toast);
  // require toast+dismissToast in that object, not that they are the final keys before '}'.
  assert.match(appMain, /renderRenewalShellIfEnabled\([\s\S]*?\{\s*chatUploadProgress,\s*operationProgress,\s*toast,\s*dismissToast\b/, 'CalendarApp must pass its live toast/dismissToast state into the v2 shell');
  assert.match(appMain, /renderRenewalShellIfEnabled\([\s\S]*?\bconfirmDialog,\s*setConfirmDialog\b/, 'CalendarApp must also pass confirmDialog into the v2 shell (anniversary delete etc.)');
  assert.match(shell, /ConfirmDialog/, 'RenewalAppShell must mount ConfirmDialog when confirmDialog is set');
});

// Regression: NotificationPermissionHelpModal also lived only in withStickyVideo() /
// sharedAppOverlays. V2 already wires openNotificationHelp into AppSettings / GlobalSearch,
// but without remounting the modal, isNotificationHelpOpen updates with nothing on screen.
// Permission-help only -- NotificationOnboardingModal is dead (setIsNotifOnboardingOpen(true)
// has no callers) and is intentionally not revived here.
test('V2 shell mounts NotificationPermissionHelpModal like v1', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const appMain = readFileSync(new URL('../src/core/app-main.js', import.meta.url), 'utf8');
  assert.match(shell, /isNotificationHelpOpen/, 'RenewalAppShell must accept isNotificationHelpOpen as a prop');
  assert.match(shell, /NotificationPermissionHelpModal/, 'RenewalAppShell must mount NotificationPermissionHelpModal when help is open');
  assert.match(appMain, /renderRenewalShellIfEnabled\([\s\S]*?\bisNotificationHelpOpen,\s*setIsNotificationHelpOpen\b/, 'CalendarApp must pass notification-help open state into the v2 shell');
  assert.match(appMain, /onNotificationHelpRetry:\s*handleMainToggleNotifications/, 'CalendarApp must pass handleMainToggleNotifications as onNotificationHelpRetry');
  assert.doesNotMatch(shell, /createElement\([^)]*NotificationOnboardingModal/, 'Do not revive dead NotificationOnboardingModal on v2 (no setIsNotifOnboardingOpen(true) callers)');
});

// Regression: BentoCalendarCard (the V2 캘린더 home tab) reimplements the whole month grid from
// scratch instead of reusing ui-calendar-core.js's CalendarGrid (see the module doc comment
// above it), so features CalendarGrid has never automatically carried over. One of those --
// dragging a participant's availability dot onto a different date to move it, both via desktop
// HTML5 drag-and-drop and a touch long-press-then-drag equivalent (native DnD never fires from
// touch input) -- had no V2 equivalent at all: the dots were plain non-interactive <span>s and
// the day-cell button had no onDragOver/onDrop, so the only way to move an availability entry
// under ?shell=v2 was opening the date's detail modal and re-registering it by hand.
test('V2 calendar home supports drag-to-move availability like v1\'s CalendarGrid', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  assert.match(shell, /handleMoveAvailability/, 'BentoCalendarCard must reach calendarContext.handleMoveAvailability, the same handler CalendarGrid uses');
  assert.match(shell, /draggable:\s*true/, 'availability dots must be draggable, same as CalendarGrid\'s ParticipantBadge');
  assert.match(shell, /onDrop:\s*event\s*=>/, 'day cells must accept a drop to complete the move');
  assert.match(shell, /handleBadgeTouchStart/, 'a touch long-press-then-drag equivalent must exist for mobile, where native HTML5 DnD never fires');
});

test('V2 calendar keeps its selected month in the shared URL-backed month state', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const appMain = readFileSync(new URL('../src/core/app-main.js', import.meta.url), 'utf8');
  const date = new Date(2026, 9, 1);
  const url = buildAppViewUrl(location('?id=example&shell=v2'), 'calendar', date);
  const params = new URL(url, 'https://example.test').searchParams;

  assert.equal(params.get('year'), '2026');
  assert.equal(params.get('month'), '10');
  assert.match(shell, /activeCal, currentMonthDate, setCurrentMonthAndSync/);
  assert.match(shell, /calendarContext\.setCurrentMonthAndSync\(nextDate\)/);
  assert.match(appMain, /\{ activeCal, currentMonthDate, setCurrentMonthAndSync, anniversariesWithPosters/);
});


test('V2 gallery/archive navigation writes one history entry (no records hub stop)', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  assert.match(shell, /function navigateV2Destination/);
  assert.match(shell, /never push the hub overview|Never push the hub overview|never push the records hub/i);
  // Dual push pattern must be gone from onChangeView / selectSideItem.
  assert.doesNotMatch(shell, /setActiveTab\('records'\);\s*setRecordsSubTab\('media'\)/);
  assert.doesNotMatch(shell, /setActiveTab\('records'\);\s*setRecordsSubTab\(dest\.sub\)/);
  assert.match(shell, /Bare records hub/);
  assert.match(shell, /snap to calendar via replace|replace it with calendar/);
});

test('gallery thumb resolver module is the single render-resolution path', async () => {
  const { readFileSync } = await import('node:fs');
  const thumb = readFileSync(new URL('../src/core/gallery-thumb.js', import.meta.url), 'utf8');
  const asset = readFileSync(new URL('../src/core/photo-asset.js', import.meta.url), 'utf8');
  const paint = readFileSync(new URL('../src/ui/photo-asset-thumb.js', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  const gallery = readFileSync(new URL('../src/ui/ui-chat-gallery.js', import.meta.url), 'utf8');
  const archive = readFileSync(new URL('../src/ui/ui-summary-gallery.js', import.meta.url), 'utf8');
  assert.match(thumb, /export function resolveGalleryThumbUrl/);
  assert.match(thumb, /export function resolvePhotoAsset/);
  assert.match(thumb, /export function selectGalleryPreviewPhotos/);
  assert.match(thumb, /export function resolveHomeGalleryStripState/);
  assert.match(asset, /export function canonicalPhotoAssetKey/);
  assert.match(paint, /resolvePhotoAsset/);
  assert.match(shell, /resolveHomeGalleryStripState/);
  assert.match(shell, /PhotoAssetThumb/);
  assert.match(gallery, /PhotoAssetThumb/);
  assert.match(archive, /PhotoAssetThumb/);
  assert.doesNotMatch(shell, /e\.currentTarget\.style\.opacity = '0'/);
});

test('gallery photo-comment deep link keeps the asset and exact comment target', async () => {
  const gallery = buildAppViewUrl(location('?id=example&view=gallery&img=asset:v1:abc&comment=comment_1'), 'gallery');
  const params = new URL(gallery, 'https://example.test').searchParams;
  assert.equal(params.get('tab'), 'records');
  assert.equal(params.get('sub'), 'media');
  assert.equal(params.get('img'), 'asset:v1:abc');
  assert.equal(params.get('comment'), 'comment_1');
  const chat = buildAppViewUrl(location('?id=example&view=gallery&img=asset:v1:abc&comment=comment_1'), 'chat');
  assert.equal(new URL(chat, 'https://example.test').searchParams.get('img'), null);
  assert.equal(new URL(chat, 'https://example.test').searchParams.get('comment'), null);
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../src/ui/ui-app-shell-v2.js', import.meta.url), 'utf8');
  assert.match(shell, /isGalleryDestination/);
  assert.match(shell, /if \(!isGalleryDestination\) url\.searchParams\.delete\('img'\)/);
  const gallerySource = readFileSync(new URL('../src/ui/ui-chat-gallery.js', import.meta.url), 'utf8');
  assert.match(gallerySource, /focusCommentId: commentParam/);
});
