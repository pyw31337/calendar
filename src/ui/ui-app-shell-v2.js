/**
 * V2 app shell (the only shell since the 2026-10 V1 removal) built from the Claude HTML design
 * adapters. The reference CSS is namespaced; existing feature components supply their real
 * state and actions through optional renderers.
 */

import './v2/reference-home.css';
import './v2/design.css';
import './v2/aurora-theme.css';
import './v2/color-themes.css';
import { renderMemoScreen, renderPlacesScreen, renderSettlementScreen, renderChatScreen, renderGalleryScreen, renderContentScreen, renderArchiveScreen, PageHeader } from './v2/screens.js';
import { authorFor, latestRows, timestampMs, photoLightbox, shortParticipantName } from './v2/view-data.js';
import { ChatBubbleFrame, NameColorPill, ReplyQuote } from './v2/chat-bubble-modules.js';
import {
  V2_PRIMARY, V2_SECONDARY, V2_DESTINATION_TABS, resolveV2Destination, resolveShellTab,
} from './v2/shell-nav.js';
import { TABLER_ICONS } from './v2/tabler-icons.js';
import { syncThemeColor } from './v2/theme-color-sync.js';
import { readChosenParticipantId, subscribeParticipantChange } from '../core/current-participant.js';
import { signOutToAuthGate } from '../core/app-auth.js';

const bentoClass = value => String(value || '').split(/\s+/).filter(Boolean).map(name => `bp-${name}`).join(' ');

const BULK_NO_PARTICIPANT_ID = '__none__';

// Keep comment animation staggered across renders without using Math.random(), which would
// reshuffle the gallery every state update. A stable key gives each thumbnail its own phase and
// cadence while still making the effect feel asynchronous.
function galleryCommentMotion(photo, index) {
  const key = String(photo?.id || photo?.mediaKey || photo?.full || photo?.thumb || index);
  let hash = 17;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) % 997;
  return {
    '--gallery-comment-delay': `${-((hash % 230) / 100).toFixed(2)}s`,
    '--gallery-comment-duration': `${(2.7 + (hash % 160) / 100).toFixed(2)}s`,
  };
}

import { fieldLineModeFromBox } from '../core/field-shape.js';
import { getInitialAppView } from '../core/app-routing-state.js';
import { routeSearchParams, toDisplayUrl } from '../core/app-address.js';
import { bindUiComponentAliases } from './component-aliases.js';
import { useOverlayHistory } from './ui-shared.js';
import { closeAllOverlays, getOpenOverlays } from '../core/overlay-stack.js';
import { withSearchMarker, stateForTabWrite, planSearchClose, needsSearchColdStartSeed } from './search-history.js';
import {
  isNotificationSupported, isChatNotifyEnabledForCalendar, setChatNotifyEnabledForCalendar,
  getNotificationPermissionHelpSteps, setNotifGuideSeen, setNotifyChannel, syncPushSubscriptionChannels,
  syncPushSubscriptionParticipant,
  formatDDayLabel, formatConfirmedMeetingLabel, unionActivityLogs,
  getMessageDirectMediaEntry, getMessageImageEntries,
  normalizePlaceDateForSort,
  getTrulyConfirmedMeetings, getNextConfirmedMeeting, getActiveAvailabilities, getActiveParticipants,
  calculateSettlementBalance, formatBalanceBadge,
  getCalendarPlaces, doesPlaceMatchDate, unionPlaces,
  getPhotoCommentCount,
} from '../core/app-domain-helpers.js';
import { getMeetingOwnedPhotoMessageIds, isChatRenderableMessage } from '../core/gallery-data.js';
import { resolveHomeGalleryStripState } from '../core/gallery-thumb.js';
import { photoCommentBadgeCount } from '../core/photo-comment-items.js';
import { useHomeSummaryUi } from './home-summary-ui.js';

import { PhotoAssetThumb } from './photo-asset-thumb.js';
import { useCalendarMonthSwipe } from './calendar-month-swipe.js';
import { useHomeSummarySwipe } from './home-summary-swipe.js';
import { computeKoreanHolidaysForYear, getKoreanSolarTermsForYear } from '../core/app-calendar-holidays.js';
import { getAnniversariesForDate } from '../core/app-anniversary-dates.js';
import { isMovableAnniversary } from '../core/app-anniversary-move.js';
import { buildMainCalendarScreenState } from '../core/app-calendar-screen-state.js';
import { fetchFourDayForecast, readFourDayWeatherMem, resolveDailyForecast } from '../core/app-weather.js';
import { getWeatherIcon } from './weather-icon.js';
const localTodaySeoul = (n) => window.GATHER_APP_UTILS?.todaySeoulDateKey?.(n) || '';

// Home gallery: 12 photos per page -- 4x3 on PC, 6x2 at mid widths, 3x4 on phones (dest-chrome-late.css).
const HOME_GALLERY_PAGE_SIZE = 12;

const BENTO_MAIN_ITEMS = V2_PRIMARY;
const BENTO_SUB_ITEMS = V2_SECONDARY;
const TAB_IDS = V2_DESTINATION_TABS;
const DEFAULT_TAB = 'calendar';

/**
 * 기록 sub-tabs (docs/design-renewal-handoff.md §2's mapping table): the 5 screens 기록 absorbs
 * -- 메모/갤러리(사진·영상)/장소/보관함(추억)/콘텐츠 -- plus 전체 as the default landing filter.
 * Still placeholder content only; real data wiring is WP-06.
 */
const RECORDS_SUBTABS = [
  { id: 'all', label: '전체' },
  { id: 'media', label: '사진·영상' },
  { id: 'archive', label: '보관함' },
  { id: 'content', label: '콘텐츠' },
];
const RECORDS_SUBTAB_IDS = RECORDS_SUBTABS.map(t => t.id);
const DEFAULT_RECORDS_SUBTAB = 'all';

/** Reads `?tab=` from the current URL, falling back to 캘린더 for a missing/unknown value. */
function readTabFromLocation() {
  if (typeof window === 'undefined' || !window.location) return DEFAULT_TAB;
  try {
    const params = routeSearchParams(window.location);
    const view = getInitialAppView(window.location);
    // Bare records hub (?tab=records / sub=all) is not a V2 destination — treat as calendar
    // so browser Back never resurfaces the mystery "모아엘가 기록" overview.
    // ?view=gallery|history|content still resolves to records (resolveShellTab).
    const raw = resolveShellTab(params, view);
    return raw === 'search' || TAB_IDS.includes(raw) ? raw : DEFAULT_TAB;
  } catch (_) {
    return DEFAULT_TAB;
  }
}

/** Reads `?sub=` -- only meaningful on the 기록 tab, ignored (and later stripped) elsewhere. */
function readRecordsSubTabFromLocation() {
  if (typeof window === 'undefined' || !window.location) return DEFAULT_RECORDS_SUBTAB;
  try {
    const params = routeSearchParams(window.location);
    const raw = params.get('sub') || ({ gallery: 'media', history: 'archive', content: 'content' }[params.get('view')]);
    // memo/places are first-class now — ignore as records sub.
    if (raw === 'memo' || raw === 'places') return DEFAULT_RECORDS_SUBTAB;
    return RECORDS_SUBTAB_IDS.includes(raw) ? raw : DEFAULT_RECORDS_SUBTAB;
  } catch (_) {
    return DEFAULT_RECORDS_SUBTAB;
  }
}

/**
 * Writes the tab (and, for 기록, its sub-tab) into the URL without touching any other query
 * param (`?msg=`, `?memo=`, ...) or reloading the page. The address shown is the page's short
 * path (core/app-address.js: /app/<id>/content/), so a refresh reopens the same page. `push` adds a history entry (a
 * deliberate tab switch, so the back button steps back through tabs one at a time -- 마스터플랜
 * §4.1's "브라우저 뒤로가기는 탭 내부 상세 → 탭 루트 → 이전 브라우저 위치 순"); `replace` (used
 * for the very first mount, and to correct an invalid `?tab=`/`?sub=`) does not. `?sub=` is
 * dropped whenever the tab isn't 기록, so it never lingers into an unrelated tab's URL.
 */
function writeLocationState(tabId, subTabId, { push, state } = { push: true }) {
  if (typeof window === 'undefined' || !window.history) return;
  const url = new URL(window.location.href);
  // An explicit tab=calendar lets the address leave the current /<page>/ path; it is never shown.
  url.searchParams.set('tab', tabId);
  // Only gallery/content/archive (records) keep ?sub=; memo/places are first-class tabs.
  if (tabId !== 'records' || !subTabId || subTabId === DEFAULT_RECORDS_SUBTAB) url.searchParams.delete('sub');
  else url.searchParams.set('sub', subTabId);
  // A home-card focus is meaningful only on the memo destination. Do not let
  // it follow the user into unrelated screens or a later fresh memo visit.
  // Gallery comment notifications intentionally retain their asset and comment
  // target until the gallery mounts its shared Lightbox.
  const isGalleryDestination = tabId === 'records' && subTabId === 'media';
  if (tabId !== 'memo') {
    url.searchParams.delete('memoFocus');
    url.searchParams.delete('memo');
    if (!isGalleryDestination) url.searchParams.delete('comment');
  }
  if (tabId !== 'chat') {
    url.searchParams.delete('msg');
    if (!isGalleryDestination) url.searchParams.delete('img');
  }
  url.searchParams.delete('view');
  const method = push ? 'pushState' : 'replaceState';
  // Only the 통합검색 entry carries the search marker (search-history.js): a result that
  // navigates elsewhere pushes a clean entry so Back returns to search, not past it.
  window.history[method](stateForTabWrite(tabId, window.history.state, state), '', toDisplayUrl(url.href, window.location.href));
  // Existing core subscribers use popstate to select the correct data collection.
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/**
 * Single history entry for a V2 destination. Gallery/archive/content used to call
 * setActiveTab('records') then setRecordsSubTab(sub), which pushed the records hub
 * (`?tab=records` with default sub=all) as an intermediate Back stop. Always write
 * tab+sub together; never push the hub overview.
 */
function navigateV2Destination(viewOrId, { push = true, setTab, setSub } = {}) {
  const dest = resolveV2Destination(viewOrId);
  let tabId = dest.tab || DEFAULT_TAB;
  let subTabId = dest.sub;
  if (tabId === 'records') {
    if (!subTabId || subTabId === 'all' || subTabId === 'memo' || subTabId === 'places') {
      // Hub / legacy subs are not navigable destinations under shell=v2.
      if (subTabId === 'memo' || subTabId === 'places') {
        tabId = subTabId;
        subTabId = DEFAULT_RECORDS_SUBTAB;
      } else {
        tabId = DEFAULT_TAB;
        subTabId = DEFAULT_RECORDS_SUBTAB;
      }
    }
  } else {
    subTabId = DEFAULT_RECORDS_SUBTAB;
  }
  writeLocationState(tabId, subTabId, { push });
  const applyState = () => {
    if (typeof setTab === 'function') setTab(tabId);
    if (typeof setSub === 'function') setSub(tabId === 'records' ? subTabId : DEFAULT_RECORDS_SUBTAB);
  };
  if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    try {
      document.startViewTransition(applyState);
    } catch (_) {
      applyState();
    }
  } else {
    applyState();
  }
  return { tab: tabId, sub: subTabId };
}

// Every v2 icon (nav categories, side-nav settings/footer/submenu items, chevrons, form
// controls) now comes from ONE registry (src/ui/v2/tabler-icons.js, TABLER_ICONS) -- a single
// Tabler icon set the user hand-picked with matching off/outline + on/filled pairs per glyph.
// This replaces the earlier mixed-family CATEGORY_ICON_DEFS (Ant Design/Bootstrap/Clarity/
// Fluent icons that needed per-icon viewBox cropping just to look the same size next to each
// other) -- every TABLER_ICONS entry shares the exact same 24x24 viewBox and 2px stroke weight
// by construction, so no per-icon size/weight correction is needed here at all. `active` selects
// `on` (paired with the brand purple via .bp-side-nav-item.bp-is-active's color rule) vs `off`
// (default ink); icons with no genuine active state (닫기, 체크, 더하기, 공유, 설정, ...) only
// have `off` and render identically either way.
//
// A few ids (chevronRight/chevronLeft, records, more) have no match in the user's provided set
// and keep their original bespoke [tag, props] node-array definition in TAB_ICON_NODES below.
const TAB_ICON_NODES = {
  records: [['path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15Z' }]],
  more: [['path', { d: 'M4 7h16M4 12h16M4 17h16' }]],
  chevronRight: [['path', { d: 'm9 18 6-6-6-6' }]],
  chevronLeft: [['path', { d: 'm15 18-6-6 6-6' }]],
  // No generic magnifier / hyperlink-chain glyph in the user's Tabler set (see
  // TABLER_ICONS_MISSING in tabler-icons.js) -- kept as bespoke outline nodes until sourced.
  search: [
    ['circle', { cx: 12, cy: 12, r: 7 }],
    ['path', { d: 'm21 21-4.35-4.35' }],
  ],
  link: [
    ['path', { d: 'M9 17H7A5 5 0 0 1 7 7h2' }],
    ['path', { d: 'M15 7h2a5 5 0 1 1 0 10h-2' }],
    ['path', { d: 'M8 12h8' }],
  ],
  logout: [
    ['path', { d: 'M14 8v-2a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-2' }],
    ['path', { d: 'M9 12h12l-3-3' }],
    ['path', { d: 'M18 15l3-3' }],
  ],
};

function TabIcon({ id, active, size = 16 }) {
  const React = window.React;
  const def = TABLER_ICONS[id];
  if (def) {
    const isFilled = active && def.on;
    return React.createElement('svg', {
      width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true',
      fill: isFilled ? 'currentColor' : 'none', stroke: 'currentColor',
      // Filled (on) glyphs are solid shapes already -- keeping a 2px stroke on top of the fill
      // blurs/thickens the edges, so drop the stroke to 0 whenever we render the filled variant.
      strokeWidth: isFilled ? 0 : 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      style: { display: 'block', shapeRendering: 'geometricPrecision' },
      dangerouslySetInnerHTML: { __html: isFilled ? def.on : def.off },
    });
  }
  const nodes = TAB_ICON_NODES[id] || [];
  return React.createElement(
    'svg', {
      width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      // Keep vectors on pixel grid when CSS sizes the icon; avoids soft antialias from 20→16 downscale.
      style: { display: 'block', shapeRendering: 'geometricPrecision' },
    },
    ...nodes.map(([tag, props], i) => React.createElement(tag, { key: i, ...props }))
  );
}

export const MOBILE_BOTTOM_NAV_ITEMS = [
  { id: 'settlement', label: '정산', icon: 'settlement' },
  { id: 'memo', label: '메모', icon: 'memo' },
  { id: 'calendar', label: '캘린더', icon: 'calendar', isCenter: true },
  { id: 'chat', label: '채팅', icon: 'chat' },
  { id: 'more', label: '더보기', icon: 'more' },
];

export function MobileBottomNav({ activeTab, isSideNavOpen, onSelectTab, chatSender = null }) {
  const React = window.React;
  return React.createElement(
    'nav',
    {
      className: bentoClass('mobile-bottom-nav'),
      'aria-label': '하단 메뉴',
    },
    MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
      const isActive = isSideNavOpen ? item.id === 'more' : activeTab === item.id;
      if (item.isCenter) {
        return React.createElement(
          'button',
          {
            key: item.id,
            type: 'button',
            className: bentoClass(`mobile-bottom-nav-item item-${item.id} is-center ${isActive ? 'is-active' : ''}`.trim()),
            'aria-label': item.label,
            'aria-current': isActive ? 'page' : undefined,
            onClick: () => {
              if (typeof onSelectTab === 'function') onSelectTab(item.id);
            },
          },
          React.createElement(
            'span',
            { className: bentoClass('mobile-bottom-nav-center-circle'), 'aria-hidden': 'true' },
            React.createElement(TabIcon, { id: item.icon, active: true, size: 26 })
          )
        );
      }
      return React.createElement(
        'button',
        {
          key: item.id,
          type: 'button',
          className: bentoClass(`mobile-bottom-nav-item item-${item.id} ${isActive ? 'is-active' : ''}`.trim()),
          'aria-label': item.label,
          'aria-current': isActive ? 'page' : undefined,
          onClick: () => {
            if (typeof onSelectTab === 'function') onSelectTab(item.id);
          },
        },
        React.createElement('span', { className: bentoClass('mobile-bottom-nav-indicator'), 'aria-hidden': 'true' }),
        React.createElement(
          'span',
          { className: bentoClass('mobile-bottom-nav-icon'), 'aria-hidden': 'true' },
          React.createElement(TabIcon, { id: item.icon, active: isActive, size: 22 }),
          // 채팅: a text-free dot in the personal color of whoever sent the last chat message.
          item.id === 'chat' && chatSender && chatSender.color
            ? React.createElement('span', {
                className: bentoClass('mobile-bottom-nav-sender-dot'),
                style: { '--sender-color': chatSender.color },
                title: chatSender.name || undefined
              })
            : null
        ),
        React.createElement('span', { className: bentoClass('mobile-bottom-nav-label') }, item.label)
      );
    })
  );
}

/**
 * Top header bar -- brand/캘린더명 + 검색 + 더보기, matching the Claude Design 목업 (Mobile320
 * artboard)'s hero-zone brand row. Unlike that mockup, there is no separate 메뉴/hamburger icon
 * here: 더보기 is now one of the 5 tabs (§4.1), so a second, redundant menu affordance in the
 * header would just recreate the duplicate-entry-point problem the master plan calls out
 * (docs/renewal-baseline.md §5). 통합검색 stays on the side nav, not as a second magnifier
 * in this hero title row. Shared across all 5 tabs, sitting above wherever each tab's own
 * summary badge (예: 캘린더 tab의 D-day 요약, WP-03) will render.
 */
function TopHeader({ calendarName, onOpenCalendarSettings, onOpenAnniversaries }) {
  const React = window.React;
  // The service brand is rendered separately in the PWA/OG metadata. This slot
  // identifies the active calendar (모아엘가, 꽃잎반, 제이헤어, ...).
  const brandName = String(calendarName || "Let's Calendar")
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s*캘린더\s*$/u, '')
    .trim();
  return React.createElement('div', { className: bentoClass('bento-title v2-title-row') },
    React.createElement('div', { className: bentoClass('bento-title-brand') },
      React.createElement('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' },
        React.createElement('rect', { x: 3, y: 4, width: 18, height: 18, rx: 2 }),
        React.createElement('path', { d: 'M8 2v4M16 2v4M3 10h18' })
      ),
      React.createElement('span', { className: bentoClass('brand-name') }, brandName)
    ),
    React.createElement('div', { className: bentoClass('renewal-shell-header-actions bento-title-actions') },
      React.createElement('button', { type: 'button', className: bentoClass('renewal-shell-header-icon-btn icon-btn hero-plain-icon-btn'), 'aria-label': '캘린더 설정', title: '캘린더 설정', onClick: onOpenCalendarSettings },
        React.createElement(TabIcon, { id: 'calendarSettings', size: 18 })
      ),
      React.createElement('button', { type: 'button', className: bentoClass('renewal-shell-header-icon-btn icon-btn hero-plain-icon-btn'), 'aria-label': '기념일 설정', title: '기념일 설정', onClick: onOpenAnniversaries },
        React.createElement(TabIcon, { id: 'cake', size: 18 })
      )
    )
  );
}

/**
 * Builds the 캘린더 tab's real ingredients from CalendarApp's own state/helpers (WP-03). Every
 * value here is a straight pass-through of an already-existing, already-tested CalendarApp
 * function/value -- CalendarGrid and DateModal are self-contained (no onOpenChatMessage/
 * onOpenImage-style navigation dependency the way AdminModal/GlobalSearchModal are), so unlike
 * those two this can be wired for real in this slice.
 *
 * @param {object|null} calendar - unused for the grid/date-modal `calendar` prop itself (see
 *   `activeCal` below) -- kept as a parameter only for signature symmetry with
 *   `buildRenewalMoreContext`.
 * @param {object} deps - activeCal, anniversariesWithPosters, isInitialDataLoading,
 *   handleMoveAvailability, handleMoveCultureLinkedAnniversary, displayChatMessages, memos, customCultureItems,
 *   handleSaveAvailability, handleDeleteAvailability, handleReorderAvailability,
 *   handleDeleteAllForDate, handleConfirmMeeting, handleSaveExpense, handleDeleteExpense,
 *   handleReorderExpenses, handleAddMeetingPhotos, handleDeletePhoto, handleDeleteMeetingPhoto,
 *   findChatMessageById, handleFetchDateTaggedMessages, handleFetchDateTaggedMemos,
 *   handleFetchMeetingPhotoIndex, handleFetchMeetingAlbum, loadOlderChatMessages,
 *   hasMoreOlderChat, loadingOlderChat, fullChatMessages, handleSavePlace, handleDeletePlace,
 *   handleReorderPlaces, showToast, showConfirmDialog, syncStatus, photoCommentCounts,
 *   setActiveLightbox, isPollModalOpen, setIsPollModalOpen, editingPoll, setEditingPoll,
 *   voteTarget, setVoteTarget, handleOpenPollCreate, handleOpenPollEdit, handleSavePoll,
 *   handleOpenVoteSheet, handleVotePoll, handleCancelVote.
 */
export function buildRenewalCalendarContext(calendar, deps) {
  const {
    // CalendarGrid/DateModal need CalendarApp's OWN `activeCal` -- never null, always at least
    // `{ places: [...], confirmedMeeting: ... }` even before Firestore data loads, since it's
    // built by spreading `rawActiveCal` (`{...null}` is `{}` in JS). The `calendar` prop this
    // shell otherwise passes around (`activeCalLoaded ? activeCal : null`) is deliberately
    // nullable so the 더보기 tab can toast "not loaded yet" -- but CalendarGrid has no such guard
    // and reads straight into `calendar.availabilities`, so passing it the nullable one crashes
    // (caught via Playwright: "Cannot read properties of null (reading 'availabilities')").
    activeCal, currentMonthDate, setCurrentMonthAndSync,
    anniversariesWithPosters, isInitialDataLoading, handleMoveAvailability, handleMoveCultureLinkedAnniversary,
    displayChatMessages, memos, customCultureItems,
    handleSaveAvailability, handleDeleteAvailability, handleReorderAvailability, handleDeleteAllForDate,
    handleConfirmMeeting, handleSaveExpense, handleDeleteExpense, handleReorderExpenses,
    handleAddMeetingPhotos, handleDeletePhoto, handleDeleteMeetingPhoto, findChatMessageById,
    handleFetchDateTaggedMessages, handleFetchDateTaggedMemos, handleOpenEditMemo, handleToggleMemoPin, handleMemoCommentsChange, handleFetchMeetingPhotoIndex,
    handleFetchMeetingAlbum, loadOlderChatMessages, hasMoreOlderChat, loadingOlderChat, fullChatMessages,
    handleSavePlace, handleDeletePlace, handleReorderPlaces,
    showToast, showConfirmDialog, syncStatus, photoCommentCounts, setActiveLightbox, galleryPhotoIndex,
    isPollModalOpen, setIsPollModalOpen, editingPoll, setEditingPoll, voteTarget, setVoteTarget,
    handleOpenPollCreate, handleOpenPollEdit, handleSavePoll, handleOpenVoteSheet, handleVotePoll, handleCancelVote,
  } = deps || {};
  // 홈 요약 "가까운 일정"/"응답 필요" (master-plan.md §4.2, §5.3): reuses the SAME pure selector
  // app-main.js's own main screen calls (buildMainCalendarScreenState) instead of recomputing the
  // "which confirmed meetings are upcoming"/"are there open polls" rules ourselves -- calendarId
  // is omitted since the only fields used here (visibleConfirmedMeetings, hasVisiblePolls) don't
  // depend on it (it only affects the chat/memo/gallery badge fields this tab doesn't need).
  const { visibleConfirmedMeetings, hasVisiblePolls } = buildMainCalendarScreenState({ calendar: activeCal });
  return {
    calendar: activeCal,
    // V2's calendar card is controlled by CalendarApp's URL-backed month state.
    // It must not create an unrelated `new Date()` state on every page load.
    currentMonthDate,
    setCurrentMonthAndSync,
    displayChatMessages, memos, galleryPhotoIndex, setActiveLightbox, photoCommentCounts,
    anniversaries: anniversariesWithPosters,
    isLoading: !!isInitialDataLoading,
    handleMoveAvailability,
    handleMoveCultureLinkedAnniversary: handleMoveCultureLinkedAnniversary || window.__gatherMoveCultureLinkedAnniversary,
    onToggleMemoPin: handleToggleMemoPin,
    // Bento 시안: 최대 8개까지 가로 칩 스트립으로 표시.
    upcomingMeetings: visibleConfirmedMeetings.slice(0, 8),
    hasVisiblePolls,
    pollsProps: {
      calendar: activeCal,
      onCreatePoll: handleOpenPollCreate,
      onEditPoll: handleOpenPollEdit,
      onVotePoll: handleOpenVoteSheet,
      onCancelVote: handleCancelVote,
      onRequestConfirm: showConfirmDialog,
    },
    isPollModalOpen: !!isPollModalOpen,
    pollModalProps: {
      calendar: activeCal,
      poll: editingPoll,
      onRequestConfirm: showConfirmDialog,
      onSave: handleSavePoll,
      onClose: () => { setIsPollModalOpen(false); setEditingPoll(null); },
      showToast,
    },
    voteTarget,
    onSelectVote: (participantId) => handleVotePoll(voteTarget?.pollId, voteTarget?.optionId, participantId),
    onCloseVoteSheet: () => setVoteTarget(null),
    dateModalProps: {
      calendar: activeCal,
      anniversaries: anniversariesWithPosters || activeCal?.anniversaries || [],
      chatMessages: displayChatMessages, memos, customCultureItems,
      onSave: handleSaveAvailability, onDelete: handleDeleteAvailability,
      onReorderAvailability: handleReorderAvailability, onDeleteDate: handleDeleteAllForDate,
      onConfirmMeeting: handleConfirmMeeting, onSaveExpense: handleSaveExpense,
      onDeleteExpense: handleDeleteExpense, onReorderExpenses: handleReorderExpenses,
      onAddMeetingPhotos: handleAddMeetingPhotos, onDeletePhoto: handleDeletePhoto,
      onDeleteMeetingPhoto: handleDeleteMeetingPhoto, onFindChatMessageById: findChatMessageById,
      onFetchDateTaggedMessages: handleFetchDateTaggedMessages, onFetchDateTaggedMemos: handleFetchDateTaggedMemos,
      onOpenEditMemo: handleOpenEditMemo,
      onToggleMemoPin: handleToggleMemoPin,
      onMemoCommentsChange: handleMemoCommentsChange,
      onFetchMeetingPhotoIndex: handleFetchMeetingPhotoIndex, onFetchMeetingAlbum: handleFetchMeetingAlbum,
      onLoadOlderChat: loadOlderChatMessages,
      hasMoreOlderChat: !Array.isArray(fullChatMessages) && !!hasMoreOlderChat,
      loadingOlderChat, setActiveLightbox,
      onSavePlace: handleSavePlace, onDeletePlace: handleDeletePlace, onReorderPlaces: handleReorderPlaces,
      showToast, onRequestConfirm: showConfirmDialog, syncStatus, photoCommentCounts,
    },
  };
}


function orderedPlacesForDate(calendar, dateStr) {
  return getCalendarPlaces(calendar).filter(p => doesPlaceMatchDate(p, dateStr)).slice().sort((a, b) => {
    const ao = Number.isFinite(Number(a.order)) ? Number(a.order) : Number.POSITIVE_INFINITY;
    const bo = Number.isFinite(Number(b.order)) ? Number(b.order) : Number.POSITIVE_INFINITY;
    return ao !== bo ? ao - bo : (a.createdAt || 0) - (b.createdAt || 0);
  });
}

function meetingPlaceWeatherCoords(calendar, dateStr) {
  const withCoords = orderedPlacesForDate(calendar, dateStr).find(p => p != null && p.lat != null && p.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)));
  if (withCoords) {
    return {
      lat: Number(withCoords.lat),
      lon: Number(withCoords.lng),
      name: String(withCoords.name || withCoords.alias || '').trim(),
    };
  }
  const loc = calendar && calendar.weatherLocation;
  if (loc && loc.lat != null && loc.lon != null && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lon))) {
    return { lat: Number(loc.lat), lon: Number(loc.lon), name: String(loc.name || '').trim() };
  }
  return { lat: 37.566, lon: 126.9784, name: '서울' };
}


function DdayParticipantMemoChip({ memo }) {
  const React = window.React;
  const textRef = React.useRef(null);
  const [lineMode, setLineMode] = React.useState('1');
  const measure = React.useCallback(() => {
    const el = textRef.current;
    if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return;
    const style = window.getComputedStyle(el);
    const fontSize = parseFloat(style.fontSize) || 12;
    const parsedLine = parseFloat(style.lineHeight);
    const lineHeight = Number.isFinite(parsedLine) ? parsedLine : fontSize * 1.35;
    const next = fieldLineModeFromBox(el.scrollHeight, lineHeight);
    setLineMode(prev => (prev === next ? prev : next));
  }, []);
  React.useLayoutEffect(() => {
    measure();
    const el = textRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    if (el.parentElement) observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, [memo && memo.note, measure]);
  return React.createElement('span', {
    className: 'bp-dday-participant-memo',
    'data-field-lines': lineMode,
    title: `${memo.name}: ${memo.fullNote || memo.note}`,
    style: { borderColor: memo.color },
  },
    React.createElement('span', {
      className: 'bp-dday-participant-memo-name',
      style: { backgroundColor: memo.color },
    }, memo.name),
    React.createElement('span', {
      className: 'bp-dday-participant-memo-text',
      ref: textRef,
    }, memo.note)
  );
}

/** Compact hero zone from the approved BentoPink reference: one primary D-day plus
 * horizontally-scannable upcoming chips. It is presentation-only and reuses the same
 * confirmed meeting selector as the list below. */
function RenewalHero({ meetings, calendar, onSelectDate }) {
  const React = window.React;
  const list = Array.isArray(meetings) ? meetings : [];
  const [primaryOpen, setPrimaryOpen] = React.useState(false);
  const [openChips, setOpenChips] = React.useState({});
  const primary = list[0];
  const participants = getActiveParticipants(calendar || {});

  const primaryPlaces = React.useMemo(
    () => (primary?.date ? orderedPlacesForDate(calendar, primary.date) : []),
    [calendar, primary?.date]
  );

  const formattedDate = React.useMemo(() => {
    if (!primary?.date) return '';
    const formatted = formatConfirmedMeetingLabel(primary?.date) || '';
    return formatted.replace(/^\[?모임확정\]?\s*/u, '').trim() || String(primary.date);
  }, [primary?.date]);

  // No upcoming confirmed meeting: show nothing (the hero just ends at the quick nav).
  if (!list.length) return null;

  const firstPlaceName = primaryPlaces[0]
    ? String(primaryPlaces[0].name || primaryPlaces[0].alias || '').trim()
    : (typeof primary?.place === 'string' ? primary.place.trim() : '');

  const collapsedLabel = firstPlaceName ? `${formattedDate} / ${firstPlaceName}` : formattedDate;
  const placesForDate = (dateStr) => (dateStr ? orderedPlacesForDate(calendar, dateStr) : []);
  const fullDateLabel = (dateValue) => {
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return String(dateValue || '');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const weekday = ['일', '월', '화', '수', '목', '금', '토'][date.getDay()];
    return `${date.getFullYear()}.${month}.${day} (${weekday})`;
  };

  const participantMemosFor = (dateStr) => getActiveAvailabilities(calendar || {})
    .filter(e => e.date === dateStr && e.note && String(e.note).trim() && e.participantId !== BULK_NO_PARTICIPANT_ID)
    .map(e => {
      const p = participants.find(part => part.id === e.participantId);
      const rawNote = String(e.note).trim().replace(/\s+/g, ' ');
      // Strip URLs from note content
      const cleanNote = rawNote.replace(/https?:\/\/[^\s]+/gi, '').trim().replace(/\s{2,}/g, ' ');
      if (!cleanNote) return null;
      const fullName = p?.name || '참여자';
      const shortName = shortParticipantName(fullName);
      return {
        id: e.participantId || e.id,
        name: shortName,
        color: p?.color || '#A78BFA',
        note: cleanNote,
        fullNote: rawNote,
      };
    })
    .filter(Boolean);

  /** Always expose a clear 모임확정 prefix; detail (date · note/title) may ellipsis. */
  const meetingLabelParts = (meeting) => {
    const rawTitle = typeof meeting?.title === 'string' ? meeting.title.trim().replace(/\s+/g, ' ') : '';
    const rawNote = typeof meeting?.note === 'string' ? meeting.note.trim().replace(/\s+/g, ' ') : '';
    const formatted = formatConfirmedMeetingLabel(meeting?.date) || '';
    // formatConfirmedMeetingLabel → "[모임확정] YY.MM.DD (요일)"; strip any leading tag for parts.
    const stripped = formatted.replace(/^\[?모임확정\]?\s*/u, '').trim();
    const datePart = stripped || (meeting?.date ? String(meeting.date) : '');
    const extra = (rawTitle && rawTitle !== '모임확정' ? rawTitle : '') || rawNote;
    const detail = extra
      ? `${datePart}${datePart ? ' · ' : ''}${extra.slice(0, 48)}`
      : datePart;
    return { prefix: '[모임확정]', detail };
  };
  const labelFor = (meeting) => {
    const { prefix, detail } = meetingLabelParts(meeting);
    return detail ? `${prefix} ${detail}` : prefix;
  };
  const chipDateFor = (dateValue) => {
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return { date: String(dateValue || ''), day: '' };
    return {
      date: `${String(date.getFullYear()).slice(-2)}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`,
      day: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'][date.getDay()],
    };
  };

  const weatherCoordsFor = (dateStr) => meetingPlaceWeatherCoords(calendar, dateStr);

  const renderExpandedCard = (meeting, onClose, extraClass, open) => {
    const places = placesForDate(meeting.date);
    const DailyWeatherIcon = (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.DailyWeatherIcon)
      || bindUiComponentAliases(React).DailyWeatherIcon;
    const weatherCoords = open && DailyWeatherIcon ? weatherCoordsFor(meeting.date) : null;
    const placeName = places[0]
      ? String(places[0].name || places[0].alias || '').trim()
      : (typeof meeting.place === 'string' ? meeting.place.trim() : '');
    const prefix = placeName ? `[${placeName}]` : '[모임확정]';
    const memos = participantMemosFor(meeting.date);
    return React.createElement('div', { className: bentoClass(`dday-expanded${extraClass ? ` ${extraClass}` : ''}`) },
      React.createElement('div', { className: bentoClass('dday-expanded-head') },
        React.createElement('button', {
          type: 'button',
          className: bentoClass('dday-expanded-open'),
          onClick: () => onSelectDate(meeting.date)
        },
          React.createElement('span', { className: bentoClass('dday-compact-prefix') }, prefix),
          React.createElement('span', { className: bentoClass('dday-expanded-date-row') },
            React.createElement('span', { className: bentoClass('dday-compact-detail') }, fullDateLabel(meeting.date)),
            React.createElement('span', { className: bentoClass('dday-expanded-badge') }, formatDDayLabel(meeting.date))
          )
        ),
        weatherCoords ? React.createElement(DailyWeatherIcon, {
          date: meeting.date,
          lat: weatherCoords.lat,
          lon: weatherCoords.lon,
          locationName: weatherCoords.name,
          className: bentoClass('dday-weather'),
          size: 18,
        }) : null,
        React.createElement('button', {
          type: 'button',
          className: bentoClass('dday-collapse-btn'),
          onClick: onClose,
          'aria-label': '접기'
        }, React.createElement(window.GATHER_UI_COMPONENTS.ChevronIcon, { size: 15, direction: 'up' }))
      ),
      meeting.note && React.createElement('div', { className: bentoClass('dday-expanded-tags') },
        React.createElement('span', { className: bentoClass('dday-expanded-tag') }, meeting.note.trim())
      ),
      memos.length ? React.createElement('div', { className: bentoClass('dday-participant-memos'), 'aria-label': '참여자 일정 메모' },
        memos.map(m => React.createElement(DdayParticipantMemoChip, { key: m.id, memo: m }))
      ) : null
    );
  };

  const toggleChip = (date) => {
    setOpenChips(prev => ({ ...prev, [date]: !prev[date] }));
  };

  const renderReveal = (meeting, open, onClose, extraClass) => React.createElement('div', {
    key: extraClass ? meeting.date : 'primary',
    className: bentoClass(`dday-reveal${open ? ' is-open' : ''}`),
  },
    React.createElement('div', { className: bentoClass('dday-reveal-inner') },
      renderExpandedCard(meeting, onClose, extraClass, open)
    )
  );

  // Every confirmed date opens and closes on its own. A tap never replaces
  // another card, including the nearest capsule.
  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: bentoClass(`dday-toggle-wrap ${primaryOpen ? 'is-open' : ''}`.trim()), 'aria-label': '가까운 확정 일정' },
      React.createElement('button', { type: 'button', className: bentoClass('dday-compact'), onClick: () => setPrimaryOpen(true), 'aria-expanded': primaryOpen },
        React.createElement('span', { className: bentoClass('dday-compact-badge') }, formatDDayLabel(primary.date)),
        React.createElement('span', { className: bentoClass('dday-compact-text') },
          React.createElement('span', { className: bentoClass('dday-compact-detail') }, collapsedLabel)
        ),
        React.createElement('svg', { className: bentoClass('dday-compact-chevron'), width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
          React.createElement('path', { d: 'M6 9l6 6l6 -6' })
        )
      ),
      renderReveal(primary, primaryOpen, () => setPrimaryOpen(false))
    ),

    React.createElement('div', { className: bentoClass('dday-chip-stack') },
      list.map(meeting => renderReveal(
        meeting,
        !!openChips[meeting.date],
        () => toggleChip(meeting.date),
        'dday-chip-card'
      )),
      React.createElement('div', { className: bentoClass('dday-strip renewal-home-hero-chips') }, list.map(meeting => {
        const chipDate = chipDateFor(meeting.date);
        const chipOpen = !!openChips[meeting.date];
        return React.createElement('button', {
          key: meeting.date, type: 'button', className: bentoClass('dday-chip renewal-home-hero-chip'),
          onClick: () => toggleChip(meeting.date),
          'aria-expanded': chipOpen,
          title: labelFor(meeting)
        },
        React.createElement('strong', { className: bentoClass('dday-date renewal-home-hero-chip-date') }, chipDate.date),
        React.createElement('span', { className: bentoClass('dday-dow renewal-home-hero-chip-day') }, chipDate.day),
        React.createElement('small', { className: bentoClass('dday-pill renewal-home-hero-chip-dday') }, formatDDayLabel(meeting.date)));
      }))
    )
  );
}

/**
 * 캘린더 tab body (WP-03): the real month grid, using the SAME `window.GATHER_UI_COMPONENTS`
 * pass-through aliases the other real modals use (`bindUiComponentAliases`) -- `CalendarGrid` is
 * not a lazy-loaded chunk (it ships in the main bundle, same as app-main.js's own usage), so no
 * wait-then-open step is needed here the way share/manual/anniversaries needed. Order below
 * matches master-plan.md §4.2's 캘린더 홈 표시 순서 (월간 캘린더 -> 가까운 일정 -> 내가 응답할 일
 * -> 최근 소식); 최근 소식 is deferred (see docs/wp01-app-shell-progress.md's WP-03 note -- no
 * existing data model maps to it, unlike the other two which reuse `buildMainCalendarScreenState`
 * untouched).
 *
 * The date detail modal itself now lives at `RenewalAppShell` level (`onOpenDate` opens it) --
 * WP-05's 정산 탭 also needs to open the exact same modal from its own date list, so a single
 * shared instance beats each tab owning (and duplicating) its own. Month navigation is still
 * local state here, same reasoning as `openMoreModal`: CalendarApp's own `currentMonthDate` drives
 * JSX this shell's early return never reaches, so reusing it would silently no-op.
 */


/**
 * Multi-day (연일) ranges cannot cross a week-row boundary, so each week row gets
 * its own segment (computeFestivalBars). Segments are painted inside the day cell,
 * pinned to that cell's bottom edge, instead of as sibling grid items. Grid-item
 * bars were landing in the row gutter or collapsing to a dash at the next cell.
 */
const ANNIVERSARY_BAR_COLORS = {
  birthday: '#EF4444',
  event: '#3B82F6',
  festival: '#F59E0B',
  sports: '#0EA5E9',
  movie: '#8B5CF6',
  travel: '#10B981',
  trip: '#10B981',
  other: '#6B7280'
};

// Calendar corner labels: a long holiday name with a parenthetical ("대체공휴일(개천절)") must
// split as "대체공휴일 / (개천절)" when the cell is narrow and stay on one line when it fits.
// Browser line breaking cannot be trusted for that (WebKit broke it as "대체공휴일( / 개천절)"
// under keep-all + overflow-wrap:anywhere), so each half is its own unbreakable segment with a
// <wbr> between them; the only break opportunity is right before "(".
// `--corner-chars` is the visual width of the longer half (Hangul = 1, ASCII/brackets narrower)
// so phone CSS can shrink the type just enough that each half fits a 320px-wide cell.
const CORNER_NARROW_CHAR = /[\x20-\x7e]/;
function cornerVisualLength(text) {
  let n = 0;
  for (const ch of String(text)) n += CORNER_NARROW_CHAR.test(ch) ? 0.5 : 1;
  return n;
}
function splitCornerLabel(label) {
  const text = String(label ?? '');
  const at = text.indexOf('(');
  if (at <= 0) return null;
  return [text.slice(0, at), text.slice(at)];
}
function cornerLabelProps(label) {
  const parts = splitCornerLabel(label);
  if (!parts) return {};
  const chars = Math.max(...parts.map(cornerVisualLength));
  return { style: { '--corner-chars': String(Math.round(chars * 10) / 10) } };
}
function withBreakBeforeParen(React, label) {
  const parts = splitCornerLabel(label);
  if (!parts) return String(label ?? '');
  return [
    React.createElement('span', { key: 'main', className: bentoClass('day-corner-seg') }, parts[0]),
    React.createElement('wbr', { key: 'wbr' }),
    React.createElement('span', { key: 'paren', className: bentoClass('day-corner-seg') }, parts[1]),
  ];
}

function anniversaryBarPaint(ann) {
  const raw = String(ann && ann.category || '').toLowerCase();
  const category = raw === 'trip' ? 'travel' : raw;
  if (ANNIVERSARY_BAR_COLORS[category]) {
    return { category, color: ANNIVERSARY_BAR_COLORS[category] };
  }
  const badge = String(ann && ann.badgeColor || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(badge)) return { category: 'custom', color: badge };
  return { category: 'birthday', color: ANNIVERSARY_BAR_COLORS.birthday };
}

function computeFestivalBars(days, anniversariesList) {
  const bars = [];
  const rowCount = Math.ceil(days.length / 7);
  for (let row = 0; row < rowCount; row++) {
    const rowDays = days.slice(row * 7, row * 7 + 7);
    const byId = new Map();
    rowDays.forEach((day, col) => {
      getAnniversariesForDate(day.dateStr, anniversariesList).forEach(ann => {
        if (ann.type !== 'range') return;
        if (!byId.has(ann.id)) byId.set(ann.id, { ...ann, row, startCol: col, endCol: col });
        else byId.get(ann.id).endCol = col;
      });
    });
    byId.forEach(bar => bars.push(bar));
  }
  // A festival spanning multiple week rows produces one segment per row above — number them in
  // row order per festival id so only the true start/end edge (not a row-wrap seam) gets rounded.
  const spanIndexById = new Map();
  bars.forEach(bar => {
    const nextIndex = spanIndexById.has(bar.id) ? spanIndexById.get(bar.id) + 1 : 0;
    spanIndexById.set(bar.id, nextIndex);
    bar.spanIndex = nextIndex;
  });
  const totalSegmentsById = new Map();
  bars.forEach(bar => totalSegmentsById.set(bar.id, (totalSegmentsById.get(bar.id) || 0) + 1));
  bars.forEach(bar => {
    bar.totalSegments = totalSegmentsById.get(bar.id);
    bar.isFirstSegment = bar.spanIndex === 0;
    bar.isLastSegment = bar.spanIndex === bar.totalSegments - 1;
  });
  // Greedy interval-graph coloring so overlapping festivals in the same row stack instead of
  // painting on top of each other (same idea a day-grid calendar like FullCalendar uses).
  const barsByRow = new Map();
  bars.forEach(bar => {
    if (!barsByRow.has(bar.row)) barsByRow.set(bar.row, []);
    barsByRow.get(bar.row).push(bar);
  });
  barsByRow.forEach(rowBars => {
    rowBars.sort((a, b) => a.startCol - b.startCol);
    const levelEnds = [];
    rowBars.forEach(bar => {
      let level = levelEnds.findIndex(endCol => endCol < bar.startCol);
      if (level === -1) level = levelEnds.length;
      levelEnds[level] = bar.endCol;
      bar.level = level;
    });
  });
  return bars;
}

function BentoCalendarCard({ calendarContext, onSelectDate }) {
  const React = window.React;
  const normalizeMonthDate = value => {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) return null;
    return new Date(value.getFullYear(), value.getMonth(), 1);
  };
  // CalendarApp restores `year`/`month` from the URL before V2 mounts. Keep a
  // local fallback only for isolated component use, then route every mutation
  // back through the shared URL/state setter.
  const [fallbackMonthDate, setFallbackMonthDate] = React.useState(() => new Date());
  const sharedMonthDate = normalizeMonthDate(calendarContext?.currentMonthDate);
  const monthDate = sharedMonthDate || fallbackMonthDate;
  const setMonthDate = nextValue => {
    const requested = typeof nextValue === 'function' ? nextValue(monthDate) : nextValue;
    const nextDate = normalizeMonthDate(requested);
    if (!nextDate) return;
    setFallbackMonthDate(nextDate);
    if (typeof calendarContext?.setCurrentMonthAndSync === 'function') {
      calendarContext.setCurrentMonthAndSync(nextDate);
    }
  };
  const [monthPickerOpen, setMonthPickerOpen] = React.useState(false);
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const [pickerYear, setPickerYear] = React.useState(year);
  const [pickerMonth, setPickerMonth] = React.useState(month);
  const monthNames = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

  // The initial V2 card temporarily replaced the app's shared year/month backdrop with a
  // native <input type="month">. Apart from looking unlike the rest of V2, Safari presents
  // that control as a tiny browser-owned popover (the UI in the report). Keep the selection
  // state in React and render the same backdrop sheet used by the other calendar surfaces.
  const openMonthPicker = () => {
    setPickerYear(year);
    setPickerMonth(month);
    setMonthPickerOpen(true);
  };
  const applyMonthPicker = () => {
    setMonthDate(new Date(pickerYear, pickerMonth, 1));
    setMonthPickerOpen(false);
  };

  // Drag-to-move a participant's availability badge onto a different date -- ported from
  // ui-calendar-core.js's CalendarGrid (HTML5 drag-and-drop for desktop, long-press-then-drag
  // for touch, since native DnD never fires from touch input on any mobile browser). This card
  // reimplements the whole grid rather than reusing CalendarGrid (see the module doc comment
  // above BentoCalendarCard), so without this the move-by-drag gesture v1 users rely on had no
  // equivalent here at all -- only opening the date's detail modal and re-registering by hand.
  const onMoveAvailability = calendarContext?.handleMoveAvailability;
  const onMoveCultureLinkedAnniversary = calendarContext?.handleMoveCultureLinkedAnniversary;
  const TOUCH_LONG_PRESS_MS = 350;
  const TOUCH_MOVE_CANCEL_PX = 10;
  const touchDragRef = React.useRef(null);
  const justTouchDraggedRef = React.useRef(false);
  const [isTouchDragging, setIsTouchDragging] = React.useState(false);
  const [touchDragBadge, setTouchDragBadge] = React.useState(null);
  const [touchDropTargetDate, setTouchDropTargetDate] = React.useState(null);

  React.useEffect(() => {
    if (!isTouchDragging) return undefined;
    const originalTouchAction = document.body.style.touchAction;
    const originalOverflow = document.body.style.overflow;
    document.body.style.touchAction = 'none';
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.touchAction = originalTouchAction;
      document.body.style.overflow = originalOverflow;
    };
  }, [isTouchDragging]);

  // While a dot or anniversary is dragged with the mouse, only the day cells themselves take
  // pointer input: Safari drops nothing when the cursor ends over a child of the <button> cell
  // (a dot row, the 모임확정 pill). Applied after dragstart -- changing styles inside dragstart
  // itself can cancel the drag in Chrome.
  const setDragActive = (source, active) => {
    const grid = source && typeof source.closest === 'function' ? source.closest('.bp-cal-days-grid') : null;
    if (!grid) return;
    if (active) setTimeout(() => grid.classList.add('is-dnd-active'), 0);
    else grid.classList.remove('is-dnd-active');
  };

  const findDayCellDateAt = (x, y) => {
    const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
    // V2 cells are rendered through bentoClass, so their class is bp-day-cell.
    const cell = el && typeof el.closest === 'function' ? el.closest('.bp-day-cell, .day-cell') : null;
    return cell ? cell.dataset.dateStr || null : null;
  };

  const endTouchDrag = (targetDate) => {
    const state = touchDragRef.current;
    touchDragRef.current = null;
    setIsTouchDragging(false);
    setTouchDragBadge(null);
    setTouchDropTargetDate(null);
    if (!state || !state.dragging) return;
    justTouchDraggedRef.current = true;
    setTimeout(() => { justTouchDraggedRef.current = false; }, 300);
    if (!targetDate || targetDate === state.sourceDate) return;
    if (state.kind === 'anniversary') {
      if (typeof onMoveCultureLinkedAnniversary === 'function') {
        onMoveCultureLinkedAnniversary(state.anniversaryId, state.sourceDate, targetDate, state.title);
      }
    } else if (typeof onMoveAvailability === 'function') {
      onMoveAvailability(state.entryReferId, state.sourceDate, targetDate, state.participantId, state.participantName);
    }
  };

  const handleBadgeTouchStart = (event, entry, participant, dateStr) => {
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (touchDragRef.current) clearTimeout(touchDragRef.current.timer);
    const dragInfo = {
      entryReferId: entry.id,
      sourceDate: dateStr,
      participantId: entry.participantId,
      participantName: participant.name,
      color: participant.color,
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      dragging: false,
      timer: null,
    };
    dragInfo.timer = setTimeout(() => {
      if (touchDragRef.current !== dragInfo) return;
      dragInfo.dragging = true;
      setIsTouchDragging(true);
      setTouchDragBadge({ name: dragInfo.participantName, color: dragInfo.color, x: dragInfo.startX, y: dragInfo.startY });
      setTouchDropTargetDate(dateStr);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(15); } catch (e) {}
      }
    }, TOUCH_LONG_PRESS_MS);
    touchDragRef.current = dragInfo;
  };

  const handleAnniversaryTouchStart = (event, ann, dateStr, color) => {
    if (event.touches.length !== 1 || !isMovableAnniversary(ann)) return;
    const touch = event.touches[0];
    if (touchDragRef.current) clearTimeout(touchDragRef.current.timer);
    const dragInfo = {
      kind: 'anniversary',
      anniversaryId: ann.id,
      sourceDate: dateStr,
      title: ann.title || '기념일',
      color: color || 'var(--accent-primary)',
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      dragging: false,
      timer: null,
    };
    dragInfo.timer = setTimeout(() => {
      if (touchDragRef.current !== dragInfo) return;
      dragInfo.dragging = true;
      setIsTouchDragging(true);
      setTouchDragBadge({ name: dragInfo.title, color: dragInfo.color, x: dragInfo.startX, y: dragInfo.startY });
      setTouchDropTargetDate(dateStr);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(15); } catch (e) {}
      }
    }, TOUCH_LONG_PRESS_MS);
    touchDragRef.current = dragInfo;
  };

  const handleBadgeTouchMove = event => {
    const state = touchDragRef.current;
    if (!state) return;
    const touch = Array.from(event.touches).find(t => t.identifier === state.touchId);
    if (!touch) return;
    if (!state.dragging) {
      const dx = Math.abs(touch.clientX - state.startX);
      const dy = Math.abs(touch.clientY - state.startY);
      if (dx > TOUCH_MOVE_CANCEL_PX || dy > TOUCH_MOVE_CANCEL_PX) {
        clearTimeout(state.timer);
        touchDragRef.current = null;
      }
      return;
    }
    setTouchDragBadge(prev => (prev ? { ...prev, x: touch.clientX, y: touch.clientY } : prev));
    setTouchDropTargetDate(findDayCellDateAt(touch.clientX, touch.clientY));
  };

  const handleBadgeTouchEnd = event => {
    const state = touchDragRef.current;
    if (!state) return;
    clearTimeout(state.timer);
    if (state.dragging) {
      const touch = Array.from(event.changedTouches).find(t => t.identifier === state.touchId) || event.changedTouches[0];
      const targetDate = touch ? findDayCellDateAt(touch.clientX, touch.clientY) : null;
      event.preventDefault();
      endTouchDrag(targetDate);
    } else {
      touchDragRef.current = null;
    }
  };

  const handleBadgeTouchCancel = () => {
    const state = touchDragRef.current;
    if (state) clearTimeout(state.timer);
    endTouchDrag(null);
  };

  // Month navigation is independent from the long-press availability drag. A normal horizontal
  // sweep on the calendar advances the month, while an active long-press keeps owning the gesture
  // so moving a participant dot can never accidentally change the displayed month.
  const calendarSwipe = useCalendarMonthSwipe({
    onMonthDelta: delta => setMonthDate(date => new Date(date.getFullYear(), date.getMonth() + delta, 1)),
    isInteractionLocked: () => isTouchDragging || Boolean(touchDragRef.current?.dragging)
  });

  const calendar = calendarContext?.calendar || {};
  // Use the same normalized active participant list for both calendar dots and
  // the legend.  The raw calendar array can contain archived/stale color
  // values, which made the bottom category swatches disagree with the badges
  // rendered from participantsMap.
  const participants = getActiveParticipants(calendar);
  const anniversariesList = Array.isArray(calendarContext?.anniversaries) ? calendarContext.anniversaries : [];

  const participantsMap = React.useMemo(() => {
    return getActiveParticipants(calendar).reduce((acc, p) => {
      acc[p.id] = p;
      return acc;
    }, {});
  }, [calendar.participants]);

  const availMap = React.useMemo(() => {
    return getActiveAvailabilities(calendar).reduce((acc, entry) => {
      if (!acc[entry.date]) acc[entry.date] = [];
      acc[entry.date].push(entry);
      return acc;
    }, {});
  }, [calendar.availabilities]);

  const confirmedMeetings = React.useMemo(() => {
    return getTrulyConfirmedMeetings(calendar);
  }, [calendar]);

  const meetingMap = React.useMemo(() => {
    const map = {};
    confirmedMeetings.forEach(m => {
      if (m?.date) map[m.date] = m;
      if (Array.isArray(m?.dates)) {
        m.dates.forEach(d => { map[d] = m; });
      }
    });
    return map;
  }, [confirmedMeetings]);

  const holidayMap = React.useMemo(() => {
    const map = {};
    [year - 1, year, year + 1].forEach(y => {
      computeKoreanHolidaysForYear(y).forEach(e => {
        (map[e.date] = map[e.date] || []).push(e.name);
      });
    });
    return map;
  }, [year]);

  const solarTermMap = React.useMemo(() => {
    const map = {};
    [year - 1, year, year + 1].forEach(y => {
      Object.assign(map, getKoreanSolarTermsForYear(y));
    });
    return map;
  }, [year]);

  // Compute days array
  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const prevLastDate = new Date(year, month, 0).getDate();
  const days = [];

  // Prev month
  for (let i = firstDay - 1; i >= 0; i--) {
    const d = prevLastDate - i;
    const prevD = new Date(year, month - 1, d);
    days.push({
      dayNum: d,
      dateStr: `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}-${String(prevD.getDate()).padStart(2, '0')}`,
      isCurrentMonth: false,
    });
  }
  // Current month
  for (let i = 1; i <= lastDate; i++) {
    days.push({
      dayNum: i,
      dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
      isCurrentMonth: true,
    });
  }
  // Next month
  const totalCells = Math.ceil(days.length / 7) * 7;
  const nextDaysNeeded = totalCells - days.length;
  for (let i = 1; i <= nextDaysNeeded; i++) {
    const nextD = new Date(year, month + 1, i);
    days.push({
      dayNum: i,
      dateStr: `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, '0')}-${String(nextD.getDate()).padStart(2, '0')}`,
      isCurrentMonth: false,
    });
  }

  const todayStr = localTodaySeoul();

  const festivalBars = React.useMemo(
    () => computeFestivalBars(days, anniversariesList),
    [days.map(d => d.dateStr).join('|'), anniversariesList]
  );
  const rowRangeDepth = React.useMemo(() => {
    const depths = [];
    festivalBars.forEach(bar => {
      depths[bar.row] = Math.max(depths[bar.row] || 0, (bar.level || 0) + 1);
    });
    return depths;
  }, [festivalBars]);

  const cardTree = React.createElement('div', { className: bentoClass('cal-card') },
    // Month nav
    React.createElement('div', { className: bentoClass('cal-month-nav-row'), style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', position: 'relative' } },
      React.createElement('button', {
        onClick: openMonthPicker,
        'aria-expanded': monthPickerOpen,
        'aria-haspopup': 'dialog',
        className: bentoClass('ghost-btn cal-month-title'),
        style: { gap: '4px', fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)', padding: '2px 0' },
        type: 'button',
      },
        `${year}년 ${month + 1}월`,
        React.createElement('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' },
          React.createElement('path', { d: 'M6 9l6 6l6 -6' })
        )
      ),
      React.createElement('div', { className: bentoClass('cal-month-nav'), style: { display: 'flex', gap: '0px' } },
        React.createElement('button', {
          className: bentoClass('ghost-btn cal-nav-btn'),
          'aria-label': '이전달',
          type: 'button',
          onClick: () => calendarSwipe.navigateByMonth(-1),
        },
          React.createElement('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', style: { transform: 'rotate(90deg)' } },
            React.createElement('path', { d: 'M6 9l6 6l6 -6' })
          )
        ),
        React.createElement('button', {
          className: bentoClass('ghost-btn cal-today-btn'),
          style: { fontWeight: 700, fontSize: '0.75rem', padding: '6px 8px' },
          type: 'button',
          onClick: () => setMonthDate(new Date()),
        }, '오늘'),
        React.createElement('button', {
          className: bentoClass('ghost-btn cal-nav-btn'),
          'aria-label': '다음달',
          type: 'button',
          onClick: () => calendarSwipe.navigateByMonth(1),
        },
          React.createElement('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', style: { transform: 'rotate(-90deg)' } },
            React.createElement('path', { d: 'M6 9l6 6l6 -6' })
          )
        )
      )
    ),

    // Weekdays and month grid share one swipe surface. The inner content follows a finger while
    // dragging, then exits/enters as a whole so the weekday labels never visually lag the dates.
    React.createElement('div', {
      className: 'calendar-month-swipe-surface',
      'aria-label': '캘린더 월 이동: 좌우로 쓸어 이전 또는 다음 달 보기',
      ...calendarSwipe.surfaceProps
    }, React.createElement('div', {
      className: calendarSwipe.contentClassName,
      style: calendarSwipe.contentStyle
    },
    // Weekdays
    React.createElement('div', { className: bentoClass('cal-weekdays'), style: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: '2px' } },
      React.createElement('div', { className: bentoClass('weekday-label'), style: { color: '#EF4444' } }, '일'),
      React.createElement('div', { className: bentoClass('weekday-label') }, '월'),
      React.createElement('div', { className: bentoClass('weekday-label') }, '화'),
      React.createElement('div', { className: bentoClass('weekday-label') }, '수'),
      React.createElement('div', { className: bentoClass('weekday-label') }, '목'),
      React.createElement('div', { className: bentoClass('weekday-label') }, '금'),
      React.createElement('div', { className: bentoClass('weekday-label'), style: { color: '#2563EB' } }, '토')
    ),

    // Days grid
      React.createElement('div', { className: bentoClass('cal-days-grid'), style: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: '1px' } },
      days.map((day, dayIdx) => {
        const { dayNum, dateStr, isCurrentMonth } = day;
        const cellDate = new Date(dateStr);
        const dayOfWeek = cellDate.getDay();
        const isToday = dateStr === todayStr;
        const holidays = holidayMap[dateStr] || [];
        const isHoliday = holidays.length > 0 || dayOfWeek === 0;
        const solarTerm = solarTermMap[dateStr];
        const cornerLabel = holidays[0] || solarTerm || '';
        const isHolidayCorner = holidays.length > 0;
        const meeting = meetingMap[dateStr];
        const hasMeeting = !!meeting;
        const availEntries = availMap[dateStr] || [];
        const seenPids = new Set();
        const dots = [];
        availEntries.forEach(entry => {
          const p = participantsMap[entry.participantId];
          if (p && !seenPids.has(p.id)) {
            seenPids.add(p.id);
            dots.push({ p, entry });
          }
        });
        const isTouchDropTarget = isTouchDragging && touchDropTargetDate === dateStr;
        // Solo bars stay in the cell stack. Range (연일) segments are absolutely
        // pinned to the cell bottom so every day in the week shares one lane.
        const anns = getAnniversariesForDate(dateStr, anniversariesList).filter(ann => ann.type !== 'range');
        const row = Math.floor(dayIdx / 7);
        const col = dayIdx % 7;
        const rowDepth = rowRangeDepth[row] || 0;
        const rangeBars = festivalBars
          .filter(bar => bar.row === row && col >= bar.startCol && col <= bar.endCol)
          .map(bar => {
            const paint = anniversaryBarPaint(bar);
            const atStart = col === bar.startCol;
            const atEnd = col === bar.endCol;
            const roundLeft = atStart && bar.isFirstSegment;
            const roundRight = atEnd && bar.isLastSegment;
            const edge = roundLeft && roundRight ? 'is-single' : roundLeft ? 'is-start' : roundRight ? 'is-end' : 'is-mid';
            const title = bar.title || '기념일';
            // Each day cell paints its own segment, so only the row's first segment carries the
            // title, stretched across every remaining cell of the bar in this row (--ann-span) so
            // the full text fits and centers on the whole bar instead of repeating per day.
            const span = bar.endCol - col + 1;
            const spansCells = atStart && span > 1;
            // Any segment of a 연일 bar drags the whole period (planAnniversaryMove shifts both
            // ends by the distance from this cell to the drop cell).
            const movable = isMovableAnniversary(bar);
            return React.createElement('div', {
              key: `ann-range-${bar.id}-${dateStr}`,
              className: bentoClass(`ann-range day-anniversary ${edge}${atStart ? ' has-label' : ''}${spansCells ? ' label-spans' : ''} cat-${paint.category}${movable ? ' is-draggable' : ''}`),
              title: movable ? `${title} — 드래그하여 날짜 이동` : title,
              'aria-label': movable ? `${title}, 드래그하여 날짜 이동` : title,
              draggable: movable,
              onDragStart: movable ? event => {
                event.stopPropagation();
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'anniversary', anniversaryId: bar.id, sourceDate: dateStr, title }));
                setDragActive(event.currentTarget, true);
              } : undefined,
              onDragEnd: movable ? event => setDragActive(event.currentTarget, false) : undefined,
              onTouchStart: movable ? event => { event.stopPropagation(); handleAnniversaryTouchStart(event, bar, dateStr, paint.color); } : undefined,
              onTouchMove: movable ? event => { event.stopPropagation(); handleBadgeTouchMove(event); } : undefined,
              onTouchEnd: movable ? event => { event.stopPropagation(); handleBadgeTouchEnd(event); } : undefined,
              onTouchCancel: movable ? event => { event.stopPropagation(); handleBadgeTouchCancel(); } : undefined,
              style: {
                '--ann-level': bar.level || 0,
                '--anniversary-color': paint.color,
                '--ann-c': paint.color,
                ...(spansCells ? { '--ann-span': span, '--ann-rend': bar.isLastSegment ? '3px' : '-1px' } : {}),
              },
            }, atStart ? React.createElement('span', { className: bentoClass('day-anniversary-label') }, title) : null);
          });
        const cellClasses = [
          'day-cell',
          !isCurrentMonth ? 'other-month' : '',
          isToday ? 'today' : '',
          isHoliday ? 'holiday' : '',
          hasMeeting ? 'confirmed has-event' : '',
        ].filter(Boolean).join(' ');

        return React.createElement('button', {
          key: dateStr,
          className: bentoClass(cellClasses),
          type: 'button',
          'data-date-str': dateStr,
          // Explicit placement keeps each day in its own cell. Range bars are children
          // of the cell, not extra grid items, so they cannot steal a column.
          style: {
            gridRowStart: Math.floor(dayIdx / 7) + 1, gridColumnStart: (dayIdx % 7) + 1,
            ...(rowDepth > 0 ? { '--ann-lanes': rowDepth } : {}),
            ...(isTouchDropTarget ? { outline: '2px solid var(--accent-primary)', outlineOffset: '-2px' } : {}),
          },
          onClick: () => { if (!justTouchDraggedRef.current && !calendarSwipe.justSwipedRef.current) onSelectDate?.(dateStr); },
          onDragOver: event => { event.preventDefault(); },
          onDrop: event => {
            event.preventDefault();
            setDragActive(event.currentTarget, false);
            try {
              const rawData = event.dataTransfer.getData('text/plain');
              if (!rawData) return;
              const data = JSON.parse(rawData);
              if (data.sourceDate === dateStr) return;
              if (data.kind === 'anniversary') {
                if (typeof onMoveCultureLinkedAnniversary === 'function') {
                  onMoveCultureLinkedAnniversary(data.anniversaryId, data.sourceDate, dateStr, data.title);
                }
              } else if (typeof onMoveAvailability === 'function') {
                onMoveAvailability(data.entryReferId, data.sourceDate, dateStr, data.participantId, data.participantName);
              }
            } catch (err) {
              console.error('Drop error:', err);
            }
          },
          'aria-label': `${dateStr} 일정 상세`,
        },
          React.createElement('span', { className: bentoClass('day-num') }, dayNum),
          // Holiday + 모임확정 share one row (no stacked lines). Never render participant
          // schedule memos / meeting.note as free cell-body text under v2.
          (cornerLabel || hasMeeting) ? React.createElement('div', { className: bentoClass('day-head-row') },
            cornerLabel ? React.createElement('div', { className: bentoClass(`day-corner-label ${isHolidayCorner ? 'is-holiday' : ''} ${splitCornerLabel(cornerLabel) ? 'has-paren' : ''}`.trim()), ...cornerLabelProps(cornerLabel) }, withBreakBeforeParen(React, cornerLabel)) : null,
            hasMeeting ? React.createElement('span', {
              className: bentoClass('day-meeting-pill'),
              title: meeting.title || meeting.note || '모임확정',
              style: { background: 'var(--cal-schedule, #7C2FE5)' },
            },
              React.createElement('span', { className: 'meeting-pill-text-full' }, '모임확정'),
              React.createElement('span', { className: 'meeting-pill-text-short' }, '모임')
            ) : null
          ) : null,
          dots.length > 0 ? React.createElement('div', { className: bentoClass('dot-row') },
            dots.map(({ p, entry }) => {
              // p always comes from participantsMap (real active participants only) -- a
              // BULK_NO_PARTICIPANT_ID entry has no matching p and is filtered out above, so
              // every dot reaching here is draggable (unlike CalendarGrid's ported isNone guard).
              return React.createElement('span', {
                key: p.id,
                className: bentoClass('p-dot'),
                'data-author-name': p.name,
                // touch-action none: after the long-press, moving the finger drags the dot
                // instead of scrolling the page (touch-action is fixed when the touch starts).
                style: { background: p.color || 'var(--brand)', touchAction: 'none' },
                title: entry.note ? `${p.name}: ${entry.note}` : p.name,
                draggable: true,
                onDragStart: event => {
                  event.stopPropagation();
                  event.dataTransfer.setData('text/plain', JSON.stringify({
                    entryReferId: entry.id, sourceDate: dateStr,
                    participantId: entry.participantId, participantName: p.name,
                  }));
                  setDragActive(event.currentTarget, true);
                },
                onDragEnd: event => setDragActive(event.currentTarget, false),
                onTouchStart: event => { event.stopPropagation(); handleBadgeTouchStart(event, entry, p, dateStr); },
                onTouchMove: event => { event.stopPropagation(); handleBadgeTouchMove(event); },
                onTouchEnd: event => { event.stopPropagation(); handleBadgeTouchEnd(event); },
                onTouchCancel: event => { event.stopPropagation(); handleBadgeTouchCancel(); },
                onClick: event => { event.stopPropagation(); },
              });
            })
          ) : null,
          anns.length > 0 ? React.createElement('div', { className: bentoClass('day-bar-stack') },
            anns.slice(0, 4).map((ann, annIdx) => {
              const title = ann.title || '기념일';
              const paint = anniversaryBarPaint(ann);
              const movableAnn = isMovableAnniversary(ann);
              return React.createElement('div', {
                key: ann.id || `${dateStr}_ann_${annIdx}`,
                className: bentoClass(`day-anniversary solo cat-${paint.category}${movableAnn ? ' is-draggable' : ''}`),
                title: movableAnn ? `${title} — 드래그하여 날짜 이동` : title,
                'aria-label': movableAnn ? `${title}, 드래그하여 날짜 이동` : title,
                draggable: movableAnn,
                onDragStart: movableAnn ? event => {
                  event.stopPropagation();
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', JSON.stringify({
                    kind: 'anniversary', anniversaryId: ann.id, sourceDate: dateStr, title,
                  }));
                  setDragActive(event.currentTarget, true);
                } : undefined,
                onDragEnd: movableAnn ? event => setDragActive(event.currentTarget, false) : undefined,
                onTouchStart: movableAnn ? event => { event.stopPropagation(); handleAnniversaryTouchStart(event, ann, dateStr, paint.color); } : undefined,
                onTouchMove: movableAnn ? event => { event.stopPropagation(); handleBadgeTouchMove(event); } : undefined,
                onTouchEnd: movableAnn ? event => { event.stopPropagation(); handleBadgeTouchEnd(event); } : undefined,
                onTouchCancel: movableAnn ? event => { event.stopPropagation(); handleBadgeTouchCancel(); } : undefined,
                style: {
                  '--anniversary-color': paint.color,
                  '--ann-c': paint.color,
                  ...(movableAnn ? { cursor: 'grab', touchAction: 'auto' } : {}),
                },
              }, React.createElement('span', {
                className: bentoClass('day-anniversary-label'),
              }, title));
            })
          ) : null,
          rangeBars
        );
      })
    ),

    // Legend
    React.createElement('div', { className: bentoClass('cal-legend') },
      participants.map(p => React.createElement('span', { key: p.id },
        React.createElement('span', { className: bentoClass('dot'), style: { background: p.color || '#A78BFA' } }),
        p.name
      ))
    )))
  );

  // Floating badge that follows the finger while a touch drag is active -- portaled to <body>
  // so it renders above everything regardless of where this card sits in the DOM.
  const touchDragIndicator = touchDragBadge && typeof document !== 'undefined' && window.ReactDOM?.createPortal
    ? window.ReactDOM.createPortal(React.createElement('div', {
      className: 'v2-avail-drag-ghost',
      style: { left: `${touchDragBadge.x}px`, top: `${touchDragBadge.y}px`, backgroundColor: touchDragBadge.color },
    }, touchDragBadge.name), document.body)
    : null;

  const monthPickerSheet = monthPickerOpen
    ? React.createElement('div', {
      className: 'bottom-sheet-overlay bp-month-picker-overlay lds-bd',
      role: 'presentation',
      onClick: () => setMonthPickerOpen(false),
      style: { zIndex: 12000 },
    }, React.createElement('section', {
      className: 'bottom-sheet',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '연월 선택',
      onClick: event => event.stopPropagation(),
    },
      React.createElement('div', { className: 'bottom-sheet-header' },
        React.createElement('h4', null, '연월 선택'),
        React.createElement('button', {
          type: 'button',
          className: 'bp-month-picker-close',
          'aria-label': '연월 선택 닫기',
          onClick: () => setMonthPickerOpen(false),
        }, '✕')
      ),
      React.createElement('div', { className: 'bottom-sheet-body' },
        React.createElement('div', { className: 'bp-month-picker-field' },
          React.createElement('span', { className: 'bp-month-picker-label' }, '년도'),
          React.createElement('div', { className: 'bp-month-picker-year' },
            React.createElement('button', {
              type: 'button',
              className: 'btn btn-secondary',
              'aria-label': '이전 연도',
              onClick: () => setPickerYear(value => value - 1),
            }, '‹'),
            React.createElement('strong', null, `${pickerYear}년`),
            React.createElement('button', {
              type: 'button',
              className: 'btn btn-secondary',
              'aria-label': '다음 연도',
              onClick: () => setPickerYear(value => value + 1),
            }, '›')
          )
        ),
        React.createElement('div', { className: 'bp-month-picker-field' },
          React.createElement('span', { className: 'bp-month-picker-label' }, '월'),
          React.createElement('div', { className: 'bp-month-picker-months' },
            monthNames.map((name, index) => React.createElement('button', {
              key: name,
              type: 'button',
              className: index === pickerMonth ? 'is-selected' : undefined,
              'aria-pressed': index === pickerMonth,
              onClick: () => setPickerMonth(index),
            }, name))
          )
        ),
        React.createElement('button', {
          type: 'button',
          className: 'btn btn-primary bp-month-picker-apply',
          onClick: applyMonthPicker,
        }, `${pickerYear}년 ${pickerMonth + 1}월로 이동`)
      )
    ))
    : null;
  const portaledMonthPickerSheet = monthPickerSheet && typeof document !== 'undefined' && window.ReactDOM?.createPortal
    ? window.ReactDOM.createPortal(monthPickerSheet, document.body)
    : monthPickerSheet;

  return React.createElement(React.Fragment, null, cardTree, touchDragIndicator, portaledMonthPickerSheet);
}


/** Destinations for the hero quick-nav row above the D-day badge.
 * Mobile (<768): icon stacked over label. Tablet (768–1199): icon + label in a row.
 * Desktop (>=1200) keeps the persistent side rail, so the row is hidden there. */
function HeroWeatherBox({ weatherLocation, onSelectDate, calendar, upcomingMeetings }) {
  const React = window.React;

  // 1. 사용자 지역 설정 우선순위: localStorage -> weatherLocation -> 서울특별시
  const readSavedUserLocation = () => {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('gather_weather_user_location');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.name && parsed.lat != null && parsed.lon != null) {
            const lat = Number(parsed.lat);
            const lon = Number(parsed.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
            return {
              name: String(parsed.name).trim(),
              lat,
              lon,
              regionName: String(parsed.regionName || '').trim(),
              areaName: String(parsed.areaName || '').trim(),
              needsReverseGeocode: Boolean(parsed.needsReverseGeocode)
            };
          }
        }
      }
    } catch (_) {}
    return null;
  };

  const [savedUserLoc, setSavedUserLoc] = React.useState(() => readSavedUserLocation());
  const effectiveBaseLocation = savedUserLoc
    || weatherLocation
    || { name: '서울특별시', lat: 37.566, lon: 126.9784 };

  const handleSaveLocation = (loc) => {
    if (loc && loc.lat != null && loc.lon != null) {
      setSavedUserLoc(loc);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('gather_weather_user_location', JSON.stringify(loc));
        }
      } catch (_) {}
    }
  };

  const lat = effectiveBaseLocation.lat || 37.566;
  const lon = effectiveBaseLocation.lon || 126.9784;
  const [selectedWeatherDate, setSelectedWeatherDate] = React.useState(null);

  // 2. 모임확정 일자 집합 (D-day 뱃지 타깃)
  const confirmedMeetingDates = React.useMemo(() => {
    const dates = new Set();
    if (Array.isArray(upcomingMeetings)) {
      upcomingMeetings.forEach(m => {
        if (m?.date) dates.add(m.date);
        if (Array.isArray(m?.dates)) m.dates.forEach(d => dates.add(d));
      });
    }
    const truly = getTrulyConfirmedMeetings(calendar);
    truly.forEach(m => {
      if (m?.date) dates.add(m.date);
      if (Array.isArray(m?.dates)) m.dates.forEach(d => dates.add(d));
    });
    return dates;
  }, [calendar, upcomingMeetings]);

  const days = React.useMemo(() => {
    const res = [];
    const labels = ['어제', '오늘', '내일', '모레'];
    const now = new Date();
    // Mobile baseline caps at offset <= 3 (5 days), while extended layout generates up to offset <= 8 (10 days) for PC/tablet.
    for (let offset = -1; offset <= 8; offset += 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      res.push({
        offset,
        label: labels[offset + 1] || `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`,
        dateStr,
        isToday: offset === 0,
      });
    }
    return res;
  }, []);

  const [weatherData, setWeatherData] = React.useState(() => readFourDayWeatherMem(lat, lon));

  React.useEffect(() => {
    let active = true;
    fetchFourDayForecast(lat, lon)
      .then(data => {
        if (active && data) setWeatherData(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [lat, lon]);

  // A day with a place registered for it (place memo date / visitDate) shows that place's
  // weather; every other day uses the saved region (or 서울). The D-day badge calls the same
  // resolver, so both paint one daily max and weather code.
  const placeCoordsByDate = React.useMemo(() => {
    const map = {};
    days.forEach(day => {
      const withCoords = orderedPlacesForDate(calendar, day.dateStr).find(p => p != null && p.lat != null && p.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)));
      if (withCoords) map[day.dateStr] = meetingPlaceWeatherCoords(calendar, day.dateStr);
    });
    return map;
  }, [days, calendar]);
  const [placeForecasts, setPlaceForecasts] = React.useState({});

  React.useEffect(() => {
    let active = true;
    const entries = Object.entries(placeCoordsByDate);
    if (!entries.length) {
      setPlaceForecasts({});
      return undefined;
    }
    Promise.all(entries.map(([dateStr, coords]) => (
      resolveDailyForecast(coords.lat, coords.lon, dateStr)
        .then(value => [dateStr, value])
        .catch(() => [dateStr, null])
    ))).then(rows => {
      if (!active) return;
      const next = {};
      rows.forEach(([dateStr, value]) => { if (value) next[dateStr] = value; });
      setPlaceForecasts(next);
    });
    return () => { active = false; };
  }, [placeCoordsByDate]);

  // 3. 날짜별 날씨 위치: ① 그날 일정에 등록된 장소 → ② 저장해둔 날씨 지역 → ③ 서울.
  // The modal asks again whenever its own day strip changes date, so one day's place never
  // sticks to the other days.
  const resolveWeatherLocationForDate = React.useCallback((dateStr) => {
    if (!dateStr) return effectiveBaseLocation;
    const places = orderedPlacesForDate(calendar, dateStr);
    const withCoords = places.find(p => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lng)) && p.lat != null && p.lng != null);
    if (withCoords) {
      const placeAreaName = String(withCoords.address || withCoords.roadAddress || withCoords.addressName || '').trim();
      return {
        lat: Number(withCoords.lat),
        lon: Number(withCoords.lng),
        name: String(withCoords.name || withCoords.alias || withCoords.address || '모임 장소').trim(),
        areaName: placeAreaName,
        isMeetingPlace: true,
        needsReverseGeocode: !placeAreaName
      };
    }
    const firstPlace = places[0];
    const meeting = confirmedMeetingDates.has(dateStr)
      ? ((Array.isArray(upcomingMeetings) ? upcomingMeetings : [])
        .find(m => m?.date === dateStr || (Array.isArray(m?.dates) && m.dates.includes(dateStr)))
        || getTrulyConfirmedMeetings(calendar).find(m => m?.date === dateStr || (Array.isArray(m?.dates) && m.dates.includes(dateStr))))
      : null;
    const placeName = firstPlace ? String(firstPlace.name || firstPlace.alias || firstPlace.address || '').trim() : (typeof meeting?.place === 'string' ? meeting.place.trim() : '');
    if (placeName) {
      return {
        lat: effectiveBaseLocation.lat,
        lon: effectiveBaseLocation.lon,
        name: placeName,
        areaName: String(firstPlace?.address || firstPlace?.roadAddress || firstPlace?.addressName || '').trim(),
        isMeetingPlace: true,
        needsGeocode: true,
        needsReverseGeocode: false
      };
    }
    return effectiveBaseLocation;
  }, [confirmedMeetingDates, calendar, upcomingMeetings, effectiveBaseLocation]);
  const modalWeatherLocation = React.useMemo(
    () => resolveWeatherLocationForDate(selectedWeatherDate),
    [resolveWeatherLocationForDate, selectedWeatherDate]
  );

  React.useEffect(() => {
    if (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.WeatherDetailModal) return;
    import('./ui-weather.js').catch(() => {});
  }, []);

  const WeatherDetailModal = (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.WeatherDetailModal)
    || bindUiComponentAliases(React).WeatherDetailModal;

  return React.createElement(React.Fragment, null,
    React.createElement('div', {
      className: 'bp-hero-weather-row',
      role: 'region',
      'aria-label': `${effectiveBaseLocation.name || '지역'} 날씨`
    },
      days.map(day => {
        const isConfirmed = confirmedMeetingDates.has(day.dateStr);
        const placeCoords = placeCoordsByDate[day.dateStr] || null;
        const cachedPlace = placeCoords ? readFourDayWeatherMem(placeCoords.lat, placeCoords.lon) : null;
        const forecast = placeCoords
          ? (placeForecasts[day.dateStr] || (cachedPlace && cachedPlace[day.dateStr]) || null)
          : (weatherData ? weatherData[day.dateStr] : null);
        const code = forecast?.code ?? 1;
        const maxTemp = forecast?.max != null ? Math.round(forecast.max) : null;
        const minTemp = forecast?.min != null ? Math.round(forecast.min) : null;
        const tempText = maxTemp != null ? `${maxTemp}°` : (weatherData ? '-' : '...');

        const ddayText = isConfirmed ? formatDDayLabel(day.dateStr) : null;
        const fullTitle = `${day.label}${ddayText ? ` (${ddayText} 모임확정)` : ''} (${day.dateStr})${maxTemp != null ? `: ${maxTemp}°` : ''}${minTemp != null ? ` / ${minTemp}°` : ''} - 일기예보 상세 보기`;

        const isPast = day.offset < 0;

        return React.createElement('button', {
          type: 'button',
          key: day.dateStr,
          className: `bp-hero-weather-col${day.isToday ? ' is-today' : ''}${isConfirmed ? (isPast ? ' has-past-dday' : ' has-dday') : ''}`,
          title: fullTitle,
          'aria-label': fullTitle,
          onClick: () => setSelectedWeatherDate(day.dateStr),
        },
          isConfirmed && ddayText
            ? (isPast
                ? React.createElement('span', { className: 'bp-hero-weather-day bp-hero-weather-past-dday' }, ddayText)
                : React.createElement('span', { className: 'bp-hero-weather-day bp-hero-weather-dday-badge' }, ddayText))
            : React.createElement('span', { className: 'bp-hero-weather-day' }, day.label),
          React.createElement('span', { className: 'bp-hero-weather-icon', 'aria-hidden': 'true' },
            getWeatherIcon(code, 22)
          ),
          React.createElement('span', { className: 'bp-hero-weather-temp' }, tempText)
        );
      })
    ),
    selectedWeatherDate && WeatherDetailModal && React.createElement(WeatherDetailModal, {
      dateStr: selectedWeatherDate,
      weatherLocation: modalWeatherLocation,
      resolveLocationForDate: resolveWeatherLocationForDate,
      days,
      confirmedDates: confirmedMeetingDates,
      onClose: () => setSelectedWeatherDate(null),
      onSaveLocation: handleSaveLocation,
      onSelectDate: (targetDate) => {
        setSelectedWeatherDate(null);
        onSelectDate?.(targetDate);
      }
    })
  );
}

function HeroTodayOrWeather({ calendar, upcomingMeetings, onSelectDate }) {
  const React = window.React;
  const todayStr = localTodaySeoul();

  const todayMeeting = React.useMemo(() => {
    const fromUpcoming = Array.isArray(upcomingMeetings) ? upcomingMeetings.find(m => m.date === todayStr) : null;
    if (fromUpcoming) return fromUpcoming;
    const all = getTrulyConfirmedMeetings(calendar);
    return all.find(m => m.date === todayStr || (Array.isArray(m?.dates) && m.dates.includes(todayStr))) || null;
  }, [calendar, upcomingMeetings, todayStr]);

  const todayAnniversary = React.useMemo(() => {
    const list = getAnniversariesForDate(calendar?.anniversaries || [], todayStr);
    return list && list.length > 0 ? list[0] : null;
  }, [calendar?.anniversaries, todayStr]);

  const todayPlace = React.useMemo(() => {
    const allPlaces = getCalendarPlaces(calendar);
    const matched = allPlaces.filter(p => doesPlaceMatchDate(p, todayStr));
    return matched[0] || null;
  }, [calendar, todayStr]);

  const todaySchedule = todayMeeting || todayAnniversary;

  const todayMemos = React.useMemo(() => {
    const participants = calendar?.participants || [];
    return getActiveAvailabilities(calendar || {})
      .filter(e => e.date === todayStr && e.note && String(e.note).trim() && e.participantId !== BULK_NO_PARTICIPANT_ID)
      .map(e => {
        const p = participants.find(part => part.id === e.participantId);
        const rawNote = String(e.note).trim().replace(/\s+/g, ' ');
        const cleanNote = rawNote.replace(/https?:\/\/[^\s]+/gi, '').trim().replace(/\s{2,}/g, ' ');
        if (!cleanNote) return null;
        const fullName = p?.name || '참여자';
        const shortName = shortParticipantName(fullName);
        return {
          id: e.participantId || e.id,
          name: shortName,
          color: p?.color || '#A78BFA',
          note: cleanNote,
          fullNote: rawNote,
        };
      })
      .filter(Boolean);
  }, [calendar, todayStr]);

  const hasTodayContent = todaySchedule || (todayMemos && todayMemos.length > 0);

  let todayBox = null;
  if (hasTodayContent) {
    const isMeeting = !!todayMeeting;
    const placeName = todayPlace?.name || (typeof todayMeeting?.place === 'string' ? todayMeeting.place.trim() : '');
    const meetingTitle = (todayMeeting?.title && todayMeeting.title !== '모임확정') ? todayMeeting.title.trim() : '';
    const meetingNote = (todayMeeting?.note && todayMeeting.note !== meetingTitle) ? todayMeeting.note.trim() : '';
    const timeStr = todayMeeting?.time ? String(todayMeeting.time).trim() : '';

    const title = meetingTitle
      || placeName
      || todayAnniversary?.title
      || (todayMemos.length > 0 ? '오늘의 일정' : (isMeeting ? '오늘 확정된 모임' : '오늘의 일정'));

    const subtitleParts = [];
    if (placeName && placeName !== title) subtitleParts.push(`📍 ${placeName}`);
    if (timeStr) subtitleParts.push(timeStr);
    if (meetingNote && meetingNote !== title && meetingNote !== placeName) subtitleParts.push(meetingNote);
    if (todayAnniversary && !isMeeting && todayAnniversary.title !== title) subtitleParts.push('기념일');

    const subtitle = subtitleParts.join(' · ');

    todayBox = React.createElement('div', {
      className: 'bp-hero-today-box',
      role: 'button',
      tabIndex: 0,
      'aria-label': `오늘 일정: ${title}${todayMemos.length ? `, 참여자 메모 ${todayMemos.length}건` : ''}`,
      onClick: () => onSelectDate?.(todayStr),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectDate?.(todayStr);
        }
      }
    },
      React.createElement('div', { className: 'bp-hero-today-main-row' },
        React.createElement('div', { className: 'bp-hero-today-left' },
          React.createElement('span', { className: 'bp-hero-today-badge' }, 'TODAY'),
          React.createElement('div', { className: 'bp-hero-today-text' },
            React.createElement('span', { className: 'bp-hero-today-title' }, title),
            subtitle ? React.createElement('span', { className: 'bp-hero-today-subtitle' }, subtitle) : null
          )
        ),
        React.createElement('span', { className: 'bp-hero-today-arrow', 'aria-hidden': 'true' },
          React.createElement('svg', {
            width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
            strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round'
          }, React.createElement('path', { d: 'M9 18l6-6-6-6' }))
        )
      ),
      todayMemos.length > 0 ? React.createElement('div', {
        className: 'bp-dday-participant-memos bp-hero-today-memos',
        'aria-label': '오늘 참여자 메모'
      },
        todayMemos.map(m => React.createElement(DdayParticipantMemoChip, { key: m.id, memo: m }))
      ) : null
    );
  }

  // 날씨 정보는 항상 상시 노출되며, 오늘 일정이 있을 경우 투데이 박스 아래에 함께 배치됩니다.
  const weatherElement = React.createElement(HeroWeatherBox, {
    weatherLocation: calendar?.weatherLocation,
    onSelectDate,
    calendar,
    upcomingMeetings
  });

  if (!todayBox) {
    return weatherElement;
  }

  return React.createElement(React.Fragment, null,
    todayBox,
    weatherElement
  );
}

function CalendarPane({ calendarContext, recordsContext, onOpenDate, onChangeView, onOpenChatMessage, onOpenMemo, onOpenGalleryAnalysis, calendarName, onOpenCalendarSettings, onOpenAnniversaries, onOpenSideNav, settlementBalanceBadge }) {
  const React = window.React;
  const todayStr = localTodaySeoul();

  const mergedCalendar = React.useMemo(() => {
    const base = calendarContext?.calendar || {};
    const recPlaces = recordsContext?.placesProps?.calendar?.places;
    if (Array.isArray(recPlaces) && recPlaces.length > 0) {
      return { ...base, places: unionPlaces(base, recPlaces) };
    }
    return base;
  }, [calendarContext?.calendar, recordsContext?.placesProps?.calendar?.places]);

  const todayMeeting = React.useMemo(() => {
    const fromUpcoming = Array.isArray(calendarContext?.upcomingMeetings)
      ? calendarContext.upcomingMeetings.find(m => m.date === todayStr)
      : null;
    if (fromUpcoming) return fromUpcoming;
    const all = getTrulyConfirmedMeetings(mergedCalendar);
    return all.find(m => m.date === todayStr || (Array.isArray(m?.dates) && m.dates.includes(todayStr))) || null;
  }, [calendarContext?.upcomingMeetings, mergedCalendar, todayStr]);

  const remainingUpcomingMeetings = React.useMemo(() => {
    const all = calendarContext?.upcomingMeetings || [];
    return todayMeeting ? all.filter(m => m.date !== todayStr) : all;
  }, [calendarContext?.upcomingMeetings, todayMeeting, todayStr]);

  const hasUpcomingMeeting = (todayMeeting || remainingUpcomingMeetings.length > 0);

  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: `bp-hero-zone${hasUpcomingMeeting ? '' : ' bp-hero-zone--no-dday'}` },
      React.createElement('span', { className: 'bp-hero-aurora', 'aria-hidden': 'true' }),
      React.createElement(TopHeader, { calendarName, onOpenCalendarSettings, onOpenAnniversaries }),
      React.createElement(HeroTodayOrWeather, {
        calendar: mergedCalendar,
        upcomingMeetings: calendarContext?.upcomingMeetings,
        onSelectDate: onOpenDate,
      }),
      React.createElement(RenewalHero, { meetings: remainingUpcomingMeetings, calendar: mergedCalendar, onSelectDate: onOpenDate })
    ),
    React.createElement('button', {
      type: 'button',
      className: 'bp-fab bp-home-menu-fab',
      'aria-label': '메뉴',
      title: '메뉴',
      onClick: onOpenSideNav,
    }, React.createElement(TabIcon, { id: 'more', size: 22 })),

    React.createElement(HomeActivitySummary, {
      calendarContext: {
        ...calendarContext,
        displayChatMessages: (Array.isArray(calendarContext?.displayChatMessages) && calendarContext.displayChatMessages.length > 0)
          ? calendarContext.displayChatMessages
          : (recordsContext?.mediaProps?.chatMessages || []),
        memos: (Array.isArray(recordsContext?.memoProps?.memos) && recordsContext.memoProps.memos.length > 0)
          ? recordsContext.memoProps.memos
          : (calendarContext?.memos || []),
        places: (Array.isArray(mergedCalendar?.places) && mergedCalendar.places.length > 0)
          ? mergedCalendar.places
          : (recordsContext?.placesProps?.calendar?.places || calendarContext?.places || []),
        galleryPhotoIndex: {
          items: Array.isArray(recordsContext?.mediaProps?.indexedPhotos) && recordsContext.mediaProps.indexedPhotos.length > 0
            ? recordsContext.mediaProps.indexedPhotos
            : (Array.isArray(calendarContext?.galleryPhotoIndex?.items) ? calendarContext.galleryPhotoIndex.items : []),
          status: recordsContext?.mediaProps?.indexedPhotoStatus || calendarContext?.galleryPhotoIndex?.status,
          loading: !!(recordsContext?.mediaProps?.indexedPhotoLoading ?? calendarContext?.galleryPhotoIndex?.loading),
        },
        setActiveLightbox: recordsContext?.mediaProps?.setActiveLightbox || calendarContext?.setActiveLightbox,
        onMemoCommentsChange: recordsContext?.memoProps?.onMemoCommentsChange || calendarContext?.onMemoCommentsChange,
        calendar: mergedCalendar,
        // HomeActivitySummary always passes the complete memo record.  Keep
        // the legacy callback compatible by converting it back to an id only
        // when the V2 shell has not supplied its focused-navigation handler.
        onOpenMemo: onOpenMemo || (memo => recordsContext?.memoProps?.onOpenMemo?.(memo?.id || memo)),
        onToggleMemoPin: calendarContext?.onToggleMemoPin || calendarContext?.dateModalProps?.onToggleMemoPin,
      },
      onOpenDate,
      onChangeView,
      onOpenChatMessage,
      onOpenGalleryAnalysis
    }),
    React.createElement('footer', { className: bentoClass('renewal-home-footer footer') },
      React.createElement('span', null, 'Copyright © 2026 렛츠 캘린더. All Rights Reserved.'),
      React.createElement('span', { className: bentoClass('renewal-home-footer-links links') },
        React.createElement('b', null, 'FAMILY LINK'), React.createElement('b', null, '밖에눈오나'), React.createElement('b', null, 'Culture Flow')
      )
    )
  );
}

// Home summary cards (채팅/메모/갤러리/장소) reuse the exact same 채팅/메모/갤러리/장소
// glyphs as the side-nav (TABLER_ICONS, above). Always renders the off/outline variant: these
// are static section headings, not on/off toggles, and the badge's own solid color fill (white
// icon on a colored gradient square, see .bp-bento-card-icon in design.css) already carries the
// visual "this section" identity.
function HomeSectionIcon({ kind }) {
  const React = window.React;
  const def = TABLER_ICONS[kind] || TABLER_ICONS.chat;
  return React.createElement('svg', {
    width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
    style: { display: 'block', shapeRendering: 'geometricPrecision' },
    dangerouslySetInnerHTML: { __html: def.off },
  });
}

/**
 * Module-scoped so React keeps a stable component type across parent re-renders.
 * Defining this inside HomeActivitySummary remounted every section on each render and
 * replayed bp-rise-in (enter), which looked like 채팅/메모/갤러리/장소 flickering while scrolling.
 */
function HomeSummarySection({ title, kind, children, onMore, delay }) {
  const React = window.React;
  return React.createElement('div', {
    className: bentoClass(`renewal-home-summary-section bento-card wide enter is-${kind}${kind === 'gallery' ? ' gallery-bleed' : ''}`),
    style: delay ? { animationDelay: delay } : undefined,
  },
    React.createElement('div', { className: bentoClass('renewal-home-summary-heading bento-card-head') },
      React.createElement('span', { className: bentoClass('renewal-home-summary-heading-icon bento-card-icon') }, React.createElement(HomeSectionIcon, { kind })),
      React.createElement('span', { className: bentoClass('bento-card-title') }, title),
      onMore && React.createElement('button', { type: 'button', className: bentoClass('more-link'), onClick: onMore }, '전체보기')
    ), children);
}

/**
 * Home cards intentionally page their already-loaded data instead of starting another Firestore
 * read. The gesture is shared by every support section; controls remain available to keyboard
 * and mouse users and the moving page is clipped to its card while it transitions.
 */
function HomeSummaryPager({ items, renderPage, label }) {
  const React = window.React;
  const pages = Array.isArray(items) ? items.filter(Boolean) : [];
  const [pageIndex, setPageIndex] = React.useState(0);
  React.useEffect(() => {
    setPageIndex(previous => Math.min(Math.max(0, pages.length - 1), previous));
  }, [pages.length]);
  const swipe = useHomeSummarySwipe({
    pageCount: pages.length,
    pageIndex,
    onPageChange: setPageIndex,
  });
  if (!pages.length) return null;
  const current = pages[Math.min(pageIndex, pages.length - 1)];
  return React.createElement('div', {
    className: 'home-summary-pager',
    'aria-label': `${label} ${pageIndex + 1} / ${pages.length}`,
    ...swipe.surfaceProps,
    onClickCapture: event => {
      if (!swipe.justSwipedRef.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
  },
    React.createElement('div', {
      className: swipe.contentClassName,
      style: swipe.contentStyle,
    }, renderPage(current, pageIndex)),
    pages.length > 1 ? React.createElement('div', {
      className: 'home-summary-pager-nav',
      'aria-label': `${label} 페이지`,
      onPointerDown: e => e.stopPropagation(),
      onTouchStart: e => e.stopPropagation(),
      onClick: e => e.stopPropagation(),
    },
      React.createElement('button', {
        type: 'button',
        className: 'home-summary-pager-arrow is-previous',
        onClick: e => {
          e.preventDefault();
          e.stopPropagation();
          swipe.changePage(-1);
        },
        disabled: pageIndex <= 0,
        'aria-label': `${label} 이전`,
      }, '‹'),
      React.createElement('span', { className: 'home-summary-pager-dots', 'aria-hidden': 'true' }, pages.map((_, index) => React.createElement('i', {
        key: index,
        className: index === pageIndex ? 'is-active' : '',
      }))),
      React.createElement('button', {
        type: 'button',
        className: 'home-summary-pager-arrow is-next',
        onClick: e => {
          e.preventDefault();
          e.stopPropagation();
          swipe.changePage(1);
        },
        disabled: pageIndex >= pages.length - 1,
        'aria-label': `${label} 다음`,
      }, '›')
    ) : null
  );
}

const PLACE_CATEGORY_FALLBACK = { restaurant: '식당', food: '식당', cafe: '카페', play: '놀이', lodging: '숙박', shopping: '쇼핑', other: '기타' };

function homePlaceCategory(place, calendar) {
  const cats = (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.getPlaceCategories)
    ? window.GATHER_APP_UTILS.getPlaceCategories(calendar)
    : [];
  const cat = Array.isArray(cats) ? cats.find(c => c && c.id === place.categoryId) : null;
  return {
    name: place.categoryName || cat?.name || PLACE_CATEGORY_FALLBACK[place.categoryId] || '기타',
    color: cat?.color || '#6b6580',
  };
}

function homePlaceVisitLine(place) {
  const utils = window.GATHER_APP_UTILS || {};
  const entries = typeof utils.parsePlaceMemoEntries === 'function' ? utils.parsePlaceMemoEntries(place?.memo) : [];
  const dated = typeof utils.sortVisitEntriesRecentFirst === 'function'
    ? utils.sortVisitEntriesRecentFirst(entries.filter(entry => entry && entry.date))
    : entries.filter(entry => entry && entry.date);
  const latest = dated[0];
  if (!latest) return '';
  const iso = typeof utils.normalizePlaceDateForSort === 'function'
    ? utils.normalizePlaceDateForSort(latest.date)
    : latest.date;
  const match = String(iso || latest.date || '').match(/(\d{2,4})[-.](\d{2})[-.](\d{2})/);
  const short = match ? `${String(match[1]).slice(-2)}.${match[2]}.${match[3]}` : String(latest.date || '');
  const note = String(latest.note || '').replace(/\s+/g, ' ').trim();
  return note ? `${short} ${note}` : short;
}

function HomePlaceCard({ place, calendar, onOpen }) {
  const React = window.React;
  const category = homePlaceCategory(place, calendar);
  const planned = (window.GATHER_APP_UTILS?.derivePlaceVisitStatus
    ? window.GATHER_APP_UTILS.derivePlaceVisitStatus(place)
    : place.visitStatus) === 'planned';
  const visitLine = homePlaceVisitLine(place);
  const mapUrl = typeof window.GATHER_APP_UTILS?.getPlaceExternalMapUrl === 'function'
    ? window.GATHER_APP_UTILS.getPlaceExternalMapUrl(place)
    : '';
  const shareIcon = TABLER_ICONS.externalLink || TABLER_ICONS.share;
  return React.createElement('div', { className: bentoClass('renewal-home-place-card place-row') },
    React.createElement('button', {
      type: 'button',
      className: bentoClass('renewal-home-place-copy'),
      onClick: onOpen,
    },
      React.createElement('span', { className: bentoClass('renewal-home-place-tags place-tags') },
        React.createElement('em', {
          className: bentoClass('place-tag'),
          style: { background: `${category.color}18`, color: category.color },
        }, category.name),
        React.createElement('em', {
          className: bentoClass(`place-tag ${planned ? 'is-planned' : 'is-visited'}`),
          style: planned
            ? { background: 'var(--brand-soft)', color: 'var(--brand)' }
            : { background: '#ECFDF5', color: 'var(--status-green)' },
        }, planned ? '방문예정' : '방문')
      ),
      React.createElement('strong', { className: bentoClass('place-name') }, place.alias || place.name || place.title || '저장한 장소'),
      React.createElement('small', { className: bentoClass('place-addr') }, place.address || place.description || ''),
      visitLine ? React.createElement('small', { className: bentoClass('renewal-home-place-note place-note') }, visitLine) : null
    ),
    mapUrl ? React.createElement('button', {
      type: 'button',
      className: bentoClass('renewal-home-place-share'),
      title: '업체보기',
      'aria-label': `${place.alias || place.name || '장소'} 업체보기`,
      onClick: event => {
        event.preventDefault();
        event.stopPropagation();
        window.open(mapUrl, '_blank', 'noopener,noreferrer');
      },
    }, React.createElement('svg', {
      width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      dangerouslySetInnerHTML: { __html: shareIcon.off },
    })) : null
  );
}

/** 데이터가 오기 전, 실제 목록과 비슷한 뼈대를 먼저 보여 준다. */
function HomeLoadingRows({ label, count = 3, variant = 'row' }) {
  const React = window.React;
  if (variant === 'card') {
    return React.createElement('div', {
      className: 'bp-skel-list',
      role: 'status',
      'aria-label': label,
    }, Array.from({ length: count }, (_, index) => React.createElement('div', {
      key: index,
      className: 'bp-skel-block is-card',
      'aria-hidden': 'true',
    })));
  }
  if (variant === 'bubble') {
    return React.createElement('div', {
      className: 'bp-skel-list',
      role: 'status',
      'aria-label': label,
    }, Array.from({ length: count }, (_, index) => React.createElement('div', {
      key: index,
      className: `bp-skel-bubble ${index % 2 ? 'is-self' : 'is-other'}`,
      'aria-hidden': 'true',
    })));
  }
  return React.createElement('div', {
    className: 'bp-skel-list',
    role: 'status',
    'aria-label': label,
  }, Array.from({ length: count }, (_, index) => React.createElement('div', {
    key: index,
    className: 'bp-skel-row',
    'aria-hidden': 'true',
  },
    React.createElement('span', { className: 'bp-skel-avatar' }),
    React.createElement('span', { className: 'bp-skel-copy' },
      React.createElement('span', { className: 'bp-skel-line' }),
      React.createElement('span', { className: 'bp-skel-line is-short' })
    )
  )));
}


function HomeActivitySummary({ calendarContext, onOpenDate, onChangeView, onOpenChatMessage }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const MemoShareModal = __comp.MemoShareModal || __deps.MemoShareModal;
  // MemoCard and the components it renders live in lazily loaded UI chunks (home-summary-ui.js).
  const homeSummaryUiReady = useHomeSummaryUi(React);
  const ReactDOM = window.ReactDOM;
  const memoDateProps = calendarContext?.dateModalProps || {};
  const [sharingMemo, setSharingMemo] = React.useState(null);
  const allMessages = Array.isArray(calendarContext?.displayChatMessages) ? calendarContext.displayChatMessages : [];
  // Match the legacy main-screen CommentsSection: preserve the live feed order, remove
  // gallery/meeting upload documents, then show the latest three rows. The previous V2
  // implementation promoted whichever image happened to be newest, which could surface a
  // gallery image instead of the same text/image/text sequence as the original.
  const meetingPhotoMessageIds = React.useMemo(
    () => getMeetingOwnedPhotoMessageIds(calendarContext?.calendar),
    [calendarContext?.calendar]
  );
  const messages = React.useMemo(() => {
    const visibleMessages = allMessages.filter(message => isChatRenderableMessage(message, meetingPhotoMessageIds));
    // latestRows returns newest-first; .slice(0, 3) keeps the three most recent.
    // Index 0 is the newest message so it appears on the first slide (1번째) in the home chat section.
    return latestRows(visibleMessages).slice(0, 3);
  }, [allMessages, meetingPhotoMessageIds]);
  const memoItems = calendarContext?.memos;
  const memos = React.useMemo(() => {
    if (!Array.isArray(memoItems)) return [];
    const rows = memoItems.filter(Boolean);
    const memoUpdatedAt = memo => timestampMs(memo?.updatedAt ?? memo?.createdAt);
    const latestCommentAt = memo => {
      // lastCommentAt is denormalized with every server comment write, so the home
      // ranking remains consistent across users even when older comment objects lack
      // createdAt/updatedAt fields.
      const denormalized = timestampMs(memo?.lastCommentAt);
      if (denormalized > 0) return denormalized;
      return Array.isArray(memo?.comments)
        ? memo.comments.reduce((latest, comment) => Math.max(latest, timestampMs(comment?.updatedAt ?? comment?.createdAt)), 0)
        : 0;
    };
    const memoActivityAt = memo => Math.max(memoUpdatedAt(memo), latestCommentAt(memo));
    const recentFirst = (a, b) => memoActivityAt(b) - memoActivityAt(a) || String(b?.id || '').localeCompare(String(a?.id || ''));
    const pinned = rows.filter(memo => memo.isPinned).sort(recentFirst);
    const selected = pinned.slice(0, 4);
    if (selected.length >= 4) return selected;

    const remaining = rows.filter(memo => !selected.includes(memo)).sort(recentFirst);
    selected.push(...remaining.slice(0, 4 - selected.length));
    return selected;
  }, [memoItems]);
  const photoIndexItems = calendarContext?.galleryPhotoIndex?.items;
  const photoItems = React.useMemo(() => {
    const baseItems = Array.isArray(photoIndexItems) ? photoIndexItems : [];
    const liveMessages = Array.isArray(allMessages) ? allMessages : [];
    if (!liveMessages.length) return baseItems;

    const existingKeys = new Set();
    baseItems.forEach(item => {
      if (item?.full) existingKeys.add(String(item.full).trim());
      if (item?.imageUrl) existingKeys.add(String(item.imageUrl).trim());
      if (item?.thumb) existingKeys.add(String(item.thumb).trim());
      if (item?.thumbUrl) existingKeys.add(String(item.thumbUrl).trim());
      if (item?.messageId && item?.imageIndex != null) {
        existingKeys.add(`${item.messageId}:${item.imageIndex}`);
      }
    });

    const livePhotos = [];
    liveMessages.forEach(msg => {
      const urls = Array.isArray(msg?.imageUrls) && msg.imageUrls.length > 0
        ? msg.imageUrls
        : (msg?.imageUrl ? [msg.imageUrl] : []);
      const thumbs = Array.isArray(msg?.thumbUrls) && msg.thumbUrls.length > 0
        ? msg.thumbUrls
        : (msg?.thumbUrl ? [msg.thumbUrl] : []);
      if (!urls.length) return;
      const ts = Number(msg.timestamp || msg.createdAt || Date.now());
      urls.forEach((full, idx) => {
        const fullClean = String(full || '').trim();
        if (!fullClean || existingKeys.has(fullClean) || existingKeys.has(`${msg.id}:${idx}`)) return;
        const thumb = thumbs[idx] || fullClean;
        existingKeys.add(fullClean);
        existingKeys.add(`${msg.id}:${idx}`);
        livePhotos.push({
          full: fullClean,
          thumb,
          imageUrl: fullClean,
          thumbUrl: thumb,
          messageId: msg.id,
          imageIndex: idx,
          timestamp: ts,
          uploadedAt: ts,
          createdAt: ts,
          source: msg.uploadSource || 'chat',
        });
      });
    });
    if (!livePhotos.length) return baseItems;
    return [...livePhotos, ...baseItems];
  }, [photoIndexItems, allMessages]);
  const photoIndexStatus = calendarContext?.galleryPhotoIndex?.status;
  const photoIndexLoading = !!calendarContext?.galleryPhotoIndex?.loading;
  const [brokenThumbUrls, setBrokenThumbUrls] = React.useState(() => new Set());
  const markBrokenThumb = React.useCallback((...urls) => {
    setBrokenThumbUrls(prev => {
      let changed = false;
      const next = new Set(prev);
      urls.flat().forEach(url => {
        const key = String(url || '').trim();
        if (!key || next.has(key)) return;
        next.add(key);
        changed = true;
        try {
          window.GATHER_APP_UTILS?.savePersistentBrokenPhotoUrl?.(key);
        } catch (_) { /* ignore */ }
      });
      return changed ? next : prev;
    });
  }, []);
  const isBrokenThumb = React.useCallback(url => {
    const key = String(url || '').trim();
    if (!key) return true;
    if (brokenThumbUrls.has(key)) return true;
    try {
      const persistent = window.GATHER_APP_UTILS?.getPersistentBrokenPhotoUrls?.();
      if (persistent && typeof persistent.has === 'function' && persistent.has(key)) return true;
    } catch (_) { /* ignore */ }
    return false;
  }, [brokenThumbUrls]);
  const homeGalleryStrip = React.useMemo(
    () => resolveHomeGalleryStripState({
      items: photoItems,
      status: photoIndexStatus,
      loading: photoIndexLoading,
      limit: HOME_GALLERY_PAGE_SIZE * 2,
      isBroken: isBrokenThumb,
    }),
    [photoItems, photoIndexStatus, photoIndexLoading, isBrokenThumb]
  );
  // These rows come from the photo index, which the phone keeps between visits and refreshes only
  // when a photo changes -- a new or deleted comment leaves its commentCount behind. Badges take
  // the live comment summary instead, the same count the gallery and the lightbox show.
  const photoCommentCounts = calendarContext?.photoCommentCounts;
  const photos = React.useMemo(() => homeGalleryStrip.photos.map(photo => {
    const assetKey = String(photo?.assetKey || photo?.mediaKey || photo?.refKey || '').trim();
    const liveCount = getPhotoCommentCount({
      mediaKey: assetKey,
      refKey: assetKey,
      legacyKeys: Array.isArray(photo?.legacyKeys) ? photo.legacyKeys : [],
    }, photoCommentCounts || {});
    const commentCount = photoCommentBadgeCount(liveCount, photoCommentCounts, photo?.commentCount);
    return commentCount === (Number(photo?.commentCount) || 0) ? photo : { ...photo, commentCount };
  }), [homeGalleryStrip.photos, photoCommentCounts]);
  const placeItems = calendarContext?.places;
  const places = React.useMemo(
    () => (Array.isArray(placeItems) ? latestRows(placeItems).slice(0, 4) : []),
    [placeItems]
  );
  const participants = Array.isArray(calendarContext?.calendar?.participants) ? calendarContext.calendar.participants : [];
  const onMemoCommentsChange = calendarContext?.onMemoCommentsChange || window.__gatherV2MemoCommentsChange;
  const participantFor = row => participants.find(p => p && (p.id === row?.participantId || p.name === row?.senderName || p.name === row?.author));
  const displayName = row => authorFor(row, participants).name;
  const displayColor = row => authorFor(row, participants).color;
  const dateValue = value => new Date(timestampMs(value) || NaN);
  const formatTime = value => {
    const d = dateValue(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  };

  return React.createElement('div', { className: bentoClass('renewal-home-summary bento-grid') },
    React.createElement('div', { className: bentoClass('renewal-home-summary-section bento-card wide enter'), style: { animationDelay: '0.04s' } },
      React.createElement(BentoCalendarCard, { calendarContext, onSelectDate: onOpenDate })
    ),
    React.createElement(HomeSummarySection, { title: '채팅', kind: 'chat', delay: '0.08s', onMore: () => onChangeView?.('chat') },
      messages.length ? React.createElement(HomeSummaryPager, {
        items: messages,
        label: '최근 채팅',
        renderPage: (m, i) => {
        const image = m.thumbUrl || (Array.isArray(m.thumbUrls) && m.thumbUrls[0]) || m.imageUrl || (Array.isArray(m.imageUrls) && m.imageUrls[0]);
        const openChatTarget = () => {
          if (m?.id && typeof onOpenChatMessage === 'function') {
            onOpenChatMessage(m.id);
          } else {
            onChangeView?.('chat');
          }
        };
        const goChat = event => {
          // Link cards, file cards, players and images inside the bubble keep their own tap.
          if (event?.target?.closest?.('a, button, video, audio, img, input, textarea, [data-stop-card-open], .chat-file-attachment-card')) return;
          event?.stopPropagation?.();
          openChatTarget();
        };
        const renderBody = __deps.renderChatMessageBody || window.GATHER_APP_UTILS?.renderChatMessageBody;
        // The chat room's own body renderer: uploaded images, file previews, and link previews
        // (a URL whose card loaded is hidden from the text), so home shows what the room shows.
        const sharedBody = typeof renderBody === 'function'
          ? renderBody(m, calendarContext?.setActiveLightbox, { maxWidth: '200px', maxHeight: '160px', isMiniChat: true }, '', null, null, true)
          : null;
        return React.createElement('div', { className: bentoClass('renewal-home-chat-list') }, React.createElement('div', {
          role: 'button',
          tabIndex: 0,
          className: 'v2-home-chat-row',
          key: m.id || i,
          onClick: goChat,
          onKeyDown: event => {
            if (event.target !== event.currentTarget) return;
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openChatTarget(); }
          },
        },
          React.createElement(NameColorPill, { name: displayName(m), color: displayColor(m) }),
          React.createElement('div', { className: 'v2-home-chat-bubble-wrap' },
            React.createElement('div', { className: `v2-home-chat-bubble${sharedBody ? ' has-shared-body' : ''}` },
              m.replyTo && React.createElement(ReplyQuote, {
                author: shortParticipantName(m.replyTo.senderName || participantFor(m.replyTo)?.name || '답장'),
                text: m.replyTo.text || '사진',
              }),
              sharedBody || React.createElement(React.Fragment, null,
                image && React.createElement('img', {
                  className: 'v2-home-chat-image',
                  src: image,
                  alt: '',
                  loading: 'lazy',
                  onClick: (event) => {
                    event.stopPropagation();
                    const urls = (Array.isArray(m.imageUrls) && m.imageUrls.length)
                      ? m.imageUrls
                      : [m.imageUrl || image].filter(Boolean);
                    if (!urls.length || typeof calendarContext.setActiveLightbox !== 'function') return;
                    calendarContext.setActiveLightbox({
                      urls,
                      index: 0,
                      meta: urls.map(() => ({ timestamp: m.timestamp, messageId: m.id, source: 'chat' })),
                    });
                  },
                }),
                (m.text || m.content) && React.createElement('span', { className: 'v2-home-chat-text' }, String(m.text || m.content))
              )
            )
          ),
          // Real ChatRoomView bubbles show only the timestamp by default -- the reply/edit
          // buttons next to it are hover/tap-revealed (.msg-actions-group, opacity:0 until
          // .msg-row-hover:hover). This preview had no such reveal state and no click handler
          // on its own reply glyph (decorative only), so it just sat there permanently, making
          // the meta column taller and the time sit lower than in the real chat room. Dropping
          // it matches the real bubble's default (icons hidden) appearance exactly.
          React.createElement('div', { className: 'v2-home-chat-meta' },
            React.createElement('span', { className: 'v2-home-chat-time' }, formatTime(m.timestamp ?? m.createdAt))
          )
        ));
      }
      }) : (calendarContext?.isLoading
        ? React.createElement(HomeLoadingRows, { label: '최근 대화 불러오는 중', variant: 'bubble' })
        : React.createElement('p', { className: bentoClass('renewal-home-empty') }, '최근 대화가 없습니다.'))
    ),
    React.createElement(HomeSummarySection, { title: '메모', kind: 'memo', delay: '0.12s', onMore: () => onChangeView?.('memo') },
      memos.length && homeSummaryUiReady ? React.createElement(HomeSummaryPager, {
        items: memos,
        label: '최근 메모',
        renderPage: (memo, i) => {
        const MemoCard = window.GATHER_UI_COMPONENTS?.MemoCard;
        const openMemo = () => {
          // The app's jump helper carries the memo id through to MemoView and applies the
          // focused-card treatment there (a bare tab change would lose which memo it was).
          if (typeof calendarContext?.onOpenMemo === 'function') calendarContext.onOpenMemo(memo);
          else onChangeView?.('memo');
        };
        const color = displayColor(memo);
        // Same module, same frame and same classes as the memo page (screens.js MemoScreen), so
        // images, link/video previews, files, tags and the comment fold all render identically.
        return React.createElement('div', { className: `${bentoClass('renewal-home-memo-list')} v2-home-memo-module` }, React.createElement(ChatBubbleFrame, {
          key: memo.id || i,
          name: null,
          color,
          meta: null,
          className: 'v2-memo-card-wrap',
          'data-v2-memo-id': memo.id,
          surfaceClassName: 'v2-memo-bubble-surface',
          surfaceProps: { style: { '--memo-author-color': color } },
        }, MemoCard
          ? React.createElement(MemoCard, {
            memo,
            calendar: calendarContext?.calendar,
            variant: 'v2-page',
            onOpenEdit: openMemo,
            onTogglePin: () => {
              if (typeof calendarContext?.onToggleMemoPin === 'function') {
                calendarContext.onToggleMemoPin(memo);
              } else if (typeof memoDateProps?.onToggleMemoPin === 'function') {
                memoDateProps.onToggleMemoPin(memo);
              } else {
                const nextPinned = !memo.isPinned;
                const calId = calendarContext?.calendar?.id;
                if (calId && typeof window.GATHER_UI_DEPS?.writeCollectionDocumentWithFallback === 'function') {
                  window.GATHER_UI_DEPS.writeCollectionDocumentWithFallback('memos', calId, memo.id, { isPinned: nextPinned }, 'update', '메모 고정 변경');
                }
              }
            },
            onShare: () => setSharingMemo(memo),
            onSelectTag: () => openMemo(),
            onCommentsChange: next => (typeof onMemoCommentsChange === 'function' ? onMemoCommentsChange(memo, next) : false),
            onRequestConfirm: memoDateProps?.onRequestConfirm,
            showToast: memoDateProps?.showToast,
            setActiveLightbox: calendarContext?.setActiveLightbox,
            effectivePinned: !!memo.isPinned,
          })
          : React.createElement('button', { type: 'button', className: 'v2-bubble-title', onClick: openMemo }, memo.title || '메모')));
      }
      }) : ((calendarContext?.isLoading || memos.length)
        ? React.createElement(HomeLoadingRows, { label: '최근 메모 불러오는 중', variant: 'card', count: 2 })
        : React.createElement('p', { className: bentoClass('renewal-home-empty') }, '최근 메모가 없습니다.'))
    ),
    sharingMemo && MemoShareModal && ReactDOM?.createPortal
      ? ReactDOM.createPortal(React.createElement(MemoShareModal, {
        memo: sharingMemo,
        calendarId: calendarContext?.calendar?.id,
        onClose: () => setSharingMemo(null),
        showToast: memoDateProps?.showToast,
      }), document.body)
      : null,
    React.createElement(HomeSummarySection, { title: '갤러리', kind: 'gallery', delay: '0.16s', onMore: () => onChangeView?.('gallery') },
      homeGalleryStrip.state === 'loading'
        ? React.createElement('div', {
          className: bentoClass('renewal-home-photo-strip thumb-grid is-loading'),
          role: 'status',
          'aria-busy': 'true',
          'aria-label': '갤러리 불러오는 중',
        }, Array.from({ length: HOME_GALLERY_PAGE_SIZE }, (_, i) => React.createElement('div', {
          key: `gallery-skel-${i}`,
          className: bentoClass('thumb is-skeleton'),
          'aria-hidden': 'true',
        })))
        : photos.length
          ? React.createElement(HomeSummaryPager, {
            items: Array.from({ length: Math.ceil(photos.length / HOME_GALLERY_PAGE_SIZE) }, (_, page) => photos.slice(page * HOME_GALLERY_PAGE_SIZE, (page + 1) * HOME_GALLERY_PAGE_SIZE)),
            label: '최근 사진',
            renderPage: (pagePhotos, pageIndex) => React.createElement('div', { className: bentoClass('renewal-home-photo-strip thumb-grid') }, pagePhotos.map((photo, i) => {
            const photoIndex = pageIndex * HOME_GALLERY_PAGE_SIZE + i;
            return React.createElement('button', {
              type: 'button',
              className: bentoClass(`thumb ${photo.commentCount > 0 ? 'gallery-comment-heartbeat' : ''}`.trim()),
              key: photo.assetKey || photo.id || photo.mediaKey || photoIndex,
              onClick: () => calendarContext.setActiveLightbox?.(photoLightbox(photo, photos)),
              style: photo.commentCount > 0 ? galleryCommentMotion(photo, photoIndex) : undefined,
              'aria-label': `사진 ${photoIndex + 1} 크게 보기`
            },
              React.createElement(PhotoAssetThumb, {
                photo,
                isBroken: isBrokenThumb,
                alt: '',
                loading: 'lazy',
                decoding: 'async',
                referrerPolicy: 'no-referrer',
                onBroken: (_e, info) => markBrokenThumb(info?.src, info?.fallbackSrc, info?.currentSrc),
                style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
              }),
              photo.commentCount > 0 ? (() => {
                const isMulti = String(photo.commentCount).length > 1;
                return React.createElement('span', {
                  className: `${bentoClass('comment-badge')} ${isMulti ? 'is-multi-digit' : 'is-single-digit'}`,
                  'data-digits': isMulti ? 'multi' : 'single',
                  'aria-label': `댓글 ${photo.commentCount}개`,
                }, photo.commentCount);
              })() : null
            );
          }))
          })
          : React.createElement('p', { className: bentoClass('renewal-home-empty') }, '등록된 사진이 없습니다.')
    ),
    React.createElement(HomeSummarySection, { title: '장소', kind: 'places', delay: '0.20s', onMore: () => onChangeView?.('places') },
      places.length ? React.createElement(HomeSummaryPager, {
        items: places,
        label: '최근 장소',
        renderPage: (place, i) => React.createElement('div', { className: bentoClass('renewal-home-place-list') }, React.createElement(HomePlaceCard, {
          key: place.id || i,
          place,
          calendar: calendarContext?.calendar,
          onOpen: () => {
            try {
              if (place?.id) localStorage.setItem('gather_places_focus_id', String(place.id));
              if (place?.alias || place?.name) localStorage.setItem('gather_places_focus_title', String(place.alias || place.name));
            } catch (_) { /* ignore */ }
            onChangeView?.('places');
            try { window.dispatchEvent(new CustomEvent('gather-places-focus')); } catch (_) { /* ignore */ }
          },
        }))
      }) : (calendarContext?.isLoading
        ? React.createElement(HomeLoadingRows, { label: '최근 장소 불러오는 중' })
        : React.createElement('p', { className: bentoClass('renewal-home-empty') }, '저장한 장소가 없습니다.'))
    )
  );
}

/**
 * Shared date detail modal (WP-05): lives at `RenewalAppShell` level so 캘린더 and 정산 both open
 * the exact same instance instead of each tab duplicating it (WP-03 originally nested this inside
 * `CalendarPane` alone; lifted out once 정산 needed the same "click a date, see its detail" flow).
 */
function SharedDateModal({ calendarContext, dateModalDate, initialTab = null, searchFocus = null, onClose, onSelectDate, onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource }) {
  const React = window.React;
  const { DateModal } = bindUiComponentAliases(React);
  return React.createElement(DateModal, {
    ...calendarContext.dateModalProps,
    anniversaries: calendarContext.anniversaries || calendarContext.dateModalProps?.anniversaries || calendarContext.calendar?.anniversaries || [],
    dateStr: dateModalDate,
    initialTab,
    searchFocus,
    shellChrome: 'bento',
    onClose,
    onParticipantClick: (name, dateStr) => { if (dateStr) onSelectDate(dateStr); },
    onEditAnniversary,
    onAddAnniversaryForDate: (d) => { onClose(); onAddAnniversaryForDate(d); },
    onFocusCultureSource: (ann) => onFocusCultureSource(ann),
  });
}

/**
 * Builds the 대화 tab's real ingredients (WP-03 continuation): straight pass-through of the SAME
 * ~35 CalendarApp state values/handlers that already drive the original `activeView === 'chat'`
 * render block (app-main.js) -- composer state, media/attachment state, jump/ordinal helpers,
 * sticky-video activation, etc. `onBack`/`onOpenGallery`/`onChangeView`/`onOpenAppSettings` are
 * NOT built here -- those need shell tab-navigation (setActiveTab/setRecordsSubTab), which only
 * `RenewalAppShell` owns, so `ChatPane` composes them from the `onChangeView`/`onOpenAppSettings`
 * props it receives instead.
 *
 * The cross-tab "sticky video keeps floating after you leave 대화" behavior (`withStickyVideo`
 * in app-main.js) IS wrapped around this shell -- see `stickyVideo`/`onCloseStickyVideo` below,
 * rendered once at the `RenewalAppShell` level (outside any single tab's pane) so it survives
 * `activeTab` switches the same way V1's always-mounted `StickyVideoBox` survives `changeView`.
 * `stickyVideoKey`/`onActivateVideo` (in `chatRoomProps`) remain the separate pure pass-through
 * that makes a tapped video actually start playing inline in the chat feed.
 */
export function buildRenewalChatContext(calendar, deps) {
  const {
    activeCal, activeCalId, setStoredChatParticipantId, memePool, handleSendMemeImage, displayChatMessages, loadingOlderChat, hasMoreOlderChat, loadOlderChatMessages,
    chatInput, setChatInput, chatParticipantId, setChatParticipantId, isChatSheetOpen, setIsChatSheetOpen, isChatSubmitting,
    chatTextareaRef, chatImages, setChatImages, chatFileAttachments, setChatFileAttachments, chatReplyTarget, setChatReplyTarget,
    setActiveLightbox, handleSendChatMessage, handleDeleteMessage, handleEditMessage, editingMessage, setEditingMessage,
    handleSaveEditMessage, handleAddPinnedNotice, handleRemovePinnedNotice,
    isHeaderVisible, setIsHeaderVisible, handleChatScroll, toggleChatInputPin, chatMessagesContainerRef, showToast,
    handlePromoteInlineChatImage, handleSaveImageTags, handleSearchTag, isDarkTheme, toggleTheme,
    fontScalePercent, setFontScalePercent, mainNotifPermission, mainChatNotifyEnabled, handleMainToggleNotifications,
    stickyVideo, setStickyVideo, handleActivateChatVideo, handleJumpToChatMessage, handleJumpToMemo, handleJumpToMeetingDate,
    handleGetChatMessageOrdinal, handleGetGalleryPhotoOrdinal, showConfirmDialog, syncStatus, externalFocusMsgId,
    setIsChatShareOpen,
  } = deps || {};
  return {
    calendar: activeCal,
    showToast,
    isChatShareOpen: false,
    onOpenChatShare: () => setIsChatShareOpen(true),
    onCloseChatShare: () => setIsChatShareOpen(false),
    // Read by RenewalAppShell to render the always-mounted StickyVideoBox and to build its
    // "go to chat" handler (which needs setActiveTab, only RenewalAppShell owns that).
    stickyVideo,
    onCloseStickyVideo: () => setStickyVideo?.(null),
    onJumpToChatMessage: handleJumpToChatMessage,
    onSelectChatParticipant: id => {
      setChatParticipantId?.(id);
      // Storing it broadcasts the change (core/current-participant.js); RenewalAppShell moves the
      // push subscription to the new participant for every picker, this one included.
      if (activeCalId) setStoredChatParticipantId?.(activeCalId, id);
    },
    editingMessage,
    onSaveEditMessage: handleSaveEditMessage,
    onCloseEditMessage: () => setEditingMessage?.(null),
    chatRoomProps: {
      calendar: activeCal, memePool, onSendMemeImage: handleSendMemeImage,
      chatMessages: displayChatMessages, loadingOlderChat, hasMoreOlderChat, onLoadOlderChat: loadOlderChatMessages,
      chatInput, setChatInput, chatParticipantId, setChatParticipantId, isChatSheetOpen, setIsChatSheetOpen, isChatSubmitting,
      chatTextareaRef, chatImage: chatImages, setChatImage: setChatImages, chatFileAttachments, setChatFileAttachments,
      chatReplyTarget, setChatReplyTarget,
      activeLightbox: null, // rendered via a shared Lightbox host elsewhere once WP-05 needs it; not required for a working chat tab
      setActiveLightbox,
      onSend: handleSendChatMessage, onDeleteMessage: handleDeleteMessage, onEditMessage: handleEditMessage,
      onAddPinnedNotice: handleAddPinnedNotice, onRemovePinnedNotice: handleRemovePinnedNotice,
      isHeaderVisible, handleChatScroll, onRevealChatInput: () => setIsHeaderVisible(true), onToggleChatInputPin: toggleChatInputPin,
      chatMessagesContainerRef, showToast, onPromoteImageUrl: handlePromoteInlineChatImage, onSaveImageTags: handleSaveImageTags,
      onSearchTag: handleSearchTag, isDarkTheme, onToggleTheme: toggleTheme, fontScalePercent,
      onDecreaseFont: () => setFontScalePercent(prev => Math.max(80, prev - 10)),
      onIncreaseFont: () => setFontScalePercent(prev => Math.min(130, prev + 10)),
      isChatNotifyEnabled: mainNotifPermission === 'granted' && mainChatNotifyEnabled,
      onToggleChatNotifications: handleMainToggleNotifications,
      stickyVideoKey: stickyVideo ? stickyVideo.key : null, onActivateVideo: handleActivateChatVideo,
      onJumpToChatMessage: handleJumpToChatMessage, onJumpToMemo: handleJumpToMemo, onJumpToMeetingDate: handleJumpToMeetingDate,
      onGetChatMessageOrdinal: handleGetChatMessageOrdinal, onGetGalleryPhotoOrdinal: handleGetGalleryPhotoOrdinal,
      onRequestConfirm: showConfirmDialog, syncStatus, externalFocusMessageId: externalFocusMsgId,
    },
  };
}

/**
 * 대화 tab body (WP-03 continuation): the real `ChatRoomView`, same pass-through approach as
 * `CalendarPane`. Unlike `CalendarGrid`/`DateModal`, `ChatRoomView` ships in its OWN lazy-loaded
 * chunk (`window.__gatherLoadChatUi`, the exact trigger CalendarApp's own `changeView('chat')`
 * uses) rather than the main bundle, so this needs the same "wait for the chunk, then render"
 * step the 더보기 tab's share/manual/anniversaries entries needed (`buildRenewalMoreContext`).
 */
function ChatPane({ chatContext, onChangeView, onOpenAppSettings, onOpenSideNav, onRegisterMenuActions }) {
  const React = window.React;
  const loaded = useLazyUi(
    'chat',
    () => !!(window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ChatRoomView),
    () => window.__gatherLoadChatUi?.(),
    () => chatContext.showToast?.('채팅 화면을 불러오지 못했습니다. 다시 시도해 주세요.', 'error')
  );
  if (!loaded) return React.createElement(DestinationLoadingSurface, { shape: 'chat' });
  const { ChatRoomView, ShareModal } = bindUiComponentAliases(React);
  if (typeof ChatRoomView !== 'function') {
    return React.createElement(EmptyState, { title: '채팅 화면을 불러오지 못했습니다.', subtitle: '새로고침 후 다시 시도해 주세요.' });
  }
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const __deps = window.GATHER_UI_DEPS || {};
  const ChatParticipantSheet = __comp.ChatParticipantSheet || __deps.ChatParticipantSheet;
  const EditMessageModal = __comp.EditMessageModal || __deps.EditMessageModal;
  const { chatParticipantId, isChatSheetOpen, setIsChatSheetOpen, onDeleteMessage, onRequestConfirm } = chatContext.chatRoomProps || {};
  return React.createElement(React.Fragment, null,
    React.createElement(ChatRoomView, {
      ...chatContext.chatRoomProps,
      renderV2: (props) => renderChatScreen({ ...props, onMenu: onOpenSideNav || props.onMenu }),
      onBack: () => onChangeView('calendar'),
      onOpenGallery: () => onChangeView('gallery'),
      onChangeView,
      onShare: chatContext.onOpenChatShare,
      onOpenAppSettings,
      onRegisterMenuActions,
    }),
    chatContext.isChatShareOpen && React.createElement(ShareModal, {
      calendar: chatContext.calendar, shareType: 'chat', showToast: chatContext.showToast,
      onClose: chatContext.onCloseChatShare,
    }),
    // app-main.js's own render (V1) mounts ChatParticipantSheet as a sibling of ChatRoomView
    // further down the same CalendarApp return -- unreachable code for V2, since
    // renderRenewalShellIfEnabled short-circuits CalendarApp's render before that point. Without
    // this, the composer's participant picker button set isChatSheetOpen=true with nothing on
    // screen ever rendering the sheet -- clicking it looked like it did nothing.
    isChatSheetOpen && ChatParticipantSheet && React.createElement(ChatParticipantSheet, {
      calendar: chatContext.calendar,
      selectedId: chatParticipantId,
      onSelect: chatContext.onSelectChatParticipant,
      onClose: () => setIsChatSheetOpen?.(false),
    }),
    // Same unreachable-for-V2 pattern as ChatParticipantSheet above: app-main.js mounts
    // EditMessageModal as a sibling of ChatRoomView further down CalendarApp's own return, past
    // renderRenewalShellIfEnabled's short-circuit. Without this, the bubble's 편집 button set
    // editingMessage with nothing on screen ever rendering the modal for it.
    chatContext.editingMessage && EditMessageModal && React.createElement(EditMessageModal, {
      message: chatContext.editingMessage,
      calendar: chatContext.calendar,
      onSave: chatContext.onSaveEditMessage,
      onDeleteMessage,
      onClose: chatContext.onCloseEditMessage,
      onRequestConfirm,
      showToast: chatContext.showToast,
    })
  );
}

/**
 * Builds the 정산 tab's real ingredients (WP-05 continuation). Straight pass-through of the same
 * handlers `app-main.js`'s own `activeView === 'settlement'` render block already uses. Mirrors
 * that call site's one deliberate quirk exactly: `onOpenCreateSettlement` is left unset, so
 * `SettlementSummaryModal` falls back to its OWN internal create-settlement state/modal (it does
 * this natively -- see its `handleOpenCreateSettlement`) rather than routing through CalendarApp's
 * `isCreateSettlementOpen`, which the original render also never wires here. Only the EDIT flow
 * (`onOpenSettlementEditor`) routes externally, matching the original.
 */
export function buildRenewalSettlementContext(calendar, deps) {
  const {
    activeCal, canUseSettlement, showToast, showConfirmDialog,
    handleToggleSettlementCardStatus, handleDeleteSettlementCard, handleSaveSettlementCard,
    editingSettlementCard, setEditingSettlementCard, setIsShareOpen,
  } = deps || {};
  const requireLoadedCalendar = (message) => {
    if (activeCal) return true;
    if (typeof showToast === 'function') showToast(message, 'error');
    return false;
  };
  return {
    calendar: activeCal,
    showToast,
    onRequestConfirm: showConfirmDialog,
    summaryProps: {
      calendar: activeCal,
      onToggleSettlementCardStatus: handleToggleSettlementCardStatus,
      onDeleteSettlementCard: handleDeleteSettlementCard,
      onSaveSettlementCard: handleSaveSettlementCard,
      onOpenSettlementEditor: (card) => setEditingSettlementCard(card ? { ...card } : null),
      showToast, onRequestConfirm: showConfirmDialog,
    },
    isShareOpen: false,
    onOpenShare: () => { if (requireLoadedCalendar('Firebase 데이터를 불러온 뒤 공유 정보를 확인해 주세요.')) setIsShareOpen(true); },
    onCloseShare: () => setIsShareOpen(false),
    editingSettlementCard,
    onCloseSettlementEditor: () => setEditingSettlementCard(null),
    onDeleteSettlementCard: handleDeleteSettlementCard,
    onToggleSettlementCardStatus: handleToggleSettlementCardStatus,
    onSaveSettlementCard: handleSaveSettlementCard,
    canUseSettlement: !!canUseSettlement,
  };
}

/**
 * 정산 tab body (WP-05 continuation): the real `SettlementSummaryModal`, same pass-through
 * approach as `ChatPane`. `SettlementSummaryModal`/`CreateSettlementModal` ship in the same
 * lazy-loaded chunk as `PollModal`/`AnniversaryModal` (`window.__gatherLoadEventUi`), so this
 * needs the same "wait for the chunk" step.
 */
function SettlementPane({ settlementContext, onChangeView, onOpenAppSettings, onOpenDate, onOpenSideNav, onRegisterMenuActions, focusSettlementId = null }) {
  const React = window.React;
  const loaded = useLazyUi(
    'settlement',
    () => !!(window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.SettlementSummaryModal),
    () => window.__gatherLoadEventUi?.(),
    () => settlementContext.showToast?.('정산 화면을 불러오지 못했습니다. 다시 시도해 주세요.', 'error')
  );
  const focusedSettlementRef = React.useRef('');
  React.useEffect(() => {
    const targetId = String(focusSettlementId || '').trim();
    if (!loaded || !targetId || focusedSettlementRef.current === targetId) return undefined;
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const card = Array.from(document.querySelectorAll('[data-settlement-card-id]'))
          .find(element => element.dataset.settlementCardId === targetId);
        if (!card) return;
        focusedSettlementRef.current = targetId;
        try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) { card.scrollIntoView(); }
        try { card.focus({ preventScroll: true }); } catch (_) { card.focus(); }
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [focusSettlementId, loaded]);
  if (!loaded) return React.createElement(DestinationLoadingSurface, { shape: 'settlement' });
  const { SettlementSummaryModal, ShareModal, CreateSettlementModal } = bindUiComponentAliases(React);
  if (typeof SettlementSummaryModal !== 'function') {
    return React.createElement(EmptyState, { title: '정산 화면을 불러오지 못했습니다.', subtitle: '새로고침 후 다시 시도해 주세요.' });
  }
  return React.createElement(React.Fragment, null,
    React.createElement(SettlementSummaryModal, {
      ...settlementContext.summaryProps,
      renderV2: (props) => renderSettlementScreen({ ...props, focusSettlementId, onMenu: onOpenSideNav || props.onMenu }),
      onBack: () => onChangeView('calendar'),
      onSelectDate: onOpenDate,
      onOpenShare: settlementContext.onOpenShare,
      onOpenAppSettings,
      onChangeView,
      onRegisterMenuActions,
    }),

    settlementContext.isShareOpen && React.createElement(ShareModal, {
      calendar: settlementContext.calendar, shareType: 'settlement', showToast: settlementContext.showToast,
      onClose: settlementContext.onCloseShare,
    }),
    settlementContext.editingSettlementCard && React.createElement(CreateSettlementModal, {
      calendar: settlementContext.calendar,
      initialData: settlementContext.editingSettlementCard,
      showToast: settlementContext.showToast,
      onClose: settlementContext.onCloseSettlementEditor,
      onDeleteCard: settlementContext.onDeleteSettlementCard,
      onToggleStatus: settlementContext.onToggleSettlementCardStatus,
      onSave: settlementContext.onSaveSettlementCard,
      onRequestConfirm: settlementContext.onRequestConfirm,
    })
  );
}

/**
 * Shared "not built yet" state (WP-02's EmptyState, product-renewal-master-plan.md §9: "공통
 * 상태의 문구와 버튼 구조가 모든 기능에서 재사용 가능하다"), scoped to this shell for now --
 * every renewal-shell screen that has no real data yet (PlaceholderPane, RecordsPane's per-subtab
 * body) renders through this ONE component instead of repeating the same 3-line markup, so a
 * future visual pass (or wiring a "관리자에게 문의" button, etc.) only needs to change one place.
 * `icon` is optional (RecordsPane's sub-tab filters have no per-filter icon of their own).
 */
function EmptyState({ icon, title, subtitle }) {
  const React = window.React;
  const isLoading = /불러오는 중|로딩/.test(String(title || ''));
  if (isLoading) {
    return React.createElement('div', { className: 'renewal-shell-placeholder is-loading' },
      React.createElement(HomeLoadingRows, { label: '불러오는 중', count: 4 })
    );
  }
  return React.createElement('div', { className: 'renewal-shell-placeholder' },
    icon && React.createElement('div', { className: 'renewal-shell-placeholder-icon' }, icon),
    React.createElement('div', { className: 'renewal-shell-placeholder-title' }, title),
    React.createElement('div', { className: 'renewal-shell-placeholder-sub' }, subtitle)
  );
}

const lazyUiReady = Object.create(null);

function DestinationLoadingSurface({ shape = 'page' }) {
  const React = window.React;
  const blocks = {
    chat: ['is-search', 'bubble', 'bubble', 'bubble', 'bubble'],
    memo: ['is-search', 'is-tabs', 'card', 'card', 'card'],
    places: ['is-search', 'is-hero', 'row', 'row', 'row'],
    gallery: ['is-tabs', 'photo'],
    settlement: ['is-tabs', 'is-hero', 'row', 'row', 'row'],
    page: ['is-title', 'is-card', 'row', 'row', 'row', 'row'],
  }[shape] || ['is-title', 'is-card', 'row', 'row', 'row', 'row'];
  return React.createElement('div', {
    className: `renewal-shell-loading-surface bp-skel-page is-${shape}`,
    'aria-busy': 'true',
    'aria-label': '화면 준비 중',
  }, blocks.map((kind, index) => {
    if (kind === 'row') return React.createElement(HomeLoadingRows, { key: index, label: '내용 불러오는 중', count: 1 });
    if (kind === 'bubble') {
      return React.createElement('div', { key: index, className: `bp-skel-bubble ${index % 2 ? 'is-self' : 'is-other'}`, 'aria-hidden': 'true' });
    }
    if (kind === 'card') return React.createElement('div', { key: index, className: 'bp-skel-block is-card', 'aria-hidden': 'true' });
    if (kind === 'photo') {
      return React.createElement('div', { key: index, className: 'bp-skel-photo-grid', 'aria-hidden': 'true' },
        Array.from({ length: shape === 'gallery' ? 24 : 6 }, (_, cell) => React.createElement('span', { key: cell, className: 'bp-skel-thumb' }))
      );
    }
    return React.createElement('div', { key: index, className: `bp-skel-block ${kind}`, 'aria-hidden': 'true' });
  }));
}

function useLazyUi(key, isReadyFn, loadFn, onError) {
  const React = window.React;
  const [ready, setReady] = React.useState(() => !!(lazyUiReady[key] || (typeof isReadyFn === 'function' && isReadyFn())));
  React.useEffect(() => {
    if (lazyUiReady[key] || (typeof isReadyFn === 'function' && isReadyFn())) {
      lazyUiReady[key] = true;
      if (!ready) setReady(true);
      return undefined;
    }
    if (typeof loadFn !== 'function') {
      lazyUiReady[key] = true;
      setReady(true);
      return undefined;
    }
    let alive = true;
    Promise.resolve()
      .then(() => loadFn())
      .catch(error => {
        console.error(`${key} UI load failed:`, error);
        if (typeof onError === 'function') onError(error);
      })
      .finally(() => {
        if (typeof isReadyFn !== 'function' || isReadyFn()) lazyUiReady[key] = true;
        if (alive) setReady(true);
      });
    return () => { alive = false; };
  }, [key, ready]);
  return ready || !!lazyUiReady[key];
}

/** 기록 > 전체 is not a destination. Bare ?tab=records / sub=all is rewritten to the calendar. */

/**
 * 기록 tab body: gallery, archive, and content. The old "전체" overview is gone;
 * a bare records URL is rewritten to the calendar before this pane stays up.
 * Builds the 기록 tab's real ingredients (WP-06 continuation, 사진·영상 + 보관함 + 장소 + 메모
 * subtabs). Straight pass-through of the same values/handlers `app-main.js`'s own
 * `activeView === 'gallery'` / `activeView === 'history'` / `activeView === 'places'` /
 * `activeView === 'memo'` render blocks already use -- `ChatGalleryModal` itself is unchanged,
 * just rendered with `asPage: true` the same way the original call site does for its full-page
 * (non-modal) form; person-tag management, travel-memory group hide/restore/remove, photo
 * comments, the shared gallery photo index (`galleryPhotoIndex`), place save/delete/search, and
 * the memo list/share/tag-filter pass-throughs, all pre-existing. `onLoadMoreMemos` is composed in
 * `app-main.js`'s own adapter call (it needs `MEMOS_PAGE_SIZE`, a module-level constant only in
 * scope there) and handed through already-built.
 */
export function buildRenewalRecordsContext(calendar, deps) {
  const {
    handleRegisterCultureEvent, handleUnregisterCultureEvent, handleQuickSaveCultureMemo,
    customCultureItems, handleSaveCustomCultureItem,
    activeCal, galleryChatMessages, galleryMemos, showToast, showConfirmDialog,
    handleUploadGalleryImages, handleAddGalleryLink, handleAddGalleryFiles, handleDeleteGalleryFiles,
    handleDeleteGalleryLinks, handlePasteGatherPhoto, handlePasteGatherPhotos,
    activeLightbox, setActiveLightbox, handleDeletePhoto, handleBulkDeletePhotos, photoCommentCounts, galleryPhotoIndex,
    hasMoreOlderChat, fullChatMessages, loadingOlderChat, loadOlderChatMessages,
    hasMoreMemos, setMemosLimit, MEMOS_PAGE_SIZE,
    isDarkTheme, toggleTheme, fontScalePercent, setFontScalePercent,
    mainNotifPermission, mainChatNotifyEnabled, handleMainToggleNotifications,
    syncStatus, isGalleryShareOpen, setIsGalleryShareOpen,
    isHistoryShareOpen, setIsHistoryShareOpen,
    handleAddPersonTag, handleRenamePersonTag, handleDeletePersonTag,
    anniversaries, historyMemosSnapshot,
    handlePromoteInlineChatImage, handleSaveImageTags, handleBulkSaveImageTags, handleSearchTag,
    handleReplacePhoto,
    handleJumpToChatMessage, handleJumpToMemo, handleJumpToMeetingDate, handleJumpToGallery,
    handleGetChatMessageOrdinal, handleGetGalleryPhotoOrdinal,
    handleRemovePhotoFromTravelMemory, handleRemovePhotosFromTravelMemory,
    handleHideMemoryGroup, handleRestoreMemoryGroup, handleAddPhotosBackToTravelMemory,
    handleFetchMeetingPhotoIndex,
    handleSavePlace, handleDeletePlace,
    placesInitialQuery, setPlacesInitialQuery, placesInitialFocusId, setPlacesInitialFocusId,
    isPlacesShareOpen, setIsPlacesShareOpen,
    memos, totalMemoCount, onLoadMoreMemos, sharedMemo, setSharedMemo, chatMessages,
    patchLocalMemo, upsertLocalMemo, removeLocalMemo, memoInitialTag, setMemoInitialTag,
    onMemoCommentsChange,
    isMemoShareOpen, setIsMemoShareOpen,
  } = deps || {};
  const bulkSaveImageTags = handleBulkSaveImageTags || window.__gatherBulkSaveImageTags || null;
  // This is a cheap calendar-record count used only until the 장소 tab finishes its own
  // photo grouping. Do not mount the O(photo × place) classifier just to draw a header badge.
  const historyPlaceCount = Array.isArray(activeCal?.places)
    ? activeCal.places.filter(place => place && !place.deletedAt).length
    : 0;
  const requireLoadedCalendar = (message) => {
    if (activeCal) return true;
    if (typeof showToast === 'function') showToast(message, 'error');
    return false;
  };
  return {
    calendar: activeCal,
    showToast,
    contentProps: {
      calendar: activeCal, anniversaries, memos,
      onRegisterCultureEvent: handleRegisterCultureEvent,
      onUnregisterCultureEvent: handleUnregisterCultureEvent,
      onQuickSaveMemo: handleQuickSaveCultureMemo,
      customCultureItems, onSaveCustomCultureItem: handleSaveCustomCultureItem,
      showToast,
    },
    mediaProps: {
      calendar: activeCal,
      chatMessages: galleryChatMessages, memos: galleryMemos,
      asPage: true,
      onUploadImages: handleUploadGalleryImages, onAddLink: handleAddGalleryLink,
      onAddFiles: handleAddGalleryFiles, onDeleteFiles: handleDeleteGalleryFiles,
      onDeleteGalleryLinks: handleDeleteGalleryLinks,
      onRequestConfirm: showConfirmDialog,
      onPasteGatherPhoto: handlePasteGatherPhoto, onPasteGatherPhotos: handlePasteGatherPhotos,
      setActiveLightbox, onDeletePhoto: handleDeletePhoto, onSaveImageTags: handleSaveImageTags, onBulkSaveImageTags: bulkSaveImageTags, photoCommentCounts,
      indexedPhotos: galleryPhotoIndex && galleryPhotoIndex.status === 'ready'
        ? galleryPhotoIndex.items
        : (galleryPhotoIndex && galleryPhotoIndex.status === 'fallback' ? null : []),
      indexedPhotoStatus: galleryPhotoIndex ? galleryPhotoIndex.status : undefined,
      indexedPhotoTotal: galleryPhotoIndex && galleryPhotoIndex.status === 'ready' ? galleryPhotoIndex.total : null,
      indexedPhotoPage: galleryPhotoIndex ? galleryPhotoIndex.page : undefined,
      indexedPhotoLoading: galleryPhotoIndex ? galleryPhotoIndex.loading : undefined,
      indexedPhotoComplete: galleryPhotoIndex ? galleryPhotoIndex.complete : undefined,
      onIndexedPhotoPageChange: galleryPhotoIndex ? galleryPhotoIndex.loadPage : undefined,
      onIndexedPhotoLoadAll: galleryPhotoIndex ? galleryPhotoIndex.loadAll : undefined,
      hasMoreOlderChat: !Array.isArray(fullChatMessages) && hasMoreOlderChat,
      loadingOlderChat, onLoadOlderChat: loadOlderChatMessages,
      hasMoreMemos, onLoadMoreMemos: () => { if (typeof setMemosLimit === 'function') setMemosLimit(prev => prev + MEMOS_PAGE_SIZE); },
      isDarkTheme, onToggleTheme: toggleTheme, fontScalePercent,
      onDecreaseFont: () => setFontScalePercent(prev => Math.max(80, prev - 10)),
      onIncreaseFont: () => setFontScalePercent(prev => Math.min(130, prev + 10)),
      isChatNotifyEnabled: mainNotifPermission === 'granted' && mainChatNotifyEnabled,
      onToggleChatNotifications: handleMainToggleNotifications,
      showToast, syncStatus,
    },
    isGalleryShareOpen: !!isGalleryShareOpen,
    onOpenGalleryShare: () => { if (requireLoadedCalendar('Firebase 데이터를 불러온 뒤 공유 정보를 확인해 주세요.')) setIsGalleryShareOpen(true); },
    onCloseGalleryShare: () => setIsGalleryShareOpen(false),
    historyProps: {
      calendar: activeCal,
      isDarkTheme, onToggleTheme: toggleTheme, fontScalePercent,
      onDecreaseFont: () => setFontScalePercent(prev => Math.max(80, prev - 10)),
      onIncreaseFont: () => setFontScalePercent(prev => Math.min(130, prev + 10)),
      isChatNotifyEnabled: mainNotifPermission === 'granted' && mainChatNotifyEnabled,
      onToggleChatNotifications: handleMainToggleNotifications,
      syncStatus,
      onAddPersonTag: handleAddPersonTag, onRenamePersonTag: handleRenamePersonTag, onDeletePersonTag: handleDeletePersonTag,
      anniversaries, chatMessages: galleryChatMessages, memos: historyMemosSnapshot, setActiveLightbox,
      showToast, onPromoteImageUrl: handlePromoteInlineChatImage, onSaveImageTags: handleSaveImageTags, onBulkSaveImageTags: bulkSaveImageTags, onSearchTag: handleSearchTag,
      onDeletePhoto: handleDeletePhoto, onDeletePhotos: handleBulkDeletePhotos, onReplacePhoto: handleReplacePhoto,
      onJumpToChatMessage: handleJumpToChatMessage, onJumpToMemo: handleJumpToMemo, onJumpToMeetingDate: handleJumpToMeetingDate,
      onGetChatMessageOrdinal: handleGetChatMessageOrdinal, onGetGalleryPhotoOrdinal: handleGetGalleryPhotoOrdinal,
      onRequestConfirm: showConfirmDialog,
      onRemovePhotoFromMemory: handleRemovePhotoFromTravelMemory, onRemovePhotosFromMemory: handleRemovePhotosFromTravelMemory,
      onHideMemoryGroup: handleHideMemoryGroup, onRestoreMemoryGroup: handleRestoreMemoryGroup,
      onAddPhotosBackToMemory: handleAddPhotosBackToTravelMemory,
      onFetchMeetingPhotoIndex: handleFetchMeetingPhotoIndex,
      onSavePlace: handleSavePlace,
      placeCount: historyPlaceCount,
      indexedPhotos: galleryPhotoIndex && galleryPhotoIndex.status === 'ready'
        ? galleryPhotoIndex.items
        : (galleryPhotoIndex && galleryPhotoIndex.status === 'fallback' ? null : []),
      indexedPhotoStatus: galleryPhotoIndex ? galleryPhotoIndex.status : undefined,
      indexedPhotoComplete: galleryPhotoIndex ? galleryPhotoIndex.complete : false,
      onIndexedPhotoPageChange: galleryPhotoIndex ? galleryPhotoIndex.loadPage : undefined,
      onIndexedPhotoLoadAll: galleryPhotoIndex ? galleryPhotoIndex.loadAll : undefined,
      photoCommentCounts,
    },
    isHistoryShareOpen: !!isHistoryShareOpen,
    onOpenHistoryShare: () => { if (requireLoadedCalendar('Firebase 데이터를 불러온 뒤 공유 정보를 확인해 주세요.')) setIsHistoryShareOpen(true); },
    onCloseHistoryShare: () => setIsHistoryShareOpen(false),
    placesProps: {
      calendar: activeCal,
      onSavePlace: handleSavePlace, onDeletePlace: handleDeletePlace,
      showToast, onRequestConfirm: showConfirmDialog,
      placesInitialQuery, setPlacesInitialQuery, placesInitialFocusId, setPlacesInitialFocusId,
      isDarkTheme, onToggleTheme: toggleTheme, fontScalePercent,
      onDecreaseFont: () => setFontScalePercent(prev => Math.max(80, prev - 10)),
      onIncreaseFont: () => setFontScalePercent(prev => Math.min(130, prev + 10)),
      isChatNotifyEnabled: mainNotifPermission === 'granted' && mainChatNotifyEnabled,
      onToggleChatNotifications: handleMainToggleNotifications,
      syncStatus,
    },
    isPlacesShareOpen: !!isPlacesShareOpen,
    onOpenPlacesShare: () => { if (requireLoadedCalendar('Firebase 데이터를 불러온 뒤 공유 정보를 확인해 주세요.')) setIsPlacesShareOpen(true); },
    onClosePlacesShare: () => setIsPlacesShareOpen(false),
    memoProps: {
      calendar: activeCal, memos, hasMoreMemos, totalMemoCount, onLoadMoreMemos,
      showToast, isDarkTheme, onRequestConfirm: showConfirmDialog,
      sharedMemo, chatMessages, setActiveLightbox,
      onOpenMemo: handleJumpToMemo,
      // The V2 shell owns tab state, so a home-card click must set this local
      // focus source first and let the shell switch views. Calling the legacy
      // jump helper alone only mutates the URL after V2 has mounted.
      onFocusMemo: memo => { if (memo?.id && typeof setSharedMemo === 'function') setSharedMemo(memo); },
      onDismissSharedMemo: () => {
        if (typeof setSharedMemo === 'function') setSharedMemo(null);
        const url = new URL(window.location.href);
        url.searchParams.delete('memo');
        window.history.replaceState({}, '', url);
      },
      onUpdateMemo: patchLocalMemo, onUpsertMemo: upsertLocalMemo, onDeleteMemo: removeLocalMemo,
      onMemoCommentsChange,
      memoInitialTag, setMemoInitialTag,
    },
    isMemoShareOpen: !!isMemoShareOpen,
    onOpenMemoShare: () => { if (requireLoadedCalendar('Firebase 데이터를 불러온 뒤 공유 정보를 확인해 주세요.')) setIsMemoShareOpen(true); },
    onCloseMemoShare: () => setIsMemoShareOpen(false),
    lightboxProps: {
      activeLightbox, setActiveLightbox, showToast,
      onPromoteImageUrl: handlePromoteInlineChatImage,
      onSaveImageTags: handleSaveImageTags,
      onSearchTag: handleSearchTag,
      onDeletePhoto: handleDeletePhoto,
      onReplacePhoto: handleReplacePhoto,
      onJumpToChatMessage: handleJumpToChatMessage,
      onJumpToMemo: handleJumpToMemo,
      onJumpToMeetingDate: handleJumpToMeetingDate,
      onJumpToGallery: handleJumpToGallery,
      onGetChatMessageOrdinal: handleGetChatMessageOrdinal,
      onGetGalleryPhotoOrdinal: handleGetGalleryPhotoOrdinal,
      onRequestConfirm: showConfirmDialog,
    },
  };
}

/**
 * 사진·영상 subtab body (WP-06 continuation): the real `ChatGalleryModal` in its `asPage: true`
 * form, same pass-through approach as `MemoPane`. `ChatGalleryModal` ships in the SAME lazy-loaded
 * chunk as `ChatRoomView` (`window.__gatherLoadChatUi`), so this waits for that chunk before
 * rendering -- identical "wait-then-open" step `ChatPane` already uses.
 */
function MediaPane({ recordsContext, calendarName, onChangeView, onOpenAppSettings, onOpenSideNav, onRegisterMenuActions, initialGalleryTab = 'photos', onInitialGalleryTabConsumed = null }) {
  const React = window.React;
  const [gallerySearchQuery, setGallerySearchQuery] = React.useState('');
  const [galleryTab, setGalleryTab] = React.useState('photos');
  const handleGalleryTabChange = React.useCallback(tab => setGalleryTab(tab), []);
  const galleryActionsRef = React.useRef({});
  const registerGalleryActions = React.useCallback((actions) => {
    galleryActionsRef.current = actions || {};
    if (typeof onRegisterMenuActions === 'function') onRegisterMenuActions(actions);
  }, [onRegisterMenuActions]);
  const loaded = useLazyUi(
    'gallery',
    () => !!(window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ChatGalleryModal),
    () => window.__gatherLoadChatUi?.(),
    () => recordsContext.showToast?.('갤러리 화면을 불러오지 못했습니다. 다시 시도해 주세요.', 'error')
  );
  // The home operation card may request the AI review tab before this lazy module mounts.
  // Reset this one-shot request only after its first real gallery render receives the prop.
  React.useEffect(() => {
    if (loaded && initialGalleryTab !== 'photos') onInitialGalleryTabConsumed?.();
  }, [loaded, initialGalleryTab, onInitialGalleryTabConsumed]);
  if (!loaded) return React.createElement(DestinationLoadingSurface, { shape: 'gallery' });
  const { ChatGalleryModal, ShareModal } = bindUiComponentAliases(React);
  if (typeof ChatGalleryModal !== 'function') {
    return React.createElement(EmptyState, { title: '갤러리 화면을 불러오지 못했습니다.', subtitle: '새로고침 후 다시 시도해 주세요.' });
  }
  const galleryView = React.createElement(ChatGalleryModal, {
    ...recordsContext.mediaProps,
    onClose: () => onChangeView('calendar'),
    onOpenShare: recordsContext.onOpenGalleryShare,
    onOpenAppSettings,
    v2Embed: true,
    v2SearchQuery: gallerySearchQuery,
    onV2SearchQuery: setGallerySearchQuery,
    onRegisterMenuActions: registerGalleryActions,
    onActiveTabChange: handleGalleryTabChange,
    initialTab: initialGalleryTab,
    onChangeView,
  });
  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: 'v2-records-media' },
      renderGalleryScreen({
        legacyView: galleryView,
        calendar: recordsContext.calendar,
        subtitle: calendarName || undefined,
        onBack: () => onChangeView('calendar'),
        onShare: recordsContext.onOpenGalleryShare,
        onMenu: onOpenSideNav || onOpenAppSettings,
        searchQuery: gallerySearchQuery,
        onSearchQuery: setGallerySearchQuery,
        searchPlaceholder: '사진·링크·파일 통합 검색 (태그, 텍스트, URL)',
        onUploadFiles: () => galleryActionsRef.current.uploadMixed?.(),
        onUploadLink: () => galleryActionsRef.current.uploadLink?.(),
        onToggleAnalysis: () => galleryActionsRef.current.toggleAnalysis?.(),
        analysisActive: galleryTab === 'analysis',
        slots: {},
      })
    ),
    recordsContext.isGalleryShareOpen && React.createElement(ShareModal, {
      calendar: recordsContext.calendar, shareType: 'gallery', showToast: recordsContext.showToast,
      onClose: recordsContext.onCloseGalleryShare,
    })
  );
}


/** 콘텐츠 subtab body (WP-06 continuation): the existing ContentView with unchanged app-main props. */
function ContentPane({ recordsContext, calendarName, onChangeView, onOpenAppSettings, onOpenSideNav, onRegisterMenuActions }) {
  const React = window.React;
  const contentActionsRef = React.useRef({});
  const [contentGridCols, setContentGridCols] = React.useState('2');
  const [contentSearchQuery, setContentSearchQuery] = React.useState('');
  const registerContentActions = React.useCallback((actions) => {
    contentActionsRef.current = actions || {};
    if (actions && (actions.gridCols === '1' || actions.gridCols === '2')) {
      setContentGridCols(actions.gridCols);
    }
    if (typeof onRegisterMenuActions === 'function') onRegisterMenuActions(actions);
  }, [onRegisterMenuActions]);
  const { ContentView } = bindUiComponentAliases(React);
  const contentView = React.createElement(ContentView, {
    ...recordsContext.contentProps,
    onBack: () => onChangeView('calendar'),
    onOpenAppSettings,
    v2Embed: true,
    v2SearchQuery: contentSearchQuery,
    onV2SearchQuery: setContentSearchQuery,
    onRegisterMenuActions: registerContentActions,
  });
  return renderContentScreen({
    legacyView: contentView,
    calendar: recordsContext.calendar,
    subtitle: calendarName || undefined,
    onBack: () => onChangeView('calendar'),
    onMenu: onOpenSideNav || onOpenAppSettings,
    searchQuery: contentSearchQuery,
    onSearchQuery: setContentSearchQuery,
    searchPlaceholder: '제목으로 검색...',
    onOpenRegion: () => contentActionsRef.current.openRegion?.(),
    onOpenRegister: () => contentActionsRef.current.register?.(),
    onSetGridCols: (cols) => {
      contentActionsRef.current.setGridCols?.(cols);
      setContentGridCols(cols);
    },
    gridCols: contentGridCols,
    slots: {},
  });
}

/**
 * 보관함 subtab body (WP-06 continuation): the real `HistoryView`, same pass-through approach as
 * `MemoPane`/`PlacesPane`. Unlike those two, `HistoryView` ships in `ui-summary-gallery.js`, which
 * is eagerly imported at boot (same reason `CalendarGrid`/`PollList` needed no lazy-load wait), so
 * no "wait for the chunk" step is needed here.
 *
 * Owns its own local date-detail-modal state (like `PlacesPane`'s) rather than depending on
 * WP-07's (not yet merged) shared date-modal lift -- see `PlacesPane`'s doc comment for the full
 * reasoning. `calendarContext` is threaded down through `RecordsPane` just for
 * `dateModalProps`'s data/handlers.
 */
function HistoryPane({ recordsContext, calendarContext, calendarName, onChangeView, onOpenAppSettings, onOpenSideNav, onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource, onRegisterMenuActions }) {
  const React = window.React;
  const [historyDateModalDate, setHistoryDateModalDate] = React.useState(null);
  const [archiveSearchQuery, setArchiveSearchQuery] = React.useState('');
  const [archiveTab, setArchiveTab] = React.useState('memories');
  const handleArchiveTabChange = React.useCallback(tab => setArchiveTab(tab), []);
  const historyActionsRef = React.useRef({});
  const registerHistoryActions = React.useCallback((actions) => {
    historyActionsRef.current = actions || {};
    if (typeof onRegisterMenuActions === 'function') onRegisterMenuActions(actions);
  }, [onRegisterMenuActions]);
  const { HistoryView, ShareModal, DateModal } = bindUiComponentAliases(React);
  const historyView = React.createElement(HistoryView, {
    ...recordsContext.historyProps,
    onBack: () => onChangeView('calendar'),
    onSelectDate: (dateStr) => setHistoryDateModalDate(dateStr),
    onOpenShare: recordsContext.onOpenHistoryShare,
    onOpenAppSettings,
    v2Embed: true,
    v2SearchQuery: archiveSearchQuery,
    onV2SearchQuery: setArchiveSearchQuery,
    onRegisterMenuActions: registerHistoryActions,
    onActiveTabChange: handleArchiveTabChange,
  });
  return React.createElement(React.Fragment, null,
    renderArchiveScreen({
      legacyView: historyView,
      calendar: recordsContext.calendar,
      subtitle: calendarName || undefined,
      onBack: () => onChangeView('calendar'),
      onShare: recordsContext.onOpenHistoryShare,
      onMenu: onOpenSideNav || onOpenAppSettings,
      searchQuery: archiveSearchQuery,
      onSearchQuery: setArchiveSearchQuery,
      searchPlaceholder: '추억·인물·장소·날짜·태그 검색...',
      onToggleSuggest: () => historyActionsRef.current.toggleSuggest?.(),
      suggestActive: archiveTab === 'suggest',
      slots: {},
    }),
    recordsContext.isHistoryShareOpen && React.createElement(ShareModal, {
      calendar: recordsContext.calendar, shareType: 'history', showToast: recordsContext.showToast,
      onClose: recordsContext.onCloseHistoryShare,
    }),
    historyDateModalDate && React.createElement(DateModal, {
      ...calendarContext.dateModalProps,
      dateStr: historyDateModalDate,
      shellChrome: 'bento',
      initialTab: null,
      onClose: () => setHistoryDateModalDate(null),
      onParticipantClick: (name, dateStr) => { if (dateStr) setHistoryDateModalDate(dateStr); },
      onEditAnniversary,
      onAddAnniversaryForDate: (d) => { setHistoryDateModalDate(null); onAddAnniversaryForDate(d); },
      onFocusCultureSource: (ann) => onFocusCultureSource(ann),
    })
  );
}

/**
 * 장소 subtab body (WP-06 continuation): the real `PlacesView`, same pass-through approach as
 * `MemoPane` (WP-06's first subtab). `PlacesView` ships in its own lazy-loaded chunk
 * (`window.__gatherLoadViewUi('places')`), so this waits for that chunk before rendering.
 *
 * Owns its own local date-detail-modal state (`placeDateModalDate`) rather than sharing 캘린더's
 * -- unlike WP-07's 정산 tab (which lifted a shared instance up to `RenewalAppShell`), this slice
 * keeps 장소 fully self-contained so it doesn't need to land in lockstep with that unmerged work;
 * a later cleanup can fold this into the shared instance once both are on `main` together. Reuses
 * `calendarContext.dateModalProps` (already built at `RenewalAppShell` level) for the modal's
 * data/handlers, since those don't depend on which component owns the "which date is open" state.
 */
function PlacesPane({ recordsContext, calendarContext, onChangeView, onOpenAppSettings, onOpenSideNav, onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource, onRegisterMenuActions }) {
  const React = window.React;
  const loaded = useLazyUi(
    'places',
    () => !!(window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.PlacesView),
    () => window.__gatherLoadViewUi?.('places'),
    () => recordsContext.showToast?.('장소 화면을 불러오지 못했습니다. 다시 시도해 주세요.', 'error')
  );
  const [placeDateModalDate, setPlaceDateModalDate] = React.useState(null);
  if (!loaded) return React.createElement(DestinationLoadingSurface, { shape: 'places' });
  const { PlacesView, ShareModal, DateModal } = bindUiComponentAliases(React);
  if (typeof PlacesView !== 'function') {
    return React.createElement(EmptyState, { title: '장소 화면을 불러오지 못했습니다.', subtitle: '새로고침 후 다시 시도해 주세요.' });
  }
  const onParticipantClick = (name, dateStr) => { if (dateStr) setPlaceDateModalDate(dateStr); };
  return React.createElement(React.Fragment, null,
    React.createElement(PlacesView, {
      ...recordsContext.placesProps,
      renderV2: (props) => renderPlacesScreen({ ...props, onMenu: onOpenSideNav || props.onMenu }),
      onBack: () => onChangeView('calendar'),
      onSelectDate: (dateStr) => {
        const canonicalDate = normalizePlaceDateForSort(dateStr);
        if (canonicalDate) setPlaceDateModalDate(canonicalDate);
      },
      onSharePlaces: recordsContext.onOpenPlacesShare,
      onOpenAppSettings,
      onRegisterMenuActions,
    }),

    recordsContext.isPlacesShareOpen && React.createElement(ShareModal, {
      calendar: recordsContext.calendar, shareType: 'places', showToast: recordsContext.showToast,
      onClose: recordsContext.onClosePlacesShare,
    }),
    placeDateModalDate && React.createElement(DateModal, {
      ...calendarContext.dateModalProps,
      dateStr: placeDateModalDate,
      shellChrome: 'bento',
      initialTab: null,
      onClose: () => setPlaceDateModalDate(null),
      onParticipantClick,
      onEditAnniversary,
      onAddAnniversaryForDate: (d) => { setPlaceDateModalDate(null); onAddAnniversaryForDate(d); },
      onFocusCultureSource: (ann) => onFocusCultureSource(ann),
    })
  );
}

/**
 * 메모 subtab body (WP-06 continuation): the real `MemoView`, same pass-through approach as
 * `ChatPane`/`SettlementPane`. `MemoView` ships in its own lazy-loaded chunk
 * (`window.__gatherLoadViewUi('memo')`), so this waits for that chunk before rendering.
 */
function MemoPane({ recordsContext, onChangeView, onOpenAppSettings, onOpenSideNav, onRegisterMenuActions, editorOnly = false, initialEditingMemo = null, onEditorClosed = null }) {
  const React = window.React;
  const loaded = useLazyUi(
    'memo',
    () => !!(window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.MemoView),
    () => window.__gatherLoadViewUi?.('memo'),
    () => recordsContext.showToast?.('메모 화면을 불러오지 못했습니다. 다시 시도해 주세요.', 'error')
  );
  if (!loaded) {
    if (!editorOnly) return React.createElement(DestinationLoadingSurface, { shape: 'memo' });
    return React.createElement('div', {
      className: 'modal-overlay home-memo-editor-loading-overlay lds-bd',
      role: 'status',
      'aria-live': 'polite',
    }, React.createElement('div', { className: 'modal-container home-memo-editor-loading-card' }, '메모 편집기를 여는 중...'));
  }
  const { MemoView, ShareModal } = bindUiComponentAliases(React);
  if (typeof MemoView !== 'function') {
    return React.createElement(EmptyState, { title: '메모 화면을 불러오지 못했습니다.', subtitle: '새로고침 후 다시 시도해 주세요.' });
  }
  const memoView = React.createElement(MemoView, {
    ...recordsContext.memoProps,
    // editorOnly keeps the home page behind the complete existing memo editor instead of
    // mounting a second, incomplete form or creating a memo-page history entry.
    renderV2: editorOnly ? () => null : (props) => renderMemoScreen({ ...props, onMenu: onOpenSideNav || props.onMenu }),
    editorOnly,
    initialEditingMemo,
    onEditorClosed,
    onBack: editorOnly ? onEditorClosed : () => onChangeView('calendar'),
    onOpenShare: recordsContext.onOpenMemoShare,
    onOpenAppSettings,
    onRegisterMenuActions,
  });
  if (editorOnly) return memoView;
  return React.createElement(React.Fragment, null,
    memoView,

    recordsContext.isMemoShareOpen && React.createElement(ShareModal, {
      calendar: recordsContext.calendar, shareType: 'memo', showToast: recordsContext.showToast,
      onClose: recordsContext.onCloseMemoShare,
    })
  );
}

function RecordsPane({ subTab, onSelectSubTab, calendarName, recordsContext, calendarContext, onChangeView, onOpenAppSettings, onOpenSideNav, onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource, onRegisterMenuActions, initialGalleryTab, onInitialGalleryTabConsumed }) {
  const React = window.React;
  // Memo/Places are first-class destinations — never show renewal-shell-subtab chrome for them.
  React.useEffect(() => {
    if (subTab === 'memo') onChangeView('memo');
    else if (subTab === 'places') onChangeView('places');
  }, [subTab]);
  // Gallery, content, and archive are their own side-nav destinations. The records
  // "전체" hub is not a page — bare ?tab=records is rewritten to the calendar.
  return React.createElement('div', { className: 'v2-records-frame v2-records-no-subtab' },
    React.createElement('div', { className: 'v2-records-body' },
    subTab === 'media'
      ? React.createElement(MediaPane, { recordsContext, calendarName, onChangeView, onOpenAppSettings, onOpenSideNav, onRegisterMenuActions, initialGalleryTab, onInitialGalleryTabConsumed })
      : subTab === 'content'
      ? React.createElement(ContentPane, { recordsContext, calendarName, onChangeView, onOpenAppSettings, onOpenSideNav, onRegisterMenuActions })
      : subTab === 'archive'
      ? React.createElement(HistoryPane, { recordsContext, calendarContext, calendarName, onChangeView, onOpenAppSettings, onOpenSideNav, onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource, onRegisterMenuActions })
      : null
    )
  );
}

/**
 * 더보기 tab items (docs/design-renewal-handoff.md §2's mapping table row for 더보기, itself
 * from product-renewal-master-plan.md §5.10): the 7 destinations 더보기 absorbs. Each is a
 * placeholder action for now -- real screens/dialogs land WP-08+ as each is actually wired
 * (this slice only proves the menu list itself, matching the 기록 sub-tab slice's scope).
 */
const MORE_ITEMS = [
  { id: 'search', label: '검색' },
  { id: 'share', label: '공유' },
  { id: 'anniversaries', label: '기념일 설정' },
  { id: 'calendar-settings', label: '캘린더 설정' },
  { id: 'app-settings', label: '앱 설정' },
  { id: 'admin', label: '관리자 진입' },
  { id: 'logout', label: '로그아웃' },
];

const MORE_ITEM_ICONS = {
  search: 'M15.5 15.5 21 21M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0Z',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14',
  anniversaries: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01',
  'calendar-settings': 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.13.36.35.68.63.94.28.26.62.44 1 .5H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
  'app-settings': 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  admin: 'M12 2 3 6v6c0 5 3.8 8.7 9 10 5.2-1.3 9-5 9-10V6l-9-4Z',
  logout: 'M14 8v-2a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-2M9 12h12l-3-3M18 15l3-3',
};

function MoreItemIcon({ id }) {
  const React = window.React;
  return React.createElement(
    'svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
    React.createElement('path', { d: MORE_ITEM_ICONS[id] || '' })
  );
}

/**
 * Which 더보기 items open a real modal in THIS shell (rendered by `MoreModalsHost` below) vs.
 * still just toggle the placeholder selection state. 검색 (GlobalSearchModal) is deliberately
 * left out of this slice -- it needs its own onOpenChatMessage/onOpenImage-style navigation
 * wiring, done separately (WP-08). 캘린더 설정 (AdminModal) needed the exact same class of
 * navigation props (onOpenChatMessage/onOpenImage jump to a chat message location, onSelectDate
 * opens a date's detail) -- those are shell-navigation concepts `buildRenewalMoreContext` has no
 * access to, so `RenewalAppShell` composes them the same way it does for WP-08's GlobalSearchModal
 * (`calendarSettingsExtra` below), reusing the exact same lightbox-entry-building logic
 * app-main.js's own AdminModal call site uses. 앱 설정 (AppSettingsModal) has no such navigation
 * dependency -- every one of its props is a self-contained toggle (theme, font size, notification
 * permission, weather location), so it's wired for real here using the exact same handlers/
 * utilities CalendarApp's own old menu uses (no reimplementation).
 */
const REAL_MORE_MODAL_IDS = ['share', 'anniversaries', 'app-settings', 'calendar-settings', 'search'];

/**
 * Builds the 더보기 list's real destinations from CalendarApp's own state/helpers, passed in as
 * `deps` from the single adapter call site in app-main.js (CalendarApp is frozen at 7700 lines,
 * so this logic has to live here, not inline at that call site, or it would need many new
 * physical lines inside CalendarApp). Unlike the old MainSideMenu handlers this ports from, these
 * do NOT touch CalendarApp's own isShareOpen/isAnniversariesOpen/isGuideOpen state -- that state
 * drives a JSX tree this shell's early return never reaches, so reusing it would silently no-op.
 * Instead each `onSelect*` here is a side-effect-only trigger (a lazy-load wait, an anniversaries
 * refetch) that RenewalAppShell awaits before flipping its OWN local `openMoreModal` state; the
 * `calendar` argument is the same prop `renderRenewalShellIfEnabled` already receives, not
 * re-fetched.
 *
 * @param {object|null} calendar - activeCalLoaded ? activeCal : null, same value passed to
 *   `renderRenewalShellIfEnabled`'s 2nd argument.
 * @param {object} deps - showToast, activeCalId, anniversaries, fetchAnniversariesRest,
 *   setAnniversaries, showConfirmDialog, handleBulkRegisterAvailability, handleAnniversarySaved,
 *   handleAnniversaryDeleted, isDarkTheme, toggleTheme, fontScalePercent, setFontScalePercent,
 *   mainNotifPermission, setMainNotifPermission, mainChatNotifyEnabled, setMainChatNotifyEnabled,
 *   notifyChannels, setNotifyChannelsState, handleMainToggleNotifications,
 *   handleUpdateWeatherLocation, handleDeleteRecentWeatherLocation, getCurrentChatParticipantId,
 *   setCloudReloadToken, setActiveLightbox.
 */
export function buildRenewalMoreContext(calendar, deps) {
  const {
    showToast, activeCalId, anniversaries, fetchAnniversariesRest, setAnniversaries,
    showConfirmDialog, handleBulkRegisterAvailability, handleAnniversarySaved, handleAnniversaryDeleted,
    isDarkTheme, setActiveLightbox,
    toggleTheme, fontScalePercent, setFontScalePercent,
    mainNotifPermission, setMainNotifPermission, mainChatNotifyEnabled, setMainChatNotifyEnabled,
    notifyChannels, setNotifyChannelsState, handleMainToggleNotifications,
    handleUpdateWeatherLocation, handleDeleteRecentWeatherLocation, getCurrentChatParticipantId,
    setCloudReloadToken,
    calendars, handleSelectCalendar, adminActivityLogs, loadAdminActivityLogs, handleSaveAdmin,
    recentMessages, displayChatMessages, handleDeleteMessage, handleDeleteAvailability,
    handleDeleteAllForDate, handleDeleteActivityLog, chatParticipantId, themeChoice,
    selectColorTheme, activeColorThemeId,
    focusChatMessage, chatMessages, memos, globalSearchInitialQuery, openNotificationHelp,
  } = deps || {};
  const requireLoadedCalendar = (message) => {
    if (calendar) return true;
    if (typeof showToast === 'function') showToast(message, 'error');
    return false;
  };
  return {
    modalProps: {
      share: { calendar, showToast },
      anniversaries: {
        calendar, anniversaries, initialEditId: null, initialDate: null,
        onInitialEditConsumed: () => {}, showToast, onRequestConfirm: showConfirmDialog,
        onBulkRegister: handleBulkRegisterAvailability, onAnniversarySaved: handleAnniversarySaved,
        onAnniversaryDeleted: handleAnniversaryDeleted, isDarkTheme, setActiveLightbox,
      },
      manual: { calendar },
      // Every prop here is a straight port of app-main.js's own isAppSettingsOpen &&
      // <AppSettingsModal ...> call site: same handlers, same utility functions
      // (isNotificationSupported/isChatNotifyEnabledForCalendar/etc., imported above from the
      // same shared app-domain-helpers.js CalendarApp itself imports them from), not
      // reimplemented -- this is why 앱 설정 is safe to wire for real (see REAL_MORE_MODAL_IDS
      // doc comment above) while 캘린더 설정/검색 are not.
      'app-settings': {
        isDarkTheme, onToggleTheme: toggleTheme, fontScalePercent,
        colorThemeId: activeColorThemeId, onSelectColorTheme: selectColorTheme,
        onDecreaseFont: () => setFontScalePercent(prev => Math.max(80, prev - 10)),
        onIncreaseFont: () => setFontScalePercent(prev => Math.min(130, prev + 10)),
        isNotifPermissionGranted: mainNotifPermission === 'granted',
        isMasterNotifyEnabled: mainNotifPermission === 'granted' && mainChatNotifyEnabled,
        onToggleMasterNotify: async () => {
          await handleMainToggleNotifications();
          if (typeof setNotifGuideSeen === 'function') setNotifGuideSeen(true);
          setMainNotifPermission(isNotificationSupported() ? Notification.permission : 'unsupported');
          setMainChatNotifyEnabled(isChatNotifyEnabledForCalendar(activeCalId));
        },
        notifyChannels,
        onToggleNotifyChannel: async (key) => {
          if (typeof setNotifyChannel !== 'function') return;
          const next = setNotifyChannel(key, !(notifyChannels && notifyChannels[key]));
          setNotifyChannelsState(next);
          if (key === 'chat' && typeof setChatNotifyEnabledForCalendar === 'function') {
            setChatNotifyEnabledForCalendar(activeCalId, !!(next && next.chat));
            setMainChatNotifyEnabled(!!(next && next.chat));
          }
          try {
            await syncPushSubscriptionChannels(activeCalId, getCurrentChatParticipantId ? getCurrentChatParticipantId() : undefined);
          } catch (_) {}
        },
        calendarId: activeCalId,
        weatherLocation: calendar && calendar.weatherLocation,
        recentLocations: (calendar && calendar.recentLocations) || [],
        onUpdateWeatherLocation: handleUpdateWeatherLocation,
        onDeleteRecentLocation: handleDeleteRecentWeatherLocation,
        showToast,
        helpSteps: typeof getNotificationPermissionHelpSteps === 'function' ? getNotificationPermissionHelpSteps() : [],
        calendar,
        onRequestConfirm: showConfirmDialog,
        onRequestDataRefresh: () => { if (typeof setCloudReloadToken === 'function') setCloudReloadToken(token => token + 1); },
      },
      // Straight port of app-main.js's own isAdminOpen && <AdminModal ...> call site (its
      // onOpenSettings handler, which opens with initialTab: 'settings') -- everything except
      // onSelectDate/onOpenChatMessage/onOpenImage/onClose, which need shell-navigation concepts
      // (which tab is active) this context builder has no access to; RenewalAppShell composes
      // those the same way WP-08's GlobalSearchModal wiring does.
      'calendar-settings': {
        initialTab: 'settings',
        calendar: calendar ? { ...calendar, activityLogs: unionActivityLogs(calendar, adminActivityLogs) } : calendar,
        allCalendars: calendars,
        onSelectCalendar: handleSelectCalendar,
        onLoadActivityLogs: loadAdminActivityLogs,
        onSave: handleSaveAdmin,
        recentMessages, chatMessages: displayChatMessages,
        onDeleteMessage: handleDeleteMessage,
        onDeleteAvailability: handleDeleteAvailability,
        onDeleteAllForDate: handleDeleteAllForDate,
        onRequestConfirm: showConfirmDialog,
        showToast,
        onDeleteLog: handleDeleteActivityLog,
        chatParticipantId, themeChoice, toggleTheme, isDarkTheme,
        fontScalePercent, setFontScalePercent,
      },
      // GlobalSearchModal ships in the main bundle (ui-calendar-core.js, eagerly imported at
      // boot -- same reason CalendarGrid/PollList needed no lazy-load wait), so unlike
      // anniversaries/manual there's no chunk to wait for here. onOpenMemo/onSelectDate/
      // onOpenChatMessage/onOpenImage are NOT built here -- those need shell tab navigation
      // (RenewalAppShell's onChangeView) plus a shared/local date-modal instance, which only
      // RenewalAppShell has, so it composes and merges those in before rendering (see
      // `MoreModalsHost`'s `searchExtra` prop).
      search: {
        calendar, chatMessages, memos, initialQuery: globalSearchInitialQuery,
        onNotificationPermissionBlocked: openNotificationHelp,
      },
    },
    // Raw ingredients for the onOpenChatMessage/onOpenImage navigators RenewalAppShell composes
    // for 검색 (and, later, 캘린더 설정) -- both need to switch to the 대화 tab (a shell concept
    // this context builder has no access to) before focusing a message or opening its image, so
    // the actual composition happens in RenewalAppShell, not here.
    chatMessages, setActiveLightbox, focusChatMessage,
    // Each resolves (or rejects) once it's safe to show the modal; RenewalAppShell opens it on
    // resolve and swallows a rejection (the lazy-load failure already showed its own toast).
    onSelectShare: () => requireLoadedCalendar('Firebase 데이터를 불러온 뒤 공유 정보를 확인해 주세요.')
      ? Promise.resolve() : Promise.reject(),
    onSelectAnniversaries: () => {
      if (!requireLoadedCalendar('Firebase 데이터를 불러온 뒤 기념일 설정을 수정해 주세요.')) return Promise.reject();
      if (activeCalId && typeof fetchAnniversariesRest === 'function' && typeof setAnniversaries === 'function') {
        fetchAnniversariesRest(activeCalId).then(list => {
          if (Array.isArray(list) && list.length > 0) {
            setAnniversaries(list.slice().sort((a, b) =>
              (Number(b.createdAt) || Number(b.updatedAt) || 0) - (Number(a.createdAt) || Number(a.updatedAt) || 0)
            ));
          }
        }).catch(() => {});
      }
      // AnniversaryModal ships in the same code-split chunk as PollModal/SettlementSummaryModal
      // (ui-event-modals.js) -- loaded on demand via window.__gatherLoadEventUi (src/main.jsx),
      // same lazy trigger CalendarApp's own withEventUi helper uses.
      if (typeof window.__gatherLoadEventUi !== 'function') return Promise.resolve();
      return window.__gatherLoadEventUi().catch(err => {
        console.error('Anniversary UI load failed:', err);
        if (typeof showToast === 'function') showToast('기념일 설정을 불러오지 못했습니다. 다시 시도해 주세요.', 'error');
        throw err;
      });
    },
    onSelectManual: () => {
      if (typeof window.__gatherLoadManualUi !== 'function') return Promise.resolve();
      return window.__gatherLoadManualUi().catch(err => {
        console.error('User manual UI load failed:', err);
        if (typeof showToast === 'function') showToast('사용자 매뉴얼을 불러오지 못했습니다. 다시 시도해 주세요.', 'error');
        throw err;
      });
    },
    // AppSettingsModal is already in the main bundle (no lazy chunk to wait for, matching the
    // original isAppSettingsOpen call site) and has no loaded-calendar guard either.
    onSelectAppSettings: () => Promise.resolve(),
    // AdminModal (캘린더 설정) ships in its own lazy-loaded chunk (window.__gatherLoadAdminUi),
    // the exact trigger app-main.js's own onOpenSettings handler uses -- same "wait for chunk"
    // pattern ChatPane/MediaPane already established, guarded the same way (loaded calendar
    // required, matching the original's guardLoadedCalendar check).
    onSelectCalendarSettings: () => {
      if (!requireLoadedCalendar('Firebase 데이터를 불러온 뒤 설정을 수정해 주세요.')) return Promise.reject();
      if (typeof window.__gatherLoadAdminUi !== 'function') return Promise.resolve();
      return window.__gatherLoadAdminUi().catch(err => {
        console.error('Calendar settings UI load failed:', err);
        if (typeof showToast === 'function') showToast('캘린더 설정을 불러오지 못했습니다. 다시 시도해 주세요.', 'error');
        throw err;
      });
    },
    // AdminModal needs to jump into a specific chat message/image the same way app-main.js's own
    // AdminModal call site's inline handlers do -- composed in RenewalAppShell, not here, since
    // switching to the 대화 tab is a shell-navigation concept this context builder has no access
    // to. The raw ingredients (focusChatMessage/chatMessages/setActiveLightbox) are already
    // returned above for 검색's identical need.
    // GlobalSearchModal is also already in the main bundle (see modalProps.search's comment) and
    // has no loaded-calendar guard in the original either.
    onSelectSearch: () => Promise.resolve(),
    onOpenAdmin: () => {
      // Admin lives on the site root (the calendar is the ?id= it opens with), never under a
      // calendar's own /app/<id>/<page>/ address.
      const adminUrl = new URL(window.GATHER_APP_UTILS?.getAppBaseUrl?.(window.location) || window.location.href);
      adminUrl.search = window.location.search;
      adminUrl.searchParams.delete('view');
      adminUrl.searchParams.delete('msg');
      adminUrl.searchParams.delete('img');
      adminUrl.searchParams.delete('memo');
      adminUrl.searchParams.delete('place');
      adminUrl.searchParams.set('admin', '1');
      if (activeCalId) adminUrl.searchParams.set('id', activeCalId);
      window.open(adminUrl.toString(), '_blank', 'noopener,noreferrer');
    },
  };
}

// Modals that don't wire browser Back themselves (AnniversaryModal already calls useOverlayHistory;
// 통합검색 is the ?tab=search page with its own marker -- search-history.js) get a history marker
// here, so Back closes the popup first instead of leaving the app.
const MORE_MODALS_WITH_BACK_MARKER = new Set(['share', 'app-settings', 'calendar-settings']);

function MoreModalBackGate({ modalKey, onClose, render }) {
  const requestClose = useOverlayHistory(onClose, { enabled: true, key: `more-${modalKey}` });
  return render(requestClose);
}

function MoreModalsHost({ openModal, onClose, modalProps, anniversaryOverride, calendarSettingsExtra, searchExtra }) {
  const React = window.React;
  if (!openModal) return null;
  if (MORE_MODALS_WITH_BACK_MARKER.has(openModal)) {
    return React.createElement(MoreModalBackGate, {
      key: openModal,
      modalKey: openModal,
      onClose,
      render: (requestClose) => renderMoreModal(React, openModal, requestClose, modalProps, anniversaryOverride, calendarSettingsExtra, searchExtra),
    });
  }
  return renderMoreModal(React, openModal, onClose, modalProps, anniversaryOverride, calendarSettingsExtra, searchExtra);
}

function renderMoreModal(React, openModal, onClose, modalProps, anniversaryOverride, calendarSettingsExtra, searchExtra) {
  const { ShareModal, AnniversaryModal, AppSettingsModal, AdminModal, GlobalSearchModal } = bindUiComponentAliases(React);
  if (openModal === 'share') return React.createElement(ShareModal, { ...modalProps.share, onClose });
  if (openModal === 'anniversaries') return React.createElement(AnniversaryModal, { ...modalProps.anniversaries, ...anniversaryOverride, onClose });
  if (openModal === 'app-settings') return React.createElement(AppSettingsModal, { ...modalProps['app-settings'], onClose });
  if (openModal === 'calendar-settings') return React.createElement(AdminModal, { ...modalProps['calendar-settings'], ...calendarSettingsExtra, onClose });
  if (openModal === 'search') return React.createElement(GlobalSearchModal, { ...modalProps.search, ...searchExtra, onClose });
  return null;
}

function SearchPage({ modalProps, searchExtra, onClose, initialQuery = '', onQueryChange, initialCategory = null, onCategoryChange }) {
  const React = window.React;
  const { GlobalSearchModal } = bindUiComponentAliases(React);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  React.useEffect(() => {
    // Esc closes 통합검색 like a popup -- unless a dialog is open above it (the overlay stack's
    // own Esc closes those first) or a confirm/lightbox owns Esc right now.
    const onKey = (event) => {
      if (getOpenOverlays().length) return;
      if (!event || (event.key !== 'Escape' && event.key !== 'Esc') || event.defaultPrevented || event.isComposing) return;
      if (document.querySelector('.confirm-dialog-modal, .lightbox-overlay, .document-lightbox-modal')) return;
      if (typeof onCloseRef.current === 'function') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return React.createElement(GlobalSearchModal, {
    ...modalProps,
    ...searchExtra,
    inline: true,
    initialQuery: initialQuery || modalProps?.initialQuery || '',
    onQueryChange,
    initialCategory,
    onCategoryChange,
    onClose,
  });
}

/**
 * The date-detail modal GlobalSearchModal's "이 날짜 보기" results open (WP-08) -- its own local
 * instance for the same reason `PlacesPane`'s is (see that component's doc comment): WP-07's
 * shared date-modal lift isn't merged yet, so this avoids an inter-PR ordering dependency. Reuses
 * `calendarContext.dateModalProps` for the actual data/handlers.
 */
function SearchDateModal({ calendarContext, dateStr, onClose, onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource }) {
  const React = window.React;
  const { DateModal } = bindUiComponentAliases(React);
  return React.createElement(DateModal, {
    ...calendarContext.dateModalProps,
    dateStr, initialTab: null, shellChrome: 'bento', onClose,
    onParticipantClick: () => {},
    onEditAnniversary, onAddAnniversaryForDate,
    onFocusCultureSource: (ann) => onFocusCultureSource(ann),
  });
}

/**
 * 더보기 tab body: a flat list of the 7 destinations it absorbs (docs/design-renewal-handoff.md
 * §2). 검색 also has a header shortcut (TopHeader's onOpenSearch), so choosing it here and there
 * both land on the same tab -- this list is the one place all 7 exist, header included or not.
 * `onSelectItem` (owned by RenewalAppShell) decides per-id whether that's a real destination
 * (share/anniversaries/manual/app-settings/calendar-settings/admin) or still just a placeholder
 * selection (search -- see REAL_MORE_MODAL_IDS above); this component stays presentation-only.
 *
 * Unlike every sibling Pane, this one has no legacy view underneath to extract slots from --
 * it's shell-authored from scratch -- so it never picked up the v2 PageHeader/glass-card chrome
 * the rest of the shell got (it still used pre-Bento `renewal-shell-more-*` classes). Wrap it in
 * the same `PageHeader` (with the shared hamburger via `onOpenSideNav`, matching ChatPane/
 * MemoPane/etc.) and restyle the rows as glass list cards using the existing `--v2-glass-light-*`
 * tokens, rather than introducing a new visual language.
 */
function MorePane({ calendarName, onSelectItem, selectedItem, onOpenSideNav }) {
  const React = window.React;
  return React.createElement('section', { className: 'v2-more v2-dest-page' },
    React.createElement('div', { className: 'bp-app-shell' },
      React.createElement(PageHeader, { title: '더보기', subtitle: calendarName, onMenu: onOpenSideNav }),
      React.createElement('ul', { className: 'v2-more-list', role: 'list' },
        MORE_ITEMS.map(item => React.createElement('li', { key: item.id },
          React.createElement('button', {
            type: 'button',
            className: `v2-more-item ${selectedItem === item.id ? 'is-active' : ''}`.trim(),
            onClick: () => onSelectItem(item.id),
          },
            React.createElement('span', { className: 'v2-more-item-icon' }, React.createElement(MoreItemIcon, { id: item.id })),
            React.createElement('span', { className: 'v2-more-item-label' }, item.label),
            React.createElement('svg', { className: 'v2-more-item-chevron', width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' },
              React.createElement('path', { d: 'm9 18 6-6-6-6' })
            )
          )
        ))
      ),
      React.createElement('div', { className: 'v2-more-note' },
        calendarName ? `${calendarName} · 검색과 설정은 위 메뉴에서 바로 열 수 있습니다.` : '검색과 설정은 위 메뉴에서 바로 열 수 있습니다.'),
      React.createElement('button', {
        type: 'button',
        className: 'bp-fab bp-menu-fab',
        'aria-label': '메뉴',
        title: '메뉴',
        onClick: onOpenSideNav,
      }, React.createElement(TabIcon, { id: 'more', size: 22 }))
    )
  );
}

/**
 * One-call adapter for CalendarApp's return statement (kept to a single call there deliberately
 * -- CalendarApp is frozen at a hard line-count ceiling, docs/app-main-split-units.md). Always
 * returns the V2 shell element: V2 is the only shell, so the old `?shell=v2` gate is gone. The
 * name is kept so app-main.js needs no change.
 */
export function renderRenewalShellIfEnabled(activeCalId, calendar, moreContextDeps, calendarContextDeps, chatContextDeps, settlementContextDeps, recordsContextDeps, globalOverlays) {
  const React = window.React;
  return React.createElement(RenewalAppShell, {
    activeCalId, calendar,
    moreContext: buildRenewalMoreContext(calendar, moreContextDeps),
    calendarContext: buildRenewalCalendarContext(calendar, calendarContextDeps),
    chatContext: buildRenewalChatContext(calendar, chatContextDeps),
    settlementContext: buildRenewalSettlementContext(calendar, settlementContextDeps),
    recordsContext: buildRenewalRecordsContext(calendar, recordsContextDeps),
    chatUploadProgress: globalOverlays?.chatUploadProgress || null,
    operationProgress: globalOverlays?.operationProgress || null,
    toast: globalOverlays?.toast || null,
    dismissToast: globalOverlays?.dismissToast || null,
    confirmDialog: globalOverlays?.confirmDialog || null,
    setConfirmDialog: globalOverlays?.setConfirmDialog || null,
    isNotificationHelpOpen: globalOverlays?.isNotificationHelpOpen || false,
    setIsNotificationHelpOpen: globalOverlays?.setIsNotificationHelpOpen || null,
    onNotificationHelpRetry: globalOverlays?.onNotificationHelpRetry || null,
    showToast: globalOverlays?.showToast || null,
  });
}

/**
 * @param {{ activeCalId: string, calendar: object | null, moreContext: object, calendarContext: object, chatContext: object, settlementContext: object, recordsContext: object }} props
 *   `calendar` is the already-loaded record for activeCalId (or null while it loads) --
 *   passed in from CalendarApp's existing state as a plain prop (the adapter pattern from
 *   product-renewal-master-plan.md §8.2), never re-fetched here. `moreContext` (see
 *   `buildRenewalMoreContext`) is the 더보기 tab's real destinations; `calendarContext` (see
 *   `buildRenewalCalendarContext`) is the 캘린더 tab's; `chatContext` (see
 *   `buildRenewalChatContext`) is the 대화 tab's; `settlementContext` (see
 *   `buildRenewalSettlementContext`) is the 정산 tab's; `recordsContext` (see
 *   `buildRenewalRecordsContext`) is the 기록 탭's -- all built the same way.
 */
export function RenewalAppShell({ activeCalId, calendar, moreContext, calendarContext, chatContext, settlementContext, recordsContext, chatUploadProgress, operationProgress, toast, dismissToast, confirmDialog, setConfirmDialog, isNotificationHelpOpen, setIsNotificationHelpOpen, onNotificationHelpRetry, showToast }) {
  const React = window.React;
  const [activeTab, setActiveTabState] = React.useState(readTabFromLocation);
  const [recordsSubTab, setRecordsSubTabState] = React.useState(readRecordsSubTabFromLocation);
  const [routeRevision, setRouteRevision] = React.useState(0);
  // Local to the V2 shell because the V1 `changeView` listener is deliberately
  // bypassed here.  It preserves the exact home memo selected during the tab
  // handoff, even before the outer app has a chance to rebuild its contexts.
  const [homeFocusedMemo, setHomeFocusedMemo] = React.useState(null);
  // One-shot route intent: the gallery itself is lazy-loaded, so a plain tab toggle here could
  // fire before it exists. It is consumed by MediaPane after the first mounted gallery render.
  const [initialGalleryTab, setInitialGalleryTab] = React.useState('photos');
  // Keep the side-navigation D-day fresh for an installed app that stays open
  // across midnight; otherwise it would only update after another interaction.
  const [sideNavDayStamp, setSideNavDayStamp] = React.useState(() => Date.now());

  React.useEffect(() => {
    let timer = null;
    const scheduleNextDay = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(() => {
        setSideNavDayStamp(Date.now());
        scheduleNextDay();
      }, Math.max(1000, nextMidnight.getTime() - now.getTime() + 100));
    };
    scheduleNextDay();
    return () => { if (timer) window.clearTimeout(timer); };
  }, []);

  // Status-bar tint follows theme + page (theme-color-sync.js).
  React.useEffect(() => syncThemeColor(activeTab === DEFAULT_TAB), [activeTab]);

  React.useEffect(() => {
    document.documentElement.classList.add('v2-html-active');
    document.body.classList.add('v2-body-active');
    return () => {
      document.documentElement.classList.remove('v2-html-active');
      document.body.classList.remove('v2-body-active');
    };
  }, []);

  // The shared Lightbox is a portal child of <body>, outside the V2 CSS root.
  // Keep its mobile viewport sizing local to this mounted shell, then restore
  // its inline declarations on unmount so the original V1 page is untouched.
  React.useEffect(() => {
    const fitted = new Map();
    const fitLightbox = () => {
      document.body.querySelectorAll(':scope > .lightbox-overlay').forEach(overlay => {
        if (!fitted.has(overlay)) {
          fitted.set(overlay, ['width', 'max-width', 'height', 'min-height'].map(name => ({
            name,
            value: overlay.style.getPropertyValue(name),
            priority: overlay.style.getPropertyPriority(name),
          })));
        }
        overlay.style.setProperty('width', '100vw', 'important');
        overlay.style.setProperty('max-width', 'none', 'important');
        overlay.style.setProperty('height', '100dvh', 'important');
        overlay.style.setProperty('min-height', '100dvh', 'important');
      });
    };
    const observer = new MutationObserver(fitLightbox);
    observer.observe(document.body, { childList: true });
    fitLightbox();
    return () => {
      observer.disconnect();
      fitted.forEach((declarations, overlay) => declarations.forEach(({ name, value, priority }) => {
        if (value) overlay.style.setProperty(name, value, priority);
        else overlay.style.removeProperty(name);
      }));
    };
  }, []);
  // CalendarApp normally owns a single Lightbox host after its view switch. The V2 shell
  // returns before that host, so use one local host and route every V2 feature tree to it.
  // This keeps the existing Lightbox component/behaviour instead of maintaining another popup.
  const [activeV2Lightbox, setActiveV2Lightbox] = React.useState(null);
  const [isParticipantPickerOpen, setIsParticipantPickerOpen] = React.useState(false);
  // The participant picked somewhere on this device (chat, memo, comments, the badge itself).
  const [chosenParticipantId, setChosenParticipantId] = React.useState(() => readChosenParticipantId(activeCalId, calendar));
  React.useEffect(() => { setChosenParticipantId(readChosenParticipantId(activeCalId, calendar)); }, [activeCalId, calendar]);
  // Whoever is chosen -- side menu badge, chat, memo or comment picker -- also receives this
  // device's push notifications (and is skipped for their own messages).
  React.useEffect(() => subscribeParticipantChange(({ calId, participantId }) => {
    if (!participantId || (calId && activeCalId && calId !== activeCalId)) return;
    setChosenParticipantId(participantId);
    try {
      if (typeof syncPushSubscriptionParticipant === 'function') syncPushSubscriptionParticipant(calId || activeCalId, participantId);
    } catch (_) {}
  }), [activeCalId]);
  const openV2Lightbox = React.useCallback(payload => setActiveV2Lightbox(payload || null), []);
  const [selectedMoreItem, setSelectedMoreItem] = React.useState(null);
  const [isSideNavOpen, setIsSideNavOpen] = React.useState(false);
  const [isSideNavCollapsed, setIsSideNavCollapsed] = React.useState(false);
  // PC (>=1200px): the side-nav is always visible, so its own bottom section is where each tab's
  // "메뉴" content that used to live behind a mobile-only hamburger now lives instead. Every
  // per-tab screen component (ChatRoomView, SettlementSummaryModal, ChatGalleryModal, PlacesView,
  // MemoView, ContentView, HistoryView) registers its own named actions here via an
  // onRegisterMenuActions prop, since that state (search-open flags, upload/compose triggers,
  // etc.) is local to each of those components. A ref (not state) because the side-nav buttons
  // only need to call whatever's current when clicked; re-rendering the whole shell on every
  // registration (e.g. every chat message, which changes the closure) would be wasteful.
  const tabMenuActionsRef = React.useRef({});
  // Stable per-tab registrar functions (a fresh closure every render would make each screen's
  // registration effect re-run every render too, since its dependency array includes this prop).
  const menuActionRegistrarsRef = React.useRef({});
  const getMenuActionsRegistrar = (tabId) => {
    if (!menuActionRegistrarsRef.current[tabId]) {
      menuActionRegistrarsRef.current[tabId] = (actions) => {
        if (actions) tabMenuActionsRef.current[tabId] = actions;
        else delete tabMenuActionsRef.current[tabId];
      };
    }
    return menuActionRegistrarsRef.current[tabId];
  };
  // Which of the 4 real 더보기 modals (share/anniversaries/manual/app-settings) is open, if any -- local to
  // this shell (see buildRenewalMoreContext's doc comment for why this doesn't reuse
  // CalendarApp's own isShareOpen/isAnniversariesOpen/isGuideOpen state).
  const [openMoreModal, setOpenMoreModal] = React.useState(null);
  const searchQueryRef = React.useRef('');
  const searchCategoryRef = React.useRef(null);
  // Set only when DateModal's "+ 기념일 등록"/편집 opens the 기념일 설정 modal on top of (or after
  // closing) it, so that modal opens pre-filled the same way the old side-menu flow did.
  const [anniversaryOverride, setAnniversaryOverride] = React.useState(null);
  // Shared date detail modal (WP-05): both 캘린더 (grid/가까운 일정) and 정산 (date list) tabs open
  // the SAME DateModal instance from here instead of each owning its own -- CalendarApp's own
  // `selectedDate`/`isModalOpen` drive JSX this shell's early return never reaches, same reasoning
  // as `openMoreModal`.
  const [dateModalDate, setDateModalDate] = React.useState(null);
  const [dateModalTab, setDateModalTab] = React.useState(null);
  const [dateModalSearchFocus, setDateModalSearchFocus] = React.useState(null);
  // Firestore calendar records use `title`; a few legacy callers still provide `name`.
  // Prefer the canonical title so the renewal shell reflects the active calendar identity
  // (e.g. cw → 모아엘가) instead of silently falling back to the generic brand.
  const calendarName = calendar?.title || calendar?.name || null;
  const v2RecordsContext = {
    ...recordsContext,
    mediaProps: { ...recordsContext?.mediaProps, setActiveLightbox: openV2Lightbox },
    memoProps: {
      ...recordsContext?.memoProps,
      sharedMemo: homeFocusedMemo?._editOnHome ? (recordsContext?.memoProps?.sharedMemo || null) : (homeFocusedMemo || recordsContext?.memoProps?.sharedMemo || null),
      onDismissSharedMemo: () => {
        setHomeFocusedMemo(null);
        recordsContext?.memoProps?.onDismissSharedMemo?.();
      },
      setActiveLightbox: openV2Lightbox,
    },
    historyProps: { ...recordsContext?.historyProps, setActiveLightbox: openV2Lightbox },
  };
  const v2CalendarContext = {
    ...calendarContext,
    setActiveLightbox: openV2Lightbox,
    dateModalProps: { ...calendarContext?.dateModalProps, setActiveLightbox: openV2Lightbox },
  };
  const v2ChatContext = {
    ...chatContext,
    chatRoomProps: { ...chatContext?.chatRoomProps, setActiveLightbox: openV2Lightbox },
  };
  const v2MoreContext = {
    ...moreContext,
    setActiveLightbox: openV2Lightbox,
    modalProps: {
      ...moreContext?.modalProps,
      anniversaries: { ...moreContext?.modalProps?.anniversaries, setActiveLightbox: openV2Lightbox },
    },
  };
  const V2Lightbox = bindUiComponentAliases(React).Lightbox;

  // Schedule/anniversary notifications use ?date=YYYY-MM-DD. CalendarApp's
  // legacy DateModal sits outside this shell's render path, so consume the
  // route here for both cold starts and notification clicks into an open tab.
  const handledNotificationDateRef = React.useRef('');
  React.useEffect(() => {
    let date;
    try { date = String(routeSearchParams(window.location).get('date') || '').trim(); } catch (_) { return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const dateObject = new Date(`${date}T12:00:00`);
    if (Number.isNaN(dateObject.getTime()) || dateObject.toISOString().slice(0, 10) !== date) return;
    const token = `${activeCalId || ''}:${window.location.pathname}:${window.location.search}`;
    if (handledNotificationDateRef.current === token) return;
    handledNotificationDateRef.current = token;
    setActiveTabState(DEFAULT_TAB);
    setRecordsSubTabState(DEFAULT_RECORDS_SUBTAB);
    setDateModalTab(null);
    setDateModalSearchFocus(null);
    setDateModalDate(date);
    if (typeof calendarContext?.setCurrentMonthAndSync === 'function') {
      calendarContext.setCurrentMonthAndSync(dateObject);
    }
  }, [activeCalId, routeRevision, calendarContext?.setCurrentMonthAndSync]);

  // A new-poll notification has no list page in the V2 information architecture.
  // Open the existing poll detail modal for precisely that poll instead of merely
  // landing the user on the calendar home with no indication of what changed.
  const [notificationPoll, setNotificationPoll] = React.useState(null);
  const handledNotificationPollRef = React.useRef('');
  React.useEffect(() => {
    let pollId = '';
    try { pollId = String(routeSearchParams(window.location).get('poll') || '').trim(); } catch (_) { return undefined; }
    if (!pollId) return undefined;
    const poll = (calendarContext?.calendar?.polls || []).find(item => String(item?.id || '') === pollId);
    if (!poll) return undefined;
    const token = `${activeCalId || ''}:${window.location.pathname}:${window.location.search}`;
    if (handledNotificationPollRef.current === token) return undefined;
    let cancelled = false;
    Promise.resolve(window.__gatherLoadEventUi?.())
      .then(() => {
        if (cancelled) return;
        handledNotificationPollRef.current = token;
        setActiveTabState(DEFAULT_TAB);
        setRecordsSubTabState(DEFAULT_RECORDS_SUBTAB);
        setNotificationPoll(poll);
      })
      .catch(error => {
        console.error('Notification poll modal load failed:', error);
        if (!cancelled) showToast?.('투표 상세를 불러오지 못했습니다. 다시 시도해 주세요.', 'error');
      });
    return () => { cancelled = true; };
  }, [activeCalId, routeRevision, calendarContext?.calendar?.polls, showToast]);
  let notificationSettlementId = null;
  if (activeTab === 'settlement') {
    try { notificationSettlementId = String(routeSearchParams(window.location).get('settlement') || '').trim() || null; } catch (_) { /* ignore */ }
  }

  // Lightbox 출처 jumps. The lightbox props used to be CalendarApp's own handleJumpTo* helpers,
  // which switch CalendarApp's legacy `activeView` / open its legacy DateModal -- state this shell
  // never renders -- so tapping 출처 only closed the lightbox. These route through this shell's
  // own tab + shared DateModal state instead, then focus (scroll + shake) the target once the
  // destination has mounted it.
  const liveJumpRef = React.useRef({});
  liveJumpRef.current = {
    chatRoomProps: chatContext?.chatRoomProps || {},
    focusChatMessage: moreContext?.focusChatMessage,
    memos: recordsContext?.memoProps?.memos || [],
    showToast: v2RecordsContext.showToast,
  };
  const shakeElement = (el) => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('chat-search-focused-bubble');
    const innerBubble = el.querySelector('.v2-bubble-surface, .v2-memo-card-contract') || el;
    innerBubble.classList.remove('chat-search-focused-bubble');
    void el.offsetWidth;
    el.classList.add('chat-search-focused-bubble');
    if (innerBubble !== el) innerBubble.classList.add('chat-search-focused-bubble');
    setTimeout(() => {
      el.classList.remove('chat-search-focused-bubble');
      if (innerBubble !== el) innerBubble.classList.remove('chat-search-focused-bubble');
    }, 2200);
  };
  // Polls until `find()` returns an element (the destination tab mounts lazily), then shakes it.
  const focusWhenMounted = (find, { timeoutMs = 3000 } = {}) => new Promise(resolve => {
    const startedAt = Date.now();
    const tick = () => {
      const el = find();
      if (el) { shakeElement(el); resolve(true); return; }
      if (Date.now() - startedAt >= timeoutMs) { resolve(false); return; }
      setTimeout(tick, 120);
    };
    setTimeout(tick, 60);
  });
  // The lightbox closes itself with history.back() (it pushed an entry when it opened). That
  // popstate lands AFTER a synchronous jump and this shell re-reads the tab from the URL on
  // popstate -- so an immediate tab switch was undone and the viewer stayed on the gallery.
  // Navigate only once the lightbox's history entry has been popped.
  const afterLightboxHistorySettles = (navigate) => {
    if (!(window.history.state && window.history.state.__moyeoraLightbox)) { navigate(); return; }
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      window.removeEventListener('popstate', onPop);
      setTimeout(navigate, 0);
    };
    const onPop = () => run();
    window.addEventListener('popstate', onPop);
    setTimeout(run, 500);
  };
  // A jump to another tab leaves the shared DateModal behind (it renders over every tab), so a
  // jump that started inside it would land underneath it -- close it first.
  const closeSharedDateModal = () => {
    setDateModalDate(null);
    setDateModalTab(null);
    setDateModalSearchFocus(null);
  };
  const jumpToMeetingDateFromLightbox = (dateStr, initialTab = null) => {
    if (!dateStr) return;
    setActiveV2Lightbox(null);
    afterLightboxHistorySettles(() => {
      setActiveTab('calendar');
      setDateModalSearchFocus(null);
      setDateModalTab(initialTab || null);
      setDateModalDate(dateStr);
    });
  };
  const jumpToChatMessageFromLightbox = (messageId) => {
    if (!messageId) return;
    setActiveV2Lightbox(null);
    afterLightboxHistorySettles(() => { closeSharedDateModal(); startChatJump(messageId); });
  };
  const startChatJump = (messageId) => {
    onChangeView('chat');
    const tryFocus = () => {
      const focus = liveJumpRef.current.focusChatMessage;
      return typeof focus === 'function' && focus(messageId);
    };
    (async () => {
      // Wait for the chat tab to mount its bubbles; the message is usually in the live window.
      for (let waited = 0; waited < 3000; waited += 150) {
        if (tryFocus()) return;
        await new Promise(r => setTimeout(r, 150));
      }
      // Older than the loaded window: page back (like the legacy jump did) until it shows up.
      for (let i = 0; i < 40 && liveJumpRef.current.chatRoomProps.hasMoreOlderChat; i += 1) {
        const loadOlder = liveJumpRef.current.chatRoomProps.onLoadOlderChat;
        if (typeof loadOlder !== 'function') break;
        await Promise.resolve(loadOlder());
        await new Promise(r => setTimeout(r, 150));
        if (tryFocus()) return;
      }
      liveJumpRef.current.showToast?.('메시지를 찾을 수 없습니다.', 'error');
    })();
  };
  const jumpToMemoFromLightbox = (memoId) => {
    const id = typeof memoId === 'string' ? memoId : memoId?.id;
    if (!id) return;
    setActiveV2Lightbox(null);
    afterLightboxHistorySettles(() => {
      closeSharedDateModal();
      try { localStorage.setItem('gather_memo_focus_id', String(id)); } catch (_) { /* ignore */ }
      const memo = liveJumpRef.current.memos.find(m => m && m.id === id);
      if (memo) {
        onOpenMemoFromHome(memo);
      } else {
        // Not in the loaded page: the legacy helper fetches it by id into sharedMemo, which the
        // memo page shows (MemoScreen adds a focused memo outside the current page to the list).
        recordsContext?.memoProps?.onOpenMemo?.(id);
        setActiveTab('memo');
        const url = new URL(window.location.href);
        url.searchParams.set('memoFocus', id);
        window.history.replaceState(window.history.state, '', url);
        try { window.dispatchEvent(new CustomEvent('gather-memo-focus')); } catch (_) { /* ignore */ }
      }
      focusWhenMounted(() => [...document.querySelectorAll('[data-v2-memo-id], [data-memo-id]')]
        .find(el => el.getAttribute('data-v2-memo-id') === String(id) || el.getAttribute('data-memo-id') === String(id) || el.id === 'memo-' + String(id)), { timeoutMs: 5000 });
    });
  };
  const jumpToGalleryFromLightbox = (messageId, imageIndex, imageUrl) => {
    setActiveV2Lightbox(null);
    afterLightboxHistorySettles(() => { closeSharedDateModal(); focusGalleryPhoto(messageId, imageUrl); });
  };
  const focusGalleryPhoto = (messageId, imageUrl) => {
    navigateV2Destination('gallery', { push: true, setTab: setActiveTabState, setSub: setRecordsSubTabState });
    focusWhenMounted(() => {
      const byUrl = imageUrl
        ? [...document.querySelectorAll('[data-photo-url]')].find(el => el.getAttribute('data-photo-url') === String(imageUrl))
        : null;
      if (byUrl) return byUrl;
      return messageId ? document.querySelector(`[data-message-id="${String(messageId).replace(/"/g, '')}"]`) : null;
    });
  };

  // Shared by the 더보기 list AND any other pane (e.g. ChatPane's "앱 설정" entry) that needs to
  // open one of the 4 real 더보기 modals directly, without going through the 더보기 tab's own list.
  const openMoreModalById = (id) => {
    if (id === 'search') { openSearch(); return; }
    const trigger = {
      share: moreContext.onSelectShare, anniversaries: moreContext.onSelectAnniversaries,
      'app-settings': moreContext.onSelectAppSettings,
      'calendar-settings': moreContext.onSelectCalendarSettings,
      search: moreContext.onSelectSearch,
    }[id];
    if (!trigger) return;
    // A new top-level dialog from navigation replaces whatever dialogs are open (overlay-stack.js):
    // clean ones close, a dirty one keeps its "저장하지 않은 내용" confirm (cancel = stay put), and
    // their history markers are popped before the new dialog pushes its own.
    closeAllOverlays({
      onClosed: () => { Promise.resolve(trigger()).then(() => setOpenMoreModal(id)).catch(() => {}); },
    });
  };
  const handleAccountLogout = () => {
    setIsSideNavOpen(false);
    const runSignOut = () => {
      const baseUrl = window.GATHER_APP_UTILS?.getAppBaseUrl?.(window.location) || '';
      signOutToAuthGate(baseUrl).catch(() => {
        calendarContext?.showToast?.('로그아웃 중 문제가 생겼습니다. 다시 시도해 주세요.', 'error');
      });
    };
    if (typeof calendarContext?.showConfirmDialog === 'function') {
      calendarContext.showConfirmDialog('로그아웃', '현재 계정에서 로그아웃할까요?', runSignOut);
    } else {
      runSignOut();
    }
  };

  const handleSelectMoreItem = (id) => {
    setSelectedMoreItem(id);
    if (id === 'logout') { handleAccountLogout(); return; }
    if (id === 'admin') { moreContext.onOpenAdmin(); return; }
    if (!REAL_MORE_MODAL_IDS.includes(id)) return; // search: selection only for now
    if (id === 'anniversaries') setAnniversaryOverride(null); // opened from the 더보기 list itself, not a date's edit/add flow
    openMoreModalById(id);
  };

  // DateModal's "기념일 편집"/"+ 기념일 등록" buttons (WP-03) open the SAME 기념일 설정 modal the
  // 더보기 tab does, pre-filled with an edit id or a starting date -- exactly what the old
  // MainSideMenu-driven flow did, just routed through this shell's own openMoreModal state.
  const openAnniversariesWith = (override) => {
    setAnniversaryOverride(override);
    Promise.resolve(moreContext.onSelectAnniversaries()).then(() => setOpenMoreModal('anniversaries')).catch(() => {});
  };
  const onEditAnniversary = (ann) => {
    if (!ann?.id) return;
    openAnniversariesWith({ initialEditId: ann.id, initialDate: null });
  };
  const onAddAnniversaryForDate = (dateStr) => {
    if (!dateStr) return;
    openAnniversariesWith({ initialEditId: null, initialDate: dateStr });
  };
  // 기념일 제목(컨텐츠에서 등록한 축제·공연·스포츠·영화) -> 컨텐츠 페이지의 그 항목 상세 팝업.
  // 통합검색의 onOpenContent와 같은 약속(localStorage의 focus id/title/tab)을 쓰고, 날짜 팝업은
  // 닫는다. 이미 컨텐츠 페이지가 떠 있으면 'gather-content-focus' 이벤트로 바로 연다.
  const CULTURE_CATEGORY_TAB = { festival: 'festival', event: 'culture', sports: 'sports', movie: 'movies' };
  const onFocusCultureSource = (ann) => {
    const tab = CULTURE_CATEGORY_TAB[ann?.category] || 'festival';
    try {
      const id = ann?.cultureSourceId || ann?.id;
      if (id) localStorage.setItem('gather_content_focus_item_id', String(id));
      else localStorage.removeItem('gather_content_focus_item_id');
      if (ann?.title) localStorage.setItem('gather_content_focus_title', String(ann.title));
      localStorage.setItem('gather_content_tab', tab);
    } catch (_) { /* ignore */ }
    setDateModalDate(null);
    navigateV2Destination('content', {
      push: true,
      setTab: setActiveTabState,
      setSub: setRecordsSubTabState,
    });
    try { window.dispatchEvent(new CustomEvent('gather-content-focus')); } catch (_) { /* ignore */ }
  };

  // ChatRoomView's internal side menu (ChatSideMenu) calls this the same way app-main.js's own
  // `changeView` did to jump between the old top-level views -- those views are now tabs/subtabs
  // in this shell, so this just maps the old view id to the equivalent tab/subtab instead of
  // reimplementing navigation. `onBack`/`onOpenGallery` (ChatPane) reuse this same mapping.
  const onChangeView = (view) => {
    const dest = resolveV2Destination(view);
    // Atomic history write: never push records hub then sub as two entries.
    if (dest.tab === 'records') {
      if (activeTab === 'records' && dest.sub && dest.sub === recordsSubTab) return;
      navigateV2Destination(view, {
        push: true,
        setTab: setActiveTabState,
        setSub: setRecordsSubTabState,
      });
      return;
    }
    setActiveTab(dest.tab);
  };
  const onOpenAppSettings = () => openMoreModalById('app-settings');

  // AdminModal (캘린더 설정)'s date/chat-message/image navigation: composed here, not in
  // `buildRenewalMoreContext`, because switching to the 대화 tab (`onChangeView`) and opening a
  // date's detail are shell-navigation concepts that context builder has no access to. Reuses the
  // exact same lightbox-entry-building logic app-main.js's own AdminModal call site uses
  // (moreContext.chatMessages/setActiveLightbox/focusChatMessage are plain pass-through of those
  // same CalendarApp values) -- only "which tab is active" is new, same approach WP-08's
  // GlobalSearchModal wiring uses for the identical prop pair.
  //
  // `calendarSettingsDateModalDate` is its own small local instance (like PlacesPane's) rather
  // than a shared one: WP-07's date-modal lift (#617) isn't merged yet, so this avoids an
  // inter-PR ordering dependency; a later cleanup can fold it into the shared instance once that
  // lands.
  const findMessageAcrossPools = (messageId) => {
    if (!messageId) return null;
    const pools = [
      calendarContext?.displayChatMessages,
      recordsContext?.mediaProps?.chatMessages,
      chatContext?.chatRoomProps?.chatMessages,
      moreContext?.chatMessages,
    ];
    for (const pool of pools) {
      if (!Array.isArray(pool)) continue;
      const found = pool.find(m => m && m.id === messageId);
      if (found) return found;
    }
    return null;
  };
  const [calendarSettingsDateModalDate, setCalendarSettingsDateModalDate] = React.useState(null);
  const calendarSettingsExtra = {
    onSelectDate: (d) => setCalendarSettingsDateModalDate(d),
    onOpenChatMessage: (messageId) => {
      startChatJump(messageId);
    },
    onOpenImage: (messageId, imageIndex, directMediaUrl = '') => {
      startChatJump(messageId);
      setTimeout(() => {
        const msg = findMessageAcrossPools(messageId);
        if (!msg) return;
        const directEntry = getMessageDirectMediaEntry(msg);
        const entries = directMediaUrl && directEntry ? [directEntry] : getMessageImageEntries(msg);
        openV2Lightbox({
          urls: entries.map(e => e.full),
          meta: entries.map(e => ({ timestamp: msg.timestamp, messageId: msg.id, imageIndex: e.imageIndex, thumb: e.thumb, tags: e.tags, directMediaUrl: e.directMediaUrl, source: e.source, uploadSource: e.uploadSource, assetKey: e.assetKey, mediaKey: e.mediaKey, refKey: e.refKey })),
          index: directMediaUrl ? 0 : imageIndex,
        });
      }, 350);
    },
  };

  // GlobalSearchModal's date/chat-message/image navigation (WP-08): composed here, not in
  // `buildRenewalMoreContext`, because switching to the 대화 tab (`onChangeView`) and opening a
  // date's detail are shell-navigation concepts that context builder has no access to. Reuses
  // the exact same lightbox-entry-building logic app-main.js's own AdminModal/GlobalSearchModal
  // call sites use (moreContext.chatMessages/setActiveLightbox/focusChatMessage are plain
  // pass-through of those same CalendarApp values) -- only the "which tab is active" part is new.
  //
  // `moreDateModalDate` is its own small local instance (like PlacesPane's) rather than a shared
  // one: WP-07's date-modal lift (#617) isn't merged yet, so this avoids an inter-PR ordering
  // dependency; a later cleanup can fold it into the shared instance once that lands.
  const [moreDateModalDate, setMoreDateModalDate] = React.useState(null);
  const onOpenChatMessageFromMore = (messageId) => {
    startChatJump(messageId);
  };
  const onOpenImageFromMore = (messageId, imageIndex, directMediaUrl = '') => {
    startChatJump(messageId);
    setTimeout(() => {
      const msg = findMessageAcrossPools(messageId);
      if (!msg) return;
      const directEntry = getMessageDirectMediaEntry(msg);
      const entries = directMediaUrl && directEntry ? [directEntry] : getMessageImageEntries(msg);
      openV2Lightbox({
        urls: entries.map(e => e.full),
        meta: entries.map(e => ({ timestamp: msg.timestamp, messageId: msg.id, imageIndex: e.imageIndex, thumb: e.thumb, tags: e.tags, directMediaUrl: e.directMediaUrl, source: e.source, uploadSource: e.uploadSource, assetKey: e.assetKey, mediaKey: e.mediaKey, refKey: e.refKey })),
        index: directMediaUrl ? 0 : imageIndex,
      });
    }, 350);
  };
  const searchExtra = {
    onOpenMemo: (memoId) => {
      const id = typeof memoId === 'string' ? memoId : memoId?.id;
      try {
        if (id) localStorage.setItem('gather_memo_focus_id', String(id));
      } catch (_) { /* ignore */ }
      const list = recordsContext?.memoProps?.memos || [];
      const memo = id ? list.find(m => m.id === id) : null;
      if (memo) {
        setHomeFocusedMemo(memo);
        if (typeof recordsContext?.memoProps?.onFocusMemo === 'function') recordsContext.memoProps.onFocusMemo(memo);
      } else if (id && typeof recordsContext?.memoProps?.onOpenMemo === 'function') {
        // app-main's handleJumpToMemo fetches the memo, switches to 메모 and pushes its own history
        // entry. Pushing ours too left two 메모 entries, so Back from the memo needed two presses
        // to get back to 통합검색 -- only sync the shell tab here.
        recordsContext.memoProps.onOpenMemo(id);
        setActiveTabState('memo');
        return;
      }
      onChangeView('memo');
      try { window.dispatchEvent(new CustomEvent('gather-memo-focus')); } catch (_) { /* ignore */ }
    },
    onSelectDate: (d, focus) => {
      // From 통합검색 the date sheet opens over the search page (it has its own Back marker), so
      // Back / X returns to the results instead of jumping to 캘린더.
      if (activeTab !== 'search') onChangeView('calendar');
      setDateModalTab(focus?.tab || null);
      setDateModalSearchFocus(focus || null);
      setDateModalDate(d);
    },
    onOpenChatMessage: onOpenChatMessageFromMore,
    onOpenImage: onOpenImageFromMore,
    onOpenPlaces: (placeId) => {
      try {
        if (placeId) localStorage.setItem('gather_places_focus_id', String(placeId));
      } catch (_) { /* ignore */ }
      if (placeId && typeof recordsContext?.placesProps?.setPlacesInitialFocusId === 'function') {
        recordsContext.placesProps.setPlacesInitialFocusId(placeId);
      }
      onChangeView('places');
      try { window.dispatchEvent(new CustomEvent('gather-places-focus')); } catch (_) { /* ignore */ }
    },
    onOpenContent: (item) => {
      const tab = item?.contentTab || 'festival';
      try {
        if (item?.id) localStorage.setItem('gather_content_focus_item_id', String(item.id));
        if (item?.title) localStorage.setItem('gather_content_focus_title', String(item.title));
        localStorage.setItem('gather_content_tab', tab);
        if (item && (item.id || item.title)) {
          localStorage.setItem('gather_content_focus_fallback', JSON.stringify(item));
        }
      } catch (_) { /* ignore */ }
      onChangeView('content');
      try { window.dispatchEvent(new CustomEvent('gather-content-focus')); } catch (_) { /* ignore */ }
    },
  };

  // Correct an invalid/stale ?tab=/?sub= on first mount without adding a history entry, then
  // listen for the back/forward buttons for the rest of this shell's lifetime.
  React.useEffect(() => {
    // If history/bookmark left us on the records hub overview, replace it with calendar
    // so Back from gallery/archive never resurfaces "모아엘가 기록".
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'records') {
        const sub = params.get('sub');
        if (!sub || sub === 'all') {
          setActiveTabState(DEFAULT_TAB);
          setRecordsSubTabState(DEFAULT_RECORDS_SUBTAB);
          writeLocationState(DEFAULT_TAB, DEFAULT_RECORDS_SUBTAB, { push: false });
        } else {
          writeLocationState(activeTab, recordsSubTab, { push: false });
        }
      } else if (needsSearchColdStartSeed(activeTab, window.history.state)) {
        // Booted straight onto 통합검색 (bookmark / PWA restore): put 캘린더 underneath and push
        // search as our own marked entry, so Back closes search instead of leaving the site.
        writeLocationState(DEFAULT_TAB, DEFAULT_RECORDS_SUBTAB, { push: false });
        writeLocationState('search', DEFAULT_RECORDS_SUBTAB, { push: true, state: withSearchMarker(window.history.state) });
      } else {
        writeLocationState(activeTab, recordsSubTab, { push: false });
      }
    } catch (_) {
      writeLocationState(activeTab, recordsSubTab, { push: false });
    }
    const onPopState = () => {
      const nextTab = readTabFromLocation();
      const nextSub = readRecordsSubTabFromLocation();
      // Popping onto the hub (legacy history entries) → snap to calendar via replace.
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('tab') === 'records') {
          const sub = params.get('sub');
          if (!sub || sub === 'all') {
            setActiveTabState(DEFAULT_TAB);
            setRecordsSubTabState(DEFAULT_RECORDS_SUBTAB);
            writeLocationState(DEFAULT_TAB, DEFAULT_RECORDS_SUBTAB, { push: false });
            return;
          }
        }
      } catch (_) { /* ignore */ }
      setActiveTabState(nextTab);
      setRecordsSubTabState(nextSub);
      setRouteRevision(value => value + 1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []); // mount-only: reads the initial URL once and wires the one popstate listener

  const setActiveTab = (tabId) => {
    if (tabId === activeTab) return;
    const nextSub = tabId === 'records' ? recordsSubTab : DEFAULT_RECORDS_SUBTAB;
    writeLocationState(tabId, nextSub, tabId === 'search'
      ? { push: true, state: withSearchMarker(window.history.state) }
      : { push: true });
    setActiveTabState(tabId);
  };

  // 통합검색 (search-history.js). Opening closes any stacked dialogs first (same rule as a new
  // top-level dialog) and starts with an empty query; Back from a result that navigated to another
  // tab returns here with the last query restored (searchQueryRef).
  const openSearch = () => {
    setIsSideNavOpen(false);
    if (activeTab === 'search') return;
    closeAllOverlays({
      onClosed: () => {
        searchQueryRef.current = '';
        searchCategoryRef.current = null;
        setActiveTab('search');
      },
    });
  };
  const closeSearch = () => {
    if (activeTab !== 'search') return;
    if (planSearchClose(window.history.state) === 'back') {
      try { window.history.back(); return; } catch (_) { /* fall through to replace */ }
    }
    writeLocationState(DEFAULT_TAB, DEFAULT_RECORDS_SUBTAB, { push: false });
    setActiveTabState(DEFAULT_TAB);
  };

  const setRecordsSubTab = (subTabId) => {
    if (subTabId === recordsSubTab) return;
    writeLocationState('records', subTabId, { push: true });
    setRecordsSubTabState(subTabId);
  };

  const onOpenMemoFromHome = (memo) => {
    if (memo?.id) {
      setHomeFocusedMemo(memo);
      try { localStorage.setItem('gather_memo_focus_id', String(memo.id)); } catch (_) { /* ignore */ }
    }
    setActiveTab('memo');
    if (memo?.id) {
      const url = new URL(window.location.href);
      url.searchParams.set('memoFocus', memo.id);
      window.history.replaceState(window.history.state, '', url);
      try { window.dispatchEvent(new CustomEvent('gather-memo-focus')); } catch (_) { /* ignore */ }
    }
  };

  const selectSideItem = (id) => {
    setIsSideNavOpen(false);
    const dest = resolveV2Destination(id);
    if (dest.tab === 'records') {
      if (activeTab === 'records' && dest.sub && dest.sub === recordsSubTab) return;
      navigateV2Destination(id, {
        push: true,
        setTab: setActiveTabState,
        setSub: setRecordsSubTabState,
      });
      return;
    }
    setActiveTab(dest.tab);
  };
  const isSideItemActive = (id) => {
    const dest = resolveV2Destination(id);
    if (dest.tab === 'records') return activeTab === 'records' && dest.sub === recordsSubTab;
    return id === activeTab || dest.tab === activeTab;
  };

  const allChat = (Array.isArray(calendarContext?.displayChatMessages) && calendarContext.displayChatMessages.length > 0)
    ? calendarContext.displayChatMessages
    : (recordsContext?.mediaProps?.chatMessages || []);
  const sideMeetingPhotoMessageIds = React.useMemo(
    () => getMeetingOwnedPhotoMessageIds(calendarContext?.calendar || calendar),
    [calendarContext?.calendar, calendar]
  );
  // Match HomeActivitySummary and ChatRoomView's exact visibleChatMessages filter so the side-nav
  // personal badge and the home chat card always resolve to the exact same latest chat message.
  const visibleChat = React.useMemo(
    () => allChat.filter(msg => isChatRenderableMessage(msg, sideMeetingPhotoMessageIds)),
    [allChat, sideMeetingPhotoMessageIds]
  );
  const recentChat = React.useMemo(() => latestRows(visibleChat), [visibleChat]);
  const lastChatMsg = recentChat[0];
  const participants = Array.isArray(calendarContext?.calendar?.participants) && calendarContext.calendar.participants.length > 0
    ? calendarContext.calendar.participants
    : (Array.isArray(calendar?.participants) ? calendar.participants : []);
  const lastChatAuthorInfo = lastChatMsg ? authorFor(lastChatMsg, participants) : { name: '', color: '' };
  const lastChatAuthor = lastChatAuthorInfo.name;
  const memoRows = recordsContext?.memoProps?.memos || [];
  const placeRows = recordsContext?.placesProps?.calendar?.places || [];
  const lastMemo = React.useMemo(() => latestRows(memoRows)[0], [memoRows]);
  const lastPlace = React.useMemo(() => latestRows(placeRows)[0], [placeRows]);
  const lastPhoto = recordsContext?.mediaProps?.indexedPhotos?.[0];
  const shortDate = value => { const ms = timestampMs(value); return ms ? new Date(ms).toLocaleDateString('ko-KR', { month: '2-digit', day: '2-digit' }).replace(/\. /g, '.').replace(/\.$/, '') : ''; };
  // Same 잔액 source as default-shell side menu / settlement summary (공금 running balance).
  const settlementBalanceBadge = calendar
    ? formatBalanceBadge(calculateSettlementBalance(calendar))
    : null;
  const nextConfirmedMeeting = getNextConfirmedMeeting(calendar, new Date(sideNavDayStamp));
  const calendarDdayBadge = nextConfirmedMeeting ? formatDDayLabel(nextConfirmedMeeting.date) : '';
  const sideMeta = { chat: lastChatAuthor, memo: lastMemo?.title || '', places: lastPlace?.alias || lastPlace?.name || '', gallery: shortDate(lastPhoto?.timestamp), settlement: settlementBalanceBadge?.text || '' };
  const chatAuthorPart = participants.find(p => p && (p.id === lastChatMsg?.participantId || p.id === lastChatMsg?.authorId || p.name === lastChatAuthor));
  const chatPillColor = chatAuthorPart?.color || lastChatAuthorInfo.color || '#EF4444';

  const hasFullScreen = activeTab === 'chat' || activeTab === 'settlement' || activeTab === 'memo' || activeTab === 'places' || activeTab === 'search';
  const cleanCalBadge = (value) => String(value || '')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D]/gu, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const activeCalendarLabel = cleanCalBadge(calendarName) || "Let's Calendar";

  // Per-tab side-nav submenu content (see the `is-tab-menu` group inside `bentoSideNav` below).
  // 캘린더's three items are static (openMoreModalById covers them directly); every other tab's
  // items dispatch through tabMenuActionsRef, keyed by `action`, since that tab's own screen
  // component registers the actual handler (search toggle, upload trigger, etc.) itself.
  // Gray side-nav submenu is gone on every tab (PC rail and mobile drawer).
  // Those actions live on each page header. Calendar settings / 기념일 / 매뉴얼 stay in 더보기.
  const TAB_MENU_ITEM_CONFIGS = {
    calendar: [],
    chat: [],
    settlement: [],
    gallery: [],
    places: [],
    memo: [],
    content: [],
    archive: [],
  };

  const bentoSideNav = React.createElement(React.Fragment, null,
    React.createElement('div', { className: bentoClass('side-nav-head') },
      React.createElement('button', {
        type: 'button',
        className: bentoClass('side-nav-brand'),
        'aria-label': '캘린더 홈으로 이동',
        onClick: () => selectSideItem('calendar'),
      },
        React.createElement('span', {
          className: bentoClass('side-nav-brand-icon'),
          'aria-hidden': 'true',
        }, React.createElement(TabIcon, { id: 'calendar' })),
        React.createElement('span', { className: bentoClass('side-nav-brand-text'), title: activeCalendarLabel }, activeCalendarLabel)
      ),
      // 지금 이 기기에서 쓰는 참여자 (core/current-participant.js). Tap to switch; chat, memo,
      // comments and likes all follow.
      (() => {
        // A pick made on this device wins; otherwise the participant the chat is already using
        // (the chat picks one on its own), so the badge always says who this device is.
        const badgeId = chosenParticipantId || chatContext?.chatRoomProps?.chatParticipantId || '';
        const current = badgeId
          ? participants.find(p => p && p.id === badgeId && !p.deletedAt && !p.removedAt)
          : null;
        if (!current) return null;
        return React.createElement('button', {
          type: 'button',
          className: bentoClass('side-nav-cal-badge side-nav-participant-badge'),
          style: { '--participant-color': current?.color || '#94A3B8' },
          title: `${current.name} (눌러서 참여자 바꾸기)`,
          'aria-label': `지금 참여자 ${current.name}, 눌러서 바꾸기`,
          onClick: () => setIsParticipantPickerOpen(true),
        }, shortParticipantName(current.name));
      })(),
      React.createElement('button', { type: 'button', className: bentoClass('side-nav-close-btn'), 'aria-label': '메뉴 닫기', onClick: () => setIsSideNavOpen(false) },
        React.createElement(TabIcon, { id: 'x' })
      )
    ),
    React.createElement('button', {
      type: 'button',
      className: bentoClass('side-nav-global-search'),
      'aria-label': '통합검색',
      onClick: openSearch,
    },
      React.createElement('span', { className: bentoClass('side-nav-global-search-icon'), 'aria-hidden': 'true' }, React.createElement(TabIcon, { id: 'search', size: 20 })),
      React.createElement('span', { className: bentoClass('side-nav-global-search-label') }, '통합검색')
    ),
    React.createElement('div', { className: bentoClass('side-nav-group renewal-shell-side-nav-group is-main') },
      BENTO_MAIN_ITEMS.map(item => {
        const active = isSideItemActive(item.id);
        const metaVal = item.id === 'chat' ? shortParticipantName(sideMeta[item.id]) : sideMeta[item.id];
        // Gallery, places and memo are destinations, not compact status widgets.  Their
        // trailing date/title/place labels made the navigation rail uneven and could collide
        // with the menu title. Keep only the intentional live status for chat, settlement,
        // and the nearest future confirmed meeting on the calendar item.
        const showMeta = item.id === 'calendar'
          ? Boolean(calendarDdayBadge)
          : item.id === 'chat' || item.id === 'settlement';
        return React.createElement('button', {
          key: item.id,
          type: 'button',
          className: bentoClass(`side-nav-item renewal-shell-side-nav-item ${active ? 'is-active' : ''}`.trim()),
          title: item.label,
          onClick: () => selectSideItem(item.id)
        },
          React.createElement('span', { className: bentoClass('side-nav-item-icon renewal-shell-nav-icon') }, React.createElement(TabIcon, { id: item.icon, active })),
          React.createElement('span', { className: bentoClass('side-nav-item-title renewal-shell-nav-label') }, item.label),
          showMeta && (
            item.id === 'calendar'
              ? React.createElement('span', {
                  className: bentoClass('side-nav-item-meta side-nav-calendar-dday-badge'),
                  title: formatConfirmedMeetingLabel(nextConfirmedMeeting.date),
                  'aria-label': `가장 가까운 모임확정 ${calendarDdayBadge}`,
                }, calendarDdayBadge)
              : metaVal && (item.isPill
              ? React.createElement('span', {
                  className: bentoClass('side-nav-item-meta chat-dot'),
                  style: {
                    width: '6px',
                    height: '6px',
                    minWidth: '6px',
                    minHeight: '6px',
                    borderRadius: '50%',
                    backgroundColor: chatPillColor,
                    padding: 0,
                    margin: 0,
                    marginLeft: 'auto',
                    flexShrink: 0,
                    display: 'inline-block',
                  },
                  title: lastChatAuthor,
                  'aria-label': lastChatAuthor,
                })
              : React.createElement('span', {
                  className: bentoClass(
                    item.id === 'settlement'
                      ? 'side-nav-item-meta side-nav-date-chip renewal-shell-side-nav-meta'
                      : 'side-nav-item-meta renewal-shell-side-nav-meta'
                  ),
                  style: item.id === 'settlement'
                    ? { color: settlementBalanceBadge?.bgColor || '#EF4444', fontWeight: 700 }
                    : undefined,
                }, metaVal))
          )
        );
      })
    ),
    React.createElement('div', { className: bentoClass('side-nav-group renewal-shell-side-nav-group is-sub') },
      BENTO_SUB_ITEMS.map(item => {
        const active = isSideItemActive(item.id);
        return React.createElement('button', {
          key: item.id,
          type: 'button',
          className: bentoClass(`side-nav-item renewal-shell-side-nav-item ${active ? 'is-active' : ''}`.trim()),
          title: item.label,
          onClick: () => selectSideItem(item.id)
        },
          React.createElement('span', { className: bentoClass('side-nav-item-icon renewal-shell-nav-icon') }, React.createElement(TabIcon, { id: item.icon, active })),
          React.createElement('span', { className: bentoClass('side-nav-item-title renewal-shell-nav-label') }, item.label)
        );
      })
    ),
    // Side-nav extra menu (chat 공지사항, gallery uploads, places register, …). Visible on the
    // PC rail (>=1200px) and inside the mobile drawer (.bp-is-open). Each screen registers
    // actions via onRegisterMenuActions; calendar items open 더보기 modals directly.
    (() => {
      const groupKey = activeTab === 'records'
        ? (recordsSubTab === 'media' ? 'gallery' : recordsSubTab === 'archive' ? 'archive' : recordsSubTab === 'content' ? 'content' : null)
        : activeTab;
      const items = TAB_MENU_ITEM_CONFIGS[groupKey];
      // memo/archive register no quick actions (empty array, not missing) -- render nothing
      // rather than an empty bordered/backgrounded group with zero rows inside it.
      if (!items || !items.length) return null;
      return React.createElement('div', { className: bentoClass('side-nav-group renewal-shell-side-nav-group is-tab-menu') },
        items.map(item => React.createElement('button', {
          key: item.key,
          type: 'button',
          className: bentoClass('side-nav-item renewal-shell-side-nav-quick-item'),
          title: item.label,
          onClick: () => {
            setIsSideNavOpen(false);
            if (typeof item.onClick === 'function') item.onClick();
            else tabMenuActionsRef.current[groupKey]?.[item.action]?.();
          },
        },
          React.createElement('span', { className: bentoClass('side-nav-item-icon') }, React.createElement(TabIcon, { id: item.icon })),
          React.createElement('span', { className: bentoClass('side-nav-item-title') }, item.label)
        ))
      );
    })(),
    React.createElement('div', { className: bentoClass('side-nav-footer renewal-shell-side-nav-footer') },
      React.createElement('button', { type: 'button', className: bentoClass('side-nav-item renewal-shell-side-nav-quick-item'), title: '공유', onClick: () => openMoreModalById('share') },
        React.createElement('span', { className: bentoClass('side-nav-item-icon') }, React.createElement(TabIcon, { id: 'share' })),
        React.createElement('span', { className: bentoClass('side-nav-item-title') }, '공유')
      ),
      React.createElement('button', { type: 'button', className: bentoClass('side-nav-item renewal-shell-side-nav-quick-item'), title: '설정', onClick: () => openMoreModalById('app-settings') },
        React.createElement('span', { className: bentoClass('side-nav-item-icon') }, React.createElement(TabIcon, { id: 'settings' })),
        React.createElement('span', { className: bentoClass('side-nav-item-title') }, '설정')
      ),
      React.createElement('button', { type: 'button', className: bentoClass('side-nav-item renewal-shell-side-nav-quick-item'), title: '로그아웃', onClick: handleAccountLogout },
        React.createElement('span', { className: bentoClass('side-nav-item-icon') }, React.createElement(TabIcon, { id: 'logout' })),
        React.createElement('span', { className: bentoClass('side-nav-item-title') }, '로그아웃')
      ),
      React.createElement('button', { type: 'button', className: bentoClass('side-nav-collapse-btn renewal-shell-side-collapse'), title: isSideNavCollapsed ? '메뉴 펼치기' : '메뉴 접기', 'aria-label': isSideNavCollapsed ? '메뉴 펼치기' : '메뉴 접기', onClick: () => {
        // Phone/tablet keeps the expanded PC rail as an overlay. 접기 dismisses
        // that drawer. Desktop still collapses the persistent rail to icons.
        if (window.matchMedia('(max-width: 1199px)').matches) {
          setIsSideNavOpen(false);
          return;
        }
        setIsSideNavCollapsed(v => !v);
      } },
        React.createElement(TabIcon, { id: isSideNavCollapsed ? 'chevronRight' : 'chevronLeft' }),
        React.createElement('span', { className: bentoClass('side-nav-collapse-label') }, isSideNavCollapsed ? '펼치기' : '접기')
      )
    )
  );

  return React.createElement(React.Fragment, null,

    React.createElement('div', { className: `renewal-shell v2-design ${hasFullScreen ? 'v2-has-detail' : ''} ${isSideNavCollapsed ? 'is-side-collapsed' : ''}`.trim() },
      React.createElement('button', { type: 'button', className: bentoClass(`side-nav-backdrop ${isSideNavOpen ? 'is-open' : ''}`), onClick: () => setIsSideNavOpen(false), 'aria-label': '메뉴 닫기' }),
      React.createElement('nav', { className: bentoClass(`side-nav ${isSideNavOpen ? 'is-open' : ''} ${isSideNavCollapsed ? 'is-collapsed' : ''}`), 'aria-label': '주 메뉴' }, bentoSideNav),
      React.createElement('main', { className: activeTab === 'calendar' ? 'bp-app-shell is-bento-home' : `renewal-shell-main v2-destination ${hasFullScreen ? `v2-${activeTab}` : (activeTab === 'records' ? `is-records v2-records-${recordsSubTab}` : `is-${activeTab}`)}` },

        activeTab === 'calendar'
          ? React.createElement(CalendarPane, { calendarContext: v2CalendarContext, recordsContext: v2RecordsContext, onOpenDate: (d, tab) => { setDateModalTab(['meeting', 'participant', 'settlement'].includes(tab) ? tab : null); setDateModalDate(d); }, onChangeView, onOpenChatMessage: startChatJump, onOpenMemo: memo => { if (memo?.id) setHomeFocusedMemo({ ...memo, _editOnHome: true }); }, onOpenGalleryAnalysis: () => { setInitialGalleryTab('analysis'); onChangeView('gallery'); }, calendarName, onOpenCalendarSettings: () => openMoreModalById('calendar-settings'), onOpenAnniversaries: () => openMoreModalById('anniversaries'), onOpenSideNav: () => setIsSideNavOpen(true), settlementBalanceBadge })
          : activeTab === 'search'
          ? React.createElement(SearchPage, { modalProps: moreContext.modalProps.search, searchExtra, onClose: closeSearch, initialQuery: searchQueryRef.current, initialCategory: searchCategoryRef.current, onCategoryChange: (key) => { searchCategoryRef.current = key || null; }, onQueryChange: (q) => { searchQueryRef.current = q || ''; } })
          : activeTab === 'chat'
          ? React.createElement(ChatPane, { chatContext: v2ChatContext, onChangeView, onOpenAppSettings, onOpenSideNav: () => setIsSideNavOpen(true), onRegisterMenuActions: getMenuActionsRegistrar('chat') })
          : activeTab === 'memo'
          ? React.createElement(MemoPane, { recordsContext: v2RecordsContext, onChangeView, onOpenAppSettings, onOpenSideNav: () => setIsSideNavOpen(true), onRegisterMenuActions: getMenuActionsRegistrar('memo') })
          : activeTab === 'places'
          ? React.createElement(PlacesPane, { recordsContext: v2RecordsContext, calendarContext: v2CalendarContext, onChangeView, onOpenAppSettings, onOpenSideNav: () => setIsSideNavOpen(true), onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource, onRegisterMenuActions: getMenuActionsRegistrar('places') })
          : activeTab === 'settlement'
          ? React.createElement(SettlementPane, { settlementContext, onChangeView, onOpenAppSettings, onOpenDate: setDateModalDate, onOpenSideNav: () => setIsSideNavOpen(true), onRegisterMenuActions: getMenuActionsRegistrar('settlement'), focusSettlementId: notificationSettlementId })
          : activeTab === 'records'
          ? React.createElement(RecordsPane, { subTab: recordsSubTab, onSelectSubTab: setRecordsSubTab, calendarName, recordsContext: v2RecordsContext, calendarContext: v2CalendarContext, onChangeView, onOpenAppSettings, onOpenSideNav: () => setIsSideNavOpen(true), onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource, onRegisterMenuActions: getMenuActionsRegistrar(recordsSubTab === 'media' ? 'gallery' : recordsSubTab === 'archive' ? 'archive' : recordsSubTab), initialGalleryTab, onInitialGalleryTabConsumed: () => setInitialGalleryTab('photos') })
          : activeTab === 'more'
          ? React.createElement(MorePane, { calendarName, selectedItem: selectedMoreItem, onSelectItem: handleSelectMoreItem, onOpenSideNav: () => setIsSideNavOpen(true) })
          : null,

        dateModalDate && React.createElement(SharedDateModal, {
          calendarContext: v2CalendarContext, dateModalDate, initialTab: activeTab === 'settlement' ? 'settlement' : dateModalTab,
          searchFocus: dateModalSearchFocus,
          onClose: () => { setDateModalDate(null); setDateModalTab(null); setDateModalSearchFocus(null); },
          onSelectDate: (d) => { setDateModalTab(null); setDateModalSearchFocus(null); setDateModalDate(d); },
          onEditAnniversary, onAddAnniversaryForDate, onFocusCultureSource,
        })
      ),
      React.createElement(MobileBottomNav, {
        activeTab,
        isSideNavOpen,
        chatSender: lastChatMsg ? { color: chatPillColor, name: lastChatAuthor } : null,
        onSelectTab: (tabId) => {
          if (tabId === 'more') {
            setIsSideNavOpen(prev => !prev);
          } else {
            setIsSideNavOpen(false);
            selectSideItem(tabId);
          }
        },
      })
    ),
    React.createElement(MoreModalsHost, {
      openModal: openMoreModal, onClose: () => setOpenMoreModal(null),
      modalProps: v2MoreContext.modalProps, anniversaryOverride, calendarSettingsExtra, searchExtra,
    }),
    notificationPoll && bindUiComponentAliases(React).PollModal && React.createElement(bindUiComponentAliases(React).PollModal, {
      calendar: v2CalendarContext.calendar,
      poll: notificationPoll,
      onSave: v2CalendarContext.pollModalProps?.onSave,
      onClose: () => setNotificationPoll(null),
      showToast: v2RecordsContext.showToast,
      onRequestConfirm: v2CalendarContext.pollModalProps?.onRequestConfirm,
    }),
    homeFocusedMemo?._editOnHome && React.createElement(MemoPane, {
      recordsContext: v2RecordsContext,
      editorOnly: true,
      initialEditingMemo: homeFocusedMemo,
      onEditorClosed: () => setHomeFocusedMemo(null),
    }),
    activeV2Lightbox && React.createElement(V2Lightbox, {
      urls: activeV2Lightbox.urls,
      index: activeV2Lightbox.index,
      meta: activeV2Lightbox.meta,
      focusCommentId: activeV2Lightbox.focusCommentId,
      calendar: calendar || v2RecordsContext.calendar,
      onClose: () => setActiveV2Lightbox(null),
      onNavigate: index => setActiveV2Lightbox(current => current ? { ...current, index } : current),
      onPhotoDeleted: activeV2Lightbox.onPhotoDeleted,
      showToast: v2RecordsContext.showToast,
      onPromoteImageUrl: v2RecordsContext.historyProps?.onPromoteImageUrl,
      onSaveImageTags: v2RecordsContext.historyProps?.onSaveImageTags,
      onSearchTag: v2RecordsContext.historyProps?.onSearchTag,
      onDeletePhoto: v2RecordsContext.historyProps?.onDeletePhoto,
      onReplacePhoto: v2RecordsContext.historyProps?.onReplacePhoto,
      onJumpToChatMessage: jumpToChatMessageFromLightbox,
      onJumpToMemo: jumpToMemoFromLightbox,
      onJumpToMeetingDate: jumpToMeetingDateFromLightbox,
      onJumpToGallery: jumpToGalleryFromLightbox,
      onGetChatMessageOrdinal: v2RecordsContext.historyProps?.onGetChatMessageOrdinal,
      onGetGalleryPhotoOrdinal: v2RecordsContext.historyProps?.onGetGalleryPhotoOrdinal,
      onRequestConfirm: v2RecordsContext.historyProps?.onRequestConfirm,
    }),
    calendarSettingsDateModalDate && React.createElement(bindUiComponentAliases(React).DateModal, {
      ...v2CalendarContext.dateModalProps,
      dateStr: calendarSettingsDateModalDate,
      initialTab: null,
      shellChrome: 'bento',
      onClose: () => setCalendarSettingsDateModalDate(null),
      onParticipantClick: (name, dateStr) => { if (dateStr) setCalendarSettingsDateModalDate(dateStr); },
      onEditAnniversary,
      onAddAnniversaryForDate: (d) => { setCalendarSettingsDateModalDate(null); onAddAnniversaryForDate(d); },
      onFocusCultureSource,
    }),
    moreDateModalDate && React.createElement(SearchDateModal, {
      calendarContext: v2CalendarContext, dateStr: moreDateModalDate,
      onClose: () => setMoreDateModalDate(null),
      onEditAnniversary, onAddAnniversaryForDate: (d) => { setMoreDateModalDate(null); onAddAnniversaryForDate(d); },
      onFocusCultureSource,
    }),
    // CalendarApp's own render normally reaches these overlays via withStickyVideo(), which
    // this shell returns before (see renderRenewalShellIfEnabled's early return in app-main.js).
    // Without this, a v2 upload had zero visual progress feedback -- the upload itself still ran
    // (shared code path with v1), it just looked stalled/failed with nothing on screen to show
    // otherwise, which is indistinguishable from a real failure to someone watching it.
    operationProgress && !chatUploadProgress && React.createElement(bindUiComponentAliases(React).OperationProgressOverlay, operationProgress),
    chatUploadProgress && React.createElement(bindUiComponentAliases(React).ImageUploadOverlay, chatUploadProgress),
    // Same reason: a video activated in 대화 used to just vanish on switching tabs, since this
    // shell never reached V1's always-mounted StickyVideoBox. Rendered once here (outside any
    // per-tab pane) so it survives `activeTab` changes exactly like V1's does across `changeView`.
    chatContext?.stickyVideo && React.createElement(bindUiComponentAliases(React).StickyVideoBox, {
      stickyVideo: chatContext.stickyVideo,
      onClose: chatContext.onCloseStickyVideo,
      onGoToChat: () => {
        const messageId = chatContext.stickyVideo ? chatContext.stickyVideo.key : null;
        setActiveTab('chat');
        if (messageId && typeof chatContext.onJumpToChatMessage === 'function') {
          setTimeout(() => { chatContext.onJumpToChatMessage(messageId); }, 350);
        }
      },
    }),
    // Same reason as the two overlays above: v1's single showToast()/toast state renders here
    // (app-main.js's withStickyVideo, position:fixed so it's independent of where it's mounted)
    // and this shell never reaches that tree. Every showToast() call already made across v2
    // (upload results, deletes, tag saves, network status, ...) was updating state with nothing
    // on screen to show it -- reproducing the exact same markup v1 uses so it looks identical.
    toast && React.createElement('div', {
      className: `toast ${(toast.type === 'delete' || toast.type === 'error') ? 'is-delete' : 'is-success'} ${toast.isExiting ? 'is-exiting' : ''}`
    }, React.createElement('span', { className: 'toast-message' }, toast.message),
      ...(toast.extraActions || []).map((extra, index) => React.createElement('button', {
        key: `extra-${index}`,
        type: 'button',
        onClick: () => {
          if (typeof dismissToast === 'function') dismissToast();
          Promise.resolve(extra.onAction()).catch(console.warn);
        },
        className: 'toast-action'
      }, extra.label)),
      toast.onAction && React.createElement('button', {
        type: 'button',
        onClick: () => {
          const action = toast.onAction;
          if (typeof dismissToast === 'function') dismissToast();
          Promise.resolve(action()).catch(console.warn);
        },
        className: 'toast-action'
      }, toast.actionLabel || '되돌리기')),
    // v2 returns before app-main's withStickyVideo(), which is the only place ConfirmDialog
    // used to mount. Without this, showConfirmDialog() updates state that nothing renders
    // (anniversary delete, participant delete, poll delete, ...).
    // ParticipantSelectSheet (ui-shared.js) is part of the first bundle, unlike the chat chunk's
    // ChatParticipantSheet, so the side menu badge works before 채팅 has ever been opened.
    isParticipantPickerOpen && window.GATHER_UI_COMPONENTS?.ParticipantSelectSheet && React.createElement(window.GATHER_UI_COMPONENTS.ParticipantSelectSheet, {
      calendar: chatContext?.calendar || calendar,
      title: '지금 참여자',
      isOptionSelected: id => id === (chosenParticipantId || chatContext?.chatRoomProps?.chatParticipantId),
      selectedLabel: '선택됨',
      disableSelected: true,
      onSelect: id => {
        chatContext?.onSelectChatParticipant?.(id);
        setIsParticipantPickerOpen(false);
      },
      onClose: () => setIsParticipantPickerOpen(false),
    }),
    confirmDialog && React.createElement(bindUiComponentAliases(React).ConfirmDialog, {
      title: confirmDialog.title,
      message: confirmDialog.message,
      onConfirm: confirmDialog.onConfirm,
      onCancel: () => { if (typeof setConfirmDialog === 'function') setConfirmDialog(null); },
      showPasswordInput: confirmDialog.showPasswordInput,
      alertOnly: confirmDialog.alertOnly,
    }),
    // Same reason as ConfirmDialog/toast: v2 returns before app-main's withStickyVideo(),
    // which is where NotificationPermissionHelpModal used to mount. openNotificationHelp()
    // (wired into AppSettings / GlobalSearch already) flips isNotificationHelpOpen, but
    // without this remount nothing renders under ?shell=v2.
    // Note: NotificationOnboardingModal is intentionally NOT remounted -- setIsNotifOnboardingOpen(true)
    // has no callers (onboarding is dead); permission-help alone unblocks the cutover checklist.
    isNotificationHelpOpen && React.createElement(bindUiComponentAliases(React).NotificationPermissionHelpModal, {
      onClose: () => { if (typeof setIsNotificationHelpOpen === 'function') setIsNotificationHelpOpen(false); },
      onRetry: onNotificationHelpRetry,
      showToast,
    })
  );
}
