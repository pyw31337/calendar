/**
 * Anniversary / Settlement / Poll modals (P4-18)
 */

import { showUndoableToast } from '../core/undo-toast.js';
import { snapshotSettlementCards, revertSettlementCardSave, snapshotAvailabilityFor, revertBulkAvailability } from '../core/app-undo-actions.js';
import { calculateSettlementRows, calculateSettlementTransfers } from '../core/settlement-calculator.js';
import { preserveAnniversaryCurationFields, paginateGalleryItems } from '../core/gallery-data.js';
import { isCultureLinkedAnniversary } from '../core/app-anniversary-dates.js';
import { filterSelectableSettlementExpenses, getReservedSettlementItemKeys } from '../core/settlement-card-selection.js';
import { useScrollHideHeader } from '../core/use-scroll-hide-header.js';
import { CommonPagination, useOverlayHistory } from './ui-shared.js';
import { buildSettlementCategoryView, SETTLEMENT_CATEGORY_ALL } from '../core/settlement-category.js';
import { SettlementCategoryBarRow, SettlementCategoryChips, SettlementCategorySummary } from './settlement-category-view.js';

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
const GATHER_APP_UTILS = window.GATHER_APP_UTILS || {};
const GATHER_APP_CONSTANTS = window.GATHER_APP_CONSTANTS || {};
const BULK_NO_PARTICIPANT_ID = GATHER_APP_CONSTANTS.BULK_NO_PARTICIPANT_ID || '__none__';
const SETTLEMENT_PAGE_SIZE = 100;
const BULK_WEEK_OPTIONS = Object.freeze([
  Object.freeze({ value: 1, label: '첫째주' }),
  Object.freeze({ value: 2, label: '둘째주' }),
  Object.freeze({ value: 3, label: '셋째주' }),
  Object.freeze({ value: 4, label: '넷째주' }),
  Object.freeze({ value: 5, label: '다섯째주' })
]);
const BULK_WEEKDAY_OPTIONS = Object.freeze([
  Object.freeze({ value: 1, label: '월요일' }),
  Object.freeze({ value: 2, label: '화요일' }),
  Object.freeze({ value: 3, label: '수요일' }),
  Object.freeze({ value: 4, label: '목요일' }),
  Object.freeze({ value: 5, label: '금요일' }),
  Object.freeze({ value: 6, label: '토요일' }),
  Object.freeze({ value: 0, label: '일요일' })
]);
function formatBulkWeeksLabel(weeks) {
  const sorted = [...(weeks || [])].map(Number).filter(n => n >= 1 && n <= 5).sort((a, b) => a - b);
  if (sorted.length === 5) return '매주';
  if (sorted.length === 2 && sorted[0] === 2 && sorted[1] === 4) return '짝수주';
  if (sorted.length === 3 && sorted[0] === 1 && sorted[1] === 3 && sorted[2] === 5) return '홀수주';
  const names = { 1: '첫째주', 2: '둘째주', 3: '셋째주', 4: '넷째주', 5: '다섯째주' };
  return sorted.map(w => names[w]).filter(Boolean).join(', ');
}
function formatBulkWeekdaysLabel(days) {
  const selected = new Set((days || []).map(Number));
  return BULK_WEEKDAY_OPTIONS.filter(opt => selected.has(opt.value)).map(opt => opt.label).join(', ');
}
function formatBulkPatternLabel(weeks, weekdays) {
  const weekLabel = formatBulkWeeksLabel(weeks);
  const dayLabel = formatBulkWeekdaysLabel(weekdays) || '요일';
  if (weekLabel === '매주') return `매주 ${dayLabel}`;
  return `매월 ${weekLabel} ${dayLabel}`;
}
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
function maskSettlementAccountNumber(value) {
  return String(value || '').replace(/\d/g, '*');
}
function getActiveParticipants(calendar) {
  const f = __gatherUiDeps().getActiveParticipants || GATHER_APP_UTILS.getActiveParticipants;
  return typeof f === 'function' ? f(calendar) : [];
}
function getCalendarSettlementCardsForEditor(calendar) {
  const f = __gatherUiDeps().getCalendarSettlementCards || GATHER_APP_UTILS.getCalendarSettlementCards;
  const cards = typeof f === 'function' ? f(calendar) : calendar?.settlementCards;
  return (Array.isArray(cards) ? cards : []).filter(card => card && !isTombstone(card));
}
function getCalendarPlaces(calendar) {
  const f = __gatherUiDeps().getCalendarPlaces || GATHER_APP_UTILS.getCalendarPlaces;
  return typeof f === 'function' ? f(calendar) : [];
}
function isSettlementEnabledCalendarId(...args) {
  const f = __gatherUiDeps().isSettlementEnabledCalendarId || (window.GATHER_APP_UTILS || {}).isSettlementEnabledCalendarId;
  return typeof f === 'function' ? f(...args) : true;
}
function useModalDirtyGuard(...args) {
  return __gatherUiDeps().useModalDirtyGuard(...args);
}
/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}
function writeSharedCollection(...args) {
  const f = __gatherUiDeps().writeCollectionDocumentWithFallback;
  return typeof f === 'function' ? f(...args) : null;
}

function formatDateWithDayName(...args) {
  const f = __gatherUiDeps().formatDateWithDayName || GATHER_APP_UTILS.formatDateWithDayName;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatRegisteredAt(...args) {
  const f = __gatherUiDeps().formatRegisteredAt || GATHER_APP_UTILS.formatRegisteredAt;
  return typeof f === 'function' ? f(...args) : undefined;
}
// "2026-09-20" -> "09.20(일)" for the settlement day headers.
function formatSettlementDayLabel(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
  if (!m) return String(dateStr || '');
  const day = ['일', '월', '화', '수', '목', '금', '토'][new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()];
  return `${m[2]}.${m[3]}(${day})`;
}
function formatShortDateWithDayName(...args) {
  const f = __gatherUiDeps().formatShortDateWithDayName || GATHER_APP_UTILS.formatShortDateWithDayName;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getActivePollOptions(...args) {
  const f = __gatherUiDeps().getActivePollOptions || GATHER_APP_UTILS.getActivePollOptions;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getDisplayPlaceAddress(...args) {
  const f = __gatherUiDeps().getDisplayPlaceAddress || GATHER_APP_UTILS.getDisplayPlaceAddress;
  return typeof f === 'function' ? f(...args) : undefined;
}
function searchPlaces(...args) {
  const f = window.GATHER_APP_PLACE_SEARCH && window.GATHER_APP_PLACE_SEARCH.searchPlaces;
  return typeof f === 'function' ? f(...args) : Promise.resolve({ provider: null, results: [] });
}
// Opens Kakao Map centered on a specific point with a labeled marker -- a plain link URL, no API
// key needed. getPlaceKakaoRouteUrl exists as a cross-file bridge but has no real implementation
// anywhere in the app (always resolves to undefined), so this builds the link directly instead.
function getExpenseCategories(...args) {
  const f = __gatherUiDeps().getExpenseCategories || GATHER_APP_UTILS.getExpenseCategories;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getExpenseCategory(...args) {
  const f = __gatherUiDeps().getExpenseCategory || GATHER_APP_UTILS.getExpenseCategory;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isExpenseIncomeEntry(...args) {
  const f = __gatherUiDeps().isExpenseIncomeEntry || GATHER_APP_UTILS.isExpenseIncomeEntry;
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
function readClipboardImageFiles(...args) {
  const f = __gatherUiDeps().readClipboardImageFiles || GATHER_APP_UTILS.readClipboardImageFiles;
  return typeof f === 'function' ? f(...args) : Promise.resolve([]);
}
function removeFirstUrl(...args) {
  const f = __gatherUiDeps().removeFirstUrl || GATHER_APP_UTILS.removeFirstUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function appendChatImageFiles(...args) {
  const f = __gatherUiDeps().appendChatImageFiles || GATHER_APP_UTILS.appendChatImageFiles;
  return typeof f === 'function' ? f(...args) : undefined;
}
function autoGrowTextarea(...args) {
  const f = __gatherUiDeps().autoGrowTextarea || GATHER_APP_UTILS.autoGrowTextarea;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getImageFilesFromClipboardEvent(...args) {
  const f = __gatherUiDeps().getImageFilesFromClipboardEvent || GATHER_APP_UTILS.getImageFilesFromClipboardEvent;
  return typeof f === 'function' ? f(...args) : undefined;
}
function normalizePollOptionInput(...args) {
  const f = __gatherUiDeps().normalizePollOptionInput || GATHER_APP_UTILS.normalizePollOptionInput;
  return typeof f === 'function' ? f(...args) : undefined;
}
function resolveAnniversaryImageBatch(...args) {
  const f = __gatherUiDeps().resolveAnniversaryImageBatch || GATHER_APP_UTILS.resolveAnniversaryImageBatch;
  return typeof f === 'function' ? f(...args) : undefined;
}
const KAKAO_CATEGORY_GROUP_TO_PLACE_CATEGORY = GATHER_APP_CONSTANTS.KAKAO_CATEGORY_GROUP_TO_PLACE_CATEGORY || {};
const INCOME_EXPENSE_CATEGORY = GATHER_APP_UTILS.INCOME_EXPENSE_CATEGORY || { id: 'income', name: '수입', color: 'var(--status-green)' };
function getConfirmedMeetings(...args) {
  const f = __gatherUiDeps().getConfirmedMeetings || GATHER_APP_UTILS.getConfirmedMeetings;
  return typeof f === 'function' ? f(...args) : undefined;
}
function highlightTextWithYellowMarker(...args) {
  const f = __gatherUiDeps().highlightTextWithYellowMarker || GATHER_APP_UTILS.highlightTextWithYellowMarker;
  return typeof f === 'function' ? f(...args) : undefined;
}
function copyTextToClipboard(...args) {
  const f = __gatherUiDeps().copyTextToClipboard || GATHER_APP_UTILS.copyTextToClipboard;
  return typeof f === 'function' ? f(...args) : undefined;
}
const ANNIVERSARY_CATEGORY_OPTIONS = [
  { value: 'birthday', label: '생일' },
  { value: 'event', label: '행사' },
  { value: 'festival', label: '축제' },
  { value: 'sports', label: '스포츠' },
  { value: 'movie', label: '영화' },
  { value: 'travel', label: '여행' },
  { value: 'other', label: '기타' }
];
// 캘린더에 표시되는 기념일 뱃지(getAnniversaryCategoryBadge, app-main.js)와 동일한 카테고리별
// 색상 -- 목록에서도 같은 색으로 구분되게 그대로 재사용한다.
const ANNIVERSARY_CATEGORY_COLORS = {
  birthday: '#EF4444', event: '#3B82F6', festival: '#F59E0B',
  sports: '#0EA5E9', movie: '#8B5CF6', travel: '#10B981', other: '#6B7280'
};
const ANNIVERSARY_CATEGORY_TITLE_LABEL = {
  birthday: '생일 이름',
  event: '행사 이름',
  festival: '축제 이름',
  sports: '경기 이름',
  movie: '영화 제목',
  travel: '여행 이름',
  other: '기념일 이름'
};
// 장소 검색은 모임/약속 성격이 있는 카테고리에서만 의미가 있다 (생일/여행/기타는 제외)
const ANNIVERSARY_CATEGORIES_WITH_PLACE = new Set(['event', 'festival', 'sports']);

export function AnniversaryModal({
  calendar,
  anniversaries,
  onClose,
  showToast,
  onRequestConfirm,
  onBulkRegister,
  onAnniversarySaved,
  onAnniversaryDeleted,
  isDarkTheme,
  embedded = false,
  setActiveLightbox,
  initialEditId = null,
  onInitialEditConsumed = null,
  initialDate = null
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const closeOverlay = useOverlayHistory(onClose, { enabled: !embedded, key: 'anniversary' });
  const ParticipantBackdrop = __comp.ParticipantBackdrop || __deps.ParticipantBackdrop;
  const DeadlineDateTimePicker = __comp.DeadlineDateTimePicker || __deps.DeadlineDateTimePicker || (function () { return null; });
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SegmentedToggle = __comp.SegmentedToggle || __deps.SegmentedToggle || (function Shell(p) { return React.createElement('div', p, p.children); });
  const UnderlineTabs = __comp.UnderlineTabs || __deps.UnderlineTabs;
    const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon || (function () { return '×'; });
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon || (function () { return '🗑'; });
  const CakeIcon = __comp.CakeIcon || __deps.CakeIcon;
  const BalloonIcon = __comp.BalloonIcon || __deps.BalloonIcon;
  const ConfettiIcon = __comp.ConfettiIcon || __deps.ConfettiIcon;
  const TicketsPlaneIcon = __comp.TicketsPlaneIcon || __deps.TicketsPlaneIcon;
  const MessageCircleMoreIcon = __comp.MessageCircleMoreIcon || __deps.MessageCircleMoreIcon;
  const TrophyIcon = __comp.TrophyIcon || __deps.TrophyIcon;
  const ClapperboardIcon = __comp.ClapperboardIcon || __deps.ClapperboardIcon;
    const ItemEditDeleteActions = __comp.ItemEditDeleteActions || __deps.ItemEditDeleteActions;
  const SectionCountBadge = __comp.SectionCountBadge || __deps.SectionCountBadge;
  const firebaseConfig = __deps.firebaseConfig || window.firebaseConfig;
  // sports/movie가 빠져 있던 자리 -- getAnniversaryCategoryBadge(app-main.js, 캘린더 셀 뱃지)는
  // 이미 sports를 하늘색(#0EA5E9) + 종목 이모지로, movie를 보라색(#8B5CF6) + 🎬로 별도 처리하는데,
  // 이 목록/등록 모달의 아이콘 맵에는 없어서 해당 항목이 여기서만 "카테고리 없음" 취급되어
  // 생일(빨간 케이크)로 표시되고 있었다 -- 실제 저장된 category는 맞는데 이 화면의 아이콘/색상만
  // 잘못 보였던 것.
  const ANNIVERSARY_CATEGORY_ICONS = {
    birthday: CakeIcon, event: BalloonIcon, festival: ConfettiIcon, sports: TrophyIcon, movie: ClapperboardIcon, travel: TicketsPlaneIcon, other: MessageCircleMoreIcon
  };
  const getActiveParticipants = __deps.getActiveParticipants;
  const [activeTab, setActiveTab] = React.useState('list'); // 'list', 'add', 'bulk'
  const [editingId, setEditingId] = React.useState(null); // null when registering a new anniversary
  // 목록 tab's category filter -- 'all' or one of ANNIVERSARY_CATEGORY_OPTIONS' values.
  const [listCategoryFilter, setListCategoryFilter] = React.useState('all');

  const todayStr = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  };

  // Add Anniversary form states
  const [newTitle, setNewTitle] = React.useState('');
  const [newCategory, setNewCategory] = React.useState('birthday'); // 'birthday' | 'event' | 'festival' | 'other'
  const [dayMode, setDayMode] = React.useState('single'); // 'single' (하루), 'range' (연일)
  const [repeatYearly, setRepeatYearly] = React.useState(false); // single-day only: recurs every year
  const [newType, setNewType] = React.useState('yearly'); // 'yearly', 'dday' -- kept only for editing legacy D-Day entries
  // Yearly / recurring single-day options
  const [yearlyMonth, setYearlyMonth] = React.useState(() => new Date().getMonth() + 1);
  const [yearlyDay, setYearlyDay] = React.useState(() => new Date().getDate());
  const [isLunar, setIsLunar] = React.useState(false);
  const [isLeap, setIsLeap] = React.useState(false);
  // Non-repeating single-day option (full date, since there's no recurrence to infer a year from)
  const [onceDate, setOnceDate] = React.useState(() => todayStr());
  // Multi-day (연일) range options
  const [rangeStartDate, setRangeStartDate] = React.useState(() => todayStr());
  const [rangeEndDate, setRangeEndDate] = React.useState(() => todayStr());
  // D-Day options -- the 종류 selector that created these has been removed; only reachable now
  // by editing an anniversary that was already saved as type 'dday' before this change.
  const [targetDate, setTargetDate] = React.useState(() => todayStr());
  const [ddayMode, setDdayMode] = React.useState('countdown'); // 'countdown', 'milestone'
  const [isLegacyDdayEdit, setIsLegacyDdayEdit] = React.useState(false);
  // Description (all categories) -- free text, may contain URLs (shown as capsule badges wherever displayed)
  const [newDescription, setNewDescription] = React.useState('');
  // Place (행사/축제 only)
  const [isCategorySheetOpen, setIsCategorySheetOpen] = React.useState(false);
  const [placeQuery, setPlaceQuery] = React.useState('');
  const [isPlaceSearching, setIsPlaceSearching] = React.useState(false);
  const [placeResults, setPlaceResults] = React.useState([]);
  const [selectedPlace, setSelectedPlace] = React.useState(null);
  // Photos (all categories) -- { original, thumbnail, originalBlob, thumbnailBlob } for a newly
  // picked/pasted photo not yet uploaded, or { isExisting: true, original, thumbnail } for one
  // already saved on this anniversary (same shape MemoView uses for its image attachments).
  const [photos, setPhotos] = React.useState([]);
  const [photoProcessing, setPhotoProcessing] = React.useState(null);
  const [photoUploadProgress, setPhotoUploadProgress] = React.useState(null);
  const photoFileInputRef = React.useRef(null);

  // Migrated bulk register availability states
  const [bulkParticipantId, setBulkParticipantId] = React.useState(BULK_NO_PARTICIPANT_ID);
  const [isBulkParticipantSheetOpen, setIsBulkParticipantSheetOpen] = React.useState(false);
  const [bulkWeeks, setBulkWeeks] = React.useState([]);
  const [bulkWeekdays, setBulkWeekdays] = React.useState([]);
  const [isBulkWeekSheetOpen, setIsBulkWeekSheetOpen] = React.useState(false);
  const [isBulkWeekdaySheetOpen, setIsBulkWeekdaySheetOpen] = React.useState(false);
  const [bulkNote, setBulkNote] = React.useState('');
  const [isBulkSubmitting, setIsBulkSubmitting] = React.useState(false);
  const [bulkStartDate, setBulkStartDate] = React.useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  });
  const [bulkEndDate, setBulkEndDate] = React.useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 56); // 8 weeks ahead
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const anniversaryDirtySnapshot = () => JSON.stringify([
    newTitle,
    newCategory,
    dayMode,
    repeatYearly,
    newType,
    yearlyMonth,
    yearlyDay,
    isLunar,
    isLeap,
    onceDate,
    rangeStartDate,
    rangeEndDate,
    newDescription,
    selectedPlace,
    photos.length,
    targetDate,
    ddayMode,
    bulkParticipantId,
    bulkWeeks,
    bulkWeekdays,
    bulkNote,
    bulkStartDate,
    bulkEndDate
  ]);
  const { requestClose, overlayOnClick } = useModalDirtyGuard(
    closeOverlay,
    onRequestConfirm,
    undefined,
    true,
    anniversaryDirtySnapshot,
    editingId || 'new'
  );

  const participants = getActiveParticipants(calendar);
  const isBulkNoParticipant = bulkParticipantId === BULK_NO_PARTICIPANT_ID;
      const bulkWeeksLabel = formatBulkWeeksLabel(bulkWeeks);
  const bulkWeekdaysLabel = formatBulkWeekdaysLabel(bulkWeekdays) || '요일 선택';
  const bulkPatternLabel = formatBulkPatternLabel(bulkWeeks, bulkWeekdays);
  const toggleBulkWeek = (weekValue) => {
    setBulkWeeks(prev => {
      const has = prev.includes(weekValue);
      if (has) return prev.filter(v => v !== weekValue).sort((a, b) => a - b);
      return [...prev, weekValue].sort((a, b) => a - b);
    });
  };
  const toggleBulkWeekday = (dayValue) => {
    setBulkWeekdays(prev => {
      const has = prev.includes(dayValue);
      if (has) return prev.filter(v => v !== dayValue);
      return [...prev, dayValue];
    });
  };

  const handleEditClick = (ann) => {
    setEditingId(ann.id);
    setNewTitle(ann.title || '');
    setNewCategory(ann.category || 'birthday');
    setNewDescription(ann.memo || ann.description || '');
    setSelectedPlace(ann.place || null);
    setPlaceQuery('');
    setPlaceResults([]);
    setPhotos(Array.isArray(ann.photos) ? ann.photos.map(p => ({ isExisting: true, original: p.url, thumbnail: p.thumbUrl || p.url, tags: p.tags || '', photoId: p.id || '', fingerprint: p.fingerprint || '' })) : []);
    // Content-linked entries are always a one-day calendar reminder even when this record was
    // saved before that rule existed as a range. Opening its editor converts the old shape to the
    // same single-date form used by new movie/event/festival/sports links.
    if (isCultureLinkedAnniversary(ann)) {
      setIsLegacyDdayEdit(false);
      setDayMode('single');
      setRepeatYearly(false);
      setOnceDate(ann.date || ann.startDate || todayStr());
      setIsLunar(false);
      setIsLeap(false);
    } else if (ann.type === 'dday') {
      // Pre-existing D-Day entries can no longer be created from this form, but must still be
      // editable in place rather than silently losing their targetDate/isCountDown fields.
      setIsLegacyDdayEdit(true);
      setNewType('dday');
      setTargetDate(ann.targetDate || todayStr());
      setDdayMode(ann.isCountDown ? 'countdown' : 'milestone');
    } else if (ann.type === 'range') {
      setIsLegacyDdayEdit(false);
      setDayMode('range');
      setRangeStartDate(ann.startDate || todayStr());
      setRangeEndDate(ann.endDate || todayStr());
    } else if (ann.type === 'once') {
      setIsLegacyDdayEdit(false);
      setDayMode('single');
      setRepeatYearly(false);
      setOnceDate(ann.date || todayStr());
      setIsLunar(!!ann.isLunar);
      setIsLeap(!!ann.isLeap);
    } else if (ann.type === 'repeat') {
      setIsLegacyDdayEdit(false);
      setBulkWeeks(Array.isArray(ann.weeks) ? ann.weeks.slice() : []);
      setBulkWeekdays(Array.isArray(ann.weekdays) ? ann.weekdays.slice() : []);
      setBulkStartDate(ann.startDate || bulkStartDate);
      setBulkEndDate(ann.endDate || bulkEndDate);
      setBulkNote(ann.note || ann.title || '');
      setBulkParticipantId(BULK_NO_PARTICIPANT_ID);
      setEditingId(ann.id);
      setActiveTab('bulk');
      return;
    } else {
      // 'yearly' (also the default for any legacy entry saved before the type field existed)
      setIsLegacyDdayEdit(false);
      setDayMode('single');
      setRepeatYearly(true);
      const parts = (ann.date || `${new Date().getMonth() + 1}-${new Date().getDate()}`).split('-');
      setYearlyMonth(Number(parts[0]) || (new Date().getMonth() + 1));
      setYearlyDay(Number(parts[1]) || new Date().getDate());
      setIsLunar(!!ann.isLunar);
      setIsLeap(!!ann.isLeap);
    }
    setActiveTab('add');
  };

  React.useEffect(() => {
    if (!initialEditId) return;
    const ann = (anniversaries || []).find(a => a && a.id === initialEditId);
    if (ann) handleEditClick(ann);
    if (typeof onInitialEditConsumed === 'function') onInitialEditConsumed();
  }, [initialEditId]); // intentional once when id set

  // 일정 팝업의 "+ 기념일 등록" 버튼 -- 목록을 거치지 않고 바로 그 날짜가 채워진 등록 폼으로 연다.
  React.useEffect(() => {
    if (!initialDate || initialEditId) return;
    setEditingId(null);
    setNewTitle('');
    setNewCategory('event');
    setDayMode('single');
    setRepeatYearly(false);
    setOnceDate(initialDate);
    setRangeStartDate(initialDate);
    setRangeEndDate(initialDate);
    const parts = String(initialDate).split('-');
    setYearlyMonth(Number(parts[1]) || new Date().getMonth() + 1);
    setYearlyDay(Number(parts[2]) || new Date().getDate());
    setActiveTab('add');
  }, [initialDate]); // intentional once when set

  const handleAttachPhotoFiles = async (files, intakeSource = 'clip') => {
    if (!files || files.length === 0) return;
    await appendChatImageFiles({
      files,
      currentCount: photos.length,
      setImageProcessing: setPhotoProcessing,
      setChatImages: setPhotos,
      showToast,
      intakeSource
    });
    setPhotoProcessing(null);
  };
  const handleClickPastePhotoButton = async () => {
    const files = await readClipboardImageFiles(showToast);
    if (files && files.length > 0) handleAttachPhotoFiles(files, 'paste');
  };
  const handlePhotoPaste = e => {
    const pastedFiles = getImageFilesFromClipboardEvent(e);
    if (pastedFiles.length === 0) return;
    e.preventDefault();
    handleAttachPhotoFiles(pastedFiles, 'paste');
  };
  const [isSavingAnniversary, setIsSavingAnniversary] = React.useState(false);

  const handleSaveAnniversary = async () => {
    if (!newTitle.trim()) {
      showToast('기념일 제목을 입력해 주세요.', 'error');
      const M = window.LDSMotion || window.LdsMotion;   // §32-4 흔들어 알리기
      const inp = document.querySelector('.modal-overlay input[type="text"], .bottom-sheet-overlay input[type="text"]');
      if (M && M.shake && inp) M.shake(inp.closest('.form-field, .field, .form-group') || inp);
      return;
    }
    if (!isLegacyDdayEdit && dayMode === 'range' && rangeStartDate > rangeEndDate) {
      showToast('시작일자가 종료일자보다 늦습니다.', 'error');
      return;
    }
    setIsSavingAnniversary(true);

    try {
      const stamp = Date.now();
      const anniversaryId = editingId || ('anniversary_' + stamp + '_' + Math.random().toString(36).slice(2, 8));
      const calendarId = calendar.id;

      const oldAnn = anniversaries.find(a => a.id === editingId);
      const createdAt = oldAnn ? (oldAnn.createdAt || stamp) : stamp;

      let annData = {
        id: anniversaryId,
        calendarId,
        title: newTitle.trim(),
        category: newCategory,
        createdAt: createdAt,
        updatedAt: stamp
      };
      // Saved to `memo` (not `description`) so this field is the same note shown/edited from
      // the culture-content detail popup's memo row (ui-summary-gallery.js) -- one memo, two
      // entry points, instead of two disconnected fields with the same-looking label.
      if (newDescription.trim()) annData.memo = newDescription.trim();
      if (!isLegacyDdayEdit && ANNIVERSARY_CATEGORIES_WITH_PLACE.has(newCategory) && selectedPlace) {
        annData.place = selectedPlace;
      }
      if (photos.length > 0) {
        const resolvedPhotos = await resolveAnniversaryImageBatch(calendarId, photos, setPhotoUploadProgress);
        const prevPhotos = Array.isArray(oldAnn?.photos) ? oldAnn.photos : [];
        annData.photos = (resolvedPhotos || [])
          .filter(Boolean)
          .map((p, idx) => {
            const formPhoto = photos[p.sourceIndex ?? idx] || null;
            const prev = prevPhotos.find(op => op && (op.url === p.imageUrl || op.thumbUrl === p.thumbUrl || op.url === formPhoto?.original))
              || prevPhotos[idx]
              || null;
            const out = { url: p.imageUrl, thumbUrl: p.thumbUrl };
            if (p.fingerprint) out.fingerprint = p.fingerprint;
            if (p.intake) out.intake = p.intake;
            const tags = (formPhoto && formPhoto.tags) || (prev && prev.tags) || '';
            if (tags) out.tags = tags;
            const photoId = (formPhoto && formPhoto.photoId) || (prev && prev.id) || '';
            if (photoId) out.id = photoId;
            return out;
          });
        setPhotoUploadProgress(null);
      }

      if (isLegacyDdayEdit) {
        annData.type = 'dday';
        annData.targetDate = targetDate;
        annData.isCountDown = ddayMode === 'countdown';
      } else if (dayMode === 'range') {
        annData.type = 'range';
        annData.startDate = rangeStartDate;
        annData.endDate = rangeEndDate;
      } else if (repeatYearly) {
        annData.type = 'yearly';
        annData.date = `${String(yearlyMonth).padStart(2, '0')}-${String(yearlyDay).padStart(2, '0')}`;
        annData.isLunar = isLunar;
        annData.isLeap = isLunar ? isLeap : false;
      } else {
        annData.type = 'once';
        annData.date = onceDate;
        annData.isLunar = isLunar;
        annData.isLeap = isLunar ? isLeap : false;
      }

      annData = preserveAnniversaryCurationFields(oldAnn, annData);

      const saved = await writeSharedCollection('anniversaries', calendarId, anniversaryId, annData, 'set', '기념일 저장');
      if (!saved?.success) throw new Error('Anniversary save failed');
      // Patch local state immediately rather than waiting on the realtime listener -- a write
      // that falls through to the REST fallback (see writeCollectionDocumentWithFallback) never
      // touches the Firestore SDK's own local persistence cache, so a listener whose live
      // connection is stuck (blocked/throttled WebChannel, seen on some browsers/networks) can
      // keep serving that stale cache indefinitely, surviving even a full page reload.
      if (typeof onAnniversarySaved === 'function') onAnniversarySaved(annData);
      const annBeforeSave = oldAnn ? JSON.parse(JSON.stringify(oldAnn)) : null;
      showUndoableToast(showToast, editingId ? '기념일이 수정되었습니다.' : '기념일이 등록되었습니다.', async () => {
        if (annBeforeSave) {
          const restored = await writeSharedCollection('anniversaries', calendarId, anniversaryId, annBeforeSave, 'set', '기념일 수정 되돌리기');
          if (!restored?.success) return false;
          if (typeof onAnniversarySaved === 'function') onAnniversarySaved(annBeforeSave);
          return '기념일 수정을 되돌렸습니다.';
        }
        const removed = await writeSharedCollection('anniversaries', calendarId, anniversaryId, null, 'delete', '기념일 등록 되돌리기');
        if (!removed?.success) return false;
        if (typeof onAnniversaryDeleted === 'function') onAnniversaryDeleted(anniversaryId);
        return '기념일 등록을 되돌렸습니다.';
      });

      // Reset form
      setNewTitle('');
      setNewCategory('birthday');
      setDayMode('single');
      setRepeatYearly(false);
      setIsLunar(false);
      setIsLeap(false);
      setYearlyMonth(new Date().getMonth() + 1);
      setYearlyDay(new Date().getDate());
      setOnceDate(todayStr());
      setRangeStartDate(todayStr());
      setRangeEndDate(todayStr());
      setIsLegacyDdayEdit(false);
      setNewDescription('');
      setPlaceQuery('');
      setPlaceResults([]);
      setSelectedPlace(null);
      setPhotos([]);
      setEditingId(null);
      setActiveTab('list');
    } catch (err) {
      console.error('Anniversary save error:', err);
      showToast('기념일 저장 실패', 'error');
      setPhotoUploadProgress(null);
    } finally {
      setIsSavingAnniversary(false);
    }
  };

  // Places already registered on this calendar matching the search text, shown above the live
  // Kakao/Google/Nominatim results -- mirrors DateModal's "이미 등록된 장소" suggestions
  // (ui-date-modal.js), since a private/informal or previously hand-fixed place otherwise has no
  // way to surface here even though the live geocoders find nothing for it.
  const existingPlaceSuggestions = React.useMemo(() => {
    const trimmed = placeQuery.trim();
    if (selectedPlace && selectedPlace.name === trimmed) return [];
    if (trimmed.length < 2) return [];
    const q = trimmed.toLowerCase();
    return getCalendarPlaces(calendar)
      .filter(p => (p.name || '').toLowerCase().includes(q) || (p.alias || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [placeQuery, selectedPlace, calendar]);

  const handleSelectExistingAnniversaryPlace = (place) => {
    setSelectedPlace({
      id: place.id,
      provider: 'existing',
      name: place.alias || place.name,
      address: place.address || '',
      lat: place.lat,
      lng: place.lng,
      categoryId: place.categoryId || null,
      categoryLabel: '',
      phone: '',
      url: ''
    });
    setPlaceResults([]);
    setPlaceQuery('');
  };

  const handleAnniversaryPlaceSearch = async () => {
    const q = placeQuery.trim();
    if (!q || isPlaceSearching) return;
    setIsPlaceSearching(true);
    setPlaceResults([]);
    try {
      // Without firebaseConfig, the kakao/google providers build their Cloud Functions proxy
      // URL as ".../us-central1-undefined.cloudfunctions.net/..." and fail outright, silently
      // falling through to nominatim (OpenStreetMap) -- which lacks many Korean POI names (e.g.
      // "화성에코테마파크") that Kakao's own database has. The date modal's own place search
      // (searchPlacesWithProviders in ui-date-modal.js) passes these same two options and finds
      // it without issue; this call was missing them.
      const { results } = await searchPlaces(q, { firebaseConfig, categoryMap: KAKAO_CATEGORY_GROUP_TO_PLACE_CATEGORY });
      setPlaceResults(Array.isArray(results) ? results : []);
      if (!results || results.length === 0) showToast('검색 결과가 없습니다.', 'error');
    } catch (err) {
      console.error('Anniversary place search error:', err);
      showToast('장소 검색에 실패했습니다.', 'error');
    } finally {
      setIsPlaceSearching(false);
    }
  };

  const handleDeleteAnniversary = (ann) => {
    onRequestConfirm('기념일 삭제', `"${ann.title}" 기념일을 삭제하시겠습니까?`, async () => {
      try {
        const calendarId = calendar.id;
        const annSnapshot = JSON.parse(JSON.stringify(ann));
        const deleted = await writeSharedCollection('anniversaries', calendarId, ann.id, null, 'delete', '기념일 삭제');
        if (!deleted?.success) throw new Error('Anniversary delete failed');
        if (typeof onAnniversaryDeleted === 'function') onAnniversaryDeleted(ann.id);
        showToast('기념일이 삭제되었습니다.', 'delete', 5000, async () => {
          try {
            const restored = await writeSharedCollection('anniversaries', calendarId, ann.id, annSnapshot, 'set', '기념일 복원');
            if (!restored?.success) throw new Error('Anniversary restore failed');
            if (typeof onAnniversarySaved === 'function') onAnniversarySaved(annSnapshot);
            showToast('기념일 삭제를 되돌렸습니다.', 'success', 3000);
          } catch (restoreErr) {
            console.error('Anniversary restore error:', restoreErr);
            showToast('기념일 복원 실패', 'error', 4000);
          }
        });
        if (editingId === ann.id) {
          setEditingId(null);
          setNewTitle('');
          setActiveTab('list');
        }
      } catch (err) {
        console.error('Anniversary delete error:', err);
        showToast('기념일 삭제 실패', 'error');
      }
    });
  };

  const handleApplyBulkRegister = async () => {
    if (isBulkSubmitting || !onBulkRegister) return;
    if (!bulkWeeks.length || !bulkWeekdays.length) {
      showToast('주차와 요일을 각각 하나 이상 선택해 주세요.', 'error');
      return;
    }
    const start = new Date(`${bulkStartDate}T00:00:00`);
    const end = new Date(`${bulkEndDate}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      showToast('시작일자가 종료일자보다 늦습니다.', 'error');
      return;
    }

    const weekSet = new Set(bulkWeeks.map(Number));
    const daySet = new Set(bulkWeekdays.map(Number));
    const dates = [];
    const cursor = new Date(start);
    const maxLimit = 200;
    let capped = false;
    while (cursor <= end) {
      const weekOfMonth = Math.ceil(cursor.getDate() / 7);
      if (weekSet.has(weekOfMonth) && daySet.has(cursor.getDay())) {
        if (dates.length >= maxLimit) {
          capped = true;
          break;
        }
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        dates.push(`${y}-${m}-${d}`);
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    if (dates.length === 0) {
      showToast('선택한 기간 동안 해당 패턴의 날짜가 없습니다.', 'error');
      return;
    }

    const patternLabel = formatBulkPatternLabel(bulkWeeks, bulkWeekdays);
    const confirmMsg = capped
      ? `"${patternLabel}" 패턴으로 최대 ${dates.length}개까지 등록합니다. 계속할까요?`
      : `"${patternLabel}" 패턴으로 총 ${dates.length}개의 일정을 일괄 등록하시겠습니까?`;

    onRequestConfirm(
      '일괄 등록 확인',
      confirmMsg,
      async () => {
        setIsBulkSubmitting(true);
        try {
          const participantId = bulkParticipantId || BULK_NO_PARTICIPANT_ID;
          const beforeEntries = snapshotAvailabilityFor(participantId, dates);
          // { count, note } once saved, false otherwise (the toast used to read "true개").
          const registered = await onBulkRegister(participantId, dates, bulkNote);
          if (!registered) throw new Error('Bulk register save failed');
          const successCount = Number(registered.count) || dates.length;
          // Persist a listable repeat rule so 목록 can show/edit the pattern later.
          const stamp = Date.now();
          const anniversaryId = (editingId && String(editingId).startsWith('repeat_'))
            ? editingId
            : ('repeat_' + stamp + '_' + Math.random().toString(36).slice(2, 8));
          const prev = (anniversaries || []).find(a => a && a.id === anniversaryId);
          const ruleBefore = prev ? JSON.parse(JSON.stringify(prev)) : null;
          const annData = {
            id: anniversaryId,
            calendarId: calendar.id,
            type: 'repeat',
            category: 'other',
            title: (bulkNote && String(bulkNote).trim()) || patternLabel || '반복 일정',
            weeks: bulkWeeks.slice(),
            weekdays: bulkWeekdays.slice(),
            startDate: bulkStartDate,
            endDate: bulkEndDate,
            note: bulkNote || '',
            patternLabel,
            createdAt: (prev && prev.createdAt) || stamp,
            updatedAt: stamp
          };
          let ruleSaved = false;
          try {
            const saved = await writeSharedCollection('anniversaries', calendar.id, anniversaryId, annData, 'set', '반복 일정 규칙 저장');
            ruleSaved = Boolean(saved?.success);
            if (ruleSaved && typeof onAnniversarySaved === 'function') onAnniversarySaved(annData);
          } catch (ruleErr) {
            console.error('Repeat rule save error:', ruleErr);
          }
          const toastMsg = capped
            ? `${successCount}개의 반복 일정이 등록되었습니다. (상한 ${maxLimit}개 적용)`
            : `${successCount}개의 반복 일정이 등록되었습니다.`;
          const ruleCalendarId = calendar.id;
          // 되돌리기: the dates go back to how they were (one save) and the repeat rule to its
          // earlier version, or away when this registration created it.
          showUndoableToast(showToast, toastMsg, async () => {
            if (!(await revertBulkAvailability(beforeEntries, registered.note ?? bulkNote))) return false;
            if (!ruleSaved) return '반복 일정 등록을 되돌렸습니다.';
            const ruleBack = ruleBefore
              ? await writeSharedCollection('anniversaries', ruleCalendarId, anniversaryId, ruleBefore, 'set', '반복 일정 규칙 되돌리기')
              : await writeSharedCollection('anniversaries', ruleCalendarId, anniversaryId, null, 'delete', '반복 일정 규칙 되돌리기');
            if (ruleBack?.success) {
              if (ruleBefore && typeof onAnniversarySaved === 'function') onAnniversarySaved(ruleBefore);
              if (!ruleBefore && typeof onAnniversaryDeleted === 'function') onAnniversaryDeleted(anniversaryId);
            }
            return '반복 일정 등록을 되돌렸습니다.';
          }, { type: capped ? 'info' : 'success', duration: 9000 });
          setBulkNote('');
          setBulkWeeks([]);
          setBulkWeekdays([]);
          setActiveTab('list');
        } catch (err) {
          console.error('Bulk register error:', err);
          showToast('일괄 등록에 실패했습니다.', 'error');
        } finally {
          setIsBulkSubmitting(false);
        }
      }
    );
  };

  const getYearlyDisplay = (ann) => {
    const parts = (ann.date || '01-01').split('-');
    const m = Number(parts[0]) || 1;
    const d = Number(parts[1]) || 1;
    const label = `${m}월 ${d}일`;
    return ann.isLunar ? `음력 ${label}${ann.isLeap ? ' (윤달)' : ''}` : label;
  };

    const getOnceDisplay = (ann) => {
    const parts = (ann.date || '').split('-');
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    const label = (y && m && d) ? `${y}년 ${m}월 ${d}일` : (ann.date || '');
    return ann.isLunar ? `음력 ${label}${ann.isLeap ? ' (윤달)' : ''}` : label;
  };

    const getAnniversaryDateDisplay = (ann) => {
    if (ann.type === 'yearly') return getYearlyDisplay(ann);
    if (ann.type === 'once') return getOnceDisplay(ann);
    if (ann.type === 'range') return `${formatDateWithDayName(ann.startDate)} ~ ${formatDateWithDayName(ann.endDate)}`;
    if (ann.type === 'repeat') {
      const range = (ann.startDate && ann.endDate)
        ? `${formatDateWithDayName(ann.startDate)} ~ ${formatDateWithDayName(ann.endDate)}`
        : '';
      const pattern = ann.patternLabel || formatBulkPatternLabel(ann.weeks || [], ann.weekdays || []);
      return [pattern, range].filter(Boolean).join(' · ');
    }
    return `기준일: ${ann.targetDate}`;
  };

  const renderAnniversaryRow = (ann) => {
    // 카테고리 필드가 없는 옛 항목은 목록 그룹핑과 동일하게 생일로 취급 -- 그래야 아이콘/색상이
    // 항상 표시된다 (renderGroupedAnniversaryList의 groups.has(...) 폴백과 동일한 규칙).
    const effectiveCategory = ANNIVERSARY_CATEGORY_ICONS[ann.category] ? ann.category : 'birthday';
    const categoryColor = ANNIVERSARY_CATEGORY_COLORS[effectiveCategory] || ANNIVERSARY_CATEGORY_COLORS.other;
    const RowCategoryIcon = ANNIVERSARY_CATEGORY_ICONS[effectiveCategory];
    return /*#__PURE__*/React.createElement("div", {
    key: ann.id,
    style: {
      position: 'relative',
      // Reserves just enough room for the edit/delete icons docked in the top-right corner
      // (see ItemEditDeleteActions below) -- the content column itself is no longer split into
      // a side-by-side flex row with the actions, so its description/place text can use nearly
      // the row's full width instead of always losing a wide fixed column to the buttons.
      padding: '10px 44px 10px 12px', border: `1px solid ${categoryColor}30`, borderRadius: 'var(--radius-md)',
      backgroundColor: `${categoryColor}14`
    }
  },
    /* Content -- 목록은 제목+날짜만 (뱃지/장소/설명/사진 미리보기는 일정 팝업이나 편집 화면에서
       이미 볼 수 있어 여기서는 스캔하기 쉽게 생략) -- 카테고리 색으로 배경 미색 + 제목 글자색을
       입혀서 스캔할 때 카테고리 구분이 쉽도록 함 (getAnniversaryCategoryBadge와 동일 팔레트). */
    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 } },
      /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
        RowCategoryIcon && /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', color: categoryColor } },
          /*#__PURE__*/React.createElement(RowCategoryIcon, { size: 16 })
        ),
        /*#__PURE__*/React.createElement("span", { style: { fontWeight: 800, fontSize: 'var(--font-size-base)', color: categoryColor } }, ann.title)
      ),
      /* Date details */
      /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } },
        getAnniversaryDateDisplay(ann)
      )
    ),

    /* Edit/delete icons -- same pencil+trash module used by the date modal's attendance cards,
       docked to the row's top-right corner instead of a same-row text-button column, so the
       content above can use the row's full width. */
    /*#__PURE__*/React.createElement("div", {
      style: { position: 'absolute', top: '8px', right: '8px', display: 'flex', alignItems: 'center', gap: '4px' }
    },
      /* Delete sits inside the edit form (left of 취소/수정 완료), not beside the pencil. */
      /*#__PURE__*/React.createElement(ItemEditDeleteActions, {
        onEdit: () => handleEditClick(ann),
        showDelete: false
      })
    )
  );
  };

  // '전체' 탭은 카테고리로 나누지 않고, 등록일(createdAt) 최신순으로 평평하게 나열한다 --
  // 카테고리별로 묶으면 방금 등록한 항목이 자기 카테고리 그룹 맨 위로 파묻혀 "최근 등록한 게
  // 맨 위"라는 감각이 사라지기 때문. 특정 카테고리 칩을 고르면(아래) 그 카테고리 하나만 보이는
  // 기존 그룹 렌더링을 그대로 쓴다.
  const renderFlatAnniversaryList = () => {
    return [...anniversaries]
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
      .map(renderAnniversaryRow);
  };

  // Groups the list by category, in ANNIVERSARY_CATEGORY_OPTIONS order, with a header (icon +
  // label + count) above each non-empty group -- legacy items with no category field group under
  // 생일 (getAnniversaryCategoryBadge falls back the same way for their calendar badge color).
  const renderGroupedAnniversaryList = () => {
    const groups = new Map(ANNIVERSARY_CATEGORY_OPTIONS.map(o => [o.value, []]));
    anniversaries.forEach(ann => {
      const key = groups.has(ann.category) ? ann.category : 'birthday';
      groups.get(key).push(ann);
    });
    const visibleOptions = listCategoryFilter === 'all'
      ? ANNIVERSARY_CATEGORY_OPTIONS
      : ANNIVERSARY_CATEGORY_OPTIONS.filter(o => o.value === listCategoryFilter);
    return visibleOptions.map(opt => {
      const items = groups.get(opt.value);
      if (!items.length) return null;
      const OptIcon = ANNIVERSARY_CATEGORY_ICONS[opt.value];
      return /*#__PURE__*/React.createElement("div", { key: opt.value, style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
        /*#__PURE__*/React.createElement("div", {
          style: {
            display: 'flex', alignItems: 'center', gap: '6px', fontSize: 'var(--font-size-sm)',
            fontWeight: 800, color: 'var(--text-muted)', paddingTop: '4px'
          }
        },
          OptIcon && /*#__PURE__*/React.createElement(OptIcon, { size: 16 }),
          opt.label,
          /*#__PURE__*/React.createElement("span", { style: { color: 'var(--text-light)', fontWeight: 500 } }, `(${items.length})`)
        ),
        items.map(renderAnniversaryRow)
      );
    });
  };

  const anniversaryPanelInner = /*#__PURE__*/React.createElement(React.Fragment, null,
    /* Modal Navigation Tabs */
    UnderlineTabs && /*#__PURE__*/React.createElement(UnderlineTabs, {
      ariaLabel: "기념일 탭",
      variant: "flush",
      value: activeTab,
      onChange: (id) => {
        setActiveTab(id);
        if (id === 'add') {
          setEditingId(null);
          setNewTitle('');
          setNewCategory('birthday');
          setDayMode('single');
          setRepeatYearly(false);
          setIsLunar(false);
          setIsLeap(false);
          setIsLegacyDdayEdit(false);
          setNewDescription('');
          setPlaceQuery('');
          setPlaceResults([]);
          setSelectedPlace(null);
          setPhotos([]);
        }
      },
      options: [
        { value: 'list', label: '목록' },
        { value: 'add', label: '등록' },
        { value: 'bulk', label: '반복' }
      ]
    }),

    /* 목록 tab's category filter row -- lets 생일/행사/축제/여행/기타 be viewed separately
       instead of always scrolling through every group. */
    activeTab === 'list' && anniversaries.length > 0 && /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex', gap: '6px', padding: '10px 12px', overflowX: 'auto', flexShrink: 0, alignItems: 'center'
      }
    },
      [{ value: 'all', label: '전체' }, ...ANNIVERSARY_CATEGORY_OPTIONS].map(opt => {
        const count = opt.value === 'all'
          ? anniversaries.length
          : anniversaries.filter(a => (a.category || 'birthday') === opt.value).length;
        if (opt.value !== 'all' && count === 0) return null;
        const isActive = listCategoryFilter === opt.value;
        return /*#__PURE__*/React.createElement("button", {
          key: opt.value,
          type: "button",
          onClick: () => setListCategoryFilter(opt.value),
          style: {
            flexShrink: 0,
            border: 'none',
            borderRadius: 'var(--radius-full)',
            padding: '6px 12px',
            background: isActive ? 'var(--accent-primary)' : 'var(--bg-primary)',
            color: isActive ? '#FFFFFF' : 'var(--text-muted)',
            fontWeight: 700,
            fontSize: 'var(--font-size-sm)',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }
        }, opt.label, SectionCountBadge ? /*#__PURE__*/React.createElement(SectionCountBadge, { count }) : null);
      })
    ),

    /* Modal Scrollable Body */

      /* Modal Body */
      /*#__PURE__*/React.createElement("div", { className: "modal-body", style: { padding: '16px', overflowY: 'auto' } },
        /* TAB 1: List */
        activeTab === 'list' && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', flexDirection: 'column', gap: '8px' }
        },
          anniversaries.length === 0
            ? /*#__PURE__*/React.createElement("div", {
                style: {
                  textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-md)', lineHeight: '1.5'
                }
              }, "등록된 기념일이 없습니다. 매년 돌아오는 생일이나 D-Day를 등록해 보세요. 🎂")
            : (() => {
                const grouped = listCategoryFilter === 'all' ? renderFlatAnniversaryList() : renderGroupedAnniversaryList();
                const hasAny = grouped.some(Boolean);
                return hasAny ? grouped : /*#__PURE__*/React.createElement("div", {
                  style: {
                    textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)',
                    fontSize: 'var(--font-size-md)', lineHeight: '1.5'
                  }
                }, "해당 항목에 등록된 기념일이 없습니다.");
              })()
        ),

        /* TAB 2: Register / Edit */
        activeTab === 'add' && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', flexDirection: 'column', gap: '12px' }
        },
          /* Category Field */
          /*#__PURE__*/React.createElement("div", null,
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "카테고리"),
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "form-select",
              disabled: isLegacyDdayEdit,
              style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%', textAlign: 'left', cursor: isLegacyDdayEdit ? 'default' : 'pointer' },
              onClick: () => { if (!isLegacyDdayEdit) setIsCategorySheetOpen(true); }
            },
              /*#__PURE__*/React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
                ANNIVERSARY_CATEGORY_ICONS[newCategory] && /*#__PURE__*/React.createElement(ANNIVERSARY_CATEGORY_ICONS[newCategory], { size: 18 }),
                /*#__PURE__*/React.createElement("span", { style: { fontWeight: 700, fontSize: 'var(--font-size-md)', color: 'var(--text-main)' } },
                  ANNIVERSARY_CATEGORY_OPTIONS.find(o => o.value === newCategory)?.label || '항목 선택'
                )
              ),
              /*#__PURE__*/React.createElement("svg", {
                xmlns: "http://www.w3.org/2000/svg", width: "16", height: "16", viewBox: "0 0 24 24",
                fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round",
                className: "form-select-chevron", "aria-hidden": "true"
              }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))
            )
          ),

          /* Title Field */
          /*#__PURE__*/React.createElement("div", null,
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, ANNIVERSARY_CATEGORY_TITLE_LABEL[newCategory] || '기념일 이름'),
            /*#__PURE__*/React.createElement("input", {
              type: "text",
              className: "form-input",
              style: { width: '100%' },
              placeholder: "예: 홍길동 생일, 커플 1주년",
              value: newTitle,
              onChange: e => setNewTitle(e.target.value),
              maxLength: 50
            })
          ),

          /* Description Field (all categories) */
          /*#__PURE__*/React.createElement("div", null,
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "메모"),
            /*#__PURE__*/React.createElement("textarea", {
              className: "form-input",
              style: { width: '100%', minHeight: '64px', resize: 'none', fontFamily: 'inherit', overflow: 'hidden' },
              placeholder: "메모를 입력하세요. 링크를 함께 적으면 URL 뱃지로 표시됩니다.",
              value: newDescription,
              onChange: e => { setNewDescription(e.target.value); autoGrowTextarea(e.target, 240); },
              onInput: e => autoGrowTextarea(e.target, 240),
              onPaste: handlePhotoPaste,
              maxLength: 500
            })
          ),

          /* Photo Field (all categories) -- paste an image anywhere in this field, or upload */
          /*#__PURE__*/React.createElement("div", { onPaste: handlePhotoPaste },
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "사진"),
            /*#__PURE__*/React.createElement("input", {
              ref: photoFileInputRef,
              type: "file",
              accept: "image/*",
              multiple: true,
              style: { display: 'none' },
              onChange: e => { handleAttachPhotoFiles(e.target.files); e.target.value = ''; }
            }),
            /*#__PURE__*/React.createElement("div", {
              tabIndex: 0,
              style: {
                display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px',
                padding: '10px', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-primary)', minHeight: '64px'
              }
            },
              photos.map((photo, idx) => /*#__PURE__*/React.createElement("div", {
                key: idx, style: { position: 'relative', width: '56px', height: '56px', flexShrink: 0 }
              },
                /*#__PURE__*/React.createElement("img", {
                  src: photo.thumbnail || photo.original, alt: `사진 ${idx + 1}`,
                  style: { width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }
                }),
                /*#__PURE__*/React.createElement("button", {
                  type: "button",
                  onClick: () => setPhotos(prev => prev.filter((_, i) => i !== idx)),
                  "aria-label": "사진 삭제",
                  style: {
                    position: 'absolute', top: '-6px', right: '-6px', width: '18px', height: '18px', borderRadius: '50%',
                    border: 'none', backgroundColor: 'rgba(0,0,0,0.65)', color: '#FFFFFF', fontSize: '12px',
                    lineHeight: '18px', textAlign: 'center', cursor: 'pointer', padding: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }
                }, /*#__PURE__*/React.createElement(TrashIcon, { size: 10 }))
              )),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                onClick: () => photoFileInputRef.current && photoFileInputRef.current.click(),
                style: {
                  width: '56px', height: '56px', flexShrink: 0, display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center', gap: '2px', border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-card)', color: 'var(--text-muted)',
                  cursor: 'pointer', fontSize: 'var(--font-size-xs)'
                }
              }, "+", /*#__PURE__*/React.createElement("span", null, "업로드")),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                onClick: handleClickPastePhotoButton,
                style: {
                  width: '56px', height: '56px', flexShrink: 0, display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center', gap: '2px', border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-card)', color: 'var(--text-muted)',
                  cursor: 'pointer', fontSize: 'var(--font-size-xs)'
                }
              }, /*#__PURE__*/React.createElement("span", null, "붙여넣기")),
              photoProcessing && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } },
                `처리 중... (${photoProcessing.current}/${photoProcessing.total})`
              ),
              photoUploadProgress && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } },
                `업로드 중... ${photoUploadProgress.pct}%`
              ),
              photos.length === 0 && !photoProcessing && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-light)' } },
                "이 영역에 이미지를 붙여넣거나 업로드 버튼을 눌러주세요"
              )
            )
          ),

          /* Place Field (행사/축제 only) */
          !isLegacyDdayEdit && ANNIVERSARY_CATEGORIES_WITH_PLACE.has(newCategory) && /*#__PURE__*/React.createElement("div", null,
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "장소"),
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px' } },
              /*#__PURE__*/React.createElement("input", {
                type: "text",
                className: "form-input",
                style: { flex: 1 },
                placeholder: "지명, 도로명 주소, 또는 업체명 검색",
                value: placeQuery,
                onChange: e => setPlaceQuery(e.target.value),
                onKeyDown: e => {
                  if (e.key === 'Enter') { e.preventDefault(); handleAnniversaryPlaceSearch(); }
                }
              }),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "btn btn-poll-create btn-action btn-action-dark",
                style: { padding: '0 16px', fontWeight: 800 },
                disabled: isPlaceSearching,
                onClick: handleAnniversaryPlaceSearch
              }, isPlaceSearching ? "검색 중..." : "검색")
            ),
            existingPlaceSuggestions.length > 0 && /*#__PURE__*/React.createElement("div", {
              style: {
                marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '160px', overflowY: 'auto',
                border: '1px solid rgb(var(--a-brand-rgb, 79 70 229) / 0.35)', borderRadius: 'var(--radius-md)', padding: '6px', backgroundColor: 'rgb(var(--a-brand-rgb, 79 70 229) / 0.06)'
              }
            },
              /*#__PURE__*/React.createElement("div", {
                style: { fontSize: 'var(--font-size-sm)', fontWeight: 800, color: 'var(--accent-primary)', padding: '2px 6px' }
              }, "이미 등록된 장소"),
              existingPlaceSuggestions.map(p => /*#__PURE__*/React.createElement("button", {
                key: p.id,
                type: "button",
                onClick: () => handleSelectExistingAnniversaryPlace(p),
                style: { textAlign: 'left', padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '2px' },
                className: "place-result-item"
              },
                /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-main)' } }, p.alias || p.name),
                /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(p) || p.name)
              ))
            ),
            placeResults.length > 0 && /*#__PURE__*/React.createElement("div", {
              style: {
                marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '160px', overflowY: 'auto',
                border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '6px', backgroundColor: 'var(--bg-primary)'
              }
            }, placeResults.map(r => /*#__PURE__*/React.createElement("button", {
              key: r.id,
              type: "button",
              onClick: () => { setSelectedPlace(r); setPlaceResults([]); setPlaceQuery(''); },
              style: { textAlign: 'left', padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '2px' },
              className: "place-result-item"
            },
              /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-main)' } }, r.name),
              /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(r))
            ))),
            selectedPlace && /*#__PURE__*/React.createElement("div", {
              style: {
                marginTop: '6px', padding: '10px 12px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px'
              }
            },
              /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 } },
                /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-base)', fontWeight: 800, color: 'var(--text-main)' } }, selectedPlace.name),
                /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(selectedPlace))
              ),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                onClick: () => setSelectedPlace(null),
                style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1rem', cursor: 'pointer', flexShrink: 0 }
              }, "✕")
            )
          ),

          /* Legacy D-Day edit notice + fields (only reachable by editing a pre-existing D-Day anniversary) */
          isLegacyDdayEdit && /*#__PURE__*/React.createElement("div", {
            style: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-primary)' }
          },
            /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', lineHeight: '1.4' } },
              "이전 방식(기준일 D-Day)으로 등록된 항목입니다. 날짜와 표기 방식만 수정할 수 있습니다."
            ),
            /* Target date picker */
            /*#__PURE__*/React.createElement("div", null,
              /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', marginBottom: '3px' } }, "시작일자 / 기준일자"),
              /*#__PURE__*/React.createElement(DeadlineDateTimePicker, {
                value: `${targetDate}T00:00`,
                onChange: v => setTargetDate(v.slice(0, 10))
              })
            ),
            /* Mode Selector Radio */
            /*#__PURE__*/React.createElement("div", null,
              /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', marginBottom: '3px' } }, "디데이 표기방식"),
              /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px' } },
                [['countdown', 'D-Day 카운트다운', '(D-100)'], ['milestone', '날짜수 자동경과', '(100일째)']].map(([modeVal, modeLabel, modeSub]) => /*#__PURE__*/React.createElement("label", {
                  key: modeVal,
                  className: "anniversary-type-option",
                  style: {
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    gap: '4px',
                    backgroundColor: ddayMode === modeVal ? 'rgba(59,130,246,0.06)' : 'var(--bg-primary)',
                    border: '1px solid ' + (ddayMode === modeVal ? '#3B82F6' : 'var(--border-subtle)'),
                    borderRadius: 'var(--radius-md)',
                    padding: '8px 6px',
                    fontSize: 'var(--font-size-sm)',
                    cursor: 'pointer',
                    fontWeight: ddayMode === modeVal ? 'bold' : 'normal'
                  }
                },
                  /*#__PURE__*/React.createElement("input", {
                    type: "radio",
                    name: "ddayMode",
                    value: modeVal,
                    checked: ddayMode === modeVal,
                    onChange: () => setDdayMode(modeVal),
                    // className-only hook: v2 shell (.renewal-shell.v2-design, design.css) repaints
                    // this with the custom Tabler radio icon via CSS; default shell leaves it as a
                    // native radio since no rule there targets this class.
                    className: 'gather-native-radio',
                    style: { margin: 0 }
                  }),
                  /*#__PURE__*/React.createElement("span", { style: { lineHeight: '1.25' } }, modeLabel, /*#__PURE__*/React.createElement("br"), modeSub)
                ))
              )
            )
          ),

          /* Day mode (하루 / 연일) + date fields -- hidden while editing a legacy D-Day entry.
             생일은 정의상 항상 하루이므로 이 토글 자체를 표시하지 않는다. */
          !isLegacyDdayEdit && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            newCategory !== 'birthday' && /*#__PURE__*/React.createElement(SegmentedToggle, {
              ariaLabel: "하루/연일 전환",
              value: dayMode,
              onChange: v => setDayMode(v),
              options: [{ value: 'single', label: '하루' }, { value: 'range', label: '연일' }]
            }),

            /* Single day (하루) fields */
            dayMode === 'single' && /*#__PURE__*/React.createElement("div", {
              style: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-primary)' }
            },
              /* Date picker */
              /*#__PURE__*/React.createElement("div", null,
                /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', marginBottom: '3px' } }, repeatYearly ? "월 / 일" : "날짜"),
                /*#__PURE__*/React.createElement(DeadlineDateTimePicker, {
                  dateOnly: true,
                  value: repeatYearly
                    ? `${new Date().getFullYear()}-${String(yearlyMonth).padStart(2, '0')}-${String(yearlyDay).padStart(2, '0')}`
                    : onceDate,
                  onChange: v => {
                    if (repeatYearly) {
                      const [, mm, dd] = v.split('-');
                      setYearlyMonth(Number(mm));
                      setYearlyDay(Number(dd));
                    } else {
                      setOnceDate(v.slice(0, 10));
                    }
                  }
                })
              ),
              /* Lunar / Leap / Repeat settings */
              /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '14px', marginTop: '4px', flexWrap: 'wrap' } },
                /* Solar/lunar toggle */
                /*#__PURE__*/React.createElement(SegmentedToggle, {
                  ariaLabel: "양력/음력 전환",
                  value: isLunar ? 'lunar' : 'solar',
                  onChange: v => setIsLunar(v === 'lunar'),
                  options: [{ value: 'solar', label: '양력' }, { value: 'lunar', label: '음력' }]
                }),
                /* Leap month toggle */
                isLunar && /*#__PURE__*/React.createElement("button", {
                  type: "button",
                  role: "switch",
                  "aria-checked": isLeap,
                  onClick: () => setIsLeap(!isLeap),
                  style: {
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                    padding: '12px 16px', border: '1px solid var(--border-subtle)', cursor: 'pointer',
                    borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-md)', fontWeight: isLeap ? 900 : 500,
                    whiteSpace: 'nowrap', backgroundColor: isLeap ? 'var(--accent-primary)' : 'transparent',
                    color: isLeap ? '#FFFFFF' : 'var(--text-muted)'
                  }
                }, "윤달"),
                /* Repeat yearly toggle -- styled to match the 양력/음력 SegmentedToggle exactly
                   (same outer padding/border and inner button padding) instead of a native checkbox */
                /*#__PURE__*/React.createElement("div", {
                  role: "group", "aria-label": "반복 여부",
                  style: {
                    display: 'flex', alignItems: 'stretch', padding: '3px', boxSizing: 'border-box',
                    border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', flexShrink: 0
                  }
                },
                  /*#__PURE__*/React.createElement("button", {
                    type: "button",
                    role: "switch",
                    "aria-checked": repeatYearly,
                    onClick: () => setRepeatYearly(!repeatYearly),
                    style: {
                      minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                      padding: '12px 16px', border: 'none', cursor: 'pointer', borderRadius: 'var(--radius-sm)',
                      fontSize: 'var(--font-size-md)', fontWeight: repeatYearly ? 900 : 500, whiteSpace: 'nowrap',
                      backgroundColor: repeatYearly ? 'var(--accent-primary)' : 'transparent',
                      color: repeatYearly ? '#FFFFFF' : 'var(--text-muted)'
                    }
                  }, "반복")
                )
              )
            ),

            /* Multi day (연일) fields */
            dayMode === 'range' && /*#__PURE__*/React.createElement("div", {
              style: { padding: '10px', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-primary)' }
            },
              /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', marginBottom: '3px' } }, "여행 기간"),
              /*#__PURE__*/React.createElement(DeadlineDateTimePicker, {
                dateOnly: true,
                rangeMode: true,
                rangeStart: rangeStartDate,
                rangeEnd: rangeEndDate,
                onChangeRange: ({ start, end }) => { setRangeStartDate(start); setRangeEndDate(end); }
              })
            )
          ),

          /* Save Button -- while editing: (left) 삭제 · (right) 취소 / 수정 완료 */
          editingId ? /*#__PURE__*/React.createElement("div", {
            className: "item-edit-actions-row",
            style: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }
          },
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "btn item-edit-delete-btn",
              disabled: isSavingAnniversary,
              onClick: () => {
                const ann = (anniversaries || []).find(a => a && a.id === editingId);
                if (ann) handleDeleteAnniversary(ann);
              },
              style: { marginRight: 'auto', padding: '10px 12px', background: 'none', border: 'none', color: 'var(--status-red, #DC2626)', fontWeight: 700, fontSize: 'var(--font-size-md)' }
            }, "삭제"),
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "btn btn-action-outline",
              disabled: isSavingAnniversary,
              onClick: () => { setEditingId(null); setNewTitle(''); setActiveTab('list'); },
              style: { padding: '10px 14px', fontSize: 'var(--font-size-md)' }
            }, "취소"),
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "btn btn-primary",
              onClick: handleSaveAnniversary,
              disabled: isSavingAnniversary,
              style: { justifyContent: 'center', padding: '10px 14px', fontSize: 'var(--font-size-md)' }
            }, isSavingAnniversary ? "저장 중..." : "수정 완료")
          ) : /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "btn btn-primary",
            onClick: handleSaveAnniversary,
            disabled: isSavingAnniversary,
            style: { width: '100%', justifyContent: 'center', padding: '10px', fontSize: 'var(--font-size-md)', marginTop: '6px' }
          }, isSavingAnniversary ? "저장 중..." : "기념일 등록")
        ),

        /* TAB 3: Bulk Repeating Schedule Register */
        activeTab === 'bulk' && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', flexDirection: 'column', gap: '12px' }
        },
          /* User instructions */
          /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', lineHeight: '1.45', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '6px' } },
            "매주 또는 매월 n번째 주에 반복되는 일정을 일괄 등록합니다."
          ),

          /* Week-of-month + Weekday multi-selects */
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "form-select",
              disabled: isBulkSubmitting,
              style: {
                flex: '1 1 140px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: '4px', textAlign: 'left', cursor: isBulkSubmitting ? 'default' : 'pointer', padding: '10px 8px'
              },
              onClick: () => { if (!isBulkSubmitting) setIsBulkWeekSheetOpen(true); }
            },
              /*#__PURE__*/React.createElement("span", {
                style: {
                  fontWeight: 700, color: bulkWeeks.length ? 'var(--text-main)' : 'var(--text-muted)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 'var(--font-size-md)'
                }
              }, bulkWeeks.length ? (bulkWeeksLabel || '주차 선택') : '주차 선택'),
              /*#__PURE__*/React.createElement("svg", {
                xmlns: "http://www.w3.org/2000/svg", width: "16", height: "16", viewBox: "0 0 24 24",
                fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round",
                className: "form-select-chevron", "aria-hidden": "true"
              }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))
            ),
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "form-select",
              disabled: isBulkSubmitting,
              style: {
                flex: '1 1 140px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: '4px', textAlign: 'left', cursor: isBulkSubmitting ? 'default' : 'pointer', padding: '10px 8px'
              },
              onClick: () => { if (!isBulkSubmitting) setIsBulkWeekdaySheetOpen(true); }
            },
              /*#__PURE__*/React.createElement("span", {
                style: {
                  fontWeight: 700, color: bulkWeekdays.length ? 'var(--text-main)' : 'var(--text-muted)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 'var(--font-size-md)'
                }
              }, bulkWeekdaysLabel),
              /*#__PURE__*/React.createElement("svg", {
                xmlns: "http://www.w3.org/2000/svg", width: "16", height: "16", viewBox: "0 0 24 24",
                fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round",
                className: "form-select-chevron", "aria-hidden": "true"
              }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))
            )
          ),
          /* Combined pattern summary */
          /*#__PURE__*/React.createElement("div", {
            style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', fontWeight: 700 }
          }, bulkPatternLabel),

        /* Start / End dates selectors */
        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          /* Start */
          /*#__PURE__*/React.createElement("div", { style: { flex: '1 1 130px' } },
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "시작일자"),
            /*#__PURE__*/React.createElement(DeadlineDateTimePicker, {
              dateOnly: true,
              value: bulkStartDate,
              disabled: isBulkSubmitting,
              onChange: v => setBulkStartDate(String(v || '').slice(0, 10))
            })
          ),
          /* End */
          /*#__PURE__*/React.createElement("div", { style: { flex: '1 1 130px' } },
            /*#__PURE__*/React.createElement("label", { style: { display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' } }, "종료일자"),
            /*#__PURE__*/React.createElement(DeadlineDateTimePicker, {
              dateOnly: true,
              value: bulkEndDate,
              disabled: isBulkSubmitting,
              onChange: v => setBulkEndDate(String(v || '').slice(0, 10))
            })
          )
        ),

        /* Bulk Note */
        /*#__PURE__*/React.createElement("input", {
          type: "text",
          className: "form-input",
          placeholder: "반복 일정 메모 (선택, 최대 500자)",
          maxLength: 500,
          value: bulkNote,
          onChange: e => setBulkNote(e.target.value),
          disabled: isBulkSubmitting,
          style: { width: '100%', fontSize: 'var(--font-size-md)' }
        }),

        /* Apply button */
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "btn btn-primary",
          onClick: handleApplyBulkRegister,
          disabled: isBulkSubmitting,
          style: { width: '100%', justifyContent: 'center', padding: '10px', fontSize: 'var(--font-size-md)', marginTop: '4px' }
        }, isBulkSubmitting ? "등록 진행 중..." : "반복 일정 일괄 등록")
      )
    )
  );

  const portalContent = embedded
    ? /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', flexDirection: 'column', minHeight: 0, width: '100%' }
      }, anniversaryPanelInner)
    : /*#__PURE__*/React.createElement("div", {
        className: "modal-overlay lds-bd",
        onClick: overlayOnClick,
        style: { zIndex: 11000 }
      }, /*#__PURE__*/React.createElement(ResizableModalContainer, {
        className: "modal-container anniversary-settings-modal",
        style: { maxWidth: '520px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' },
        onClick: e => e.stopPropagation()
      },
        /*#__PURE__*/React.createElement("div", {
          className: "modal-header",
          style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }
        },
          /*#__PURE__*/React.createElement("span", {
            style: { fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }
          }, /*#__PURE__*/React.createElement("svg", {
            xmlns: "http://www.w3.org/2000/svg", width: "18", height: "18", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round"
          }, /*#__PURE__*/React.createElement("path", { d: "M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" }), /*#__PURE__*/React.createElement("path", { d: "M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1" }), /*#__PURE__*/React.createElement("path", { d: "M2 21h20" }), /*#__PURE__*/React.createElement("path", { d: "M7 8v3" }), /*#__PURE__*/React.createElement("path", { d: "M12 8v3" }), /*#__PURE__*/React.createElement("path", { d: "M17 8v3" }), /*#__PURE__*/React.createElement("path", { d: "M7 4h.01" }), /*#__PURE__*/React.createElement("path", { d: "M12 4h.01" }), /*#__PURE__*/React.createElement("path", { d: "M17 4h.01" })), "기념일 & 반복 일정 설정"),
          /*#__PURE__*/React.createElement("button", {
            type: "button", onClick: requestClose, className: "modal-close-btn", "aria-label": "닫기",
            style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', padding: '4px' }
          }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }))
        ),
        anniversaryPanelInner
      ));

  // Bottom-sheet rule: never nest under ResizableModalContainer (CSS transform traps fixed) --
  // portaled as its own sibling rather than embedded inside portalContent's JSX tree.
  const bulkParticipantSheet = isBulkParticipantSheetOpen && /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet-overlay lds-bd",
    onClick: () => setIsBulkParticipantSheetOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet",
    onClick: e => e.stopPropagation()
  },
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
      /*#__PURE__*/React.createElement("h4", null, "참여자 선택"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
        onClick: () => setIsBulkParticipantSheetOpen(false)
      }, "✕")
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
      /*#__PURE__*/React.createElement("button", {
        key: BULK_NO_PARTICIPANT_ID,
        type: "button",
        className: "bottom-sheet-item",
        onClick: () => {
          setBulkParticipantId(BULK_NO_PARTICIPANT_ID);
          setIsBulkParticipantSheetOpen(false);
        }
      }, /*#__PURE__*/React.createElement("span", {
        style: { display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)', fontWeight: 700 }
      }, "참여자 없음"), isBulkNoParticipant && /*#__PURE__*/React.createElement("span", { style: { marginLeft: 'auto', color: 'var(--accent-primary)', fontWeight: 800 } }, "✓")),
      participants.map(p => /*#__PURE__*/React.createElement("button", {
        key: p.id,
        type: "button",
        className: "bottom-sheet-item",
        onClick: () => {
          setBulkParticipantId(p.id);
          setIsBulkParticipantSheetOpen(false);
        }
      }, ParticipantBackdrop ? /*#__PURE__*/React.createElement(ParticipantBackdrop, { participant: p, name: p.name, dotSize: 12 }) : /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', color: p.color, fontWeight: 700 } }, /*#__PURE__*/React.createElement("span", { className: "color-dot", style: { backgroundColor: p.color, width: '12px', height: '12px' } }), p.name),
        bulkParticipantId === p.id && /*#__PURE__*/React.createElement("span", { style: { marginLeft: 'auto', color: 'var(--accent-primary)', fontWeight: 800 } }, "✓")))
    )
  ));

  const bulkWeekSheet = isBulkWeekSheetOpen && /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet-overlay lds-bd",
    onClick: () => setIsBulkWeekSheetOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet",
    onClick: e => e.stopPropagation()
  },
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
      /*#__PURE__*/React.createElement("h4", null, "주차 선택"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
        onClick: () => setIsBulkWeekSheetOpen(false)
      }, "✕")
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
      BULK_WEEK_OPTIONS.map(opt => {
        const selected = bulkWeeks.includes(opt.value);
        return /*#__PURE__*/React.createElement("button", {
          key: opt.value,
          type: "button",
          className: "bottom-sheet-item",
          onClick: () => toggleBulkWeek(opt.value)
        },
          /*#__PURE__*/React.createElement("span", { style: { fontWeight: 700, color: 'var(--text-main)' } }, opt.label),
          selected && /*#__PURE__*/React.createElement("span", { style: { marginLeft: 'auto', color: 'var(--accent-primary)', fontWeight: 800 } }, "✓")
        );
      })
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-footer" },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-primary",
        style: { width: '100%', justifyContent: 'center' },
        onClick: () => setIsBulkWeekSheetOpen(false)
      }, "확인")
    )
  ));

  const bulkWeekdaySheet = isBulkWeekdaySheetOpen && /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet-overlay lds-bd",
    onClick: () => setIsBulkWeekdaySheetOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet",
    onClick: e => e.stopPropagation()
  },
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
      /*#__PURE__*/React.createElement("h4", null, "요일 선택"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
        onClick: () => setIsBulkWeekdaySheetOpen(false)
      }, "✕")
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
      BULK_WEEKDAY_OPTIONS.map(opt => {
        const selected = bulkWeekdays.includes(opt.value);
        return /*#__PURE__*/React.createElement("button", {
          key: opt.value,
          type: "button",
          className: "bottom-sheet-item",
          onClick: () => toggleBulkWeekday(opt.value),
          style: opt.value === 0 ? { color: '#EF4444' } : undefined
        },
          /*#__PURE__*/React.createElement("span", { style: { fontWeight: 700, color: opt.value === 0 ? '#EF4444' : 'var(--text-main)' } }, opt.label),
          selected && /*#__PURE__*/React.createElement("span", { style: { marginLeft: 'auto', color: 'var(--accent-primary)', fontWeight: 800 } }, "✓")
        );
      })
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-footer" },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-primary",
        style: { width: '100%', justifyContent: 'center' },
        onClick: () => setIsBulkWeekdaySheetOpen(false)
      }, "확인")
    )
  ));

  // Category picker sheet -- built as a bespoke bottom sheet (reusing the shared
  // .bottom-sheet-* classes for visual consistency) rather than SimpleBottomSheetPicker, since
  // each row needs a leading category icon that picker doesn't support.
  const categorySheet = isCategorySheetOpen && /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet-overlay lds-bd",
    onClick: () => setIsCategorySheetOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet",
    onClick: e => e.stopPropagation()
  },
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
      /*#__PURE__*/React.createElement("h4", null, "카테고리 선택"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
        onClick: () => setIsCategorySheetOpen(false)
      }, "✕")
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
      // 스포츠는 컨텐츠 페이지(지역축제/문화행사/스포츠)에서 "캘린더와 연동"으로 자동
      // 등록될 때만 쓰는 카테고리라, 직접 만드는 기념일 카테고리 목록에는 노출하지 않는다.
      ANNIVERSARY_CATEGORY_OPTIONS.filter(opt => opt.value !== 'sports').map(opt => {
        const OptIcon = ANNIVERSARY_CATEGORY_ICONS[opt.value];
        return /*#__PURE__*/React.createElement("button", {
          key: opt.value,
          type: "button",
          className: "bottom-sheet-item",
          onClick: () => {
            setNewCategory(opt.value);
            if (opt.value === 'birthday') {
              setDayMode('single');
            }
            setIsCategorySheetOpen(false);
          }
        },
          OptIcon && /*#__PURE__*/React.createElement(OptIcon, { size: 20 }),
          /*#__PURE__*/React.createElement("span", null, opt.label)
        );
      })
    )
  ));

  return /*#__PURE__*/React.createElement(React.Fragment, null,
    embedded
      ? portalContent
      : (typeof document !== 'undefined' && ReactDOM.createPortal
        ? ReactDOM.createPortal(portalContent, document.body)
        : portalContent),
    bulkParticipantSheet && typeof document !== 'undefined' && ReactDOM.createPortal
      ? ReactDOM.createPortal(bulkParticipantSheet, document.body)
      : bulkParticipantSheet,
    bulkWeekSheet && typeof document !== 'undefined' && ReactDOM.createPortal
      ? ReactDOM.createPortal(bulkWeekSheet, document.body)
      : bulkWeekSheet,
    bulkWeekdaySheet && typeof document !== 'undefined' && ReactDOM.createPortal
      ? ReactDOM.createPortal(bulkWeekdaySheet, document.body)
      : bulkWeekdaySheet,
    categorySheet && typeof document !== 'undefined' && ReactDOM.createPortal
      ? ReactDOM.createPortal(categorySheet, document.body)
      : categorySheet
  );
}

/* Bank account number formatting helper */
function isCarryoverSettlementItem(item) {
  const label = String(item?.label || item?.title || item?.note || '').toLowerCase();
  return label.includes('이월') || label.includes('전년이월') || label.includes('전월이월');
}

function orderSettlementItemsForDisplay(items) {
  return items.slice().sort((a, b) => Number(isCarryoverSettlementItem(a)) - Number(isCarryoverSettlementItem(b)));
}

function formatBankAccountNumber(bankName, value) {
  if (!value) return '';
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  const bank = String(bankName || '').trim();

  if (bank.includes('신한')) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5, 14)}`;
  }
  if (bank.includes('우리')) {
    if (digits.length <= 4) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
    return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7, 14)}`;
  }
  if (bank.includes('국민') || bank.includes('KB')) {
    if (digits.length <= 6) return digits;
    if (digits.length <= 8) return `${digits.slice(0, 6)}-${digits.slice(6)}`;
    return `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 14)}`;
  }
  if (bank.includes('카카오뱅크')) {
    if (digits.length <= 4) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 13)}`;
  }
  if (bank.includes('토스')) {
    if (digits.length <= 4) return digits;
    if (digits.length <= 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
  }
  if (bank.includes('농협') || bank.includes('NH')) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    if (digits.length <= 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}-${digits.slice(11, 13)}`;
  }
  if (bank.includes('하나')) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 9) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 9)}-${digits.slice(9, 14)}`;
  }
  if (bank.includes('기업') || bank.includes('IBK')) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 9) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    if (digits.length <= 11) return `${digits.slice(0, 3)}-${digits.slice(3, 9)}-${digits.slice(9)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 9)}-${digits.slice(9, 11)}-${digits.slice(11, 14)}`;
  }

  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}-${digits.slice(11, 14)}`;
}

export function CreateSettlementModal({ calendar, initialData, onClose, onSave, onDeleteCard, onToggleStatus, showToast, onRequestConfirm }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const closeOverlay = useOverlayHistory(onClose, { enabled: true, key: 'settlement-editor' });
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || ((props) => React.createElement('div', props, props.children));
  const ResizableListSection = __comp.ResizableListSection || __deps.ResizableListSection;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon || (() => '×');
  const UnderlineTabs = __comp.UnderlineTabs || __deps.UnderlineTabs;
  const SimpleBottomSheetPicker = __comp.SimpleBottomSheetPicker || __deps.SimpleBottomSheetPicker || ((props) => React.createElement('select', {
    value: props.value ?? '',
    onChange: event => props.onSelect?.(event.target.value),
    disabled: props.disabled,
    style: props.style
  }, (props.options || []).map(option => {
    const item = typeof option === 'object' ? option : { value: option, label: option };
    return React.createElement('option', { key: String(item.value), value: item.value }, item.label ?? item.value);
  })));
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon || (() => '🗑');
  const PencilIcon = __comp.PencilIcon || __deps.PencilIcon || (() => '✎');
  const ImageDownIcon = __comp.ImageDownIcon || __deps.ImageDownIcon || (() => '⬇');
  const ParticipantBackdrop = __comp.ParticipantBackdrop || __deps.ParticipantBackdrop;
  const MainCalendarArrow = ({ direction }) => React.createElement('svg', {
    xmlns: 'http://www.w3.org/2000/svg', width: '20', height: '20', viewBox: '0 0 24 24',
    fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round',
    style: { transform: direction === 'left' ? 'rotate(90deg)' : 'rotate(-90deg)' }
  },
    React.createElement('path', { stroke: 'none', d: 'M0 0h24v24H0z', fill: 'none' }),
    React.createElement('path', { d: 'M6 9l6 6l6 -6' })
  );

  const cardToEdit = initialData || null;
  // A draft (모임 확정 → 정산 만들기, settlement-draft.js) only pre-fills the form: it is still a
  // new card -- 정산 생성 title, no 삭제/마감, a fresh id on save.
  const isEditing = !!cardToEdit && !cardToEdit.isDraft;

  const activeParticipants = getActiveParticipants(calendar);
  const participantOptions = React.useMemo(() => {
    if (!Array.isArray(activeParticipants) || activeParticipants.length === 0) return ['참여자'];
    return activeParticipants.map(p => typeof p === 'string' ? p : (p?.name || p?.id || '참여자')).filter(Boolean);
  }, [activeParticipants]);

  const participantPickerOptions = React.useMemo(() => {
    if (!Array.isArray(activeParticipants) || activeParticipants.length === 0) {
      return [{ value: '참여자', label: '참여자' }];
    }
    const defaultColors = ['#EF4444', '#F97316', 'var(--status-green)', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#14B8A6'];
    return activeParticipants.map((p, idx) => {
      const name = typeof p === 'string' ? p : (p?.name || p?.id || '참여자');
      const color = (typeof p === 'object' && p?.color) ? p.color : defaultColors[idx % defaultColors.length];
      return { value: name, label: name, color: color };
    });
  }, [activeParticipants]);

  const BANK_OPTIONS = ['토스뱅크', '카카오뱅크', '신한은행', 'KB국민은행', 'NH농협은행', '우리은행', '하나은행', 'IBK기업은행', '카카오페이', '네이버페이', '기타'];
  const bankPickerOptions = React.useMemo(() => {
    return BANK_OPTIONS.map(b => ({ value: b, label: b }));
  }, [BANK_OPTIONS]);

  const today = new Date();
  const [title, setTitle] = React.useState(() => cardToEdit?.title || '1/N 간편 송금');

  const [participantRows, setParticipantRows] = React.useState(() => {
    if (Array.isArray(cardToEdit?.participantRows) && cardToEdit.participantRows.length > 0) {
      const seen = new Set();
      return cardToEdit.participantRows.filter(row => {
        const name = String(row?.participantId || '').trim();
        if (!name || seen.has(name)) return false;
        seen.add(name);
        return true;
      }).map(row => ({
        id: row.id || `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        participantId: row.participantId,
        memo: String(row.memo || row.note || '').trim()
      }));
    }
    if (Array.isArray(cardToEdit?.participants) && cardToEdit.participants.length > 0) {
      const perAmt = cardToEdit.perPersonAmount || (cardToEdit.participants.length > 0 ? Math.round((cardToEdit.amount || 0) / cardToEdit.participants.length) : 0);
      const seen = new Set();
      return cardToEdit.participants.filter(pName => {
        const name = String(pName || '').trim();
        if (!name || seen.has(name)) return false;
        seen.add(name);
        return true;
      }).map((pName, idx) => ({
        id: `pr_${idx}_${Date.now()}`,
        participantId: pName,
        memo: '',
        amount: perAmt
      }));
    }
    const defaultP = participantOptions[0] || '참여자';
    return [{ id: `pr_0_${Date.now()}`, participantId: defaultP, amount: 0 }];
  });
  const [participantToAdd, setParticipantToAdd] = React.useState('');
  const [participantMemoInput, setParticipantMemoInput] = React.useState('');
  const [editingParticipantRowId, setEditingParticipantRowId] = React.useState(null);
  const [isSavingSettlementCard, setIsSavingSettlementCard] = React.useState(false);
  const availableParticipantPickerOptions = React.useMemo(() => {
    const selected = new Set(participantRows
      .filter(row => row?.id !== editingParticipantRowId)
      .map(row => row?.participantId)
      .filter(Boolean));
    return participantPickerOptions.filter(option => !selected.has(option.value));
  }, [participantPickerOptions, participantRows, editingParticipantRowId]);
  const participantPickerOptionsWithSelectionState = React.useMemo(() => {
    const selected = new Set(participantRows
      .filter(row => row?.id !== editingParticipantRowId)
      .map(row => row?.participantId)
      .filter(Boolean));
    return participantPickerOptions.map(option => ({
      ...option,
      disabled: selected.has(option.value),
      statusText: selected.has(option.value) ? '선택됨' : ''
    }));
  }, [participantPickerOptions, participantRows, editingParticipantRowId]);
  React.useEffect(() => {
    const editingRow = participantRows.find(row => row?.id === editingParticipantRowId);
    const isCurrentEditingValue = Boolean(editingRow && participantToAdd === editingRow.participantId);
    if (participantToAdd && !isCurrentEditingValue && !availableParticipantPickerOptions.some(option => option.value === participantToAdd)) {
      setParticipantToAdd(availableParticipantPickerOptions[0]?.value || '');
    }
  }, [availableParticipantPickerOptions, participantRows, editingParticipantRowId, participantToAdd]);
  // 개인 지출은 캘린더 전체 참여자가 아니라, 이 정산 카드의 일반 탭에
  // 등록된 참여자만 선택할 수 있어야 한다. 일반 탭의 행이 단일 기준(source of truth)이다.
  const personalParticipantPickerOptions = React.useMemo(() => {
    const activeByName = new Map(activeParticipants.map((p, idx) => {
      const name = typeof p === 'string' ? p : (p?.name || p?.id || '참여자');
      return [name, { name, color: (typeof p === 'object' && p?.color) || ['#EF4444', '#F97316', 'var(--status-green)', '#3B82F6', '#6366F1'][idx % 5] }];
    }));
    const seen = new Set();
    const options = [];
    participantRows.forEach(row => {
      const name = String(row?.participantId || '').trim();
      if (!name || seen.has(name)) return;
      seen.add(name);
      const person = activeByName.get(name) || { name, color: '#3B82F6' };
      options.push({ value: name, label: name, color: person.color });
    });
    return options.length > 0 ? options : [{ value: '참여자', label: '참여자', color: '#3B82F6' }];
  }, [activeParticipants, participantRows]);

  const [bankName, setBankName] = React.useState(() => cardToEdit?.bankName || '토스뱅크');
  const [otherBankName, setOtherBankName] = React.useState(() => cardToEdit?.otherBankName || '');
  const [depositorName, setDepositorName] = React.useState(() => cardToEdit?.depositorName || '');
  const [accountNumber, setAccountNumber] = React.useState(() => cardToEdit?.accountNumber || '');
  // Persisted on the settlement card itself (isAccountNumberHidden, saved alongside
  // accountNumber below) rather than being a local-only display toggle -- it needs to survive
  // reopening this modal and to mask the account number everywhere else the card is shown
  // (SettlementSummaryModal's card list, the card-image canvas export below), not just here.
  const [isAccountNumberHidden, setIsAccountNumberHidden] = React.useState(() => !!cardToEdit?.isAccountNumberHidden);
  const [activeTab, setActiveTab] = React.useState('general');
  const [isSettlementCardPreviewOpen, setIsSettlementCardPreviewOpen] = React.useState(false);
  const [settlementCardImageUrl, setSettlementCardImageUrl] = React.useState(null);

  const [personalExpenses, setPersonalExpenses] = React.useState(() => {
    if (Array.isArray(cardToEdit?.personalExpenses) && cardToEdit.personalExpenses.length > 0) {
      return cardToEdit.personalExpenses;
    }
    return [];
  });

  const [year, setYear] = React.useState(() => {
    if (cardToEdit?.monthStr && cardToEdit.monthStr.includes('-')) {
      const y = parseInt(cardToEdit.monthStr.split('-')[0], 10);
      if (!isNaN(y)) return y;
    }
    return today.getFullYear();
  });
  const [month, setMonth] = React.useState(() => {
    if (cardToEdit?.monthStr && cardToEdit.monthStr.includes('-')) {
      const m = parseInt(cardToEdit.monthStr.split('-')[1], 10) - 1;
      if (!isNaN(m) && m >= 0 && m <= 11) return m;
    }
    return today.getMonth();
  });

  const [checkedItems, setCheckedItems] = React.useState(() => {
    if (cardToEdit?.checkedItems && typeof cardToEdit.checkedItems === 'object') {
      return cardToEdit.checkedItems;
    }
    return {};
  });
  const checkedItemsHydratedRef = React.useRef(false);

  const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const confirmed = getConfirmedMeetings(calendar);

  const monthlyExpenses = React.useMemo(() => {
    const list = [];
    if (!Array.isArray(confirmed)) return list;
    confirmed.forEach(m => {
      if (!m || !m.date) return;
      const dateStr = typeof m.date === 'string' ? m.date : String(m.date || '');
      if (!dateStr || !dateStr.startsWith(monthStr)) return;
      const exps = Array.isArray(m.expenses) ? m.expenses : [];
      exps.forEach((exp, idx) => {
        if (!exp || isTombstone(exp)) return;
        const textToTest = (exp.label || exp.title || exp.note || exp.category || '').toLowerCase();
        if (textToTest.includes('이월') || textToTest.includes('전년이월') || textToTest.includes('전월이월')) return;
        const key = `${dateStr}_${exp.id || idx}_${exp.amount || 0}`;
        list.push({ ...exp, date: dateStr, itemKey: key, isIncome: Number(exp.amount || 0) < 0 });
      });
    });
    // The settlement editor selects shared expenses only. Income entries
    // (shown with a `+` amount) must not appear here or participate in the
    // editor's checked-item state. 자비부담(self-pay) items are personal, not shared -- they
    // must not be selectable as a settlement target here either.
    return list.filter(item => !item.isIncome && !item.isSelfPay);
  }, [confirmed, monthStr]);

  // One expense entry may be claimed by only one settlement card.  Use its persisted
  // item key rather than the label (labels can legitimately repeat) and omit the card
  // currently being edited so its own selected items remain editable.
  const reservedSettlementItemKeys = React.useMemo(() => (
    getReservedSettlementItemKeys(getCalendarSettlementCardsForEditor(calendar), cardToEdit?.id)
  ), [calendar, cardToEdit?.id]);
  const selectableMonthlyExpenses = React.useMemo(() => (
    filterSelectableSettlementExpenses(monthlyExpenses, reservedSettlementItemKeys)
  ), [monthlyExpenses, reservedSettlementItemKeys]);
  const excludedMonthlyExpenseCount = monthlyExpenses.length - selectableMonthlyExpenses.length;
  // A card can have duplicate selections from data created before the reservation rule
  // existed. Keep them out of totals, previews, and the next save as well as the picker.
  const selectedCheckedItems = React.useMemo(() => Object.fromEntries(
    Object.entries(checkedItems).filter(([key]) => !reservedSettlementItemKeys.has(key))
  ), [checkedItems, reservedSettlementItemKeys]);

  React.useEffect(() => {
    // `confirmed` can be recreated while the modal is open. Hydrating on
    // every render would re-add an item immediately after the user unchecks
    // it, making persisted checked items impossible to turn off.
    if (checkedItemsHydratedRef.current || selectableMonthlyExpenses.length === 0) return;
    checkedItemsHydratedRef.current = true;
    const savedKeys = Array.isArray(cardToEdit?.checkedItemKeys) ? cardToEdit.checkedItemKeys : [];
    if (savedKeys.length === 0) return;
    const initialChecked = {};
    selectableMonthlyExpenses.forEach(item => {
      if (savedKeys.includes(item.itemKey)) initialChecked[item.itemKey] = item;
    });
    if (Object.keys(initialChecked).length > 0) {
      setCheckedItems(prev => ({ ...initialChecked, ...prev }));
    }
  }, [selectableMonthlyExpenses, cardToEdit]);

  const formatShortDateWithDay = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string' || !dateStr.includes('-')) return dateStr || '';
    const [y, m, d] = dateStr.split('-');
    const dateObj = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
    const dayNamesShort = ['일', '월', '화', '수', '목', '금', '토'];
    const dayName = dayNamesShort[dateObj.getDay()] || '';
    return `${y.slice(2)}.${m}.${d} (${dayName})`;
  };

  const { totalExpense, settlementPerPerson } = React.useMemo(() => {
    let exp = 0;
    Object.values(selectedCheckedItems).forEach(item => {
      const amt = Number(item.amount || 0);
      if (!item.isIncome) exp += Math.abs(amt);
    });
    const count = Math.max(1, participantRows.length);
    const perPerson = Math.round(exp / count);
    return { totalExpense: exp, settlementPerPerson: perPerson };
  }, [selectedCheckedItems, participantRows.length]);

  // Shared expenses that were tagged with a specific 지출자 (payer, not 공금지출) in the date
  // modal's 정산 tab already represent a personal advance -- fold them in as if they were
  // personalExpenses rows so the same amount never has to be re-typed here by hand.
  const autoPersonalItems = React.useMemo(() => {
    return Object.values(selectedCheckedItems)
      .filter(item => item && !item.isIncome && String(item.payerId || '').trim())
      .map(item => ({ ...item, participantId: String(item.payerId).trim() }));
  }, [selectedCheckedItems]);
  const unresolvedAutoPayers = React.useMemo(() => {
    const rowNames = new Set(participantRows.map(row => row?.participantId).filter(Boolean));
    return Array.from(new Set(autoPersonalItems.map(item => item.participantId).filter(name => !rowNames.has(name))));
  }, [autoPersonalItems, participantRows]);
  const personalExpenseTotals = React.useMemo(() => {
    const totals = new Map();
    personalExpenses.forEach(item => {
      const participantId = item?.participantId || '참여자';
      // Older records stored a positive number for a negative personal
      // expense. Keep those records compatible while new records use signed
      // amounts explicitly.
      const amount = item?.signedAmount
        ? (Number(item.amount) || 0)
        : -Math.abs(Number(item?.amount) || 0);
      totals.set(participantId, (totals.get(participantId) || 0) + amount);
    });
    autoPersonalItems.forEach(item => {
      const amount = -Math.abs(Number(item.amount) || 0);
      totals.set(item.participantId, (totals.get(item.participantId) || 0) + amount);
    });
    return totals;
  }, [personalExpenses, autoPersonalItems]);

  const hasSharedExpenses = Object.keys(selectedCheckedItems).length > 0;
  const settlementRows = React.useMemo(() => calculateSettlementRows(
    totalExpense,
    participantRows.map(row => row?.participantId),
    personalExpenseTotals,
    depositorName
  ), [totalExpense, participantRows, personalExpenseTotals, depositorName]);
  const getIndividualSettlementAmount = (participantId) => {
    if (!hasSharedExpenses) return 0;
    return settlementRows.find(row => row.name === participantId)?.amount || 0;
  };

  const handleAccountNumberChange = (e) => {
    const val = e.target.value;
    if (bankName === '기타') {
      setAccountNumber(String(val).replace(/[^0-9-]/g, ''));
      return;
    }
    const formatted = formatBankAccountNumber(bankName, val);
    setAccountNumber(formatted);
  };

  const handleBankNameChange = (newBank) => {
    setBankName(newBank);
    if (accountNumber) {
      setAccountNumber(newBank === '기타'
        ? String(accountNumber).replace(/[^0-9-]/g, '')
        : formatBankAccountNumber(newBank, accountNumber));
    }
  };

  const toggleCheckItem = (item) => {
    setCheckedItems(prev => {
      const next = { ...prev };
      if (next[item.itemKey]) delete next[item.itemKey];
      else next[item.itemKey] = item;
      return next;
    });
  };

  const handleAddParticipantRow = () => {
    const defaultP = String(participantToAdd || '').trim();
    const memo = String(participantMemoInput || '').trim().slice(0, 500);
    if (!defaultP) return;
    if (editingParticipantRowId) {
      if (participantRows.some(row => row.id !== editingParticipantRowId && row.participantId === defaultP)) {
        if (showToast) showToast('이미 등록된 참여자입니다.', 'warning');
        return;
      }
      setParticipantRows(prev => prev.map(row => row.id === editingParticipantRowId
        ? { ...row, participantId: defaultP, memo }
        : row));
    } else {
      if (participantRows.some(row => row.participantId === defaultP)) {
        if (showToast) showToast('이미 등록된 참여자입니다.', 'warning');
        return;
      }
      setParticipantRows(prev => [
        ...prev,
        { id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, participantId: defaultP, memo }
      ]);
    }
    setParticipantToAdd('');
    setParticipantMemoInput('');
    setEditingParticipantRowId(null);
  };

  const handleRemoveParticipantRow = (rowId) => {
    setParticipantRows(prev => prev.filter(r => r.id !== rowId));
    if (editingParticipantRowId === rowId) {
      setParticipantToAdd('');
      setParticipantMemoInput('');
      setEditingParticipantRowId(null);
    }
  };

  const handleEditParticipantRow = (row) => {
    setParticipantToAdd(row?.participantId || '');
    setParticipantMemoInput(row?.memo || '');
    setEditingParticipantRowId(row?.id || null);
  };

  const handleDeletePersonalExpenseItem = (id, e) => {
    if (e) e.stopPropagation();
    setPersonalExpenses(prev => prev.filter(item => item.id !== id));
    if (showToast) showToast('개인 지출 항목이 삭제되었습니다.', 'info');
  };

  const handlePrevMonth = () => {
    setMonth(prev => {
      if (prev === 0) {
        setYear(y => y - 1);
        return 11;
      }
      return prev - 1;
    });
  };

  const handleNextMonth = () => {
    setMonth(prev => {
      if (prev === 11) {
        setYear(y => y + 1);
        return 0;
      }
      return prev + 1;
    });
  };

  const handleSave = async () => {
    if (isSavingSettlementCard) return;
    if (!title.trim()) {
      if (showToast) showToast('정산 타이틀을 입력해주세요.', 'warning');
      return;
    }

    // A participant memo is edited in a small row-level form. Previously the main
    // "수정" button serialized participantRows without first applying that pending
    // form state, so the old memo was saved unless the user happened to press the
    // row-level "수정" button as an extra step. Treat the visible form as the latest
    // value when the card itself is saved.
    let participantRowsForSave = participantRows;
    if (editingParticipantRowId) {
      const pendingParticipantId = String(participantToAdd || '').trim();
      if (!pendingParticipantId) {
        if (showToast) showToast('참여자를 선택해주세요.', 'warning');
        return;
      }
      if (participantRows.some(row => row.id !== editingParticipantRowId && row.participantId === pendingParticipantId)) {
        if (showToast) showToast('이미 등록된 참여자입니다.', 'warning');
        return;
      }
      participantRowsForSave = participantRows.map(row => row.id === editingParticipantRowId
        ? { ...row, participantId: pendingParticipantId, memo: String(participantMemoInput || '').trim().slice(0, 500) }
        : row);
    }

    const participantNames = Array.from(new Set(participantRowsForSave.map(r => r.participantId).filter(Boolean)));
    const newCard = {
      id: cardToEdit?.id || `set_${Date.now()}`,
      title: title.trim(),
      status: cardToEdit?.status || 'active',
      createdAt: cardToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      participants: participantNames,
      participantCount: participantNames.length,
      // Individual amounts are derived at render time from total expense and personal
      // expenses; never persist a manually editable per-participant amount.
      participantRows: participantRowsForSave.map(row => ({ id: row.id, participantId: row.participantId, memo: row.memo || '' })),
      personalExpenses: personalExpenses,
      amount: totalExpense,
      perPersonAmount: settlementPerPerson,
      bankName: bankName,
      otherBankName: bankName === '기타' ? otherBankName.trim() : '',
      depositorName: depositorName.trim(),
      accountNumber: accountNumber.trim(),
      isAccountNumberHidden: isAccountNumberHidden,
      monthStr: monthStr,
      checkedItemKeys: Object.keys(selectedCheckedItems)
    };
    setIsSavingSettlementCard(true);
    try {
      const cardsBefore = snapshotSettlementCards();
      const saved = typeof onSave === 'function' ? await onSave(newCard) : false;
      if (saved === false) throw new Error('Settlement card save rejected');
      showUndoableToast(showToast, isEditing ? `'${title}' 정산 정보가 수정되었습니다!` : `'${title}' 정산 카드가 생성되었습니다!`, () => revertSettlementCardSave(cardsBefore));
      if (onClose) onClose();
    } catch (error) {
      console.error('Failed to save settlement card:', error);
      if (showToast) showToast('정산 카드 저장에 실패했습니다. 다시 시도해 주세요.', 'error');
    } finally {
      setIsSavingSettlementCard(false);
    }
  };

  const cleanAccountDigits = (accountNumber || '').replace(/[^0-9]/g, '');
  const isAccountValid = cleanAccountDigits.length >= 8;
  const settlementSectionLabelStyle = { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' };
  const participantColorByName = new Map(participantPickerOptions.map(option => [option.value, option.color || '#64748B']));
  const payerBadgeForItem = item => {
    const name = String(item?.payerId || item?.participantId || '').trim();
    if (!name) return null;
    return {
      name,
      // The last syllable gives a compact, familiar label for Korean full names
      // (박영우 → 영, 송은혜 → 은) without consuming the settlement-row width.
      initial: Array.from(name).slice(-1)[0] || name.slice(0, 1),
      color: participantColorByName.get(name) || '#64748B'
    };
  };

  // Settlement-card preview -> image, rendered client-side onto an offscreen canvas (same
  // technique as the settlement-summary share image) so it can be saved as a plain jpg and
  // shared outside the app without anyone needing account access.
  const handleDownloadSettlementCardImage = () => {
    const items = Object.values(selectedCheckedItems);
    // Draw in the established 720px design coordinate system, then export at 1280px.  Scaling
    // the canvas (rather than stretching a finished data URL) keeps text, rules and badges
    // sharp in the downloaded image on both Retina phones and desktop messengers.
    const W = 720;
    const EXPORT_W = 1280;
    const EXPORT_SCALE = EXPORT_W / W;
    const PAD = 40;
    const HEADER_H = 190;
    const SUMMARY_ROW_H = 52;
    // The exported list uses one measured row model: a short date-to-label gap and
    // equal top/bottom breathing room between divider lines.  Previously the fixed
    // date row left a visibly oversized empty band above each expense description.
    const LIST_HEADER_H = 48;
    const LIST_ROW_TOP_PADDING = 10;
    const LIST_DATE_LINE_H = 16;
    const LIST_LABEL_LINE_H = 19;
    const LIST_ROW_BOTTOM_PADDING = 10;
    const summaryBoxH = 74 + Math.max(1, participantRows.length) * SUMMARY_ROW_H;
    const cleanAccountDigits = String(accountNumber || '').replace(/[^0-9]/g, '');
    const hasTransferAccount = cleanAccountDigits.length >= 8;
    const bankBoxH = hasTransferAccount ? (depositorName ? 108 : 86) : 0;

    // Height depends on how many lines each item's label wraps to, which needs a live 2D
    // context to measure -- create the canvas at a placeholder height first, measure, then
    // resize it to the real height before drawing (resizing a canvas always clears it and
    // resets its drawing state, which is fine since nothing has been drawn yet).
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = 10;
    const ctx = canvas.getContext('2d');

    const fitText = (text, maxWidth) => {
      const str = String(text);
      if (ctx.measureText(str).width <= maxWidth) return str;
      let t = str;
      while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
      return `${t}…`;
    };
    const wrapText = (text, maxWidth) => {
      const str = String(text);
      if (!str) return [''];
      if (ctx.measureText(str).width <= maxWidth) return [str];
      const words = str.split(' ');
      const lines = [];
      let current = '';
      words.forEach(word => {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
          return;
        }
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
          return;
        }
        // Single word/run still too wide for one line (common for spaceless Korean text) --
        // break it up character by character instead of overflowing or ellipsizing it away.
        let chunk = '';
        for (const ch of word) {
          const nextChunk = chunk + ch;
          if (ctx.measureText(nextChunk).width <= maxWidth) {
            chunk = nextChunk;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      });
      if (current) lines.push(current);
      return lines.length ? lines : [''];
    };

    ctx.font = '500 14px sans-serif';
    const formatExpenseDateParts = (dateStr) => {
      const full = formatShortDateWithDay(dateStr);
      const match = String(full || '').match(/^(.*?)\s*(\([^)]*\))$/);
      return match ? { date: match[1], day: match[2] } : { date: full || '', day: '' };
    };
    const imageItems = items.map(item => {
      const parts = formatExpenseDateParts(item.date);
      const payer = String(item.payerId || item.participantId || '').trim();
      const payerColor = participantColorByName.get(payer) || '#64748B';
      ctx.font = '500 14px sans-serif';
      return {
        item,
        parts,
        payer,
        payerColor,
        payerBadge: payerBadgeForItem(item),
        labelLines: wrapText(item.label || '정산 항목', 420)
      };
    });
    const getListRowHeight = entry => (
      LIST_ROW_TOP_PADDING + LIST_DATE_LINE_H + Math.max(1, entry.labelLines.length) * LIST_LABEL_LINE_H + LIST_ROW_BOTTOM_PADDING
    );
    const listBoxH = LIST_HEADER_H + (imageItems.length > 0
      ? imageItems.reduce((sum, entry) => sum + getListRowHeight(entry), 0)
      : LIST_ROW_TOP_PADDING + LIST_DATE_LINE_H + LIST_ROW_BOTTOM_PADDING);
    const bankSectionSpace = hasTransferAccount ? bankBoxH + 20 : 0;
    const H = HEADER_H + 34 + summaryBoxH + 20 + bankSectionSpace + listBoxH + 36;

    // The downloaded card follows the app theme: the dark V2 theme is black with the lime
    // accent (same as the settlement page's top card); light keeps the original palette.
    const isDarkTheme = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
    const P = isDarkTheme ? {
      bg: '#0B0B0C', header: '#C9FD58', headerSub: 'rgba(10,10,10,0.72)', headerText: '#0A0A0A', headerAmount: '#0A0A0A',
      box: '#161616', boxLine: '#2C2C2C', rowLine: '#242424', muted: '#A3A3A3', faint: '#8A8A8A',
      text: '#E5E5E5', strong: '#F5F5F5', doneFill: '#2C2C2C', doneText: '#8A8A8A', red: '#F87171', green: '#4ADE80', onRed: '#FFFFFF'
    } : {
      bg: '#F5F3FF', header: '#4F46E5', headerSub: 'rgba(255,255,255,0.85)', headerText: '#FFFFFF', headerAmount: '#F0ABFC',
      box: '#FFFFFF', boxLine: '#E2E8F0', rowLine: '#F1F5F9', muted: '#64748B', faint: '#94A3B8',
      text: '#334155', strong: '#0F172A', doneFill: '#E2E8F0', doneText: '#64748B', red: '#DC2626', green: '#16A34A', onRed: '#FFFFFF'
    };
    canvas.width = EXPORT_W;
    canvas.height = Math.ceil(H * EXPORT_SCALE);
    ctx.scale(EXPORT_SCALE, EXPORT_SCALE);
    const hLine = (x1, x2, yy) => {
      ctx.strokeStyle = P.rowLine;
      ctx.beginPath();
      ctx.moveTo(x1, yy);
      ctx.lineTo(x2, yy);
      ctx.stroke();
    };
    const pillPath = (x, yy, w, h) => {
      const r = h / 2;
      ctx.beginPath();
      ctx.moveTo(x + r, yy);
      ctx.arcTo(x + w, yy, x + w, yy + h, r);
      ctx.arcTo(x + w, yy + h, x, yy + h, r);
      ctx.arcTo(x, yy + h, x, yy, r);
      ctx.arcTo(x, yy, x + w, yy, r);
      ctx.closePath();
    };

    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = P.header;
    ctx.fillRect(0, 0, W, HEADER_H);
    ctx.fillStyle = P.headerSub;
    ctx.font = '700 16px sans-serif';
    ctx.fillText(cardToEdit?.status === 'closed' ? '마감된 정산' : '진행중인 정산', PAD, 50);
    ctx.fillStyle = P.headerText;
    ctx.font = '900 30px sans-serif';
    ctx.fillText(fitText(title || '1/N 간편 송금', W - PAD * 2), PAD, 96);
    ctx.font = '700 17px sans-serif';
    ctx.fillText('총 지출', PAD, HEADER_H - 30);
    ctx.fillStyle = P.headerAmount;
    ctx.font = '900 30px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${totalExpense.toLocaleString()}원`, W - PAD, HEADER_H - 26);
    ctx.textAlign = 'left';

    let y = HEADER_H + 34;

    // 기준 분담금
    ctx.fillStyle = P.box;
    ctx.fillRect(PAD, y, W - PAD * 2, summaryBoxH);
    ctx.strokeStyle = P.boxLine;
    ctx.strokeRect(PAD, y, W - PAD * 2, summaryBoxH);
    ctx.fillStyle = P.muted;
    ctx.font = '700 14px sans-serif';
    const summaryLabel = `기준 분담금: 약 ${settlementPerPerson.toLocaleString()}원 (총 지출 ÷ ${Math.max(1, participantRows.length)}명)`;
    ctx.fillText(fitText(summaryLabel, W - PAD * 2 - 40), PAD + 20, y + 32);

    let rowY = y + 56;
    if (participantRows.length === 0) {
      ctx.fillStyle = P.faint;
      ctx.font = '500 14px sans-serif';
      ctx.fillText('등록된 참여자가 없습니다.', PAD + 20, rowY);
    } else {
      participantRows.forEach(row => {
        const amount = getIndividualSettlementAmount(row.participantId);
        const isRefund = amount < 0;
        // A participant's own memo (e.g. "26.08.31 입금완료") stands in for the default
        // 환급예정/입금요청 status text once they've written one -- and once that memo marks
        // the transfer as 완료 (done), the whole row dims to gray instead of the red/green
        // pending-status colors.
        const memoText = (row.memo || '').trim();
        const isDone = memoText.includes('완료');
        const rowTextColor = isDone ? P.doneText : P.text;
        const amountColor = isDone ? P.doneText : (isRefund ? P.green : P.red);
        hLine(PAD + 20, W - PAD - 20, rowY - 22);
        ctx.fillStyle = rowTextColor;
        ctx.font = '600 15px sans-serif';
        const nameText = `${row.participantId}님`;
        ctx.fillText(nameText, PAD + 20, rowY);
        const nameWidth = ctx.measureText(nameText).width;

        ctx.font = '800 12px sans-serif';
        const badgeText = fitText(memoText || (isRefund ? '환급예정' : '입금요청'), 260);
        const badgePadX = 8;
        const badgeW = ctx.measureText(badgeText).width + badgePadX * 2;
        const badgeH = 18;
        const badgeX = PAD + 20 + nameWidth + 8;
        const badgeY = rowY - badgeH + 4;
        pillPath(badgeX, badgeY, badgeW, badgeH);
        if (isDone) {
          ctx.fillStyle = P.doneFill;
          ctx.fill();
          ctx.fillStyle = P.muted;
        } else if (isRefund) {
          ctx.strokeStyle = P.green;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = P.green;
        } else {
          ctx.fillStyle = P.red;
          ctx.fill();
          ctx.fillStyle = P.onRed;
        }
        ctx.fillText(badgeText, badgeX + badgePadX, badgeY + 13);

        ctx.fillStyle = amountColor;
        ctx.font = '800 16px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${amount < 0 ? '환급금 +' : '분담금 -'}${Math.abs(amount).toLocaleString()}원`, W - PAD - 20, rowY);
        ctx.textAlign = 'left';
        rowY += SUMMARY_ROW_H;
      });
    }

    y += summaryBoxH + 20;

    // An empty account must not create a misleading "계좌번호 미입력" block in a shared
    // image.  The account section is omitted entirely until a valid transfer number exists.
    if (hasTransferAccount) {
      ctx.fillStyle = P.box;
      ctx.fillRect(PAD, y, W - PAD * 2, bankBoxH);
      ctx.strokeStyle = P.boxLine;
      ctx.strokeRect(PAD, y, W - PAD * 2, bankBoxH);
      ctx.fillStyle = P.muted;
      ctx.font = '700 14px sans-serif';
      ctx.fillText('송금계좌 정보', PAD + 20, y + 30);
      ctx.fillStyle = P.strong;
      ctx.font = '800 18px sans-serif';
      const cardImageAccountNumber = isAccountNumberHidden ? maskSettlementAccountNumber(accountNumber) : accountNumber;
      const bankLabel = `${bankName === '기타' ? (otherBankName || '기타') : bankName} ${cardImageAccountNumber}`;
      ctx.fillText(fitText(bankLabel, W - PAD * 2 - 40), PAD + 20, y + 60);
      if (depositorName) {
        ctx.fillStyle = P.muted;
        ctx.font = '500 14px sans-serif';
        ctx.fillText(`예금주: ${depositorName}`, PAD + 20, y + 86);
      }
      y += bankBoxH + 20;
    }

    // 정산목록
    ctx.fillStyle = P.box;
    ctx.fillRect(PAD, y, W - PAD * 2, listBoxH);
    ctx.strokeStyle = P.boxLine;
    ctx.strokeRect(PAD, y, W - PAD * 2, listBoxH);
    ctx.fillStyle = P.muted;
    ctx.font = '700 14px sans-serif';
    ctx.fillText(`정산목록 (${items.length}건)`, PAD + 20, y + 30);

    let listRowY = y + LIST_HEADER_H;
    if (items.length === 0) {
      ctx.fillStyle = P.faint;
      ctx.font = '500 14px sans-serif';
      ctx.fillText('선택된 지출 항목이 없습니다.', PAD + 20, listRowY + 26);
    } else {
      imageItems.forEach(({ item, parts, payerColor, payerBadge, labelLines }) => {
        hLine(PAD + 20, W - PAD - 20, listRowY);
        const dateBaselineY = listRowY + LIST_ROW_TOP_PADDING + 12;
        const labelBaselineY = listRowY + LIST_ROW_TOP_PADDING + LIST_DATE_LINE_H + 14;
        let textX = PAD + 20;
        ctx.fillStyle = P.text;
        ctx.font = '600 14px sans-serif';
        ctx.fillText(parts.date, textX, dateBaselineY);
        textX += ctx.measureText(parts.date).width + 5;
        if (parts.day) {
          ctx.fillStyle = payerColor;
          ctx.font = '800 16px sans-serif';
          ctx.fillText(parts.day, textX, dateBaselineY);
          textX += ctx.measureText(parts.day).width + 7;
        }
        if (payerBadge) {
          // Match the payment-request badge height with a personal-color round payer marker.
          // It stays crisp in the 1280px export and replaces the ambiguous text separator.
          const badgeSize = 18;
          const badgeCenterX = textX + badgeSize / 2;
          const badgeCenterY = dateBaselineY - 6;
          ctx.fillStyle = payerBadge.color;
          ctx.beginPath();
          ctx.arc(badgeCenterX, badgeCenterY, badgeSize / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = P.onRed;
          ctx.font = '800 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(payerBadge.initial, badgeCenterX, badgeCenterY + 3.5);
          ctx.textAlign = 'left';
        }
        ctx.fillStyle = P.text;
        ctx.font = '500 14px sans-serif';
        labelLines.forEach((line, lineIndex) => ctx.fillText(line, PAD + 20, labelBaselineY + lineIndex * LIST_LABEL_LINE_H));
        ctx.fillStyle = P.red;
        ctx.font = '800 15px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`-${Math.abs(Number(item.amount) || 0).toLocaleString()}원`, W - PAD - 20, dateBaselineY);
        ctx.textAlign = 'left';
        listRowY += getListRowHeight({ labelLines });
      });
    }

    ctx.fillStyle = P.faint;
    ctx.font = '500 12px sans-serif';
    ctx.fillText(`렛츠 캘린더 · ${new Date().toLocaleDateString('ko-KR')} 생성`, PAD, H - 24);

    setSettlementCardImageUrl(canvas.toDataURL('image/jpeg', 0.92));
  };

  return React.createElement(React.Fragment, null,
  React.createElement('div', {
    className: 'modal-overlay lds-bd',
    onClick: closeOverlay,
    style: { zIndex: 11000 }
  }, React.createElement(ResizableModalContainer, {
    className: 'modal-container',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'settlement-modal-title',
    style: { maxWidth: '520px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' },
    onClick: e => e.stopPropagation()
  },
    React.createElement('div', {
      className: 'modal-header',
      style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }
    },
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
        React.createElement('h3', { id: 'settlement-modal-title', style: { fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' } }, isEditing ? '정산 수정' : '정산 생성')
      ),
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
        isEditing && React.createElement('button', {
          type: 'button', onClick: () => setIsSettlementCardPreviewOpen(true),
          style: { border: '1px solid var(--border-subtle)', borderRadius: '7px', background: 'var(--bg-card)', color: 'var(--text-main)', padding: '5px 9px', fontSize: 'var(--font-size-sm)', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }
        }, '정산 카드'),
        React.createElement('button', {
          type: 'button', onClick: closeOverlay,
          style: { background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }
        }, React.createElement(SmallXIcon, { size: 20 }))
      )
    ),
    UnderlineTabs
      ? React.createElement(UnderlineTabs, {
          ariaLabel: '정산 수정 탭',
          variant: 'flush',
          activeColor: 'var(--brand, #7C2FE5)',
          value: activeTab,
          onChange: v => setActiveTab(v),
          options: [
            { value: 'general', label: '일반' },
            { value: 'settlement', label: '정산' }
          ]
        })
      : React.createElement('div', {
          role: 'tablist',
          'aria-label': '정산 수정 탭',
          style: { display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-card)' }
        },
          ['general', 'settlement'].map(tab => React.createElement('button', {
            key: tab,
            type: 'button',
            role: 'tab',
            'aria-selected': activeTab === tab,
            onClick: () => setActiveTab(tab),
            style: {
              height: '46px', border: 'none', borderBottom: activeTab === tab ? '2px solid var(--brand, #7C2FE5)' : '2px solid transparent',
              background: 'transparent', color: activeTab === tab ? 'var(--brand, #7C2FE5)' : 'var(--text-muted)',
              fontSize: 'var(--font-size-base)', fontWeight: 800, cursor: 'pointer'
            }
          }, tab === 'general' ? '일반' : '정산'))
        ),
    React.createElement('div', {
      className: 'modal-body',
      style: { overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }
    },
      activeTab === 'general' && React.createElement('div', {
        style: { display: 'flex', flexDirection: 'column', gap: '14px' }
      },
      React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
        React.createElement('label', { style: settlementSectionLabelStyle }, '타이틀 입력'),
        React.createElement('input', {
          type: 'text', className: 'form-input', value: title,
          onChange: e => setTitle(e.target.value), placeholder: '예: 1/N 간편 송금',
          style: { width: '100%', borderRadius: 'var(--radius-md)' }
        })
      ),
      React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
        React.createElement('label', { style: settlementSectionLabelStyle }, '참여자 선택'),
        React.createElement(SimpleBottomSheetPicker, {
          title: "참여자 선택",
          placeholder: "참여할 이름을 골라주세요",
          value: participantToAdd,
          options: participantPickerOptionsWithSelectionState,
          onSelect: setParticipantToAdd,
          disabled: availableParticipantPickerOptions.length === 0 && !editingParticipantRowId,
          style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-base)' }
        }),
          React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            React.createElement('label', { style: settlementSectionLabelStyle }, '메모 입력 (선택)'),
          React.createElement('div', { style: { display: 'flex', flexDirection: editingParticipantRowId ? 'column' : 'row', gap: '8px', alignItems: editingParticipantRowId ? 'stretch' : 'center' } },
            React.createElement('input', {
              type: 'text', className: 'form-input', value: participantMemoInput,
              maxLength: 500, onChange: e => setParticipantMemoInput(e.target.value),
              placeholder: '메모 (최대 500자)',
              style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)' }
            }),
            editingParticipantRowId
              ? React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', width: '100%' } },
                React.createElement('button', {
                  type: 'button', className: 'btn btn-secondary', onClick: () => {
                    setParticipantToAdd(''); setParticipantMemoInput(''); setEditingParticipantRowId(null);
                  }, style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', fontWeight: 800 }
                }, '취소'),
                React.createElement('button', {
                  type: 'button', className: 'btn btn-secondary', onClick: handleAddParticipantRow,
                  disabled: !participantToAdd,
                  style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-main)', cursor: participantToAdd ? 'pointer' : 'not-allowed', border: '1px solid var(--v2-line, #CBD5E1)', backgroundColor: 'var(--bg-primary)' }
                }, '수정')
              )
              : React.createElement('button', {
                type: 'button', className: 'btn btn-secondary', onClick: handleAddParticipantRow,
                disabled: !participantToAdd,
                style: { width: '60px', height: '44px', flexShrink: 0, borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-main)', cursor: participantToAdd ? 'pointer' : 'not-allowed', border: '1px solid var(--v2-line, #CBD5E1)', backgroundColor: 'var(--bg-primary)' }
              }, '추가')
          )
        ),
        participantRows.length > 0 && React.createElement('div', {
          className: 'settlement-participant-list',
          style: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '8px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }
        }, participantRows.map(row => React.createElement('div', {
          key: row.id,
          className: `settlement-participant-row${row.memo ? ' is-multiline' : ''}`,
          style: { display: 'flex', flexDirection: 'column', gap: '4px', minHeight: '44px', padding: '7px 10px', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-card)' }
        },
          React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%', minWidth: 0 } },
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, overflow: 'hidden', cursor: 'pointer' }, onClick: () => handleEditParticipantRow(row) },
            ParticipantBackdrop ? React.createElement(ParticipantBackdrop, {
              participant: participantPickerOptions.find(option => option.value === row.participantId) || { name: row.participantId, color: '#3B82F6' },
              name: row.participantId || '참여자', dotSize: 9, style: { fontSize: 'var(--font-size-md)', flexShrink: 0 }
            }) : React.createElement('span', { style: { fontSize: 'var(--font-size-base)', fontWeight: 800, color: 'var(--text-main)' } }, row.participantId || '참여자')
            ),
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 } },
            React.createElement('span', { className: `settlement-person-settlement-badge${getIndividualSettlementAmount(row.participantId) < 0 ? ' is-refund' : ''}` }, (() => {
              const amount = getIndividualSettlementAmount(row.participantId);
              return amount < 0 ? '환급금' : amount > 0 ? '분담금' : '정산 없음';
            })()),
            getIndividualSettlementAmount(row.participantId) !== 0 && React.createElement('span', { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-main)', whiteSpace: 'nowrap', marginRight: '2px', fontWeight: 800 } }, `${getIndividualSettlementAmount(row.participantId) < 0 ? '+' : '-'}${Math.abs(getIndividualSettlementAmount(row.participantId)).toLocaleString()}원`),
            React.createElement('button', {
              type: 'button', title: '참여자 메모 편집', 'aria-label': '참여자 메모 편집', onClick: () => handleEditParticipantRow(row),
              style: { width: '24px', height: '24px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)', backgroundColor: 'transparent', border: '1px solid var(--v2-line, #CBD5E1)', flexShrink: 0 }
            }, React.createElement(PencilIcon, { size: 12 })),
            React.createElement('button', {
              type: 'button', title: '참여자 삭제', 'aria-label': '참여자 삭제', onClick: () => handleRemoveParticipantRow(row.id),
              style: { width: '24px', height: '24px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)', backgroundColor: 'transparent', border: 'none', flexShrink: 0 }
            }, React.createElement(TrashIcon, { size: 14, style: { stroke: '#64748B' } }))
            )
          ),
          row.memo ? React.createElement('div', { style: { alignSelf: 'flex-start', maxWidth: '100%', padding: '3px 8px', borderRadius: 'var(--radius-full)', backgroundColor: 'var(--border-subtle)', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }, onClick: () => handleEditParticipantRow(row) }, row.memo) : null
        )))
      ),
      React.createElement('div', { className: 'settlement-bank-grid', style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' } },
          React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            React.createElement('label', { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)' } }, '송금 받을 은행'),
          SimpleBottomSheetPicker ? React.createElement(SimpleBottomSheetPicker, {
            title: "송금 받을 은행 선택",
            placeholder: "은행 선택",
            value: bankName,
            options: bankPickerOptions,
            onSelect: (val) => handleBankNameChange(val),
            style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)' }
          }) : React.createElement('select', {
            className: 'form-select', value: bankName, onChange: e => handleBankNameChange(e.target.value),
            style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)' }
          }, BANK_OPTIONS.map(b => React.createElement('option', { key: b, value: b }, b))),
          bankName === '기타' && React.createElement('input', {
            type: 'text', className: 'form-input', value: otherBankName,
            onChange: e => setOtherBankName(e.target.value), placeholder: '은행 이름 입력', maxLength: 40,
            style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)' }
          })
        ),
        React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          React.createElement('label', { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)' } }, '예금자명'),
          React.createElement('input', {
            type: 'text', className: 'form-input', value: depositorName,
            onChange: e => setDepositorName(e.target.value), placeholder: '예금주 입력',
            style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)' }
          })
        )
      ),
      React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
        React.createElement('label', { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)' } }, '계좌번호'),
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', width: '100%' } },
          React.createElement('div', { style: { position: 'relative', flex: 1, minWidth: 0 } },
            React.createElement('input', {
              type: 'text', inputMode: 'numeric', className: 'form-input',
              value: isAccountNumberHidden ? maskSettlementAccountNumber(accountNumber) : accountNumber,
              readOnly: isAccountNumberHidden,
              onChange: handleAccountNumberChange, placeholder: bankName === '기타' ? '계좌번호 입력 (숫자와 - 직접 입력)' : '계좌번호 입력 (숫자만 입력 시 하이픈 자동생성)',
              style: { width: '100%', height: '44px', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', paddingRight: !isAccountNumberHidden && bankName !== '기타' && isAccountValid ? '36px' : '12px' }
            }),
            !isAccountNumberHidden && bankName !== '기타' && isAccountValid && React.createElement('div', {
              style: {
                position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'var(--status-green)', color: 'var(--on-status, #FFFFFF)',
                fontSize: 'var(--font-size-sm)', fontWeight: 800, pointerEvents: 'none'
              }
            }, '✓')
          ),
          /* 숨김 masks the account number on-screen and persists isAccountNumberHidden on the card
             itself, so every other place the card is shown (settlement list, card image export,
             live preview) also masks it. accountNumber, what actually gets saved, is untouched --
             only the display is masked. Reversing it back to 보임 needs an admin password -- same
             "hiding is self-serve, showing needs verification" rule as the 투표 수정 modal's
             숨김/보임 toggle. */
          React.createElement('button', {
            type: 'button', className: 'btn btn-secondary', style: { flexShrink: 0, height: '44px', padding: '0 14px', fontSize: 'var(--font-size-md)' },
            onClick: () => {
              if (isAccountNumberHidden) {
                if (onRequestConfirm) {
                  onRequestConfirm('계좌번호 확인', '계좌번호를 보려면 어드민 비밀번호를 입력하세요.', () => setIsAccountNumberHidden(false), true);
                }
              } else {
                setIsAccountNumberHidden(true);
              }
            }
          }, isAccountNumberHidden ? '보임' : '숨김')
        )
      ),
      ),
      /* Lower Section Container with subtle background separating it from top inputs */
      activeTab === 'settlement' && React.createElement('div', {
        style: {
          display: 'flex', flexDirection: 'column', gap: '12px',
          backgroundColor: 'var(--bg-primary)', padding: '14px',
          borderRadius: '12px', border: '1px solid var(--border-subtle)'
        }
      },
        React.createElement('div', {
          className: 'settlement-metric-grid',
          style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', margin: 0 }
        },
          React.createElement('div', { className: 'settlement-metric-card', style: { textAlign: 'center' } },
            React.createElement('div', { className: 'settlement-metric-card-label' }, '총 지출'),
            React.createElement('div', { className: 'settlement-metric-card-value', style: { color: 'var(--text-main)' } }, `${totalExpense.toLocaleString()}원`)
          ),
          React.createElement('div', { className: 'settlement-metric-card', style: { textAlign: 'center' } },
            React.createElement('div', { className: 'settlement-metric-card-label' }, '개별정산(인당)'),
            React.createElement('div', { className: 'settlement-metric-card-value', style: { color: '#2563EB' } }, `${settlementPerPerson.toLocaleString()}원`)
          )
        ),
        React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: '36px' } },
            React.createElement('label', { style: { ...settlementSectionLabelStyle, marginBottom: 0 } }, '지출 항목'),
            React.createElement('div', {
              className: 'calendar-nav',
              style: { display: 'flex', alignItems: 'center', gap: '6px', height: '36px', marginBottom: 0 }
            },
              React.createElement('button', {
                type: 'button', className: 'btn btn-secondary calendar-month-nav-btn', style: { width: '32px', height: '32px', padding: '6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
                onClick: handlePrevMonth
              }, React.createElement(MainCalendarArrow, { direction: 'left' })),
              React.createElement('div', {
                className: 'month-display',
                style: { cursor: 'default', userSelect: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '48px', height: '32px', fontSize: 'var(--font-size-base)', fontWeight: 800 }
              }, `${String(year).slice(2)}.${String(month + 1).padStart(2, '0')}`),
              React.createElement('button', {
                type: 'button', className: 'btn btn-secondary calendar-month-nav-btn', style: { width: '32px', height: '32px', padding: '6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
                onClick: handleNextMonth
              }, React.createElement(MainCalendarArrow, { direction: 'right' }))
            )
          ),
          React.createElement(ResizableListSection, {
            initialHeight: 160,
            minHeight: 96,
            maxHeight: 480,
            listStyle: { minHeight: '96px', border: '1px solid var(--border-subtle)', borderRadius: '8px 8px 0 0', padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px', backgroundColor: 'var(--bg-card)' },
            handleTitle: '드래그하여 지출 항목 높이 조절',
            handleAriaLabel: '지출 항목 목록 높이 조절'
          },
            selectableMonthlyExpenses.length === 0 ? React.createElement('div', { style: { padding: '16px', textAlign: 'center', fontSize: 'var(--font-size-md)', color: 'var(--text-muted)' } },
              monthlyExpenses.length === 0 ? '해당 월에 등록된 내역이 없습니다.' : '모든 지출 항목이 다른 정산에 포함되어 있습니다.'
            )
              : selectableMonthlyExpenses.map(item => {
                const isChecked = !!selectedCheckedItems[item.itemKey];
                const payerBadge = payerBadgeForItem(item);
                return React.createElement('label', {
                  key: item.itemKey,
                  className: `settlement-expense-option${isChecked ? ' is-checked' : ''}`
                },
                  React.createElement('input', {
                    type: 'checkbox', checked: isChecked,
                    onClick: e => e.stopPropagation(),
                    onChange: e => { e.stopPropagation(); toggleCheckItem(item); },
                    'aria-label': `${formatShortDateWithDay(item.date)} ${item.label || '지출 내역'} 선택`,
                    className: 'settlement-expense-checkbox'
                  }),
                  React.createElement('span', { className: 'settlement-expense-option-copy' },
                    React.createElement('span', { className: 'settlement-expense-option-meta' },
                      React.createElement('span', { className: 'settlement-expense-option-date' }, formatShortDateWithDay(item.date)),
                      payerBadge && React.createElement('span', {
                        className: 'settlement-expense-option-payer',
                        title: `${payerBadge.name} 지출`,
                        'aria-label': `${payerBadge.name} 지출`,
                        style: { backgroundColor: payerBadge.color }
                      }, payerBadge.name)
                    ),
                    React.createElement('span', { className: 'settlement-expense-option-label' }, item.label || '지출 내역')
                  ),
                  React.createElement('strong', { className: `settlement-expense-option-amount${item.isIncome ? ' is-income' : ''}` },
                    `${item.isIncome ? '+' : '-'}${Math.abs(item.amount).toLocaleString()}원`
                  )
                );
              })
          ),
          excludedMonthlyExpenseCount > 0 && React.createElement('p', {
            className: 'settlement-expense-option-reservation-note'
          }, `다른 정산에 이미 포함된 지출 ${excludedMonthlyExpenseCount}건은 목록에서 제외했습니다.`)
        ),
        /* Personal Expense Editor Block */
        React.createElement('div', {
          style: { display: 'flex', flexDirection: 'column', gap: '10px' }
        },
          React.createElement('div', { style: { display: 'flex', flexWrap: 'nowrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
            React.createElement('label', { style: { ...settlementSectionLabelStyle, marginBottom: 0, whiteSpace: 'nowrap', flexShrink: 0 } }, '개인 지출 등록'),
            React.createElement('span', { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 } },
              `합계: ${Math.abs(Array.from(personalExpenseTotals.values()).reduce((s, amount) => s + amount, 0)).toLocaleString()}원`
            )
          ),
          autoPersonalItems.length > 0 && React.createElement('div', {
            className: 'settlement-auto-note',
            style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 'var(--radius-md)', padding: '6px 10px' }
          }, `일정의 정산 탭에서 지출자를 지정한 ${autoPersonalItems.length}건이 자동으로 반영되었습니다.`),
          unresolvedAutoPayers.length > 0 && React.createElement('div', {
            className: 'settlement-auto-warn',
            style: { fontSize: 'var(--font-size-sm)', color: '#DC2626', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: 'var(--radius-md)', padding: '6px 10px' }
          }, `${unresolvedAutoPayers.join(', ')}이(가) 이 정산 카드의 참여자 목록(일반 탭)에 없어 정산 금액에 반영되지 않았습니다. 참여자로 추가해 주세요.`),

          React.createElement('div', {
            className: 'settlement-personal-expense-summary',
            style: { display: 'flex', flexDirection: 'column', gap: '6px', overflowX: 'hidden', padding: '8px 6px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', boxSizing: 'border-box' }
          },
            personalParticipantPickerOptions.map(option => {
              const total = personalExpenseTotals.get(option.value) || 0;
              const participant = activeParticipants.find(p => (typeof p === 'string' ? p : (p?.name || p?.id)) === option.value) || { name: option.value, color: option.color };
              return React.createElement('div', {
                key: option.value,
                className: 'settlement-personal-total-row',
                style: {
                  width: '100%', minWidth: 0, minHeight: '36px', padding: '6px 10px', borderRadius: '9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                  backgroundColor: 'var(--bg-primary)', border: 'none', boxSizing: 'border-box'
                }
              },
                ParticipantBackdrop ? React.createElement(ParticipantBackdrop, { participant, name: option.value, dotSize: 9, style: { fontSize: 'var(--font-size-sm)', flex: '0 1 auto', minWidth: 0 } }) : React.createElement('span', { style: { color: option.color, fontWeight: 800, fontSize: 'var(--font-size-sm)' } }, `● ${option.value}`),
                React.createElement('strong', { style: { color: '#2563EB', fontSize: 'var(--font-size-md)', whiteSpace: 'nowrap' } }, `${Math.abs(total).toLocaleString()}원`)
              );
            })
          ),

          /* Auto-derived personal advances -- from shared expenses tagged with a 지출자 in the
             date modal's 정산 탭. Read-only here: edit/delete the underlying expense there
             instead, so this list never drifts out of sync with the logged line item. */
          autoPersonalItems.length > 0 && React.createElement('div', {
            style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }
          },
            autoPersonalItems.map(item => {
              const participant = activeParticipants.find(p => (typeof p === 'string' ? p : (p?.name || p?.id)) === item.participantId) || { name: item.participantId };
              return React.createElement('div', {
                key: `auto_${item.itemKey}`,
                className: 'settlement-auto-item',
                title: '이 항목은 일정의 정산 탭에서 관리됩니다.',
                style: {
                  padding: '10px 12px 11px', borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px dashed var(--v2-line, #CBD5E1)',
                  display: 'flex', flexDirection: 'column', gap: '5px'
                }
              },
                React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: '20px' } },
                  ParticipantBackdrop ? React.createElement(ParticipantBackdrop, { participant, name: item.participantId, dotSize: 9 }) : React.createElement('span', { style: { color: participant.color || '#2563EB', fontWeight: 800 } }, `● ${item.participantId}`),
                  React.createElement('span', { style: { fontSize: 'var(--font-size-xs)', color: 'var(--text-light)', fontWeight: 700 } }, `자동 · ${formatShortDateWithDay(item.date)}`)
                ),
                React.createElement('div', { style: { color: 'var(--text-main)', fontWeight: 700, fontSize: 'var(--font-size-md)', overflowWrap: 'anywhere' } }, item.label || '지출 내역'),
                React.createElement('strong', { style: { alignSelf: 'flex-start', color: '#DC2626', fontWeight: 800, fontSize: 'var(--font-size-base)', marginTop: '1px' } }, `-${Math.abs(Number(item.amount) || 0).toLocaleString()}원`)
              );
            })
          ),

          /* Saved Personal Expenses List */
          personalExpenses.length > 0 && React.createElement('div', {
            style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }
          },
            personalExpenses.map(item => {
              const participant = activeParticipants.find(p => (typeof p === 'string' ? p : (p?.name || p?.id)) === item.participantId) || { name: item.participantId || '참여자' };
              return React.createElement('div', {
                key: item.id,
                style: {
                  padding: '10px 12px 11px', borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex', flexDirection: 'column', gap: '5px'
                }
              },
                React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: '20px' } },
                  ParticipantBackdrop ? React.createElement(ParticipantBackdrop, { participant, name: item.participantId || '참여자', dotSize: 9 }) : React.createElement('span', { style: { color: participant.color || '#2563EB', fontWeight: 800 } }, `● ${item.participantId || '참여자'}`),
                  React.createElement('button', {
                    type: 'button',
                    onClick: (e) => handleDeletePersonalExpenseItem(item.id, e),
                    title: '항목 삭제',
                    style: { background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '2px 4px' }
                  }, React.createElement(TrashIcon, { size: 14 }))
                ),
                item.description ? React.createElement('div', { style: { color: 'var(--text-main)', fontWeight: 700, fontSize: 'var(--font-size-md)', overflowWrap: 'anywhere' } }, item.description) : null,
                React.createElement('strong', { style: { alignSelf: 'flex-start', color: item?.signedAmount && Number(item.amount) > 0 ? 'var(--status-green)' : '#DC2626', fontWeight: 800, fontSize: 'var(--font-size-base)', marginTop: '1px' } }, `${item?.signedAmount && Number(item.amount) > 0 ? '+' : '-'}${Math.abs(Number(item.amount) || 0).toLocaleString()}원`)
              );
            })
          )
        )
      )
    ),

    /* Modal Footer */
    React.createElement('div', {
      className: 'modal-footer',
        style: { padding: '12px 18px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'nowrap' }
    },
      /* Left footer actions: Delete & Close Status */
      React.createElement('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
        isEditing && React.createElement('button', {
          type: 'button', className: 'btn btn-danger',
          disabled: isSavingSettlementCard,
          onClick: async () => {
            if (typeof onDeleteCard !== 'function' || isSavingSettlementCard) return;
            setIsSavingSettlementCard(true);
            try {
              const deleted = await Promise.resolve(onDeleteCard(cardToEdit.id));
              if (deleted !== false && onClose) onClose();
            } finally {
              setIsSavingSettlementCard(false);
            }
          },
          style: { borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', fontWeight: 800 }
        }, '삭제'),
        isEditing && React.createElement('button', {
          type: 'button', className: 'btn btn-secondary',
          disabled: isSavingSettlementCard,
          onClick: async () => {
            if (typeof onToggleStatus !== 'function' || isSavingSettlementCard) return;
            setIsSavingSettlementCard(true);
            try {
              const changed = await Promise.resolve(onToggleStatus(cardToEdit.id));
              if (changed !== false && onClose) onClose();
            } finally {
              setIsSavingSettlementCard(false);
            }
          },
          style: { borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', fontWeight: 800 }
        }, cardToEdit?.status === 'closed' ? '마감 해제' : '마감')
      ),
      /* Right footer actions: Cancel & Save (Black background, white text) */
      React.createElement('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        React.createElement('button', {
          type: 'button', className: 'btn btn-secondary', onClick: onClose, style: { borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-md)', background: 'none', border: 0 }
        }, '취소'),
        React.createElement('button', {
          type: 'button',
          className: 'btn',
          onClick: handleSave,
          disabled: isSavingSettlementCard,
          style: {
            borderRadius: 'var(--radius-md)', fontWeight: 800, fontSize: 'var(--font-size-base)',
            backgroundColor: '#0F172A', color: '#FFFFFF', border: 'none', padding: '8px 20px',
            cursor: isSavingSettlementCard ? 'wait' : 'pointer', opacity: isSavingSettlementCard ? 0.7 : 1
          }
        }, isSavingSettlementCard ? '저장 중...' : (isEditing ? '수정' : '생성'))
      )
    )
  )),
  isSettlementCardPreviewOpen && React.createElement('div', {
    className: 'modal-overlay lds-bd',
    onClick: () => setIsSettlementCardPreviewOpen(false),
    style: { zIndex: 12000 }
  }, React.createElement(ResizableModalContainer, {
    className: 'modal-container',
    onClick: e => e.stopPropagation(),
    style: { width: '92%', maxWidth: '430px', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }
  },
    React.createElement('div', { className: 'modal-header', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' } },
      React.createElement('h3', { style: { margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' } }, '정산카드'),
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
        React.createElement('button', {
          type: 'button', title: '이미지로 다운로드', 'aria-label': '이미지로 다운로드', onClick: handleDownloadSettlementCardImage,
          style: { display: 'flex', alignItems: 'center', gap: '4px', border: 0, background: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 'var(--font-size-md)', fontWeight: 700, padding: 0 }
        }, React.createElement(ImageDownIcon, { size: 18 }), '다운로드'),
        React.createElement('button', { type: 'button', onClick: () => setIsSettlementCardPreviewOpen(false), style: { border: 0, background: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' } }, '✕')
      )
    ),
    React.createElement('div', { className: 'modal-body settlement-card-preview-body', style: { overflowY: 'auto', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', background: 'linear-gradient(145deg, #EEF2FF, #FDF2F8)' } },
      React.createElement('div', { className: 'settlement-card-preview-hero', style: { padding: '16px', borderRadius: '14px', background: 'linear-gradient(135deg, #4F46E5, #DB2777)', color: '#FFFFFF', boxShadow: '0 8px 20px rgba(79,70,229,0.18)' } },
        React.createElement('div', { style: { fontSize: 'var(--font-size-sm)', opacity: 0.82, marginBottom: '4px' } }, cardToEdit?.status === 'closed' ? '마감된 정산' : '진행중인 정산'),
        React.createElement('div', { style: { fontSize: '1.08rem', fontWeight: 800, marginBottom: '12px' } }, title || '1/N 간편 송금'),
        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '8px' } },
          React.createElement('span', { style: { fontSize: 'var(--font-size-md)', fontWeight: 700 } }, '총 지출'),
          React.createElement('strong', { className: 'settlement-card-preview-total', style: { fontSize: '1.25rem', color: '#F0ABFC' } }, `${totalExpense.toLocaleString()}원`)
        )
      ),
      React.createElement('div', { style: { padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' } },
        React.createElement('div', { style: { fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '8px' } }, `기준 분담금: 약 ${settlementPerPerson.toLocaleString()}원 (총 지출 ÷ ${Math.max(1, participantRows.length)}명)`),
        participantRows.length === 0
          ? React.createElement('div', { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-muted)' } }, '등록된 참여자가 없습니다.')
          : participantRows.map(row => {
            const amount = getIndividualSettlementAmount(row.participantId);
            const isRefund = amount < 0;
            // A participant's own memo (e.g. "26.08.31 입금완료") stands in for the default
            // 환급예정/입금요청 status text once they've written one -- and once that memo marks
            // the transfer as 완료 (done), the whole row dims to gray instead of the red/green
            // pending-status colors.
            const memoText = (row.memo || '').trim();
            const isDone = memoText.includes('완료');
            const badgeText = memoText || (isRefund ? '환급예정' : '입금요청');
            const badgeStyle = isDone
              ? { display: 'inline-flex', alignItems: 'center', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', padding: '1px 8px', borderRadius: 'var(--radius-full)', backgroundColor: 'var(--border-subtle)', color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)', fontWeight: 800, whiteSpace: 'nowrap' }
              : isRefund
                ? { display: 'inline-flex', alignItems: 'center', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', padding: '1px 8px', borderRadius: 'var(--radius-full)', border: '1px solid var(--status-green)', color: 'var(--status-green)', fontSize: 'var(--font-size-xs)', fontWeight: 800, whiteSpace: 'nowrap' }
                : { display: 'inline-flex', alignItems: 'center', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', padding: '1px 8px', borderRadius: 'var(--radius-full)', backgroundColor: '#DC2626', color: '#FFFFFF', fontSize: 'var(--font-size-xs)', fontWeight: 800, whiteSpace: 'nowrap' };
            const rowTextColor = isDone ? '#64748B' : 'var(--text-main)';
            return React.createElement('div', { key: `preview_${row.id}`, style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', padding: '7px 0', borderTop: '1px solid var(--border-subtle)', fontSize: 'var(--font-size-md)' } },
              React.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0, color: rowTextColor } },
                `${row.participantId}님`,
                React.createElement('span', { style: badgeStyle }, badgeText)
              ),
              React.createElement('strong', { style: { color: isDone ? '#64748B' : (amount < 0 ? 'var(--status-green)' : '#DC2626'), whiteSpace: 'nowrap' } }, `${amount < 0 ? '환급금 +' : '분담금 -'}${Math.abs(amount).toLocaleString()}원`)
            );
          })
      ),
      cleanAccountDigits.length >= 8 && React.createElement('div', { style: { padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' } },
        React.createElement('div', { style: { fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '7px' } }, '송금계좌 정보'),
        React.createElement('div', { style: { fontSize: 'var(--font-size-base)', fontWeight: 800, color: 'var(--text-main)' } }, `${bankName === '기타' ? otherBankName || '기타' : bankName} ${(isAccountNumberHidden ? maskSettlementAccountNumber(accountNumber) : accountNumber) || '계좌번호 미입력'}`),
        depositorName && React.createElement('div', { style: { marginTop: '3px', fontSize: 'var(--font-size-md)', color: 'var(--text-muted)' } }, `예금주: ${depositorName}`)
      ),
      React.createElement('div', { style: { padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' } },
        React.createElement('div', { style: { fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '7px' } }, `정산목록 (${Object.keys(selectedCheckedItems).length}건)`),
        Object.values(selectedCheckedItems).length === 0
          ? React.createElement('div', { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-muted)' } }, '선택된 지출 항목이 없습니다.')
          : Object.values(selectedCheckedItems).map((item, index) => {
            const payerBadge = payerBadgeForItem(item);
            return React.createElement('div', { key: item.itemKey || index, className: 'settlement-card-preview-expense-row' },
              React.createElement('div', { className: 'settlement-card-preview-expense-copy' },
                React.createElement('div', { className: 'settlement-card-preview-expense-meta' },
                  React.createElement('span', { className: 'settlement-card-preview-expense-date' }, formatShortDateWithDay(item.date)),
                  payerBadge && React.createElement('span', {
                    title: `${payerBadge.name} 결제`,
                    'aria-label': `${payerBadge.name} 결제`,
                    className: 'settlement-card-preview-expense-payer',
                    style: { background: payerBadge.color }
                  }, payerBadge.initial)
                ),
                React.createElement('span', { className: 'settlement-card-preview-expense-label' }, item.label || '정산 항목')
              ),
              React.createElement('strong', { className: 'settlement-card-preview-expense-amount' }, `-${Math.abs(Number(item.amount) || 0).toLocaleString()}원`)
            );
          })
      ),
      React.createElement('button', {
        type: 'button',
        onClick: handleDownloadSettlementCardImage,
        style: {
          width: '100%', padding: '11px', borderRadius: 'var(--radius-md)', border: 'none',
          backgroundColor: '#0F172A', color: '#FFFFFF', fontSize: 'var(--font-size-base)', fontWeight: 800, cursor: 'pointer'
        }
      }, '이미지로 다운받기')
    ),
    React.createElement('div', { className: 'modal-footer', style: { display: 'flex', justifyContent: 'flex-end', padding: '10px 14px', borderTop: '1px solid var(--border-subtle)' } },
      React.createElement('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setIsSettlementCardPreviewOpen(false) }, '닫기')
    )
  )),
  settlementCardImageUrl && React.createElement('div', {
    className: 'modal-overlay lds-bd',
    onClick: () => setSettlementCardImageUrl(null),
    style: { zIndex: 12500 }
  }, React.createElement(ResizableModalContainer, {
    className: 'modal-container settlement-image-preview',
    onClick: e => e.stopPropagation(),
    style: { width: '90%', maxWidth: '360px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }
  },
    React.createElement('img', { src: settlementCardImageUrl, alt: '정산 카드 이미지', decoding: 'async', style: { width: '100%', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' } }),
    React.createElement('div', { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', textAlign: 'center' } }, '이미지를 길게 눌러 저장하거나, 아래 버튼으로 다운로드하세요'),
    React.createElement('div', { style: { display: 'flex', gap: '8px', width: '100%' } },
      React.createElement('button', {
        type: 'button', className: 'btn btn-secondary', style: { flex: 1 },
        onClick: () => setSettlementCardImageUrl(null)
      }, '닫기'),
      React.createElement('a', {
        href: settlementCardImageUrl,
        download: `${title || '정산'}_정산카드.jpg`,
        className: 'btn btn-primary',
        style: { flex: 1, textAlign: 'center', textDecoration: 'none' }
      }, '다운로드')
    )
  )));
}

export function SettlementSummaryModal({ calendar, onBack, onSelectDate, onOpenShare, onOpenAppSettings, onChangeView, onOpenCreateSettlement, onOpenSettlementEditor, onToggleSettlementCardStatus, onDeleteSettlementCard, onSaveSettlementCard, chatCount = 0, settlementBadge = null, galleryCount = 0, placeCount = 0, memoCount = 0, historyCount = 0, chatLastAuthor = null, settlementLastDate = null, galleryLastDate = null, placeLastName = null, memoLastTitleWord = null, showToast, onRequestConfirm, renderV2, onRegisterMenuActions = null }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const BackArrowIcon = __comp.BackArrowIcon || __deps.BackArrowIcon || (function () { return '←'; });
  const BanknoteArrowDownIcon = __comp.BanknoteArrowDownIcon || __deps.BanknoteArrowDownIcon || (function () { return '↓'; });
  const BanknoteArrowUpIcon = __comp.BanknoteArrowUpIcon || __deps.BanknoteArrowUpIcon || (function () { return '↑'; });
  const CalendarCheckIcon = __comp.CalendarCheckIcon || __deps.CalendarCheckIcon || (function () { return '📅'; });
  const ChartBarIcon = __comp.ChartBarIcon || __deps.ChartBarIcon || (function () { return '📊'; });
  const PiggyBankIcon = __comp.PiggyBankIcon || __deps.PiggyBankIcon || (function () { return '🐷'; });
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SectionToggleButton = __comp.SectionToggleButton || __deps.SectionToggleButton || (function Shell(p) { return React.createElement('div', p, p.children); });
    const UnderlineTabs = __comp.UnderlineTabs || __deps.UnderlineTabs;
  const ShareIcon = __comp.ShareIcon || __deps.ShareIcon || (function () { return '🔗'; });
  const SharedSideMenuFooter = __comp.SharedSideMenuFooter || __deps.SharedSideMenuFooter || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SharedAppNavBlock = __comp.SharedAppNavBlock || __deps.SharedAppNavBlock || (function Shell(p) { return React.createElement('div', p, p.children); });
  const ThreeLinesIcon = __comp.ThreeLinesIcon || __deps.ThreeLinesIcon || (function () { return '☰'; });
  const PAGE_HEADER_ICON_BTN_STYLE = __comp.PAGE_HEADER_ICON_BTN_STYLE || __deps.PAGE_HEADER_ICON_BTN_STYLE || {
    background: 'none', border: 'none', cursor: 'pointer', padding: '6px',
    color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
  };
  const PAGE_HEADER_ACTIONS_WRAP_STYLE = __comp.PAGE_HEADER_ACTIONS_WRAP_STYLE || __deps.PAGE_HEADER_ACTIONS_WRAP_STYLE || {
    display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0
  };
  const PAGE_HEADER_TITLE_STYLE = __comp.PAGE_HEADER_TITLE_STYLE || __deps.PAGE_HEADER_TITLE_STYLE || {
    position: 'absolute', left: '50%', transform: 'translateX(-50%)',
    display: 'flex', alignItems: 'center', fontWeight: 800, fontSize: '0.95rem',
    color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
    maxWidth: 'calc(100vw - 120px)', pointerEvents: 'none'
  };
  const WeatherBadge = __comp.WeatherBadge || __deps.WeatherBadge || (function () { return null; });
  const InlineSearchBar = __comp.InlineSearchBar || __deps.InlineSearchBar || (({ value, onChange, placeholder, trailing }) => /*#__PURE__*/React.createElement("div", { className: "inline-search-bar", style: { position: 'fixed', top: 'calc(56px + env(safe-area-inset-top, 0px))', left: 0, right: 0, zIndex: 1008, minHeight: '48px', display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', backgroundColor: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)' } }, /*#__PURE__*/React.createElement("input", { autoFocus: true, type: "text", value: value, onChange: onChange, placeholder: placeholder, style: { flex: 1, height: '36px', border: 'none', outline: 'none', borderRadius: 'var(--radius-full)', padding: '0 12px', background: 'var(--bg-primary)', color: 'var(--text-main)' } }), trailing));
  const SearchIcon = ({ size = 20 }) => /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, /*#__PURE__*/React.createElement("circle", { cx: "11", cy: "11", r: "8" }), /*#__PURE__*/React.createElement("path", { d: "m21 21-4.3-4.3" }));
  const [isSettlementMenuOpen, setIsSettlementMenuOpen] = React.useState(false);
  const [isSettlementListOpen, setIsSettlementListOpen] = React.useState(false);
  const [isCreateSettlementOpen, setIsCreateSettlementOpen] = React.useState(false);
  const [editingSettlementCard, setEditingSettlementCard] = React.useState(null);
  const sanitizeText = __deps.sanitizeText;
  const extractFirstUrl = __deps.extractFirstUrl;
  const formatChatHeaderTitle = __deps.formatChatHeaderTitle;
  const canUseSettlement = isSettlementEnabledCalendarId(calendar?.id);
  const renderSettlementPortal = node => (
    typeof document !== 'undefined' && window.ReactDOM?.createPortal
      ? window.ReactDOM.createPortal(node, document.body)
      : node
  );

  const handleOpenCreateSettlement = () => {
    setIsSettlementMenuOpen(false);
    if (!canUseSettlement) {
      if (showToast) showToast('이 캘린더에서는 정산을 사용할 수 없습니다.', 'info');
      return;
    }
    if (typeof onOpenCreateSettlement === 'function') {
      onOpenCreateSettlement();
    } else {
      setIsCreateSettlementOpen(true);
    }
  };

  const handleCopySettlementBankInfo = async (bankInfoText) => {
    if (!bankInfoText) return;
    const copied = await copyTextToClipboard(bankInfoText);
    if (showToast) showToast(copied ? '계좌번호가 클립보드에 복사되었습니다.' : '계좌번호 복사에 실패했습니다.', copied ? 'success' : 'error');
  };

  const handleOpenSettlementEditor = (card) => {
    setOpenMenuCardId(null);
    if (typeof onOpenSettlementEditor === 'function') {
      onOpenSettlementEditor(card);
      setIsSettlementListOpen(false);
      return;
    }
    // Keep the editor in this summary's render tree. The settlement page has an
    // early return path, so routing this action through the page owner can lose
    // the modal even though the click handler itself ran.
    setIsCreateSettlementOpen(true);
    setEditingSettlementCard({ ...card });
  };

  const { isHeaderVisible, onScroll: handleSettlementScroll } = useScrollHideHeader();
  const [activeTab, setActiveTab] = React.useState('total');
  // 카테고리별보기: selected chip + Back handling. Tapping a 누적보기 category row pushes one history
  // marker (same useOverlayHistory pattern as popups, but kept out of the dialog stack so Esc /
  // opening a dialog never flips the view), so Back returns to 누적보기. Switching tabs from the
  // tab bar consumes that marker instead of leaving it behind; plain tab/chip changes push nothing,
  // like 누적/월별 always did.
  const [settlementCategory, setSettlementCategory] = React.useState(SETTLEMENT_CATEGORY_ALL);
  const [categoryPage, setCategoryPage] = React.useState(1);
  const [categoryBackArmed, setCategoryBackArmed] = React.useState(false);
  const tabAfterCategoryBackRef = React.useRef('total');
  const closeCategoryBack = useOverlayHistory(() => {
    setCategoryBackArmed(false);
    setActiveTab(tabAfterCategoryBackRef.current);
    tabAfterCategoryBackRef.current = 'total';
  }, { enabled: categoryBackArmed, key: 'settlement-category', stack: false });
  const openSettlementCategoryFromTotal = categoryId => {
    setSettlementCategory(categoryId);
    setActiveTab('category');
    setCategoryBackArmed(true);
  };
  const handleSettlementTabChange = nextTab => {
    if (categoryBackArmed && nextTab !== 'category') {
      tabAfterCategoryBackRef.current = nextTab;
      closeCategoryBack();
      return;
    }
    setActiveTab(nextTab);
  };
  const [settlementSearchQuery, setSettlementSearchQuery] = React.useState('');
  const [isSettlementSearchOpen, setIsSettlementSearchOpen] = React.useState(false);
  const [openMenuCardId, setOpenMenuCardId] = React.useState(null);
  // v2 shell (PC): the side-nav's per-tab submenu needs these three actions -- previously only
  // reachable via this component's own asPage 메뉴 overlay (isSettlementMenuOpen), which v2
  // always redirects to the shared side-nav drawer instead (see ui-app-shell-v2.js SettlementPane).
  React.useEffect(() => {
    if (typeof onRegisterMenuActions !== 'function') return undefined;
    onRegisterMenuActions({
      search: () => {
        if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) window.__gatherOpenPageSearch();
        else setIsSettlementSearchOpen(true);
      },
      create: handleOpenCreateSettlement,
      list: () => setIsSettlementListOpen(true),
    });
    return () => onRegisterMenuActions(null);
  }, [onRegisterMenuActions]);
  const [collapsedDailyRows, setCollapsedDailyRows] = React.useState({});
  const [ledgerPage, setLedgerPage] = React.useState(1);
  const [dailyPage, setDailyPage] = React.useState(1);
  const [settlementCardPage, setSettlementCardPage] = React.useState(1);
  React.useEffect(() => {
    if (isSettlementListOpen) setSettlementCardPage(1);
  }, [isSettlementListOpen]);
  const renderSettlementPagination = ({ page, pageCount, onChange, label }) => {
    if (pageCount <= 1) return null;
    return React.createElement(CommonPagination, {
      currentPage: page,
      pageCount,
      onChange,
      label,
      style: { padding: '12px 0 2px' }
    });
  };
  const categories = getExpenseCategories(calendar);
  const baseBudget = Number.isFinite(Number(calendar?.settlementBaseBudget)) ? Math.max(0, Math.round(Number(calendar.settlementBaseBudget))) : 0;
  // Income entries have no meaningful expense category of their own (their categoryId is
  // whatever was selected/defaulted at entry time, usually '기타') -- badge them as 수입 instead
  // of showing a misleading expense category, and keep them out of "카테고리별 지출" entirely
  // since that section is specifically about expense breakdown, not income. INCOME_EXPENSE_CATEGORY
  // is the shared module-level constant (see isExpenseIncomeEntry/getDisplayExpenseCategory).
  const getDisplayCategory = item => (item.isIncome ? INCOME_EXPENSE_CATEGORY : item.category);
  const getExpenseUrl = expense => sanitizeText(expense?.url || extractFirstUrl(expense?.label || ''), 220);
  const getExpenseLabel = expense => {
    const label = sanitizeText(expense?.label || '', 120);
    const url = getExpenseUrl(expense);
    return url ? sanitizeText(removeFirstUrl(label), 120) : label;
  };

  const today = new Date();
  const [year, setYear] = React.useState(today.getFullYear());
  const [month, setMonth] = React.useState(today.getMonth()); // 0-indexed
  const [isPickerOpen, setIsPickerOpen] = React.useState(false);
  const [pickerYear, setPickerYear] = React.useState(today.getFullYear());
  const [pickerMonth, setPickerMonth] = React.useState(today.getMonth());
  const monthNames = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

  const handleOpenPicker = () => {
    setPickerYear(year);
    setPickerMonth(month);
    setIsPickerOpen(true);
  };
  const onPrevMonth = () => {
    if (month === 0) {
      setYear(y => y - 1);
      setMonth(11);
    } else {
      setMonth(m => m - 1);
    }
  };
  const onNextMonth = () => {
    if (month === 11) {
      setYear(y => y + 1);
      setMonth(0);
    } else {
      setMonth(m => m + 1);
    }
  };
  const onToday = () => {
    const d = new Date();
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };
  const handlePickerApply = () => {
    setYear(pickerYear);
    setMonth(pickerMonth);
    setIsPickerOpen(false);
  };
  const toggleDailyRow = date => {
    setCollapsedDailyRows(prev => ({ ...prev, [date]: !prev[date] }));
  };
  const settlementSearchNeedle = settlementSearchQuery.trim().toLowerCase();
  const highlightSettlement = text => {
    const value = String(text || '');
    return settlementSearchNeedle ? highlightTextWithYellowMarker(value, settlementSearchNeedle) : value;
  };
  const filterSettlementRow = row => {
    if (!settlementSearchNeedle) return row;
    const meetingText = [row.meeting?.date, row.meeting?.note].filter(Boolean).join(' ').toLowerCase();
    const meetingMatches = meetingText.includes(settlementSearchNeedle);
    const items = meetingMatches ? row.items : row.items.filter(item => [item.label, item.category?.name, item.category?.id, item.url].filter(Boolean).join(' ').toLowerCase().includes(settlementSearchNeedle));
    return { ...row, items, expenseTotal: items.filter(item => !item.isIncome && !item.isSelfPay).reduce((sum, item) => sum + Math.abs(item.amount), 0), incomeTotal: items.filter(item => item.isIncome).reduce((sum, item) => sum + Math.abs(item.amount), 0) };
  };
  // One item builder for both the ledger that is shown and the running balance behind it, so
  // 잔액 always follows the exact on-screen order (saved `order`, then createdAt; carry-over last).
  // The running balance used to be computed over an unsorted copy, so rows a user had reordered
  // showed balances belonging to a different sequence.
  const buildSettlementItems = meeting => orderSettlementItemsForDisplay((Array.isArray(meeting.expenses) ? meeting.expenses : [])
    // Keep each entry's raw array position: CreateSettlementModal keys saved selections by it.
    .map((expense, rawIndex) => ({ expense, rawIndex }))
    .filter(({ expense }) => expense && !isTombstone(expense) && Number.isFinite(Number(expense.amount)) && Number(expense.amount) !== 0)
    .sort((a, b) => {
      const aOrder = Number.isFinite(Number(a.expense.order)) ? Number(a.expense.order) : Number.POSITIVE_INFINITY;
      const bOrder = Number.isFinite(Number(b.expense.order)) ? Number(b.expense.order) : Number.POSITIVE_INFINITY;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return (a.expense.createdAt || 0) - (b.expense.createdAt || 0);
    })
    .map(({ expense, rawIndex }) => {
      const amount = Number(expense.amount || 0);
      const isIncome = isExpenseIncomeEntry(expense);
      return {
        ...expense,
        amount,
        isIncome,
        category: getExpenseCategory(calendar, expense.categoryId),
        label: getExpenseLabel(expense) || '정산 항목',
        url: getExpenseUrl(expense),
        // CreateSettlementModal persists this exact identity in checkedItemKeys. Keep it with
        // the summary item so a saved payerId can be counted as that participant's prepayment.
        settlementCardItemKey: `${meeting.date}_${expense.id || rawIndex}_${expense.amount || 0}`,
        ledgerKey: `${meeting.date}|${expense.id || rawIndex}|${expense.createdAt || ''}|${amount}`
      };
    }));
  const allTimeLedgerRows = getConfirmedMeetings(calendar).slice().sort((a, b) => b.date.localeCompare(a.date))
    .map(meeting => {
      const items = buildSettlementItems(meeting);
      const expenseTotal = items.filter(item => !item.isIncome && !item.isSelfPay).reduce((sum, item) => sum + Math.abs(item.amount), 0);
      const incomeTotal = items.filter(item => item.isIncome).reduce((sum, item) => sum + Math.abs(item.amount), 0);
      return { meeting, items, expenseTotal, incomeTotal, net: incomeTotal - expenseTotal };
    })
    .filter(row => row.items.length > 0);
  const allTimeRows = allTimeLedgerRows
    .map(filterSettlementRow)
    .filter(row => row.items.length > 0);
  const allTimeItems = allTimeRows.flatMap(row => row.items.map(item => ({ ...item, date: row.meeting.date, meetingNote: row.meeting.note || '' })));
  // A settlement card can have both manually registered personal spending and
  // selected shared expenses whose payerId says who fronted them. The editor
  // already treats the latter as automatic personal prepayments; apply the
  // same rule to the top-card summary so its numbers do not diverge.
  const getCardPersonalTotals = card => {
    const totals = new Map();
    (Array.isArray(card?.personalExpenses) ? card.personalExpenses : []).forEach(item => {
      const name = String(item?.participantId || '').trim();
      if (!name) return;
      const signedAmount = item?.signedAmount
        ? (Number(item.amount) || 0)
        : -Math.abs(Number(item?.amount) || 0);
      totals.set(name, (totals.get(name) || 0) + signedAmount);
    });
    const selectedKeys = new Set([
      ...(Array.isArray(card?.checkedItemKeys) ? card.checkedItemKeys : []),
      ...Object.keys(card?.checkedItems || {})
    ]);
    if (selectedKeys.size === 0) return totals;
    allTimeItems.forEach(item => {
      const payerName = String(item?.payerId || '').trim();
      if (!payerName || item.isIncome || item.isSelfPay || !selectedKeys.has(item.settlementCardItemKey)) return;
      totals.set(payerName, (totals.get(payerName) || 0) - Math.abs(Number(item.amount) || 0));
    });
    return totals;
  };
  const settlementBalanceByKey = new Map();
  let runningSettlementBalance = baseBudget;
  // 자비부담(isSelfPay) stays visible in the ledger but never moves 공금 running balance.
  // Balances run over the whole ledger (oldest first), never over a search-filtered subset.
  allTimeLedgerRows.flatMap(row => row.items).reverse().forEach(item => {
    if (item.isSelfPay) {
      settlementBalanceByKey.set(item.ledgerKey, null);
      return;
    }
    runningSettlementBalance += item.isIncome ? Math.abs(item.amount) : -Math.abs(item.amount);
    settlementBalanceByKey.set(item.ledgerKey, runningSettlementBalance);
  });
  const allTimeIncome = baseBudget + allTimeItems.filter(item => item.isIncome).reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const allTimeExpense = allTimeItems.filter(item => !item.isIncome && !item.isSelfPay).reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const settlementParticipants = getActiveParticipants(calendar);
  const getCalendarSettlementCards = __deps.getCalendarSettlementCards || (c => Array.isArray(c?.settlementCards) ? c.settlementCards : []);
  const customSettlementCards = getCalendarSettlementCards(calendar);
  const getSettlementCardTime = card => {
    const value = card?.updatedAt || card?.createdAt || 0;
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? numeric : (Date.parse(value) || 0);
  };
  // Real, persisted settlement cards only -- a calendar with none shows an empty state instead of
  // a synthesized stand-in card. A synthesized '1/N 간편 송금' placeholder used to fill this gap,
  // but it wasn't a real record: opening or deleting it silently no-oped, and after deleting a
  // real card down to zero it reappeared with the same title/bank, looking like the delete failed.
  const sortedSettlementCards = customSettlementCards.slice().sort((a, b) => {
    const aClosed = a?.status === 'closed';
    const bClosed = b?.status === 'closed';
    if (aClosed !== bClosed) return aClosed ? 1 : -1;
    return getSettlementCardTime(b) - getSettlementCardTime(a);
  });
  const visibleSettlementCards = sortedSettlementCards.filter(card => {
    if (card?.status === 'closed') return false;
    if (!settlementSearchNeedle) return true;
    const blob = [
      card?.title,
      card?.bankName,
      card?.otherBankName,
      card?.accountNumber,
      card?.depositorName,
      card?.note,
      card?.memo,
      ...(Array.isArray(card?.participants) ? card.participants : []),
      ...(Array.isArray(card?.participantRows) ? card.participantRows.flatMap(row => [row?.participantId, row?.name, row?.memo]) : []),
    ].filter(Boolean).join(' ').toLowerCase();
    return blob.includes(settlementSearchNeedle);
  });
  const overallBalance = allTimeIncome - allTimeExpense;

  const targetPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const rows = getConfirmedMeetings(calendar).slice().sort((a, b) => b.date.localeCompare(a.date))
    .filter(meeting => activeTab === 'total' || meeting.date.startsWith(targetPrefix))
    .map(meeting => {
      const items = buildSettlementItems(meeting);
      const expenseTotal = items.filter(item => !item.isIncome && !item.isSelfPay).reduce((sum, item) => sum + Math.abs(item.amount), 0);
      const incomeTotal = items.filter(item => item.isIncome).reduce((sum, item) => sum + Math.abs(item.amount), 0);
      return { meeting, items, expenseTotal, incomeTotal, net: incomeTotal - expenseTotal };
    })
    .filter(row => row.items.length > 0)
    .map(filterSettlementRow)
    .filter(row => row.items.length > 0);

  // Changing the tab/month/search produces a different source list; always start that list at
  // page one instead of leaving a sparse result on a now-invalid old page.
  React.useEffect(() => {
    setLedgerPage(1);
    setDailyPage(1);
    setCategoryPage(1);
  }, [activeTab, year, month, settlementSearchQuery, settlementCategory]);

  const allItems = rows.flatMap(row => row.items.map(item => ({ ...item, date: row.meeting.date, meetingNote: row.meeting.note || '' })));
  const pagedAllTimeItems = paginateGalleryItems(allTimeItems, ledgerPage, SETTLEMENT_PAGE_SIZE);
  const pagedRows = paginateGalleryItems(rows, dailyPage, SETTLEMENT_PAGE_SIZE);
  const pagedSettlementCards = paginateGalleryItems(sortedSettlementCards, settlementCardPage, SETTLEMENT_PAGE_SIZE);
  const pagedVisibleSettlementCards = paginateGalleryItems(visibleSettlementCards, settlementCardPage, SETTLEMENT_PAGE_SIZE);
  const incomeItems = allItems.filter(item => item.isIncome);
  const expenseItems = allItems.filter(item => !item.isIncome);
  const fundExpenseItems = expenseItems.filter(item => !item.isSelfPay);

  const displayIncome = activeTab === 'total'
    ? allTimeIncome
    : incomeItems.reduce((sum, item) => sum + Math.abs(item.amount), 0);

  const displayExpense = activeTab === 'total'
    ? allTimeExpense
    : fundExpenseItems.reduce((sum, item) => sum + Math.abs(item.amount), 0);

  // 일자별보기(선택된 월)일 때는 그 달의 수입-지출 순액을, 누적보기일 때는 baseBudget까지 포함한
  // 전체 기간 잔액을 보여준다 -- displayIncome/displayExpense가 이미 탭에 따라 그 값들을 계산해
  // 두므로 둘의 차만 내면 두 경우 모두 올바른 값이 나온다.
  const displayBalance = activeTab === 'total' ? overallBalance : (displayIncome - displayExpense);

  const allTimeExpenseItems = allTimeItems.filter(item => !item.isIncome && !item.isSelfPay);
  const categoryTotals = categories.map(category => ({
    category,
    total: allTimeExpenseItems.filter(item => item.category.id === category.id).reduce((sum, item) => sum + Math.abs(item.amount), 0),
    count: allTimeExpenseItems.filter(item => item.category.id === category.id).length
  })).filter(item => item.total > 0 || item.count > 0);

  const monthLabelPrefix = `${month + 1}월`;
  const metricCards = [
    { label: activeTab === 'total' ? '총 수입' : `${monthLabelPrefix} 수입`, value: displayIncome, color: 'var(--status-green)', icon: React.createElement(BanknoteArrowUpIcon, { size: 16 }) },
    { label: activeTab === 'total' ? '총 지출' : `${monthLabelPrefix} 지출`, value: displayExpense, color: '#DC2626', icon: React.createElement(BanknoteArrowDownIcon, { size: 16 }) },
    { label: activeTab === 'total' ? '현재 잔액' : `${monthLabelPrefix} 잔액`, value: displayBalance, color: 'var(--text-main)', icon: React.createElement(PiggyBankIcon, { size: 16 }) }
  ];
  const isV2SettlementSurface = typeof renderV2 === 'function';

  // Shareable result card -- rendered client-side onto an offscreen canvas so it can be saved
  // as a plain image and pasted into KakaoTalk/문자 without anyone needing app access. Shown in
  // an overlay (not auto-downloaded) since a direct file download is unreliable on iOS Safari;
  // long-pressing the image to save works everywhere, and the download link below it covers
  // desktop/Android.
  const [shareImageUrl, setShareImageUrl] = React.useState(null);
      const categoryBadge = category => /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '4px 9px',
      borderRadius: 'var(--radius-full)',
      backgroundColor: `${category.color}18`,
      color: category.color,
      fontSize: 'var(--font-size-xs)',
      fontWeight: 800,
      whiteSpace: 'nowrap'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: { width: '7px', height: '7px', borderRadius: '50%', backgroundColor: category.color }
  }), category.name);

  const selfPayBadge = /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      padding: '4px 9px',
      borderRadius: 'var(--radius-full)',
      backgroundColor: 'rgba(100, 116, 139, 0.14)',
      color: '#475569',
      fontSize: 'var(--font-size-xs)',
      fontWeight: 800,
      whiteSpace: 'nowrap'
    }
  }, "자비부담");

  const renderItemRow = (item, showDate = false, hideBalance = false) => /*#__PURE__*/React.createElement("div", {
    key: item.id || `${item.date}_${item.createdAt}_${item.amount}`,
    className: "settlement-ledger-row",
    onClick: () => onSelectDate && onSelectDate(item.date),
    style: { display: 'flex', flexDirection: 'column', gap: '5px', padding: '10px 12px', border: '0', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-card)', cursor: onSelectDate ? 'pointer' : 'default' }
  }, /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }
  }, /*#__PURE__*/React.createElement("div", {
    style: { minWidth: 0, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }
  }, categoryBadge(getDisplayCategory(item)), item.isSelfPay ? selfPayBadge : null, showDate && /*#__PURE__*/React.createElement("span", { className: "registered-at-text" }, formatDateWithDayName(item.date))), /*#__PURE__*/React.createElement("strong", {
    style: { fontSize: '0.9rem', color: item.isIncome ? 'var(--status-green)' : (item.isSelfPay ? '#64748B' : '#DC2626'), whiteSpace: 'nowrap' }
  }, item.isIncome ? '+' : '-', Math.abs(item.amount).toLocaleString(), "원")), /*#__PURE__*/React.createElement("span", {
    style: { fontSize: 'var(--font-size-base)', color: 'var(--text-main)', fontWeight: 500, overflowWrap: 'anywhere' }
  }, highlightSettlement(item.label)), !hideBalance && !item.isSelfPay && settlementBalanceByKey.get(item.ledgerKey) != null && /*#__PURE__*/React.createElement("span", {
    className: "settlement-running-balance"
  }, `잔액\u00a0\u00a0\u00a0${Number(settlementBalanceByKey.get(item.ledgerKey)).toLocaleString()}원`), item.url && /*#__PURE__*/React.createElement("button", {
    type: "button",
    title: item.url,
    style: {
      alignSelf: 'flex-start',
      border: 0,
      cursor: 'pointer',
      textDecoration: 'none',
      display: 'inline-flex',
      alignItems: 'center',
      padding: '3px 10px',
      borderRadius: 'var(--radius-full)',
      fontSize: 'var(--font-size-sm)',
      fontWeight: 400,
      backgroundColor: 'var(--border-subtle)',
      color: 'var(--text-muted)',
      wordBreak: 'break-all',
      maxWidth: '100%',
      textAlign: 'left'
    },
    onClick: e => { e.stopPropagation(); window.open(item.url, '_blank', 'noopener,noreferrer'); }
  }, item.url));

  const emptyContent = /*#__PURE__*/React.createElement("div", {
    style: { padding: '30px 12px', color: 'var(--text-light)', fontSize: 'var(--font-size-base)', textAlign: 'center' }
  }, "등록된 정산 내역이 없습니다.");

  const totalContent = /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', flexDirection: 'column', gap: '12px' }
  }, /*#__PURE__*/React.createElement("section", {
    style: { border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '12px', background: 'var(--bg-primary)' }
  }, /*#__PURE__*/React.createElement("h4", {
    style: { margin: '0 0 10px', fontSize: '0.92rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }
  }, /*#__PURE__*/React.createElement(ChartBarIcon, null), "항목별 지출"), categoryTotals.length === 0 ? /*#__PURE__*/React.createElement("div", {
    style: { color: 'var(--text-light)', fontSize: 'var(--font-size-md)' }
  }, "아직 지출 항목이 없습니다.") : categoryTotals.map(item => /*#__PURE__*/React.createElement(SettlementCategoryBarRow, {
    key: item.category.id,
    row: item,
    grandTotal: allTimeExpense,
    badge: categoryBadge(item.category),
    onOpen: openSettlementCategoryFromTotal
  }))), /*#__PURE__*/React.createElement("section", {
    style: { display: 'flex', flexDirection: 'column', gap: '8px' }
  }, baseBudget > 0 && /*#__PURE__*/React.createElement("div", {
    className: 'settlement-base-budget-card', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '10px', alignItems: 'center', padding: '10px 12px', border: '1px solid #BBF7D0', borderRadius: 'var(--radius-md)', background: '#F0FDF4' }
  }, /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', flexDirection: 'column', gap: '4px' }
  }, /*#__PURE__*/React.createElement("strong", {
    style: { color: 'var(--status-green)', fontSize: 'var(--font-size-base)' }
  }, "기초 예산"), /*#__PURE__*/React.createElement("span", {
    className: "registered-at-text"
  }, "어드민에서 설정한 누적 잔액")), /*#__PURE__*/React.createElement("strong", {
    style: { color: 'var(--status-green)', whiteSpace: 'nowrap' }
  }, "+", baseBudget.toLocaleString(), "원")), pagedAllTimeItems.items.map(item => renderItemRow(item, true)), renderSettlementPagination({
    page: pagedAllTimeItems.currentPage,
    pageCount: pagedAllTimeItems.pageCount,
    onChange: setLedgerPage,
    label: '누적 정산 목록'
  })));

  const monthEmptyContent = /*#__PURE__*/React.createElement("div", {
    style: { padding: '40px 12px', color: 'var(--text-muted)', fontSize: 'var(--font-size-base)', textAlign: 'center' }
  }, `${year}년 ${month + 1}월 정산 내역이 없습니다.`);

  const dailyContent = rows.length === 0 ? monthEmptyContent : /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', flexDirection: 'column', gap: '10px' }
  }, pagedRows.items.map(row => {
    const isCollapsed = !!collapsedDailyRows[row.meeting.date];
    return /*#__PURE__*/React.createElement("section", {
      key: row.meeting.date,
      style: { border: '0', borderRadius: 'var(--radius-md)', padding: '12px', backgroundColor: 'var(--bg-primary)' }
    }, /*#__PURE__*/React.createElement("div", {
      style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: isCollapsed ? 0 : '10px' }
    }, /*#__PURE__*/React.createElement("strong", {
      style: { fontSize: '0.92rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }
    }, /*#__PURE__*/React.createElement(CalendarCheckIcon, null),
      /* Short "09.20(일)" -- the month title above already carries the year, and the short
         form never wraps beside the day total on a phone. */
      /*#__PURE__*/React.createElement("span", { style: { whiteSpace: 'nowrap' } }, formatSettlementDayLabel(row.meeting.date))
    ), /*#__PURE__*/React.createElement("span", {
      style: { display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: 'auto', whiteSpace: 'nowrap' }
    }, /*#__PURE__*/React.createElement("span", {
      // Capsule badge (not plain colored text) so this per-date total reads distinctly from the
      // plain +/- colored amounts on the expense rows below it.
      className: `settlement-day-net${row.net < 0 ? ' is-negative' : ' is-positive'}`,
      style: {
        fontSize: 'var(--font-size-md)', fontWeight: 800, color: '#FFFFFF',
        backgroundColor: row.net < 0 ? '#DC2626' : 'var(--status-green)',
        padding: '4px 10px', borderRadius: 'var(--radius-full)'
      }
    }, row.net >= 0 ? '+' : '-', Math.abs(row.net).toLocaleString(), "원"), /*#__PURE__*/React.createElement(SectionToggleButton, {
      collapsed: isCollapsed,
      onToggle: () => toggleDailyRow(row.meeting.date),
      label: `${formatShortDateWithDayName(row.meeting.date)} 정산`
    }))), !isCollapsed && /*#__PURE__*/React.createElement("div", {
      style: { display: 'flex', flexDirection: 'column', gap: '8px' }
    }, row.items.map(item => renderItemRow({ ...item, date: row.meeting.date }, false))));
  }), renderSettlementPagination({
    page: pagedRows.currentPage,
    pageCount: pagedRows.pageCount,
    onChange: setDailyPage,
    label: '월별 정산 목록'
  }));

  const categoryView = activeTab === 'category' ? buildSettlementCategoryView(allTimeItems, categories, settlementCategory) : null;
  const pagedCategoryEntries = paginateGalleryItems(categoryView ? categoryView.entries : [], categoryPage, SETTLEMENT_PAGE_SIZE);
  const selectedCategoryName = categoryView?.summary.category?.name || '';
  const categoryContent = categoryView && /*#__PURE__*/React.createElement("div", {
    className: "settle-cat-list"
  }, /*#__PURE__*/React.createElement("div", {
    className: "settle-cat-list-head"
  }, selectedCategoryName ? `${selectedCategoryName} 내역` : '전체 지출 내역', /*#__PURE__*/React.createElement("span", null, "최신순")),
  categoryView.entries.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "settle-cat-empty"
  }, "아직 지출 항목이 없습니다.") : pagedCategoryEntries.items.map(item => renderItemRow(item, true, true)), renderSettlementPagination({
    page: pagedCategoryEntries.currentPage,
    pageCount: pagedCategoryEntries.pageCount,
    onChange: setCategoryPage,
    label: '항목별 정산 목록'
  }));

  const bodyContent = allTimeItems.length === 0 && baseBudget === 0 ? emptyContent : activeTab === 'total' ? totalContent : activeTab === 'category' ? categoryContent : dailyContent;

  const v2Shell = typeof document !== 'undefined' && !!document.querySelector('.renewal-shell.v2-design');
  const categoryChips = categoryView && /*#__PURE__*/React.createElement(SettlementCategoryChips, {
    totals: categoryView.totals,
    selected: categoryView.selected,
    onSelect: setSettlementCategory
  });
  // The V2 header owns the same subcategory slot that Content uses. Keep the live filters in
  // that header instead of treating them as an extra body toolbar; outside V2 the legacy body
  // still receives the same live component.
  const v2CategoryChipSlot = v2Shell && typeof document !== 'undefined'
    ? document.getElementById('v2-settlement-category-slot')
    : null;
  const renderedCategoryChips = categoryChips && v2CategoryChipSlot && window.ReactDOM?.createPortal
    ? window.ReactDOM.createPortal(categoryChips, v2CategoryChipSlot)
    : categoryChips;

  const __settlementLegacyTree = /*#__PURE__*/React.createElement("div", {
    className: "settlement-page-container",
    style: {
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'var(--bg-primary)', display: 'flex', flexDirection: 'column',
      width: '100%', maxWidth: '100%', overflow: 'hidden', zIndex: 1005
    }
  },
    /* Floating back button -- always fixed in place; gains a shadow once the header itself
       has scrolled out of view, matching the chat room / memo page back button behavior. */
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: onBack,
      "aria-label": "뒤로가기",
      style: {
        position: 'fixed', top: 'calc(10px + env(safe-area-inset-top, 0px))', left: '10px', width: '36px', height: '36px',
        borderRadius: '50%', backgroundColor: 'var(--bg-card)', border: 'none',
        boxShadow: isHeaderVisible ? 'none' : '0 2px 8px rgba(0,0,0,0.12)',
        transition: 'box-shadow 0.2s ease',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', color: 'var(--text-muted)', zIndex: 1020
      }
    }, /*#__PURE__*/React.createElement(BackArrowIcon, { size: 22 })),
    /*#__PURE__*/React.createElement("div", {
    className: "settlement-page-header",
    style: {
      position: 'fixed', top: 'env(safe-area-inset-top, 0px)', left: 0, right: 0, height: '60px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px',
      backgroundColor: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)',
      zIndex: 1010, transition: 'transform 0.3s ease',
      transform: isHeaderVisible ? 'translateY(0)' : 'translateY(-100%)'
    }
  }, /*#__PURE__*/React.createElement("div", { style: { width: '32px', flexShrink: 0 } }), /*#__PURE__*/React.createElement("div", {
    style: PAGE_HEADER_TITLE_STYLE
  }, formatChatHeaderTitle(calendar?.title), " 정산"), /*#__PURE__*/React.createElement("div", { style: PAGE_HEADER_ACTIONS_WRAP_STYLE },
    /*#__PURE__*/React.createElement("button", {
      type: "button", onClick: () => setIsSettlementSearchOpen(value => !value),
      title: "정산 검색", "aria-label": "정산 검색",
      style: PAGE_HEADER_ICON_BTN_STYLE
    }, /*#__PURE__*/React.createElement(SearchIcon, { size: 20 })),
    /*#__PURE__*/React.createElement("button", {
      type: "button", onClick: () => setIsSettlementMenuOpen(true),
      title: "메뉴", "aria-label": "메뉴",
      style: PAGE_HEADER_ICON_BTN_STYLE
    }, ThreeLinesIcon ? /*#__PURE__*/React.createElement(ThreeLinesIcon, { size: 22 }) : /*#__PURE__*/React.createElement(ShareIcon, { size: 16 }))
  )),

  typeof renderV2 !== 'function' && isSettlementSearchOpen && InlineSearchBar && /*#__PURE__*/React.createElement(InlineSearchBar, {
    fixed: true,
    value: settlementSearchQuery,
    placeholder: "정산 내용, 날짜 또는 항목 검색...",
    onChange: event => setSettlementSearchQuery(event.target.value),
    onClose: () => { setIsSettlementSearchOpen(false); setSettlementSearchQuery(''); }
  }),

  /* Fixed 누적/월별 tabs directly under the page header (same placement as gallery tabs). */
  UnderlineTabs && /*#__PURE__*/React.createElement("div", {
    className: "settlement-page-tabs",
    style: {
      position: v2Shell ? 'relative' : 'fixed',
      top: v2Shell ? 0 : `calc(${isSettlementSearchOpen ? 108 : 60}px + env(safe-area-inset-top, 0px))`,
      left: 0, right: 0, zIndex: 1009,
      width: '100%', backgroundColor: 'var(--bg-card)',
      transition: 'transform 0.3s ease, top 0.3s ease',
      transform: isHeaderVisible ? 'translateY(0)' : 'translateY(calc(-100% - 60px))'
    }
  }, /*#__PURE__*/React.createElement(UnderlineTabs, {
    className: "settlement-view-tabs",
    ariaLabel: "누적, 일자별 또는 항목별 정산 보기",
    value: activeTab,
    onChange: handleSettlementTabChange,
    style: { backgroundColor: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)' },
    options: [{ value: 'total', label: '누적' }, { value: 'daily', label: '일자별' }, { value: 'category', label: '항목별' }]
  })),

  /*#__PURE__*/React.createElement("div", {
    className: "settlement-page-body",
    onScroll: handleSettlementScroll,
    style: { flex: '1 1 auto', overflowY: 'auto', padding: v2Shell ? '8px 16px 96px' : `calc(${isSettlementSearchOpen ? 156 : 108}px + env(safe-area-inset-top, 0px)) 16px 16px`, display: 'flex', flexDirection: 'column', gap: '14px', minHeight: 0, overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch' }
  },
    /* 1. Settlement Cards (Positioned ABOVE metrics grid) -- no cards means no section at all,
       not an empty-state placeholder; the 정산 목록 modal already covers "no settlement cards
       exist yet" (정산 목록이 없습니다.), so this area only needs to exist when there's something
       to show. */
    /* 카테고리별보기: V2에서는 헤더의 콘텐츠 공용 칩 슬롯, 그 외에는 본문. */
    renderedCategoryChips,
    (() => {
      if (activeTab === 'category') return null;
      const activeParticipants = settlementParticipants;
      const displayCards = pagedVisibleSettlementCards.items;
      if (displayCards.length === 0) return null;

      return React.createElement("div", {
        style: { display: 'flex', flexDirection: 'column', gap: '10px' }
      },
        displayCards.map(card => {
          const isClosed = card.status === 'closed';
          const displayBankName = card.bankName === '기타' && card.otherBankName ? card.otherBankName : card.bankName;
          const displayAccountNumber = (isClosed || card.isAccountNumberHidden) ? maskSettlementAccountNumber(card.accountNumber) : card.accountNumber;
          const bankInfoText = [displayBankName, displayAccountNumber, card.depositorName].filter(Boolean).join(' ');
          const isMenuOpen = openMenuCardId === card.id;
          const cardParticipantNames = Array.from(new Set(
            Array.isArray(card.participantRows) && card.participantRows.length > 0
              ? card.participantRows.map(row => row.participantId).filter(Boolean)
              : (Array.isArray(card.participants) && card.participants.length > 0
                ? card.participants
                : activeParticipants.map(participant => participant.name)).filter(Boolean)
          ));
          const cardPersonalTotals = getCardPersonalTotals(card);
          const cardParticipantMemos = new Map();
          (Array.isArray(card.participantRows) ? card.participantRows : []).forEach(row => {
            const memo = String(row?.memo || '').trim();
            if (memo) cardParticipantMemos.set(row.participantId, memo);
          });
          const cardParticipantRows = calculateSettlementRows(
            Number(card.amount) || allTimeExpense,
            cardParticipantNames,
            cardPersonalTotals,
            card.depositorName
          );
          const settlementTransfers = calculateSettlementTransfers(cardParticipantRows);
          const personGridCols = 1 + (cardParticipantRows.length || 1);

          return React.createElement("article", {
            key: card.id,
            title: '정산 수정',
            'data-settlement-edit-button': 'true',
            // Open only on click -- see the settlement-list-card button's comment below for why
            // an early pointerup/mousedown handler here would race the editor's self-closing
            // full-viewport overlay and close the modal within the same click gesture.
            onClick: () => handleOpenSettlementEditor(card),
            style: {
              background: 'linear-gradient(90deg, var(--settlement-hero-start), var(--settlement-hero-mid), var(--settlement-hero-end))',
              border: 'none',
              borderRadius: '18px',
              padding: '14px 14px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              opacity: isClosed ? 0.75 : 1,
              position: 'relative',
              boxShadow: 'none',
              color: 'var(--settlement-hero-text)',
              cursor: 'pointer'
            }
          },
            // The summary contains its own copy-account/menu controls, so a focusable card
            // wrapper would create nested interactive controls. Keep one explicit keyboard
            // action for opening this settlement editor instead.
            React.createElement("button", {
              type: 'button',
              'aria-label': `${card.title || '정산'} 수정`,
              onClick: event => { event.stopPropagation(); handleOpenSettlementEditor(card); },
              style: {
                position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px',
                overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0
              }
            }, '정산 수정'),
            /* Card Header: status top-left, title/account below. */
            React.createElement("div", {
              style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '6px', position: 'relative' }
            },
              React.createElement("span", {
                style: {
                  alignSelf: 'flex-start', fontSize: 'var(--font-size-xs)', fontWeight: 600, padding: '2px 6px', borderRadius: '4px',
                  backgroundColor: isClosed ? 'rgba(255,255,255,0.18)' : 'var(--status-green)',
                  color: isClosed ? '#FFFFFF' : '#5B4BEB'
                }
              }, isClosed ? "마감됨" : "진행중"),
              React.createElement("strong", { style: { fontSize: '0.92rem', color: 'var(--settlement-hero-text)', fontWeight: 800, lineHeight: 1.25, textAlign: 'left' } }, highlightSettlement(card.title || "1/N 간편 송금")),

              /* Account info remains one copyable left-aligned row; only the account number is a capsule. */
              bankInfoText && React.createElement("span", {
                role: 'button', tabIndex: 0, title: '계좌정보 복사', 'aria-label': '계좌정보 복사',
                onClick: event => { event.stopPropagation(); handleCopySettlementBankInfo(bankInfoText); },
                onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); handleCopySettlementBankInfo(bankInfoText); } },
                style: {
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap',
                  maxWidth: '100%', textAlign: 'left', fontSize: 'var(--font-size-md)', color: 'var(--settlement-hero-text)',
                  fontWeight: 700, cursor: 'pointer', userSelect: 'none'
                }
              },
                displayBankName && React.createElement("span", null, displayBankName),
                displayAccountNumber && React.createElement("span", {
                  style: {
                    display: 'inline-flex', alignItems: 'center', padding: '2px 10px', margin: '0 4px',
                    borderRadius: 'var(--radius-md)', backgroundColor: '#666', mixBlendMode: 'hard-light', color: 'var(--settlement-hero-text)'
                  }
                }, displayAccountNumber),
                card.depositorName && React.createElement("span", { style: { fontWeight: 500 } }, card.depositorName)
              ),

              /* Dropdown Settings Menu */
              isMenuOpen && React.createElement("div", {
                  style: {
                    position: 'absolute', right: 0, top: '34px', backgroundColor: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    zIndex: 100, display: 'flex', flexDirection: 'column', minWidth: '110px', overflow: 'hidden'
                  }
                },
                  React.createElement("button", {
                    type: "button",
                    // Open only on click -- see the cog button above for why the earlier
                    // mousedown/pointerup/touchend variants of this handler caused the editor
                    // to open and immediately self-close within the same click gesture.
                    onClick: event => {
                      event.preventDefault();
                      event.stopPropagation();
                      setOpenMenuCardId(null);
                      handleOpenSettlementEditor(card);
                    },
                    onKeyDown: event => {
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      event.stopPropagation();
                      setOpenMenuCardId(null);
                      handleOpenSettlementEditor(card);
                    },
                    style: {
                      padding: '8px 12px', background: 'none', border: 'none', textAlign: 'left',
                      fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-main)', cursor: 'pointer',
                      borderBottom: '1px solid var(--border-subtle)'
                    }
                  }, "정산 수정"),
                  React.createElement("button", {
                    type: "button",
                    onClick: () => {
                      setOpenMenuCardId(null);
                      if (typeof onToggleSettlementCardStatus === 'function') onToggleSettlementCardStatus(card.id);
                    },
                    style: {
                      padding: '8px 12px', background: 'none', border: 'none', textAlign: 'left',
                      fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-main)', cursor: 'pointer',
                      borderBottom: '1px solid var(--border-subtle)'
                    }
                  }, isClosed ? "다시열기" : "마감하기"),
                  React.createElement("button", {
                    type: "button",
                    onClick: () => {
                      setOpenMenuCardId(null);
                      if (typeof onDeleteSettlementCard === 'function') onDeleteSettlementCard(card.id);
                    },
                    style: {
                      padding: '8px 12px', background: 'none', border: 'none', textAlign: 'left',
                      fontSize: 'var(--font-size-md)', fontWeight: 700, color: '#EF4444', cursor: 'pointer'
                    }
                  }, "삭제")
                )
            ),

            /* Total expense is the first card; participant cards follow it in the responsive grid. */
            React.createElement("div", {
              className: "settlement-person-grid",
              style: {
                '--settlement-cols': personGridCols
              }
            }, React.createElement("div", { className: "settlement-person-card settlement-total-card" },
              React.createElement("div", { className: "settlement-person-name" }, "총 지출"),
              React.createElement("strong", { className: "settlement-person-amount" }, `${(Number(card.amount) || allTimeExpense).toLocaleString()}원`)
            ), cardParticipantRows.length === 0
              ? React.createElement("div", { className: "settlement-person-card settlement-person-card-empty" }, "참여 멤버 없음")
              : cardParticipantRows.map((row, index) => {
                const personalTotal = cardPersonalTotals.get(row.name) || 0;
                const personalMemo = cardParticipantMemos.get(row.name) || '';
                const personalColor = (activeParticipants.find(p => (typeof p === 'string' ? p : (p?.name || p?.id)) === row.name)?.color) || '#3B82F6';
                const settlementLabel = row.amount < 0 ? '환급금' : row.amount > 0 ? (isV2SettlementSurface ? '정산금' : '분담금') : '정산 없음';
                return React.createElement("div", {
                key: `${card.id}_${row.name}_${index}`,
                className: "settlement-person-card"
              },
                React.createElement("div", { className: "settlement-person-name" },
                  React.createElement("span", {
                    className: "settlement-person-dot",
                    style: { backgroundColor: personalColor }
                  }),
                  React.createElement("span", { className: "settlement-person-name-text" }, row.name),
                  React.createElement('span', { className: `settlement-person-settlement-badge settlement-person-mobile-badge${row.amount < 0 ? ' is-refund' : ''}` }, settlementLabel)
                ),
                React.createElement("strong", { className: `settlement-person-amount${row.amount < 0 ? ' is-refund' : ''}`, title: row.amount < 0 ? '공금에서 받을 환급금' : row.amount > 0 ? '공금에 납부할 분담금' : '정산할 금액 없음' },
                  row.amount !== 0 && React.createElement('span', null, `${row.amount < 0 ? '+' : '-'}${Math.abs(row.amount).toLocaleString()}원`)
                ),
                isV2SettlementSurface
                  ? React.createElement('span', { className: 'settlement-person-actual-paid' },
                    '실제 지출 ',
                    React.createElement('b', null, `${Math.max(0, Number(row.actualPaid) || 0).toLocaleString()}원`)
                  )
                  : personalTotal !== 0 && React.createElement('span', { className: 'settlement-person-detail-capsule' }, `개인지출 ${Math.abs(personalTotal).toLocaleString()}원`),
                personalMemo && React.createElement('span', { className: 'settlement-person-detail-capsule settlement-person-memo-capsule', title: personalMemo }, personalMemo)
                );
              })),
            isV2SettlementSurface && settlementTransfers.length > 0 && React.createElement(
              'div',
              { className: 'settlement-transfer-guide', 'aria-label': '정산 송금 안내' },
              settlementTransfers.map((transfer, index) => React.createElement(
                'span',
                { key: `${transfer.from}_${transfer.to}_${index}` },
                `${transfer.from} → ${transfer.to} `,
                React.createElement('b', null, `${transfer.amount.toLocaleString()}원`),
                ' 지급'
              ))
            )

          );
        })
      );
    })(),
    activeTab !== 'category' && renderSettlementPagination({
      page: pagedVisibleSettlementCards.currentPage,
      pageCount: pagedVisibleSettlementCards.pageCount,
      onChange: setSettlementCardPage,
      label: '진행 중 정산 카드'
    }),

    /* Metric Grid (총수입 / 총지출 / 현재잔액); 카테고리별보기 shows its own category summary. */
    categoryView ? /*#__PURE__*/React.createElement(SettlementCategorySummary, {
      view: categoryView,
      onSelect: setSettlementCategory
    }) : /*#__PURE__*/React.createElement("div", {
      className: "settlement-metric-grid"
    }, metricCards.map(card => /*#__PURE__*/React.createElement("div", {
      key: card.label,
      className: "settlement-metric-card"
    }, /*#__PURE__*/React.createElement("div", {
      className: "settlement-metric-card-label"
    }, /*#__PURE__*/React.createElement("span", { style: { color: card.color, display: 'inline-flex' } }, card.icon), card.label), /*#__PURE__*/React.createElement("div", {
      className: "settlement-metric-card-value",
      style: { color: card.color }
    }, card.value.toLocaleString(), "원")))),
  activeTab === 'daily' && /*#__PURE__*/React.createElement("div", {
    className: "calendar-nav",
    style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px', marginBottom: '2px', flexShrink: 0 }
  }, /*#__PURE__*/React.createElement("div", {
    className: "month-display",
    style: {
      cursor: 'pointer',
      userSelect: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '6px'
    },
    onClick: handleOpenPicker,
    title: "클릭하여 년월 이동"
  }, /*#__PURE__*/React.createElement("span", {
    className: "month-display-year-full"
  }, `${year}년 `), /*#__PURE__*/React.createElement("span", {
    className: "month-display-year-short"
  }, `${String(year).slice(2)}년 `), `${month + 1}월`, /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--text-light)',
      display: 'inline-flex',
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: "icon icon-tabler icons-tabler-outline icon-tabler-chevron-down"
  }, /*#__PURE__*/React.createElement("path", {
    stroke: "none",
    d: "M0 0h24v24H0z",
    fill: "none"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M6 9l6 6l6 -6"
  })))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: '6px'
    }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-secondary calendar-month-nav-btn",
    title: "이전달",
    "aria-label": "이전달",
    style: { padding: '8px' },
    onClick: onPrevMonth
  }, /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: { transform: 'rotate(90deg)' },
    className: "icon icon-tabler icons-tabler-outline icon-tabler-chevron-down"
  }, /*#__PURE__*/React.createElement("path", {
    stroke: "none",
    d: "M0 0h24v24H0z",
    fill: "none"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M6 9l6 6l6 -6"
  }))), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-secondary calendar-month-nav-btn",
    title: "오늘",
    "aria-label": "오늘",
    style: { padding: '8px' },
    onClick: onToday
  }, /*#__PURE__*/React.createElement(CalendarCheckIcon, null)), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-secondary calendar-month-nav-btn",
    title: "다음달",
    "aria-label": "다음달",
    style: { padding: '8px' },
    onClick: onNextMonth
  }, /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: { transform: 'rotate(-90deg)' },
    className: "icon icon-tabler icons-tabler-outline icon-tabler-chevron-down"
  }, /*#__PURE__*/React.createElement("path", {
    stroke: "none",
    d: "M0 0h24v24H0z",
    fill: "none"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M6 9l6 6l6 -6"
  }))))),
  bodyContent,
  (() => {
    const sheet = isPickerOpen && /*#__PURE__*/React.createElement("div", {
      className: "bottom-sheet-overlay lds-bd",
      onClick: () => setIsPickerOpen(false),
      style: { zIndex: 12000 }
    }, /*#__PURE__*/React.createElement("div", {
      className: "bottom-sheet",
      onClick: e => e.stopPropagation()
    },
      /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
        /*#__PURE__*/React.createElement("h4", null, "연월 선택"),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
          onClick: () => setIsPickerOpen(false)
        }, "✕")
      ),
      /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
        /*#__PURE__*/React.createElement("div", { style: { marginBottom: '16px' } },
          /*#__PURE__*/React.createElement("label", {
            style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }
          }, "년도"),
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-secondary", style: { padding: '4px 10px', fontSize: 'var(--font-size-base)' },
              onClick: () => setPickerYear(y => y - 1)
            }, /*#__PURE__*/React.createElement(window.GATHER_UI_COMPONENTS.ChevronIcon, { size: 15, direction: 'left' })),
            /*#__PURE__*/React.createElement("span", {
              style: { fontWeight: 800, fontSize: '1.1rem', minWidth: '60px', textAlign: 'center' }
            }, pickerYear, "년"),
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-secondary", style: { padding: '4px 10px', fontSize: 'var(--font-size-base)' },
              onClick: () => setPickerYear(y => y + 1)
            }, /*#__PURE__*/React.createElement(window.GATHER_UI_COMPONENTS.ChevronIcon, { size: 15, direction: 'right' }))
          )
        ),
        /*#__PURE__*/React.createElement("div", { style: { marginBottom: '16px' } },
          /*#__PURE__*/React.createElement("label", {
            style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }
          }, "월"),
          /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' } },
            monthNames.map((name, idx) => /*#__PURE__*/React.createElement("button", {
              key: idx, type: "button", onClick: () => setPickerMonth(idx),
              style: {
                padding: '6px 4px', borderRadius: 'var(--radius-sm)',
                border: pickerMonth === idx ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: pickerMonth === idx ? 'rgb(var(--a-brand-rgb, 99 102 241) / 0.15)' : 'var(--bg-card)',
                color: pickerMonth === idx ? 'var(--accent-primary)' : 'var(--text-main)',
                fontWeight: pickerMonth === idx ? 800 : 500, fontSize: 'var(--font-size-md)', cursor: 'pointer'
              }
            }, name))
          )
        ),
        /*#__PURE__*/React.createElement("button", {
          type: "button", className: "btn btn-primary", style: { width: '100%' },
          onClick: handlePickerApply
        }, pickerYear, "년 ", pickerMonth + 1, "월로 이동")
      )
    ));
    return sheet && typeof document !== 'undefined' && ReactDOM.createPortal ? ReactDOM.createPortal(sheet, document.body) : sheet;
  })(),
  /* Generated share-image overlay -- shown instead of auto-downloading since a triggered file
     download is unreliable on iOS Safari; long-pressing the <img> to save works on every
     mobile browser, and the explicit 다운로드 link below covers desktop. */
  shareImageUrl && /*#__PURE__*/React.createElement("div", {
    className: "modal-overlay lds-bd",
    onClick: () => setShareImageUrl(null),
    style: { zIndex: 12000 }
  }, /*#__PURE__*/React.createElement(ResizableModalContainer, {
    className: "modal-container settlement-image-preview",
    onClick: e => e.stopPropagation(),
    style: { width: '90%', maxWidth: '360px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }
  },
    /*#__PURE__*/React.createElement("img", { src: shareImageUrl, alt: "정산 결과 공유 이미지", decoding: "async", style: { width: '100%', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' } }),
    /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', textAlign: 'center' } }, "이미지를 길게 눌러 저장하거나, 아래 버튼으로 다운로드하세요"),
    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', width: '100%' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-secondary", style: { flex: 1 },
        onClick: () => setShareImageUrl(null)
      }, "닫기"),
      /*#__PURE__*/React.createElement("a", {
        href: shareImageUrl,
        download: `${calendar?.title || '정산'}_정산결과.png`,
        className: "btn btn-primary",
        style: { flex: 1, textAlign: 'center', textDecoration: 'none' }
      }, "다운로드")
    )
  )),
  isSettlementMenuOpen && renderSettlementPortal(/*#__PURE__*/React.createElement("div", {
    className: "admin-side-menu-overlay lds-bd",
    onClick: () => setIsSettlementMenuOpen(false)
  }, /*#__PURE__*/React.createElement("nav", {
    className: "admin-side-menu",
    "aria-label": "정산",
    onClick: e => e.stopPropagation()
  },
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-header" },
      /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-brand" },
        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-copy" },
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "admin-side-menu-title",
            title: "메인 화면으로 이동",
            "aria-label": "메인 화면으로 이동",
            onClick: () => { setIsSettlementMenuOpen(false); if (typeof onChangeView === 'function') onChangeView('calendar'); else if (typeof onBack === 'function') onBack(); },
            style: {
              background: 'none', border: 'none', padding: 0, margin: 0,
              color: 'inherit',
              cursor: 'pointer', textAlign: 'left',
              display: 'flex', alignItems: 'center', gap: '6px'
            }
          }, BackArrowIcon && /*#__PURE__*/React.createElement(BackArrowIcon, { size: 18 }), "정산")
        )
      ),
      /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 } },
        WeatherBadge ? /*#__PURE__*/React.createElement(WeatherBadge, { weatherLocation: calendar && calendar.weatherLocation }) : null,
        /*#__PURE__*/React.createElement("button", {
          type: "button", className: "admin-side-menu-close-btn", onClick: () => setIsSettlementMenuOpen(false), "aria-label": "닫기"
        }, "✕")
      )
    ),
    /* Group 1: 정산 검색 + 정산 생성 + 정산 목록 */
    React.createElement("div", { className: "admin-side-menu-list", style: { borderBottom: 'none', paddingTop: '6px' } },
      /* 1. 정산 검색 */
      React.createElement("button", {
        type: "button",
        className: "admin-side-menu-item",
        onClick: () => {
          setIsSettlementMenuOpen(false);
          if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) window.__gatherOpenPageSearch();
          else setIsSettlementSearchOpen(true);
        }
      },
        React.createElement("span", { className: "admin-side-menu-item-icon" }, React.createElement(SearchIcon, { size: 20 })),
        React.createElement("span", { className: "admin-side-menu-item-copy" },
          React.createElement("span", { className: "admin-side-menu-item-title", style: { fontWeight: 700, color: "var(--text-main)" } }, "정산 검색")
        )
      ),
      /* 2. 정산 생성 */
      React.createElement("button", {
        type: "button",
        className: "admin-side-menu-item",
        onClick: handleOpenCreateSettlement
      },
        React.createElement("span", { className: "admin-side-menu-item-icon" },
          React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round" },
            React.createElement("line", { x1: "12", y1: "5", x2: "12", y2: "19" }),
            React.createElement("line", { x1: "5", y1: "12", x2: "19", y2: "12" })
          )
        ),
        React.createElement("span", { className: "admin-side-menu-item-copy" },
          React.createElement("span", { className: "admin-side-menu-item-title", style: { fontWeight: 700, color: "var(--text-main)" } }, "정산 생성")
        )
      ),

      /* 3. 정산 목록 */
      React.createElement("button", {
        type: "button",
        className: "admin-side-menu-item",
        onClick: () => { setIsSettlementMenuOpen(false); setIsSettlementListOpen(true); }
      },
        React.createElement("span", { className: "admin-side-menu-item-icon" }, React.createElement("svg", {
          xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24",
          fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round"
        }, React.createElement("rect", { x: "4", y: "4", width: "16", height: "16", rx: "2" }), React.createElement("line", { x1: "8", y1: "9", x2: "16", y2: "9" }), React.createElement("line", { x1: "8", y1: "13", x2: "16", y2: "13" }), React.createElement("line", { x1: "8", y1: "17", x2: "13", y2: "17" }))),
        React.createElement("span", { className: "admin-side-menu-item-copy" },
          React.createElement("span", { className: "admin-side-menu-item-title" }, "정산 목록")
        )
      )
    ),
    typeof SharedAppNavBlock === 'function' && /*#__PURE__*/React.createElement(SharedAppNavBlock, {
      onClose: () => setIsSettlementMenuOpen(false),
      onChangeView: onChangeView,
      onOpenCreateSettlement: handleOpenCreateSettlement,
      showSettlement: canUseSettlement,
      chatCount: chatCount,
      settlementBadge: settlementBadge,
      galleryCount: galleryCount,
      placeCount: placeCount,
      memoCount: memoCount,
      historyCount: historyCount,
      chatLastAuthor: chatLastAuthor,
      settlementLastDate: settlementLastDate,
      galleryLastDate: galleryLastDate,
      placeLastName: placeLastName,
      memoLastTitleWord: memoLastTitleWord
    }),
    typeof SharedSideMenuFooter === 'function' && /*#__PURE__*/React.createElement(SharedSideMenuFooter, {
      onClose: () => setIsSettlementMenuOpen(false),
      onOpenShare: onOpenShare,
      onOpenSettings: onOpenAppSettings,
      shareLabel: '공유'
    })
  )))),

  /* Settlement list Layer Popup */
  (isSettlementListOpen && canUseSettlement && React.createElement("div", {
    className: "modal-overlay lds-bd",
    onClick: () => setIsSettlementListOpen(false),
    style: { zIndex: 12000 }
  }, React.createElement(ResizableModalContainer, {
    className: "modal-container",
    onClick: e => e.stopPropagation(),
    style: { maxWidth: '520px', width: '92%', maxHeight: '82vh', display: 'flex', flexDirection: 'column' }
  },
    React.createElement("div", {
      className: "modal-header",
      style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }
    },
      React.createElement("h3", { style: { margin: 0, fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)' } }, "정산 목록"),
      React.createElement("button", { type: "button", onClick: () => setIsSettlementListOpen(false), style: { background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem' } }, "✕")
    ),
    React.createElement("div", {
      className: "modal-body",
      style: { overflowY: 'auto', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }
    },
      sortedSettlementCards.length === 0
        ? React.createElement("div", {
            style: { padding: '30px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-base)' }
          }, "정산 목록이 없습니다.")
        : pagedSettlementCards.items.map(card => {
        const isClosed = card?.status === 'closed';
        const cardTime = getSettlementCardTime(card);
        const participantNames = Array.isArray(card?.participantRows) && card.participantRows.length > 0
          ? card.participantRows.map(row => row.participantId).filter(Boolean)
          : (Array.isArray(card?.participants) ? card.participants : []);
        return React.createElement("button", {
          key: card.id,
          className: "settlement-list-card",
          type: "button",
          // Open only on click -- see the cog button's comment above for why an early
          // pointerup handler here raced the editor's self-closing overlay.
          onClick: event => {
            event.preventDefault();
            event.stopPropagation();
            setIsSettlementListOpen(false);
            handleOpenSettlementEditor(card);
          },
          onKeyDown: event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            setIsSettlementListOpen(false);
            handleOpenSettlementEditor(card);
          },
          style: {
            display: 'flex', flexDirection: 'column', gap: '7px', width: '100%', padding: '12px 14px', textAlign: 'left',
            border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-card)', cursor: 'pointer', opacity: isClosed ? 0.72 : 1
          }
        },
          React.createElement("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
            React.createElement("strong", { style: { color: 'var(--text-main)', fontSize: 'var(--font-size-base)' } }, card.title || '1/N 간편 송금'),
            React.createElement("span", { style: { color: isClosed ? 'var(--text-muted)' : 'var(--status-green)', fontSize: 'var(--font-size-xs)', fontWeight: 800 } }, isClosed ? '마감됨' : '진행중')
          ),
          React.createElement("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' } },
            React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', minWidth: 0 } },
              participantNames.length > 0
                ? participantNames.map((name, index) => {
                  const participant = settlementParticipants.find(item => (typeof item === 'string' ? item : (item?.name || item?.id)) === name);
                  const color = typeof participant === 'object' ? participant?.color : null;
                  return React.createElement('span', {
                    key: `${card.id}_participant_${name}_${index}`,
                    className: 'v2-author-dot',
                    role: 'img',
                    tabIndex: 0,
                    'data-author-name': name,
                    title: name,
                    style: {
                      display: 'inline-block',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      backgroundColor: color || 'var(--border-subtle)',
                      flexShrink: 0
                    }
                  });
                })
                : React.createElement('span', null, '참여자 없음')
            ),
            React.createElement("span", null, cardTime ? new Date(cardTime).toLocaleDateString('ko-KR') : '날짜 없음')
          )
        );
      }),
      renderSettlementPagination({
        page: pagedSettlementCards.currentPage,
        pageCount: pagedSettlementCards.pageCount,
        onChange: setSettlementCardPage,
        label: '정산 카드 목록'
      })
    )
  ))),

  /* Create Settlement Layer Popup */
  // Mirrors the edit modal's fix below: use the local CreateSettlementModal directly
  // instead of the `__comp.CreateSettlementModal` global-registry reference. liftOverlays()
  // further down only lifts a node into the ReactDOM portal it needs when it recognizes it
  // as an overlay, which it does by testing the rendered element's `type.name`/
  // `type.displayName` against /Modal/ -- a minified production build's mangled function
  // names can silently defeat that test, so the create-settlement popup would render (its
  // own isCreateSettlementOpen/canUseSettlement gate all true, confirmed live) but never
  // actually reach the DOM. The edit modal already avoids this by using the stable local
  // reference; doing the same here fixes "정산 생성" not visibly doing anything on click.
  (isCreateSettlementOpen && canUseSettlement && !editingSettlementCard && React.createElement(CreateSettlementModal, {
    calendar: calendar,
    onClose: () => setIsCreateSettlementOpen(false),
    onSave: async (newCard) => {
      let result = false;
      if (typeof onSaveSettlementCard === 'function') {
        result = await onSaveSettlementCard(newCard);
      } else if (calendar) {
        if (!Array.isArray(calendar.settlementCards)) calendar.settlementCards = [];
        calendar.settlementCards.unshift(newCard);
        result = true;
      }
      // The modal itself shows the 생성 toast (with 되돌리기) once this resolves.
      if (result !== false) setIsCreateSettlementOpen(false);
      return result;
    },
    showToast: showToast,
    onRequestConfirm: onRequestConfirm
  })),

  /* Edit Settlement Layer Popup */
  // Use the local component directly here. The global component registry can briefly contain
  // an older module reference during live bundle refresh, which previously swallowed this
  // edit modal after the card button had already updated editingSettlementCard.
  (() => {
    // A card is only rendered in this view when it is already an allowed, visible
    // settlement record. Do not re-apply the create-flow feature gate here: a stale
    // gate value used to swallow the editor after the card button had handled the click.
    const editor = editingSettlementCard && React.createElement(CreateSettlementModal, {
    calendar: calendar,
    initialData: editingSettlementCard,
    onClose: () => { setEditingSettlementCard(null); setIsCreateSettlementOpen(false); },
    onDeleteCard: async (cardId) => {
      const result = typeof onDeleteSettlementCard === 'function'
        ? await onDeleteSettlementCard(cardId)
        : false;
      if (result !== false) {
        setEditingSettlementCard(null);
        setIsCreateSettlementOpen(false);
      }
      return result;
    },
    onToggleStatus: async (cardId) => {
      const result = typeof onToggleSettlementCardStatus === 'function'
        ? await onToggleSettlementCardStatus(cardId)
        : false;
      if (result !== false) {
        setEditingSettlementCard(null);
        setIsCreateSettlementOpen(false);
      }
      return result;
    },
    onSave: async (updatedCard) => {
      let result = false;
      if (typeof onSaveSettlementCard === 'function') {
        result = await onSaveSettlementCard(updatedCard);
      } else if (calendar) {
        if (!Array.isArray(calendar.settlementCards)) calendar.settlementCards = [];
        const idx = calendar.settlementCards.findIndex(c => c.id === updatedCard.id);
        if (idx >= 0) calendar.settlementCards[idx] = updatedCard;
        else calendar.settlementCards.unshift(updatedCard);
        result = true;
      }
      if (result !== false) {
        setEditingSettlementCard(null);
        setIsCreateSettlementOpen(false);
      }
      return result;
    },
    showToast: showToast,
    onRequestConfirm: onRequestConfirm
    });
    // This modal already belongs to the top-level settlement view. Rendering it
    // directly avoids the separate ReactDOM portal path that can drop the editor
    // after the click when the lazy UI modules are being assembled.
    return editor;
  })()
  );

  if (typeof renderV2 === 'function') {
    const lifted = [];
    const liftOverlays = (node) => {
      if (!node || !React.isValidElement(node)) return node;
      const cls = String(node.props?.className || '');
      const typeName = typeof node.type === 'function' ? (node.type.displayName || node.type.name || '') : '';
      if (/modal-overlay|bottom-sheet-overlay|admin-side-menu-overlay/.test(cls) || /Modal/.test(typeName)) {
        lifted.push(node);
        return null;
      }
      const children = node.props?.children;
      if (children == null) return node;
      const list = React.Children.toArray(children);
      let changed = false;
      const next = [];
      list.forEach(child => {
        const stripped = liftOverlays(child);
        if (stripped !== child) changed = true;
        if (stripped != null && stripped !== false) next.push(stripped);
      });
      if (!changed) return node;
      return React.cloneElement(node, null, ...next);
    };
    const legacyView = liftOverlays(__settlementLegacyTree);
    const ReactDOM = window.ReactDOM;
    const modalTree = lifted.length
      ? (ReactDOM && typeof ReactDOM.createPortal === 'function'
        ? ReactDOM.createPortal(React.createElement(React.Fragment, null, ...lifted), document.body)
        : lifted)
      : null;
    return React.createElement(React.Fragment, null,
      renderV2({
        legacyView,
        calendar,
        onBack,
        searchQuery: settlementSearchQuery,
        onSearchQuery: (value) => setSettlementSearchQuery(typeof value === 'string' ? value : ''),
        searchPlaceholder: '정산 내용, 날짜 또는 항목 검색',
        onShare: onOpenShare,
        onMenu: () => setIsSettlementMenuOpen(true),
        onOpenCreate: handleOpenCreateSettlement,
        onOpenList: () => { setIsSettlementMenuOpen(false); setIsSettlementListOpen(true); },
        onCompose: () => {
          if (typeof onOpenCreateSettlement === 'function') onOpenCreateSettlement();
          else setIsCreateSettlementOpen(true);
        },
        slots: {},
      }),
      modalTree
    );
  }
  return __settlementLegacyTree;
}

// SettlementSummaryModal's V2 path lifts overlays out of the legacy tree by testing
// type.displayName/type.name against /Modal/ (liftOverlays). The production minifier renames
// functions, so without an explicit displayName the 정산 생성/수정 popup is silently dropped
// with the rest of the legacy tree and the header button appears to do nothing.
CreateSettlementModal.displayName = 'CreateSettlementModal';

export function PollModal({ calendar, poll, onSave, onClose, showToast, onRequestConfirm }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const DeadlineDateTimePicker = __comp.DeadlineDateTimePicker || __deps.DeadlineDateTimePicker || (function () { return null; });
  const LineHeightIcon = __comp.LineHeightIcon || __deps.LineHeightIcon || (function () { return null; });
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SectionToggleButton = __comp.SectionToggleButton || __deps.SectionToggleButton || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon || (function () { return '×'; });
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon || (function () { return '🗑'; });
  const sanitizeText = __deps.sanitizeText;
  const now = Date.now();
  const isEditing = Boolean(poll?.id);
  // Once a poll's deadline has passed, adding new candidates no longer makes sense (voting is
  // already over) -- lock just the add input/button below, leaving the existing option list
  // viewable/editable so stray typos etc. can still be cleaned up.
  const isClosed = isPollClosed(poll);
  const createdAtText = isEditing ? formatRegisteredAt(poll?.createdAt) : '';
  const [title, setTitle] = React.useState(poll?.title || '');
  const [description, setDescription] = React.useState(poll?.description || '');
  // <input type="datetime-local"> needs "YYYY-MM-DDTHH:mm" in the viewer's local time, not a
  // raw epoch -- convert via the timezone offset rather than toISOString (which is UTC).
  const [deadlineInput, setDeadlineInput] = React.useState(() => {
    if (!poll?.deadline) return '';
    const d = new Date(Number(poll.deadline));
    if (Number.isNaN(d.getTime())) return '';
    const tzOffsetMs = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffsetMs).toISOString().slice(0, 16);
  });
  const [isDeadlineCollapsed, setIsDeadlineCollapsed] = React.useState(true);
  const [newOption, setNewOption] = React.useState('');
  const [options, setOptions] = React.useState(getActivePollOptions(poll).map(option => ({
    ...option,
    inputValue: `${option.text}${option.url ? ' ' + option.url : ''}`
  })));
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isHidden, setIsHidden] = React.useState(!!poll?.hidden);
  const [draggingOptionId, setDraggingOptionId] = React.useState('');
  const [dragOverOptionId, setDragOverOptionId] = React.useState('');
  const newOptionInputRef = React.useRef(null);
  const pointerSortRef = React.useRef({ sourceId: '', targetId: '', startX: 0, startY: 0, active: false });
  const pollDirtySnapshot = () => JSON.stringify([
    title,
    description,
    deadlineInput,
    newOption,
    isHidden,
    options.map(option => [
      option.id,
      option.inputValue ?? `${option.text}${option.url ? ' ' + option.url : ''}`,
      option.removedAt ? 1 : 0,
      option.updatedAt || 0
    ])
  ]);
  const { requestClose, overlayOnClick } = useModalDirtyGuard(
    onClose,
    onRequestConfirm,
    undefined,
    true,
    pollDirtySnapshot,
    poll?.id || 'new'
  );
  const handleAddOption = e => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSubmitting || isClosed) return;
    const latest = newOptionInputRef.current ? newOptionInputRef.current.value : newOption;
    const parsed = normalizePollOptionInput(latest);
    if (!parsed.text) {
      if (showToast) showToast('투표 항목 내용을 입력해 주세요.', 'error');
      return;
    }
    setOptions(prev => [...prev, {
      id: `${poll?.id || calendar.id + '_poll'}_opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: parsed.text,
      url: parsed.url,
      inputValue: latest,
      updatedAt: Date.now()
    }]);
    setNewOption('');
    if (newOptionInputRef.current) newOptionInputRef.current.value = '';
  };
  const updateOption = (optionId, value) => {
    const parsed = normalizePollOptionInput(value);
    setOptions(prev => prev.map(option => option.id === optionId ? {
      ...option,
      inputValue: value,
      text: parsed.text || value,
      url: parsed.url,
      updatedAt: Date.now()
    } : option));
  };
  const moveOption = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId || isSubmitting) return;
    setOptions(prev => {
      const fromIndex = prev.findIndex(option => option.id === sourceId);
      const toIndex = prev.findIndex(option => option.id === targetId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, { ...moved, updatedAt: Date.now() });
      return next;
    });
  };
  const resetPointerSort = () => {
    pointerSortRef.current = { sourceId: '', targetId: '', startX: 0, startY: 0, active: false };
    setDraggingOptionId('');
    setDragOverOptionId('');
  };
  const beginPointerSort = (event, optionId) => {
    if (isSubmitting) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerSortRef.current = {
      sourceId: optionId,
      targetId: '',
      startX: event.clientX,
      startY: event.clientY,
      active: false
    };
    setDraggingOptionId(optionId);
    setDragOverOptionId('');
    if (event.currentTarget.setPointerCapture && event.pointerId !== undefined) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch (e) {}
    }
    event.preventDefault();
  };
  const updatePointerSort = event => {
    const session = pointerSortRef.current;
    if (!session.sourceId || isSubmitting) return;
    const moved = Math.abs(event.clientX - session.startX) > 6 || Math.abs(event.clientY - session.startY) > 6;
    if (!moved && !session.active) return;
    session.active = true;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const targetRow = element && element.closest ? element.closest('.poll-sortable-row') : null;
    const targetId = targetRow ? targetRow.getAttribute('data-option-id') : '';
    session.targetId = targetId && targetId !== session.sourceId ? targetId : '';
    setDragOverOptionId(session.targetId);
    event.preventDefault();
  };
  const finishPointerSort = event => {
    const session = pointerSortRef.current;
    if (!session.sourceId) return;
    if (session.active && session.targetId) {
      moveOption(session.sourceId, session.targetId);
    }
    resetPointerSort();
    if (event && event.currentTarget && event.currentTarget.releasePointerCapture && event.pointerId !== undefined) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch (e) {}
    }
    if (event) event.preventDefault();
  };
  const handleSubmit = async e => {
    e.preventDefault();
    if (isSubmitting) return;
    const cleanTitle = sanitizeText(title, 80);
    const cleanDescription = sanitizeText(description, 160);
    // Deleted options must still be SENT to onSave with their removedAt tombstone intact, not
    // dropped from the array -- mergePollRecord (see its definition) merges this calendar's
    // saved poll against whatever the server currently has by unioning option IDs from both
    // sides, keyed by whichever copy has the newer timestamp. If a deleted option is simply
    // omitted here instead of tombstoned, the merge has no way to tell "this option was removed"
    // apart from "this save just never mentioned it" -- the server's still-existing copy of that
    // option ID wins the union and the deletion silently reverts on the next merge (which is
    // exactly what a concurrent-edit-safe merge needs to do for options nobody touched).
    const normalizedOptions = options.map(option => {
      if (isTombstone(option)) return option;
      const inputValue = option.inputValue ?? `${option.text}${option.url ? ' ' + option.url : ''}`;
      const parsed = normalizePollOptionInput(inputValue);
      return {
        ...option,
        text: parsed.text,
        url: parsed.url
      };
    }).filter(option => isTombstone(option) || sanitizeText(option.text, 120));
    const activeOptionCount = normalizedOptions.filter(option => !isTombstone(option)).length;
    if (!cleanTitle) {
      if (showToast) showToast('투표 제목을 입력해 주세요.', 'error'); else console.warn('투표 제목을 입력해 주세요.');
      return;
    }
    if (activeOptionCount === 0) {
      if (showToast) showToast('투표 항목을 1개 이상 추가해 주세요.', 'error'); else console.warn('투표 항목을 1개 이상 추가해 주세요.');
      return;
    }
    setIsSubmitting(true);
    let saved = false;
    try {
      saved = await Promise.resolve(onSave({
        ...(poll || {}),
        id: poll?.id || `${calendar.id}_poll_${now}_${Math.random().toString(36).slice(2, 7)}`,
        calendarId: calendar.id,
        title: cleanTitle,
        description: cleanDescription,
        deadline: deadlineInput ? new Date(deadlineInput).getTime() : null,
        options: normalizedOptions,
        votes: poll?.votes || {},
        hidden: isHidden,
        createdAt: poll?.createdAt || now,
        updatedAt: Date.now()
      }));
    } catch (err) {
      console.error('Poll save failed:', err);
    }
    if (saved === false) {
      setIsSubmitting(false);
      return;
    }
    onClose();
  };
  const modalEl = /*#__PURE__*/React.createElement("div", {
    className: "modal-overlay lds-bd",
    onClick: e => {
      if (!isSubmitting) overlayOnClick(e);
    },
    style: { zIndex: 12000 }
  }, /*#__PURE__*/React.createElement(ResizableModalContainer, {
    className: "modal-container",
    style: { maxWidth: '520px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' },
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-header",
    style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }
  }, /*#__PURE__*/React.createElement("h3", {
    style: { fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }
  }, isEditing ? "\uD22C\uD45C \uC218\uC815" : "\uD22C\uD45C \uC0DD\uC131"), /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto' }
  }, createdAtText && /*#__PURE__*/React.createElement("span", {
    className: "registered-at-text",
    style: { fontSize: 'var(--font-size-2xs)', whiteSpace: 'nowrap' }
  }, "\uC0DD\uC131\uC77C\uC790 ", createdAtText), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      if (!isSubmitting) requestClose();
    },
    style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }
  }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 })))), /*#__PURE__*/React.createElement("form", {
    onSubmit: handleSubmit,
    style: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0, overflow: 'hidden' }
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-body",
    style: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '16px' }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    style: { display: 'block', fontSize: 'var(--font-size-base)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' }
  }, "\uD22C\uD45C\uBA85"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    className: "form-input",
    style: { width: '100%' },
    value: title,
    disabled: isSubmitting,
    maxLength: 80,
    onChange: e => setTitle(e.target.value),
    required: true
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    style: { display: 'block', fontSize: 'var(--font-size-base)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' }
  }, "\uD22C\uD45C \uC124\uBA85"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    className: "form-input",
    style: { width: '100%' },
    value: description,
    disabled: isSubmitting,
    maxLength: 160,
    onChange: e => setDescription(e.target.value)
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    onClick: () => setIsDeadlineCollapsed(prev => !prev),
    style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: isDeadlineCollapsed ? 0 : '6px', cursor: 'pointer' }
  }, /*#__PURE__*/React.createElement("label", {
    style: { fontSize: 'var(--font-size-base)', fontWeight: 700, color: 'var(--text-muted)', cursor: 'pointer' }
  }, "\uB9C8\uAC10\uAE30\uD55C (\uC120\uD0DD)"), /*#__PURE__*/React.createElement(SectionToggleButton, {
    collapsed: isDeadlineCollapsed,
    onToggle: () => setIsDeadlineCollapsed(prev => !prev),
    label: isDeadlineCollapsed ? "\uB9C8\uAC10\uC2DC\uD55C \uD3BC\uCE58\uAE30" : "\uB9C8\uAC10\uC2DC\uD55C \uC811\uAE30"
  })), !isDeadlineCollapsed && /*#__PURE__*/React.createElement(DeadlineDateTimePicker, {
    value: deadlineInput,
    onChange: setDeadlineInput,
    disabled: isSubmitting
  })), /*#__PURE__*/React.createElement("div", {
    style: { borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }
  }, /*#__PURE__*/React.createElement("label", {
    style: { display: 'block', fontSize: 'var(--font-size-base)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' }
  }, "\uD22C\uD45C \uC124\uC815"), /*#__PURE__*/React.createElement("div", {
    className: "participant-add-row",
    style: { display: 'flex', gap: '6px', marginBottom: '8px' }
  }, /*#__PURE__*/React.createElement("input", {
    type: "text",
    className: "form-input participant-add-input",
    style: { flex: 1, minWidth: 0 },
    placeholder: isClosed ? "마감된 투표에는 후보를 추가할 수 없습니다" : "예: 천왕역모아엘가 https://place.map.kakao.com/...",
    value: newOption,
    disabled: isSubmitting || isClosed,
    maxLength: 220,
    ref: newOptionInputRef,
    onChange: e => setNewOption(e.target.value),
    onKeyDown: e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.nativeEvent && e.nativeEvent.isComposing) return;
        handleAddOption(e);
      }
    }
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-secondary participant-action-btn",
    disabled: isSubmitting || isClosed,
    title: isClosed ? "\uB9C8\uAC10\uB41C \uD22C\uD45C\uC5D0\uB294 \uD6C4\uBCF4\uB97C \uCD94\uAC00\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4" : undefined,
    style: { whiteSpace: 'nowrap', minWidth: '52px', flexShrink: 0 },
    onClick: handleAddOption
  }, "\uCD94\uAC00")), options.map(option => isTombstone(option) ? null : /*#__PURE__*/React.createElement("div", {
    key: option.id,
    "data-option-id": option.id,
    className: `participant-edit-row poll-sortable-row${draggingOptionId === option.id ? ' is-dragging' : ''}${dragOverOptionId === option.id ? ' is-drop-target' : ''}`,
    onDragOver: event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (draggingOptionId && draggingOptionId !== option.id) setDragOverOptionId(option.id);
    },
    onDragEnter: event => {
      event.preventDefault();
      if (draggingOptionId && draggingOptionId !== option.id) setDragOverOptionId(option.id);
    },
    onDragLeave: event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragOverOptionId('');
    },
    onDrop: event => {
      event.preventDefault();
      const sourceId = event.dataTransfer.getData('text/plain') || draggingOptionId;
      moveOption(sourceId, option.id);
      setDraggingOptionId('');
      setDragOverOptionId('');
    },
    onDragEnd: () => {
      setDraggingOptionId('');
      setDragOverOptionId('');
    },
    style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "poll-drag-handle",
    disabled: isSubmitting,
    draggable: !isSubmitting,
    title: "\uB4DC\uB798\uADF8\uD558\uC5EC \uC21C\uC11C \uBCC0\uACBD",
    onPointerDown: event => beginPointerSort(event, option.id),
    onPointerMove: updatePointerSort,
    onPointerUp: finishPointerSort,
    onPointerCancel: resetPointerSort,
    onDragStart: event => {
      if (isSubmitting) return;
      setDraggingOptionId(option.id);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', option.id);
      const row = event.currentTarget.closest('.poll-sortable-row');
      if (row && event.dataTransfer.setDragImage) {
        const rect = row.getBoundingClientRect();
        event.dataTransfer.setDragImage(row, Math.min(rect.width - 12, Math.max(24, event.clientX - rect.left)), Math.max(16, event.clientY - rect.top));
      }
    },
    onDragEnd: () => {
      setDraggingOptionId('');
      setDragOverOptionId('');
    }
  }, /*#__PURE__*/React.createElement(LineHeightIcon, null)), /*#__PURE__*/React.createElement("input", {
    type: "text",
    className: "form-input participant-name-input",
    style: { flex: 1, minWidth: 0 },
    value: option.inputValue ?? `${option.text}${option.url ? ' ' + option.url : ''}`,
    disabled: isSubmitting,
    maxLength: 220,
    onKeyDown: e => e.stopPropagation(),
    onInput: e => updateOption(option.id, e.target.value),
    onChange: e => updateOption(option.id, e.target.value)
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-danger participant-remove-btn",
    disabled: isSubmitting,
    onClick: () => {
      const performDelete = () => setOptions(prev => prev.map(item => item.id === option.id ? { ...item, removedAt: Date.now(), updatedAt: Date.now() } : item));
      if (onRequestConfirm) {
        onRequestConfirm('투표 항목 삭제', `"${option.text || '빈 항목'}" 항목을 삭제하시겠습니까?`, performDelete);
      }
    }
    }, /*#__PURE__*/React.createElement(TrashIcon, { size: 20 })))))), /*#__PURE__*/React.createElement("div", {
    className: "modal-footer",
    style: { flexShrink: 0, display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '12px 18px', borderTop: '1px solid var(--border-subtle)' }
  },
    isEditing && /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "btn btn-secondary",
      disabled: isSubmitting,
      style: { marginRight: 'auto' },
      onClick: () => {
        if (isSubmitting) return;
        // \uC228\uAE40 is self-serve (anyone can declutter their own view), but reversing it back to
        // \uBCF4\uC784 needs an admin password -- otherwise a poll someone deliberately hid could be
        // un-hidden by whoever next opens this modal.
        if (isHidden) {
          if (onRequestConfirm) {
            onRequestConfirm('\uD22C\uD45C \uBCF4\uC784', '\uC228\uAE40 \uCC98\uB9AC\uB41C \uD22C\uD45C\uB97C \uB2E4\uC2DC \uBCF4\uC774\uAC8C \uD558\uB824\uBA74 \uC5B4\uB4DC\uBBFC \uBE44\uBC00\uBC88\uD638\uB97C \uC785\uB825\uD558\uC138\uC694.', () => setIsHidden(false), true);
          }
        } else {
          setIsHidden(true);
        }
      }
    }, isHidden ? "\uBCF4\uC784" : "\uC228\uAE40"),
    /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-secondary",
    disabled: isSubmitting,
    style: { background: 'none', border: 'none' },
    onClick: () => {
      if (!isSubmitting) onClose();
    }
  }, "\uCDE8\uC18C"), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    className: "btn btn-primary",
    disabled: isSubmitting,
    style: { opacity: isSubmitting ? 0.75 : 1, cursor: isSubmitting ? 'wait' : 'pointer' }
  }, isSubmitting ? "\uC800\uC7A5 \uC911..." : "\uD22C\uD45C \uC800\uC7A5")))));

  // Portaled to document.body (like the other layer popups in this file) so this modal's own
  // position:fixed dim overlay is never clipped/contained by an ancestor modal's
  // ResizableModalContainer (e.g. AdminModal's admin-settings-modal, which sets overflow:hidden) --
  // without this, opening PollModal from inside another modal made the outer modal collapse to
  // just its border while this one rendered confined to the outer modal's box instead of covering
  // the full viewport with its own dim.
  return ReactDOM.createPortal(modalEl, document.body);
}

if (typeof window !== 'undefined') {
  // The app shell is loaded after this lazy UI module. Keep an explicit reference
  // so its top-level modal overlay never resolves to an empty registry wrapper.
  window.__GATHER_CREATE_SETTLEMENT_MODAL__ = CreateSettlementModal;
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    AnniversaryModal: AnniversaryModal,
    SettlementSummaryModal: SettlementSummaryModal,
    PollModal: PollModal,
    CreateSettlementModal: CreateSettlementModal,
  });
}
