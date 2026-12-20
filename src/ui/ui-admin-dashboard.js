/**
 * Admin dashboard (P4-17)
 */

import { MemeAdminPanel } from './ui-meme-admin.js';
import { MacBackupPanel } from './ui-mac-backup-admin.js';
import { TABLER_ICONS } from './v2/tabler-icons.js';
import { findDuplicatePhotoGroups, chooseDedupWinner } from '../core/gallery-dedup.js';
import { getStorageUrlFileSize, getStorageUrlExt } from '../core/gallery-dedup.js';
import {
  rewriteLegacyStorageBucket, readLocalPhotoReport, writeLocalPhotoReport, fetchRemotePhotoReport,
  saveRemotePhotoReport, formatCheckedAt, photoSourceLabel, calendarTitleFallback, formatBytes
} from './admin-photo-report-cache.js';
import { diffCalendarSettingsFields } from '../core/calendar-settings-diff.js';
import { todaySeoulDateKey, seoulMonthKey } from '../core/seoul-date.js';
import { isCalendarScopedAdminPath } from '../core/app-address.js';
import { ParticipantBadge as WidgetParticipantBadge } from './ui-widgets.js';

// 관리자 회원 행 판정은 서버(listRegisteredUsers.isAdmin)가 기준이고, 구버전 서버 응답을
// 대비해 두 관리자 이메일만 보조로 인정한다(예전에는 pyw213@naver.com 하나만 하드코딩돼
// pyw31337@gmail.com 관리자 행이 일반 회원처럼 보여 저장 시 서버 403을 냈다).
const ADMIN_DIRECTORY_EMAILS = ['pyw213@naver.com', 'pyw31337@gmail.com'];
const isAdminDirectoryUser = user => Boolean(user) && (
  user.isAdmin === true || ADMIN_DIRECTORY_EMAILS.includes(String(user.email || '').trim().toLowerCase())
);

/**
 * Icon unification pass (2026-09-17): a handful of admin icons that used to come from the
 * shared, mixed-family ui-icons.js exports (some Tabler, some Lucide) are swapped here for the
 * single-source-of-truth TABLER_ICONS registry (src/ui/v2/tabler-icons.js), matching the pattern
 * `TabIcon` uses in ui-app-shell-v2.js. This is scoped to this admin file only -- the shared
 * ui-icons.js components (ChatSectionIcon, LockIcon, etc.) are left untouched since they're also
 * consumed by non-admin screens (chat room, gallery, side menu, ...) that are outside this pass.
 * Only `off` (outline) markup is used -- none of the swapped admin icons have an active/toggle
 * state, so `on` is never needed here. Rendering size matches what each original icon component
 * defaulted to at its call sites, so no layout changes.
 */
function makeAdminTablerIcon(iconKey, defaultSize) {
  return function AdminTablerIconInstance(props) {
    const React = window.React;
    const def = TABLER_ICONS[iconKey];
    if (!def) return null;
    const size = (props && props.size) || defaultSize;
    return /*#__PURE__*/React.createElement('svg', {
      xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, viewBox: '0 0 24 24',
      fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': true,
      dangerouslySetInnerHTML: { __html: def.off },
    });
  };
}
const AdminChatSectionIcon = makeAdminTablerIcon('chat', 20);
const AdminCalendarCogIcon = makeAdminTablerIcon('calendarSettings', 20);
const AdminHourglassIcon = makeAdminTablerIcon('restore', 16);
const AdminLockIcon = makeAdminTablerIcon('lock', 20);
const AdminSettingsIcon = makeAdminTablerIcon('settings', 18);
const AdminSmallXIcon = makeAdminTablerIcon('x', 24);
const AdminTrashIcon = makeAdminTablerIcon('trash', 24);

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
const GATHER_APP_CHAT_DATA = window.GATHER_APP_CHAT_DATA || {};
const GATHER_APP_UTILS = window.GATHER_APP_UTILS || {};
const GATHER_APP_CONSTANTS = window.GATHER_APP_CONSTANTS || {};
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
function writeAdminCollection(...args) {
  const writer = __gatherUiDeps().writeCollectionDocumentWithFallback;
  return typeof writer === 'function' ? writer(...args) : null;
}
function getCalendarPolls(calendar) {
  const f = __gatherUiDeps().getCalendarPolls || GATHER_APP_UTILS.getCalendarPolls;
  return typeof f === 'function' ? f(calendar) : [];
}
function getCalendarPlaces(calendar) {
  const f = __gatherUiDeps().getCalendarPlaces || GATHER_APP_UTILS.getCalendarPlaces;
  return typeof f === 'function' ? f(calendar) : [];
}
/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}

function formatDateWithDayName(...args) {
  const f = __gatherUiDeps().formatDateWithDayName || GATHER_APP_UTILS.formatDateWithDayName;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatPollDeadline(...args) {
  const f = __gatherUiDeps().formatPollDeadline || GATHER_APP_UTILS.formatPollDeadline;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatRegisteredAt(...args) {
  const f = __gatherUiDeps().formatRegisteredAt || GATHER_APP_UTILS.formatRegisteredAt;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatShortDateWithDayName(...args) {
  const f = __gatherUiDeps().formatShortDateWithDayName || GATHER_APP_UTILS.formatShortDateWithDayName;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getActivePollOptions(...args) {
  const f = __gatherUiDeps().getActivePollOptions || GATHER_APP_UTILS.getActivePollOptions;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getActivityLogStamp(...args) {
  const f = __gatherUiDeps().getActivityLogStamp || GATHER_APP_UTILS.getActivityLogStamp;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getExpenseCategories(...args) {
  const f = __gatherUiDeps().getExpenseCategories || GATHER_APP_UTILS.getExpenseCategories;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isInternalTestCalendarId(...args) {
  const f = __gatherUiDeps().isInternalTestCalendarId || GATHER_APP_UTILS.isInternalTestCalendarId;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isPollClosed(...args) {
  const f = __gatherUiDeps().isPollClosed || GATHER_APP_UTILS.isPollClosed;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isTombstone(...args) {
  const f = __gatherUiDeps().isTombstone || GATHER_APP_UTILS.isTombstone;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isValidCalendarId(...args) {
  const f = __gatherUiDeps().isValidCalendarId || GATHER_APP_UTILS.isValidCalendarId;
  return typeof f === 'function' ? f(...args) : undefined;
}
function normalizeColorValue(...args) {
  const f = __gatherUiDeps().normalizeColorValue || GATHER_APP_UTILS.normalizeColorValue;
  return typeof f === 'function' ? f(...args) : undefined;
}
function normalizeExpenseCategories(...args) {
  const f = __gatherUiDeps().normalizeExpenseCategories || GATHER_APP_UTILS.normalizeExpenseCategories;
  return typeof f === 'function' ? f(...args) : undefined;
}
function normalizePlaceCategories(...args) {
  const f = __gatherUiDeps().normalizePlaceCategories || GATHER_APP_UTILS.normalizePlaceCategories;
  return typeof f === 'function' ? f(...args) : undefined;
}
function buildAdminDashboardMetrics(...args) {
  const f = __gatherUiDeps().buildAdminDashboardMetrics || GATHER_APP_UTILS.buildAdminDashboardMetrics;
  return typeof f === 'function' ? f(...args) : undefined;
}
function changeAdminPasswordRemote(...args) {
  const f = __gatherUiDeps().changeAdminPasswordRemote || GATHER_APP_UTILS.changeAdminPasswordRemote;
  return typeof f === 'function' ? f(...args) : undefined;
}
async function callUserAdminEndpoint(name, body) {
  const projectId = window.__gatherFirebaseConfig?.projectId || window.firebaseConfig?.projectId || '';
  if (!projectId) throw new Error('Firebase 프로젝트 설정을 찾을 수 없습니다.');
  const firebaseAuth = window.firebase?.auth?.();
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error('회원 관리를 하려면 관리자 Google 계정으로 로그인해 주세요.');
  const idToken = await user.getIdToken();
  const response = await fetch(`https://asia-northeast3-${encodeURIComponent(projectId)}.cloudfunctions.net/${name}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify(body || {})
  });
  const payload = await response.json().catch(() => ({}));
  // 서버 기능이 아직 배포되지 않았으면 404(JSON 아님)가 온다. 원인을 알 수 있게 구분해 알린다.
  if (response.status === 404) throw new Error('서버에 해당 기능이 아직 준비되지 않았습니다 (404).');
  if (!response.ok || !payload.ok) throw new Error(payload.message || `회원 정보를 불러오지 못했습니다 (${response.status}).`);
  return payload;
}
function clearAdminSession(...args) {
  const f = __gatherUiDeps().clearAdminSession || GATHER_APP_UTILS.clearAdminSession;
  return typeof f === 'function' ? f(...args) : undefined;
}
function cloneCalendarList(...args) {
  const f = __gatherUiDeps().cloneCalendarList || GATHER_APP_UTILS.cloneCalendarList;
  return typeof f === 'function' ? f(...args) : undefined;
}
function createCalendarDataBackupPayload(...args) {
  const f = __gatherUiDeps().createCalendarDataBackupPayload || GATHER_APP_UTILS.createCalendarDataBackupPayload;
  return typeof f === 'function' ? f(...args) : undefined;
}
function createDefaultCalendar(...args) {
  const f = __gatherUiDeps().createDefaultCalendar || GATHER_APP_UTILS.createDefaultCalendar;
  return typeof f === 'function' ? f(...args) : undefined;
}
function createPollActivityLog(...args) {
  const f = __gatherUiDeps().createPollActivityLog || GATHER_APP_UTILS.createPollActivityLog;
  return typeof f === 'function' ? f(...args) : undefined;
}
function deleteActivityLogsAfterTimestamp(...args) {
  const f = __gatherUiDeps().deleteActivityLogsAfterTimestamp || GATHER_APP_UTILS.deleteActivityLogsAfterTimestamp;
  return typeof f === 'function' ? f(...args) : undefined;
}
function deleteMessageRest(...args) {
  const f = __gatherUiDeps().deleteMessageRest || GATHER_APP_UTILS.deleteMessageRest;
  return typeof f === 'function' ? f(...args) : undefined;
}
function downloadJsonFile(...args) {
  const f = __gatherUiDeps().downloadJsonFile || GATHER_APP_UTILS.downloadJsonFile;
  return typeof f === 'function' ? f(...args) : undefined;
}
function extractCalendarBackupEntries(...args) {
  const f = __gatherUiDeps().extractCalendarBackupEntries || GATHER_APP_UTILS.extractCalendarBackupEntries;
  return typeof f === 'function' ? f(...args) : undefined;
}
function fetchActivityLogsFromFirestore(...args) {
  const f = __gatherUiDeps().fetchActivityLogsFromFirestore || GATHER_APP_UTILS.fetchActivityLogsFromFirestore;
  return typeof f === 'function' ? f(...args) : undefined;
}
function fetchAllChatMessagesRest(...args) {
  const f = __gatherUiDeps().fetchAllChatMessagesRest || GATHER_APP_UTILS.fetchAllChatMessagesRest;
  return typeof f === 'function' ? f(...args) : [];
}
function fetchSingleCalendarWithRest(...args) {
  const f = __gatherUiDeps().fetchSingleCalendarWithRest || GATHER_APP_UTILS.fetchSingleCalendarWithRest;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAdminSearchFilterFromUrl(...args) {
  const f = __gatherUiDeps().getAdminSearchFilterFromUrl || GATHER_APP_UTILS.getAdminSearchFilterFromUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAdminSearchQueryFromUrl(...args) {
  const f = __gatherUiDeps().getAdminSearchQueryFromUrl || GATHER_APP_UTILS.getAdminSearchQueryFromUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAdminSelectedCalendarIdFromUrl(...args) {
  const f = __gatherUiDeps().getAdminSelectedCalendarIdFromUrl || GATHER_APP_UTILS.getAdminSelectedCalendarIdFromUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAdminSession(...args) {
  const f = __gatherUiDeps().getAdminSession || GATHER_APP_UTILS.getAdminSession;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isAdminRestoreRoute(...args) {
  const f = __gatherUiDeps().isAdminRestoreRoute || GATHER_APP_UTILS.isAdminRestoreRoute;
  return typeof f === 'function' ? f(...args) : undefined;
}
function listAllCalendarsRemote(...args) {
  const f = __gatherUiDeps().listAllCalendarsRemote || GATHER_APP_UTILS.listAllCalendarsRemote;
  return typeof f === 'function' ? f(...args) : undefined;
}
function listServerAuditLogsRemote(...args) {
  const f = __gatherUiDeps().listServerAuditLogsRemote || GATHER_APP_UTILS.listServerAuditLogsRemote;
  return typeof f === 'function' ? f(...args) : [];
}
function fetchMemePoolRest(...args) {
  const f = __gatherUiDeps().fetchMemePoolRest || GATHER_APP_UTILS.fetchMemePoolRest;
  return typeof f === 'function' ? f(...args) : Promise.resolve([]);
}
function rebuildPhotoIndexRemote(...args) {
  const f = __gatherUiDeps().rebuildPhotoIndexRemote || GATHER_APP_UTILS.rebuildPhotoIndexRemote;
  return typeof f === 'function' ? f(...args) : Promise.reject(new Error('rebuildPhotoIndexRemote unavailable'));
}
function prepareMediaIntegrityReviewRemote(...args) {
  const f = __gatherUiDeps().prepareMediaIntegrityReviewRemote || GATHER_APP_UTILS.prepareMediaIntegrityReviewRemote;
  return typeof f === 'function' ? f(...args) : Promise.reject(new Error('prepareMediaIntegrityReviewRemote unavailable'));
}
function listPushSubscriptionHealthRemote(...args) {
  const f = __gatherUiDeps().listPushSubscriptionHealthRemote || GATHER_APP_UTILS.listPushSubscriptionHealthRemote;
  return typeof f === 'function' ? f(...args) : Promise.resolve(null);
}
function listUntaggedPhotoIndexEntriesRemote(...args) {
  const f = __gatherUiDeps().listUntaggedPhotoIndexEntriesRemote || GATHER_APP_UTILS.listUntaggedPhotoIndexEntriesRemote;
  return typeof f === 'function' ? f(...args) : Promise.resolve({ items: [], nextCursor: null });
}
function adminBulkTagPhotosRemote(...args) {
  const f = __gatherUiDeps().adminBulkTagPhotosRemote || GATHER_APP_UTILS.adminBulkTagPhotosRemote;
  return typeof f === 'function' ? f(...args) : Promise.resolve([]);
}
function listPhotoIndexEntriesForDedupRemote(...args) {
  const f = __gatherUiDeps().listPhotoIndexEntriesForDedupRemote || GATHER_APP_UTILS.listPhotoIndexEntriesForDedupRemote;
  return typeof f === 'function' ? f(...args) : Promise.resolve({ items: [], nextCursor: null });
}
function mergeDedupPhotosRemote(...args) {
  const f = __gatherUiDeps().mergeDedupPhotosRemote || GATHER_APP_UTILS.mergeDedupPhotosRemote;
  return typeof f === 'function' ? f(...args) : Promise.resolve({ ok: false, reason: 'unavailable' });
}
function listSharedDataPoolRemote(...args) {
  const f = __gatherUiDeps().listSharedDataPoolRemote || GATHER_APP_UTILS.listSharedDataPoolRemote;
  return typeof f === 'function' ? f(...args) : Promise.resolve({ items: [], nextCursor: null });
}
function mergeCalendarCollections(...args) {
  const f = __gatherUiDeps().mergeCalendarCollections || GATHER_APP_UTILS.mergeCalendarCollections;
  return typeof f === 'function' ? f(...args) : undefined;
}
function normalizeCalendarForSave(...args) {
  const f = __gatherUiDeps().normalizeCalendarForSave || GATHER_APP_UTILS.normalizeCalendarForSave;
  return typeof f === 'function' ? f(...args) : undefined;
}
function pushSingleCloudCalendar(...args) {
  const f = __gatherUiDeps().pushSingleCloudCalendar || GATHER_APP_UTILS.pushSingleCloudCalendar;
  return typeof f === 'function' ? f(...args) : undefined;
}
function setAdminSession(...args) {
  const f = __gatherUiDeps().setAdminSession || GATHER_APP_UTILS.setAdminSession;
  return typeof f === 'function' ? f(...args) : undefined;
}
function sha256Hex(...args) {
  const f = __gatherUiDeps().sha256Hex || GATHER_APP_UTILS.sha256Hex;
  return typeof f === 'function' ? f(...args) : undefined;
}
function validateCalendarBackupEntries(...args) {
  const f = __gatherUiDeps().validateCalendarBackupEntries || GATHER_APP_UTILS.validateCalendarBackupEntries;
  return typeof f === 'function' ? f(...args) : undefined;
}
function restoreCalendarBackupEntries(...args) {
  const f = __gatherUiDeps().restoreCalendarBackupEntries || GATHER_APP_UTILS.restoreCalendarBackupEntries;
  return typeof f === 'function' ? f(...args) : undefined;
}
function rebuildCalendarToTimestamp(...args) {
  const f = __gatherUiDeps().rebuildCalendarToTimestamp || GATHER_APP_UTILS.rebuildCalendarToTimestamp;
  return typeof f === 'function' ? f(...args) : undefined;
}

const ADMIN_MESSAGE_LIVE_LIMIT = (__gatherUiDeps().ADMIN_MESSAGE_LIVE_LIMIT
  || (window.__GATHER_ADMIN_LIMITS && window.__GATHER_ADMIN_LIMITS.ADMIN_MESSAGE_LIVE_LIMIT)
  || 50);
const ADMIN_MEMO_LIVE_LIMIT = (__gatherUiDeps().ADMIN_MEMO_LIVE_LIMIT
  || (window.__GATHER_ADMIN_LIMITS && window.__GATHER_ADMIN_LIMITS.ADMIN_MEMO_LIVE_LIMIT)
  || 50);

const PEEKALINK_HOUR_BUCKET_MS = Number.isFinite(GATHER_APP_CHAT_DATA.PEEKALINK_HOUR_BUCKET_MS) ? GATHER_APP_CHAT_DATA.PEEKALINK_HOUR_BUCKET_MS : 3600000;
const PEEKALINK_FREE_HOURLY_LIMIT = Number.isFinite(GATHER_APP_CHAT_DATA.PEEKALINK_FREE_HOURLY_LIMIT) ? GATHER_APP_CHAT_DATA.PEEKALINK_FREE_HOURLY_LIMIT : 50;
const ENABLE_FIRESTORE_WRITES = (window.GATHER_APP_CONFIG || {}).ENABLE_FIRESTORE_WRITES !== false;
const PRESET_COLORS = GATHER_APP_CONSTANTS.PRESET_COLORS || [];
const DEFAULT_EXPENSE_CATEGORIES = GATHER_APP_CONSTANTS.DEFAULT_EXPENSE_CATEGORIES || [];
const DEFAULT_PLACE_CATEGORIES = GATHER_APP_CONSTANTS.DEFAULT_PLACE_CATEGORIES || GATHER_APP_UTILS.DEFAULT_PLACE_CATEGORIES || [];
function highlightTextWithYellowMarker(...args) {
  const f = __gatherUiDeps().highlightTextWithYellowMarker || GATHER_APP_UTILS.highlightTextWithYellowMarker;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getPlaceCategories(...args) {
  const f = __gatherUiDeps().getPlaceCategories || GATHER_APP_UTILS.getPlaceCategories;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getPollTotalVoteCount(...args) {
  const f = __gatherUiDeps().getPollTotalVoteCount || GATHER_APP_UTILS.getPollTotalVoteCount;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getCalendarActivityLogs(...args) {
  const f = __gatherUiDeps().getCalendarActivityLogs || GATHER_APP_UTILS.getCalendarActivityLogs;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getCalendarAccentColor(...args) {
  const f = __gatherUiDeps().getCalendarAccentColor || GATHER_APP_UTILS.getCalendarAccentColor;
  return typeof f === 'function' ? f(...args) : undefined;
}
// 중복사진 검사 결과를 저장용으로 줄인다. 저장본에는 화면에 필요한 값만 남긴다.
function compactDedupGroups(groups) {
  return (groups || []).map(group => ({
    c: group.calendarId,
    k: group.kind,
    p: [group.winner, ...(group.losers || [])].map(candidate => ({
      a: candidate.photo?.assetKey || '',
      t: candidate.photo?.thumb || '',
      f: candidate.photo?.full || '',
      s: candidate.photo?.source || '',
      ts: Number(candidate.timestamp) || 0,
      tg: candidate.tags || '',
      cc: Number(candidate.commentCount) || 0,
      b: Number(candidate.sizeBytes) || 0,
      e: candidate.ext || '',
      w: candidate === group.winner ? 1 : 0
    }))
  }));
}
function expandDedupGroups(compact) {
  return (Array.isArray(compact) ? compact : []).map(row => {
    const candidates = (row.p || []).map(item => ({
      photo: { assetKey: item.a, thumb: item.t, full: item.f, source: item.s, calendarId: row.c },
      timestamp: item.ts, tags: item.tg, commentCount: item.cc, sizeBytes: item.b, ext: item.e,
      _winner: item.w === 1
    }));
    const winner = candidates.find(c => c._winner) || candidates[0];
    return { calendarId: row.c, kind: row.k, winner, losers: candidates.filter(c => c !== winner) };
  }).filter(group => group.winner);
}

export function AdminDashboard({ initialCalendars }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const AdminCreateCalendarModal = __comp.AdminCreateCalendarModal || __deps.AdminCreateCalendarModal;
  const AdminFilledMenuIcon = __comp.AdminFilledMenuIcon || __deps.AdminFilledMenuIcon;
  const AdminRestorePhraseModal = __comp.AdminRestorePhraseModal || __deps.AdminRestorePhraseModal;
  const AdminUnifiedSearchModal = __comp.AdminUnifiedSearchModal || __deps.AdminUnifiedSearchModal;
  const AdminUnifiedSearchResultsView = __comp.AdminUnifiedSearchResultsView || __deps.AdminUnifiedSearchResultsView;
  const AlertTriangleIcon = __comp.AlertTriangleIcon || __deps.AlertTriangleIcon;
  const CalendarCogIcon = AdminCalendarCogIcon;
  const ParticipantBadge = __comp.ParticipantBadge || __deps.ParticipantBadge || WidgetParticipantBadge;
  const ChartBarIcon = __comp.ChartBarIcon || __deps.ChartBarIcon;
  const ChartPieIcon = __comp.ChartPieIcon || __deps.ChartPieIcon;
  const ChatSectionIcon = AdminChatSectionIcon;
  const KeyboardIcon = __comp.KeyboardIcon || __deps.KeyboardIcon;
  const DatabaseIcon = __comp.DatabaseIcon || __deps.DatabaseIcon;
  const CloudDataConnectionIcon = __comp.CloudDataConnectionIcon || __deps.CloudDataConnectionIcon;
  const ColorSwatchPicker = __comp.ColorSwatchPicker || __deps.ColorSwatchPicker;
  const ConfirmDialog = __comp.ConfirmDialog || __deps.ConfirmDialog;
  const DonutChart = __comp.DonutChart || __deps.DonutChart;
  const ExternalLinkIcon = __comp.ExternalLinkIcon || __deps.ExternalLinkIcon;
  const HourglassIcon = AdminHourglassIcon;
  const LockIcon = AdminLockIcon;
  const LogoutIcon = __comp.LogoutIcon || __deps.LogoutIcon;
  const PodiumIcon = __comp.PodiumIcon || __deps.PodiumIcon;
  const PollModal = __comp.PollModal || __deps.PollModal;
  const PollSectionIcon = __comp.PollSectionIcon || __deps.PollSectionIcon;
  const RefreshIcon = __comp.RefreshIcon || __deps.RefreshIcon;
  const SearchIcon = __comp.SearchIcon || __deps.SearchIcon;
  const SectionCountBadge = __comp.SectionCountBadge || __deps.SectionCountBadge;
  const SettingsIcon = AdminSettingsIcon;
  const SmallXIcon = AdminSmallXIcon;
  const TrashIcon = AdminTrashIcon;
  const TrophyIcon = __comp.TrophyIcon || __deps.TrophyIcon;
  const fetchSubcollectionCount = __deps.fetchSubcollectionCount;
  const sanitizeText = __deps.sanitizeText;
  const getActiveParticipants = __deps.getActiveParticipants;

  const [serverCalendars, setServerCalendars] = React.useState(cloneCalendarList(initialCalendars || []));
  const [loadedAt, setLoadedAt] = React.useState(null);
  const [error, setError] = React.useState('');
  const [toast, setToast] = React.useState(null);
  const toastControllerRef = React.useRef(null);
  if (!toastControllerRef.current) {
    toastControllerRef.current = GATHER_APP_UTILS.createToastLifecycle(setToast);
  }
  const importInputRef = React.useRef(null);
  const [backupBusy, setBackupBusy] = React.useState(false);
  const isRestoreMode = isAdminRestoreRoute();

  // Tab control state. Two tab sets exist depending on adminViewMode:
  // 'global' (no particular calendar in focus) -> 'metrics'(통계) / 'meme'(밈키보드) /
  // 'datapool'(데이터풀) / 'macbackup'(백업)
  // 'calendar' (a calendar picked from the header) -> 'settings'(일반) / 'logs'(채팅) / 'recovery'(복구)
  // 'audit'(로그) used to be a separate top-level tab; its data now lives inside the 복구 detail
  // popup instead (see openRecoveryLogDetail) since it was slow to load and largely redundant with
  // what 채팅/복구 already showed.
  // A calendar-scoped URL is the direct admin surface for that calendar. The canonical
  // /calendar/admin route intentionally remains the cross-calendar/global dashboard.
  const isScopedAdminEntry = isCalendarScopedAdminPath(typeof window !== 'undefined' ? window.location.pathname : '');
  const [adminViewMode, setAdminViewMode] = React.useState(() => isScopedAdminEntry ? 'calendar' : 'global');
  const [activeTab, setActiveTab] = React.useState(() => isScopedAdminEntry ? 'settings' : 'metrics');

  // Selected calendar for settings and recovery tabs
  const [selectedCalId, setSelectedCalId] = React.useState(() => getAdminSelectedCalendarIdFromUrl('kkot'));

  // Calendar profile edit states
  const [calTitle, setCalTitle] = React.useState('');
  const [calDesc, setCalDesc] = React.useState('');
	  const [calAccentColor, setCalAccentColor] = React.useState('');
	  const [calParticipants, setCalParticipants] = React.useState([]);
	  const [calSettlementBaseBudget, setCalSettlementBaseBudget] = React.useState('');
	  const [calExpenseCategories, setCalExpenseCategories] = React.useState(DEFAULT_EXPENSE_CATEGORIES);
	  const [newExpenseCategoryName, setNewExpenseCategoryName] = React.useState('');
	  const [calPlaceCategories, setCalPlaceCategories] = React.useState(DEFAULT_PLACE_CATEGORIES);
	  const [newPlaceCategoryName, setNewPlaceCategoryName] = React.useState('');
	  const [newPartName, setNewPartName] = React.useState('');
  const newPartNameRef = React.useRef(null);

  // Poll sub-modal state
  const [editingPollCalId, setEditingPollCalId] = React.useState(null);
  const [editingPoll, setEditingPoll] = React.useState(null);
  const [isPollModalOpen, setIsPollModalOpen] = React.useState(false);

  // Unified chat log states
  const [messagesMap, setMessagesMap] = React.useState({});
  const [adminMessageLimit, setAdminMessageLimit] = React.useState(ADMIN_MESSAGE_LIVE_LIMIT);
  const [adminMemoLimit, setAdminMemoLimit] = React.useState(ADMIN_MEMO_LIVE_LIMIT);
  const [adminMsgTotal, setAdminMsgTotal] = React.useState({});
  const [adminMemoTotal, setAdminMemoTotal] = React.useState({});
  const [chatSearchQuery, setChatSearchQuery] = React.useState('');
  // Per-calendar memos, loaded the same way as messagesMap -- powers the 통합검색 메모 tab.
  const [memosMap, setMemosMap] = React.useState({});
  // Full activity log history for the calendar selected in Tab 2/3, sourced from the
  // activityLogs subcollection. Fetched in full (no limit) since point-in-time recovery needs
  // every entry, not just a recent window, to correctly replay state up to a cutoff.
  const [selectedCalActivityLogs, setSelectedCalActivityLogs] = React.useState([]);
  const [serverAuditLogs, setServerAuditLogs] = React.useState([]);
  const [pushHealth, setPushHealth] = React.useState(null);
  const [auditLoading, setAuditLoading] = React.useState(false);
  const [photoIndexBusy, setPhotoIndexBusy] = React.useState(false);
  const [photoIndexReport, setPhotoIndexReport] = React.useState(null);
  const [integrityBusy, setIntegrityBusy] = React.useState(false);
  const [integrityReport, setIntegrityReport] = React.useState(null);
  const [registeredUsers, setRegisteredUsers] = React.useState([]);
  const [registeredUsersNotifyEmail, setRegisteredUsersNotifyEmail] = React.useState('');
  const [registeredUsersLoading, setRegisteredUsersLoading] = React.useState(false);
  const [registeredUsersError, setRegisteredUsersError] = React.useState('');
  const [userAdminRefresh, setUserAdminRefresh] = React.useState(0);
  const [disablingUid, setDisablingUid] = React.useState('');
  const [assignableCalendars, setAssignableCalendars] = React.useState([]);
  const [assignDrafts, setAssignDrafts] = React.useState({});
  const [assigningUid, setAssigningUid] = React.useState('');
  const [assignNotice, setAssignNotice] = React.useState(null);

  // 서버 감사 로그는 더 이상 독립된 탭이 아니라 복구 탭의 로그 상세 팝업에 통합되어 보여진다
  // (openRecoveryLogDetail 참고) -- 예전 '로그' 탭은 로딩이 느리고 채팅/복구 탭과 중복되는
  // 정보가 많았다. 복구 탭을 열 때만 불러오므로 관리자가 실제로 그 정보가 필요할 때만 요청한다.
  React.useEffect(() => {
    if (activeTab !== 'recovery') return;
    const session = getAdminSession();
    if (!session) return;
    let cancelled = false;
    setAuditLoading(true);
    listServerAuditLogsRemote(session.password, { calendarId: selectedCalId, limit: 300 })
      .then(logs => { if (!cancelled) setServerAuditLogs(logs); })
      .catch(err => { if (!cancelled) { setServerAuditLogs([]); showAdminToast(`감사 로그 조회 실패: ${err.message || '오류'}`, 'error'); } })
      .finally(() => { if (!cancelled) setAuditLoading(false); });
    listPushSubscriptionHealthRemote(session.password, selectedCalId)
      .then(summary => { if (!cancelled) setPushHealth(summary); })
      .catch(() => { if (!cancelled) setPushHealth(null); });
    return () => { cancelled = true; };
  }, [activeTab, selectedCalId]);

  React.useEffect(() => {
    if (adminViewMode !== 'global' || activeTab !== 'users') return;
    const session = getAdminSession();
    if (!session?.password) return;
    let cancelled = false;
    setRegisteredUsersLoading(true);
    setRegisteredUsersError('');
    callUserAdminEndpoint('listRegisteredUsers', { password: session.password })
      .then(result => {
        if (cancelled) return;
        setRegisteredUsers(Array.isArray(result.users) ? result.users : []);
        setAssignableCalendars(Array.isArray(result.calendars) ? result.calendars : []);
        setRegisteredUsersNotifyEmail(String(result.notifyEmail || ''));
        setAssignDrafts({});
      })
      .catch(error => { if (!cancelled) setRegisteredUsersError(error.message || '회원 정보를 불러오지 못했습니다.'); })
      .finally(() => { if (!cancelled) setRegisteredUsersLoading(false); });
    return () => { cancelled = true; };
  }, [activeTab, adminViewMode, userAdminRefresh]);

  // 가입자에게 열 수 있는 캘린더를 배정한다 (accountAccess.calendarDocIds). 빈 목록 = 어느 캘린더도 못 연다.
  // calendarDocIds 가 없는 레거시 계정은 제한 없이 모든 캘린더에 접근하므로, 체크박스도 전부
  // 체크된 상태로 보여 준다(예전에는 전부 꺼진 채로 보여 하나만 체크해 저장하면 나머지가 전부
  // 차단되는 함정이 있었다). 일부를 해제할 때만 그 차이가 배정 저장으로 반영된다.
  const defaultAssignmentFor = user => (
    Array.isArray(user?.calendarDocIds) ? user.calendarDocIds : assignableCalendars.map(cal => cal.docId)
  );
  const assignmentSelectionFor = user => assignDrafts[user.uid] ?? defaultAssignmentFor(user);
  const toggleAssignDraft = (user, docId) => {
    setAssignDrafts(drafts => {
      const current = new Set(drafts[user.uid] ?? defaultAssignmentFor(user));
      if (current.has(docId)) current.delete(docId); else current.add(docId);
      return { ...drafts, [user.uid]: [...current] };
    });
  };
  const saveAssignedCalendars = async user => {
    const session = getAdminSession();
    const notice = (kind, text) => setAssignNotice({ uid: user.uid, kind, text });
    if (!session?.password) { notice('error', '관리자 세션이 만료되었습니다. 다시 로그인해 주세요.'); return; }
    if (!user.uid) { notice('error', '회원 정보를 확인할 수 없어 배정하지 못했습니다. 새로고침 후 다시 시도해 주세요.'); return; }
    // 아무것도 바꾸지 않고 누르면 예전에는 버튼이 꺼져 있어 아무 반응이 없었다. 무엇을 해야 하는지 알려 준다.
    if (!assignDrafts[user.uid]) {
      if (user.calendarDocIds == null) {
        notice('success', '제한 없이 모든 캘린더에 접근 중입니다. 제한하려면 체크를 해제한 뒤 배정 저장을 눌러 주세요.');
        return;
      }
      notice('error', assignableCalendars.length === 0
        ? '배정할 캘린더 목록을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.'
        : '열어 줄 캘린더를 먼저 체크한 뒤 배정 저장을 눌러 주세요.');
      return;
    }
    const calendarDocIds = assignDrafts[user.uid];
    setAssigningUid(user.uid);
    setAssignNotice(null);
    try {
      await callUserAdminEndpoint('adminSetAccountCalendars', { password: session.password, uid: user.uid, calendarDocIds });
      setRegisteredUsers(rows => rows.map(row => row.uid === user.uid ? { ...row, calendarDocIds } : row));
      setAssignDrafts(drafts => { const next = { ...drafts }; delete next[user.uid]; return next; });
      const titles = calendarDocIds.map(id => assignableCalendars.find(cal => cal.docId === id)?.title || id);
      const text = titles.length ? `캘린더를 배정했습니다: ${titles.join(', ')}` : '배정을 비웠습니다. 이 회원은 어느 캘린더도 열 수 없습니다.';
      notice('success', text);
      showAdminToast(text, 'success');
    } catch (error) {
      const text = `캘린더 배정에 실패했습니다: ${error.message || '알 수 없는 오류'}`;
      notice('error', text);
      setRegisteredUsersError(text);
    } finally { setAssigningUid(''); }
  };

  const disableRegisteredUser = user => {
    if (!user?.uid || !user.active || isAdminDirectoryUser(user)) return;
    requestConfirm(
      '계정 강제 탈퇴',
      `${user.email || user.displayName || user.uid} 계정을 강제 탈퇴 처리할까요?\n로그인과 서비스 데이터 접근이 차단됩니다.`,
      async () => {
        const session = getAdminSession();
        if (!session?.password) { setRegisteredUsersError('관리자 세션이 만료되었습니다. 다시 로그인해 주세요.'); return; }
        setDisablingUid(user.uid);
        try {
          await callUserAdminEndpoint('adminDisableRegisteredUser', { password: session.password, uid: user.uid });
          setRegisteredUsers(rows => rows.map(row => row.uid === user.uid ? { ...row, active: false } : row));
          showAdminToast('계정을 강제 탈퇴 처리했습니다.', 'success');
        } catch (error) {
          setRegisteredUsersError(error.message || '계정 탈퇴 처리에 실패했습니다.');
        } finally { setDisablingUid(''); }
      }
    );
  };

  // 밈 이미지 풀은 calendarId로 나뉘지 않는 전역 컬렉션이라, 탭을 처음 열 때 한 번만 불러온다.
  const [memePoolAdmin, setMemePoolAdmin] = React.useState([]);
  const memePoolFetchedRef = React.useRef(false);
  React.useEffect(() => {
    if (activeTab !== 'meme' || memePoolFetchedRef.current) return;
    memePoolFetchedRef.current = true;
    fetchMemePoolRest().then(list => setMemePoolAdmin(list)).catch(() => {});
  }, [activeTab]);

  // 각 캘린더 갤러리/채팅 사진의 미태그 항목을 한 번에 훑어 밀린 태그 작업을 처리하는 섹션.
  // memePool과 달리 이건 캘린더별 photoIndex 서브컬렉션이라 admin-gated Cloud Function으로
  // collectionGroup 조회를 해야 한다 (functions/index.js의 listUntaggedPhotoIndexEntries).
  const [untaggedPhotos, setUntaggedPhotos] = React.useState([]);
  const [untaggedPhotosCursor, setUntaggedPhotosCursor] = React.useState(null);
  const [untaggedPhotosLoading, setUntaggedPhotosLoading] = React.useState(false);
  const [untaggedPhotosFetched, setUntaggedPhotosFetched] = React.useState(false);
  const [selectedUntaggedKeys, setSelectedUntaggedKeys] = React.useState([]);
  const [bulkTagInput, setBulkTagInput] = React.useState('');
  const [bulkTagSaving, setBulkTagSaving] = React.useState(false);
  const untaggedPhotoEntryKey = item => `${item.calendarId}::${item.assetKey}`;
  const [untaggedCheckedAt, setUntaggedCheckedAt] = React.useState(0);
  const persistPhotoReport = React.useCallback((kind, report) => {
    writeLocalPhotoReport(kind, { ...report, savedAt: Date.now() });
    const session = getAdminSession();
    if (!session?.password) return;
    saveRemotePhotoReport(session.password, kind, report).catch(() => { /* 서버 저장 실패해도 브라우저 저장본은 남는다 */ });
  }, []);
  const loadUntaggedPhotos = React.useCallback(async (cursor = null) => {
    const session = getAdminSession();
    if (!session?.password) return;
    setUntaggedPhotosLoading(true);
    try {
      // "불러오기"/"다시 불러오기"는 첫 장부터 끝까지 모아서 저장한다. "더 보기"는 이어서 붙인다.
      const collected = [];
      let next = cursor;
      for (let i = 0; i < 50; i += 1) {
        const { items, nextCursor } = await listUntaggedPhotoIndexEntriesRemote(session.password, { cursor: next, limit: 200 });
        collected.push(...items);
        next = nextCursor;
        if (!nextCursor || cursor) break;
      }
      const merged = cursor ? [...untaggedPhotos, ...collected] : collected;
      setUntaggedPhotos(merged);
      setUntaggedPhotosCursor(next || null);
      setUntaggedPhotosFetched(true);
      const checkedAt = cursor && untaggedCheckedAt ? untaggedCheckedAt : Date.now();
      setUntaggedCheckedAt(checkedAt);
      persistPhotoReport('untagged', { checkedAt, payload: { items: merged, nextCursor: next || null } });
    } catch (err) {
      showAdminToast(`미태그 사진 조회 실패: ${err.message || '오류'}`, 'error');
    } finally {
      setUntaggedPhotosLoading(false);
    }
  }, [persistPhotoReport, untaggedCheckedAt, untaggedPhotos]);
  const toggleUntaggedSelection = key => {
    setSelectedUntaggedKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };
  const handleBulkTagSave = async () => {
    const tag = bulkTagInput.trim();
    if (!tag || selectedUntaggedKeys.length === 0 || bulkTagSaving) return;
    const session = getAdminSession();
    if (!session?.password) return;
    setBulkTagSaving(true);
    try {
      const entries = selectedUntaggedKeys.map(key => {
        const [calendarId, assetKey] = key.split('::');
        return { calendarId, assetKey, tags: tag };
      });
      const results = await adminBulkTagPhotosRemote(session.password, entries);
      const okKeys = new Set(results.filter(r => r.ok).map(r => `${r.calendarId}::${r.assetKey}`));
      if (okKeys.size > 0) {
        // 상태 업데이터(순수 함수) 안에서 네트워크 저장을 부르지 않는다(StrictMode 이중 호출 시 중복 저장).
        const nextUntagged = untaggedPhotos.filter(item => !okKeys.has(untaggedPhotoEntryKey(item)));
        setUntaggedPhotos(nextUntagged);
        persistPhotoReport('untagged', { checkedAt: untaggedCheckedAt || Date.now(), payload: { items: nextUntagged, nextCursor: untaggedPhotosCursor || null } });
      }
      setSelectedUntaggedKeys(prev => prev.filter(key => !okKeys.has(key)));
      if (okKeys.size > 0) {
        setBulkTagInput('');
        showAdminToast(`${okKeys.size}장에 태그를 적용했습니다.`, 'success');
      }
      if (okKeys.size < entries.length) showAdminToast(`${entries.length - okKeys.size}장은 적용하지 못했습니다.`, 'error');
    } catch (err) {
      showAdminToast(`일괄 태그 적용 실패: ${err.message || '오류'}`, 'error');
    } finally {
      setBulkTagSaving(false);
    }
  };

  // 데이터풀 > 사진 "중복사진 검사" -- 전체 캘린더의 photoIndex를 훑어 gallery-dedup.js의 기준
  // (확장자+용량+같은 초 = "exact", 확장자+용량+같은 업로더+15분 이내 = "retry")으로 중복 그룹을
  // 찾아 보고서만 보여준다. 사용자가 선택한 방식(먼저 검사만 해서 발견 건수를 보고서로 보여줌)에
  // 따라 이 화면은 읽기 전용이며 병합/삭제는 실행하지 않는다.
  const [dedupScanning, setDedupScanning] = React.useState(false);
  const [dedupScanned, setDedupScanned] = React.useState(false);
  const [dedupScannedCount, setDedupScannedCount] = React.useState(0);
  const [dedupGroups, setDedupGroups] = React.useState([]);
  const [dedupCheckedAt, setDedupCheckedAt] = React.useState(0);
  const [dedupCalendarFilter, setDedupCalendarFilter] = React.useState('all');
  const [dedupSort, setDedupSort] = React.useState('copies');
  const [dedupPage, setDedupPage] = React.useState(0);
  const photoReportsRestoredRef = React.useRef(false);
  // 저장된 마지막 결과를 되살린다: 브라우저 저장본을 먼저 보여 주고, 서버 저장본이 더 새로우면 그것으로 바꾼다.
  React.useEffect(() => {
    if (adminViewMode !== 'global' || activeTab !== 'datapool' || photoReportsRestoredRef.current) return;
    photoReportsRestoredRef.current = true;
    const applyUntagged = report => {
      if (!report?.payload) return;
      setUntaggedPhotos(Array.isArray(report.payload.items) ? report.payload.items : []);
      setUntaggedPhotosCursor(report.payload.nextCursor || null);
      setUntaggedPhotosFetched(true);
      setUntaggedCheckedAt(Number(report.checkedAt) || 0);
    };
    const applyDedup = report => {
      if (!report?.payload) return;
      setDedupGroups(expandDedupGroups(report.payload.groups));
      setDedupScannedCount(Number(report.payload.scannedCount) || 0);
      setDedupScanned(true);
      setDedupCheckedAt(Number(report.checkedAt) || 0);
    };
    (async () => {
      const localUntagged = await readLocalPhotoReport('untagged');
      const localDedup = await readLocalPhotoReport('dedup');
      applyUntagged(localUntagged);
      applyDedup(localDedup);
      const session = getAdminSession();
      if (!session?.password) return;
      // 서버 저장본은 문서 1~몇 개만 읽는다. 다른 기기에서 더 최근에 확인했으면 그 결과를 쓴다.
      for (const [kind, local, apply] of [['untagged', localUntagged, applyUntagged], ['dedup', localDedup, applyDedup]]) {
        try {
          const remote = await fetchRemotePhotoReport(session.password, kind);
          if (!remote) continue;
          if (!local || (Number(remote.savedAt) || 0) > (Number(local.savedAt) || 0)) {
            apply(remote);
            writeLocalPhotoReport(kind, remote);
          }
        } catch (_) { /* 서버 저장본을 못 읽으면 브라우저 저장본을 그대로 쓴다 */ }
      }
    })();
  }, [activeTab, adminViewMode]);
  const runDedupScan = React.useCallback(async () => {
    const session = getAdminSession();
    if (!session?.password) return;
    setDedupScanning(true);
    setDedupScanned(false);
    try {
      const all = [];
      let cursor = null;
      for (let i = 0; i < 50; i += 1) { // hard cap, same guard as loadSharedDataPool above
        const { items, nextCursor } = await listPhotoIndexEntriesForDedupRemote(session.password, { cursor, limit: 200 });
        all.push(...items);
        setDedupScannedCount(all.length);
        if (!nextCursor) break;
        cursor = nextCursor;
      }
      // Duplicates only matter within the same calendar -- two different calendars can
      // legitimately share an identical-looking upload (same photo shared twice), and
      // calendars never share Storage/data, so group per calendar before running dedup.
      // A photo already merged (its data moved to a winner, mergeDedupPhotos above) is still
      // physically present until an admin deletes it via the lightbox, so it must not be
      // reported as a fresh duplicate on a re-scan.
      const byCalendar = new Map();
      all.filter(item => !item.mergedInto).forEach(item => {
        const list = byCalendar.get(item.calendarId) || [];
        list.push(item);
        byCalendar.set(item.calendarId, list);
      });
      const groups = [];
      byCalendar.forEach((photos, calendarId) => {
        findDuplicatePhotoGroups(photos).forEach(group => {
          const decision = chooseDedupWinner(group);
          if (decision) groups.push({ calendarId, kind: group.kind, winner: decision.winner, losers: decision.losers });
        });
      });
      setDedupGroups(groups);
      setDedupScanned(true);
      const checkedAt = Date.now();
      setDedupCheckedAt(checkedAt);
      setDedupPage(0);
      persistPhotoReport('dedup', { checkedAt, payload: { scannedCount: all.length, groups: compactDedupGroups(groups) } });
    } catch (err) {
      showAdminToast(`중복사진 검사 실패: ${err.message || '오류'}`, 'error');
    } finally {
      setDedupScanning(false);
    }
  }, []);

  // 병합 실행 -- 태그/댓글만 승자 쪽으로 합친다 (패자 사진 자체는 지우지 않음, mergeDedupPhotos의
  // 서버 쪽 주석 참고). 완료된 항목은 assetKey로 기억해 같은 세션 안에서 버튼이 다시 눌려도
  // 중복 호출되지 않게 하고, 카드에 "이제 삭제해도 데이터 유실 없음" 안내와 해당 캘린더를 여는
  // 링크를 보여준다.
  const [dedupMergingKey, setDedupMergingKey] = React.useState('');
  const [dedupMergedKeys, setDedupMergedKeys] = React.useState({});
  const runMergeDedupPair = async (calendarId, winnerAssetKey, loserAssetKey) => {
    const session = getAdminSession();
    if (!session?.password || dedupMergingKey) return;
    setDedupMergingKey(loserAssetKey);
    try {
      const result = await mergeDedupPhotosRemote(session.password, { calendarId, winnerAssetKey, loserAssetKey });
      if (result.ok) {
        setDedupMergedKeys(prev => ({ ...prev, [loserAssetKey]: true }));
        // 처리된(병합된) 중복은 저장된 결과에서도 빼서 다음에도 남은 것만 보이게 한다.
        const nextGroups = dedupGroups.map(group => group.calendarId === calendarId
          ? { ...group, losers: group.losers.filter(l => l.photo.assetKey !== loserAssetKey) }
          : group).filter(group => group.losers.length > 0);
        setDedupGroups(nextGroups);
        persistPhotoReport('dedup', { checkedAt: dedupCheckedAt || Date.now(), payload: { scannedCount: dedupScannedCount, groups: compactDedupGroups(nextGroups) } });
        showAdminToast(`병합 완료 (댓글 ${result.mergedCommentCount}개). 이제 이 캘린더를 열어 중복 사진을 삭제하세요.`, 'success', 6000);
      } else {
        showAdminToast(`병합 실패: ${result.reason || '오류'}`, 'error');
      }
    } catch (err) {
      showAdminToast(`병합 실패: ${err.message || '오류'}`, 'error');
    } finally {
      setDedupMergingKey('');
    }
  };
  const confirmMergeDedupPair = (calendarId, winnerAssetKey, loserAssetKey) => {
    requestConfirm(
      '중복사진 병합',
      '태그와 댓글을 유지할 사진 쪽으로 합칩니다. 사진 자체는 지워지지 않으며, 삭제는 이후 해당 캘린더에서 직접 진행해야 합니다. 계속할까요?',
      () => runMergeDedupPair(calendarId, winnerAssetKey, loserAssetKey)
    );
  };

  // 데이터풀 탭의 카테고리 선택 (사진/파일/링크/기타) + "미태그만 보기" -- 태그 기반으로 관리하는
  // 공유 데이터 어디서나 재사용할 수 있도록 category-agnostic 하게 둔다.
  const [dataPoolCategory, setDataPoolCategory] = React.useState('photo');
  // 데이터풀 그리드는 항목이 많아지면(특히 사진) 한 번에 다 그리기 버겁기 때문에 100개 단위로
  // 페이지네이션한다. 카테고리를 바꾸거나 "미태그만 보기"를 토글하면 목록 자체가 바뀌므로 첫
  // 페이지로 되돌린다.
  const DATA_POOL_PAGE_SIZE = 100;
  const [dataPoolPage, setDataPoolPage] = React.useState(0);
  React.useEffect(() => { setDataPoolPage(0); }, [dataPoolCategory]);

  // 파일/링크 "공용데이터": sharedFiles/linkPreviews 문서 중 2개 이상의 캘린더가 공통으로 쓴
  // 것만 골라 보여준다 (calendarCount는 functions/index.js의 onSharedFileWrite/
  // onLinkPreviewWrite 트리거가 관리 -- 두 컬렉션 모두 firestore.rules에서 list를 막아뒀기
  // 때문에 admin-gated Cloud Function으로만 조회할 수 있다). 탭을 처음 열 때 한 번만 전량을
  // 불러온 뒤, 사진 그리드와 동일하게 클라이언트에서 100개 단위로 페이지네이션한다.
  const [sharedFilePool, setSharedFilePool] = React.useState([]);
  const [sharedLinkPool, setSharedLinkPool] = React.useState([]);
  const sharedFilePoolFetchedRef = React.useRef(false);
  const sharedLinkPoolFetchedRef = React.useRef(false);
  const loadSharedDataPool = React.useCallback(async (kind, setPool) => {
    const session = getAdminSession();
    if (!session?.password) return;
    let cursor = null;
    const all = [];
    for (let i = 0; i < 50; i += 1) { // hard cap so a server-side bug can't loop this forever
      const { items, nextCursor } = await listSharedDataPoolRemote(session.password, kind, { cursor, limit: 200 });
      all.push(...items);
      if (!nextCursor) break;
      cursor = nextCursor;
    }
    setPool(all);
  }, []);
  React.useEffect(() => {
    if (activeTab !== 'datapool') return;
    if (dataPoolCategory === 'file' && !sharedFilePoolFetchedRef.current) {
      sharedFilePoolFetchedRef.current = true;
      loadSharedDataPool('file', setSharedFilePool).catch(() => {});
    }
    if (dataPoolCategory === 'link' && !sharedLinkPoolFetchedRef.current) {
      sharedLinkPoolFetchedRef.current = true;
      loadSharedDataPool('link', setSharedLinkPool).catch(() => {});
    }
  }, [activeTab, dataPoolCategory, loadSharedDataPool]);

  // Timeline filters and pagination for Tab 4 (Recovery logs)
  const [timelineSearchQuery, setTimelineSearchQuery] = React.useState('');
  const [timelineTypeFilter, setTimelineTypeFilter] = React.useState('all');
  const [timelineStartDate, setTimelineStartDate] = React.useState('');
  const [timelineEndDate, setTimelineEndDate] = React.useState('');
  const [timelineLimit, setTimelineLimit] = React.useState(100);

  // Shared link-preview cache stats (통합 링크미리보기), service-wide (not per-calendar) --
  // see appConfig/linkPreviewStats + hashUrlForCache/fetchLinkPreview.
  const [linkPreviewStats, setLinkPreviewStats] = React.useState(null);

  // Kakao Local (지도 검색) daily call count, service-wide -- see appConfig/kakaoLocalSearchStats,
  // written server-side by kakaoLocalSearchProxy (functions/index.js).
  const [kakaoSearchStats, setKakaoSearchStats] = React.useState(null);

  // Google Places (해외 장소 검색 폴백) monthly call count, service-wide -- see
  // appConfig/googlePlacesSearchStats, written server-side by googlePlacesSearchProxy
  // (functions/index.js). Unlike Kakao (free at this app's scale), Google Places is billed past
  // its free monthly SKU threshold, so this is tracked monthly (matching how Google's own free
  // tier resets) rather than daily.
  const [googlePlacesStats, setGooglePlacesStats] = React.useState(null);

  const lastSyncedRef = React.useRef(null);
  const settingsBaselineRef = React.useRef(null);

  React.useEffect(() => {
    return () => {
      toastControllerRef.current.clearToastTimers();
    };
  }, []);

  const showAdminToast = toastControllerRef.current.showToast;

  // Generic layer-popup confirm dialog (replaces window.confirm across this page)
  const [confirmDialog, setConfirmDialog] = React.useState(null);
  const requestConfirm = (title, message, onConfirm, showPasswordInput = false) => {
    setConfirmDialog({
      title,
      message,
      onConfirm: () => {
        setConfirmDialog(null);
        onConfirm();
      },
      showPasswordInput
    });
  };
  const closeConfirmDialog = () => setConfirmDialog(null);

  // 채팅 로그/복구 타임라인의 행을 눌렀을 때 여는 상세정보 레이어팝업. 두 탭이 서로 다른 모양의
  // 레코드(chat message vs activity log)를 다루므로, rows(라벨/값 쌍 배열)만 계산해 넘기고
  // 렌더링은 하나의 공용 모달이 담당한다.
  const [logDetail, setLogDetail] = React.useState(null);
  const closeLogDetail = () => setLogDetail(null);
  const openChatLogDetail = (msg, cal) => {
    const pMap = (cal?.participants || []).reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
    const p = pMap[msg.participantId] || null;
    const images = Array.isArray(msg.imageUrls) ? msg.imageUrls : (msg.imageUrl ? [msg.imageUrl] : []);
    setLogDetail({
      title: '채팅 메시지 상세',
      images,
      rows: [
        ['캘린더', cal ? `${cal.title} (${cal.id})` : msg.calId],
        ['보낸 사람', p ? p.name : (msg.participantId || '알수없음')],
        ['전송 시각', new Date(msg.timestamp).toLocaleString('ko-KR')],
        ['메시지 ID', msg.id],
        ['내용', msg.text || '(텍스트 없음)'],
        ['업로드 출처', msg.uploadSource || ''],
        ['이미지 개수', images.length ? String(images.length) : '0'],
        ['링크 미리보기', msg.linkPreview ? (msg.linkPreview.title || msg.linkPreview.url || '있음') : ''],
        // 기기 종류(모바일/PC)는 전송 시점에 message.deviceType으로 함께 저장된다(app-firebase-
        // data.js의 detectMessageDeviceType). IP나 정확한 브라우저/OS 버전까지는 아직 기록하지
        // 않는다 -- 메시지 전송마다 서버(Cloud Function)로 별도 신호를 보내 IP를 받아 기록하는
        // 새 파이프라인과, 개인정보 수집 범위에 대한 별도 결정이 필요하다.
        ['기기 종류', msg.deviceType === 'mobile' ? '모바일' : (msg.deviceType === 'desktop' ? 'PC' : '(이 필드 추가 전 메시지)')],
        ['IP / 상세 기기정보', '(수집되지 않음 -- 별도 개발 필요)']
      ].filter(([, v]) => v !== '' && v != null)
    });
  };
  const openRecoveryLogDetail = (log, cal) => {
    const pMap = (cal?.participants || []).reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
    const resolveParticipant = __deps.resolveLogParticipant || (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.resolveLogParticipant) || ((l, map) => (map && map[l.participantId]) || { name: '시스템', color: '#94A3B8' });
    const formatNote = __deps.formatDetailedLogNote || (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.formatDetailedLogNote) || (l => l.note || '');
    const p = resolveParticipant(log, pMap);
    const resource = log.resource && typeof log.resource === 'object' ? log.resource : null;
    // resource.resourceId는 tag_add/tag_remove 등 사진 관련 로그에서 그 사진이 올라온 채팅
    // 메시지의 id다. 같은 캘린더의 로드된 메시지 중에서 찾아 실제 이미지를 함께 보여준다 --
    // 못 찾으면(오래돼 이미 로컬에 없거나 삭제됨) 이미지 없이 나머지 정보만 보여준다.
    let images = [];
    if (resource?.resourceId) {
      const srcMsg = (messagesMap[selectedCalId] || []).find(m => m.id === resource.resourceId);
      const srcImages = srcMsg && Array.isArray(srcMsg.imageUrls) ? srcMsg.imageUrls : [];
      if (Number.isInteger(resource.imageIndex) && srcImages[resource.imageIndex]) images = [srcImages[resource.imageIndex]];
      else if (srcImages.length) images = srcImages;
    }
    // 옛 '로그' 탭(서버 감사 로그)이 이 팝업으로 통합됐다 -- activityLogs(위 rows)와
    // serverAuditLogs는 서로 다른 id 체계라 정확한 1:1 매칭은 불가능하므로, 같은 캘린더에서
    // 이 활동 로그와 시각이 가까운(±2분) 감사 로그를 "관련"으로 묶어 보여준다. 정확한 매칭이라고
    // 오인되지 않도록 "관련 서버 로그"라고 명확히 표시한다.
    const logTs = Number(log.timestamp) || 0;
    const relatedAuditLogs = logTs
      ? serverAuditLogs
          .filter(a => Math.abs((Number(a.receivedAt) || 0) - logTs) <= 2 * 60 * 1000)
          .sort((a, b) => Math.abs((Number(a.receivedAt) || 0) - logTs) - Math.abs((Number(b.receivedAt) || 0) - logTs))
          .slice(0, 3)
      : [];
    const auditRows = relatedAuditLogs.flatMap((a, idx) => [
      [`관련 서버 로그 ${idx + 1}`, `${a.action || '-'} · ${new Date(Number(a.receivedAt) || 0).toLocaleString('ko-KR')}`],
      ['  상태/시도 ID', `${a.status || '-'} / ${a.attemptId || '-'}`],
      ['  사용자', `${a.actorName || a.actorId || '익명'}${a.sessionId ? ` · 세션 ${a.sessionId}` : ''}`],
      [`  클라이언트/IP해시`, `${a.client || '-'} / ${a.ipHash || '-'}`]
    ]);
    setLogDetail({
      title: '복구 로그 상세',
      images,
      rows: [
        ['캘린더', cal ? `${cal.title} (${cal.id})` : selectedCalId],
        ['종류', log.type || ''],
        ['동작(action)', log.action || ''],
        ['담당자', p ? p.name : (log.participantId || '')],
        ['일정 날짜', log.date || ''],
        ['기록 시각', new Date(log.timestamp).toLocaleString('ko-KR')],
        ['내용', formatNote(log) || ''],
        ['원본 리소스 ID', resource?.resourceId || ''],
        ['리소스 출처', resource?.source || ''],
        ['이미지 인덱스', Number.isInteger(resource?.imageIndex) ? String(resource.imageIndex) : ''],
        ['로그 ID', log.id || ''],
        ...auditRows,
        ...(auditLoading ? [['관련 서버 로그', '불러오는 중...']] : [])
      ].filter(([, v]) => v !== '' && v != null)
    });
  };

  const handleRebuildPhotoIndex = (apply) => {
    const session = getAdminSession();
    if (!session?.password || !selectedCalId) {
      showAdminToast('관리자 세션 또는 선택된 캘린더가 없습니다.', 'error');
      return;
    }
    const label = apply ? '적용(쓰기)' : '미리보기(dry-run)';
    requestConfirm(
      'photoIndex 재구축 (' + label + ')',
      apply
        ? '"' + selectedCalId + '" 캘린더의 photoIndex를 chat∪memo∪meeting 기준으로 재구축합니다. anniversary 포스터 행은 제거됩니다. 계속할까요?'
        : '"' + selectedCalId + '" 캘린더 photoIndex를 읽기 전용으로 대조합니다. Firestore에는 쓰지 않습니다.',
      async () => {
        setPhotoIndexBusy(true);
        try {
          const report = await rebuildPhotoIndexRemote(session.password, selectedCalId, { apply: !!apply });
          setPhotoIndexReport(report);
          const gallery = report?.galleryIndexedPhotos ?? report?.indexedPhotos;
          showAdminToast(
            apply
              ? 'photoIndex 적용 완료 — 갤러리 ' + gallery + '장 (stale ' + (report?.staleRows || 0) + ' 삭제)'
              : 'dry-run — 갤러리 ' + gallery + '장 / 기존 ' + (report?.existingRows || 0) + ' / stale ' + (report?.staleRows || 0),
            'success'
          );
        } catch (err) {
          console.warn('photoIndex rebuild failed:', err);
          showAdminToast('photoIndex 재구축 실패: ' + (err.message || '오류'), 'error');
        } finally {
          setPhotoIndexBusy(false);
        }
      }
    );
  };
  const handlePrepareMediaIntegrity = (apply) => {
    const session = getAdminSession();
    if (!session?.password || !selectedCalId) {
      showAdminToast('관리자 세션 또는 선택된 캘린더가 없습니다.', 'error');
      return;
    }
    requestConfirm(
      apply ? '무결성 큐 생성 및 그래프 이관' : '사진 무결성 점검',
      apply
        ? '원본 메시지·사진 파일을 삭제하지 않습니다. 무결성 검토 큐와 항목별 백업을 만들고, assets/assetEdges 이중 기록 및 확인 가능한 레거시 댓글 복사만 진행할까요?'
        : 'Storage 메타데이터와 사진·태그·댓글 참조를 읽기 전용으로 대조할까요?',
      async () => {
        setIntegrityBusy(true);
        try {
          const report = await prepareMediaIntegrityReviewRemote(session.password, selectedCalId, {
            apply: !!apply, materializeGraph: !!apply, migrateLegacyComments: !!apply
          });
          setIntegrityReport(report);
          showAdminToast(apply
            ? `무결성 큐 생성 완료 — 검토 ${report?.findings || 0}건, 댓글 이관 ${report?.migratedComments || 0}건`
            : `무결성 점검 완료 — 검토 필요 ${report?.findings || 0}건`, 'success');
        } catch (err) {
          console.warn('media integrity review failed:', err);
          showAdminToast('무결성 점검 실패: ' + (err.message || '오류'), 'error');
        } finally {
          setIntegrityBusy(false);
        }
      }
    );
  };

  // New calendar creation modal (replaces window.prompt across this page)
  const [isCreateCalModalOpen, setIsCreateCalModalOpen] = React.useState(false);

  // Restore-mode confirmation phrase modal (replaces window.prompt)
  const [isRestorePhraseModalOpen, setIsRestorePhraseModalOpen] = React.useState(false);

  // Admin password change
  const [isChangePwOpen, setIsChangePwOpen] = React.useState(false);
  const [isHeaderCalPickerOpen, setIsHeaderCalPickerOpen] = React.useState(false);
  const [isAdminMenuOpen, setIsAdminMenuOpen] = React.useState(false);
  // Unified cross-calendar search: input popup + result page (non-null query -> show results page).
  // Query and its 캘린더/기간 filters are all mirrored into the URL (?search=&cal=&from=&to=) so
  // the results page is its own addressable/bookmarkable/shareable route rather than only living
  // in component state.
  const [isUnifiedSearchOpen, setIsUnifiedSearchOpen] = React.useState(false);
  const [unifiedSearchQuery, setUnifiedSearchQueryState] = React.useState(getAdminSearchQueryFromUrl);
  const [unifiedSearchCalFilter, setUnifiedSearchCalFilterState] = React.useState(() => getAdminSearchFilterFromUrl().calFilter);
  const [unifiedSearchDateStart, setUnifiedSearchDateStartState] = React.useState(() => getAdminSearchFilterFromUrl().dateStart);
  const [unifiedSearchDateEnd, setUnifiedSearchDateEndState] = React.useState(() => getAdminSearchFilterFromUrl().dateEnd);
  const pushSearchUrl = (overrides) => {
    const params = new URLSearchParams(window.location.search);
    const next = {
      search: 'query' in overrides ? overrides.query : unifiedSearchQuery,
      cal: 'calFilter' in overrides ? overrides.calFilter : unifiedSearchCalFilter,
      from: 'dateStart' in overrides ? overrides.dateStart : unifiedSearchDateStart,
      to: 'dateEnd' in overrides ? overrides.dateEnd : unifiedSearchDateEnd
    };
    if (next.search) params.set('search', next.search); else params.delete('search');
    if (next.cal && next.cal !== 'all') params.set('cal', next.cal); else params.delete('cal');
    if (next.from) params.set('from', next.from); else params.delete('from');
    if (next.to) params.set('to', next.to); else params.delete('to');
    const query = params.toString();
    window.history.pushState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  };
  const syncSelectedCalendarUrl = (calId, mode = 'replace') => {
    const isAdminPath = /(?:^|\/)admin(?:\/|$)/.test(window.location.pathname);
    const params = new URLSearchParams(window.location.search);
    if (!isAdminPath) {
      params.set('admin', '1');
      if (calId && isValidCalendarId(calId)) params.set('id', calId); else params.delete('id');
    } else {
      params.delete('admin');
      params.delete('id');
    }
    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
    if (mode === 'push') window.history.pushState({}, '', nextUrl);
    else window.history.replaceState({}, '', nextUrl);
  };
  const selectAdminCalendar = (calId, mode = 'replace') => {
    if (!isValidCalendarId(calId)) return;
    setSelectedCalId(calId);
    syncSelectedCalendarUrl(calId, mode);
    setAdminViewMode('calendar');
    setActiveTab(prev => (prev === 'settings' || prev === 'logs' || prev === 'recovery') ? prev : 'settings');
  };
  // Leaves a specific calendar's settings back to the calendar-agnostic tabs (통계/밈키보드/데이터풀).
  // The last-selected calendar id is kept (not cleared) so switching back to 'calendar' mode later
  // -- e.g. via the header picker -- returns to where the admin left off.
  const returnToGlobalAdminView = () => {
    setAdminViewMode('global');
    setActiveTab(prev => (prev === 'metrics' || prev === 'meme' || prev === 'datapool' || prev === 'macbackup') ? prev : 'metrics');
  };
  const setUnifiedSearchQuery = (query) => { setUnifiedSearchQueryState(query); pushSearchUrl({ query }); };
  const setUnifiedSearchCalFilter = (calFilter) => { setUnifiedSearchCalFilterState(calFilter); pushSearchUrl({ calFilter }); };
  const setUnifiedSearchDateStart = (dateStart) => { setUnifiedSearchDateStartState(dateStart); pushSearchUrl({ dateStart }); };
  const setUnifiedSearchDateEnd = (dateEnd) => { setUnifiedSearchDateEndState(dateEnd); pushSearchUrl({ dateEnd }); };
  React.useEffect(() => {
    const handlePop = () => {
      setUnifiedSearchQueryState(getAdminSearchQueryFromUrl());
      const f = getAdminSearchFilterFromUrl();
      setUnifiedSearchCalFilterState(f.calFilter);
      setUnifiedSearchDateStartState(f.dateStart);
      setUnifiedSearchDateEndState(f.dateEnd);
      setSelectedCalId(getAdminSelectedCalendarIdFromUrl('kkot'));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);
  const [currentPwInput, setCurrentPwInput] = React.useState('');
  const [newPwInput, setNewPwInput] = React.useState('');
  const [confirmPwInput, setConfirmPwInput] = React.useState('');
  const [pwError, setPwError] = React.useState('');
  const [isPwSubmitting, setIsPwSubmitting] = React.useState(false);

  const handleLogoutAdmin = () => {
    clearAdminSession();
    window.location.reload();
  };

  const resetChangePwForm = () => {
    setCurrentPwInput('');
    setNewPwInput('');
    setConfirmPwInput('');
    setPwError('');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isPwSubmitting) return;
    setPwError('');
    if (newPwInput.length < 6) {
      setPwError('새 비밀번호는 6자 이상이어야 합니다.');
      return;
    }
    if (newPwInput !== confirmPwInput) {
      setPwError('새 비밀번호가 서로 일치하지 않습니다.');
      return;
    }
    setIsPwSubmitting(true);
    try {
      const newHash = await sha256Hex(newPwInput.trim());
      const trimmedCurrent = currentPwInput.trim();
      await changeAdminPasswordRemote(trimmedCurrent, newHash);
      // The session's cached password (see getAdminSession) is what listAllCalendarsRemote
      // sends on every later call -- it has to be updated to the new one now, or the very next
      // dashboard refresh sends the now-stale old password and gets rejected.
      setAdminSession(newPwInput.trim());
      setIsChangePwOpen(false);
      resetChangePwForm();
      showAdminToast('비밀번호 변경완료', 'success');
    } catch (err) {
      console.warn('Admin password change failed:', err);
      setPwError(err?.message || '비밀번호 변경 중 오류가 발생했습니다.');
    } finally {
      setIsPwSubmitting(false);
    }
  };

  // 1. Cross-calendar list, via listAllCalendars (Cloud Function) instead of a direct Firestore
  // listener -- /calendars no longer grants the client SDK `list` (see firestore.rules), so this
  // is now the only way to get every calendar's data, and it requires the admin password the
  // session was unlocked with. Not a live listener anymore, so it's polled on an interval to
  // approximate the old real-time behavior, plus refreshTick lets callers (e.g. a manual
  // refresh action) force an immediate re-fetch.
  const [refreshTick, setRefreshTick] = React.useState(0);
  const refreshServerCalendars = () => setRefreshTick(tick => tick + 1);
  const [isAdminListLoading, setIsAdminListLoading] = React.useState(true);
  const adminListLastModifiedRef = React.useRef(0);
  const adminListModeRef = React.useRef('none');
  const adminSummaryInFlightRef = React.useRef(null);
  const selectedCalIdRef = React.useRef(selectedCalId);
  selectedCalIdRef.current = selectedCalId;
  React.useEffect(() => {
    let isMounted = true;
    let intervalId = null;
    const session = getAdminSession();
    if (!session) {
      setError('관리자 세션이 만료되었습니다. 다시 로그인해 주세요.');
      setIsAdminListLoading(false);
      return () => { isMounted = false; };
    }
    const applyList = (calendars, lastModified, mode) => {
      if (!isMounted) return;
      const lm = Number(lastModified) || 0;
      if (lm > 0) adminListLastModifiedRef.current = lm;
      adminListModeRef.current = mode || 'summary';
      setServerCalendars(cloneCalendarList(calendars || []).map(normalizeCalendarForSave));
      setLoadedAt(new Date());
      setError('');
      setIsAdminListLoading(false);
    };
    // The old dashboard started a selected-calendar REST request, the cross-calendar summary,
    // the full list, and N×2 subcollection count queries at the same time. On a slower device
    // that made the first render look frozen and multiplied Firestore/Functions load. Keep one
    // small list request in flight; detail/metrics hydration is explicitly sequenced below.
    const loadSummary = () => {
      if (adminSummaryInFlightRef.current) return adminSummaryInFlightRef.current;
      adminListModeRef.current = 'summary-loading';
      setIsAdminListLoading(true);
      const request = listAllCalendarsRemote(session.password, { mode: 'summary' })
        .then(result => {
          if (isMounted) applyList(result.calendars, result.lastModified, 'summary');
          return result;
        })
        .finally(() => {
          if (adminSummaryInFlightRef.current === request) adminSummaryInFlightRef.current = null;
        });
      adminSummaryInFlightRef.current = request;
      return request;
    };
    const loadViaRestFallback = async () => {
      const knownIds = ['cw', 'kkot', 'jhair'];
      const preferId = selectedCalIdRef.current || getAdminSelectedCalendarIdFromUrl('kkot');
      const ids = Array.from(new Set([preferId, ...knownIds].filter(Boolean)));
      const results = await Promise.all(ids.map(id => fetchSingleCalendarWithRest(id, 8000).catch(() => null)));
      const cals = results.filter(c => c && c.id).map(normalizeCalendarForSave);
      if (!isMounted || cals.length === 0) return false;
      adminListModeRef.current = 'rest-fallback';
      setServerCalendars(cloneCalendarList(cals));
      setLoadedAt(new Date());
      setError('');
      setIsAdminListLoading(false);
      return true;
    };
    loadSummary().catch(async (err) => {
      console.warn('listAllCalendars summary failed', err);
      if (!isMounted) return;
      const ok = await loadViaRestFallback();
      if (!ok && adminListModeRef.current === 'none') {
        setError(err.message || '대시보드 데이터를 불러오지 못했습니다.');
        setIsAdminListLoading(false);
      }
    });
    const startPoll = () => {
      if (intervalId) return;
      intervalId = setInterval(() => { loadSummary().catch(() => {}); }, 180000);
    };
    const stopPoll = () => { if (intervalId) { clearInterval(intervalId); intervalId = null; } };
    startPoll();
    const onVis = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') stopPoll();
      else { loadSummary().catch(() => {}); startPoll(); }
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => {
      isMounted = false; stopPoll();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    };
  }, [refreshTick]);

  React.useEffect(() => {
    if (activeTab !== 'metrics' && activeTab !== 'recovery') return;
    if (adminListModeRef.current === 'full') return;
    // Wait until the lightweight index has painted. This makes tab entry responsive even when
    // the full payload is large; the request itself is still cancellable at the state-apply
    // boundary so a quick tab switch cannot overwrite a newer summary.
    if (isAdminListLoading) return;
    const session = getAdminSession();
    if (!session) return;
    let cancelled = false;
    const run = () => listAllCalendarsRemote(session.password, { mode: 'full' })
      .then(result => {
        if (cancelled) return;
        adminListModeRef.current = 'full';
        if (result.lastModified) adminListLastModifiedRef.current = Number(result.lastModified) || 0;
        setServerCalendars(cloneCalendarList(result.calendars || []).map(normalizeCalendarForSave));
        setLoadedAt(new Date());
      }).catch(err => console.warn('admin full list', err));
    const idleId = typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(run, { timeout: 1200 })
      : window.setTimeout(run, 120);
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      else if (typeof window !== 'undefined') window.clearTimeout(idleId);
    };
  }, [activeTab, refreshTick, isAdminListLoading]);

  const calendarsList = React.useMemo(() => serverCalendars
    .filter(cal => cal && !isInternalTestCalendarId(cal.id))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)), [serverCalendars]);

  // Auto-select first calendar if selectedCalId is not valid/present in lists (fixes blank tab bug)
  React.useEffect(() => {
    if (calendarsList.length > 0) {
      const explicitUrlCalId = getAdminSelectedCalendarIdFromUrl('');
      const exists = calendarsList.some(c => c.id === selectedCalId);
      if (!exists) {
        // A bookmarked/admin-refreshed URL like ?admin=1&id=cw should not be overwritten
        // by the first partial list that arrives while the dashboard is still hydrating.
        if (explicitUrlCalId && selectedCalId === explicitUrlCalId && isAdminListLoading) {
          syncSelectedCalendarUrl(selectedCalId, 'replace');
          return;
        }
        selectAdminCalendar(calendarsList[0].id, 'replace');
      } else {
        syncSelectedCalendarUrl(selectedCalId, 'replace');
      }
    }
  }, [calendarsList, selectedCalId, isAdminListLoading]);

  // 2. Load Messages (Firestore snapshots or REST) -- capped per calendar (not truly unbounded)
  // so opening the admin dashboard doesn't download/live-sync a calendar's entire message
  // history forever; see the matching cap on GlobalSearchModal's own full-history search fetch.
  React.useEffect(() => {
    if (!selectedCalId) return;
    setAdminMessageLimit(ADMIN_MESSAGE_LIVE_LIMIT);
    setAdminMemoLimit(ADMIN_MEMO_LIVE_LIMIT);
  }, [selectedCalId]);

  React.useEffect(() => {
    if (!__fb() || !calendarsList.length) return;
    if (activeTab !== 'metrics' && activeTab !== 'recovery') return;
    if (adminListModeRef.current !== 'full') return;
    let cancelled = false;
    const ids = calendarsList.map(c => c.id).filter(Boolean);
    (async () => {
      const rows = await Promise.all(ids.map(async id => {
        const [mc, mm] = await Promise.all([
          fetchSubcollectionCount(id, 'messages'),
          fetchSubcollectionCount(id, 'memos')
        ]);
        return { id, mc, mm };
      }));
      if (cancelled) return;
      setAdminMsgTotal(prev => {
        const next = { ...prev };
        rows.forEach(({ id, mc }) => { if (mc != null) next[id] = mc; });
        return next;
      });
      setAdminMemoTotal(prev => {
        const next = { ...prev };
        rows.forEach(({ id, mm }) => { if (mm != null) next[id] = mm; });
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, [__fb(), activeTab, adminListModeRef.current, calendarsList.map(c => c.id).join('|')]);

  // Chat messages: only selected calendar while 채팅 tab is open
  React.useEffect(() => {
    if (activeTab !== 'logs' || !selectedCalId) return;

    if (__fb()) {
      // adminMessageLimit starts at ADMIN_MESSAGE_LIVE_LIMIT and only grows via the "더 보기"
      // button below -- without this .limit(), the query above was already fetching (and then
      // live-syncing forever) every message in the calendar's whole history the moment the 채팅
      // tab opened, regardless of what the load-more UI showed.
      const unsub = __fb().collection('calendars').doc(`cal_${selectedCalId}`).collection('messages')
        .orderBy('timestamp', 'desc')
        .limit(adminMessageLimit)
        .onSnapshot(snapshot => {
          const list = [];
          snapshot.forEach(doc => {
            const data = doc.data();
            if (data) list.push({ id: doc.id, ...data });
          });
          setMessagesMap(prev => ({
            ...prev,
            [selectedCalId]: list.sort((a, b) => b.timestamp - a.timestamp)
          }));
        }, err => {
          console.error(`Failed to load messages for ${selectedCalId}:`, err);
        });
      return () => unsub();
    }
    (async () => {
      try {
        const chat = await fetchAllChatMessagesRest(selectedCalId);
        const combined = (Array.isArray(chat) ? chat : []).sort((a, b) => b.timestamp - a.timestamp);
        setMessagesMap(prev => ({ ...prev, [selectedCalId]: combined }));
      } catch (e) {
        console.error(`Failed REST message fetch for ${selectedCalId}:`, e);
      }
    })();
  }, [selectedCalId, __fb(), activeTab, adminMessageLimit]);

  // 2b. Load memos (same live-listener pattern as messages above, same cap -- see adminMemoLimit)
  // -- powers the 통합검색 메모 탭
  React.useEffect(() => {
    if (activeTab !== 'logs' || !selectedCalId || !__fb()) return;
    const unsub = __fb().collection('calendars').doc(`cal_${selectedCalId}`).collection('memos')
      .orderBy('createdAt', 'desc')
      .limit(adminMemoLimit)
      .onSnapshot(snapshot => {
        const list = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          if (data) list.push({ id: doc.id, ...data });
        });
        setMemosMap(prev => ({ ...prev, [selectedCalId]: list }));
      }, err => {
        console.error(`Failed to load memos for ${selectedCalId}:`, err);
      });
    return () => unsub();
  }, [selectedCalId, __fb(), activeTab, adminMemoLimit]);

  // Link-preview cache stats only on metrics tab (egress rule)
  React.useEffect(() => {
    if (!__fb()) return;
    if (activeTab !== 'metrics') return;
    const unsub = __fb().collection('appConfig').doc('linkPreviewStats').onSnapshot(snap => {
      setLinkPreviewStats(snap.exists ? snap.data() : { cachedCount: 0, updatedAt: null });
    }, () => setLinkPreviewStats(null));
    return () => unsub && unsub();
  }, [__fb(), activeTab]);

  // Kakao Local search daily usage, loaded once (not tied to any single calendar)
  React.useEffect(() => {
    if (!__fb()) return;
    if (activeTab !== 'metrics') return;
    const unsub = __fb().collection('appConfig').doc('kakaoLocalSearchStats').onSnapshot(snap => {
      setKakaoSearchStats(snap.exists ? snap.data() : { dailyUsageBucket: null, dailyUsageCount: 0 });
    }, () => setKakaoSearchStats(null));
    return () => unsub && unsub();
  }, [__fb(), activeTab]);

  // Google Places search monthly usage, loaded once (not tied to any single calendar)
  React.useEffect(() => {
    if (!__fb()) return;
    if (activeTab !== 'metrics') return;
    const unsub = __fb().collection('appConfig').doc('googlePlacesSearchStats').onSnapshot(snap => {
      setGooglePlacesStats(snap.exists ? snap.data() : { monthlyUsageBucket: null, monthlyUsageCount: 0 });
    }, () => setGooglePlacesStats(null));
    return () => unsub && unsub();
  }, [__fb(), activeTab]);

  // Full, unbounded activity log history for the selected calendar -- only unifiedTimeline
  // (복구 탭's PITR replay) ever reads selectedCalActivityLogs, so this only needs to fetch
  // while that tab is actually open, not on every calendar switch made from 설정/통계/로그.
  const activityLogsCacheRef = React.useRef({});
  React.useEffect(() => {
    if (!selectedCalId || activeTab !== 'recovery') {
      if (activeTab !== 'recovery') setSelectedCalActivityLogs([]);
      return;
    }
    const cached = activityLogsCacheRef.current[selectedCalId];
    if (Array.isArray(cached)) {
      setSelectedCalActivityLogs(cached);
      return;
    }
    let isMounted = true;
    setSelectedCalActivityLogs([]);
    fetchActivityLogsFromFirestore(selectedCalId, 500).then(list => {
      activityLogsCacheRef.current[selectedCalId] = list;
      if (isMounted) setSelectedCalActivityLogs(list);
    });
    return () => { isMounted = false; };
  }, [selectedCalId, activeTab]);

  React.useEffect(() => {
    setTimelineSearchQuery('');
    setTimelineTypeFilter('all');
    setTimelineStartDate('');
    setTimelineEndDate('');
    setTimelineLimit(100);
  }, [selectedCalId]);

  // Sync Tab 2 form values when selectedCalId changes or serverCalendars list updates (avoiding wiping edits)
  React.useEffect(() => {
    const cal = serverCalendars.find(c => c.id === selectedCalId);
    if (cal) {
      const key = `${cal.id}_rev_${cal.revision || 0}`;
      if (lastSyncedRef.current !== key) {
        setCalTitle(cal.title);
        setCalDesc(cal.description || '');
	        setCalAccentColor(normalizeColorValue(cal.accentColor, getCalendarAccentColor(cal, serverCalendars.findIndex(c => c.id === cal.id))));
	        setCalParticipants(getActiveParticipants(cal));
	        setCalSettlementBaseBudget(Number(cal.settlementBaseBudget || 0).toLocaleString());
	        setCalExpenseCategories(getExpenseCategories(cal));
	        setNewExpenseCategoryName('');
	        setCalPlaceCategories(getPlaceCategories(cal));
	        setNewPlaceCategoryName('');
	        setNewPartName('');
        lastSyncedRef.current = key;
        settingsBaselineRef.current = {
          title: cal.title,
          description: cal.description || '',
          accentColor: normalizeColorValue(cal.accentColor, getCalendarAccentColor(cal, serverCalendars.findIndex(c => c.id === cal.id))),
          participants: getActiveParticipants(cal),
          settlementBaseBudget: Number(cal.settlementBaseBudget || 0),
          expenseCategories: getExpenseCategories(cal),
          placeCategories: getPlaceCategories(cal)
        };
      }
    }
  }, [selectedCalId, serverCalendars]);

  // Create new calendar from dashboard (via isCreateCalModalOpen modal, not window.prompt)
  const handleCreateNewCalendarFromAdmin = () => {
    setIsCreateCalModalOpen(true);
  };

  const submitCreateCalendar = async (rawId, rawTitle) => {
    const id = (rawId || '').trim();
    const titleVal = (rawTitle || '').trim();
    if (!id) return '캘린더 ID를 입력해 주세요.';
    if (!isValidCalendarId(id)) return '캘린더 ID는 영문, 숫자, -, _ 조합으로 입력해 주세요.';
    if (serverCalendars.some(c => c.id === id)) return '이미 존재하는 캘린더 ID입니다.';
    if (!titleVal) return '캘린더 제목을 입력해 주세요.';

    const now = Date.now();
    const newCal = {
      ...createDefaultCalendar(id),
      title: titleVal,
      description: `${titleVal} 참여자들의 일정 조율`,
      updatedAt: now,
      revision: 1
    };

    const saved = await pushSingleCloudCalendar(newCal, now, 18, null, 'replace');
    if (saved) {
      setServerCalendars(prev => [newCal, ...prev]);
      selectAdminCalendar(newCal.id, 'replace');
      setIsCreateCalModalOpen(false);
      showAdminToast('캘린더 생성완료', 'success');
      return '';
    }
    return '캘린더 생성에 실패했습니다.';
  };

  // Backup operations
  const handleDownloadBackup = async (calendarId = '') => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      if (!Array.isArray(calendarsList) || calendarsList.length === 0) {
        showAdminToast('백업할 데이터 없음', 'error');
        return;
      }
      showAdminToast('백업 파일을 생성하는 중입니다.', 'info', 1600);
      const payload = await createCalendarDataBackupPayload(calendarsList, calendarId);
      if (!payload.calendars.length) {
        showAdminToast('백업할 데이터 없음', 'error');
        return;
      }
      const suffix = calendarId || 'all';
      const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      downloadJsonFile(`calendar-backup-${suffix}-${timestamp}.json`, payload);
      showAdminToast(`${suffix} 백업 다운로드완료`);
    } catch (err) {
      console.error('handleDownloadBackup failed:', err);
      showAdminToast('백업 다운로드 실패', 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportClick = () => {
    if (backupBusy) return;
    if (!__fb() || !ENABLE_FIRESTORE_WRITES) {
      showAdminToast('쓰기 연결 없음', 'error');
      return;
    }
    if (!isRestoreMode) {
      showAdminToast('복구 모드 필요 (restore=1)', 'error', 6000);
      return;
    }
    setIsRestorePhraseModalOpen(true);
  };

  const submitRestorePhrase = (phrase) => {
    if (phrase !== '운영 데이터 복구') {
      return '확인 문구가 일치하지 않습니다. "운영 데이터 복구"를 정확히 입력해 주세요.';
    }
    setIsRestorePhraseModalOpen(false);
    importInputRef.current?.click();
    return '';
  };

  const performBackupRestore = async (entries) => {
    closeConfirmDialog();
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const result = await restoreCalendarBackupEntries(entries);
      if (!result || !result.ok) {
        const failedIds = (result?.failed || []).map(item => item.id).filter(Boolean).join(', ') || '복구';
        showAdminToast(`${failedIds} 실패`, 'error', 6000);
        return;
      }
      const restoredCalendars = (result.results || []).map(item => item.calendar).filter(Boolean);
      if (restoredCalendars.length > 0) {
        setServerCalendars(prev => mergeCalendarCollections(prev, restoredCalendars, { replaceMatchingId: true }));
      }
      showAdminToast('데이터 복구완료');
    } catch (err) {
      console.error('performBackupRestore failed:', err);
      showAdminToast('복구 실패', 'error', 6000);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const extractedEntries = extractCalendarBackupEntries(parsed);
      const { calendars, entries, error: validationError } = validateCalendarBackupEntries(extractedEntries);
      if (validationError) {
        showAdminToast(validationError, 'error', 6000);
        return;
      }
      const targetIds = calendars.map(calendar => calendar.id).join(', ');
      const hasCollections = Array.isArray(entries) && entries.some(entry => entry.collections && Object.keys(entry.collections || {}).length > 0);
      const message = `${targetIds} 데이터를 백업 파일 내용으로 복구합니다. 현재 Firestore 데이터가 해당 백업으로 교체됩니다.${hasCollections ? ' 채팅·메모·장소·사진·투표·정산·로그도 함께 복구됩니다.' : ''} 계속할까요?`;
      requestConfirm('데이터 복구 확인', message, () => performBackupRestore(entries));
    } catch (err) {
      console.error('Calendar backup import failed:', err);
      showAdminToast('복구 실패', 'error', 6000);
    }
  };

  // Tab 2 Profile Saving
  const handleSaveCalendarSettings = async () => {
    const cal = serverCalendars.find(c => c.id === selectedCalId);
    if (!cal) return;

    if (!calTitle.trim()) {
      showAdminToast('캘린더명 필요', 'error');
      return;
    }

    const activeParts = calParticipants.filter(p => !isTombstone(p));
    const activeNames = activeParts.map(p => p.name.trim().toLowerCase());
    if (new Set(activeNames).size !== activeNames.length) {
      showAdminToast('참여자 이름 중복', 'error');
      return;
    }

    const now = Date.now();
    const stampedCal = {
      ...cal,
      title: calTitle.trim(),
      description: calDesc.trim(),
	      accentColor: normalizeColorValue(calAccentColor, getCalendarAccentColor(cal, serverCalendars.findIndex(c => c.id === cal.id))),
	      participants: calParticipants,
	      settlementBaseBudget: Number((calSettlementBaseBudget || '').replace(/[^0-9]/g, '')) || 0,
	      expenseCategories: normalizeExpenseCategories(calExpenseCategories, { allowEmpty: true }),
	      placeCategories: normalizePlaceCategories(calPlaceCategories, { allowEmpty: true }),
	      updatedAt: now,
      revision: (cal.revision || 0) + 1
    };

    const baseline = settingsBaselineRef.current || cal;
    const settingsFields = diffCalendarSettingsFields(baseline, stampedCal, [
      'title', 'description', 'accentColor', 'participants', 'expenseCategories', 'placeCategories', 'settlementBaseBudget'
    ]);
    if (!settingsFields.length) {
      showAdminToast('변경된 설정이 없습니다.', 'info');
      return;
    }

    const saved = await pushSingleCloudCalendar(stampedCal, now, 18, null, 'settings', [], { settingsFields });
    if (saved) {
      setServerCalendars(prev => prev.map(c => c.id === selectedCalId ? stampedCal : c));
      settingsBaselineRef.current = {
        title: stampedCal.title,
        description: stampedCal.description || '',
        accentColor: stampedCal.accentColor,
        participants: stampedCal.participants,
        settlementBaseBudget: stampedCal.settlementBaseBudget,
        expenseCategories: stampedCal.expenseCategories,
        placeCategories: stampedCal.placeCategories
      };
      showAdminToast('설정 저장완료', 'success');
    } else {
      showAdminToast('설정 저장 실패', 'error');
    }
  };

  const handleAddPart = () => {
    const latest = newPartNameRef.current ? newPartNameRef.current.value : newPartName;
    const trimmed = sanitizeText(latest, 40);
    if (!trimmed) return;
    const newPart = {
      id: `${selectedCalId}_p_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: trimmed,
      color: normalizeColorValue(PRESET_COLORS[calParticipants.filter(p => !isTombstone(p)).length % PRESET_COLORS.length]),
      updatedAt: Date.now()
    };
    setCalParticipants(prev => [...prev, newPart]);
    setNewPartName('');
    if (newPartNameRef.current) newPartNameRef.current.value = '';
  };

	  const handleUpdatePart = (partId, patch) => {
	    setCalParticipants(prev => prev.map(p => p.id === partId ? { ...p, ...patch, updatedAt: Date.now() } : p));
	  };
	  const handleAddExpenseCategory = () => {
	    const trimmed = sanitizeText(newExpenseCategoryName, 24);
	    if (!trimmed) return;
	    const slug = trimmed.toLowerCase().replace(/[^a-z0-9가-힣_-]/g, '').slice(0, 24) || `cat_${Date.now()}`;
	    const idBase = `custom_${slug}`;
	    const existingIds = new Set(calExpenseCategories.map(category => category.id));
	    const id = existingIds.has(idBase) ? `${idBase}_${Date.now().toString(36).slice(-4)}` : idBase;
	    setCalExpenseCategories(prev => [...prev, {
	      id,
	      name: trimmed,
	      color: normalizeColorValue(PRESET_COLORS[prev.length % PRESET_COLORS.length], 'var(--text-muted)')
	    }]);
	    setNewExpenseCategoryName('');
	  };
	  const handleUpdateExpenseCategory = (categoryId, patch) => {
	    setCalExpenseCategories(prev => prev.map(category => category.id === categoryId ? {
	      ...category,
	      ...patch,
	      name: patch.name != null ? sanitizeText(patch.name, 24) : category.name,
	      color: patch.color != null ? normalizeColorValue(patch.color, category.color) : category.color
	    } : category));
	  };
	  const handleRemoveExpenseCategory = categoryId => {
	    const target = calExpenseCategories.find(c => c.id === categoryId);
	    const nameText = target ? target.name : '항목';
	    requestConfirm(
	      '지출 항목 삭제',
	      `"${nameText}" 지출 항목을 삭제하시겠습니까?`,
	      () => {
	        setCalExpenseCategories(prev => {
	          const next = prev.filter(category => category.id !== categoryId);
	          return next.length ? next : DEFAULT_EXPENSE_CATEGORIES;
	        });
	      }
	    );
	  };
	  const handleAddPlaceCategory = () => {
	    const trimmed = sanitizeText(newPlaceCategoryName, 24);
	    if (!trimmed) return;
	    const slug = trimmed.toLowerCase().replace(/[^a-z0-9가-힣_-]/g, '').slice(0, 24) || `cat_${Date.now()}`;
	    const idBase = `custom_${slug}`;
	    const existingIds = new Set(calPlaceCategories.map(category => category.id));
	    const id = existingIds.has(idBase) ? `${idBase}_${Date.now().toString(36).slice(-4)}` : idBase;
	    setCalPlaceCategories(prev => [...prev, {
	      id,
	      name: trimmed,
	      color: normalizeColorValue(PRESET_COLORS[prev.length % PRESET_COLORS.length], 'var(--text-muted)')
	    }]);
	    setNewPlaceCategoryName('');
	  };
	  const handleUpdatePlaceCategory = (categoryId, patch) => {
	    setCalPlaceCategories(prev => prev.map(category => category.id === categoryId ? {
	      ...category,
	      ...patch,
	      name: patch.name != null ? sanitizeText(patch.name, 24) : category.name,
	      color: patch.color != null ? normalizeColorValue(patch.color, category.color) : category.color
	    } : category));
	  };
	  const handleRemovePlaceCategory = categoryId => {
	    const target = calPlaceCategories.find(c => c.id === categoryId);
	    const nameText = target ? target.name : '항목';
	    requestConfirm(
	      '장소 항목 삭제',
	      `"${nameText}" 장소 항목을 삭제하시겠습니까?`,
	      () => {
	        setCalPlaceCategories(prev => {
	          const next = prev.filter(category => category.id !== categoryId);
	          return next.length ? next : DEFAULT_PLACE_CATEGORIES;
	        });
	      }
	    );
	  };

	  // Delete Poll from Admin Page
  const handleDeletePollFromAdminPage = (calId, poll) => {
    requestConfirm('투표 삭제', `"${poll.title}" 투표를 삭제하시겠습니까?`, () => {
      closeConfirmDialog();
      const targetCal = serverCalendars.find(c => c.id === calId);
      if (!targetCal) return;

      const now = Date.now();
      // Tombstone (mark deletedAt) rather than filter the poll out of the array: saveMode
      // 'polls' merges via mergePolls, which unions this calendar's polls with whatever's
      // still on the server by ID -- a poll simply missing from the outgoing payload looks
      // like "no change" to that union, not "delete", so the server's copy survives and
      // resurrects it. mergePollRecord already carries deletedAt through merges, so marking
      // it here is what actually sticks.
      const nextPolls = (targetCal.polls || []).map(p => p.id === poll.id ? { ...p, deletedAt: now, updatedAt: now } : p);
      const updatedCal = {
        ...targetCal,
        polls: nextPolls,
        updatedAt: now,
        revision: (targetCal.revision || 0) + 1
      };

      pushSingleCloudCalendar(updatedCal, now, 18, null, 'polls').then(saved => {
        if (saved) {
          setServerCalendars(prev => prev.map(c => c.id === calId ? updatedCal : c));
          showAdminToast('투표 삭제완료', 'success');
        } else {
          showAdminToast('투표 삭제 실패', 'error');
        }
      });
    });
  };

  // Point-in-time Recovery implementation (includes schedule, polls AND chat messages)
  const handleRestoreToLogTimestamp = (calId, log) => {
    const cal = serverCalendars.find(c => c.id === calId);
    if (!cal) return;

    const timeLabel = formatRegisteredAt(log.timestamp);
    const typeLabel = log.type === 'chat' ? '채팅 발송' :
                      log.action === 'create' ? '일정 등록' :
                      log.action === 'update' ? '일정 변경' :
                      log.action === 'delete' ? '일정 삭제' :
                      log.action === 'poll_create' ? '투표 생성' :
                      log.action === 'poll_vote' ? '투표 진행' :
                      log.action === 'poll_cancel' ? '투표 취소' :
                      log.action === 'expense_create' ? '지출/수입 등록' :
                      log.action === 'expense_update' ? '지출/수입 수정' :
                      log.action === 'expense_delete' ? '지출/수입 삭제' :
                      log.action === 'meeting_confirm' ? '모임 확정' :
                      log.action === 'meeting_cancel' ? '모임 확정 취소' :
                      log.action === 'tag_add' ? '사진 태그 추가' :
                      log.action === 'tag_remove' ? '사진 태그 삭제' :
                      log.action === 'memo_create' ? '메모 추가' :
                      log.action === 'memo_update' ? '메모 변경' :
                      log.action === 'memo_delete' ? '메모 삭제' :
                      log.action === 'place_create' ? '장소 등록' :
                      log.action === 'place_update' ? '장소 수정' :
                      log.action === 'place_delete' ? '장소 삭제' : '활동';

    const msg = `[${calId}] 시점 데이터 전체 복구 (타겟 로그: [${timeLabel}] [${typeLabel}]) — 이 시점으로 데이터를 복구하시겠습니까? 이 시점 이후 등록된 모든 일정/투표 롤백과 동시에, 이 시간 이후 전송된 모든 채팅 메시지도 서버에서 영구적으로 삭제됩니다.`;
    requestConfirm('시점 데이터 복구', msg, async () => {
      closeConfirmDialog();
      try {
        const fullLogs = calId === selectedCalId ? selectedCalAllActivityLogs : await fetchActivityLogsFromFirestore(calId);
        const restoredCal = rebuildCalendarToTimestamp(cal, log.timestamp, fullLogs);
        const now = Date.now();

        // Save rolled-back calendar
        const calSaved = await pushSingleCloudCalendar(restoredCal, now, 18, null, 'restore');
        if (!calSaved) {
          showAdminToast('데이터 복구 실패', 'error');
          return;
        }

        // Delete messages sent after log.timestamp
        const messages = messagesMap[calId] || [];
        const messagesToDelete = messages.filter(m => m.timestamp > log.timestamp);
        for (const mToDelete of messagesToDelete) {
          let deleted = false;
          const deletedResult = await writeAdminCollection('messages', calId, mToDelete.id, null, 'delete', 'PITR 메시지 삭제');
          deleted = Boolean(deletedResult?.success);
          if (!deleted) deleted = await deleteMessageRest(calId, mToDelete.id);
          if (!deleted) throw new Error(`PITR message delete failed: ${mToDelete.id}`);
        }

        // Delete activity log entries recorded after log.timestamp, matching the message cleanup above
        const logDeleteResult = await deleteActivityLogsAfterTimestamp(calId, fullLogs, log.timestamp);
        if (logDeleteResult?.failed?.length) {
          throw new Error(`PITR activity log delete failed: ${logDeleteResult.failed.join(', ')}`);
        }

        // Sync local state
        setServerCalendars(prev => prev.map(c => c.id === calId ? restoredCal : c));
        setMessagesMap(prev => ({
          ...prev,
          [calId]: (prev[calId] || []).filter(m => m.timestamp <= log.timestamp)
        }));
        setSelectedCalActivityLogs(prev => prev.filter(l => getActivityLogStamp(l) <= log.timestamp));

        showAdminToast('시점 복구완료', 'success');
      } catch (err) {
        console.error('Unified PITR failed:', err);
        showAdminToast('복구 오류', 'error');
      }
    });
  };

  // Message deletion from Admin Page
  const performDeleteMessage = async (calId, msg) => {
    closeConfirmDialog();
    try {
      const deleted = await writeAdminCollection('messages', calId, msg.id, null, 'delete', '관리자 채팅 삭제');
      if (deleted?.success) {
        // Files stay: a re-upload reuses the stored original, so another record (in this or the
        // photo's album) may still show it. The guarded delete only knows the active calendar.
        showAdminToast(deleted.queued ? '연결되면 삭제됩니다.' : '삭제완료', deleted.queued ? 'info' : 'success');
        setMessagesMap(prev => ({
          ...prev,
          [calId]: (prev[calId] || []).filter(m => m.id !== msg.id)
        }));
      } else {
        showAdminToast('삭제 실패', 'error');
      }
    } catch (e) {
      console.error(e);
      showAdminToast('삭제 실패', 'error');
    }
  };

  const handleDeleteMessageDirect = (calId, msg) => {
    const txt = `[${calId}] 다음 채팅을 삭제하시겠습니까? "${msg.text || '[사진]'}"`;
    requestConfirm('채팅 삭제', txt, () => performDeleteMessage(calId, msg));
  };

  // Calculations for Tab 1
  const dashboard = React.useMemo(() => buildAdminDashboardMetrics(calendarsList), [calendarsList]);
  const adminUpdatedText = loadedAt ? loadedAt.toLocaleString('ko-KR') : '불러오는 중';

  // Merge messages across all calendars for Tab 1 feed
  const allMergedMessages = React.useMemo(() => Object.entries(messagesMap).flatMap(([calId, list]) =>
    list.map(m => ({ ...m, calId }))
  ).sort((a, b) => b.timestamp - a.timestamp), [messagesMap]);

  const filteredMessages = React.useMemo(() => allMergedMessages.filter(msg => {
    if (selectedCalId && msg.calId !== selectedCalId) return false;
    const cal = serverCalendars.find(c => c.id === msg.calId);
    const pMap = (cal?.participants || []).reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
    const p = pMap[msg.participantId];
    const author = p?.name || '알수없음';
    const query = chatSearchQuery.toLowerCase();
    return author.toLowerCase().includes(query) || (msg.text || '').toLowerCase().includes(query);
  }), [allMergedMessages, chatSearchQuery, selectedCalId, serverCalendars]);

  const selectedCal = serverCalendars.find(c => c.id === selectedCalId);

  // Union of the activityLogs subcollection (source of truth going forward) with any legacy
  // embedded calendar.activityLogs still present for calendars that haven't self-healed yet.
  const selectedCalAllActivityLogs = React.useMemo(() => {
    const byId = new Map();
    getCalendarActivityLogs(selectedCal).forEach(log => { if (log?.id) byId.set(log.id, log); });
    (selectedCalActivityLogs || []).forEach(log => { if (log?.id) byId.set(log.id, log); });
    return Array.from(byId.values());
  }, [selectedCal, selectedCalActivityLogs]);

  // Build Unified chronological timeline logs for Tab 3 (Recovery)
  const unifiedTimeline = React.useMemo(() => {
    if (!selectedCal) return [];

    // 1. Calendar / Poll Activity Logs
    const calLogs = [...selectedCalAllActivityLogs].map(l => ({
      id: l.id,
      type: 'activity',
      action: l.action,
      timestamp: l.timestamp,
      participantId: l.participantId,
      date: l.date,
      note: l.note || (l.date ? formatShortDateWithDayName(l.date) : ''),
      raw: l
    }));

    // 2. Chat / Comment Logs
    const chatLogs = (messagesMap[selectedCalId] || []).map(m => ({
      id: m.id,
      type: 'chat',
      action: 'chat_send',
      timestamp: m.timestamp,
      participantId: m.participantId,
      note: m.text || '[사진 첨부됨]',
      raw: m
    }));

    // Sort chronologically descending
    return [...calLogs, ...chatLogs].sort((a, b) => b.timestamp - a.timestamp);
  }, [selectedCal, selectedCalAllActivityLogs, messagesMap[selectedCalId]]);

  // Filtered timeline based on user inputs
  const filteredTimeline = React.useMemo(() => {
    return unifiedTimeline.filter(log => {
      // 1. Type Filter
      if (timelineTypeFilter !== 'all' && log.type !== timelineTypeFilter) {
        return false;
      }

      // 2. Date Range Filter
      if (timelineStartDate) {
        const startMs = new Date(timelineStartDate + 'T00:00:00').getTime();
        if (log.timestamp < startMs) return false;
      }
      if (timelineEndDate) {
        const endMs = new Date(timelineEndDate + 'T23:59:59').getTime();
        if (log.timestamp > endMs) return false;
      }

      // 3. Keyword Search
      if (timelineSearchQuery.trim()) {
        const query = timelineSearchQuery.toLowerCase().trim();
        
        const resolveParticipant = __deps.resolveLogParticipant || (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.resolveLogParticipant) || ((l, map) => (map && map[l.participantId]) || { name: '시스템', color: '#94A3B8' });
        const formatNote = __deps.formatDetailedLogNote || (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.formatDetailedLogNote) || (l => l.note || '');
        const pMap = (selectedCal?.participants || []).reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
        const p = resolveParticipant(log, pMap);
        const participantName = (p.name || '').toLowerCase();
        const note = (formatNote(log) || '').toLowerCase();
        
        const actLabel = log.type === 'chat' ? '채팅 전송' :
                         {
                           create: '일정 등록', update: '일정 수정', delete: '일정 삭제',
                           poll_create: '투표 생성', poll_vote: '투표 진행', poll_cancel: '투표 취소',
                           expense_create: '지출/수입 등록', expense_update: '지출/수입 수정', expense_delete: '지출/수입 삭제',
                           tag_add: '사진 태그 추가', tag_remove: '사진 태그 삭제',
                           meeting_confirm: '모임 확정', meeting_cancel: '모임 확정 취소',
                           memo_create: '메모 추가', memo_update: '메모 변경', memo_delete: '메모 삭제',
                           place_create: '장소 등록', place_update: '장소 수정', place_delete: '장소 삭제'
                         }[log.action] || '활동';
        const actionText = actLabel.toLowerCase();

        if (!participantName.includes(query) && !note.includes(query) && !actionText.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [unifiedTimeline, timelineTypeFilter, timelineStartDate, timelineEndDate, timelineSearchQuery, selectedCal]);

  React.useEffect(() => {
    try {
      sessionStorage.removeItem('gather_admin_collapsed_sections_v1');
    } catch (e) {}
  }, []);

  // Each collapsible section's header/action element carries an explicit data-collapse-anchor
  // marker (set directly in its JSX below) instead of being located by matching its title text
  // against a known-titles list -- the old text-matching approach picked up the WRONG element
  // whenever a section's own body text happened to contain another section's title as a
  // substring (e.g. the 타임라인 복구 warning banner's copy mentions "채팅 로그", so the button
  // ended up attached to the banner instead of the actual title). The explicit marker also lets
  // the toggle button be anchored inside a small nested group (e.g. next to the 채팅 로그 search
  // input) rather than always the section's own first direct child.
  React.useEffect(() => {
    const root = document.querySelector('.admin-scope');
    if (!root) return;

    const storageKey = 'gather_admin_collapsed_sections_v2';
    let storage = null;
    try {
      storage = typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null;
    } catch (e) {
      storage = null;
    }
    const readCollapsed = () => {
      if (!storage) return {};
      try {
        return JSON.parse(storage.getItem(storageKey) || '{}');
      } catch (e) {
        return {};
      }
    };
    const writeCollapsed = value => {
      if (!storage) return;
      try {
        storage.setItem(storageKey, JSON.stringify(value));
      } catch (e) {}
    };
    const makeToggleButton = label => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'section-toggle-btn admin-section-toggle-btn';
      button.setAttribute('aria-label', `${label} 접기/펼치기`);
      button.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke="none" d="M0 0h24v24H0z" fill="none"></path><path d="M6 9l6 6l6 -6"></path></svg>';
      return button;
    };

    const applyAnchor = anchor => {
      const section = anchor.closest('section');
      const collapseKey = anchor.dataset.collapseKey;
      if (!section || !collapseKey) return;

      // The anchor may be nested a level or two inside the section (e.g. the small
      // input+arrow group in 채팅 로그) -- walk up to the section's own direct child so we
      // know which sibling(s) to hide when collapsed.
      let headerRow = anchor;
      while (headerRow.parentElement && headerRow.parentElement !== section) {
        headerRow = headerRow.parentElement;
      }
      if (headerRow.parentElement !== section) return;

      const sectionKey = `${activeTab}:${selectedCalId || 'all'}:${collapseKey}`;
      section.classList.add('admin-collapsible-section');
      section.dataset.adminCollapseKey = sectionKey;
      headerRow.classList.add('admin-collapsible-header');

      let button = anchor.querySelector(':scope > .admin-section-toggle-btn');
      if (!button) {
        button = makeToggleButton(anchor.dataset.collapseLabel || collapseKey);
        anchor.appendChild(button);
      }

      const directChildren = Array.from(section.children);
      const sync = () => {
        const collapsed = !!readCollapsed()[sectionKey];
        section.classList.toggle('admin-section-collapsed', collapsed);
        button.classList.toggle('is-collapsed', collapsed);
        button.setAttribute('aria-expanded', String(!collapsed));
        directChildren.forEach(child => {
          if (child !== headerRow) child.hidden = collapsed;
        });
      };

      button.onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        const next = readCollapsed();
        next[sectionKey] = !next[sectionKey];
        writeCollapsed(next);
        sync();
      };
      sync();
    };

    const frame = requestAnimationFrame(() => {
      Array.from(root.querySelectorAll('[data-collapse-anchor]')).forEach(applyAnchor);
    });
    return () => cancelAnimationFrame(frame);
  }, [
    activeTab,
    selectedCalId,
    calendarsList.length,
    dashboard.totalSchedules,
    dashboard.totalPolls,
    filteredMessages.length,
    unifiedTimeline.length,
    isRestoreMode
  ]);

  // =====================================================================
  // Supabase Design System Palette (Light)
  // =====================================================================
  const styles = {
    dashboard: {
      color: 'var(--text-main)',
      minHeight: '100vh',
      fontFamily: 'var(--font-sans)',
      width: '100%',
      maxWidth: '100%',
      overflowX: 'hidden'
    },
    content: {
      padding: '10px 0px',
      width: '100%',
      maxWidth: '100%',
      overflowX: 'hidden'
    },
    topBar: {
      backgroundColor: '#FFFFFF',
      borderBottom: '1px solid var(--border-subtle)',
      // Body keeps the requested 24px admin padding; the top bar absorbs that
      // safe area with its own white background so the header never shows a gray strip.
      margin: '-24px 0 0',
      paddingTop: '24px',
      boxSizing: 'border-box',
      maxWidth: '100%',
      overflowX: 'hidden'
    },
    header: {
      padding: '20px 16px'
    },
    title: {
      fontSize: '1.35rem',
      fontWeight: '800',
      color: 'var(--text-main)',
      display: 'flex',
      alignItems: 'center',
      gap: '8px'
    },
    desc: {
      fontSize: 'var(--font-size-md)',
      color: 'var(--text-muted)',
      marginTop: '4px'
    },
    tabBar: {
      display: 'grid',
      gridTemplateColumns: `repeat(${adminViewMode === 'global' ? 5 : 3}, minmax(0, 1fr))`,
      gap: 0,
      borderTop: '1px solid var(--border-subtle)',
      padding: '6px 12px 0 12px',
      minWidth: 0
    },
    tabButton: (isActive) => ({
      padding: '12px 16px',
      fontSize: 'var(--font-size-base)',
      fontWeight: 'bold',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      minWidth: 0,
      width: '100%',
      border: 'none',
      background: 'none',
      color: isActive ? 'var(--status-green)' : 'var(--text-muted)',
      borderBottom: isActive ? '3px solid var(--status-green)' : '3px solid transparent',
      backgroundColor: isActive ? '#ECFDF5' : 'transparent',
      borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
      cursor: 'pointer',
      outline: 'none',
      transition: 'all 0.2s ease',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '4px'
    }),
    card: {
      backgroundColor: '#FFFFFF',
      border: 'none',
      borderRadius: 0,
      padding: '14px 24px 24px',
      boxShadow: 'rgba(0, 0, 0, 0.05) 0px 2px 4px'
    },
    cardTitle: {
      fontSize: '0.96rem',
      fontWeight: '800',
      color: 'var(--text-main)',
      margin: '0 0 16px 0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '8px',
      borderBottom: '1px solid var(--border-subtle)',
      paddingBottom: '10px'
    },
    metricValue: {
      fontSize: '1.6rem',
      fontWeight: '800',
      color: 'var(--text-main)',
      marginTop: '0'
    }
  };

  // Peekalink free-plan usage this hour -- surfaced as a 데이터 사용량 card below (alongside
  // Firestore/GitHub Pages quotas) rather than its own gauge in 외부 서비스 연동 현황, so every
  // external-limit number lives in one place. The stored bucket only reflects the CURRENT hour
  // if it matches now -- an older bucket means no calls have happened yet this hour, so usage
  // reads as 0 rather than a stale prior count.
  const peekalinkCurrentBucket = Math.floor(Date.now() / PEEKALINK_HOUR_BUCKET_MS);
  const peekalinkHourlyUsage = (linkPreviewStats && linkPreviewStats.hourlyUsageBucket === peekalinkCurrentBucket)
    ? (linkPreviewStats.hourlyUsageCount || 0) : 0;
  const peekalinkUsagePercent = Math.min(100, Math.round(peekalinkHourlyUsage / PEEKALINK_FREE_HOURLY_LIMIT * 100));
  const peekalinkRemaining = Math.max(0, PEEKALINK_FREE_HOURLY_LIMIT - peekalinkHourlyUsage);

  // 일정 데이터의 5000건 캡은 캘린더 1개 문서당 개별 적용 (전체 합산이 아님) -- 가장 사용량이
  // 많은 캘린더를 기준으로 하나의 카드에 요약해서 보여주고, 캘린더별 세부 수치는 아래
  // "캘린더별 세부 통계"에서 확인 가능.
  const worstAvailabilityStat = dashboard.calendarStats.reduce((worst, stat) => {
    const count = Array.isArray(stat.calendar.availabilities) ? stat.calendar.availabilities.length : 0;
    return (!worst || count > worst.count) ? { stat, count } : worst;
  }, null);
  const worstAvailabilityCount = worstAvailabilityStat ? worstAvailabilityStat.count : 0;
  const worstAvailabilityLabel = worstAvailabilityStat ? (worstAvailabilityStat.stat.calendar.title || worstAvailabilityStat.stat.calendar.id) : '';

  // Kakao Local (지도 검색) daily usage -- Kakao's exact free-quota ceiling isn't hardcoded here
  // (it depends on the connected Kakao Developers app's own plan/quota settings, which can change
  // independently of this code), so this card shows the raw call count only and points to the
  // 카카오 콘솔 쿼터 메뉴 for the actual limit rather than risking a stale/wrong number giving a
  // false sense of safety margin.
  // Must match the +9h KST offset incrementKakaoLocalSearchStat uses server-side (functions/
  // index.js), or this card would show "0건" for several hours around KST midnight even right
  // after a real search -- toISOString() alone is UTC regardless of the browser's local timezone.
  const kakaoTodayBucket = todaySeoulDateKey();
  const kakaoDailyUsage = (kakaoSearchStats && kakaoSearchStats.dailyUsageBucket === kakaoTodayBucket)
    ? (kakaoSearchStats.dailyUsageCount || 0) : 0;

  // Google Places (해외 장소 검색 폴백, 카카오 검색이 0건일 때만 호출) monthly usage -- unlike
  // Kakao this is a genuinely paid API past its free SKU threshold, so this card exists mainly as
  // an early-warning signal rather than a hard limit display (the real number lives in Google
  // Cloud 콘솔's billing view, which can change independently of this code).
  const googlePlacesThisMonthBucket = seoulMonthKey();
  const googlePlacesMonthlyUsage = (googlePlacesStats && googlePlacesStats.monthlyUsageBucket === googlePlacesThisMonthBucket)
    ? (googlePlacesStats.monthlyUsageCount || 0) : 0;

  const fullServiceUsage = [
    ...dashboard.serviceUsage,
    {
      label: 'Peekalink API (이번 시간)',
      used: `${peekalinkHourlyUsage}건`,
      limit: `${PEEKALINK_FREE_HOURLY_LIMIT}건/시간`,
      remaining: `${peekalinkRemaining}건 (매 정시 초기화)`,
      percent: peekalinkUsagePercent,
      note: '무료 요금제는 누적 소진이 아닌 시간당 rate limit이며, 동일 URL의 반복 조회는 집계에서 제외'
    },
    {
      label: '카카오맵 지도 검색 (오늘)',
      used: `${kakaoDailyUsage}건`,
      limit: '카카오 콘솔에서 확인',
      remaining: '자정(UTC) 초기화',
      percent: null,
      note: '정확한 무료 한도는 카카오 개발자 콘솔 → 해당 앱 → 쿼터 메뉴에서 확인해 주세요. 성공/실패 요청 모두 집계됩니다.'
    },
    {
      label: '구글 장소 검색 (이번 달, 해외 장소 폴백)',
      used: `${googlePlacesMonthlyUsage}건`,
      limit: '유료 API - Google Cloud 콘솔에서 확인',
      remaining: '매월 1일 초기화',
      percent: null,
      note: '카카오 검색이 0건일 때만 호출되는 해외 장소 폴백입니다. 월 무료 호출 한도를 넘으면 과금되니, 정확한 한도/비용은 Google Cloud 콘솔 → Places API 청구 내역에서 확인해 주세요.'
    },
    {
      label: '일정 데이터 (5,000건 캡)',
      used: worstAvailabilityStat ? `${worstAvailabilityCount.toLocaleString()}건 (${worstAvailabilityLabel})` : '0건',
      limit: '5,000건/캘린더',
      remaining: `${Math.max(0, 5000 - worstAvailabilityCount).toLocaleString()}건`,
      percent: Math.min(100, Math.round(worstAvailabilityCount / 5000 * 100)),
      note: '전체 합산이 아닌 캘린더 1개당 개별 적용되는 캡이며, 가장 사용량이 많은 캘린더 기준 (세부 수치는 캘린더별 세부 통계 참고)'
    }
  ];

  if (unifiedSearchQuery !== null) {
    return /*#__PURE__*/React.createElement(AdminUnifiedSearchResultsView, {
      query: unifiedSearchQuery,
      calendarsList: calendarsList,
      messagesMap: messagesMap,
      memosMap: memosMap,
      calFilter: unifiedSearchCalFilter,
      dateStart: unifiedSearchDateStart,
      dateEnd: unifiedSearchDateEnd,
      onCalFilterChange: setUnifiedSearchCalFilter,
      onDateStartChange: setUnifiedSearchDateStart,
      onDateEndChange: setUnifiedSearchDateEnd,
      onBack: () => setUnifiedSearchQuery(null)
    });
  }

  return /*#__PURE__*/React.createElement("div", {
    className: "admin-scope",
    style: styles.dashboard
  },
    /* Toast Alert */
    toast && /*#__PURE__*/React.createElement("div", {
      className: `toast ${toast.type === 'error' ? 'is-delete' : 'is-success'} ${toast.isExiting ? 'is-exiting' : ''}`
    }, /*#__PURE__*/React.createElement("span", {
      className: "toast-message"
    }, toast.message), toast.onAction && /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => {
        const action = toast.onAction;
        if (toastControllerRef.current && typeof toastControllerRef.current.dismissToast === 'function') {
          toastControllerRef.current.dismissToast();
        }
        Promise.resolve(action()).catch(console.warn);
      },
      className: "toast-action"
    }, toast.actionLabel || "되돌리기")),

    /* Header + Tabs, attached into one flush top bar (no outer box/margin, like the main
       app's fixed header + .main-menu-bar underneath it) */
    /*#__PURE__*/React.createElement("div", { className: "admin-top-bar", style: styles.topBar },
      /*#__PURE__*/React.createElement("header", {
        className: "admin-header",
        style: styles.header
      },
        /*#__PURE__*/React.createElement("div", { className: "admin-header-title" },
          /*#__PURE__*/React.createElement("div", { style: styles.title },
            "렛츠 캘린더 ",
            /*#__PURE__*/React.createElement("span", {
              style: {
                fontSize: 'var(--font-size-xs)', fontWeight: 800, padding: '3px 10px', borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--text-main)', color: '#FFFFFF', letterSpacing: '0.02em'
              }
            }, "Admin")
          )
        ),
        /*#__PURE__*/React.createElement("div", { className: "admin-auth-actions" },
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-menu-toggle-btn",
            title: "통합검색",
            "aria-label": "통합검색",
            onClick: () => setIsUnifiedSearchOpen(true)
          }, /*#__PURE__*/React.createElement(SearchIcon, null)),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-menu-toggle-btn",
            title: isAdminMenuOpen ? "메뉴 닫기" : "메뉴 열기",
            "aria-label": isAdminMenuOpen ? "메뉴 닫기" : "메뉴 열기",
            "aria-expanded": isAdminMenuOpen,
            onClick: () => setIsAdminMenuOpen(prev => !prev)
          }, isAdminMenuOpen ? /*#__PURE__*/React.createElement(SmallXIcon, { size: 24 }) : /*#__PURE__*/React.createElement(AdminFilledMenuIcon, null))
        ),
        /*#__PURE__*/React.createElement("div", { className: "admin-header-actions" },
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "form-select admin-calendar-picker-btn",
              style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', cursor: 'pointer', textAlign: 'left', flex: '1 1 auto', minWidth: 0 },
              onClick: () => setIsHeaderCalPickerOpen(true)
            },
              /*#__PURE__*/React.createElement("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                adminViewMode === 'global' ? '전체 메뉴' : (selectedCal ? `${selectedCal.title} (${selectedCal.id})` : '캘린더 선택')
              ),
              /*#__PURE__*/React.createElement("svg", {
                xmlns: "http://www.w3.org/2000/svg", width: "18", height: "18", viewBox: "0 0 24 24",
                fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round",
                className: "icon icon-tabler icons-tabler-outline icon-tabler-chevron-down", style: { flexShrink: 0, color: 'var(--text-light)' }
              }, /*#__PURE__*/React.createElement("path", { stroke: "none", d: "M0 0h24v24H0z", fill: "none" }),
                 /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))
            ),
            isHeaderCalPickerOpen && /*#__PURE__*/React.createElement("div", {
              className: "bottom-sheet-overlay lds-bd",
              onClick: () => setIsHeaderCalPickerOpen(false)
            },
              /*#__PURE__*/React.createElement("div", {
                className: "bottom-sheet",
                onClick: e => e.stopPropagation()
              },
                /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
                  /*#__PURE__*/React.createElement("h4", null, "캘린더 선택"),
                  /*#__PURE__*/React.createElement("button", {
                    type: "button",
                    style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
                    onClick: () => setIsHeaderCalPickerOpen(false)
                  }, "✕")
                ),
                /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
                  /*#__PURE__*/React.createElement("button", {
                    type: "button",
                    className: "bottom-sheet-item",
                    style: { fontWeight: adminViewMode === 'global' ? 800 : 600, color: adminViewMode === 'global' ? 'var(--status-green)' : undefined },
                    onClick: () => { returnToGlobalAdminView(); setIsHeaderCalPickerOpen(false); }
                  }, "🌐 전체 메뉴 (통계·밈키보드·데이터풀)"),
                  calendarsList.map(cal => /*#__PURE__*/React.createElement("button", {
                    key: cal.id,
                    type: "button",
                    className: "bottom-sheet-item",
                    onClick: () => { selectAdminCalendar(cal.id, 'replace'); setIsHeaderCalPickerOpen(false); }
                  }, `${cal.title} (${cal.id})`))
                )
              )
            ),
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-secondary admin-header-action-btn",
              title: "새 창으로 캘린더 열기",
              disabled: !selectedCalId,
              style: { width: '44px', height: '44px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-md)', flexShrink: 0 },
              onClick: () => {
                if (selectedCalId) {
                  const rootPath = window.location.pathname.replace(/\/admin(?:\/.*)?$/, '/');
                  window.open(`${rootPath}?id=${selectedCalId}`, '_blank', 'noopener,noreferrer');
                }
              }
            }, /*#__PURE__*/React.createElement(ExternalLinkIcon, null))
        )
      ),

      /* Tabs Bar -- two independent tab sets depending on adminViewMode (see its declaration
         above for why): 'global' shows calendar-agnostic tabs, 'calendar' shows the tabs that
         only make sense once one calendar is in focus. */
      /*#__PURE__*/React.createElement("div", {
        className: "admin-tab-bar",
        style: styles.tabBar
      },
        adminViewMode === 'calendar' ? [
          /*#__PURE__*/React.createElement("button", {
            key: "settings", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('settings'),
            style: styles.tabButton(activeTab === 'settings')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(SettingsIcon, null)), "일반"),
          /*#__PURE__*/React.createElement("button", {
            key: "logs", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('logs'),
            style: styles.tabButton(activeTab === 'logs')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(ChatSectionIcon, null)), "채팅"),
          /*#__PURE__*/React.createElement("button", {
            key: "recovery", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('recovery'),
            style: styles.tabButton(activeTab === 'recovery')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(HourglassIcon, null)), "복구")
        ] : [
          /*#__PURE__*/React.createElement("button", {
            key: "metrics", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('metrics'),
            style: styles.tabButton(activeTab === 'metrics')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(ChartBarIcon, null)), "통계"),
          /*#__PURE__*/React.createElement("button", {
            key: "meme", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('meme'),
            style: styles.tabButton(activeTab === 'meme')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(KeyboardIcon, null)), "밈키보드"),
          /*#__PURE__*/React.createElement("button", {
            key: "datapool", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('datapool'),
            style: styles.tabButton(activeTab === 'datapool')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(DatabaseIcon, null)), "데이터풀"),
          /*#__PURE__*/React.createElement("button", {
            key: "macbackup", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('macbackup'),
            style: styles.tabButton(activeTab === 'macbackup')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(HourglassIcon, null)), "백업"),
          /*#__PURE__*/React.createElement("button", {
            key: "users", type: "button", className: "admin-tab-button", onClick: () => setActiveTab('users'),
            style: styles.tabButton(activeTab === 'users')
          }, /*#__PURE__*/React.createElement("span", { className: "admin-tab-icon" }, /*#__PURE__*/React.createElement(AdminLockIcon, { size: 18 })), "회원")
        ]
      )
    ),

    activeTab === 'users' && adminViewMode === 'global' && /*#__PURE__*/React.createElement("section", { style: styles.card },
      /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' } },
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("h3", { style: styles.cardTitle }, "가입 회원"),
          /*#__PURE__*/React.createElement("p", { style: { margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.86rem' } },
            `전체 ${registeredUsers.length}명 · 이용 중 ${registeredUsers.filter(user => user.active).length}명 · 가입 알림은 ${registeredUsersNotifyEmail || '관리자'}으로 발송됩니다.`)
        ),
        /*#__PURE__*/React.createElement("button", {
          type: 'button', className: 'btn btn-secondary', disabled: registeredUsersLoading,
          onClick: () => setUserAdminRefresh(value => value + 1)
        }, registeredUsersLoading ? '불러오는 중…' : '새로고침')
      ),
      registeredUsersError && /*#__PURE__*/React.createElement("div", { role: 'alert', style: { marginTop: '14px', color: '#b42318', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
        /*#__PURE__*/React.createElement("span", null, registeredUsersError),
        registeredUsersError.includes('관리자 인증 계정') && window.firebase?.auth?.()?.currentUser && !window.firebase.auth().currentUser.emailVerified && /*#__PURE__*/React.createElement("button", {
          type: 'button',
          className: 'btn btn-secondary',
          onClick: async () => {
            try {
              await window.firebase.auth().currentUser.sendEmailVerification();
              showAdminToast('인증 메일을 보냈습니다. 메일함에서 인증 후 새로고침해 주세요.', 'success');
            } catch (err) {
              showAdminToast(err?.message || '인증 메일을 보내지 못했습니다.', 'error');
            }
          }
        }, '인증 메일 보내기')
      ),
      registeredUsersLoading && registeredUsers.length === 0
        ? /*#__PURE__*/React.createElement("p", { style: { padding: '20px 0', color: 'var(--text-muted)' } }, "가입 이력을 불러오는 중입니다…")
        : registeredUsers.length === 0
          ? /*#__PURE__*/React.createElement("p", { style: { padding: '20px 0', color: 'var(--text-muted)' } }, "아직 가입한 회원이 없습니다.")
          : /*#__PURE__*/React.createElement("div", { style: { overflowX: 'auto', marginTop: '16px' } },
            /*#__PURE__*/React.createElement("table", { style: { width: '100%', borderCollapse: 'collapse', minWidth: '820px', fontSize: '0.88rem' } },
              /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", { style: { color: 'var(--text-muted)', textAlign: 'left', borderBottom: '1px solid var(--border-color, #e6e9f0)' } },
                /*#__PURE__*/React.createElement("th", { style: { padding: '10px 8px' } }, "이름 / 이메일"),
                /*#__PURE__*/React.createElement("th", { style: { padding: '10px 8px' } }, "가입 방식"),
                /*#__PURE__*/React.createElement("th", { style: { padding: '10px 8px' } }, "가입 시각"),
                /*#__PURE__*/React.createElement("th", { style: { padding: '10px 8px' } }, "캘린더 배정"),
                /*#__PURE__*/React.createElement("th", { style: { padding: '10px 8px' } }, "알림 메일"),
                /*#__PURE__*/React.createElement("th", { style: { padding: '10px 8px' } }, "상태 / 관리")
              )),
              /*#__PURE__*/React.createElement("tbody", null, registeredUsers.map(user => /*#__PURE__*/React.createElement("tr", {
                key: user.uid, style: { borderBottom: '1px solid var(--border-color, #eef0f4)' }
              },
                /*#__PURE__*/React.createElement("td", { style: { padding: '12px 8px' } },
                  /*#__PURE__*/React.createElement("div", { style: { fontWeight: 700 } }, user.displayName || '(이름 미입력)'),
                  /*#__PURE__*/React.createElement("div", { style: { color: 'var(--text-muted)', marginTop: '3px' } }, user.email || '(이메일 미제공)')),
                /*#__PURE__*/React.createElement("td", { style: { padding: '12px 8px' } }, (user.providerIds || []).map(provider => provider === 'google.com' ? 'Google' : provider === 'password' ? '이메일' : provider).join(', ') || '—'),
                /*#__PURE__*/React.createElement("td", { style: { padding: '12px 8px', whiteSpace: 'nowrap' } }, user.createdAt ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(new Date(user.createdAt)) : '—'),
                /*#__PURE__*/React.createElement("td", { style: { padding: '12px 8px', minWidth: '170px' } }, isAdminDirectoryUser(user)
                  ? /*#__PURE__*/React.createElement("span", { style: { color: 'var(--text-muted)' } }, "관리자 (전체)")
                  : /*#__PURE__*/React.createElement("details", { open: Array.isArray(user.calendarDocIds) && user.calendarDocIds.length === 0 },
                    /*#__PURE__*/React.createElement("summary", { style: { cursor: 'pointer', color: Array.isArray(user.calendarDocIds) && user.calendarDocIds.length === 0 ? '#b42318' : 'inherit', fontWeight: 600 } },
                      user.calendarDocIds == null ? '제한 없음 (전체 접근)' : user.calendarDocIds.length === 0 ? '배정 필요 (접속 불가)'
                        : /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', flexWrap: 'wrap', gap: '4px', verticalAlign: 'middle' } },
                          user.calendarDocIds.map(docId => /*#__PURE__*/React.createElement("span", {
                            key: docId,
                            style: { display: 'inline-block', padding: '2px 10px', borderRadius: 'var(--radius-full)', backgroundColor: 'rgba(22,163,74,0.12)', color: 'var(--status-green)', fontWeight: 800, fontSize: 'var(--font-size-xs)', whiteSpace: 'nowrap' }
                          }, assignableCalendars.find(cal => cal.docId === docId)?.title || calendarTitleFallback(String(docId).replace(/^cal_/, '')))))),
                    /*#__PURE__*/React.createElement("div", { style: { marginTop: '6px', color: 'var(--text-muted)', fontSize: '0.8rem' } },
                      user.calendarDocIds == null
                        ? '지금은 제한 없이 모든 캘린더에 접근합니다. 접근을 막을 캘린더만 체크를 해제하고 저장하세요.'
                        : '열어 줄 캘린더를 체크하세요.'),
                    assignableCalendars.map(cal => /*#__PURE__*/React.createElement("label", { key: cal.docId, style: { display: 'flex', gap: '6px', alignItems: 'center', marginTop: '6px' } },
                      /*#__PURE__*/React.createElement("input", {
                        type: 'checkbox', checked: assignmentSelectionFor(user).includes(cal.docId),
                        onChange: () => toggleAssignDraft(user, cal.docId)
                      }), cal.title)),
                    /*#__PURE__*/React.createElement("button", {
                      type: 'button', className: 'btn btn-primary', style: { marginTop: '8px' },
                      disabled: assigningUid === user.uid,
                      onClick: () => saveAssignedCalendars(user)
                    }, assigningUid === user.uid ? '저장 중…' : '배정 저장'),
                    assignableCalendars.length === 0 && /*#__PURE__*/React.createElement("div", { style: { marginTop: '6px', color: '#b42318', fontSize: '0.82rem' } }, "배정할 캘린더 목록을 불러오지 못했습니다. 새로고침해 주세요."),
                    assignNotice && assignNotice.uid === user.uid && /*#__PURE__*/React.createElement("div", {
                      role: assignNotice.kind === 'error' ? 'alert' : 'status',
                      style: { marginTop: '6px', fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'normal', color: assignNotice.kind === 'error' ? '#b42318' : '#15803d' }
                    }, assignNotice.text))),
                /*#__PURE__*/React.createElement("td", { style: { padding: '12px 8px' } }, user.emailStatus === 'sent' ? '발송됨' : user.emailStatus === 'not-configured' ? '메일 설정 필요' : user.emailStatus === 'failed' ? '발송 실패' : '처리 중'),
                /*#__PURE__*/React.createElement("td", { style: { padding: '12px 8px', whiteSpace: 'nowrap' } }, user.active
                  ? /*#__PURE__*/React.createElement("button", {
                    type: 'button', className: 'btn btn-secondary', disabled: disablingUid === user.uid || isAdminDirectoryUser(user),
                    onClick: () => disableRegisteredUser(user), style: { color: '#b42318' }
                  }, disablingUid === user.uid ? '처리 중…' : '강제 탈퇴')
                  : /*#__PURE__*/React.createElement("span", { style: { color: 'var(--text-muted)' } }, "탈퇴 처리됨"))
              )))
            )
          )
    ),

    activeTab === 'macbackup' && /*#__PURE__*/React.createElement(MacBackupPanel, {
      password: getAdminSession()?.password,
      cardStyle: styles.card,
      titleStyle: styles.cardTitle
    }),

    activeTab === 'meme' && /*#__PURE__*/React.createElement("section", { style: styles.card },
      /*#__PURE__*/React.createElement(MemeAdminPanel, {
        pool: memePoolAdmin,
        onPoolChange: setMemePoolAdmin,
        password: getAdminSession()?.password,
        showToast: showAdminToast
      })
    ),

    // 데이터풀: 각 캘린더가 공통으로 쓰는 전역(cross-calendar) 공유 데이터를 종류별로 모아 보는
    // 곳. 지금 이 앱에 실제로 존재하는 전역 공유 데이터는 밈키보드의 사진 풀(memePool)뿐이라,
    // 파일/링크/기타는 아직 실제 기능이 없다는 걸 숨기지 않고 빈 상태로 정직하게 보여준다 --
    // 나중에 그런 공유 데이터 종류가 생기면 이 자리에 채워 넣으면 된다. "미태그만 보기"는 태그
    // 기반으로 관리하는 데이터라면 어디서든 재사용할 수 있다.
    activeTab === 'datapool' && (() => {
      const categories = [
        { id: 'photo', label: '사진', icon: null, count: untaggedPhotosFetched ? untaggedPhotos.length : null },
        { id: 'file', label: '파일', icon: null, count: sharedFilePool.length },
        { id: 'link', label: '링크', icon: null, count: sharedLinkPool.length },
        { id: 'etc', label: '기타', icon: null, count: 0 }
      ];
      const sharedPool = dataPoolCategory === 'file' ? sharedFilePool : dataPoolCategory === 'link' ? sharedLinkPool : [];
      const sharedPageCount = Math.max(1, Math.ceil(sharedPool.length / DATA_POOL_PAGE_SIZE));
      const clampedSharedPage = Math.min(dataPoolPage, sharedPageCount - 1);
      const pagedShared = sharedPool.slice(clampedSharedPage * DATA_POOL_PAGE_SIZE, (clampedSharedPage + 1) * DATA_POOL_PAGE_SIZE);
      const formatSharedFileSize = bytes => {
        const n = Number(bytes) || 0;
        if (n < 1024) return `${n}B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
        return `${(n / (1024 * 1024)).toFixed(1)}MB`;
      };
      const categoryButtonHeight = '36px';
      return /*#__PURE__*/React.createElement("section", { style: styles.card },
        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' } },
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
            categories.map(c => /*#__PURE__*/React.createElement("button", {
              key: c.id, type: "button",
              onClick: () => setDataPoolCategory(c.id),
              style: {
                height: categoryButtonHeight, padding: '0 14px', display: 'flex', alignItems: 'center',
                borderRadius: 'var(--radius-full)', border: '1px solid var(--border-subtle)',
                backgroundColor: dataPoolCategory === c.id ? 'var(--status-green)' : 'var(--bg-primary)',
                color: dataPoolCategory === c.id ? '#fff' : 'var(--text-main)',
                fontWeight: 700, fontSize: 'var(--font-size-sm)', cursor: 'pointer'
              }
            }, c.count == null ? c.label : `${c.label} (${c.count})`))
          )
        ),
        dataPoolCategory === 'photo' ? /*#__PURE__*/React.createElement(React.Fragment, null,
          /*#__PURE__*/React.createElement("div", { style: { marginTop: '24px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' } },
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' } },
              /*#__PURE__*/React.createElement("div", null,
                /*#__PURE__*/React.createElement("p", { style: { margin: 0, fontWeight: 800, fontSize: 'var(--font-size-md)' } }, "전체 캘린더 미태그 사진 일괄 처리"),
                /*#__PURE__*/React.createElement("p", { style: { margin: '2px 0 0', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, "모든 캘린더의 채팅/갤러리 사진 중 태그가 비어 있는 항목을 모아 한 번에 태그를 붙입니다.")
              ),
              /*#__PURE__*/React.createElement("button", {
                type: "button", className: "btn btn-secondary",
                onClick: () => loadUntaggedPhotos(null),
                disabled: untaggedPhotosLoading,
                style: { height: '36px', padding: '0 12px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
              }, untaggedPhotosLoading ? "불러오는 중..." : (untaggedPhotosFetched ? "다시 불러오기" : "불러오기"))
            ),
            untaggedPhotosFetched && untaggedCheckedAt > 0 && /*#__PURE__*/React.createElement("p", { style: { margin: '-4px 0 10px', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' } },
              `마지막 확인: ${formatCheckedAt(untaggedCheckedAt)} · ${untaggedPhotos.length}장 · 결과는 저장되어 있어 새로고침해도 다시 불러오지 않습니다.`),
            !untaggedPhotosFetched
              ? /*#__PURE__*/React.createElement("div", { style: { padding: '20px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', textAlign: 'center' } }, "\"불러오기\"를 눌러 미태그 사진을 조회하세요.")
              : untaggedPhotos.length === 0
                ? /*#__PURE__*/React.createElement("div", { style: { padding: '20px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', textAlign: 'center' } }, "미태그 사진이 없습니다.")
                : /*#__PURE__*/React.createElement(React.Fragment, null,
                    /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: '6px', marginBottom: '12px' } },
                      untaggedPhotos.map(item => {
                        const key = untaggedPhotoEntryKey(item);
                        const isSelected = selectedUntaggedKeys.includes(key);
                        return /*#__PURE__*/React.createElement("button", {
                          key, type: "button",
                          onClick: () => toggleUntaggedSelection(key),
                          title: item.calendarId,
                          style: {
                            position: 'relative', borderRadius: 'var(--radius-sm)', overflow: 'hidden', aspectRatio: '1 / 1',
                            backgroundColor: 'var(--bg-primary)', padding: 0, cursor: 'pointer',
                            border: isSelected ? '3px solid var(--status-green)' : '1px solid var(--border-subtle)'
                          }
                        },
                          /*#__PURE__*/React.createElement("img", {
                            src: rewriteLegacyStorageBucket(item.thumb || item.full), alt: "", loading: "lazy",
                            style: { width: '100%', height: '100%', objectFit: 'cover' }
                          }),
                          isSelected && /*#__PURE__*/React.createElement("span", {
                            "aria-hidden": true,
                            style: {
                              position: 'absolute', top: '4px', right: '4px', width: '18px', height: '18px', borderRadius: '50%',
                              backgroundColor: 'var(--status-green)', color: 'var(--on-status, #fff)', fontSize: 'var(--font-size-2xs)', fontWeight: 800,
                              display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }
                          }, "✓")
                        );
                      })
                    ),
                    untaggedPhotosCursor && /*#__PURE__*/React.createElement("button", {
                      type: "button", className: "btn btn-secondary",
                      onClick: () => loadUntaggedPhotos(untaggedPhotosCursor),
                      disabled: untaggedPhotosLoading,
                      style: { width: '100%', height: '36px', fontWeight: 800, fontSize: 'var(--font-size-sm)', marginBottom: '12px' }
                    }, untaggedPhotosLoading ? "불러오는 중..." : "더 보기"),
                    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px' } },
                      /*#__PURE__*/React.createElement("input", {
                        type: "text", className: "form-input", placeholder: `선택한 ${selectedUntaggedKeys.length}장에 붙일 태그 (예: 눈물, 화남)`,
                        value: bulkTagInput, onChange: e => setBulkTagInput(e.target.value),
                        style: { flex: 1 }
                      }),
                      /*#__PURE__*/React.createElement("button", {
                        type: "button", className: "btn btn-primary",
                        onClick: handleBulkTagSave,
                        disabled: bulkTagSaving || !bulkTagInput.trim() || selectedUntaggedKeys.length === 0,
                        style: { height: '40px', padding: '0 16px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
                      }, bulkTagSaving ? "적용 중..." : "일괄 태그 적용")
                    )
                  )
          ),
          /*#__PURE__*/React.createElement("div", { style: { marginTop: '24px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' } },
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' } },
              /*#__PURE__*/React.createElement("div", null,
                /*#__PURE__*/React.createElement("p", { style: { margin: 0, fontWeight: 800, fontSize: 'var(--font-size-md)' } }, "중복사진 검사"),
                /*#__PURE__*/React.createElement("p", { style: { margin: '2px 0 0', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, "같은 캘린더 안에서 확장자·용량·업로드 시간이 같은 사진을 찾아 보여줍니다. 조회만 하며, 병합·삭제는 실행하지 않습니다.")
              ),
              /*#__PURE__*/React.createElement("button", {
                type: "button", className: "btn btn-secondary",
                onClick: runDedupScan,
                disabled: dedupScanning,
                style: { height: '36px', padding: '0 12px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
              }, dedupScanning ? `검사 중... (${dedupScannedCount}장)` : (dedupScanned ? "다시 검사" : "검사 시작"))
            ),
            dedupScanned && dedupCheckedAt > 0 && /*#__PURE__*/React.createElement("p", { style: { margin: '-4px 0 10px', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' } },
              `마지막 검사: ${formatCheckedAt(dedupCheckedAt)} · 결과는 저장되어 있어 새로고침해도 다시 검사하지 않습니다.`),
            !dedupScanned
              ? /*#__PURE__*/React.createElement("div", { style: { padding: '20px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', textAlign: 'center' } }, "\"검사 시작\"을 눌러 중복 사진을 조회하세요.")
              : dedupGroups.length === 0
                ? /*#__PURE__*/React.createElement("div", { style: { padding: '20px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', textAlign: 'center' } }, `${dedupScannedCount}장을 검사했고, 중복이 발견되지 않았습니다.`)
                : (() => {
                    const PAGE = 24;
                    const copiesOf = group => 1 + (group.losers || []).length;
                    const sizeOf = group => Math.max(0, ...[group.winner, ...(group.losers || [])].map(c => Number(c.sizeBytes) || getStorageUrlFileSize(c.photo?.full || c.photo?.thumb || '') || 0));
                    const calendarIds = [...new Set(dedupGroups.map(g => g.calendarId))].sort();
                    const calendarName = id => {
                      const found = (serverCalendars || []).find(c => c && (c.id === id));
                      return (found && found.title) || calendarTitleFallback(id);
                    };
                    const filtered = dedupGroups.filter(g => dedupCalendarFilter === 'all' || g.calendarId === dedupCalendarFilter);
                    const sorted = [...filtered].sort((a, b) => dedupSort === 'size'
                      ? (sizeOf(b) - sizeOf(a)) || (copiesOf(b) - copiesOf(a))
                      : (copiesOf(b) - copiesOf(a)) || (sizeOf(b) - sizeOf(a)));
                    const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE));
                    const page = Math.min(dedupPage, pageCount - 1);
                    const visible = sorted.slice(page * PAGE, (page + 1) * PAGE);
                    const dupCount = filtered.reduce((sum, g) => sum + (g.losers || []).length, 0);
                    const controlStyle = { height: '34px', padding: '0 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', fontSize: 'var(--font-size-sm)', fontWeight: 700 };
                    const factStyle = { margin: 0, fontSize: 'var(--font-size-2xs)', color: 'var(--text-muted)', lineHeight: 1.45, wordBreak: 'break-all' };
                    return /*#__PURE__*/React.createElement(React.Fragment, null,
                      /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' } },
                        /*#__PURE__*/React.createElement("p", { style: { margin: 0, fontSize: 'var(--font-size-sm)', color: 'var(--text-main)', fontWeight: 700 } },
                          `${dedupScannedCount}장 중 ${filtered.length}개 그룹 · 중복 후보 ${dupCount}장`,
                          /*#__PURE__*/React.createElement("span", { style: { fontWeight: 500, color: 'var(--text-muted)' } }, " (태그 있음 > 댓글 많음 > 먼저 올라간 순으로 \"유지\"를 제안합니다)")),
                        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
                          /*#__PURE__*/React.createElement("select", {
                            "aria-label": "캘린더 필터", value: dedupCalendarFilter, style: controlStyle,
                            onChange: e => { setDedupCalendarFilter(e.target.value); setDedupPage(0); }
                          },
                            /*#__PURE__*/React.createElement("option", { value: "all" }, `전체 캘린더 (${dedupGroups.length})`),
                            calendarIds.map(id => /*#__PURE__*/React.createElement("option", { key: id, value: id }, `${calendarName(id)} (${dedupGroups.filter(g => g.calendarId === id).length})`))),
                          /*#__PURE__*/React.createElement("select", {
                            "aria-label": "정렬", value: dedupSort, style: controlStyle,
                            onChange: e => { setDedupSort(e.target.value); setDedupPage(0); }
                          },
                            /*#__PURE__*/React.createElement("option", { value: "copies" }, "장수 많은 순"),
                            /*#__PURE__*/React.createElement("option", { value: "size" }, "용량 큰 순")))),
                      sorted.length === 0
                        ? /*#__PURE__*/React.createElement("div", { style: { padding: '20px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', textAlign: 'center' } }, "이 캘린더에는 중복 그룹이 없습니다.")
                        : /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '12px' } },
                          visible.map((group, gi) => {
                            const items = [{ candidate: group.winner, isWinner: true }, ...(group.losers || []).map(candidate => ({ candidate, isWinner: false }))];
                            return /*#__PURE__*/React.createElement("div", {
                              key: `${group.calendarId}:${group.winner.photo.assetKey || gi}`,
                              style: { padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-secondary, transparent)', minWidth: 0 }
                            },
                              /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' } },
                                /*#__PURE__*/React.createElement("span", { style: { fontWeight: 800, fontSize: 'var(--font-size-sm)' } }, `${calendarName(group.calendarId)} · ${items.length}장`),
                                /*#__PURE__*/React.createElement("span", { style: { padding: '1px 8px', borderRadius: 'var(--radius-full)', fontSize: 'var(--font-size-2xs)', fontWeight: 800, color: 'var(--status-green)', border: '1px solid var(--status-green)', whiteSpace: 'nowrap' } },
                                  group.kind === 'exact' ? '동일 업로드' : '재전송 추정')),
                              /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: `repeat(${Math.min(items.length, 3)}, minmax(0, 1fr))`, gap: '8px' } },
                                items.map(({ candidate, isWinner }, ci) => {
                                  const photo = candidate.photo || {};
                                  const url = photo.full || photo.thumb || '';
                                  const ext = candidate.ext || getStorageUrlExt(url) || '';
                                  const bytes = Number(candidate.sizeBytes) || getStorageUrlFileSize(url) || 0;
                                  const ts = Number(candidate.timestamp) || 0;
                                  return /*#__PURE__*/React.createElement("div", { key: photo.assetKey || ci, style: { minWidth: 0 } },
                                    /*#__PURE__*/React.createElement("div", {
                                      style: { position: 'relative', borderRadius: 'var(--radius-sm)', overflow: 'hidden', aspectRatio: '1 / 1', backgroundColor: 'var(--bg-primary)' }
                                    },
                                      /*#__PURE__*/React.createElement("img", {
                                        src: rewriteLegacyStorageBucket(photo.thumb || photo.full), alt: "", loading: "lazy",
                                        style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover' }
                                      }),
                                      /*#__PURE__*/React.createElement("span", {
                                        "aria-hidden": true,
                                        style: {
                                          position: 'absolute', top: '4px', left: '4px', padding: '1px 6px', borderRadius: 'var(--radius-full)',
                                          backgroundColor: isWinner ? 'rgba(22,163,74,0.92)' : 'rgba(107,114,128,0.9)', color: '#fff',
                                          fontSize: 'var(--font-size-2xs)', fontWeight: 800
                                        }
                                      }, isWinner ? "유지" : "중복")),
                                    /*#__PURE__*/React.createElement("div", { style: { marginTop: '4px' } },
                                      /*#__PURE__*/React.createElement("p", { style: factStyle }, `${photoSourceLabel(photo.source)} · ${ext ? ext.toUpperCase() : '—'} · ${formatBytes(bytes)}`),
                                      /*#__PURE__*/React.createElement("p", { style: factStyle }, ts ? formatCheckedAt(ts) : '업로드 시각 없음'),
                                      /*#__PURE__*/React.createElement("p", { style: factStyle }, `태그 ${candidate.tags ? '있음' : '없음'} · 댓글 ${candidate.commentCount || 0}`)),
                                    !isWinner && (dedupMergedKeys[photo.assetKey]
                                      ? /*#__PURE__*/React.createElement("p", { style: { margin: '4px 0 0', fontSize: 'var(--font-size-2xs)', color: 'var(--status-green)', textAlign: 'center', fontWeight: 800 } }, "병합됨 -- 삭제 가능")
                                      : /*#__PURE__*/React.createElement("button", {
                                          type: "button",
                                          onClick: () => confirmMergeDedupPair(group.calendarId, group.winner.photo.assetKey, photo.assetKey),
                                          disabled: !!dedupMergingKey,
                                          style: {
                                            marginTop: '4px', width: '100%', height: '24px', padding: 0, borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)',
                                            fontSize: 'var(--font-size-2xs)', fontWeight: 800, cursor: dedupMergingKey ? 'default' : 'pointer'
                                          }
                                        }, dedupMergingKey === photo.assetKey ? "병합 중..." : "병합")));
                                })),
                              group.losers.some(l => dedupMergedKeys[l.photo.assetKey]) && /*#__PURE__*/React.createElement("button", {
                                type: "button", className: "btn btn-secondary",
                                onClick: () => {
                                  const rootPath = window.location.pathname.replace(/\/admin(?:\/.*)?$/, '/');
                                  window.open(`${rootPath}?id=${group.calendarId}`, '_blank', 'noopener,noreferrer');
                                },
                                style: { marginTop: '8px', height: '30px', padding: '0 10px', fontWeight: 800, fontSize: 'var(--font-size-xs)' }
                              }, `${calendarName(group.calendarId)} 캘린더 열어서 중복 사진 삭제하기 →`));
                          })),
                      pageCount > 1 && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '14px' } },
                        /*#__PURE__*/React.createElement("button", {
                          type: "button", className: "btn btn-secondary", disabled: page === 0,
                          onClick: () => setDedupPage(Math.max(0, page - 1)),
                          style: { height: '32px', padding: '0 12px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
                        }, "이전"),
                        /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, `${page + 1} / ${pageCount}`),
                        /*#__PURE__*/React.createElement("button", {
                          type: "button", className: "btn btn-secondary", disabled: page >= pageCount - 1,
                          onClick: () => setDedupPage(Math.min(pageCount - 1, page + 1)),
                          style: { height: '32px', padding: '0 12px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
                        }, "다음"))
                    );
                  })()
          )
        ) : (dataPoolCategory === 'file' || dataPoolCategory === 'link') ? /*#__PURE__*/React.createElement(React.Fragment, null,
          /*#__PURE__*/React.createElement("p", { style: { margin: '0 0 10px', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } },
            `2개 이상의 캘린더에서 공용으로 사용된 ${dataPoolCategory === 'file' ? '파일' : '링크'} ${sharedPool.length}건`),
          sharedPool.length === 0
            ? /*#__PURE__*/React.createElement("div", { style: { padding: '30px', color: 'var(--text-muted)', fontSize: 'var(--font-size-md)', textAlign: 'center' } }, "공용으로 사용된 데이터가 아직 없습니다.")
            : /*#__PURE__*/React.createElement(React.Fragment, null,
                /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
                  pagedShared.map(item => /*#__PURE__*/React.createElement("a", {
                    key: item.id, href: item.url, target: "_blank", rel: "noreferrer noopener",
                    style: {
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                      padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)',
                      textDecoration: 'none', color: 'var(--text-main)'
                    }
                  },
                    /*#__PURE__*/React.createElement("div", { style: { minWidth: 0, flex: 1 } },
                      /*#__PURE__*/React.createElement("p", { style: { margin: 0, fontWeight: 700, fontSize: 'var(--font-size-sm)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        dataPoolCategory === 'file' ? (item.name || item.id) : (item.title || item.url)),
                      /*#__PURE__*/React.createElement("p", { style: { margin: '2px 0 0', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        dataPoolCategory === 'file' ? `${item.mime || ''}${item.mime ? ' · ' : ''}${formatSharedFileSize(item.size)}` : (item.siteName || item.url))
                    ),
                    /*#__PURE__*/React.createElement("span", {
                      style: { flexShrink: 0, padding: '2px 8px', borderRadius: 'var(--radius-full)', backgroundColor: 'var(--accent-primary-soft, #EEF2FF)', color: 'var(--accent-primary)', fontSize: 'var(--font-size-2xs)', fontWeight: 800 }
                    }, `${item.calendarCount}개 캘린더`)
                  ))
                ),
                sharedPageCount > 1 && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '12px' } },
                  /*#__PURE__*/React.createElement("button", {
                    type: "button", className: "btn btn-secondary", disabled: clampedSharedPage === 0,
                    onClick: () => setDataPoolPage(p => Math.max(0, p - 1)),
                    style: { height: '32px', padding: '0 12px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
                  }, "이전"),
                  /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, `${clampedSharedPage + 1} / ${sharedPageCount}`),
                  /*#__PURE__*/React.createElement("button", {
                    type: "button", className: "btn btn-secondary", disabled: clampedSharedPage >= sharedPageCount - 1,
                    onClick: () => setDataPoolPage(p => Math.min(sharedPageCount - 1, p + 1)),
                    style: { height: '32px', padding: '0 12px', fontWeight: 800, fontSize: 'var(--font-size-sm)' }
                  }, "다음")
                )
              )
        ) : /*#__PURE__*/React.createElement("div", { style: { padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-md)' } },
          categories.find(c => c.id === dataPoolCategory)?.label, " 종류의 캘린더 간 공유 데이터는 아직 없습니다.",
          /*#__PURE__*/React.createElement("br"),
          /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)' } }, "이런 기능이 추가되면 이 자리에 표시됩니다.")
        )
      );
    })(),

    isAdminMenuOpen && /*#__PURE__*/React.createElement("div", {
      className: "admin-side-menu-overlay lds-bd",
      onClick: () => setIsAdminMenuOpen(false)
    },
      /*#__PURE__*/React.createElement("nav", {
        className: "admin-side-menu",
        "aria-label": "관리자 메뉴",
        onClick: e => e.stopPropagation()
      },
        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-header" },
          /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-brand" },
            /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-logo", "aria-hidden": "true" }, "⚙"),
            /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-copy" },
              /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-title" }, "관리자 메뉴"),
              /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-subtitle" }, "Calendar admin")
            )
          ),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-side-menu-close-btn",
            title: "메뉴 닫기",
            "aria-label": "메뉴 닫기",
            onClick: () => setIsAdminMenuOpen(false)
          }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }))
        ),
        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-list" },
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-side-menu-item",
            onClick: () => {
              setIsAdminMenuOpen(false);
              refreshServerCalendars();
              showAdminToast('새로고침 중...', 'success', 1500);
            }
          },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(RefreshIcon, null)),
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "새로고침"),
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-desc" }, `마지막 업데이트: ${adminUpdatedText}`)
            )
          ),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-side-menu-item",
            onClick: () => {
              setIsAdminMenuOpen(false);
              resetChangePwForm();
              setIsChangePwOpen(true);
            }
          },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(LockIcon, null)),
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "비밀번호 변경"),
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-desc" }, "관리자 인증 정보를 수정")
            )
          ),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-side-menu-item",
            onClick: () => {
              setIsAdminMenuOpen(false);
              handleLogoutAdmin();
            }
          },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(LogoutIcon, null)),
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "로그아웃"),
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-desc" }, "관리자 모드 종료")
            )
          )
        )
      )
    ),

    /* Content area (tab bar's own padding above keeps this off the flush top bar) */
    /*#__PURE__*/React.createElement("div", { style: styles.content },

    /* Admin password change modal */
    isChangePwOpen && /*#__PURE__*/React.createElement("div", {
      className: "modal-overlay lds-bd",
      onClick: () => { setIsChangePwOpen(false); resetChangePwForm(); },
      style: { zIndex: 11000 }
    },
      /*#__PURE__*/React.createElement("form", {
        onSubmit: handleChangePassword,
        onClick: e => e.stopPropagation(),
        className: "modal-container",
        style: { maxWidth: '340px', padding: '20px', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: '12px' }
      },
        /*#__PURE__*/React.createElement("h3", { style: { fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(LockIcon, null), "관리자 비밀번호 변경"),
        /*#__PURE__*/React.createElement("input", {
          type: "password", className: "form-input", style: { width: '100%' }, autoFocus: true, placeholder: "현재 비밀번호",
          value: currentPwInput, onChange: e => setCurrentPwInput(e.target.value)
        }),
        /*#__PURE__*/React.createElement("input", {
          type: "password", className: "form-input", style: { width: '100%' }, placeholder: "새 비밀번호 (6자 이상)",
          value: newPwInput, onChange: e => setNewPwInput(e.target.value)
        }),
        /*#__PURE__*/React.createElement("input", {
          type: "password", className: "form-input", style: { width: '100%' }, placeholder: "새 비밀번호 확인",
          value: confirmPwInput, onChange: e => setConfirmPwInput(e.target.value)
        }),
        pwError && /*#__PURE__*/React.createElement("div", { style: { color: '#DC2626', fontSize: 'var(--font-size-md)' } }, pwError),
        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', marginTop: '4px' } },
          /*#__PURE__*/React.createElement("button", {
            type: "button", className: "btn btn-secondary", style: { flex: 1 },
            onClick: () => { setIsChangePwOpen(false); resetChangePwForm(); }
          }, "취소"),
          /*#__PURE__*/React.createElement("button", {
            type: "submit", className: "btn btn-primary", style: { flex: 1 }, disabled: isPwSubmitting
          }, isPwSubmitting ? '변경 중...' : '변경하기')
        )
      )
    ),

    /* Main Content Area */
    error && /*#__PURE__*/React.createElement("div", {
      style: { color: '#EF4444', border: '1px solid #EF4444', backgroundColor: '#1A0B0B', marginBottom: '18px', padding: '14px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-base)', fontWeight: 'bold' }
    }, error),
    isAdminListLoading && !error && /*#__PURE__*/React.createElement("div", {
      style: { color: 'var(--text-muted)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-primary)', marginBottom: '18px', padding: '14px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-base)', fontWeight: 700 }
    }, "관리자 캘린더 목록을 불러오는 중…"),

    /* ================================================================= */
    /* TAB 1: OPERATIONAL METRICS & CHAT LOGS                            */
    /* ================================================================= */
    activeTab === 'metrics' && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      /* Core metrics stat-box grid: each drillable box shows its own always-visible kkot/cw
         donut instead of expanding a shared detail row on click, since every box's donut uses
         the same calendar legend anyway -- that legend now lives once in the section title. */
      /*#__PURE__*/React.createElement("section", { style: styles.card },
        /*#__PURE__*/React.createElement("div", { style: styles.cardTitle, "data-collapse-anchor": "true", "data-collapse-key": "metrics-core", "data-collapse-label": "핵심 운영 지표" },
          /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(ChartPieIcon, null), "핵심 운영 지표", /*#__PURE__*/React.createElement(SectionCountBadge, { count: calendarsList.length })),

        ),
        /*#__PURE__*/React.createElement("div", { className: "admin-metrics-grid" },
          [
            { key: 'participants', label: '총 참여자', val: dashboard.totalParticipants, perCal: stat => stat.participants.length, unit: '명' },
            { key: 'schedules', label: '총 일정 수', val: dashboard.totalSchedules, perCal: stat => stat.schedules.length, unit: '건' },
            { key: 'dates', label: '등록 날짜 수', val: dashboard.uniqueDateCount, perCal: stat => stat.dateCount, unit: '일' },
            { key: 'upcoming', label: '예정 일정 수', val: dashboard.upcomingCount, perCal: stat => stat.upcomingCount, unit: '건' },
            { key: 'memo', label: '메모 일정 수', val: dashboard.memoCount, perCal: stat => stat.memoCount, unit: '건' },
            { key: 'confirmed', label: '확정 모임 수', val: dashboard.totalConfirmedMeetings, perCal: stat => stat.confirmedCount, unit: '건' },
            { key: 'chatMessages', label: '총 채팅 메시지', val: dashboard.calendarStats.reduce((sum, stat) => sum + (adminMsgTotal[stat.calendar.id] != null ? adminMsgTotal[stat.calendar.id] : (messagesMap[stat.calendar.id] || []).length), 0), perCal: stat => (adminMsgTotal[stat.calendar.id] != null ? adminMsgTotal[stat.calendar.id] : (messagesMap[stat.calendar.id] || []).length), unit: '건' },
            { key: 'photoTotal', label: '총 일정 사진', val: dashboard.totalPhotos, perCal: stat => stat.photoCount, unit: '장' },
            { key: 'polls', label: '총 투표 수', val: dashboard.totalPolls, perCal: stat => stat.pollCount, unit: '건' },
            { key: 'pollVotes', label: '총 투표자 수', val: dashboard.totalPollVotes, perCal: stat => stat.pollVoteCount, unit: '명' }
          ].map(box => {
            const perCalValues = box.perCal ? dashboard.calendarStats.map((stat, i) => ({
              id: stat.calendar.id, title: stat.calendar.title || stat.calendar.id, value: box.perCal(stat), color: getCalendarAccentColor(stat.calendar, i)
            })) : [];
            return /*#__PURE__*/React.createElement("div", {
              key: box.key,
              className: "admin-metric-card"
            },
              box.perCal && /*#__PURE__*/React.createElement(DonutChart, {
                segments: perCalValues.map(item => ({ label: item.title, value: item.value, color: item.color, unit: box.unit })),
                size: 40, strokeWidth: 8
              }),
              /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-muted)', fontWeight: 'bold' } }, box.label),
              /*#__PURE__*/React.createElement("div", { style: styles.metricValue }, box.val)
            );
          })
        )
      ),

      /* Calendar-by-calendar detail cards */
      /*#__PURE__*/React.createElement("section", { style: styles.card },
        /*#__PURE__*/React.createElement("div", { style: styles.cardTitle, "data-collapse-anchor": "true", "data-collapse-key": "metrics-detail", "data-collapse-label": "캘린더별 세부 통계" },
          /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(ChartBarIcon, null), "캘린더별 세부 통계")
        ),
        dashboard.calendarStats.length === 0 ? /*#__PURE__*/React.createElement("div", { style: { color: 'var(--text-muted)', fontSize: '0.9rem' } }, "표시할 캘린더가 없습니다.") :
        /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '10px' } },
          dashboard.calendarStats.map(stat => {
            const cal = stat.calendar;
            const width = `${Math.max(4, Math.round(stat.schedules.length / dashboard.maxSchedules * 100))}%`;
            // Raw array length (including soft-deleted tombstones getActiveAvailabilities
            // filters out) since that's what actually counts against the 5000 cap enforced by
            // validateCalendarShape()/firestore.rules -- stat.schedules.length alone would
            // undercount and mask a calendar quietly approaching the limit.
            const availabilityCount = Array.isArray(cal.availabilities) ? cal.availabilities.length : 0;
            const availabilityCapPercent = Math.min(100, Math.round(availabilityCount / 5000 * 100));
            const availabilityCapColor = availabilityCapPercent >= 90 ? '#DC2626' : availabilityCapPercent >= 60 ? '#D97706' : '#94A3B8';
            return /*#__PURE__*/React.createElement("div", {
              key: cal.id, style: { border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '16px', backgroundColor: '#F8FAFC' }
            },
              /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '8px' } },
                /*#__PURE__*/React.createElement("div", { style: { fontSize: '0.92rem', fontWeight: 'bold', color: 'var(--text-main)' } }, cal.title || cal.id),
                /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', fontWeight: 500 } }, cal.id)
              ),
              /*#__PURE__*/React.createElement("div", {
                style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '12px 0' }
              },
                [[stat.participants.length, '명'], [stat.schedules.length, '건'], [stat.dateCount, '일'], [`투표 ${stat.pollCount}`, '건']].map(([val, unit]) => /*#__PURE__*/React.createElement("span", {
                  key: unit + val, style: { fontSize: 'var(--font-size-xs)', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#FFFFFF', border: '1px solid var(--border-subtle)', color: 'var(--text-main)' }
                }, val, unit))
              ),
              /* 일정 등록 비중: 가장 일정이 많은 캘린더를 100% 기준으로 비교합니다. */
              /*#__PURE__*/React.createElement("div", {
                style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', fontSize: 'var(--font-size-xs)', color: 'var(--text-light)', fontWeight: 700, marginTop: '4px' }
              },
                /*#__PURE__*/React.createElement("span", null, "등록 일정 비교 (최다 기준)"),
                /*#__PURE__*/React.createElement("span", null, `${stat.schedules.length.toLocaleString()}건 / 최다 캘린더 ${dashboard.maxSchedules.toLocaleString()}건`)
              ),
              /*#__PURE__*/React.createElement("div", {
                style: { width: '100%', height: '6px', borderRadius: 'var(--radius-full)', backgroundColor: 'var(--border-subtle)', overflow: 'hidden', marginTop: '4px' }
              },
                /*#__PURE__*/React.createElement("div", { style: { width, height: '100%', backgroundColor: '#3ECF8E' } })
              ),
              /* Participants flow list */
              /*#__PURE__*/React.createElement("div", {
                style: { display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '12px' }
              },
                stat.participants.slice(0, 10).map(p => /*#__PURE__*/React.createElement(ParticipantBadge, { key: p.id, participant: p }))
              ),
              /* 일정 데이터 5000건 캡 사용량 -- 캘린더 문서별로 독립적으로 적용됨 (전체 합산이 아님) */
              /*#__PURE__*/React.createElement("div", { style: { marginTop: '12px' } },
                /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', fontSize: 'var(--font-size-xs)', color: 'var(--text-light)', fontWeight: 700 } },
                  React.createElement("span", null, "일정 데이터 사용량"),
                  React.createElement("span", { style: { color: availabilityCapColor, fontWeight: 800 } }, `${availabilityCount.toLocaleString()} / 5,000건 (${availabilityCapPercent}%)`)
                ),
                /*#__PURE__*/React.createElement("div", {
                  style: { width: '100%', height: '4px', borderRadius: 'var(--radius-full)', backgroundColor: 'var(--border-subtle)', overflow: 'hidden', marginTop: '4px' }
                },
                  /*#__PURE__*/React.createElement("div", { style: { width: `${Math.max(2, availabilityCapPercent)}%`, height: '100%', backgroundColor: availabilityCapColor } })
                )
              )
            );
          })
        )
      ),

      /* Popular Dates & Registrations splits */
      /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '10px' } },
        /* Popular Dates Card */
        /*#__PURE__*/React.createElement("section", { style: styles.card },
          /*#__PURE__*/React.createElement("div", { style: styles.cardTitle, "data-collapse-anchor": "true", "data-collapse-key": "metrics-top-dates", "data-collapse-label": "날짜별 가능 인원 Top" },
            /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(TrophyIcon, null), "날짜별 가능 인원 Top")
          ),
          dashboard.calendarStats.map(stat => /*#__PURE__*/React.createElement("div", { key: `${stat.calendar.id}_popular`, style: { marginBottom: '14px' } },
            /*#__PURE__*/React.createElement("div", { style: { fontWeight: 800, marginBottom: '6px', color: 'var(--text-main)', fontSize: 'var(--font-size-base)' } }, stat.calendar.id, " (전원 가능 ", stat.fullDates.length, "일)"),
            stat.popularDates.length === 0 ? /*#__PURE__*/React.createElement("div", { style: { color: 'var(--text-muted)', fontSize: 'var(--font-size-md)' } }, "등록된 날짜가 없습니다.") :
            stat.popularDates.slice(0, 3).map(item => /*#__PURE__*/React.createElement("div", {
              key: `${stat.calendar.id}_${item.date}`,
              style: {
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%',
                padding: '6px 10px', marginBottom: '4px', backgroundColor: '#F8FAFC', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', color: 'var(--text-main)'
              }
            },
              /*#__PURE__*/React.createElement("div", { className: "date-item-left", style: { width: 'auto', minWidth: 0 } },
                /*#__PURE__*/React.createElement("strong", { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-main)' } }, formatDateWithDayName(item.date)),
                /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', marginLeft: '6px', color: 'var(--text-muted)' } }, item.count, "/", stat.participants.length, "명 가능")
              ),
              item.count >= stat.participants.length ? /*#__PURE__*/React.createElement("span", { className: "date-item-badge", style: { background: '#DCFCE7', color: 'var(--status-green)', fontSize: 'var(--font-size-xs)', border: '1px solid var(--status-green)' } }, "전원") :
              item.count > 0 ? /*#__PURE__*/React.createElement("span", { className: "date-item-badge", style: { fontSize: 'var(--font-size-xs)', backgroundColor: '#F1F5F9', color: 'var(--text-muted)' } }, item.count, "명") : null
            ))
          ))
        ),

        /* Participant entry details -- the page itself scrolls, so this doesn't need its own
           scrollbox; each calendar's group gets an accent-colored rail + pill label (instead of
           plain bold text) so adjacent calendars are visually easy to tell apart. */
        /*#__PURE__*/React.createElement("section", { style: { ...styles.card, display: 'flex', flexDirection: 'column' } },
          /*#__PURE__*/React.createElement("div", { style: styles.cardTitle, "data-collapse-anchor": "true", "data-collapse-key": "metrics-participants", "data-collapse-label": "참여자별 일정 등록수 / 참석률" },
            /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(PodiumIcon, null), "참여자별 일정 등록수 / 참석률")
          ),
          /*#__PURE__*/React.createElement("div", null,
            dashboard.calendarStats.map((stat, i) => {
              const accent = getCalendarAccentColor(stat.calendar, i);
              return /*#__PURE__*/React.createElement("div", {
                key: `${stat.calendar.id}_parts_list`,
                style: { marginBottom: '16px', paddingLeft: '10px', borderLeft: `3px solid ${accent}` }
              },
              /*#__PURE__*/React.createElement("span", {
                style: { display: 'inline-block', fontWeight: 800, marginBottom: '8px', color: accent, fontSize: 'var(--font-size-md)', backgroundColor: `${accent}1A`, padding: '2px 10px', borderRadius: 'var(--radius-full)' }
              }, stat.calendar.id),
              stat.participantStats.map(participant => {
                const pct = `${Math.max(4, Math.round(participant.count / Math.max(1, stat.schedules.length) * 100))}%`;
                // 참석률: 이 캘린더에 등록된 전체 날짜(dateCount, 등록자 상관없이 유니크 날짜 수) 중
                // 이 참여자가 응답한 날짜의 비율 -- 위 pct(전체 등록 건수 중 이 사람 몫)와는 다른 지표라
                // 별도 뱃지로 병기. 등록된 날짜가 아직 없는 캘린더는 0%로 표시.
                const attendanceRate = stat.dateCount > 0 ? Math.round(participant.count / stat.dateCount * 100) : 0;
                return /*#__PURE__*/React.createElement("div", { key: participant.id, style: { marginBottom: '6px' } },
                  /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--font-size-md)', fontWeight: 800 } },
                    /*#__PURE__*/React.createElement("span", null, participant.name),
                    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                      /*#__PURE__*/React.createElement("span", { style: { color: 'var(--text-muted)' } }, participant.count, "건"),
                      /*#__PURE__*/React.createElement("span", {
                        style: { fontSize: 'var(--font-size-xs)', fontWeight: 700, padding: '1px 7px', borderRadius: 'var(--radius-full)', backgroundColor: '#EEF2FF', color: '#4338CA' }
                      }, "참석률 ", attendanceRate, "%")
                    )
                  ),
                  /*#__PURE__*/React.createElement("div", { style: { width: '100%', height: '5px', borderRadius: 'var(--radius-full)', background: '#E2E8F0', overflow: 'hidden', marginTop: '2px', border: '1px solid var(--border-subtle)' } },
                    /*#__PURE__*/React.createElement("div", { style: { width: pct, height: '100%', background: participant.color || 'var(--text-muted)' } })
                  )
                );
              })
              );
            })
          )
        )
      ),

      /* Quota Limit rules */
      /*#__PURE__*/React.createElement("section", { style: styles.card },
        /*#__PURE__*/React.createElement("div", { style: styles.cardTitle, "data-collapse-anchor": "true", "data-collapse-key": "metrics-quota", "data-collapse-label": "데이터 사용량" },
          /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(CloudDataConnectionIcon, null), "데이터 사용량")
        ),
        /*#__PURE__*/React.createElement("div", { className: "admin-quota-grid" },
          fullServiceUsage.map(item => /*#__PURE__*/React.createElement("div", { key: item.label, className: "admin-quota-card" },
            /*#__PURE__*/React.createElement("div", { className: "admin-quota-label" }, item.label),
            /*#__PURE__*/React.createElement("div", { className: "admin-quota-value" }, item.used, " / ", item.limit),
            item.percent != null && /*#__PURE__*/React.createElement("div", { className: "admin-progress" },
              /*#__PURE__*/React.createElement("div", { className: "admin-progress-fill", style: { width: `${Math.max(2, Math.min(100, item.percent))}%`, background: item.percent >= 75 ? '#F59E0B' : '#3ECF8E' } })
            ),
            /*#__PURE__*/React.createElement("div", { className: "admin-quota-note" }, "잔여: ", item.remaining, /*#__PURE__*/React.createElement("br", null), item.note)
          ))
        )
      )
    ),

    /* ================================================================= */
    /* TAB 2: CALENDARS & POLLS SETTINGS                                 */
    /* ================================================================= */
    activeTab === 'settings' && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      selectedCal ? /*#__PURE__*/React.createElement(React.Fragment, null,
        /* Profile & Participants settings card */
        /*#__PURE__*/React.createElement("section", { style: styles.card },
          /*#__PURE__*/React.createElement("h4", { style: { ...styles.cardTitle, display: 'flex', alignItems: 'center', gap: '10px' }, "data-collapse-anchor": "true", "data-collapse-key": "settings-calendar", "data-collapse-label": "캘린더 설정" },
            /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 auto', minWidth: 0 } }, /*#__PURE__*/React.createElement(CalendarCogIcon, null), "캘린더 설정"),
            /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', flexShrink: 0 } },
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-poll-create",
              onClick: handleCreateNewCalendarFromAdmin
            }, "+ 새 캘린더")
            )
          ),

          /* Title input */
          /*#__PURE__*/React.createElement("div", { style: { marginBottom: '12px' } },
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "캘린더 제목"),
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
              /*#__PURE__*/React.createElement(ColorSwatchPicker, {
                value: calAccentColor || 'var(--text-muted)',
                onChange: setCalAccentColor,
                title: "캘린더 색상"
              }),
              /*#__PURE__*/React.createElement("input", {
                type: "text", className: "form-input", style: { flex: 1, minWidth: 0 }, value: calTitle,
                onChange: e => setCalTitle(e.target.value), placeholder: "캘린더 제목"
              })
            )
          ),

          /* Description input */
          /*#__PURE__*/React.createElement("div", { style: { marginBottom: '16px' } },
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "캘린더 설명"),
            /*#__PURE__*/React.createElement("input", {
              type: "text", className: "form-input", style: { width: '100%' }, value: calDesc,
              onChange: e => setCalDesc(e.target.value), placeholder: "캘린더 설명"
            })
          ),

          /* Participant Management */
          /*#__PURE__*/React.createElement("div", { style: { paddingTop: '14px' } },
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' } }, `참여자 리스트 설정 (${calParticipants.filter(p => !isTombstone(p)).length}명)`),

            /* Add Row */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', marginBottom: '12px' } },
              /*#__PURE__*/React.createElement("input", {
                type: "text", className: "form-input", style: { flex: 1, minWidth: 0 }, placeholder: "추가할 참여자 이름", value: newPartName,
                ref: newPartNameRef, onChange: e => setNewPartName(e.target.value),
                onKeyDown: e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.nativeEvent && e.nativeEvent.isComposing) return;
                    handleAddPart();
                  }
                }
              }),
              /*#__PURE__*/React.createElement("button", {
                type: "button", className: "btn btn-poll-create", style: { height: '44px', whiteSpace: 'nowrap' }, onClick: handleAddPart
              }, "추가")
            ),

            /* Participants List grid */
            /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))', gap: '8px' } },
              calParticipants.map(p => isTombstone(p) ? null : /*#__PURE__*/React.createElement("div", {
                key: p.id,
                style: { display: 'flex', alignItems: 'center', gap: '8px' }
              },
                /* Color picker */
                /*#__PURE__*/React.createElement(ColorSwatchPicker, {
                  value: p.color,
                  onChange: color => handleUpdatePart(p.id, { color }),
                  title: "참여자 색상"
                }),
                /* Name input */
                /*#__PURE__*/React.createElement("input", {
                  type: "text", className: "form-input", style: { flex: 1, minWidth: 0, height: '44px', fontSize: 'var(--font-size-md)' }, value: p.name,
                  onChange: e => handleUpdatePart(p.id, { name: e.target.value })
                }),
                /* Remove trigger */
                /*#__PURE__*/React.createElement("button", {
                  type: "button", className: "btn btn-danger", title: "참여자 삭제", "aria-label": "참여자 삭제", style: { width: '44px', minWidth: '44px', height: '44px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box' },
                  onClick: () => requestConfirm('참여자 삭제', `"${p.name}" 참여자를 삭제하시겠습니까?`, () => handleUpdatePart(p.id, { removedAt: Date.now() }))
                }, /*#__PURE__*/React.createElement(TrashIcon, { size: 16 }))
              ))
	            )
	          ),

	          /* Settlement Management */
	          /*#__PURE__*/React.createElement("div", { style: { paddingTop: '14px', marginTop: '14px', borderTop: '1px solid var(--border-subtle)' } },
	            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' } }, "정산 설정"),
	            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', marginBottom: '10px' } },
	              /*#__PURE__*/React.createElement("input", {
	                type: "text",
	                className: "form-input",
	                style: { flex: 1, minWidth: 0 },
	                placeholder: "새 지출 항목",
	                value: newExpenseCategoryName,
	                maxLength: 24,
	                onChange: e => setNewExpenseCategoryName(e.target.value),
	                onKeyDown: e => {
	                  if (e.key === 'Enter') {
	                    e.preventDefault();
	                    if (e.nativeEvent && e.nativeEvent.isComposing) return;
	                    handleAddExpenseCategory();
	                  }
	                }
	              }),
	              /*#__PURE__*/React.createElement("button", {
	                type: "button",
	                className: "btn btn-poll-create",
	                style: { height: '44px', whiteSpace: 'nowrap' },
	                onClick: handleAddExpenseCategory
	              }, "추가")
	            ),
	            /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))', gap: '8px' } },
	              calExpenseCategories.map(category => /*#__PURE__*/React.createElement("div", {
	                key: category.id,
	                style: { display: 'flex', alignItems: 'center', gap: '8px' }
	              },
	                /*#__PURE__*/React.createElement(ColorSwatchPicker, {
	                  value: category.color,
	                  onChange: color => handleUpdateExpenseCategory(category.id, { color }),
	                  title: "지출 항목 색상"
	                }),
	                /*#__PURE__*/React.createElement("input", {
	                  type: "text",
	                  className: "form-input",
	                  style: { flex: 1, minWidth: 0, height: '44px', fontSize: 'var(--font-size-md)' },
	                  value: category.name,
	                  maxLength: 24,
	                  onChange: e => handleUpdateExpenseCategory(category.id, { name: e.target.value })
	                }),
	                /*#__PURE__*/React.createElement("button", {
	                  type: "button",
	                  className: "btn btn-danger",
	                  title: "지출 항목 삭제",
	                  "aria-label": "지출 항목 삭제",
	                  style: { width: '44px', minWidth: '44px', height: '44px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box' },
	                  onClick: () => handleRemoveExpenseCategory(category.id)
                }, /*#__PURE__*/React.createElement(TrashIcon, { size: 16 }))
	              ))
	            )
	          ),

	          /* Place Category Management */
	          /*#__PURE__*/React.createElement("div", { style: { paddingTop: '14px', marginTop: '14px', borderTop: '1px solid var(--border-subtle)' } },
	            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' } }, "장소 카테고리 설정"),
	            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', marginBottom: '10px' } },
	              /*#__PURE__*/React.createElement("input", {
	                type: "text",
	                className: "form-input",
	                style: { flex: 1, minWidth: 0 },
	                placeholder: "새 장소 항목",
	                value: newPlaceCategoryName,
	                maxLength: 24,
	                onChange: e => setNewPlaceCategoryName(e.target.value),
	                onKeyDown: e => {
	                  if (e.key === 'Enter') {
	                    e.preventDefault();
	                    if (e.nativeEvent && e.nativeEvent.isComposing) return;
	                    handleAddPlaceCategory();
	                  }
	                }
	              }),
	              /*#__PURE__*/React.createElement("button", {
	                type: "button",
	                className: "btn btn-poll-create",
	                style: { height: '44px', whiteSpace: 'nowrap' },
	                onClick: handleAddPlaceCategory
	              }, "추가")
	            ),
	            /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))', gap: '8px' } },
	              calPlaceCategories.map(category => /*#__PURE__*/React.createElement("div", {
	                key: category.id,
	                style: { display: 'flex', alignItems: 'center', gap: '8px' }
	              },
	                /*#__PURE__*/React.createElement(ColorSwatchPicker, {
	                  value: category.color,
	                  onChange: color => handleUpdatePlaceCategory(category.id, { color }),
	                  title: "장소 항목 색상"
	                }),
	                /*#__PURE__*/React.createElement("input", {
	                  type: "text",
	                  className: "form-input",
	                  style: { flex: 1, minWidth: 0, height: '44px', fontSize: 'var(--font-size-md)' },
	                  value: category.name,
	                  maxLength: 24,
	                  onChange: e => handleUpdatePlaceCategory(category.id, { name: e.target.value })
	                }),
	                /*#__PURE__*/React.createElement("button", {
	                  type: "button",
	                  className: "btn btn-danger",
	                  title: "장소 항목 삭제",
	                  "aria-label": "장소 항목 삭제",
	                  style: { width: '44px', minWidth: '44px', height: '44px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box' },
	                  onClick: () => handleRemovePlaceCategory(category.id)
                }, /*#__PURE__*/React.createElement(TrashIcon, { size: 16 }))
	              ))
	            )
	          ),

	          /* Submit settings button */
	          /*#__PURE__*/React.createElement("button", {
            type: "button", className: "btn btn-primary", style: { width: '100%', height: '44px', justifyContent: 'center', marginTop: '20px' },
            onClick: handleSaveCalendarSettings
          }, "설정 저장")
        ),

        /* Polls management card */
        /*#__PURE__*/React.createElement("section", { style: styles.card },
          /* Header */
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }, "data-collapse-anchor": "true", "data-collapse-key": "settings-polls", "data-collapse-label": "투표 설정" },
            /*#__PURE__*/React.createElement("h4", { style: { fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flex: '1 1 auto', minWidth: 0 } }, /*#__PURE__*/React.createElement(PollSectionIcon, null), "투표 설정"),
            /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', flexShrink: 0 } },
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-poll-create",
              onClick: () => { setEditingPoll(null); setEditingPollCalId(selectedCalId); setIsPollModalOpen(true); }
            }, "+ 새 투표")
            )
          ),

          /* Polls List */
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
            getCalendarPolls(selectedCal).length === 0 ? /*#__PURE__*/React.createElement("div", { style: { padding: '16px', color: 'var(--text-muted)', fontSize: 'var(--font-size-md)', textAlign: 'center' } }, "등록된 투표가 없습니다. 우측 상단 버튼으로 투표를 등록해 주세요.") :
            getCalendarPolls(selectedCal).map(poll => /*#__PURE__*/React.createElement("div", {
              key: poll.id,
              className: "admin-poll-row"
            },
              /* Left */
              /*#__PURE__*/React.createElement("div", { className: "admin-poll-row-main" },
                /*#__PURE__*/React.createElement("span", { className: "admin-poll-row-title", style: { fontSize: 'var(--font-size-base)', fontWeight: 'bold', color: 'var(--text-main)' } }, poll.title),
                poll.hidden && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-xs)', fontWeight: 800, color: 'var(--text-muted)', backgroundColor: '#F1F5F9', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-full)', padding: '1px 8px', marginLeft: '6px' } }, "숨김"),
                /*#__PURE__*/React.createElement("span", { className: "admin-poll-row-meta", style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, `${getActivePollOptions(poll).length}개 선택 항목 · 총 ${getPollTotalVoteCount(poll)}표${poll.deadline ? ` · 마감 ${formatPollDeadline(poll.deadline)}${isPollClosed(poll) ? ' (마감됨)' : ''}` : ''}`)
              ),
              /* Right */
              /*#__PURE__*/React.createElement("div", { className: "admin-poll-row-actions" },
                /* Edit */
                /*#__PURE__*/React.createElement("button", {
                  type: "button", className: "btn btn-secondary", style: { padding: '4px 10px', fontSize: 'var(--font-size-sm)' },
                  onClick: () => { setEditingPoll(poll); setEditingPollCalId(selectedCalId); setIsPollModalOpen(true); }
                }, "수정"),
                /* Delete */
                /*#__PURE__*/React.createElement("button", {
                  type: "button", className: "btn btn-danger", title: "삭제", style: { padding: '4px 10px', fontSize: 'var(--font-size-sm)', display: 'inline-flex', alignItems: 'center', gap: '4px' },
                  onClick: () => handleDeletePollFromAdminPage(selectedCalId, poll)
                }, /*#__PURE__*/React.createElement(TrashIcon, { size: 14 }), "삭제")
              )
            ))
          )
        )
      ) : null
    ),

    /* ================================================================= */
    /* TAB 3: POINT-IN-TIME RECOVERY & BACKUPS                           */
    /* ================================================================= */
    activeTab === 'recovery' && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      selectedCal ? /*#__PURE__*/React.createElement(React.Fragment, null,
        pushHealth && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: 'var(--font-size-xs)' } },
          [['알림 구독', pushHealth.total], ['활성', pushHealth.active], ['30일 이상 미사용', pushHealth.stale30d], ['발송 성공', pushHealth.sent], ['실패 기록', pushHealth.failed]].map(([label, value]) => /*#__PURE__*/React.createElement("span", { key: label, style: { padding: '5px 8px', borderRadius: 'var(--radius-full)', background: '#F1F5F9', color: '#334155', fontWeight: 700 } }, `${label} ${value}`))
        ),
        /* Timeline log restore card (Combined schedules, polls and chat logs!) */
        /*#__PURE__*/React.createElement("section", { className: "recovery-timeline-card", style: styles.card },
          /* Warning banner */
          /*#__PURE__*/React.createElement("div", {
            style: { backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: 'var(--radius-md)', padding: '12px 14px', color: '#B91C1C', fontSize: 'var(--font-size-md)', lineHeight: '1.5', marginBottom: '16px' }
          },
            /*#__PURE__*/React.createElement("span", { style: { fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px', verticalAlign: 'middle' } }, /*#__PURE__*/React.createElement(AlertTriangleIcon, null), "통합 시점 복구 경고: "),
            "캘린더의 일정, 투표 기록 뿐만 아니라 해당 캘린더에 전송된 채팅 로그를 포함하는 복구 타임라인입니다. 복구 지점 이후 변경된 데이터 롤백 및 시간 외 전송 메시지는 DB에서 실시간 삭제 처리됩니다."
          ),

          /* Title */
          /*#__PURE__*/React.createElement("h4", { style: styles.cardTitle, "data-collapse-anchor": "true", "data-collapse-key": "recovery-timeline", "data-collapse-label": "타임라인 복구" },
            /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, /*#__PURE__*/React.createElement(HourglassIcon, null), `타임라인 복구 (${filteredTimeline.length}건 / 전체 ${unifiedTimeline.length}건)`)
          ),

          /* Filter controls for Timeline */
          /*#__PURE__*/React.createElement("div", {
            style: {
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '10px',
              marginBottom: '12px',
              padding: '12px',
              backgroundColor: '#F1F5F9',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)'
            }
          },
            /* Keyword Search */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
              /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: '#475569' } }, "검색어 (이름, 내용, 활동)"),
              /*#__PURE__*/React.createElement("input", {
                type: "text",
                className: "form-input",
                placeholder: "검색어 입력...",
                value: timelineSearchQuery,
                onChange: e => { setTimelineSearchQuery(e.target.value); setTimelineLimit(100); },
              })
            ),
            /* Type Filter (All / Activity / Chat) */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
              /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: '#475569' } }, "로그 구분"),
              /*#__PURE__*/React.createElement("select", {
                className: "form-select",
                value: timelineTypeFilter,
                onChange: e => { setTimelineTypeFilter(e.target.value); setTimelineLimit(100); },
              },
                /*#__PURE__*/React.createElement("option", { value: "all" }, "전체 로그"),
                /*#__PURE__*/React.createElement("option", { value: "activity" }, "활동 로그만"),
                /*#__PURE__*/React.createElement("option", { value: "chat" }, "채팅 로그만")
              )
            ),
            /* Date range (Start Date) */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
              /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: '#475569' } }, "시작일"),
              /*#__PURE__*/React.createElement("input", {
                type: "date",
                className: "form-input",
                value: timelineStartDate,
                onChange: e => { setTimelineStartDate(e.target.value); setTimelineLimit(100); },
              })
            ),
            /* Date range (End Date) */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
              /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: '#475569' } }, "종료일"),
              /*#__PURE__*/React.createElement("input", {
                type: "date",
                className: "form-input",
                value: timelineEndDate,
                onChange: e => { setTimelineEndDate(e.target.value); setTimelineLimit(100); },
              })
            )
          ),

          /* Log list -- the page itself scrolls, so this doesn't need its own scrollbox */
          /*#__PURE__*/React.createElement("div", {
            style: { border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '8px', backgroundColor: '#F8FAFC' }
          },
            filteredTimeline.length === 0 ?
            /*#__PURE__*/React.createElement("div", { style: { padding: '30px', color: 'var(--text-muted)', fontSize: 'var(--font-size-md)', textAlign: 'center' } }, "조건에 맞는 타임라인 로그가 존재하지 않습니다.") :
            /*#__PURE__*/React.createElement(React.Fragment, null,
              filteredTimeline.slice(0, timelineLimit).map(log => {
                const resolveParticipant = __deps.resolveLogParticipant || (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.resolveLogParticipant) || ((l, map) => (map && map[l.participantId]) || { name: '시스템', color: '#94A3B8' });
                const formatNote = __deps.formatDetailedLogNote || (window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.formatDetailedLogNote) || (l => l.note || '');
                const pMap = (selectedCal.participants || []).reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
                const p = resolveParticipant(log, pMap);
                const detailedNoteText = formatNote(log);
                const resource = log.resource && typeof log.resource === 'object' ? log.resource : null;
                const resourceText = resource?.resourceId
                  ? `원본: ${resource.resourceId}${resource.source ? ` · 출처: ${resource.source}` : ''}${Number.isInteger(resource.imageIndex) ? ` · 이미지 ${resource.imageIndex + 1}` : ''}`
                  : '';

                const actLabel = log.type === 'chat' ? '채팅 전송' :
                                 {
                                   create: '일정 등록', update: '일정 수정', delete: '일정 삭제',
                                   poll_create: '투표 생성', poll_vote: '투표 진행', poll_cancel: '투표 취소',
                                   expense_create: '지출/수입 등록', expense_update: '지출/수입 수정', expense_delete: '지출/수입 삭제',
                                   tag_add: '사진 태그 추가', tag_remove: '사진 태그 삭제',
                                   meeting_confirm: '모임 확정', meeting_cancel: '모임 확정 취소',
                                   memo_create: '메모 추가', memo_update: '메모 변경', memo_delete: '메모 삭제',
                                   place_create: '장소 등록', place_update: '장소 수정', place_delete: '장소 삭제'
                                 }[log.action] || '활동';

                const badgeBg = log.type === 'chat' ? '#E0F2FE' :
                                {
                                  create: '#DCFCE7', update: '#DBEAFE', delete: '#FEE2E2',
                                  poll_create: '#F3E8FF', poll_vote: '#FCE7F3', poll_cancel: '#FFEDD5',
                                  expense_create: '#FEF3C7', expense_update: '#FEF3C7', expense_delete: '#FFEDD5',
                                  tag_add: '#E0E7FF', tag_remove: '#FEE2E2',
                                  meeting_confirm: '#F3E8FF', meeting_cancel: '#FEE2E2',
                                  memo_create: '#E0E7FF', memo_update: '#FEF3C7', memo_delete: '#FEE2E2',
                                  place_create: '#DCFCE7', place_update: '#DBEAFE', place_delete: '#FEE2E2'
                                }[log.action] || '#F1F5F9';

                const badgeColor = log.type === 'chat' ? '#0369A1' :
                                   {
                                     create: 'var(--status-green)', update: '#1D4ED8', delete: '#B91C1C',
                                     poll_create: '#7E22CE', poll_vote: '#BE185D', poll_cancel: '#C2410C',
                                     expense_create: '#B45309', expense_update: '#B45309', expense_delete: '#C2410C',
                                     tag_add: '#4338CA', tag_remove: '#B91C1C',
                                     meeting_confirm: '#7E22CE', meeting_cancel: '#B91C1C',
                                     memo_create: '#4338CA', memo_update: '#B45309', memo_delete: '#B91C1C',
                                     place_create: 'var(--status-green)', place_update: '#1D4ED8', place_delete: '#B91C1C'
                                   }[log.action] || 'var(--text-muted)';

                return /*#__PURE__*/React.createElement("div", {
                  key: log.id,
                  className: "admin-chat-row",
                  onClick: () => openRecoveryLogDetail(log, selectedCal),
                  style: { cursor: 'pointer' }
                },
                  /* Left: action + participant badges + date */
                  /*#__PURE__*/React.createElement("div", { className: "admin-chat-header", style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                    /*#__PURE__*/React.createElement("span", {
                      style: { fontSize: 'var(--font-size-xs)', fontWeight: 'bold', padding: '2px 6px', borderRadius: '4px', backgroundColor: badgeBg, color: badgeColor, border: `1px solid ${badgeColor}30`, whiteSpace: 'nowrap' }
                    }, actLabel),
                    /*#__PURE__*/React.createElement(ParticipantBadge, { participant: p }),
                    log.date && /*#__PURE__*/React.createElement("span", {
                      style: { fontSize: 'var(--font-size-md)', fontWeight: 'bold', color: '#475569' }
                    }, formatShortDateWithDayName(log.date))
                  ),

                  /* Middle: memo, ellipsized on wide screens like admin-chat-text, wraps on narrow */
                  detailedNoteText && detailedNoteText !== (log.date ? formatShortDateWithDayName(log.date) : '') && /*#__PURE__*/React.createElement("span", { className: "admin-chat-text", title: detailedNoteText || '' }, detailedNoteText || ''),
                  resourceText && /*#__PURE__*/React.createElement("span", { className: "admin-chat-text", title: resourceText, style: { color: '#475569', fontSize: 'var(--font-size-xs)' } }, resourceText),

                  /* Right: timestamp + restore button -- the button drops to its own full-width
                     row on mobile (recovery-restore-footer) rather than squeezing onto the
                     timestamp's line like the shared admin-chat-footer layout normally does. */
                  /*#__PURE__*/React.createElement("div", { className: "admin-chat-footer recovery-restore-footer" },
                    /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', fontWeight: '500', whiteSpace: 'nowrap' } }, formatRegisteredAt(log.timestamp)),
                    /*#__PURE__*/React.createElement("button", {
                      type: "button", className: "btn btn-secondary recovery-restore-btn", style: { fontSize: 'var(--font-size-sm)', padding: '4px 10px', whiteSpace: 'nowrap' },
                      onClick: e => { e.stopPropagation(); handleRestoreToLogTimestamp(selectedCalId, log); }
                    }, "이 시점으로 복구")
                  )
                );
              }),
              filteredTimeline.length > timelineLimit && /*#__PURE__*/React.createElement("div", {
                style: { display: 'flex', justifyContent: 'center', marginTop: '12px', paddingBottom: '4px' }
              },
                /*#__PURE__*/React.createElement("button", {
                  type: "button",
                  className: "btn btn-secondary",
                  onClick: () => setTimelineLimit(prev => prev + 100),
                  style: {
                    width: '100%',
                    fontSize: 'var(--font-size-md)',
                    padding: '8px 16px',
                    backgroundColor: '#EFF6FF',
                    borderColor: '#BFDBFE',
                    color: '#1D4ED8',
                    fontWeight: 'bold'
                  }
                }, `로그 100개 더 보기 (전체 ${filteredTimeline.length}개 중 ${timelineLimit}개 표시 중)`)
              )
            )
          )
        )
      ) : null,

      /* photoIndex rebuild (admin password CF) — gallery totals = chat∪memo∪meeting */
      /*#__PURE__*/React.createElement("section", { style: styles.card },
        /*#__PURE__*/React.createElement("div", { className: "admin-section-header" },
          /*#__PURE__*/React.createElement("div", { className: "summary-title" }, "갤러리 photoIndex 재구축"),
          /*#__PURE__*/React.createElement("div", { className: "admin-backup-actions" },
            /*#__PURE__*/React.createElement("button", {
              className: "btn btn-secondary",
              disabled: photoIndexBusy || !selectedCalId,
              onClick: () => handleRebuildPhotoIndex(false)
            }, photoIndexBusy ? "처리 중…" : ((selectedCalId || '—') + " dry-run")),
            /*#__PURE__*/React.createElement("button", {
              className: "btn btn-danger",
              disabled: photoIndexBusy || !selectedCalId,
              onClick: () => handleRebuildPhotoIndex(true)
            }, photoIndexBusy ? "처리 중…" : "적용(쓰기)")
          )
        ),
        /*#__PURE__*/React.createElement("p", { style: { margin: '0 0 10px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', lineHeight: 1.45 } },
          "선택된 캘린더의 photoIndex를 메시지·메모·확정모임 사진으로 재계산합니다. 컨텐츠/기념일 포스터는 갤러리 합계에서 제외됩니다. 이 작업은 목록·태그 참조를 복구하지만 이미 삭제된 Storage 원본·썸네일 파일 자체를 되살리지는 않습니다. 그런 사진은 원본 재업로드 또는 Storage 버전/백업 복구가 필요합니다."
        ),
        photoIndexReport && /*#__PURE__*/React.createElement("pre", {
          style: {
            margin: 0, padding: '10px 12px', borderRadius: 'var(--radius-md)',
            background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)',
            fontSize: '12px', overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word'
          }
        }, JSON.stringify(photoIndexReport, null, 2))
      ),

      /*#__PURE__*/React.createElement("section", { style: styles.card },
        /*#__PURE__*/React.createElement("div", { className: "admin-section-header" },
          /*#__PURE__*/React.createElement("div", { className: "summary-title" }, "사진 무결성 검토 큐 · 자산 그래프"),
          /*#__PURE__*/React.createElement("div", { className: "admin-backup-actions" },
            /*#__PURE__*/React.createElement("button", {
              className: "btn btn-secondary", disabled: integrityBusy || !selectedCalId,
              onClick: () => handlePrepareMediaIntegrity(false)
            }, integrityBusy ? "점검 중…" : "점검(dry-run)"),
            /*#__PURE__*/React.createElement("button", {
              className: "btn btn-primary", disabled: integrityBusy || !selectedCalId,
              onClick: () => handlePrepareMediaIntegrity(true)
            }, integrityBusy ? "처리 중…" : "검토 큐 생성·이관")
          )
        ),
        /*#__PURE__*/React.createElement("p", { style: { margin: '0 0 10px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', lineHeight: 1.45 } },
          "깨진 Storage 참조, stale owner, 태그 차이, 레거시 댓글을 원본 스냅샷과 함께 검토 큐에 기록합니다. 적용은 삭제가 아니라 assets/assetEdges 이중 기록과 확인 가능한 댓글 복사만 수행합니다. 원본이 사라진 사진은 복원·재업로드·숨김으로만 처리합니다."
        ),
        integrityReport && /*#__PURE__*/React.createElement("pre", {
          style: { margin: 0, padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', fontSize: '12px', overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }
        }, JSON.stringify(integrityReport, null, 2))
      ),

      /* Original Backup card tools */
      /*#__PURE__*/React.createElement("section", { className: "recovery-backup-card", style: styles.card },
          /*#__PURE__*/React.createElement("div", { className: "admin-section-header" },
          /*#__PURE__*/React.createElement("div", { className: "summary-title" }, "JSON 백업관리"),
          /*#__PURE__*/React.createElement("div", { className: "admin-backup-actions", "data-collapse-anchor": "true", "data-collapse-key": "recovery-backup", "data-collapse-label": "JSON 백업관리" },
            /*#__PURE__*/React.createElement("button", { className: "btn btn-secondary", onClick: () => handleDownloadBackup(''), disabled: backupBusy }, backupBusy ? "생성 중" : "전체 백업 다운로드"),
            /*#__PURE__*/React.createElement("button", { className: isRestoreMode ? "btn btn-danger" : "btn btn-secondary", onClick: handleImportClick, disabled: backupBusy },
              backupBusy ? "처리 중" : (isRestoreMode ? "JSON 파일 불러오기" : "데이터 복구 모드 필요")
            )
          )
        ),
        /*#__PURE__*/React.createElement("input", {
          ref: importInputRef, type: "file", accept: "application/json,.json", onChange: handleImportBackup, style: { display: 'none' }
        }),
        /*#__PURE__*/React.createElement("div", { className: "admin-backup-grid" },
          dashboard.calendarStats.map(stat => /*#__PURE__*/React.createElement("div", {
            key: `${stat.calendar.id}_backup_tab`, className: "admin-backup-card"
          },
            /*#__PURE__*/React.createElement("div", { style: { fontWeight: 800, color: 'var(--text-main)', fontSize: 'var(--font-size-base)' } }, stat.calendar.id, " 백업 파일"),
            /*#__PURE__*/React.createElement("div", { style: { color: 'var(--text-muted)', fontSize: 'var(--font-size-md)', margin: '4px 0 10px 0' } },
              `${stat.participants.length}명 참여자 · 활성일정 ${stat.schedules.length}건 · 투표 ${stat.pollCount}개`
            ),
            /*#__PURE__*/React.createElement("div", { style: { color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', margin: '0 0 10px 0', lineHeight: 1.45 } },
              `채팅 ${adminMsgTotal[stat.calendar.id] != null ? adminMsgTotal[stat.calendar.id] : (messagesMap[stat.calendar.id] || []).length}건 · 메모 ${adminMemoTotal[stat.calendar.id] != null ? adminMemoTotal[stat.calendar.id] : (memosMap[stat.calendar.id] || []).length}건 · 장소 ${getCalendarPlaces(stat.calendar).length}건 · 사진 ${stat.photoCount}장`
            ),
            /*#__PURE__*/React.createElement("button", {
              className: "btn btn-secondary", style: { fontSize: 'var(--font-size-sm)', padding: '4px 10px' },
              onClick: () => handleDownloadBackup(stat.calendar.id),
              disabled: backupBusy
            }, backupBusy ? '생성 중' : `${stat.calendar.id} JSON 다운로드`)
          ))
        )
      )
    )
    ,

    /* ================================================================= */
    /* TAB 4: CHAT LOGS                                                   */
    /* ================================================================= */
    activeTab === 'logs' && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      /* Unified Live Chat Logs Section */
      /*#__PURE__*/React.createElement("section", { style: styles.card },
        /* Header & Search */
        /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' },
          "data-collapse-anchor": "true", "data-collapse-key": "logs-chat", "data-collapse-label": "채팅 로그"
        },
          /*#__PURE__*/React.createElement("div", { style: { flex: '1 1 auto', minWidth: 0 } },
            /*#__PURE__*/React.createElement("h4", { style: { fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-main)', margin: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' } }, /*#__PURE__*/React.createElement(ChatSectionIcon, null), "채팅 로그", (adminMsgTotal[selectedCalId] || 0) > 0 && /*#__PURE__*/React.createElement("span", { className: `main-menu-badge ${(adminMsgTotal[selectedCalId] || 0) > 9 ? 'is-multi-digit' : 'is-single-digit'}`, "data-digits": (adminMsgTotal[selectedCalId] || 0) > 9 ? "multi" : "single" }, adminMsgTotal[selectedCalId])),
            /*#__PURE__*/React.createElement("p", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', margin: '2px 0 0 0' } }, "각 캘린더별 채팅 메시지 내역을 실시간 모니터링하고 어드민 권한으로 삭제할 수 있습니다.")
          ),
          /*#__PURE__*/React.createElement("div", {
            style: { display: 'flex', alignItems: 'center', gap: '8px', maxWidth: '100%', flex: '0 1 260px', justifyContent: 'flex-end', marginLeft: 'auto' }
          },
            /*#__PURE__*/React.createElement("input", {
              type: "text", className: "form-input", placeholder: "이름, 메시지 검색...", value: chatSearchQuery,
              onChange: e => setChatSearchQuery(e.target.value),
              style: { maxWidth: '240px', width: '100%', minWidth: 0 }
            })
          )
        ),

        /* Message list -- the page itself scrolls, so this doesn't need its own scrollbox */
        /*#__PURE__*/React.createElement("div", {
          style: { border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '8px', backgroundColor: '#F8FAFC' }
        },
          filteredMessages.length === 0 ? /*#__PURE__*/React.createElement("div", { style: { padding: '30px', color: 'var(--text-muted)', fontSize: 'var(--font-size-md)', textAlign: 'center' } }, "표시할 채팅 내역이 없습니다.") :
          filteredMessages.map(msg => {
            const cal = serverCalendars.find(c => c.id === msg.calId);
            const pMap = (cal?.participants || []).reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
            const p = pMap[msg.participantId] || { name: '알수없음', color: '#94A3B8' };
            const timeStr = new Date(msg.timestamp).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

            return /*#__PURE__*/React.createElement("div", {
              key: msg.id,
              className: 'admin-chat-row',
              onClick: () => openChatLogDetail(msg, cal),
              style: { cursor: 'pointer' }
            },
              /* Line 1: participant badge (calendar is now implied by the header's calendar select) */
              /*#__PURE__*/React.createElement("div", { className: "admin-chat-header" },
                /* Participant badge */
                /*#__PURE__*/React.createElement(ParticipantBadge, { participant: p })
              ),
              /* Line 2: full message text, wrapped rather than truncated on narrow screens */
              /*#__PURE__*/React.createElement("span", {
                className: "admin-chat-text",
                title: msg.text || ''
              }, msg.text ? highlightTextWithYellowMarker(msg.text, chatSearchQuery) : (msg.imageUrl ? '[사진 첨부됨]' : '')),
              /* Line 3: timestamp + boxed delete button */
              /*#__PURE__*/React.createElement("div", { className: "admin-chat-footer" },
                /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, timeStr),
                /*#__PURE__*/React.createElement("button", {
                  type: "button", className: "btn btn-danger", title: "삭제",
                  onClick: e => { e.stopPropagation(); handleDeleteMessageDirect(msg.calId, msg); },
                  style: { width: '26px', height: '26px', padding: 0, flexShrink: 0 }
                }, /*#__PURE__*/React.createElement(TrashIcon, { size: 14 }))
              )
            );
          }),
          (() => {
            const loadedCount = (messagesMap[selectedCalId] || []).length;
            const totalKnown = adminMsgTotal[selectedCalId];
            const totalCount = (totalKnown != null && totalKnown >= 0) ? totalKnown : null;
            const hasMore = totalCount != null && totalCount > loadedCount;
            if (!hasMore) return null;
            const step = ADMIN_MESSAGE_LIVE_LIMIT;
            const totalLabel = totalCount != null ? String(totalCount) : (loadedCount + '+');
            return /*#__PURE__*/React.createElement("div", {
              style: { display: 'flex', justifyContent: 'center', marginTop: '12px', paddingBottom: '4px' }
            },
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "btn btn-secondary",
                onClick: () => setAdminMessageLimit(prev => prev + step),
                style: {
                  width: '100%',
                  fontSize: 'var(--font-size-md)',
                  padding: '8px 16px',
                  backgroundColor: '#EFF6FF',
                  borderColor: '#BFDBFE',
                  color: '#1D4ED8',
                  fontWeight: 'bold'
                }
              }, `채팅 ${step}개 더 보기 (전체 ${totalLabel}개 중 ${loadedCount}개 표시 중)`)
            );
          })()
        )
      )
    )),

    /* Inner PollModal to Edit/Create Polls from AdminDashboard */
    (() => {
      const PollComp = PollModal || (typeof window !== 'undefined' && window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.PollModal) || (typeof window !== 'undefined' && window.GATHER_UI_DEPS && window.GATHER_UI_DEPS.PollModal);
      return isPollModalOpen && editingPollCalId && PollComp ? /*#__PURE__*/React.createElement(PollComp, {
      calendar: serverCalendars.find(c => c.id === editingPollCalId),
      poll: editingPoll,
      onRequestConfirm: requestConfirm,
      onSave: async (updatedPoll) => {
        const now = Date.now();
        const targetCal = serverCalendars.find(c => c.id === editingPollCalId);
        let nextPolls = [...(targetCal.polls || [])];
        const idx = nextPolls.findIndex(p => p.id === updatedPoll.id);
        if (idx >= 0) {
          nextPolls[idx] = updatedPoll;
        } else {
          nextPolls.push(updatedPoll);
        }

        const log = createPollActivityLog(targetCal.id, 'poll_create', '', now, updatedPoll.title);

        const updatedCal = {
          ...targetCal,
          polls: nextPolls,
          activityLogs: log ? [...getCalendarActivityLogs(targetCal), log] : getCalendarActivityLogs(targetCal),
          updatedAt: now,
          revision: (targetCal.revision || 0) + 1
        };

        const saved = await pushSingleCloudCalendar(updatedCal, now, 18, null, 'polls', log ? [log] : []);
        if (saved) {
          setServerCalendars(prev => prev.map(c => c.id === targetCal.id ? updatedCal : c));
          showAdminToast('투표 저장완료', 'success');
          setIsPollModalOpen(false);
          setEditingPoll(null);
          setEditingPollCalId(null);
        } else {
          showAdminToast('투표 저장 실패', 'error');
        }
      },
      onClose: () => {
        setIsPollModalOpen(false);
        setEditingPoll(null);
        setEditingPollCalId(null);
      },
      showToast: showAdminToast
    }) : null;
  })(),

    /* Generic layer-popup confirm dialog (replaces window.confirm) */
    confirmDialog && /*#__PURE__*/React.createElement(ConfirmDialog, {
      title: confirmDialog.title,
      message: confirmDialog.message,
      onConfirm: confirmDialog.onConfirm,
      onCancel: closeConfirmDialog,
      showPasswordInput: confirmDialog.showPasswordInput
    }),

    /* 채팅 로그 / 복구 타임라인 행을 눌렀을 때 뜨는 상세정보 레이어팝업 */
    logDetail && /*#__PURE__*/React.createElement("div", {
      onClick: closeLogDetail,
      style: {
        position: 'fixed', inset: 0, zIndex: 20600, backgroundColor: 'rgba(15,23,42,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
      }
    },
      /*#__PURE__*/React.createElement("div", {
        onClick: e => e.stopPropagation(),
        style: {
          width: '100%', maxWidth: '480px', maxHeight: '85vh', overflowY: 'auto',
          backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', padding: '20px',
          display: 'flex', flexDirection: 'column', gap: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
        }
      },
        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
          /*#__PURE__*/React.createElement("h4", { style: { margin: 0, fontSize: '1.05rem', fontWeight: 800 } }, logDetail.title),
          /*#__PURE__*/React.createElement("button", {
            type: "button", onClick: closeLogDetail, "aria-label": "닫기",
            style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }
          }, "✕")
        ),
        logDetail.images && logDetail.images.length > 0 && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', gap: '8px', flexWrap: 'wrap' }
        }, logDetail.images.map((url, idx) => /*#__PURE__*/React.createElement("img", {
          key: idx, src: url, alt: "첨부 이미지",
          style: { width: '96px', height: '96px', objectFit: 'cover', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }
        }))),
        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          logDetail.rows.map(([label, value], idx) => /*#__PURE__*/React.createElement("div", {
            key: idx, style: { display: 'flex', gap: '10px', fontSize: 'var(--font-size-sm)', alignItems: 'flex-start' }
          },
            /*#__PURE__*/React.createElement("span", { style: { flexShrink: 0, width: '92px', color: 'var(--text-muted)', fontWeight: 700 } }, label),
            /*#__PURE__*/React.createElement("span", { style: { color: 'var(--text-main)', wordBreak: 'break-word', whiteSpace: 'pre-wrap' } }, String(value))
          ))
        )
      )
    ),

    /* New calendar creation modal (replaces window.prompt) */
    isCreateCalModalOpen && /*#__PURE__*/React.createElement(AdminCreateCalendarModal, {
      onCreate: submitCreateCalendar,
      onClose: () => setIsCreateCalModalOpen(false)
    }),

    /* Restore-mode confirmation phrase modal (replaces window.prompt) */
    isRestorePhraseModalOpen && /*#__PURE__*/React.createElement(AdminRestorePhraseModal, {
      onConfirm: submitRestorePhrase,
      onClose: () => setIsRestorePhraseModalOpen(false)
    }),

    isUnifiedSearchOpen && /*#__PURE__*/React.createElement(AdminUnifiedSearchModal, {
      onClose: () => setIsUnifiedSearchOpen(false),
      onSearch: q => {
        setIsUnifiedSearchOpen(false);
        setUnifiedSearchQuery(q);
      }
    })
  );
}

  if (typeof window !== 'undefined') {
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    AdminDashboard: AdminDashboard,
  });
}
