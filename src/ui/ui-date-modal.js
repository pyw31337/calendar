/**
 * Date modal (schedule popup) (P4-14)
 */

import { showUndoableToast } from '../core/undo-toast.js';
import { snapshotAttendance, snapshotExpenses, snapshotPlaces, revertAttendanceSave, revertExpenseSave, revertPlaceSave, revertOrder } from '../core/app-undo-actions.js';
import { PhotoAssetThumb } from './photo-asset-thumb.js';
import { inferUploadSourceFromMessageId } from './lightbox-photo-origin.js';
import { launchClipboardConfetti } from './celebrate-confetti.js';
import { DateTitle } from './date-title.js';
import { useOverlayHistory } from './ui-shared.js';
import { resolveAnniversaryCoverPhoto } from '../core/anniversary-cover-photo.js';
import { photoCommentBadgeCount } from '../core/photo-comment-items.js';

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
const GATHER_APP_UTILS = window.GATHER_APP_UTILS || {};
const GATHER_APP_CONSTANTS = window.GATHER_APP_CONSTANTS || {};
const BULK_NO_PARTICIPANT_ID = GATHER_APP_CONSTANTS.BULK_NO_PARTICIPANT_ID || '__none__';
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
function getPhotoAssetCommentKey(...args) {
  const f = __gatherUiDeps().getPhotoAssetCommentKey || GATHER_APP_UTILS.getPhotoAssetCommentKey;
  return typeof f === 'function' ? f(...args) : '';
}
function getPhotoCommentIdentity(...args) {
  const f = __gatherUiDeps().getPhotoCommentIdentity || GATHER_APP_UTILS.getPhotoCommentIdentity;
  return typeof f === 'function' ? f(...args) : {};
}
function getPhotoCommentCount(...args) {
  const f = __gatherUiDeps().getPhotoCommentCount || GATHER_APP_UTILS.getPhotoCommentCount;
  return typeof f === 'function' ? f(...args) : 0;
}
function getPhotoAssetKeys(photo = {}) {
  return Array.from(new Set([
    getPhotoAssetCommentKey({ full: photo.imageUrl || photo.full || '' }),
    getPhotoAssetCommentKey({ full: photo.thumbUrl || photo.thumb || '' })
  ].filter(Boolean)));
}
// 영화는 실제 상영관(장소)이 없는데도, 공공 영화 데이터 API 스키마가 venue 필드를 필수로 요구해서
// 크롤링 원본이 항상 이 문자열을 채워 넣어 온다(scripts/sync-culture-performances.mjs가 그대로
// 전달, culture-movies.json 확인). handleRegisterCultureEvent(app-main.js)가 이 값을 실제 장소로
// 착각해 기념일의 place.name에 그대로 저장한 과거 데이터가 있어, 일정팝업에 "장소 확인 필요"라는
// 의미 없는 텍스트가 위치 아이콘과 함께 나타났었다 -- 정보가 없을 뿐인데 마치 사용자가 확인해야
// 할 일이 있는 것처럼 보이므로, 장소 자체가 아예 없는 것과 똑같이 취급해 그 줄을 숨긴다.
const CULTURE_VENUE_PLACEHOLDER = '장소 확인 필요';
function hasRealAnnPlace(ann) {
  if (!ann || !ann.place) return false;
  const name = String(ann.place.alias || ann.place.name || '').trim();
  return !!name && name !== CULTURE_VENUE_PLACEHOLDER;
}
function getActiveAvailabilities(calendar) {
  const f = __gatherUiDeps().getActiveAvailabilities || GATHER_APP_UTILS.getActiveAvailabilities;
  return typeof f === 'function' ? f(calendar) : [];
}
function arePlacesSameLocation(a, b) {
  const f = __gatherUiDeps().arePlacesSameLocation || GATHER_APP_UTILS.arePlacesSameLocation;
  return typeof f === 'function' ? f(a, b) : false;
}
// Stable component type so opening/closing a video does not reset when DateModal refreshes its
// live date-tag queries. It intentionally mirrors MemoCard's preview + toggle + inline player.
function _DateModalVideoCard({ video }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const LinkPreviewCard = __comp.LinkPreviewCard || __deps.LinkPreviewCard;
  const ClickToPlayVideoCard = __comp.ClickToPlayVideoCard || __deps.ClickToPlayVideoCard;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const [isVideoOpen, setIsVideoOpen] = React.useState(false);
  const mediaInfo = getDirectChatMediaInfo(video.directMediaUrl);
  const fallbackTitle = video.title || '영상';

  return /*#__PURE__*/React.createElement("div", {
    style: { width: '100%', boxSizing: 'border-box' }
  },
    LinkPreviewCard && /*#__PURE__*/React.createElement(LinkPreviewCard, {
      url: video.directMediaUrl,
      fallbackTitle,
      cachedData: video.linkPreview,
      stretch: true
    }),
    /*#__PURE__*/React.createElement("button", {
      type: 'button',
      onClick: () => setIsVideoOpen(value => !value),
      "aria-expanded": isVideoOpen,
      style: {
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
        width: '100%', height: '32px', minHeight: '32px', padding: '0 12px', marginTop: '6px',
        boxSizing: 'border-box', borderRadius: 'var(--radius-md)',
        border: isVideoOpen ? '1px solid var(--border-subtle)' : '1px solid var(--primary)',
        backgroundColor: isVideoOpen ? 'var(--bg-secondary)' : 'var(--bg-primary)',
        color: isVideoOpen ? 'var(--text-muted)' : 'var(--primary)',
        fontSize: 'var(--font-size-sm)', fontWeight: 700, cursor: 'pointer'
      }
    }, isVideoOpen ? [
      SmallXIcon ? /*#__PURE__*/React.createElement(SmallXIcon, { key: 'close', size: 13 }) : null,
      ' 영상 닫기'
    ] : [
      /*#__PURE__*/React.createElement("svg", { key: 'play', viewBox: '0 0 24 24', width: '13', height: '13', fill: 'currentColor' },
        /*#__PURE__*/React.createElement("path", { d: 'M8 5v14l11-7z' })
      ),
      ' 영상 바로보기'
    ]),
    isVideoOpen && ClickToPlayVideoCard && /*#__PURE__*/React.createElement("div", {
      style: { marginTop: '8px', width: '100%' }
    }, /*#__PURE__*/React.createElement(ClickToPlayVideoCard, {
      url: video.directMediaUrl,
      mediaInfo,
      fallbackTitle,
      cachedData: video.linkPreview
    }))
  );
}

/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}

function extractExpenseTimePrefix(...args) {
  const f = __gatherUiDeps().extractExpenseTimePrefix || GATHER_APP_UTILS.extractExpenseTimePrefix;
  return typeof f === 'function' ? f(...args) : undefined;
}
function extractFirstUrl(...args) {
  const f = __gatherUiDeps().extractFirstUrl || GATHER_APP_UTILS.extractFirstUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatDateWithDayName(...args) {
  const f = __gatherUiDeps().formatDateWithDayName || GATHER_APP_UTILS.formatDateWithDayName;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getDisplayExpenseCategory(...args) {
  const f = __gatherUiDeps().getDisplayExpenseCategory || GATHER_APP_UTILS.getDisplayExpenseCategory;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getDisplayPlaceAddress(...args) {
  const f = __gatherUiDeps().getDisplayPlaceAddress || GATHER_APP_UTILS.getDisplayPlaceAddress;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getExpenseCategories(...args) {
  const f = __gatherUiDeps().getExpenseCategories || GATHER_APP_UTILS.getExpenseCategories;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getExpenseCategoryIcon(...args) {
  const f = __gatherUiDeps().getExpenseCategoryIcon || GATHER_APP_UTILS.getExpenseCategoryIcon;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getExpenseCategoryLabel(...args) {
  const f = __gatherUiDeps().getExpenseCategoryLabel || GATHER_APP_UTILS.getExpenseCategoryLabel;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getPlaceCategoryById(...args) {
  const f = __gatherUiDeps().getPlaceCategoryById || GATHER_APP_UTILS.getPlaceCategoryById;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getPlaceMemoEntryForDate(...args) {
  const f = __gatherUiDeps().getPlaceMemoEntryForDate || GATHER_APP_UTILS.getPlaceMemoEntryForDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isTombstone(...args) {
  const f = __gatherUiDeps().isTombstone || GATHER_APP_UTILS.isTombstone;
  return typeof f === 'function' ? f(...args) : undefined;
}
function normalizePlaceAddressForSave(...args) {
  const f = __gatherUiDeps().normalizePlaceAddressForSave || GATHER_APP_UTILS.normalizePlaceAddressForSave;
  return typeof f === 'function' ? f(...args) : undefined;
}
function removePlaceMemoEntry(...args) {
  const f = __gatherUiDeps().removePlaceMemoEntry || GATHER_APP_UTILS.removePlaceMemoEntry;
  return typeof f === 'function' ? f(...args) : undefined;
}
function toMemoDateFormat(...args) {
  const f = __gatherUiDeps().toMemoDateFormat || GATHER_APP_UTILS.toMemoDateFormat;
  return typeof f === 'function' ? f(...args) : undefined;
}
function doesPlaceMatchDate(...args) {
  const f = __gatherUiDeps().doesPlaceMatchDate || GATHER_APP_UTILS.doesPlaceMatchDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getImageFilesFromClipboardEvent(...args) {
  const f = __gatherUiDeps().getImageFilesFromClipboardEvent || GATHER_APP_UTILS.getImageFilesFromClipboardEvent;
  return typeof f === 'function' ? f(...args) : undefined;
}
function readClipboardImageFiles(...args) {
  const f = __gatherUiDeps().readClipboardImageFiles || GATHER_APP_UTILS.readClipboardImageFiles;
  return typeof f === 'function' ? f(...args) : Promise.resolve([]);
}
function getConfirmedMeetings(...args) {
  const f = __gatherUiDeps().getConfirmedMeetings || GATHER_APP_UTILS.getConfirmedMeetings;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getHolidayNamesForDate(...args) {
  const f = __gatherUiDeps().getHolidayNamesForDate || GATHER_APP_UTILS.getHolidayNamesForDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAnniversariesForDate(...args) {
  const f = __gatherUiDeps().getAnniversariesForDate || GATHER_APP_UTILS.getAnniversariesForDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getMessageDirectMediaEntry(...args) {
  const f = __gatherUiDeps().getMessageDirectMediaEntry || GATHER_APP_UTILS.getMessageDirectMediaEntry;
  return typeof f === 'function' ? f(...args) : undefined;
}
function resolveMeetingPhotoDisplay(...args) {
  const f = __gatherUiDeps().resolveMeetingPhotoDisplay || GATHER_APP_UTILS.resolveMeetingPhotoDisplay;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isDateConfirmedMeeting(...args) {
  const f = __gatherUiDeps().isDateConfirmedMeeting || GATHER_APP_UTILS.isDateConfirmedMeeting;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getDirectChatMediaInfo(...args) {
  const f = __gatherUiDeps().getDirectChatMediaInfo || GATHER_APP_UTILS.getDirectChatMediaInfo;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAnniversaryDisplayColor(...args) {
  const f = __gatherUiDeps().getAnniversaryDisplayColor || GATHER_APP_UTILS.getAnniversaryDisplayColor;
  return typeof f === 'function' ? f(...args) : undefined;
}

// Tracks whether the OS clipboard currently holds an image, so a '붙여넣기' button can be
// disabled when there's nothing to paste. Browsers vary wildly here (Firefox has no image
// support for navigator.clipboard.read(), Safari/Chrome gate it behind the clipboard-read
// permission) -- this fails OPEN (button stays enabled) whenever the check itself is
// unsupported or inconclusive, and specifically avoids calling clipboard.read() while
// permission is still 'prompt' so merely rendering the button never pops a permission dialog.
function useClipboardHasImage(active) {
  return true;
}


export function DateModal({
  anniversaries = [],
  dateStr,
  calendar,
  chatMessages = [],
  memos = [],
  setActiveLightbox,
  initialTab = null,
  searchFocus = null,
  adminMode = false,
  onSave,
  onConfirmMeeting,
  onSaveExpense,
  onDeleteExpense,
  onReorderExpenses,
  onReorderAvailability,
  onAddMeetingPhotos,
  onDeletePhoto,
  onDeleteMeetingPhoto,
  onFindChatMessageById,
  onFetchDateTaggedMessages,
  onFetchDateTaggedMemos,
  onOpenEditMemo,
  onToggleMemoPin,
  onShareMemo,
  onSelectMemoTag,
  onMemoCommentsChange,
  getMemoBorderColor,
  onFetchMeetingPhotoIndex,
  onFetchMeetingAlbum,
  onLoadOlderChat,
  hasMoreOlderChat = false,
  loadingOlderChat = false,
  onSavePlace,
  onDeletePlace,
  onReorderPlaces,
  onDelete,
  onDeleteDate,
  onRequestConfirm,
  onClose,
  showToast,
  onParticipantClick,
  syncStatus = null,
  onEditAnniversary,
  onAddAnniversaryForDate = null,
  onFocusCultureSource = null,
  photoCommentCounts = {},
  shellChrome = null
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const ParticipantBackdrop = (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ParticipantBackdrop) || __deps.ParticipantBackdrop;
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const finishClose = useOverlayHistory(onClose, { enabled: true, key: 'date-modal' });
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (function Shell(p) { return React.createElement('div', p, p.children); });
  const ResizableListSection = __comp.ResizableListSection || __deps.ResizableListSection;
  const AutoGrowTextarea = __deps.AutoGrowTextarea;
  const FormAddEditActionButtons = __deps.FormAddEditActionButtons;
  const GamifiedConfirmButtonContent = __deps.GamifiedConfirmButtonContent;
  const ItemEditDeleteActions = __deps.ItemEditDeleteActions;
  const LineHeightIcon = __deps.LineHeightIcon;
  const SegmentedToggle = __deps.SegmentedToggle;
  const UnderlineTabs = __comp.UnderlineTabs || __deps.UnderlineTabs;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const SimpleBottomSheetPicker = __comp.SimpleBottomSheetPicker || __deps.SimpleBottomSheetPicker;
  const PhotoCommentCountBadge = __comp.PhotoCommentCountBadge || __deps.PhotoCommentCountBadge;
  const MemoCard = __comp.MemoCard || __deps.MemoCard;
  const MemoView = __comp.MemoView || __deps.MemoView;
  const PencilIcon = __comp.PencilIcon || __deps.PencilIcon;
  const PlusIcon = __comp.PlusIcon || __deps.PlusIcon;
  const CakeIcon = __comp.CakeIcon || __deps.CakeIcon;
  const BalloonIcon = __comp.BalloonIcon || __deps.BalloonIcon;
  const ConfettiIcon = __comp.ConfettiIcon || __deps.ConfettiIcon;
  const TicketsPlaneIcon = __comp.TicketsPlaneIcon || __deps.TicketsPlaneIcon;
  const MessageCircleMoreIcon = __comp.MessageCircleMoreIcon || __deps.MessageCircleMoreIcon;
  const ClapperboardIcon = __comp.ClapperboardIcon || __deps.ClapperboardIcon;
  const CookingPotIcon = __comp.CookingPotIcon || __deps.CookingPotIcon;
  const MapPinIcon = __comp.MapPinIcon || __deps.MapPinIcon;
  const CalendarIcon = __comp.CalendarIcon || __deps.CalendarIcon;
  // 흔들도시락 anniversary: cooking-pot icon + jiggle (title match, not category emoji).
  const isHeundeulDosirakAnn = (ann) => {
    const title = String(ann && ann.title != null ? ann.title : '').trim();
    return title === '흔들도시락' || title.includes('흔들도시락');
  };
  // Legacy D-Day badges (ann.type === 'dday') keep their plain emoji exactly as before; only the
  // newer category-tagged types (yearly/once/range) swap their category emoji for its icon component.
  const renderAnniversaryIcon = (ann, size) => {
    if (isHeundeulDosirakAnn(ann)) {
      const potSize = size;
      return /*#__PURE__*/React.createElement("span", {
        className: "ann-cooking-pot-icon-wrap",
        style: {
          width: Math.ceil(potSize * 1.5),
          height: Math.ceil(potSize * 1.5),
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'visible'
        },
        "aria-hidden": "true"
      }, /*#__PURE__*/React.createElement("span", {
        className: "ann-cooking-pot-jiggle"
      }, CookingPotIcon ? /*#__PURE__*/React.createElement(CookingPotIcon, {
        size: potSize
      }) : null));
    }
    if (ann.type === 'dday') return ann.icon;
    const iconMap = { '🎂': CakeIcon, '🎈': BalloonIcon, '🎉': ConfettiIcon, '✈️': TicketsPlaneIcon, '💬': MessageCircleMoreIcon, '🎬': ClapperboardIcon };
    const Icon = iconMap[ann.icon];
    return Icon ? /*#__PURE__*/React.createElement(Icon, { size }) : ann.icon;
  };
  // Same date-display convention as the anniversary settings modal's list tab (ui-event-modals.js)
  const getAnnBannerDateDisplay = (ann) => {
    if (ann.type === 'yearly' || ann.type === 'once') {
      const parts = (ann.date || '').split('-');
      const label = ann.type === 'yearly'
        ? `${Number(parts[0]) || 1}월 ${Number(parts[1]) || 1}일`
        : (parts.length === 3 ? `${parts[0]}년 ${Number(parts[1])}월 ${Number(parts[2])}일` : ann.date || '');
      return ann.isLunar ? `음력 ${label}${ann.isLeap ? ' (윤달)' : ''}` : label;
    }
    if (ann.type === 'range') return `${formatDateWithDayName(ann.startDate)} ~ ${formatDateWithDayName(ann.endDate)}`;
    return ann.targetDate ? `기준일: ${ann.targetDate}` : '';
  };
  const getAnnBannerPhotos = (ann) => {
    if (!ann) return [];
    if (Array.isArray(ann.photos) && ann.photos.length) return ann.photos;
    if (ann.image) return [{ url: ann.image, thumbUrl: ann.image, id: `img_${ann.id}` }];
    // When the anniversary itself has no media, reuse a photo attached to this date's
    // meeting album as the banner/lightbox cover. This is presentation-only; the source
    // anniversary remains untouched and the photo still belongs to its original album.
    const datePhoto = resolveAnniversaryCoverPhoto(ann, (visibleMeetingImages || []).map(photo => ({
      ...photo,
      meetingDate: photo?.meetingDate || dateStr
    })));
    return datePhoto ? [{ ...datePhoto, id: datePhoto.id || `date_photo_${ann.id}` }] : [];
  };
  // Same as ui-event-modals.js's getKakaoMapLinkUrl -- see that file's comment for why this
  // isn't going through the (dead) getPlaceKakaoRouteUrl bridge.
  const getAnnBannerKakaoMapLinkUrl = (place) => {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
    const label = encodeURIComponent(place.alias || place.name || '장소');
    return `https://map.kakao.com/link/map/${label},${place.lat},${place.lng}`;
  };
      const UrlCapsuleBadge = __deps.UrlCapsuleBadge;
    const TrashIcon = __comp.TrashIcon || __deps.TrashIcon;
  const getActiveParticipants = __deps.getActiveParticipants;
  const getCalendarPlaces = __deps.getCalendarPlaces;
  const getPlaceCategories = __deps.getPlaceCategories;
      const normalizePlaceDateForSort = __deps.normalizePlaceDateForSort;
  const renderTextWithUrlBadge = __deps.renderTextWithUrlBadge;
  const sanitizeText = __deps.sanitizeText;
      const firebaseConfig = __deps.firebaseConfig || window.firebaseConfig;
  const KAKAO_CATEGORY_GROUP_TO_PLACE_CATEGORY = __deps.KAKAO_CATEGORY_GROUP_TO_PLACE_CATEGORY || {};

  const [activeTab, setActiveTab] = React.useState(searchFocus?.tab || initialTab || 'participant'); // 'participant' | 'meeting' | 'settlement' | 'photo' | 'memo'
  const [participantId, setParticipantId] = React.useState('');
  const [note, setNote] = React.useState('');
  const [isSheetOpen, setIsSheetOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [editingDateMemo, setEditingDateMemo] = React.useState(null);
  const [dateMemoOverrides, setDateMemoOverrides] = React.useState({});
  React.useEffect(() => {
    if (!dateStr || !isDateConfirmedMeeting(calendar, dateStr)) return undefined;
    launchClipboardConfetti();
    return undefined;
  }, [dateStr]);
  React.useEffect(() => {
    const nextTab = searchFocus?.tab || initialTab;
    if (nextTab) setActiveTab(nextTab);
  }, [dateStr, searchFocus?.tab, initialTab]);
  React.useEffect(() => {
    const participantId = searchFocus?.participantId;
    const expenseId = searchFocus?.expenseId;
    if (!participantId && !expenseId) return undefined;
    const timer = setTimeout(() => {
      const sel = participantId
        ? `.date-modal-attendance-row[data-participant-id="${String(participantId).replace(/"/g, '')}"]`
        : `.expense-sortable-row[data-expense-id="${String(expenseId).replace(/"/g, '')}"]`;
      const el = document.querySelector(sel);
      if (!el) return;
      el.classList.add('search-result-focus');
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => clearTimeout(timer);
  }, [dateStr, activeTab, searchFocus?.participantId, searchFocus?.expenseId]);
  const noteInputRef = React.useRef(null);
  const brokenMeetingPhotoKeysRef = React.useRef(new Set());
  const brokenMeetingPhotoUrlsRef = React.useRef(new Set());
  const [brokenMeetingPhotoRevision, setBrokenMeetingPhotoRevision] = React.useState(0);
  const normalizeBrokenMeetingPhotoUrl = value => {
    const url = String(value || '').trim();
    if (!url) return '';
    return url.split(/[?#]/)[0];
  };
  const isBrokenMeetingPhotoValue = value => {
    const url = normalizeBrokenMeetingPhotoUrl(value);
    return !!url && brokenMeetingPhotoUrlsRef.current.has(url);
  };
  // A failed Storage upload used to leave a data URL truncated at the Firestore safety limit.
  // It still looks non-empty to a simple `imageUrl || thumbUrl` check, so it inflated the tab
  // badge even though the browser could not render it. Treat that known truncated shape as
  // unavailable until the orphaned reference is replaced.
  const isRenderableMeetingPhotoValue = value => {
    const url = String(value || '').trim();
    if (!url) return false;
    if (/^https?:\/\//i.test(url)) return true;
    if (/^data:image\/(?:jpeg|jpg|png|webp|gif|avif|bmp);base64,/i.test(url)) {
      return url.length > 64 && url.length !== 2000;
    }
    return false;
  };
  const markBrokenMeetingPhoto = (photo, brokenInfo = {}) => {
    const key = photo?.refKey || photo?.mediaKey || photo?.id || photo?.imageUrl || photo?.thumbUrl;
    const urls = [
      photo?.imageUrl,
      photo?.thumbUrl,
      brokenInfo?.src,
      brokenInfo?.fallbackSrc,
      brokenInfo?.currentSrc
    ].map(normalizeBrokenMeetingPhotoUrl).filter(Boolean);
    let changed = false;
    if (key && !brokenMeetingPhotoKeysRef.current.has(key)) {
      brokenMeetingPhotoKeysRef.current.add(key);
      changed = true;
    }
    urls.forEach(url => {
      if (!brokenMeetingPhotoUrlsRef.current.has(url)) {
        brokenMeetingPhotoUrlsRef.current.add(url);
        changed = true;
      }
    });
    if (changed) setBrokenMeetingPhotoRevision(prev => prev + 1);
  };
  const activeParticipants = getActiveParticipants(calendar);
  const dateEntries = getActiveAvailabilities(calendar).filter(e => e.date === dateStr);
  const attendingParticipantIds = new Set(
    dateEntries
      .map(entry => entry.participantId)
      .filter(id => id && id !== BULK_NO_PARTICIPANT_ID)
  );
  const effectiveAnniversaries = (Array.isArray(anniversaries) && anniversaries.length > 0)
    ? anniversaries
    : (Array.isArray(calendar?.anniversaries) && calendar.anniversaries.length > 0
      ? calendar.anniversaries
      : (Array.isArray(calendar?.anniversariesWithPosters) ? calendar.anniversariesWithPosters : []));
  const dateAnns = getAnniversariesForDate(dateStr, effectiveAnniversaries);
  const getExistingNoteForParticipant = id => (dateEntries.find(entry => entry.participantId === id)?.note || '');

  const selectedPart = activeParticipants.find(p => p.id === participantId);
  const selectedPartName = selectedPart ? selectedPart.name : '';
  const selectedPartColor = selectedPart ? selectedPart.color: '#94A3B8';

  // Place state
  const [placeQuery, setPlaceQuery] = React.useState('');
  const [placeResults, setPlaceResults] = React.useState([]);
  const [selectedPlace, setSelectedPlace] = React.useState(null);
  const [placeMemo, setPlaceMemo] = React.useState('');
  // Once 장소 메모 wraps past a single line, the 추가/취소/수정 buttons no longer fit comfortably
  // beside it -- even on PC, not just the <480px mobile breakpoint that already stacks every other
  // field's actions below it (see .date-modal-field-with-actions in app.css). Measured off the
  // textarea's own scrollHeight (its content height regardless of screen width) rather than a
  // viewport media query, since this is about the memo text itself overflowing, not the device.
  // One-way latch: once the memo has needed a second line, keep the stacked layout for the rest
  // of this editing session rather than re-measuring on every keystroke. Un-latching live caused
  // a visible jump-jump-jump while typing near the wrap boundary -- switching to the stacked
  // layout widens the textarea, which can make the very same text fit back on one line, flipping
  // isPlaceMemoWrapped straight back to false on the next keystroke, which narrows it again and
  // re-wraps it, and so on. Only the calls that load a fresh/different memo (see setPlaceMemo call
  // sites) explicitly reset this back to false.
  const placeMemoTextareaRef = React.useRef(null);
  // Monotonic request id so stale place-search responses never overwrite newer results
  // (debounced live search and the manual 검색 button can overlap without AbortController).
  const placeSearchReqIdRef = React.useRef(0);
  const [isPlaceMemoWrapped, setIsPlaceMemoWrapped] = React.useState(false);
  React.useLayoutEffect(() => {
    const el = placeMemoTextareaRef.current;
    if (!el) return;
    if (el.scrollHeight > 48) setIsPlaceMemoWrapped(true);
  }, [placeMemo]);
  const [placeAlias, setPlaceAlias] = React.useState('');
  const [placeCategoryId, setPlaceCategoryId] = React.useState(() => getPlaceCategories(calendar)[0]?.id || 'etc');
  const [placeVisitStatus, setPlaceVisitStatus] = React.useState('visited');
  const [editingLinkedPlaceId, setEditingLinkedPlaceId] = React.useState(null);
  const [isPlaceLoading, setIsPlaceLoading] = React.useState(false);
  const [, setIsPlaceCollapsed] = React.useState(true);
  const [placeSearchStage, setPlaceSearchStage] = React.useState(null);
  const [isSavingPlace, setIsSavingPlace] = React.useState(false);

  const searchPlacesWithProviders = async (cleanQuery, options = {}) => {
    const api = window.GATHER_APP_PLACE_SEARCH;
    if (!api || typeof api.searchPlaces !== 'function') return { provider: null, results: [] };
    const callerOnStage = typeof options.onStage === 'function' ? options.onStage : null;
    return api.searchPlaces(cleanQuery, {
      ...options,
      firebaseConfig,
      categoryMap: KAKAO_CATEGORY_GROUP_TO_PLACE_CATEGORY,
      onStage: stage => {
        if (callerOnStage) callerOnStage(stage);
        else setPlaceSearchStage(stage);
      }
    });
  };

  // Registered places for this date
  const registeredPlaces = React.useMemo(() => {
    return getCalendarPlaces(calendar).filter(p => doesPlaceMatchDate(p, dateStr)).slice().sort((a, b) => {
      const ao = Number.isFinite(Number(a.order)) ? Number(a.order) : Number.POSITIVE_INFINITY;
      const bo = Number.isFinite(Number(b.order)) ? Number(b.order) : Number.POSITIVE_INFINITY;
      return ao !== bo ? ao - bo : (a.createdAt || 0) - (b.createdAt || 0);
    });
  }, [calendar, dateStr]);
  // Which anniversary banners (keyed by ann.id) are expanded to show 기간/장소/설명/사진 detail.
  const [expandedAnnBannerIds, setExpandedAnnBannerIds] = React.useState(() => new Set());
  const toggleAnnBannerExpanded = (id) => setExpandedAnnBannerIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const [draggingPlaceId, setDraggingPlaceId] = React.useState('');
  const [dragOverPlaceId, setDragOverPlaceId] = React.useState('');
  const movePlace = async (sourceId, targetId) => {
    if (!onReorderPlaces || !sourceId || !targetId || sourceId === targetId) return false;
    const sourceIdx = registeredPlaces.findIndex(p => p.id === sourceId);
    const targetIdx = registeredPlaces.findIndex(p => p.id === targetId);
    if (sourceIdx < 0 || targetIdx < 0) return false;
    const next = [...registeredPlaces];
    const [moved] = next.splice(sourceIdx, 1);
    next.splice(targetIdx, 0, moved);
    const ok = await Promise.resolve(onReorderPlaces(dateStr, next.map(p => p.id)));
    return ok !== false;
  };

  // Places already registered on THIS calendar (any date, e.g. a place first visited weeks ago)
  // matching the current search text -- '장소 검색' below only queries Kakao/Google/Nominatim's
  // public business directories, which never contain a private/informal place someone only ever
  // hand-registered here (e.g. "서준네"). Surfacing these lets the user reuse that record (see
  // handleSelectExistingPlace) instead of typing it as a brand-new place with no visit history.
  const existingPlaceSuggestions = React.useMemo(() => {
    const trimmed = placeQuery.trim();
    if (selectedPlace && selectedPlace.name === trimmed) return [];
    if (trimmed.length < 2) return [];
    const q = trimmed.toLowerCase();
    const todayIds = new Set(registeredPlaces.map(p => p.id));
    return getCalendarPlaces(calendar)
      .filter(p => !todayIds.has(p.id))
      .filter(p => (p.name || '').toLowerCase().includes(q) || (p.alias || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [placeQuery, selectedPlace, calendar, registeredPlaces]);

  const duplicatePlace = React.useMemo(() => {
    if (!selectedPlace || selectedPlace.isExistingPlace || selectedPlace.mergeTargetId || selectedPlace.duplicateDismissed || editingLinkedPlaceId) return null;
    return getCalendarPlaces(calendar).find(place => arePlacesSameLocation(place, selectedPlace)) || null;
  }, [selectedPlace, calendar, editingLinkedPlaceId]);

  // Debounced live typing search
  React.useEffect(() => {
    const trimmed = placeQuery.trim();
    if (selectedPlace && selectedPlace.name === trimmed) return undefined;
    if (trimmed.length < 2) {
      // Invalidate any in-flight search so a late response cannot repopulate an empty query.
      placeSearchReqIdRef.current += 1;
      setPlaceResults([]);
      setIsPlaceLoading(false);
      setPlaceSearchStage(null);
      return undefined;
    }
    // Keep previous results visible until the newer request finishes (no flash-empty).
    const timer = setTimeout(() => { handlePlaceSearch(null, true); }, 380);
    return () => clearTimeout(timer);
  }, [placeQuery, selectedPlace]);

  React.useEffect(() => {
    setParticipantId('');
    setNote('');
    setIsSheetOpen(false);
    setIsSubmitting(false);

    setSelectedPlace(null);
    setPlaceMemo('');
    setIsPlaceMemoWrapped(false);
    setPlaceAlias('');
    setPlaceCategoryId(getPlaceCategories(calendar)[0]?.id || 'etc');
    setPlaceVisitStatus('visited');
    setEditingLinkedPlaceId(null);
    setPlaceQuery('');
    setIsPlaceCollapsed(true);
    setPlaceResults([]);
  }, [calendar?.id, dateStr]);

  const handlePlaceSearch = async (e, auto = false) => {
    if (e) e.preventDefault();
    const cleanQuery = placeQuery.trim();
    if (!cleanQuery) {
      if (!auto) showToast('검색할 주소나 업체명을 입력해 주세요.', 'error');
      return;
    }
    const reqId = ++placeSearchReqIdRef.current;
    const guardedOnStage = stage => {
      if (reqId === placeSearchReqIdRef.current) setPlaceSearchStage(stage);
    };
    setIsPlaceLoading(true);
    try {
      // Always try kakao-first first (same path as debounce) for snappy UX.
      // Manual 검색 additionally falls back to the full provider order only when kakao
      // returns zero hits -- never apply results from an superseded request.
      let { results: mapped } = await searchPlacesWithProviders(cleanQuery, { auto: true, onStage: guardedOnStage });
      if (reqId !== placeSearchReqIdRef.current) return;
      if ((!mapped || mapped.length === 0) && !auto) {
        ({ results: mapped } = await searchPlacesWithProviders(cleanQuery, { auto: false, onStage: guardedOnStage }));
        if (reqId !== placeSearchReqIdRef.current) return;
      }
      setPlaceResults(mapped || []);
      if ((mapped || []).length === 0 && !auto) {
        showToast('검색 결과가 없습니다.', 'info');
      }
    } catch (err) {
      if (reqId !== placeSearchReqIdRef.current) return;
      console.error('Place search error:', err);
      showToast('장소 검색 중 오류가 발생했습니다.', 'error');
    } finally {
      if (reqId === placeSearchReqIdRef.current) {
        setIsPlaceLoading(false);
        setPlaceSearchStage(null);
      }
    }
  };

  const handleSavePlaceClick = async () => {
    if (!onSavePlace) return;
    if (!selectedPlace) {
      showToast('추가할 장소를 선택해 주세요.', 'error');
      return;
    }
    setIsSavingPlace(true);
    try {
      const cleanName = sanitizeText(selectedPlace.name || '', 80);
      const cleanAddress = normalizePlaceAddressForSave(selectedPlace.address || '', selectedPlace.lat, selectedPlace.lng);
      // 장소 메모를 직접 입력하지 않고 저장하면, 이 날짜에 이미 적혀 있는 참석 메모("참석" 탭의
      // 일정 메모)를 "참여자 / 메모" 형식으로 대신 채워 넣는다 -- 09월09일처럼 참석 메모만 남기고
      // 장소는 빈 메모로 등록해버리면, 장소 히스토리만 봐서는 그 장소를 왜 갔는지 알 수 없었다.
      // 직접 입력한 메모가 있으면(cleanMemo) 그건 그대로 우선한다.
      const autoMemoFromAttendance = dateEntries
        .filter(e => e && e.note && e.note.trim() && e.participantId !== BULK_NO_PARTICIPANT_ID)
        .map(e => {
          const name = (activeParticipants.find(p => p.id === e.participantId) || {}).name || '참여자';
          return `${name} / ${e.note.trim()}`;
        })
        .join('\n');
      const cleanMemo = sanitizeText((placeMemo.trim() || autoMemoFromAttendance || ''), 2000);

      const newPlaceData = {
        id: editingLinkedPlaceId || undefined,
        name: cleanName,
        alias: sanitizeText(placeAlias || '', 80),
        address: cleanAddress,
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
        categoryId: placeCategoryId || selectedPlace.categoryId || 'etc',
        memo: cleanMemo,
        // This field always represents just THIS date's note (brand new place, an existing place
        // reused for another date, or an already-linked place being re-edited) -- memoOp:'upsert'
        // tells handleSavePlace (app-main.js) to merge it into the target place's per-date memo
        // stack instead of overwriting the whole memo with just this one note.
        memoOp: 'upsert',
        visitStatus: placeVisitStatus === 'planned' ? 'planned' : 'visited',
        visitDate: dateStr,
        // Not set while editing a place already linked to this date (editingLinkedPlaceId) --
        // only relevant when adding a NEW date entry, so handleSavePlace (app-main.js) can
        // recognize "the same Kakao/Google/Nominatim result, or the same already-registered
        // calendar place (see handleSelectExistingPlace), was picked again" and merge into that
        // record's multi-date memo instead of creating a duplicate place.
        sourcePlaceId: editingLinkedPlaceId ? '' : (selectedPlace.mergeTargetId || selectedPlace.id || '')
      };

      const placesBefore = snapshotPlaces();
      const ok = await Promise.resolve(onSavePlace(newPlaceData));
      if (ok === false) {
        showToast(editingLinkedPlaceId ? '장소 수정에 실패했습니다.' : '장소 추가에 실패했습니다.', 'error');
        return;
      }
      showUndoableToast(showToast, editingLinkedPlaceId ? '장소가 수정되었습니다.' : '장소가 추가되었습니다.', () => revertPlaceSave(placesBefore));
      setSelectedPlace(null);
      setPlaceMemo('');
      setIsPlaceMemoWrapped(false);
      setPlaceAlias('');
      setPlaceCategoryId(getPlaceCategories(calendar)[0]?.id || 'etc');
      setPlaceVisitStatus('visited');
      setEditingLinkedPlaceId(null);
      setPlaceQuery('');
      setHasInteracted(false);
      const resetPlaceCat = getPlaceCategories(calendar)[0]?.id || 'etc';
      snapshotFormBaseline({
        ...formBaselineRef.current,
        editingLinkedPlaceId: null,
        placeMemo: '',
        placeAlias: '',
        placeQuery: '',
        selectedPlaceKey: '',
        placeCategoryId: resetPlaceCat,
        placeVisitStatus: 'visited'
      });
    } catch (err) {
      console.error('Save place error:', err);
      showToast('장소 추가 실패', 'error');
    } finally {
      setIsSavingPlace(false);
    }
  };

  const handleSelectResult = (res) => {
    setSelectedPlace({ ...res, duplicateDismissed: false, mergeTargetId: '', isExistingPlace: false });
    setPlaceQuery(res.name);
    setPlaceResults([]);
  };

  // Prefills the place form for a place already linked to THIS date (card-click edit).
  // Scrolls to and focuses the 장소 메모 input after state settles so the user can edit immediately.
  const beginEditLinkedPlace = (place) => {
    if (!place) return;
    const sp = { name: place.name, address: place.address || '', lat: place.lat, lng: place.lng, categoryId: place.categoryId || 'etc' };
    // Prefill with ONLY this date's note, not the place's whole memo history -- this
    // field always represents a single date's entry, upserted back into the stack on
    // save (see handleSavePlaceClick's memoOp:'upsert').
    const dateNote = getPlaceMemoEntryForDate(place.memo || '', dateStr);
    const catId = place.categoryId || 'etc';
    const visit = place.visitStatus === 'planned' ? 'planned' : 'visited';
    setEditingLinkedPlaceId(place.id);
    setSelectedPlace(sp);
    setPlaceQuery(place.name || '');
    setPlaceAlias(place.alias || '');
    setPlaceMemo(dateNote);
    setIsPlaceMemoWrapped(false);
    setPlaceCategoryId(catId);
    setPlaceVisitStatus(visit);
    setPlaceResults([]);
    setHasInteracted(false);
    snapshotFormBaseline({
      ...formBaselineRef.current,
      editingLinkedPlaceId: place.id,
      placeMemo: dateNote,
      placeAlias: place.alias || '',
      placeQuery: place.name || '',
      selectedPlaceKey: String(sp.id || '') + '|' + String(sp.name || '') + '|' + String(sp.lat || '') + '|' + String(sp.lng || ''),
      placeCategoryId: catId,
      placeVisitStatus: visit
    });
    window.setTimeout(() => {
      const el = placeMemoTextareaRef.current;
      if (!el) return;
      try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
      try { el.focus(); } catch (_) {}
    }, 50);
  };

  // Reuses an already-registered calendar place picked from existingPlaceSuggestions above.
  // Deliberately does NOT set editingLinkedPlaceId (that's reserved for card-click edit of
  // a place already linked to THIS date) -- instead handleSavePlaceClick below carries this
  // place's own id through as sourcePlaceId, which handleSavePlace (app-main.js) recognizes and
  // merges into, appending this date onto the place's existing multi-date memo instead of
  // creating a duplicate place document.
  const handleSelectExistingPlace = (place) => {
    setSelectedPlace({
      id: place.id,
      name: place.name,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
      categoryId: place.categoryId,
      duplicateDismissed: true,
      isExistingPlace: true
    });
    setPlaceAlias(place.alias || '');
    setPlaceCategoryId(place.categoryId || getPlaceCategories(calendar)[0]?.id || 'etc');
    setPlaceQuery(place.name);
    setPlaceResults([]);
    // Leave blank rather than prefilling the place's existing memo -- this field now always holds
    // just THIS date's note, which handleSavePlaceClick below upserts into the place's per-date
    // memo stack (see app-main.js's handleSavePlace, memoOp:'upsert') without disturbing its other
    // dates' entries.
    setPlaceMemo('');
    setIsPlaceMemoWrapped(false);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!participantId) {
      showToast('참여자를 선택해 주세요.', 'error');
      return;
    }
    setIsSubmitting(true);
    const cleanNote = sanitizeText(note, 500);
    const attendanceBefore = snapshotAttendance(dateStr);
    const ok = await onSave(dateStr, participantId, cleanNote);
    setIsSubmitting(false);
    if (ok !== false) {
      const wasEdit = dateEntries.some(en => en.participantId === participantId);
      showUndoableToast(showToast, wasEdit ? '참석 정보가 수정되었습니다.' : '참석이 추가되었습니다.', () => revertAttendanceSave(dateStr, attendanceBefore));
      setParticipantId('');
      setNote('');
      setHasInteracted(false);
      snapshotFormBaseline({ ...formBaselineRef.current, participantId: '', note: '' });
    }
  };

  const handleEditClick = (entry) => {
    const pid = entry.participantId;
    const n = entry.note || '';
    setParticipantId(pid);
    setNote(n);
    setHasInteracted(false);
    snapshotFormBaseline({
      ...formBaselineRef.current,
      participantId: pid,
      note: n
    });
    if (noteInputRef.current) {
      // The attendance list this click came from typically sits well below the memo field in
      // the modal's own scroll, so a plain focus() can leave the just-loaded field off-screen --
      // scroll it into view first, then focus once that scroll settles.
      noteInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      noteInputRef.current.focus({ preventScroll: true });
    }
  };

  const handleDeleteClick = (entry) => {
    if (!onDelete) return;
    const part = entry.participantId === BULK_NO_PARTICIPANT_ID
      ? { id: BULK_NO_PARTICIPANT_ID, name: '참여자 없음', color: '#94A3B8' }
      : activeParticipants.find(p => p.id === entry.participantId);
    const nameLabel = part ? part.name : '참여자';
    const entrySnapshot = JSON.parse(JSON.stringify(entry));
    onRequestConfirm('참석 삭제', `"${nameLabel}"님의 참석 기록을 삭제하시겠습니까?`, async () => {
      setIsSubmitting(true);
      const ok = await onDelete(dateStr, entry.participantId);
      setIsSubmitting(false);
      if (ok !== false) {
        showToast('참석 기록이 삭제되었습니다.', 'delete', 5000, async () => {
          try {
            setIsSubmitting(true);
            const restored = await onSave(dateStr, entrySnapshot.participantId, entrySnapshot.note || '');
            setIsSubmitting(false);
            if (restored !== false) showToast('참석 삭제를 되돌렸습니다.', 'success', 3000);
            else showToast('참석 복원 실패', 'error', 4000);
          } catch (restoreErr) {
            setIsSubmitting(false);
            console.error('Attendance restore failed:', restoreErr);
            showToast('참석 복원 실패', 'error', 4000);
          }
        });
      }
      else showToast('삭제에 실패했습니다.', 'error');
    });
  };

    const holidayNames = React.useMemo(() => getHolidayNamesForDate(dateStr), [dateStr]);
  const holidayLabelText = holidayNames.length > 0 ? holidayNames.join('·') : '';
  const totalPartCount = activeParticipants.length || 0;
  const uniqueActiveParts = new Set(dateEntries.filter(e => e.participantId !== BULK_NO_PARTICIPANT_ID).map(e => e.participantId));
  const isAllAvailable = totalPartCount > 0 && uniqueActiveParts.size === totalPartCount;
  const isConfirmed = isDateConfirmedMeeting(calendar, dateStr);
  const confirmedMeetingEntry = getConfirmedMeetings(calendar).find(m => m.date === dateStr) || null;
  const getMessageImageEntries = __deps.getMessageImageEntries;
  const parseFlexibleDateTokens = __deps.parseFlexibleDateTokens || (text => {
    const found = new Set();
    const source = String(text || '');
    const add = (yearRaw, monthRaw, dayRaw) => {
      let year = Number(yearRaw); const month = Number(monthRaw); const day = Number(dayRaw);
      if (year < 100) year += 2000;
      if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day) || year < 2000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return;
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) found.add(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    };
    source.replace(/(?:^|[^\d])(\d{2,4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?=$|[^\d])/g, (_, y, m, d) => { add(y, m, d); return _; });
    source.replace(/(?:^|[^\d])(\d{4})(\d{2})(\d{2})(?=$|[^\d])/g, (_, y, m, d) => { add(y, m, d); return _; });
    source.replace(/(?:^|[^\d])(\d{2})(\d{2})(\d{2})(?=$|[^\d])/g, (_, y, m, d) => { add(y, m, d); return _; });
    return Array.from(found);
  });
  const dateStrToHashtag = __deps.dateStrToHashtag;

  // A 일정 사진's sourceMessageId can point at a chat message older than whatever's currently
  // paginated into `chatMessages` (that array only holds the live-loaded window here -- unlike
  // the Gallery page, this modal has no "load more" of its own to widen it), which made
  // resolveMeetingPhotoDisplay below silently fall back to the archival snapshot's stale tags
  // whenever that happened. Fetch any missing source messages directly by id (same lookup
  // Gallery's own tag-save path already uses) and fold them in below.
  const [fetchedSourceMessages, setFetchedSourceMessages] = React.useState({});
  const fetchedSourceIdsRef = React.useRef(new Set());
  // Declared early so source-message hydration can include REST-prefer local album photos.
  const [localAlbumPhotos, setLocalAlbumPhotos] = React.useState([]);
  const [indexedMeetingPhotos, setIndexedMeetingPhotos] = React.useState([]);

  // A DateModal deliberately keeps its own hydrated album cache: an old chat page may not hold
  // the source message for a meeting photo.  That cache must be updated when Lightbox confirms
  // a deletion; waiting for a future modal remount made a successfully deleted photo look as if
  // it had come straight back.  Compare stable album/source identities first and URLs only as a
  // legacy fallback (signed Storage URLs can gain a query string between reads).
  const removeDeletedMeetingPhotoFromLocalCaches = React.useCallback(deletedMeta => {
    if (!deletedMeta || typeof deletedMeta !== 'object') return;
    const deletedId = String(deletedMeta.photoId || '');
    const deletedSourceId = String(deletedMeta.sourceMessageId || deletedMeta.messageId || '');
    const rawDeletedIndex = Number.isInteger(deletedMeta.sourceImageIndex)
      ? deletedMeta.sourceImageIndex
      : (Number.isInteger(deletedMeta.imageIndex) ? deletedMeta.imageIndex : null);
    const deletedUrls = new Set(
      [deletedMeta.imageUrl, deletedMeta.thumbUrl, deletedMeta.full, deletedMeta.thumb]
        .filter(Boolean)
        .map(url => String(url).split('?')[0])
    );
    const matchesPhoto = photo => {
      if (!photo || typeof photo !== 'object') return false;
      if (deletedId && String(photo.id || '') === deletedId) return true;
      const sourceMatches = deletedSourceId && String(photo.sourceMessageId || photo.messageId || '') === deletedSourceId;
      const photoIndex = Number.isInteger(photo.sourceImageIndex)
        ? photo.sourceImageIndex
        : (Number.isInteger(photo.imageIndex) ? photo.imageIndex : null);
      if (sourceMatches && rawDeletedIndex != null && photoIndex === rawDeletedIndex) return true;
      if (deletedUrls.size === 0) return false;
      return [photo.imageUrl, photo.thumbUrl, photo.full, photo.thumb, photo.url]
        .filter(Boolean)
        .some(url => deletedUrls.has(String(url).split('?')[0]));
    };
    const stripFromSourceMessage = message => {
      if (!deletedSourceId || !message || String(message.id || '') !== deletedSourceId || rawDeletedIndex == null) return message;
      const urls = Array.isArray(message.imageUrls) ? message.imageUrls.slice() : (message.imageUrl ? [message.imageUrl] : []);
      const thumbs = Array.isArray(message.thumbUrls) ? message.thumbUrls.slice() : (message.thumbUrl ? [message.thumbUrl] : []);
      const tags = Array.isArray(message.imageTags) ? message.imageTags.slice() : [];
      if (rawDeletedIndex < 0 || rawDeletedIndex >= Math.max(urls.length, thumbs.length)) return message;
      const nextUrls = urls.filter((_, index) => index !== rawDeletedIndex);
      const nextThumbs = thumbs.filter((_, index) => index !== rawDeletedIndex);
      return {
        ...message,
        imageUrls: nextUrls,
        thumbUrls: nextThumbs,
        imageTags: tags.filter((_, index) => index !== rawDeletedIndex),
        imageUrl: nextUrls.find(Boolean) || nextThumbs.find(Boolean) || '',
        thumbUrl: nextThumbs.find(Boolean) || nextUrls.find(Boolean) || ''
      };
    };
    setLocalAlbumPhotos(previous => (previous || []).filter(photo => !matchesPhoto(photo)));
    setIndexedMeetingPhotos(previous => (previous || []).filter(photo => !matchesPhoto(photo)));
    setFetchedTaggedMessages(previous => (previous || []).map(stripFromSourceMessage));
    setFetchedSourceMessages(previous => Object.fromEntries(
      Object.entries(previous || {}).map(([id, message]) => [id, stripFromSourceMessage(message)])
    ));
  }, []);
  React.useEffect(() => {
    if (typeof onFindChatMessageById !== 'function') return;
    const loadedIds = new Set((chatMessages || []).map(m => m && m.id).filter(Boolean));
    const missingIds = Array.from(new Set(
      [
        ...(Array.isArray(localAlbumPhotos) ? localAlbumPhotos : []),
        ...(Array.isArray(confirmedMeetingEntry?.photos) ? confirmedMeetingEntry.photos : [])
      ]
        .map(p => p && p.sourceMessageId)
        .filter(id => id && !loadedIds.has(id) && !fetchedSourceIdsRef.current.has(id))
    ));
    if (missingIds.length === 0) return;
    missingIds.forEach(id => fetchedSourceIdsRef.current.add(id));
    let cancelled = false;
    Promise.all(missingIds.map(id => Promise.resolve(onFindChatMessageById(id)).then(msg => [id, msg]))).then(pairs => {
      if (cancelled) return;
      const found = pairs.filter(([, msg]) => msg);
      if (found.length === 0) return;
      setFetchedSourceMessages(prev => {
        const next = { ...prev };
        found.forEach(([id, msg]) => { next[id] = msg; });
        return next;
      });
    });
    return () => { cancelled = true; };
  }, [confirmedMeetingEntry, localAlbumPhotos, chatMessages, onFindChatMessageById]);
  const chatMessagesWithFetchedSources = React.useMemo(() => {
    const extra = Object.values(fetchedSourceMessages);
    return extra.length === 0 ? chatMessages : [...(chatMessages || []), ...extra];
  }, [chatMessages, fetchedSourceMessages]);
  // Upload source of the message an album reference points at: the loaded source message's own
  // uploadSource, else what its id says (chat_/gallery_/meeting_), else 'meeting' (no source
  // message at all -- a standalone 일정 photo).
  const resolveAlbumSourceUpload = (photo) => {
    const sourceId = photo?.sourceMessageId || photo?.messageId || '';
    if (!sourceId) return 'meeting';
    const sourceMessage = (chatMessagesWithFetchedSources || []).find(m => m && m.id === sourceId);
    if (sourceMessage) {
      const declared = String(sourceMessage.uploadSource || '').toLowerCase();
      return ['gallery', 'meeting', 'memo'].includes(declared) ? declared : 'chat';
    }
    return inferUploadSourceFromMessageId(sourceId) || 'meeting';
  };

  // Query the server by the date tag immediately. The date photo list must not depend on the
  // user opening Gallery or loading older chat pages first.
  const [fetchedTaggedMessages, setFetchedTaggedMessages] = React.useState([]);
  const [fetchedTaggedMemos, setFetchedTaggedMemos] = React.useState([]);
  // localAlbumPhotos/indexedMeetingPhotos state are declared above so a Lightbox deletion can
  // remove its stale snapshot before this tab recomputes its visible photo list.
  const fetchedDateTagRef = React.useRef('');
  React.useEffect(() => {
    const targetTag = typeof dateStrToHashtag === 'function' ? dateStrToHashtag(dateStr) : '';
    if (!targetTag || typeof onFetchDateTaggedMessages !== 'function' || fetchedDateTagRef.current === targetTag) return;
    fetchedDateTagRef.current = targetTag;
    let cancelled = false;
    let refreshInFlight = false;
    const refresh = () => {
      if (cancelled || refreshInFlight) return;
      refreshInFlight = true;
      Promise.resolve(onFetchDateTaggedMessages(targetTag)).then(messages => {
        if (!cancelled && Array.isArray(messages)) setFetchedTaggedMessages(messages);
      }).catch(err => console.warn('date-tagged meeting photo fetch failed:', err))
        .finally(() => { refreshInFlight = false; });
    };
    refresh();
    // A browser without the Firestore SDK has no onSnapshot channel. Keep an open date modal
    // fresh by rechecking only this date's tagged messages in that fallback case. This timer was
    // accidentally started even for normal SDK clients, so every open sheet issued a server tag
    // query every six seconds despite an active realtime channel.
    const refreshTimer = __fb() ? null : setInterval(refresh, 6000);
    return () => {
      cancelled = true;
      if (refreshTimer) clearInterval(refreshTimer);
    };
  }, [dateStr, dateStrToHashtag, onFetchDateTaggedMessages]);
  React.useEffect(() => {
    const targetTag = typeof dateStrToHashtag === 'function' ? dateStrToHashtag(dateStr) : '';
    if (!targetTag || typeof onFetchDateTaggedMemos !== 'function') return;
    let cancelled = false;
    Promise.resolve(onFetchDateTaggedMemos(targetTag)).then(items => {
      if (!cancelled && Array.isArray(items)) setFetchedTaggedMemos(items);
    }).catch(err => console.warn('date-tagged memo fetch failed:', err));
    return () => { cancelled = true; };
  // The App passes a small calendar-scoped callback inline. Depending on that function identity
  // would cancel a still-running server scan on every unrelated App render (badge/chat updates),
  // making the video briefly appear and then disappear. DateModal is remounted per calendar;
  // dateStr is the actual query key that should restart this effect.
  }, [dateStr, dateStrToHashtag]);
  React.useEffect(() => {
    if (!dateStr) return;
    let cancelled = false;
    setLocalAlbumPhotos([]);
    setIndexedMeetingPhotos([]);
    const countAlive = (photos) => (Array.isArray(photos) ? photos : []).filter(
      photo => photo && !isTombstone(photo) && (photo.imageUrl || photo.thumbUrl)
    ).length;
    const applyAlbum = (album) => {
      if (!album || typeof album !== 'object') return { photos: 0, index: 0 };
      const photos = Array.isArray(album.photos) ? album.photos : [];
      const indexPhotos = Array.isArray(album.indexPhotos) ? album.indexPhotos : [];
      setLocalAlbumPhotos(prev => (countAlive(photos) >= countAlive(prev) ? photos : prev));
      setIndexedMeetingPhotos(prev => (countAlive(indexPhotos) >= countAlive(prev) ? indexPhotos : prev));
      // Album payload may already include date-tag scans (handleFetchMeetingAlbum) so the
      // photo tab does not wait on a second round-trip or on view-scoped chat/memo windows.
      if (Array.isArray(album.taggedMessages)) setFetchedTaggedMessages(album.taggedMessages);
      if (Array.isArray(album.taggedMemos)) setFetchedTaggedMemos(album.taggedMemos);
      return { photos: countAlive(photos), index: countAlive(indexPhotos) };
    };
    const loadAlbum = async () => {
      if (typeof onFetchMeetingAlbum === 'function') {
        return Promise.resolve(onFetchMeetingAlbum(dateStr));
      }
      // Fallback: separate stable callbacks when the combined album prop is absent.
      const [indexPhotos, meetingPhotosFallback] = await Promise.all([
        typeof onFetchMeetingPhotoIndex === 'function'
          ? Promise.resolve(onFetchMeetingPhotoIndex(dateStr)).catch(err => {
            console.warn('meeting photo index fetch failed:', err);
            return [];
          })
          : Promise.resolve([]),
        Promise.resolve([])
      ]);
      return { photos: meetingPhotosFallback, indexPhotos: Array.isArray(indexPhotos) ? indexPhotos : [] };
    };
    const run = async (attempt) => {
      try {
        const album = await loadAlbum();
        if (cancelled) return;
        const counts = applyAlbum(album);
        // Retry 1–2 times over a few seconds when the album looks thin while the index (or a
        // later meeting read) still has room to grow — clear-site races can return early thin.
        const looksThin = counts.photos <= 1 || (counts.index > counts.photos);
        if (looksThin && attempt < 2) {
          const delayMs = attempt === 0 ? 1200 : 2400;
          await new Promise(resolve => setTimeout(resolve, delayMs));
          if (!cancelled) await run(attempt + 1);
        }
      } catch (err) {
        console.warn('DateModal meeting album fetch failed:', err);
        if (attempt < 2 && !cancelled) {
          const delayMs = attempt === 0 ? 1200 : 2400;
          await new Promise(resolve => setTimeout(resolve, delayMs));
          if (!cancelled) await run(attempt + 1);
        }
      }
    };
    run(0);
    return () => { cancelled = true; };
  // dateStr is the real query key; stable onFetchMeetingAlbum / index callbacks are preferred
  // but omitted as deps so an App re-render cannot cancel in-flight album enrichment.
  }, [dateStr]);

  // Full-load rule: when the 사진 tab is open, page older chat if album photos still point at
  // source messages outside the live window. Prefer onFindChatMessageById (above) for single
  // ids; this widens the window for any remaining tag matches that only live in older pages.
  const olderChatPagesRef = React.useRef(0);
  React.useEffect(() => { olderChatPagesRef.current = 0; }, [dateStr]);
  React.useEffect(() => {
    if (activeTab !== 'photo') return;
    if (!hasMoreOlderChat || loadingOlderChat || typeof onLoadOlderChat !== 'function') return;
    if (olderChatPagesRef.current >= 8) return;
    const loadedIds = new Set((chatMessagesWithFetchedSources || []).map(m => m && m.id).filter(Boolean));
    const albumPhotos = [
      ...(Array.isArray(localAlbumPhotos) ? localAlbumPhotos : []),
      ...(Array.isArray(confirmedMeetingEntry?.photos) ? confirmedMeetingEntry.photos : []),
      ...(Array.isArray(indexedMeetingPhotos) ? indexedMeetingPhotos : [])
    ];
    const missingSource = albumPhotos.some(p => p && p.sourceMessageId && !loadedIds.has(p.sourceMessageId));
    const thinTagged = (fetchedTaggedMessages || []).length === 0 && albumPhotos.length > 0;
    if (!missingSource && !thinTagged) return;
    olderChatPagesRef.current += 1;
    Promise.resolve(onLoadOlderChat()).catch(err => console.warn('DateModal older chat page failed:', err));
  }, [activeTab, hasMoreOlderChat, loadingOlderChat, onLoadOlderChat, localAlbumPhotos, confirmedMeetingEntry, indexedMeetingPhotos, chatMessagesWithFetchedSources, fetchedTaggedMessages]);

  const allMeetingPhotoMessages = React.useMemo(() => {
    const byId = new Map();
    [...(chatMessagesWithFetchedSources || []), ...(fetchedTaggedMessages || [])].forEach(msg => {
      if (msg?.id) byId.set(msg.id, msg);
    });
    return Array.from(byId.values());
  }, [chatMessagesWithFetchedSources, fetchedTaggedMessages]);

  const meetingPhotos = React.useMemo(() => {
    // An auto-linked 일정 사진 (sourceMessageId set) is only a reference/archival copy of a real
    // chat photo -- its own imageUrl/thumbUrl/tags fields are a snapshot from whenever it was
    // linked, and a later tag edit (e.g. from the Gallery page's Lightbox) writes to the SOURCE
    // MESSAGE, not back onto this snapshot (see handleSaveImageTags in app-main.js). Gallery
    // already resolves the live values via resolveMeetingPhotoDisplay before displaying; this tab
    // didn't, so the exact same photo could show different tags depending on which page you
    // opened it from. Resolving here keeps this tab's thumbnails and Lightbox in sync with it.
    const indexedPhotos = (indexedMeetingPhotos || []).map(photo => {
      const rawIndex = photo.sourceImageIndex;
      const sourceImageIndex = Number.isInteger(rawIndex)
        ? rawIndex
        : (Number.isFinite(Number(rawIndex)) ? Number(rawIndex) : null);
      const mediaKey = photo.mediaKey
        || (photo.sourceMessageId && sourceImageIndex != null
          ? `chat:${photo.sourceMessageId}:${sourceImageIndex}`
          : `meeting-index:${photo.id || photo.refKey || photo.imageUrl || photo.thumbUrl || ''}`);
      return {
        ...photo,
        imageUrl: photo.imageUrl || photo.thumbUrl,
        thumbUrl: photo.thumbUrl || photo.imageUrl,
        sourceMessageId: photo.sourceMessageId,
        sourceImageIndex,
        createdAt: photo.createdAt || 0,
        mediaKey,
        refKey: photo.refKey || `meeting-index:${photo.id}`
      };
    });
    // Local REST-prefer album first, then live confirmedMeetingEntry — never let a thin
    // in-memory entry hide richer server photos already fetched into localAlbumPhotos.
    const directPhotos = [
      ...indexedPhotos,
      ...(Array.isArray(localAlbumPhotos) ? localAlbumPhotos : []),
      ...(Array.isArray(confirmedMeetingEntry?.photos) ? confirmedMeetingEntry.photos : [])
    ]
      .filter(photo => photo && !isTombstone(photo) && (photo.imageUrl || photo.thumbUrl))
      .map((photo, photoIndex) => {
        const resolved = resolveMeetingPhotoDisplay(photo, chatMessagesWithFetchedSources) || {};
        const mediaKey = resolved.mediaKey
          || photo.mediaKey
          || (photo.sourceMessageId && Number.isInteger(photo.sourceImageIndex)
            ? `chat:${photo.sourceMessageId}:${photo.sourceImageIndex}`
            : `meeting:${dateStr}:${photo.id || `photo-${photoIndex}`}`);
        const refKey = resolved.refKey || photo.refKey || `meeting:${dateStr}:${photo.id || `photo-${photoIndex}`}`;
        return {
          ...photo,
          imageUrl: resolved.imageUrl || photo.imageUrl,
          thumbUrl: resolved.thumbUrl || photo.thumbUrl,
          tags: resolved.tags != null ? resolved.tags : photo.tags,
          assetKey: resolved.assetKey || photo.assetKey || mediaKey,
          mediaKey,
          refKey
        };
      })
      .filter((() => {
        const seenAssets = new Set();
        const seenUrlLessIds = new Set();
        return photo => {
          const assetKeys = getPhotoAssetKeys(photo);
          if (assetKeys.some(key => seenAssets.has(key))) return false;
          if (assetKeys.length > 0) {
            assetKeys.forEach(key => seenAssets.add(key));
            return true;
          }
          const fallback = photo.id || photo.refKey || photo.mediaKey || '';
          if (!fallback || seenUrlLessIds.has(fallback)) return false;
          seenUrlLessIds.add(fallback);
          return true;
        };
      })());

    const directKeys = new Set(directPhotos.flatMap(photo => {
      const assetKeys = getPhotoAssetKeys(photo);
      return assetKeys.length > 0 ? assetKeys : [photo.id || photo.refKey || photo.mediaKey];
    }).filter(Boolean));
    const targetTag = typeof dateStrToHashtag === 'function' ? dateStrToHashtag(dateStr) : (dateStr ? dateStr.replace(/-/g, '').slice(2) : '');

    const chatPhotos = [];
    allMeetingPhotoMessages.forEach(msg => {
      const getEntries = typeof getMessageImageEntries === 'function' ? getMessageImageEntries : null;
      const entries = getEntries ? getEntries(msg) : [];
      if (entries.length > 0) {
        entries.forEach((entry, idx) => {
          // entry.tags is already resolved by getMessageImageEntries via the asset-identity
          // map (imageTagMap), which survives deletion/reorder; msg.imageTags[idx] is a raw
          // positional array that can point at the wrong photo once entries shift. Never let
          // the positional value override the asset-resolved one.
          const tags = entry.tags || '';
          const parsedDates = typeof parseFlexibleDateTokens === 'function' ? parseFlexibleDateTokens(tags) : [];
          const matchesTag = (targetTag && tags.includes(targetTag)) || parsedDates.includes(dateStr);
          if (matchesTag) {
            const url = entry.full || entry.thumb || entry.imageUrl;
            const key = entry.mediaKey || entry.refKey || url;
            const assetKeys = getPhotoAssetKeys({ imageUrl: url, thumbUrl: entry.thumb || url });
            const alreadyIncluded = assetKeys.some(assetKey => directKeys.has(assetKey)) || directKeys.has(key);
            if (url && key && !alreadyIncluded) {
              directKeys.add(key);
              assetKeys.forEach(assetKey => directKeys.add(assetKey));
              chatPhotos.push({
                id: `chat_photo_${msg.id}_${idx}`,
                imageUrl: url,
                thumbUrl: entry.thumb || url,
                createdAt: msg.timestamp || 0,
                source: 'chat-tag',
                sourceMessageId: msg.id,
                // entry.imageIndex is the physical slot, not the forEach position -- entries
                // omits invalid URL slots, so once one is skipped every later entry's real
                // imageIndex is greater than its position here. Downstream lookups (e.g.
                // getMessageImageEntries(...).find(item => item.imageIndex === sourceImageIndex)
                // in app-chat-render.js) key off the physical slot, so passing the loop index
                // instead would resolve to the wrong photo.
                sourceImageIndex: entry.imageIndex,
                tags: tags,
                assetKey: entry.assetKey || entry.mediaKey || key,
                mediaKey: entry.mediaKey || key,
                refKey: entry.refKey || `chat:${msg.id}:${idx}`
              });
            }
          }
        });
      } else {
        const imageUrl = msg.imageUrl || msg.thumbUrl;
        const tags = (Array.isArray(msg.imageTags) ? msg.imageTags[0] : '') || msg.tags || '';
        const parsedDates = typeof parseFlexibleDateTokens === 'function' ? parseFlexibleDateTokens(tags) : [];
        const matchesTag = (targetTag && tags.includes(targetTag)) || parsedDates.includes(dateStr);
        const fallbackKey = `chat:${msg.id}:0`;
        const assetKeys = getPhotoAssetKeys({ imageUrl, thumbUrl: msg.thumbUrl || imageUrl });
        const alreadyIncluded = assetKeys.some(assetKey => directKeys.has(assetKey)) || directKeys.has(fallbackKey);
        if (imageUrl && matchesTag && !alreadyIncluded) {
          directKeys.add(fallbackKey);
          assetKeys.forEach(assetKey => directKeys.add(assetKey));
          chatPhotos.push({
            id: `chat_photo_${msg.id}_0`,
            imageUrl: imageUrl,
            thumbUrl: msg.thumbUrl || imageUrl,
            createdAt: msg.timestamp || 0,
            source: 'chat-tag',
            sourceMessageId: msg.id,
            sourceImageIndex: 0,
            tags: tags,
            assetKey: fallbackKey,
            mediaKey: fallbackKey,
            refKey: fallbackKey
          });
        }
      }
    });

    const memoPhotos = [];
    const targetDate = dateStr;
    const taggedMemoMap = new Map();
    [...(Array.isArray(memos) ? memos : []), ...fetchedTaggedMemos].forEach(memo => {
      if (memo?.id) taggedMemoMap.set(memo.id, memo);
    });
    taggedMemoMap.forEach(memo => {
      if (!memo || isTombstone(memo)) return;
      const tags = Array.isArray(memo.tags) ? memo.tags.join(' ') : String(memo.tags || '');
      const parsedDates = typeof parseFlexibleDateTokens === 'function' ? parseFlexibleDateTokens(tags) : [];
      if (!(parsedDates.includes(targetDate) || (targetTag && tags.includes(targetTag)))) return;
      // Memo link previews may be persisted separately from the body text (especially for
      // older memos). Include every supported URL field when resolving direct video media so
      // date-tagged memo videos are not silently omitted from the meeting photo tab.
      const memoDirectUrl = memo.linkPreview?.url || memo.url || memo.videoUrl || '';
      const asMsg = { id: memo.id, text: [memo.text || '', memoDirectUrl].filter(Boolean).join(' '), imageUrl: memo.imageUrl, imageUrls: memo.imageUrls, thumbUrl: memo.thumbUrl, thumbUrls: memo.thumbUrls };
      const imageEntries = typeof getMessageImageEntries === 'function' ? getMessageImageEntries(asMsg) : [];
      imageEntries.forEach((entry, idx) => {
        const full = entry.full || entry.thumb;
        const key = entry.mediaKey || entry.refKey || `memo:${memo.id}:${idx}`;
        const assetKeys = getPhotoAssetKeys({ imageUrl: full, thumbUrl: entry.thumb || full });
        const alreadyIncluded = assetKeys.some(assetKey => directKeys.has(assetKey)) || directKeys.has(key);
        if (full && !alreadyIncluded) {
          directKeys.add(key);
          assetKeys.forEach(assetKey => directKeys.add(assetKey));
          // entry.imageIndex is the physical slot (not the forEach position -- entries can
          // omit invalid URL slots), and downstream lookups key off the physical slot; see the
          // matching note on the chat-photo branch above.
          memoPhotos.push({ id: `memo_photo_${memo.id}_${idx}`, imageUrl: full, thumbUrl: entry.thumb || full, createdAt: memo.updatedAt || memo.createdAt || 0, source: 'memo-tag', sourceMemoId: memo.id, sourceImageIndex: entry.imageIndex, tags, assetKey: key, mediaKey: key, refKey: `memo:${memo.id}:${idx}` });
        }
      });
      const direct = typeof getMessageDirectMediaEntry === 'function' ? getMessageDirectMediaEntry(asMsg, { allowVideo: true }) : null;
      const directMediaUrl = extractFirstUrl(asMsg.text) || direct?.directMediaUrl || direct?.full || '';
      if (direct?.directMediaUrl && directMediaUrl && !directKeys.has(`memo:${memo.id}:video`)) {
        directKeys.add(`memo:${memo.id}:video`);
        memoPhotos.push({ id: `memo_video_${memo.id}`, directMediaUrl, imageUrl: '', thumbUrl: '', title: memo.title || '', linkPreview: memo.linkPreview || null, createdAt: memo.updatedAt || memo.createdAt || 0, source: 'memo-tag', sourceMemoId: memo.id, tags, mediaKey: `memo:${memo.id}:video`, refKey: `memo:${memo.id}:video` });
      }
    });
    return [...directPhotos, ...chatPhotos, ...memoPhotos].sort((a, b) => {
      const av = a.directMediaUrl ? 0 : 1;
      const bv = b.directMediaUrl ? 0 : 1;
      return av - bv || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [confirmedMeetingEntry, chatMessages, memos, fetchedTaggedMemos, allMeetingPhotoMessages, chatMessagesWithFetchedSources, indexedMeetingPhotos, localAlbumPhotos, dateStr]);
  const visibleMeetingPhotos = React.useMemo(
    () => meetingPhotos.filter(photo => {
      if (photo.directMediaUrl) return true;
      const key = photo.refKey || photo.mediaKey || photo.id || photo.imageUrl || photo.thumbUrl;
      if (key && brokenMeetingPhotoKeysRef.current.has(key)) return false;
      return !isBrokenMeetingPhotoValue(photo.imageUrl)
        && !isBrokenMeetingPhotoValue(photo.thumbUrl)
        && (isRenderableMeetingPhotoValue(photo.imageUrl) || isRenderableMeetingPhotoValue(photo.thumbUrl));
    }),
    [meetingPhotos, brokenMeetingPhotoRevision]
  );
  const _visibleMeetingVideos = visibleMeetingPhotos.filter(photo => photo.directMediaUrl);
  const visibleMeetingImages = visibleMeetingPhotos.filter(photo => !photo.directMediaUrl);
  // Memos tagged with this date are fetched independently of the memo-page window, then
  // merged with any already-loaded memos. Keep this list separate from photo extraction so the
  // dedicated 메모 tab can show the original text (and attached images) immediately.
  const dateTaggedMemos = React.useMemo(() => {
    const targetTag = typeof dateStrToHashtag === 'function' ? dateStrToHashtag(dateStr) : '';
    const byId = new Map();
    [...(Array.isArray(memos) ? memos : []), ...(Array.isArray(fetchedTaggedMemos) ? fetchedTaggedMemos : [])]
      .forEach(memo => {
        if (!memo?.id) return;
        const overridden = dateMemoOverrides[String(memo.id)];
        byId.set(String(memo.id), overridden ? { ...memo, ...overridden } : memo);
      });
    return Array.from(byId.values()).filter(memo => {
      if (!memo || memo._deleted || isTombstone(memo)) return false;
      const raw = [memo.tags, memo.text, memo.title, memo.note, memo.memo, memo.description, memo.content, memo.body]
        .flatMap(value => Array.isArray(value) ? value : [value]).filter(Boolean).join(' ');
      const parsedDates = typeof parseFlexibleDateTokens === 'function' ? parseFlexibleDateTokens(raw) : [];
      return (targetTag && raw.includes(targetTag)) || parsedDates.includes(dateStr);
    }).sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
  }, [memos, fetchedTaggedMemos, dateStr, dateStrToHashtag, dateMemoOverrides]);
  const handleBrokenMeetingPhoto = (photo, brokenInfo = {}) => {
    markBrokenMeetingPhoto(photo, brokenInfo);
  };
  const meetingPhotoInputRef = React.useRef(null);
  const [isSavingMeetingPhotos, setIsSavingMeetingPhotos] = React.useState(false);
  const hasClipboardImage = useClipboardHasImage(activeTab === 'photo');
  const [pastePreview, setPastePreview] = React.useState(null); // { files, previewUrls } | null
  React.useEffect(() => () => {
    // Safety net if the component unmounts (e.g. modal closed) while the preview is still open.
    if (pastePreview) pastePreview.previewUrls.forEach(url => { try { URL.revokeObjectURL(url); } catch (e) {} });
  }, [pastePreview]);
  const expenses = React.useMemo(
    () => (Array.isArray(confirmedMeetingEntry?.expenses) ? confirmedMeetingEntry.expenses : [])
      .filter(e => e && typeof e === 'object' && e.id && !isTombstone(e))
      .slice()
      .sort((a, b) => {
      const aOrder = Number.isFinite(Number(a.order)) ? Number(a.order) : Number.POSITIVE_INFINITY;
      const bOrder = Number.isFinite(Number(b.order)) ? Number(b.order) : Number.POSITIVE_INFINITY;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return (a.createdAt || 0) - (b.createdAt || 0);
    }),
    [confirmedMeetingEntry]
  );
  const [expenseLabelInput, setExpenseLabelInput] = React.useState('');
  const [expenseAmountInput, setExpenseAmountInput] = React.useState('');
  const [expenseCategoryInput, setExpenseCategoryInput] = React.useState(() => getExpenseCategories(calendar)[0]?.id || 'etc');
  // 지출자(payer): '' means 공금지출 (paid from the shared pool). A participant name means that
  // person personally fronted the amount -- the settlement card auto-derives who to reimburse
  // from this instead of the same line item having to be re-typed there by hand.
  const [expensePayerInput, setExpensePayerInput] = React.useState('');
  const expensePayerOptions = React.useMemo(() => [
    { value: '', label: '공금지출' },
    ...activeParticipants.map(p => ({ value: p.name, label: p.name, color: p.color }))
  ], [activeParticipants]);
  const [expenseIsIncome, setExpenseIsIncome] = React.useState(false);
  // 자비부담: this expense was paid entirely out of that participant's own pocket for
  // themselves, unlike 지출자(선결제) which fronts a *shared* cost pending reimbursement from
  // the group. A self-pay item keeps its price recorded for visibility but never touches 공금
  // (shared fund) or the split total -- see its exclusion in expenseTotal below,
  // calculateSettlementBalance in app-domain-helpers.js, and monthlyExpenses in
  // ui-event-modals.js's settlement-card editor.
  const [expenseIsSelfPay, setExpenseIsSelfPay] = React.useState(false);
  const [editingExpenseId, setEditingExpenseId] = React.useState(null);
  const [isSavingExpense, setIsSavingExpense] = React.useState(false);
  const [draggingExpenseId, setDraggingExpenseId] = React.useState('');
  const [dragOverExpenseId, setDragOverExpenseId] = React.useState('');
  const expensePointerSortRef = React.useRef({ sourceId: '', targetId: '', startX: 0, startY: 0, active: false });
  // 참석 명단 drag-to-reorder -- same pointer-sort pattern as the 정산 expense list above (see
  // beginExpensePointerSort/moveExpense), keyed by participantId instead of an expense id since
  // an availability entry's natural identity within one date is (date, participantId).
  const [draggingParticipantId, setDraggingParticipantId] = React.useState('');
  const [dragOverParticipantId, setDragOverParticipantId] = React.useState('');
  const [isReorderingAttendance, setIsReorderingAttendance] = React.useState(false);
  const attendancePointerSortRef = React.useRef({ sourceId: '', targetId: '', startX: 0, startY: 0, active: false });
  // Tapping a row in the (potentially long) expense list below edits it via the form up top --
  // but that form can be well off-screen by then, so the edit silently "does nothing" from the
  // user's point of view. Scroll the 지출 명목 field into view and focus it so the edit is
  // immediately visible.
  const expenseLabelFieldRef = React.useRef(null);
  const expenseAmountFieldRef = React.useRef(null);

  React.useEffect(() => {
    setExpenseLabelInput('');
    setExpenseAmountInput('');
    setExpenseCategoryInput(getExpenseCategories(calendar)[0]?.id || 'etc');
    setExpensePayerInput('');
    setExpenseIsIncome(false);
    setExpenseIsSelfPay(false);
    setEditingExpenseId(null);
    setDraggingExpenseId('');
    setDragOverExpenseId('');
    expensePointerSortRef.current = { sourceId: '', targetId: '', startX: 0, startY: 0, active: false };
    setIsSavingMeetingPhotos(false);
  }, [calendar?.id, dateStr]);

  const handleMeetingPhotoFiles = async event => {
    const files = Array.from(event.target.files || []);
    files.forEach(file => { try { file.intakeSource = 'clip'; } catch (_) {} });
    event.target.value = '';
    if (!files.length || typeof onAddMeetingPhotos !== 'function') return;
    setIsSavingMeetingPhotos(true);
    try {
      // onAddMeetingPhotos (handleAddMeetingPhotos in app-main.js) always shows its own toast on
      // both success and failure -- including a specific reason when there is one (e.g. the
      // calendar data size guard), not just a generic message -- so showing another toast here on
      // top of it would only ever overwrite that toast (showToast is single-slot) before the user
      // has a chance to read it. Only the case that function can't cover -- it throwing instead of
      // resolving, an actual bug rather than an expected failure -- gets a toast from here.
      await Promise.resolve(onAddMeetingPhotos(dateStr, files));
    } catch (err) {
      console.error('Meeting photo upload failed:', err);
      showToast('사진 추가 실패', 'error');
    } finally {
      setIsSavingMeetingPhotos(false);
    }
  };

  const handlePasteMeetingPhotos = async () => {
    if (typeof onAddMeetingPhotos !== 'function' || isSavingMeetingPhotos) return;
    try {
      const files = await readClipboardImageFiles(showToast);
      if (files && files.length > 0) {
        // Show what will be uploaded and let the user confirm instead of uploading immediately --
        // handleConfirmPasteMeetingPhotos does the actual upload once confirmed.
        setPastePreview({ files, previewUrls: files.map(f => URL.createObjectURL(f)) });
      }
    } catch (err) {
      console.error('Paste meeting photo failed:', err);
      showToast('사진 추가 실패', 'error');
    }
  };

  // previewUrls are revoked by the cleanup effect above once pastePreview changes (including
  // back to null here) -- no need to revoke them again in these two handlers.
  const handleCancelPastePreview = () => setPastePreview(null);
  const handleConfirmPastePreview = async () => {
    if (!pastePreview || typeof onAddMeetingPhotos !== 'function') return;
    const files = pastePreview.files;
    files.forEach(file => { try { file.intakeSource = 'paste'; } catch (_) {} });
    setPastePreview(null);
    setIsSavingMeetingPhotos(true);
    try {
      // See handleMeetingPhotoFiles above for why no toast is shown for the resolved result.
      await Promise.resolve(onAddMeetingPhotos(dateStr, files));
    } catch (err) {
      console.error('Paste meeting photo failed:', err);
      showToast('사진 추가 실패', 'error');
    } finally {
      setIsSavingMeetingPhotos(false);
    }
  };

  React.useEffect(() => {
    if (activeTab !== 'photo' || typeof onAddMeetingPhotos !== 'function') return;
    // Same preview/confirm gate as the 붙여넣기 button (handlePasteMeetingPhotos) -- this used to
    // upload straight from the paste event with no confirmation step, so a stray Ctrl+V (or an
    // image left on the clipboard from something unrelated) could add a photo the user never
    // meant to attach.
    const handlePaste = (e) => {
      const files = getImageFilesFromClipboardEvent(e);
      if (!files || !files.length) return;
      e.preventDefault();
      setPastePreview({ files, previewUrls: files.map(f => URL.createObjectURL(f)) });
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [activeTab, onAddMeetingPhotos]);

    // 자비부담(isSelfPay) expenses are personal, not shared -- they keep their price recorded on
  // the line item for visibility but never enter this shared total (nor 공금, nor anyone else's
  // settlement split; see calculateSettlementBalance in app-domain-helpers.js and the
  // 정산카드 editor's monthlyExpenses filter in ui-event-modals.js).
  const expenseTotal = expenses.reduce((sum, e) => sum + (e?.isSelfPay ? 0 : (Number(e?.amount) || 0)), 0);
  const expenseCategories = getExpenseCategories(calendar) || [];
  const getExpenseUrl = expense => {
    try {
      const labelStr = typeof expense?.label === 'string' ? expense.label : String(expense?.label || '');
      return sanitizeText(expense?.url || extractFirstUrl(labelStr) || '', 220);
    } catch (_) {
      return '';
    }
  };
  const getExpenseLabel = expense => {
    try {
      const raw = typeof expense?.label === 'string' ? expense.label : String(expense?.label || '');
      const url = getExpenseUrl(expense);
      return url ? raw.replace(url, '').trim() : raw;
    } catch (_) {
      return String(expense?.label || '');
    }
  };
  const handleExpenseItemClick = expense => {
    if (isSavingExpense) return;
    const eid = expense.id;
    const label = getExpenseLabel(expense);
    const isIncome = Number(expense.amount) < 0;
    const amountStr = Math.abs(Number(expense.amount)).toLocaleString();
    const cat = expense.categoryId || 'etc';
    const payer = expense.payerId || '';
    const selfPay = !!expense.isSelfPay;
    setEditingExpenseId(eid);
    setExpenseLabelInput(label);
    setExpenseIsIncome(isIncome);
    setExpenseAmountInput(amountStr);
    setExpenseCategoryInput(cat);
    setExpensePayerInput(payer);
    setExpenseIsSelfPay(selfPay);
    setHasInteracted(false);
    snapshotFormBaseline({
      ...formBaselineRef.current,
      editingExpenseId: eid,
      expenseLabelInput: label,
      expenseAmountInput: amountStr,
      expenseIsIncome: isIncome,
      expenseCategoryInput: cat,
      expensePayerInput: payer,
      expenseIsSelfPay: selfPay
    });
    requestAnimationFrame(() => {
      const field = expenseLabelFieldRef.current;
      if (!field) return;
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      field.querySelector('input')?.focus({ preventScroll: true });
    });
  };
  const handleSaveExpenseClick = async () => {
    if (!onSaveExpense) return;
    const label = expenseLabelInput.trim();
    if (!label) {
      showToast('내역을 입력해 주세요.', 'error');
      const M = window.LDSMotion || window.LdsMotion;   // §32-4 흔들어 알리기
      if (M && M.shake) M.shake(expenseLabelFieldRef.current || undefined);
      return;
    }
    const cleanAmount = Number(expenseAmountInput.replace(/[^0-9]/g, ''));
    if (!cleanAmount) {
      showToast('금액을 입력해 주세요.', 'error');
      const M = window.LDSMotion || window.LdsMotion;   // §32-4 흔들어 알리기
      if (M && M.shake) M.shake(expenseAmountFieldRef.current || undefined);
      return;
    }
    setIsSavingExpense(true);
    try {
      const finalAmount = expenseIsIncome ? -cleanAmount : cleanAmount;
      const expensesBefore = snapshotExpenses(dateStr);
      const ok = await onSaveExpense(dateStr, {
        id: editingExpenseId || undefined,
        label,
        amount: finalAmount,
        categoryId: expenseCategoryInput,
        payerId: expenseIsIncome ? '' : expensePayerInput,
        isSelfPay: expenseIsIncome ? false : expenseIsSelfPay
      });
      if (ok !== false) {
        showUndoableToast(showToast, editingExpenseId ? '정산 내역이 수정되었습니다.' : '정산 내역이 추가되었습니다.', () => revertExpenseSave(dateStr, expensesBefore));
        setEditingExpenseId(null);
        setExpenseLabelInput('');
        setExpenseAmountInput('');
        setExpenseIsIncome(false);
        setExpensePayerInput('');
        setExpenseIsSelfPay(false);
        setHasInteracted(false);
        const resetExpCat = getExpenseCategories(calendar)[0]?.id || 'etc';
        setExpenseCategoryInput(resetExpCat);
        snapshotFormBaseline({
          ...formBaselineRef.current,
          editingExpenseId: null,
          expenseLabelInput: '',
          expenseAmountInput: '',
          expenseIsIncome: false,
          expenseCategoryInput: resetExpCat,
          expensePayerInput: '',
          expenseIsSelfPay: false
        });
      }
    } catch (err) {
      console.error('Expense save failed:', err);
      showToast('정산 내역 저장에 실패했습니다. 연결되면 다시 시도해 주세요.', 'error', 6000);
    } finally {
      setIsSavingExpense(false);
    }
  };
  const handleDeleteExpenseClick = (e, expenseId) => {
    e.stopPropagation();
    if (!onDeleteExpense) return;
    const target = expenses.find(exp => exp.id === expenseId);
    const expenseSnapshot = JSON.parse(JSON.stringify(target || null));
    const rawLabel = String(target?.label || target?.url || '').trim();
    const shortLabel = rawLabel.length > 24 ? rawLabel.slice(0, 24) + '…' : rawLabel;
    const kind = Number(target?.amount) < 0 ? '수입' : '지출';
    const message = shortLabel
      ? `"${shortLabel}" ${kind} 내역을 삭제하시겠습니까?`
      : `이 ${kind} 내역을 삭제하시겠습니까?`;
    // Confirm once only — parent handler must not show another dialog.
    onRequestConfirm('정산 내역 삭제', message, async () => {
      setIsSavingExpense(true);
      try {
        const ok = await onDeleteExpense(dateStr, expenseId);
        if (ok === false) {
          showToast('삭제에 실패했습니다.', 'error');
          return;
        }
        showToast('정산 내역이 삭제되었습니다.', 'delete', 5000, async () => {
          setIsSavingExpense(true);
          try {
            const restored = await onSaveExpense(dateStr, {
              id: expenseSnapshot?.id || expenseId,
              label: expenseSnapshot?.label || expenseSnapshot?.url || '',
              amount: Number(expenseSnapshot?.amount) || 0,
              categoryId: expenseSnapshot?.categoryId || expenseCategoryInput,
              payerId: expenseSnapshot?.payerId || '',
              isSelfPay: !!expenseSnapshot?.isSelfPay
            });
            if (restored !== false) showToast('정산 삭제를 되돌렸습니다.', 'success', 3000);
            else showToast('정산 복원 실패', 'error', 4000);
          } catch (restoreErr) {
            console.error('Expense restore failed:', restoreErr);
            showToast('정산 복원 실패', 'error', 4000);
          } finally {
            setIsSavingExpense(false);
          }
        });
        if (editingExpenseId === expenseId) {
          setEditingExpenseId(null);
          setExpenseLabelInput('');
          setExpenseAmountInput('');
        }
      } catch (err) {
        console.error('Expense delete failed:', err);
        showToast('삭제에 실패했습니다. 연결되면 다시 시도해 주세요.', 'error', 6000);
      } finally {
        setIsSavingExpense(false);
      }
    });
  };
    const moveExpense = async (sourceId, targetId) => {
    if (!onReorderExpenses || !sourceId || !targetId || sourceId === targetId) return false;
    const sourceIdx = expenses.findIndex(e => e.id === sourceId);
    const targetIdx = expenses.findIndex(e => e.id === targetId);
    if (sourceIdx < 0 || targetIdx < 0) return false;
    const nextExpenses = [...expenses];
    const [moved] = nextExpenses.splice(sourceIdx, 1);
    nextExpenses.splice(targetIdx, 0, moved);
    const orderedIds = nextExpenses.map(exp => exp.id);
    const result = await Promise.resolve(onReorderExpenses(dateStr, orderedIds));
    return result !== false;
  };

  const expensesOrderRef = React.useRef(expenses);
  expensesOrderRef.current = expenses;
  const expenseDragHandlersRef = React.useRef({});

  // Safety net for the document-level pointermove/up/cancel listeners the settlement drag-reorder
  // below attaches directly (not via useEffect, since they need to live exactly as long as one
  // drag gesture) -- normally finish()/reset() (fired by pointerup/pointercancel) remove them, but
  // if DateModal closes mid-drag (an interrupted gesture that never delivers either event, or a
  // parent force-closing the modal), those listeners would otherwise never be removed and would
  // keep referencing this now-unmounted instance's closures for the rest of the page's life.
  React.useEffect(() => () => {
    const ref = expensePointerSortRef.current;
    const handlers = expenseDragHandlersRef.current;
    if (ref && ref.active && handlers) {
      document.removeEventListener('pointermove', handlers.onMove);
      document.removeEventListener('pointerup', handlers.onUp);
      document.removeEventListener('pointercancel', handlers.onCancel);
    }
  }, []);

  expenseDragHandlersRef.current.update = e => {
    const ref = expensePointerSortRef.current;
    if (!ref.active) return;
    if (e.cancelable) e.preventDefault();
    const deltaY = e.clientY - ref.startY;
    const row = document.querySelector(`.expense-sortable-row[data-expense-id="${ref.sourceId}"]`);
    if (row) {
      row.style.transform = `translateY(${deltaY}px) scale(1.02)`;
      row.style.pointerEvents = 'none';
    }
    // elementFromPoint 대신 각 행의 세로 영역으로 타겟 판정
    const rows = Array.from(document.querySelectorAll('.date-modal-settlement-list .expense-sortable-row'));
    let nextTargetId = '';
    for (const r of rows) {
      const id = r.getAttribute('data-expense-id');
      if (!id || id === ref.sourceId) continue;
      const rect = r.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        nextTargetId = id;
        break;
      }
    }
    if (nextTargetId !== ref.targetId) {
      if (ref.targetId) {
        const prev = document.querySelector(`.expense-sortable-row[data-expense-id="${ref.targetId}"]`);
        if (prev) prev.style.borderColor = 'var(--border-subtle)';
      }
      ref.targetId = nextTargetId;
      if (nextTargetId) {
        const next = document.querySelector(`.expense-sortable-row[data-expense-id="${nextTargetId}"]`);
        if (next) next.style.borderColor = 'var(--accent-primary)';
      }
      setDragOverExpenseId(nextTargetId || '');
    }
  };

  expenseDragHandlersRef.current.finish = async () => {
    const ref = expensePointerSortRef.current;
    if (!ref.active) return;
    const sourceId = ref.sourceId;
    const targetId = ref.targetId;
    document.removeEventListener('pointermove', expenseDragHandlersRef.current.onMove);
    document.removeEventListener('pointerup', expenseDragHandlersRef.current.onUp);
    document.removeEventListener('pointercancel', expenseDragHandlersRef.current.onCancel);
    ref.active = false;
    const row = document.querySelector(`.expense-sortable-row[data-expense-id="${sourceId}"]`);
    if (row) {
      row.style.zIndex = '';
      row.style.boxShadow = '';
      row.style.transform = '';
      row.style.transition = '';
      row.style.pointerEvents = '';
      row.style.opacity = '';
    }
    if (targetId) {
      const targetRow = document.querySelector(`.expense-sortable-row[data-expense-id="${targetId}"]`);
      if (targetRow) targetRow.style.borderColor = 'var(--border-subtle)';
    }
    setDraggingExpenseId('');
    setDragOverExpenseId('');
    expensePointerSortRef.current = { sourceId: '', targetId: '', startX: 0, startY: 0, active: false };
    if (sourceId && targetId && sourceId !== targetId) {
      setIsSavingExpense(true);
      try {
        const previousIds = expenses.map(exp => exp.id);
        const ok = await moveExpense(sourceId, targetId);
        if (ok === false) showToast('순서 변경에 실패했습니다.', 'error');
        else showUndoableToast(showToast, '순서가 변경되었습니다.', () => revertOrder('expenses', dateStr, previousIds));
      } finally {
        setIsSavingExpense(false);
      }
    }
  };

  expenseDragHandlersRef.current.reset = () => {
    const ref = expensePointerSortRef.current;
    document.removeEventListener('pointermove', expenseDragHandlersRef.current.onMove);
    document.removeEventListener('pointerup', expenseDragHandlersRef.current.onUp);
    document.removeEventListener('pointercancel', expenseDragHandlersRef.current.onCancel);
    const sourceId = ref.sourceId;
    const targetId = ref.targetId;
    ref.active = false;
    const row = document.querySelector(`.expense-sortable-row[data-expense-id="${sourceId}"]`);
    if (row) {
      row.style.zIndex = '';
      row.style.boxShadow = '';
      row.style.transform = '';
      row.style.transition = '';
      row.style.pointerEvents = '';
      row.style.opacity = '';
    }
    if (targetId) {
      const targetRow = document.querySelector(`.expense-sortable-row[data-expense-id="${targetId}"]`);
      if (targetRow) targetRow.style.borderColor = 'var(--border-subtle)';
    }
    setDraggingExpenseId('');
    setDragOverExpenseId('');
    expensePointerSortRef.current = { sourceId: '', targetId: '', startX: 0, startY: 0, active: false };
  };

  expenseDragHandlersRef.current.onMove = e => expenseDragHandlersRef.current.update(e);
  expenseDragHandlersRef.current.onUp = e => expenseDragHandlersRef.current.finish(e);
  expenseDragHandlersRef.current.onCancel = () => expenseDragHandlersRef.current.reset();

  const beginExpensePointerSort = (e, expenseId) => {
    if (isSavingExpense || expenses.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    const row = e.currentTarget.closest('.expense-sortable-row');
    if (!row) return;
    row.style.zIndex = '1000';
    row.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12)';
    row.style.transform = 'scale(1.02)';
    row.style.transition = 'none';
    row.style.pointerEvents = 'none';
    row.style.opacity = '0.92';
    expensePointerSortRef.current = {
      sourceId: expenseId, targetId: '', startX: e.clientX, startY: e.clientY, active: true, pointerId: e.pointerId
    };
    setDraggingExpenseId(expenseId);
    setDragOverExpenseId('');
    document.addEventListener('pointermove', expenseDragHandlersRef.current.onMove, { passive: false });
    document.addEventListener('pointerup', expenseDragHandlersRef.current.onUp);
    document.addEventListener('pointercancel', expenseDragHandlersRef.current.onCancel);
  };
  const resetExpensePointerSort = () => expenseDragHandlersRef.current.reset();

  const moveAttendee = async (sourceParticipantId, targetParticipantId) => {
    if (!onReorderAvailability || !sourceParticipantId || !targetParticipantId || sourceParticipantId === targetParticipantId) return false;
    const sourceIdx = dateEntries.findIndex(en => en.participantId === sourceParticipantId);
    const targetIdx = dateEntries.findIndex(en => en.participantId === targetParticipantId);
    if (sourceIdx < 0 || targetIdx < 0) return false;
    const nextEntries = [...dateEntries];
    const [moved] = nextEntries.splice(sourceIdx, 1);
    nextEntries.splice(targetIdx, 0, moved);
    const orderedParticipantIds = nextEntries.map(en => en.participantId);
    const result = await Promise.resolve(onReorderAvailability(dateStr, orderedParticipantIds));
    return result !== false;
  };

  const attendanceDragHandlersRef = React.useRef({});

  // Same interrupted-gesture safety net as the expense pointer-sort cleanup above -- if DateModal
  // closes mid-drag, finish()/reset() (fired by pointerup/pointercancel) never runs, so the
  // document-level listeners must be torn down here instead of being left attached forever.
  React.useEffect(() => () => {
    const ref = attendancePointerSortRef.current;
    const handlers = attendanceDragHandlersRef.current;
    if (ref && ref.active && handlers) {
      document.removeEventListener('pointermove', handlers.onMove);
      document.removeEventListener('pointerup', handlers.onUp);
      document.removeEventListener('pointercancel', handlers.onCancel);
    }
  }, []);

  attendanceDragHandlersRef.current.update = e => {
    const ref = attendancePointerSortRef.current;
    if (!ref.active) return;
    if (e.cancelable) e.preventDefault();
    const deltaY = e.clientY - ref.startY;
    const row = document.querySelector(`.attendance-sortable-row[data-participant-id="${ref.sourceId}"]`);
    if (row) {
      row.style.transform = `translateY(${deltaY}px) scale(1.02)`;
      row.style.pointerEvents = 'none';
    }
    const rows = Array.from(document.querySelectorAll('.date-modal-attendance-list .attendance-sortable-row'));
    let nextTargetId = '';
    for (const r of rows) {
      const id = r.getAttribute('data-participant-id');
      if (!id || id === ref.sourceId) continue;
      const rect = r.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        nextTargetId = id;
        break;
      }
    }
    if (nextTargetId !== ref.targetId) {
      if (ref.targetId) {
        const prev = document.querySelector(`.attendance-sortable-row[data-participant-id="${ref.targetId}"]`);
        if (prev) prev.style.borderColor = 'var(--border-subtle)';
      }
      ref.targetId = nextTargetId;
      if (nextTargetId) {
        const next = document.querySelector(`.attendance-sortable-row[data-participant-id="${nextTargetId}"]`);
        if (next) next.style.borderColor = 'var(--accent-primary)';
      }
      setDragOverParticipantId(nextTargetId || '');
    }
  };

  attendanceDragHandlersRef.current.finish = async () => {
    const ref = attendancePointerSortRef.current;
    if (!ref.active) return;
    const sourceId = ref.sourceId;
    const targetId = ref.targetId;
    document.removeEventListener('pointermove', attendanceDragHandlersRef.current.onMove);
    document.removeEventListener('pointerup', attendanceDragHandlersRef.current.onUp);
    document.removeEventListener('pointercancel', attendanceDragHandlersRef.current.onCancel);
    ref.active = false;
    const row = document.querySelector(`.attendance-sortable-row[data-participant-id="${sourceId}"]`);
    if (row) {
      row.style.zIndex = '';
      row.style.boxShadow = '';
      row.style.transform = '';
      row.style.transition = '';
      row.style.pointerEvents = '';
      row.style.opacity = '';
    }
    if (targetId) {
      const targetRow = document.querySelector(`.attendance-sortable-row[data-participant-id="${targetId}"]`);
      if (targetRow) targetRow.style.borderColor = 'var(--border-subtle)';
    }
    setDraggingParticipantId('');
    setDragOverParticipantId('');
    attendancePointerSortRef.current = { sourceId: '', targetId: '', startX: 0, startY: 0, active: false };
    if (sourceId && targetId && sourceId !== targetId) {
      setIsReorderingAttendance(true);
      try {
        const previousIds = dateEntries.map(entry => entry.participantId);
        const ok = await moveAttendee(sourceId, targetId);
        if (ok === false) showToast('순서 변경에 실패했습니다.', 'error');
        else showUndoableToast(showToast, '순서가 변경되었습니다.', () => revertOrder('attendance', dateStr, previousIds));
      } finally {
        setIsReorderingAttendance(false);
      }
    }
  };

  attendanceDragHandlersRef.current.reset = () => {
    const ref = attendancePointerSortRef.current;
    document.removeEventListener('pointermove', attendanceDragHandlersRef.current.onMove);
    document.removeEventListener('pointerup', attendanceDragHandlersRef.current.onUp);
    document.removeEventListener('pointercancel', attendanceDragHandlersRef.current.onCancel);
    const sourceId = ref.sourceId;
    const targetId = ref.targetId;
    ref.active = false;
    const row = document.querySelector(`.attendance-sortable-row[data-participant-id="${sourceId}"]`);
    if (row) {
      row.style.zIndex = '';
      row.style.boxShadow = '';
      row.style.transform = '';
      row.style.transition = '';
      row.style.pointerEvents = '';
      row.style.opacity = '';
    }
    if (targetId) {
      const targetRow = document.querySelector(`.attendance-sortable-row[data-participant-id="${targetId}"]`);
      if (targetRow) targetRow.style.borderColor = 'var(--border-subtle)';
    }
    setDraggingParticipantId('');
    setDragOverParticipantId('');
    attendancePointerSortRef.current = { sourceId: '', targetId: '', startX: 0, startY: 0, active: false };
  };

  attendanceDragHandlersRef.current.onMove = e => attendanceDragHandlersRef.current.update(e);
  attendanceDragHandlersRef.current.onUp = e => attendanceDragHandlersRef.current.finish(e);
  attendanceDragHandlersRef.current.onCancel = () => attendanceDragHandlersRef.current.reset();

  const beginAttendancePointerSort = (e, participantId) => {
    if (isReorderingAttendance || dateEntries.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    const row = e.currentTarget.closest('.attendance-sortable-row');
    if (!row) return;
    row.style.zIndex = '1000';
    row.style.boxShadow = '0 8px 20px rgba(0,0,0,0.12)';
    row.style.transform = 'scale(1.02)';
    row.style.transition = 'none';
    row.style.pointerEvents = 'none';
    row.style.opacity = '0.92';
    attendancePointerSortRef.current = {
      sourceId: participantId, targetId: '', startX: e.clientX, startY: e.clientY, active: true, pointerId: e.pointerId
    };
    setDraggingParticipantId(participantId);
    setDragOverParticipantId('');
    document.addEventListener('pointermove', attendanceDragHandlersRef.current.onMove, { passive: false });
    document.addEventListener('pointerup', attendanceDragHandlersRef.current.onUp);
    document.addEventListener('pointercancel', attendanceDragHandlersRef.current.onCancel);
  };

  // 장소 drag-to-reorder: the same pointer sort as 참석/정산 above. The handle used HTML5
  // drag-and-drop, which never starts from a touch screen and needs dataTransfer data in
  // Firefox/Safari, so the button did nothing for most people.
  const placePointerSortRef = React.useRef({ sourceId: '', targetId: '', startY: 0, active: false });
  const placeDragHandlersRef = React.useRef({});
  // The click that ends a drag lands on a row; it must not open that row's editor.
  const placeDragEndedAtRef = React.useRef(0);
  const placeRowOf = id => (id ? document.querySelector(`.date-modal-place-row[data-place-id="${String(id).replace(/"/g, '')}"]`) : null);
  const clearPlaceRowStyles = (sourceId, targetId) => {
    const row = placeRowOf(sourceId);
    if (row) ['zIndex', 'boxShadow', 'transform', 'transition', 'pointerEvents', 'opacity'].forEach(key => { row.style[key] = ''; });
    const target = placeRowOf(targetId);
    if (target) target.style.borderColor = '';
  };
  const stopPlaceListeners = () => {
    const h = placeDragHandlersRef.current;
    document.removeEventListener('pointermove', h.onMove);
    document.removeEventListener('pointerup', h.onUp);
    document.removeEventListener('pointercancel', h.onCancel);
  };
  React.useEffect(() => () => { if (placePointerSortRef.current.active) stopPlaceListeners(); }, []);
  placeDragHandlersRef.current.onMove = e => {
    const ref = placePointerSortRef.current;
    if (!ref.active) return;
    if (e.cancelable) e.preventDefault();
    const row = placeRowOf(ref.sourceId);
    if (row) row.style.transform = `translateY(${e.clientY - ref.startY}px) scale(1.02)`;
    let nextTargetId = '';
    for (const r of document.querySelectorAll('.date-modal-places-list .date-modal-place-row')) {
      const id = r.getAttribute('data-place-id');
      if (!id || id === ref.sourceId) continue;
      const rect = r.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) { nextTargetId = id; break; }
    }
    if (nextTargetId !== ref.targetId) {
      const prev = placeRowOf(ref.targetId);
      if (prev) prev.style.borderColor = '';
      ref.targetId = nextTargetId;
      const next = placeRowOf(nextTargetId);
      if (next) next.style.borderColor = 'var(--accent-primary)';
      setDragOverPlaceId(nextTargetId);
    }
  };
  placeDragHandlersRef.current.onUp = async () => {
    const ref = placePointerSortRef.current;
    if (!ref.active) return;
    const { sourceId, targetId } = ref;
    placeDragEndedAtRef.current = Date.now();
    stopPlaceListeners();
    clearPlaceRowStyles(sourceId, targetId);
    placePointerSortRef.current = { sourceId: '', targetId: '', startY: 0, active: false };
    setDraggingPlaceId('');
    setDragOverPlaceId('');
    if (sourceId && targetId && sourceId !== targetId) {
      const previousIds = registeredPlaces.map(place => place.id);
      const ok = await movePlace(sourceId, targetId);
      if (ok === false) showToast('장소 순서 변경에 실패했습니다.', 'error');
      else showUndoableToast(showToast, '장소 순서가 변경되었습니다.', () => revertOrder('places', dateStr, previousIds));
    }
  };
  placeDragHandlersRef.current.onCancel = () => {
    const { sourceId, targetId } = placePointerSortRef.current;
    stopPlaceListeners();
    clearPlaceRowStyles(sourceId, targetId);
    placePointerSortRef.current = { sourceId: '', targetId: '', startY: 0, active: false };
    setDraggingPlaceId('');
    setDragOverPlaceId('');
  };
  const beginPlacePointerSort = (e, placeId) => {
    if (registeredPlaces.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const row = e.currentTarget.closest('.date-modal-place-row');
    if (!row) return;
    Object.assign(row.style, { zIndex: '1000', boxShadow: '0 8px 20px rgba(0,0,0,0.12)', transform: 'scale(1.02)', transition: 'none', pointerEvents: 'none', opacity: '0.92' });
    placePointerSortRef.current = { sourceId: placeId, targetId: '', startY: e.clientY, active: true };
    setDraggingPlaceId(placeId);
    setDragOverPlaceId('');
    const h = placeDragHandlersRef.current;
    document.addEventListener('pointermove', h.onMove, { passive: false });
    document.addEventListener('pointerup', h.onUp);
    document.addEventListener('pointercancel', h.onCancel);
  };

  // Close-confirm only when form differs from last committed baseline.
  // Baseline: mount (real defaults), edit-load, successful save.
  const formBaselineRef = React.useRef(null);
  const placeKeyOf = (sp) => {
    if (!sp) return '';
    return String(sp.id || '') + '|' + String(sp.name || '') + '|' + String(sp.lat || '') + '|' + String(sp.lng || '');
  };
  const snapshotFormBaseline = React.useCallback((overrides = {}) => {
    formBaselineRef.current = {
      participantId: '',
      note: '',
      editingLinkedPlaceId: null,
      placeMemo: '',
      placeAlias: '',
      placeQuery: '',
      selectedPlaceKey: '',
      placeCategoryId: getPlaceCategories(calendar)[0]?.id || 'etc',
      placeVisitStatus: 'visited',
      editingExpenseId: null,
      expenseLabelInput: '',
      expenseAmountInput: '',
      expenseIsIncome: false,
      expenseCategoryInput: getExpenseCategories(calendar)[0]?.id || 'etc',
      ...overrides
    };
  }, [calendar]);
  React.useLayoutEffect(() => {
    snapshotFormBaseline({
      participantId: '',
      note: '',
      editingLinkedPlaceId: null,
      placeMemo: '',
      placeAlias: '',
      placeQuery: '',
      selectedPlaceKey: '',
      placeCategoryId: placeCategoryId || getPlaceCategories(calendar)[0]?.id || 'etc',
      placeVisitStatus: placeVisitStatus || 'visited',
      editingExpenseId: null,
      expenseLabelInput: '',
      expenseAmountInput: '',
      expenseIsIncome: false,
      expenseCategoryInput: expenseCategoryInput || getExpenseCategories(calendar)[0]?.id || 'etc'
    });
    // mount only
  }, []);
  const [, setHasInteracted] = React.useState(false);
  const markDirty = React.useCallback(() => setHasInteracted(true), []);
  const dateOverlayMouseDownTargetRef = React.useRef(null);
  const requestClose = () => {
    if (isSubmitting) return;
    const b = formBaselineRef.current;
    if (!b) {
      finishClose();
      return;
    }
    const dirty = (
      String(participantId || '') !== String(b.participantId || '') ||
      String(note || '') !== String(b.note || '') ||
      String(editingLinkedPlaceId || '') !== String(b.editingLinkedPlaceId || '') ||
      String(placeMemo || '') !== String(b.placeMemo || '') ||
      String(placeAlias || '') !== String(b.placeAlias || '') ||
      String(placeQuery || '') !== String(b.placeQuery || '') ||
      placeKeyOf(selectedPlace) !== String(b.selectedPlaceKey || '') ||
      String(placeCategoryId || '') !== String(b.placeCategoryId || '') ||
      String(placeVisitStatus || 'visited') !== String(b.placeVisitStatus || 'visited') ||
      String(editingExpenseId || '') !== String(b.editingExpenseId || '') ||
      String(expenseLabelInput || '') !== String(b.expenseLabelInput || '') ||
      String(expenseAmountInput || '') !== String(b.expenseAmountInput || '') ||
      !!expenseIsIncome !== !!b.expenseIsIncome ||
      String(expenseCategoryInput || '') !== String(b.expenseCategoryInput || '') ||
      String(expensePayerInput || '') !== String(b.expensePayerInput || '')
    );
    if (dirty && typeof onRequestConfirm === 'function') {
      onRequestConfirm('닫기 확인', '작업 중인 내용이 있습니다. 닫으시겠습니까?', () => finishClose());
      return;
    }
    finishClose();
  };

  const isBentoSheet = shellChrome === 'bento';
  const portalContent = /*#__PURE__*/React.createElement("div", {
    className: isBentoSheet ? "modal-overlay bp-sheet-backdrop bp-is-open lds-bd" : "modal-overlay lds-bd",
    onMouseDown: e => { dateOverlayMouseDownTargetRef.current = e.target; },
    onClick: e => {
      const mousedownTarget = dateOverlayMouseDownTargetRef.current;
      dateOverlayMouseDownTargetRef.current = null;
      if (e.target !== e.currentTarget) return;
      if (mousedownTarget && mousedownTarget !== e.currentTarget) return;
      requestClose();
    },
    style: { zIndex: 11000 }
  }, /*#__PURE__*/React.createElement(ResizableModalContainer, {
    className: isBentoSheet ? "modal-container bp-event-sheet bp-is-open" : "modal-container",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": `${dateStr} 일정 상세`,
    style: { maxWidth: '520px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' },
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-header",
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '14px 18px',
      borderBottom: '1px solid var(--border-subtle)',
      backgroundColor: 'var(--bg-card)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      // Date + holiday badge stay on one row (the badge used to drop to a second line at 320px).
      flexWrap: 'nowrap',
      whiteSpace: 'nowrap',
      minWidth: 0,
      flex: '1 1 auto',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement(DateTitle, {
    // Same "내일 26.10.03 (토) 개천절" title as the weather popup (date-title.js).
    dateStr,
    isConfirmed,
    isAllAvailable,
    holidayText: holidayLabelText,
    className: 'date-modal-title'
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      flexShrink: 0
    }
  }, onAddAnniversaryForDate && /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: isBentoSheet ? "bp-sheet-anniv-btn" : undefined,
    onClick: () => { if (!isSubmitting) onAddAnniversaryForDate(dateStr); },
    style: {
      background: 'none',
      border: '1px solid var(--border-subtle)',
      borderRadius: 'var(--radius-full)',
      color: 'var(--text-muted)',
      fontSize: 'var(--font-size-xs)',
      fontWeight: 700,
      cursor: 'pointer',
      padding: '5px 10px',
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      whiteSpace: 'nowrap',
      minHeight: 34,
      boxSizing: 'border-box'
    },
    title: "이 날짜로 기념일 등록",
    "aria-label": "이 날짜로 기념일 등록"
  }, /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    style: { flexShrink: 0 }
  }, /*#__PURE__*/React.createElement("path", { d: "M4 4h6v6h-6v-6" }), /*#__PURE__*/React.createElement("path", { d: "M14 4h6v6h-6v-6" }), /*#__PURE__*/React.createElement("path", { d: "M4 14h6v6h-6v-6" }), /*#__PURE__*/React.createElement("path", { d: "M14 17h6" }), /*#__PURE__*/React.createElement("path", { d: "M17 14v6" })), /*#__PURE__*/React.createElement("span", { className: "date-modal-anniv-btn-label" }, "기념일 등록")), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: isBentoSheet ? "bp-sheet-close modal-close-btn" : "modal-close-btn",
    onClick: () => {
      if (!isSubmitting) requestClose();
    },
    style: {
      background: 'none',
      border: 'none',
      color: 'var(--text-muted)',
      fontSize: '1.25rem',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '4px',
      width: '32px',
      height: '32px',
      boxSizing: 'border-box'
    },
    title: "닫기",
    "aria-label": "닫기"
  }, SmallXIcon ? /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }) : "✕"))), UnderlineTabs && /*#__PURE__*/React.createElement(UnderlineTabs, {
    ariaLabel: "일정 탭",
    variant: "flush",
    activeColor: "var(--brand, #7C2FE5)",
    value: activeTab,
    onChange: (id) => setActiveTab(id),
    style: { backgroundColor: 'var(--bg-card)', width: '100%', borderBottom: '1px solid var(--border-subtle)' },
    options: [
      { value: 'participant', label: '참석', badge: dateEntries.length, badgeMode: 'dot' },
      { value: 'meeting', label: '장소', badge: registeredPlaces.length, badgeMode: 'dot' },
      { value: 'settlement', label: '정산', badge: expenses.length, badgeMode: 'dot' },
      { value: 'photo', label: '사진', badge: visibleMeetingImages.length, badgeMode: 'dot' },
      { value: 'memo', label: '메모', badge: dateTaggedMemos.length, badgeMode: 'dot' }
    ]
  }), /*#__PURE__*/React.createElement("form", {
    style: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0, overflow: 'hidden' },
    onSubmit: e => {
      e.preventDefault();
      if (activeTab === 'participant') handleSubmit(e);
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-body",
    style: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '16px' }
  },

    /* TAB CONTENTS */

    /* Tab 1 Content: 참여자 */
    activeTab === 'participant' && /*#__PURE__*/React.createElement(React.Fragment, null,
      /* Anniversaries banner list inside DateModal body */
      dateAnns.length > 0 && /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', flexDirection: 'column', gap: '6px' }
      }, dateAnns.map((ann, aIdx) => {
        const displayColor = getAnniversaryDisplayColor(ann, calendar);
        const bannerKey = ann.id || aIdx;
        const isExpanded = expandedAnnBannerIds.has(bannerKey);
        const cultureLink = (ann.cultureSourceLink && String(ann.cultureSourceLink).trim()) || '';
        const hasDetail = !!(hasRealAnnPlace(ann) || ann.description || getAnnBannerDateDisplay(ann) || cultureLink || (ann.memo && String(ann.memo).trim()));
        const photos = getAnnBannerPhotos(ann);
        const listIdx = Array.isArray(effectiveAnniversaries) ? effectiveAnniversaries.findIndex(a => a && a.id === ann.id) : -1;
        const anniversaryIndex = listIdx >= 0 ? listIdx + 1 : (aIdx + 1);
        const openAnniversaryLightbox = (startIndex) => {
          if (typeof setActiveLightbox !== 'function' || photos.length === 0) return;
          setActiveLightbox({
            urls: photos.map(p => p.url || p.thumbUrl),
            index: startIndex || 0,
            meta: photos.map((p, idx) => ({
              source: 'anniversary',
              anniversaryId: ann.id,
              anniversaryIndex,
              imageIndex: idx,
              timestamp: ann.updatedAt || ann.createdAt || Date.now(),
              tags: p.tags || '',
              photoId: p.id || `${ann.id || 'ann'}_${idx}`,
              thumb: p.thumbUrl || p.url || ''
            }))
          });
        };
        const dateDisplay = getAnnBannerDateDisplay(ann);
        // 컨텐츠(지역축제/문화행사/스포츠)에서 등록한 기념일은 원본 카드로 바로 이동할 수 있게
        // 제목을 누르면 해당 탭을 열고 그 항목 상세를 자동으로 펼친다. cultureSourceId가 있으면
        // 포털에서 등록한 항목(또는 그 항목이 이후 피드에서 빠져 컨텐츠 페이지가 자체 복원해
        // 보여주는 카드)이고, 없어도 category가 festival/event/sports면 기념일 등록으로 직접
        // 만든 항목(HistoryView의 selfAuthoredCultureItems가 이 기념일 자신의 id로 카드를 만듦)
        // 이라 마찬가지로 이동 대상이 있다 -- 그 외(생일 등 일반 기념일)만 이동 대상이 없다.
        const CULTURE_ANNIVERSARY_CATEGORIES = ['festival', 'event', 'sports', 'movie'];
        const canFocusCultureSource = !!(
          typeof onFocusCultureSource === 'function' &&
          (ann.cultureSourceId || CULTURE_ANNIVERSARY_CATEGORIES.includes(ann.category))
        );
        const titleRow = /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          renderAnniversaryIcon(ann, 14), " ",
          /*#__PURE__*/React.createElement("span", {
            style: {
              flex: 1, minWidth: 0, fontSize: 'var(--font-size-lg)', fontWeight: 800,
              cursor: canFocusCultureSource ? 'pointer' : undefined,
              textDecoration: canFocusCultureSource ? 'underline' : undefined,
              textUnderlineOffset: canFocusCultureSource ? '2px' : undefined
            },
            onClick: canFocusCultureSource ? (e) => { e.stopPropagation(); onFocusCultureSource(ann); } : undefined
          }, ann.title),
          onEditAnniversary && /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: e => { e.stopPropagation(); onEditAnniversary(ann); },
            "aria-label": "기념일 편집",
            title: "기념일 편집",
            style: { background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: '2px', display: 'flex', alignItems: 'center', flexShrink: 0, opacity: 0.9 }
          }, PencilIcon ? /*#__PURE__*/React.createElement(PencilIcon, { size: 14 }) : null),
          hasDetail && /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: e => { e.stopPropagation(); toggleAnnBannerExpanded(bannerKey); },
            "aria-label": isExpanded ? "기념일 상세 접기" : "기념일 상세 펼치기",
            title: "메모",
            style: { background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: '2px', display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }
          },
            // 화살표만 있으면 이게 메모를 열고 닫는 토글이라는 걸 알기 어려웠음 -- 컨텐츠 카드의
            // 캘린더 연동/메모 줄과 같은 패턴으로 화살표 왼쪽에 라벨을 붙인다.
            /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', fontWeight: 500 } }, "메모"),
            /*#__PURE__*/React.createElement("svg", {
              width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
              strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round"
            }, isExpanded
              ? /*#__PURE__*/React.createElement("path", { d: "M18 15l-6-6-6 6" })
              : /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6 6-6" })
            )
          )
        );
        const placeBlock = hasRealAnnPlace(ann) ? (() => {
          const mapUrl = getAnnBannerKakaoMapLinkUrl(ann.place);
          const placeName = ann.place.alias || ann.place.name || '';
          const placeAddress = getDisplayPlaceAddress(ann.place) || '';
          const nameEl = mapUrl
            ? /*#__PURE__*/React.createElement("a", {
                href: mapUrl, target: "_blank", rel: "noreferrer",
                onClick: e => e.stopPropagation(),
                style: { color: 'inherit', textDecoration: 'none', fontWeight: 700 }
              }, placeName)
            : /*#__PURE__*/React.createElement("span", { style: { fontWeight: 700 } }, placeName);
          return /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'flex-start', gap: '4px' } },
            MapPinIcon && /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', marginTop: '2px', flexShrink: 0 } },
              /*#__PURE__*/React.createElement(MapPinIcon, { size: 14 })
            ),
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 } },
              nameEl,
              placeAddress ? /*#__PURE__*/React.createElement("span", { style: { color: 'rgba(255,255,255,0.85)', fontWeight: 500 } }, placeAddress) : null
            )
          );
        })() : null;

        if (!isExpanded) {
          return /*#__PURE__*/React.createElement("div", {
            key: bannerKey,
            style: {
              display: 'flex', flexDirection: 'column', gap: '8px',
              justifyContent: 'center',
              boxSizing: 'border-box',
              height: '40px',
              minHeight: '40px',
              padding: '0 14px',
              backgroundColor: `${displayColor}12`,
              color: displayColor,
              border: `1px solid ${displayColor}30`,
              borderLeft: `4px solid ${displayColor}`,
              borderRadius: 'var(--radius-md)',
              fontSize: 'var(--font-size-md)',
              fontWeight: 'bold'
            }
          }, titleRow);
        }

        // Expanded: two-tone — solid color header (title/date/place/thumb/chevron) + cream body (description)
        return /*#__PURE__*/React.createElement("div", {
          key: bannerKey,
          style: {
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderRadius: 'var(--radius-md)',
            border: 'none',
            height: 'auto',
            padding: 0,
            background: 'transparent',
            gap: 0
          }
        },
          /*#__PURE__*/React.createElement("div", {
            onClick: hasDetail ? () => toggleAnnBannerExpanded(bannerKey) : undefined,
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              padding: '10px 12px',
              backgroundColor: displayColor,
              color: '#fff',
              // 제목은 titleRow 안에서 별도로 더 크고 굵게 설정되므로, 여기 기본값은 날짜/장소가
              // 상속받을 더 작고 옅은 값으로 낮춰 제목과의 부모-자식 위계를 준다.
              fontSize: 'var(--font-size-sm)',
              fontWeight: 500,
              cursor: hasDetail ? 'pointer' : 'default'
            }
          },
            titleRow,
            dateDisplay && /*#__PURE__*/React.createElement("div", { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 500, fontSize: 'var(--font-size-sm)' } },
              CalendarIcon && /*#__PURE__*/React.createElement(CalendarIcon, { size: 14 }),
              /*#__PURE__*/React.createElement("span", null, dateDisplay)
            ),
            placeBlock
          ),
          (() => {
            // 원본 설명이 줄바꿈 없이 문장이 죽 이어 붙어 오는 경우가 많아, 이미 줄바꿈이 있으면
            // 그대로 두고 없을 때만 문장 끝(.!?) 뒤 공백을 줄바꿈으로 바꿔 가독성을 높인다.
            // "2026.09.11"처럼 공백 없이 붙은 숫자 점은 매치되지 않는다.
            const rawDescText = (ann.description && String(ann.description)) || '';
            const descText = rawDescText && !/\n/.test(rawDescText) ? rawDescText.replace(/([.!?])\s+/g, '$1\n') : rawDescText;
            const linkAlreadyInDesc = !!(cultureLink && descText.includes(cultureLink));
            const showLink = !!(cultureLink && !linkAlreadyInDesc);
            if (!descText && !showLink) return null;
            return /*#__PURE__*/React.createElement("div", {
              style: {
                backgroundColor: `color-mix(in srgb, ${displayColor} 12%, white)`,
                color: 'var(--text-main)',
                padding: '10px 12px',
                fontWeight: 500,
                fontSize: 'var(--font-size-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                // 원본 설명에 있던 줄바꿈을 그대로 살려서(기본 white-space:normal은 \n을 공백으로
                // 접어버려 여러 문단이 한 줄처럼 붙어 보였음) 문단 구분이 보이도록 한다.
                whiteSpace: 'pre-line'
              }
            },
              descText ? renderTextWithUrlBadge(descText) : null,
              showLink ? (UrlCapsuleBadge
                ? /*#__PURE__*/React.createElement(UrlCapsuleBadge, { url: cultureLink })
                : renderTextWithUrlBadge(cultureLink)) : null
            );
          })(),
          // Culture-backdrop / 컨텐츠 "메모" saves onto anniversary.memo so the same note
          // (e.g. "티켓 17,000원") stays visible here when the day card is opened.
          !!(ann.memo && String(ann.memo).trim()) && /*#__PURE__*/React.createElement("div", {
            style: {
              backgroundColor: `color-mix(in srgb, ${displayColor} 12%, white)`,
              color: 'var(--text-main)',
              padding: '10px 12px',
              fontWeight: 500,
              fontSize: 'var(--font-size-sm)',
              whiteSpace: 'pre-line'
            }
          },
            /*#__PURE__*/React.createElement("div", {
              style: {
                display: 'inline-block', maxWidth: '100%', boxSizing: 'border-box',
                padding: '8px 10px', borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                wordBreak: 'break-word'
              }
            }, renderTextWithUrlBadge(String(ann.memo).trim()))
          ),
          // 첨부된 사진 전부를 카드 하단에 썸네일로 보여준다 -- 예전엔 titleRow 안에 photos[0]
          // 하나만 (폴딩 화살표 왼쪽에) 보여줘서 2장 이상 첨부해도 나머지는 확인할 방법이 없었음.
          photos.length > 0 && /*#__PURE__*/React.createElement("div", {
            style: {
              display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '10px 12px',
              backgroundColor: `color-mix(in srgb, ${displayColor} 12%, white)`
            }
          }, photos.map((p, pIdx) => {
            // Same key the lightbox files this photo's comments under: the canonical asset key of
            // the URL openAnniversaryLightbox passes (the old `anniversary:<photoId>` key is only a
            // read fallback for a thread whose owner could not be decided).
            const photoIdForKey = p.id || `${ann.id || 'ann'}_${pIdx}`;
            const photoUrlForKey = p.url || p.thumbUrl || '';
            const assetKeyForCount = getPhotoAssetCommentKey({ imageUrl: photoUrlForKey, full: photoUrlForKey, thumb: p.thumbUrl || p.url || '' }) || '';
            const commentCount = (assetKeyForCount && photoCommentCounts[assetKeyForCount]) || photoCommentCounts[`anniversary:${photoIdForKey}`] || 0;
            return /*#__PURE__*/React.createElement("div", {
              key: p.id || `${bannerKey}_photo_${pIdx}`,
              className: commentCount > 0 ? 'gallery-comment-heartbeat' : undefined,
              style: {
                position: 'relative', flexShrink: 0,
                animationDelay: commentCount > 0 ? `${(pIdx % 8) * 90}ms` : undefined
              }
            },
              /*#__PURE__*/React.createElement(PhotoAssetThumb, {
                photo: {
                  full: p.url || p.imageUrl || p.full || '',
                  thumb: p.thumbUrl || p.thumb || p.url || p.imageUrl || '',
                  imageUrl: p.url || p.imageUrl || '',
                  thumbUrl: p.thumbUrl || p.thumb || '',
                  assetKey: p.assetKey,
                  tags: p.tags
                },
                alt: "기념일 사진",
                onClick: e => {
                  e.stopPropagation();
                  openAnniversaryLightbox(pIdx);
                },
                style: {
                  width: '56px', height: '56px', borderRadius: 'var(--radius-sm)', objectFit: 'cover',
                  cursor: 'pointer'
                }
              }),
              PhotoCommentCountBadge && /*#__PURE__*/React.createElement(PhotoCommentCountBadge, { count: commentCount })
            );
          }))
        );
      })),

      !adminMode && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        /* Participant Picker Button */
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' }
          }, "참여자 선택"),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "form-select",
            style: {
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              textAlign: 'left',
              background: 'var(--bg-card)',
              cursor: isSubmitting ? 'default' : 'pointer'
            },
            disabled: isSubmitting,
            onClick: () => {
              if (!isSubmitting) { setIsSheetOpen(true); }
            }
          },
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, overflow: 'hidden' } },
              participantId && /*#__PURE__*/React.createElement("span", {
                className: "form-select-color-indicator",
                style: { backgroundColor: selectedPartColor }
              }),
              /*#__PURE__*/React.createElement("span", {
                style: {
                  fontWeight: 700,
                  color: participantId ? 'var(--text-main)' : 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }
              }, participantId ? selectedPartName : '참여할 이름을 골라주세요')
            ),
            /*#__PURE__*/React.createElement("svg", {
              xmlns: "http://www.w3.org/2000/svg",
              width: "18",
              height: "18",
              viewBox: "0 0 24 24",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: "2",
              strokeLinecap: "round",
              strokeLinejoin: "round",
              className: "form-select-chevron",
              "aria-hidden": "true"
            }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))
          )
        ),
        /* Note Input Field */
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' }
          }, "메모 입력 (선택)"),
          /*#__PURE__*/React.createElement("div", { className: "date-modal-field-with-actions", style: { display: 'flex', gap: '8px' } },
            /*#__PURE__*/React.createElement("input", {
              ref: noteInputRef,
              type: "text",
              className: "form-input",
              style: { flex: 1 },
              placeholder: "메모 (최대 500자)",
              maxLength: 500,
              value: note,
              disabled: isSubmitting,
              onChange: e => { markDirty(); setNote(e.target.value); },
              onFocus: e => {
                const row = e?.currentTarget?.closest?.('.date-modal-field-with-actions');
                if (!row) return;
                const reveal = () => {
                  try { row.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {
                    try { row.scrollIntoView(true); } catch (__) {}
                  }
                };
                reveal();
                setTimeout(reveal, 50);
                setTimeout(reveal, 320);
              }
            }),
            /*#__PURE__*/React.createElement("div", { className: "date-modal-field-actions" },
              /*#__PURE__*/React.createElement(FormAddEditActionButtons, {
                isEditing: !!participantId && dateEntries.some(en => en.participantId === participantId),
                isSaving: isSubmitting,
                onCancel: () => {
                  setParticipantId('');
                  setNote('');
                  setHasInteracted(false);
                  snapshotFormBaseline({ ...formBaselineRef.current, participantId: '', note: '' });
                },
                onSubmit: handleSubmit
              })
            )
          )
        )
      ),

      /* Attendees list */
      dateEntries.length > 0 && /*#__PURE__*/React.createElement("div", {
        style: { marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '6px' }
      },
        /*#__PURE__*/React.createElement("label", {
          style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '2px' }
        }, `참석 명단 (${dateEntries.length}명 가능)`),
        /* List */
        /*#__PURE__*/React.createElement(ResizableListSection, {
          initialHeight: 'auto',
          minHeight: 72,
          maxHeight: 500,
          listClassName: "date-modal-attendance-list",
          listStyle: {
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '8px',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md) var(--radius-md) 0 0'
          },
          handleTitle: '드래그하여 참석자 목록 높이 조절',
          handleAriaLabel: '참석자 목록 높이 조절'
        }, dateEntries.map((entry, entryIndex) => {
          const part = entry.participantId === BULK_NO_PARTICIPANT_ID
            ? { id: BULK_NO_PARTICIPANT_ID, name: '참여자 없음', color: '#94A3B8' }
            : activeParticipants.find(p => p.id === entry.participantId);
          if (!part) return null;
          const canReorder = !adminMode && dateEntries.length > 1 && entry.participantId !== BULK_NO_PARTICIPANT_ID;
          // The reserved right-hand gap only needs to clear the absolutely-positioned drag/delete
          // icons near the row's top-right corner, not the whole card height -- letting the note
          // below reclaim most of that width (see its own negative marginRight) keeps its usable
          // width close to the row's actual left inset instead of wrapping early for no reason.
          const attendanceRightReserve = adminMode ? 12 : (canReorder ? 78 : 44);
          return /*#__PURE__*/React.createElement("div", {
            key: entry.id || `${entry.participantId || 'participant'}_${entryIndex}`,
            "data-participant-id": entry.participantId,
            className: `date-modal-attendance-row attendance-sortable-row poll-sortable-row${canReorder ? ' date-modal-attendance-row--reorderable' : ''}${draggingParticipantId === entry.participantId ? ' is-dragging' : ''}${dragOverParticipantId === entry.participantId ? ' is-drop-target' : ''}${searchFocus?.participantId && searchFocus.participantId === entry.participantId ? ' search-result-focus' : ''}`,
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'stretch',
              gap: '4px',
              padding: '10px 12px',
              paddingRight: `${attendanceRightReserve}px`,
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              position: 'relative',
              cursor: 'pointer'
            },
            title: '눌러서 수정 (참여자·메모 불러오기)',
            onClick: e => {
              // Let the drag handle, delete button, and any URL badge inside the note handle
              // their own clicks (they already stopPropagation, but this also covers future
              // interactive children) instead of also opening edit mode underneath them.
              if (e.target.closest('button, a, [data-stop-card-open]')) return;
              handleEditClick(entry);
            }
          },
            /*#__PURE__*/React.createElement("div", {
              className: "date-modal-attendance-row-head",
              style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }
            },
              /*#__PURE__*/React.createElement("span", {
                style: { width: '8px', height: '8px', borderRadius: '50%', backgroundColor: part.color, flexShrink: 0 }
              }),
              /*#__PURE__*/React.createElement("span", {
                className: "date-modal-attendance-name",
                style: {
                  fontWeight: 800,
                  fontSize: 'var(--font-size-base)',
                  color: part.color || 'var(--text-main)',
                  minWidth: 0,
                  lineHeight: 1.35,
                  wordBreak: 'keep-all'
                }
              }, part.name)
            ),
            entry.note && /*#__PURE__*/React.createElement("div", {
              className: "date-modal-attendance-note",
              style: {
                fontSize: 'var(--font-size-sm)',
                color: 'var(--text-main)',
                minWidth: 0,
                lineHeight: 1.4,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '4px',
                paddingLeft: '16px',
                paddingRight: '0',
                // Reclaims the row's own right-inset reserve (kept for the top-right icons) so
                // this note -- which sits below the icons and never overlaps them -- can use
                // nearly the row's full width instead of wrapping early against unused space.
                // A negative margin-right alone wouldn't widen this box (this is a flex item
                // with an explicit width, not width:auto, so margins don't affect its own
                // sizing) -- extending width itself past 100% via calc() is what actually grows
                // it, landing its right edge just inside the row's own border either way.
                width: `calc(100% + ${Math.max(attendanceRightReserve - 12, 0)}px)`,
                boxSizing: 'border-box',
                wordBreak: 'break-word',
                overflowWrap: 'anywhere'
              }
            }, renderTextWithUrlBadge(entry.note)),
            !adminMode && /*#__PURE__*/React.createElement("div", {
              className: "date-modal-attendance-actions",
              style: { position: 'absolute', top: '8px', right: '8px', display: 'flex', alignItems: 'center', gap: '4px' }
            },
              canReorder && /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "poll-drag-handle",
                disabled: isReorderingAttendance,
                title: "드래그하여 순서 변경",
                style: {
                  width: '22px', height: '22px', border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-sm)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'grab', padding: 0, color: 'var(--text-muted)',
                  touchAction: 'none', userSelect: 'none'
                },
                onClick: event => { event.preventDefault(); event.stopPropagation(); },
                onPointerDown: event => beginAttendancePointerSort(event, entry.participantId)
              }, /*#__PURE__*/React.createElement(LineHeightIcon, { size: 12 })),
              /*#__PURE__*/React.createElement(ItemEditDeleteActions, {
                showEdit: false,
                onDelete: () => handleDeleteClick(entry)
              })
            )
          );
        })
      ),
      !adminMode && typeof onConfirmMeeting === 'function' && /*#__PURE__*/React.createElement("div", {
        className: "gamified-confirm-wrap",
        style: { marginTop: '4px', overflow: 'hidden', borderRadius: 'var(--radius-md)' }
      }, /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: !isConfirmed && isAllAvailable ? 'btn-gamified-confirm' : 'btn-meeting-confirm-plain',
        disabled: isSubmitting,
        onClick: async e => {
          e.preventDefault();
          e.stopPropagation();
          if (isSubmitting) return;
          const confirming = !isConfirmed;
          setIsSubmitting(true);
          try {
            await Promise.resolve(onConfirmMeeting(dateStr, ''));
            if (confirming) launchClipboardConfetti();
          }
          finally { setIsSubmitting(false); }
        },
        style: {
          width: '100%', marginTop: '12px', padding: '12px 16px', borderRadius: 'var(--radius-md)',
          fontWeight: 800, fontSize: '0.92rem', cursor: isSubmitting ? 'wait' : 'pointer',
          ...((!isConfirmed && isAllAvailable) ? {} : isConfirmed ? {
            border: '1.5px solid rgb(239, 68, 68)',
            backgroundColor: 'rgba(239, 68, 68, 0.06)',
            color: 'rgb(239, 68, 68)'
          } : {
            border: '1.5px solid var(--v2-accent-line, #C4B5FD)', backgroundColor: 'rgb(var(--a-brand-rgb, 124 58 237) / 0.08)', color: 'var(--v2-accent, #7C3AED)'
          })
        }
      }, (!isConfirmed && isAllAvailable)
        ? /*#__PURE__*/React.createElement(GamifiedConfirmButtonContent, { label: "모임 확정" })
        : (isConfirmed ? '모임 취소' : '모임 확정')))
    )),

    /* Tab 2 Content: 장소 */
    activeTab === 'meeting' && /*#__PURE__*/React.createElement(React.Fragment, null,
      !adminMode && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        /* Search Field */
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, marginBottom: '6px', color: 'var(--text-muted)' }
          }, "장소 검색"),
          /*#__PURE__*/React.createElement("div", { className: "date-modal-field-with-actions", style: { display: 'flex', gap: '8px' } },
            /*#__PURE__*/React.createElement("input", {
              type: "text",
              className: "form-input",
              style: { flex: 1 },
              placeholder: "지명, 도로명 주소, 또는 업체명 검색",
              value: placeQuery,
              onChange: e => setPlaceQuery(e.target.value),
              onKeyDown: e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handlePlaceSearch(e, false);
                }
              }
            }),
            /*#__PURE__*/React.createElement("div", { className: "date-modal-field-actions" },
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "btn btn-poll-create btn-action btn-action-dark",
                style: { padding: '0 16px', fontWeight: 800, height: '44px', flex: 1 },
                onClick: e => { e.preventDefault(); e.stopPropagation(); handlePlaceSearch(e, false); }
              }, "검색")
            )
          )
        ),

        /* Search progress -- a real spinner tied to the actual request, not a simulated
           countdown. A fixed-duration fake progress bar (the previous implementation) makes a
           search that resolves in under a second look and feel exactly as slow as a 5-second
           worst case every single time, which is worse than just not showing a duration at all. */
        isPlaceLoading && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(59, 130, 246, 0.06)' }
        },
          /*#__PURE__*/React.createElement("span", { className: "calendar-spinner", style: { flexShrink: 0 } }),
          /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-muted)' } },
            placeSearchStage === 'kakao' ? "카카오에서 검색 중..." :
            placeSearchStage === 'google' ? "해외 장소 데이터베이스 확인 중..." :
            placeSearchStage === 'nominatim' ? "지도 데이터에서 주소 확인 중..." : "검색 중..."
          )
        ),

        /* Existing calendar places matching the search text -- shown above the external
           Kakao/Google/Nominatim results so an already-registered private place (e.g. "서준네")
           is picked instead of accidentally creating a duplicate. */
        existingPlaceSuggestions.length > 0 && /*#__PURE__*/React.createElement("div", {
          style: {
            display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '180px', overflowY: 'auto',
            border: '1px solid rgb(var(--a-brand-rgb, 79 70 229) / 0.35)', borderRadius: 'var(--radius-md)', padding: '6px', backgroundColor: 'rgb(var(--a-brand-rgb, 79 70 229) / 0.06)'
          }
        },
          /*#__PURE__*/React.createElement("div", {
            style: { fontSize: 'var(--font-size-sm)', fontWeight: 800, color: 'var(--accent-primary)', padding: '2px 6px' }
          }, "이미 등록된 장소"),
          existingPlaceSuggestions.map(p => /*#__PURE__*/React.createElement("button", {
            key: p.id,
            type: "button",
            onClick: () => handleSelectExistingPlace(p),
            style: { textAlign: 'left', padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '2px' },
            className: "place-result-item"
          },
            /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-main)' } }, p.alias || p.name),
            /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(p) || p.name)
          ))
        ),

        /* Search Results List */
        placeResults.length > 0 && /*#__PURE__*/React.createElement("div", {
          style: {
            display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '180px', overflowY: 'auto',
            border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '6px', backgroundColor: 'var(--bg-primary)'
          }
        }, placeResults.map(r => /*#__PURE__*/React.createElement("button", {
          key: r.id,
          type: "button",
          onClick: () => handleSelectResult(r),
          style: { textAlign: 'left', padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '2px' },
          className: "place-result-item"
        },
          /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-main)' } }, r.name),
          /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(r))
        ))),

        /* Selected place preview card */
        selectedPlace && /*#__PURE__*/React.createElement("div", {
          style: {
            padding: '10px 12px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(59, 130, 246, 0.08)',
            border: '1px solid rgba(59, 130, 246, 0.2)', display: 'flex', flexDirection: 'column', gap: '4px'
          }
        },
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
            /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-base)', fontWeight: 800, color: 'var(--text-main)' } }, selectedPlace.name),
            selectedPlace.categoryLabel && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' } }, selectedPlace.categoryLabel)
          ),
          selectedPlace.address && /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(selectedPlace)),
          selectedPlace.phone && /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, `☎ ${selectedPlace.phone}`),
          duplicatePlace && /*#__PURE__*/React.createElement("div", {
            style: { marginTop: '6px', padding: '9px 10px', borderRadius: '8px', backgroundColor: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)' }
          },
            /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: '#92400E', lineHeight: 1.45 } }, `기존 ${duplicatePlace.alias || duplicatePlace.name} 과 동일한 업체입니다. 병합하시겠습니까?`),
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '6px', marginTop: '7px' } },
              /*#__PURE__*/React.createElement("button", { type: 'button', onClick: () => setSelectedPlace(prev => ({ ...prev, mergeTargetId: duplicatePlace.id })), style: { border: 0, borderRadius: 'var(--radius-sm)', padding: '5px 10px', background: 'var(--accent-primary)', color: 'var(--on-brand, #fff)', fontSize: 'var(--font-size-sm)', fontWeight: 700, cursor: 'pointer' } }, '병합'),
              /*#__PURE__*/React.createElement("button", { type: 'button', onClick: () => setSelectedPlace(prev => ({ ...prev, duplicateDismissed: true })), style: { border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '5px 10px', background: 'var(--bg-card)', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', cursor: 'pointer' } }, '별도 등록')
            )
          )
        ),

        selectedPlace && /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, "별칭 (선택)"),
          /*#__PURE__*/React.createElement("input", {
            type: "text", className: "form-input", placeholder: "목록에 표시할 별칭 (예: 도은네 집)",
            maxLength: 80, value: placeAlias, onChange: e => setPlaceAlias(e.target.value),
            style: { width: '100%', boxSizing: 'border-box' }
          })
        ),
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, "항목"),
          /*#__PURE__*/React.createElement("div", { style: { width: '100%' } },
            /*#__PURE__*/React.createElement(SimpleBottomSheetPicker, {
              title: "항목 선택",
              value: placeCategoryId,
              options: getPlaceCategories(calendar).map(c => ({ value: c.id, label: /*#__PURE__*/React.createElement(window.GATHER_UI_COMPONENTS.PlaceCategoryOptionLabel, { category: c, size: 18 }) })),
              onSelect: setPlaceCategoryId,
              placeholder: "항목 선택"
            })
          )
        ),
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, "장소 메모 입력"),
          /*#__PURE__*/React.createElement("div", {
            className: "date-modal-field-with-actions",
            style: { display: 'flex', gap: '8px', alignItems: 'flex-start', flexDirection: isPlaceMemoWrapped ? 'column' : 'row' }
          },
            /*#__PURE__*/React.createElement(AutoGrowTextarea, {
              className: "form-input",
              style: { flex: 1, width: isPlaceMemoWrapped ? '100%' : undefined, padding: '8px 12px' },
              minHeight: 44,
              maxHeight: 480,
              textareaRef: placeMemoTextareaRef,
              placeholder: "메모 입력 (선택, '26.02.12' 또는 URL 입력 가능)",
              maxLength: 2000,
              value: placeMemo,
              disabled: isSavingPlace,
              onChange: e => setPlaceMemo(e.target.value)
            }),
            /*#__PURE__*/React.createElement("div", {
              className: "date-modal-field-actions",
              style: isPlaceMemoWrapped ? { width: '100%' } : undefined
            },
              /*#__PURE__*/React.createElement(FormAddEditActionButtons, {
                isEditing: !!editingLinkedPlaceId,
                isSaving: isSavingPlace,
                alignSelf: 'flex-start',
                flexGrow: isPlaceMemoWrapped,
                onCancel: () => {
                  setEditingLinkedPlaceId(null);
                  setSelectedPlace(null);
                  setPlaceQuery('');
                  setPlaceAlias('');
                  setPlaceMemo('');
                  setIsPlaceMemoWrapped(false);
                  setPlaceCategoryId(getPlaceCategories(calendar)[0]?.id || 'etc');
                  setPlaceVisitStatus('visited');
                },
                onSubmit: handleSavePlaceClick
              })
            )
          )
        )
      ),

      /* List of registered places for this date */
      /*#__PURE__*/React.createElement("div", { style: { marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '6px' } },
        /*#__PURE__*/React.createElement("label", {
          style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '2px' }
        }, `등록된 장소 (${registeredPlaces.length}곳)`),
        /* List */
        registeredPlaces.length === 0 ? /*#__PURE__*/React.createElement("div", {
          style: { textAlign: 'center', color: 'var(--text-muted)', padding: '24px 0', fontSize: 'var(--font-size-md)', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)' }
        }, "등록된 장소가 없습니다.") : /*#__PURE__*/React.createElement("div", {
          className: "date-modal-places-list",
          style: { display: 'flex', flexDirection: 'column', gap: '8px', flex: '1 1 auto', minHeight: '80px', overflow: 'visible', paddingBottom: '20px' }
        }, registeredPlaces.map(place => {
          const category = getPlaceCategoryById(calendar, place.categoryId) || { id: 'etc', name: '기타', color: '#64748B' };
          const catColor = category.color || '#64748B';
          const catName = category.name || '기타';
          const isEditingThisPlace = editingLinkedPlaceId === place.id;
          return /*#__PURE__*/React.createElement("div", {
            key: place.id,
            className: `date-modal-place-row${draggingPlaceId === place.id ? ' is-dragging' : ''}${dragOverPlaceId === place.id ? ' is-drop-target' : ''}${isEditingThisPlace ? ' is-editing' : ''}`,
            "data-place-id": place.id,
            role: !adminMode ? 'button' : undefined,
            tabIndex: !adminMode ? 0 : undefined,
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              padding: '12px 14px',
              backgroundColor: isEditingThisPlace ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg-card)',
              border: isEditingThisPlace ? '1px solid rgba(59, 130, 246, 0.35)' : '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              position: 'relative',
              cursor: !adminMode ? 'pointer' : undefined
            },
            onClick: !adminMode ? () => { if (Date.now() - placeDragEndedAtRef.current < 400) return; beginEditLinkedPlace(place); } : undefined,
            onKeyDown: !adminMode ? event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                beginEditLinkedPlace(place);
              }
            } : undefined,
          },
            /* Category Tag */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
              /*#__PURE__*/React.createElement("span", {
                style: {
                  fontSize: 'var(--font-size-2xs)', fontWeight: 800, padding: '2px 8px', borderRadius: 'var(--radius-full)',
                  backgroundColor: `${catColor}18`, color: catColor
                }
              }, catName)
            ),
            /* Name & Address — prefer alias when set */
            /*#__PURE__*/React.createElement("span", { style: { fontWeight: 800, fontSize: 'var(--font-size-base)', color: 'var(--text-main)' } }, place.alias || place.name),
            place.alias && place.name && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, place.name),
            place.address && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, getDisplayPlaceAddress(place)),
            /* Memo — in DateModal's '장소' tab, show ONLY the memo entry for THIS dateStr; the
               full per-place history (every date's entry) is shown on the 장소 페이지 instead. */
            place.memo && (() => {
              const dateNote = getPlaceMemoEntryForDate(place.memo, dateStr);
              if (!dateNote) return null;
              const memoDate = typeof toMemoDateFormat === 'function' ? toMemoDateFormat(dateStr) : dateStr;
              return /*#__PURE__*/React.createElement("div", {
                style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-main)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.45 }
              }, renderTextWithUrlBadge(`${memoDate} ${dateNote}`));
            })(),
            !adminMode && /*#__PURE__*/React.createElement("div", {
              style: { position: 'absolute', top: '10px', right: '10px', display: 'flex', alignItems: 'center', gap: '4px' },
              onClick: event => { event.preventDefault(); event.stopPropagation(); }
            }, /*#__PURE__*/React.createElement("button", {
              type: 'button',
              className: 'poll-drag-handle',
              title: '드래그하여 순서 변경',
              'aria-label': '장소 순서 변경',
              onClick: event => { event.preventDefault(); event.stopPropagation(); },
              onPointerDown: event => beginPlacePointerSort(event, place.id),
              style: { width: '22px', height: '22px', padding: 0, border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', cursor: 'grab', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', touchAction: 'none', userSelect: 'none' }
            }, /*#__PURE__*/React.createElement(LineHeightIcon, { size: 12 })), /*#__PURE__*/React.createElement(ItemEditDeleteActions, {
              showEdit: false,
              onDelete: () => {
                const placeSnapshot = JSON.parse(JSON.stringify(place));
                const canRestorePlace = typeof onSavePlace === 'function';
                const restorePlace = async () => {
                  if (!canRestorePlace) return false;
                  try {
                    setIsSavingPlace(true);
                    const restored = await Promise.resolve(onSavePlace(placeSnapshot));
                    setIsSavingPlace(false);
                    if (restored !== false) showToast('장소 삭제를 되돌렸습니다.', 'success', 3000);
                    else showToast('장소 복원 실패', 'error', 4000);
                    return restored;
                  } catch (restoreErr) {
                    setIsSavingPlace(false);
                    console.error('Place restore failed:', restoreErr);
                    showToast('장소 복원 실패', 'error', 4000);
                    return false;
                  }
                };
                onRequestConfirm('장소 삭제', `"${place.alias || place.name}" 장소를 이 날짜에서 해제하시겠습니까?`, async () => {
                  setIsSavingPlace(true);
                  try {
                    const targetNorm = normalizePlaceDateForSort(dateStr) || dateStr;
                    let nextVisitDate = place.visitDate || '';
                    if (nextVisitDate === dateStr || normalizePlaceDateForSort(nextVisitDate) === targetNorm) nextVisitDate = '';
                    const nextMemo = removePlaceMemoEntry(place.memo || '', dateStr);
                    if (typeof onSavePlace === 'function') {
                      const ok = await Promise.resolve(onSavePlace({
                        id: place.id, name: place.name, alias: place.alias || '',
                        address: place.address || '', lat: place.lat, lng: place.lng,
                        categoryId: place.categoryId || 'etc', memo: nextMemo,
                        visitStatus: place.visitStatus === 'planned' ? 'planned' : 'visited',
                        visitDate: nextVisitDate
                      }));
                      if (ok !== false) {
                        showToast('이 날짜에서 장소가 해제되었습니다.', 'delete', 5000, canRestorePlace ? restorePlace : null);
                        if (editingLinkedPlaceId === place.id) {
                          setEditingLinkedPlaceId(null); setSelectedPlace(null);
                          setPlaceQuery(''); setPlaceAlias(''); setPlaceMemo('');
                          setIsPlaceMemoWrapped(false);
                        }
                      } else if (onDeletePlace) {
                        await Promise.resolve(onDeletePlace(place.id));
                        showToast('장소가 삭제되었습니다.', 'delete', 5000, canRestorePlace ? restorePlace : null);
                      }
                    } else if (onDeletePlace) {
                      await Promise.resolve(onDeletePlace(place.id));
                      showToast('장소가 삭제되었습니다.', 'delete', 5000, canRestorePlace ? restorePlace : null);
                    }
                  } finally { setIsSavingPlace(false); }
                });
              }
            }))
          );
        }))
      )
    ),

    /* Tab 3 Content: 정산 */
    activeTab === 'settlement' && /*#__PURE__*/React.createElement(React.Fragment, null,
      /* Profit/Loss Info Badge */
      /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-primary)', marginBottom: '12px' }
      },
        /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)' } }, "총 정산 요약"),
        (() => {
          const hasSettlementData = expenses.length > 0;
          const netAmount = -expenseTotal;
          const isNegative = netAmount < 0;
          if (!hasSettlementData) return null;
          return /*#__PURE__*/React.createElement("span", {
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              verticalAlign: 'middle',
              lineHeight: 1,
              fontSize: 'var(--font-size-md)',
              fontWeight: 600,
              padding: '3px 9px',
              borderRadius: 'var(--radius-full)',
              whiteSpace: 'nowrap',
              backgroundColor: isNegative ? 'var(--tone-danger-bg, #FEF2F2)' : 'var(--tone-success-bg, #F0FDF4)',
              border: `1px solid ${isNegative ? 'var(--tone-danger-border, #FCA5A5)' : 'var(--tone-success-border, #BBF7D0)'}`,
              color: isNegative ? 'var(--tone-danger-ink, #DC2626)' : 'var(--status-green)'
            }
          }, `${isNegative ? '-' : '+'}${Math.abs(netAmount).toLocaleString()}원`);
        })()
      ),

      /* Input Forms */
      !adminMode && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, "구분 / 항목"),
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            /*#__PURE__*/React.createElement(SegmentedToggle, {
              ariaLabel: "수입/지출 전환",
              disabled: isSavingExpense,
              value: expenseIsIncome ? 'income' : 'expense',
              onChange: v => setExpenseIsIncome(v === 'income'),
              options: [
                { value: 'income', label: '+ 수입', activeColor: 'var(--status-green)' },
                { value: 'expense', label: '- 지출', activeColor: '#DC2626' }
              ]
            }),
            !expenseIsIncome && /*#__PURE__*/React.createElement(SimpleBottomSheetPicker, {
              title: "지출 항목 선택",
              placeholder: "지출 항목 선택",
              value: expenseCategoryInput,
              disabled: isSavingExpense,
              onSelect: setExpenseCategoryInput,
              options: expenseCategories.map(category => ({
                value: category.id,
                label: getExpenseCategoryLabel(category)
              })),
              style: { flex: '1 1 0%', minWidth: 0, height: '42px' }
            })
          )
        ),
        !expenseIsIncome && /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, "지출자"),
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            /*#__PURE__*/React.createElement(SimpleBottomSheetPicker, {
              title: "지출자 선택",
              placeholder: "공금지출",
              value: expensePayerInput,
              disabled: isSavingExpense,
              onSelect: setExpensePayerInput,
              options: expensePayerOptions,
              style: { flex: '1 1 0%', minWidth: 0, height: '42px' }
            }),
            /*#__PURE__*/React.createElement("label", {
              title: "체크하면 공금에 영향을 주지 않고, 정산 대상에서도 제외되는 개인 지출로 기록됩니다.",
              style: {
                display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0,
                padding: '0 10px', height: '42px', borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                backgroundColor: expenseIsSelfPay ? 'rgb(var(--a-brand-rgb, 79 70 229) / 0.08)' : 'var(--bg-card)',
                color: expenseIsSelfPay ? 'var(--accent-primary)' : 'var(--text-muted)',
                fontSize: 'var(--font-size-sm)', fontWeight: 700, cursor: isSavingExpense ? 'default' : 'pointer',
                userSelect: 'none'
              }
            },
              /*#__PURE__*/React.createElement("input", {
                type: "checkbox",
                checked: expenseIsSelfPay,
                disabled: isSavingExpense,
                onChange: e => setExpenseIsSelfPay(e.target.checked),
                style: { margin: 0, cursor: isSavingExpense ? 'default' : 'pointer' }
              }),
              "자비부담"
            )
          )
        ),
        /*#__PURE__*/React.createElement("div", { ref: expenseLabelFieldRef },
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, expenseIsIncome ? "수입 명목" : "지출 명목"),
          /*#__PURE__*/React.createElement("input", {
            type: "text",
            className: "form-input",
            style: { width: '100%' },
            placeholder: expenseIsIncome ? "수입명목 (예: 회비 입금, URL 첨부 가능)" : "지출명목 (예: 식당 예약금, URL 첨부 가능)",
            maxLength: 220,
            value: expenseLabelInput,
            disabled: isSavingExpense,
            onChange: e => setExpenseLabelInput(e.target.value)
          })
        ),
        /*#__PURE__*/React.createElement("div", { ref: expenseAmountFieldRef },
          /*#__PURE__*/React.createElement("label", {
            style: { display: 'block', fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }
          }, expenseIsIncome ? "수입 금액" : "지출 금액"),
          /*#__PURE__*/React.createElement("div", { className: "date-modal-field-with-actions", style: { display: 'flex', gap: '8px' } },
          /*#__PURE__*/React.createElement("input", {
            type: "text",
            inputMode: "numeric",
            className: "form-input",
            style: { flex: '1 1 0%', minWidth: 0 },
            placeholder: expenseIsIncome ? "수입금액 (원)" : "지출금액 (원)",
            value: expenseAmountInput,
            disabled: isSavingExpense,
            onChange: e => {
              const digits = e.target.value.replace(/[^0-9]/g, '');
              const formatted = digits ? Number(digits).toLocaleString() : '';
              setExpenseAmountInput(formatted ? `${expenseIsIncome ? '+' : '-'}${formatted}` : '');
            }
          }),
          /*#__PURE__*/React.createElement("div", { className: "date-modal-field-actions" },
          /*#__PURE__*/React.createElement(FormAddEditActionButtons, {
            isEditing: !!editingExpenseId,
            isSaving: isSavingExpense,
            onCancel: () => {
              setEditingExpenseId(null);
              setExpenseLabelInput('');
              setExpenseAmountInput('');
              setExpenseIsIncome(false);
              setExpensePayerInput('');
              setExpenseIsSelfPay(false);
            },
            onSubmit: handleSaveExpenseClick
          })
          )
          )
        )
      ),

      /* Expenses list */
      expenses.length > 0 && /*#__PURE__*/React.createElement("div", {
        className: "date-modal-settlement-list",
        style: {
          display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px',
          flex: '1 1 auto', minHeight: '80px', overflow: 'visible', paddingBottom: '36px', marginBottom: '24px'
        }
      },
        expenses.map(expense => {
          const { time: expenseTime, rest: expenseLabel } = extractExpenseTimePrefix(getExpenseLabel(expense));
          const expenseUrl = getExpenseUrl(expense);
          const expenseCategory = getDisplayExpenseCategory(calendar, expense) || { id: 'etc', name: '기타', color: '#64748B' };
          const categoryColor = expenseCategory.color || '#64748B';
          const categoryName = expenseCategory.name || '기타';
          return /*#__PURE__*/React.createElement("div", {
            key: expense.id,
            "data-expense-id": expense.id,
            className: `expense-sortable-row poll-sortable-row${draggingExpenseId === expense.id ? ' is-dragging' : ''}${dragOverExpenseId === expense.id ? ' is-drop-target' : ''}${searchFocus?.expenseId && searchFocus.expenseId === expense.id ? ' search-result-focus' : ''}`,
            onClick: () => handleExpenseItemClick(expense),
            onDragOver: event => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              if (draggingExpenseId && draggingExpenseId !== expense.id) setDragOverExpenseId(expense.id);
            },
            onDragEnter: event => {
              event.preventDefault();
              if (draggingExpenseId && draggingExpenseId !== expense.id) setDragOverExpenseId(expense.id);
            },
            onDragLeave: event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setDragOverExpenseId('');
            },
            onDrop: event => {
              event.preventDefault();
              event.stopPropagation();
              const sourceId = event.dataTransfer.getData('text/plain') || draggingExpenseId;
              moveExpense(sourceId, expense.id);
              setDraggingExpenseId('');
              setDragOverExpenseId('');
            },
            onDragEnd: resetExpensePointerSort,
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              padding: '12px 48px 12px 12px',
              position: 'relative',
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderColor: editingExpenseId === expense.id ? 'var(--accent-primary)' : (dragOverExpenseId === expense.id ? 'var(--accent-primary)' : 'var(--border-subtle)'),
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              boxSizing: 'border-box'
            }
          },
            /*#__PURE__*/React.createElement("div", {
              className: "expense-row-actions",
              style: { position: 'absolute', top: '10px', right: '10px', display: 'flex', alignItems: 'center', gap: '6px' }
            },
              expenses.length > 1 && /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "poll-drag-handle",
                disabled: isSavingExpense,
                title: "드래그하여 순서 변경",
                style: {
                  width: '22px', height: '22px', border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-sm)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'grab', padding: 0, color: 'var(--text-muted)',
                  touchAction: 'none', userSelect: 'none'
                },
                onClick: event => { event.preventDefault(); event.stopPropagation(); },
                onPointerDown: event => beginExpensePointerSort(event, expense.id)
              }, /*#__PURE__*/React.createElement(LineHeightIcon, { size: 12 })),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "expense-row-delete-btn",
                title: "삭제",
                "aria-label": "삭제",
                style: {
                  width: '22px',
                  height: '22px',
                  border: 'none',
                  background: 'none',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                  color: 'var(--text-muted)'
                },
                onClick: event => handleDeleteExpenseClick(event, expense.id)
              }, /*#__PURE__*/React.createElement(TrashIcon, { size: 14 }))
            ),
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', minWidth: 0 } },
              /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                /*#__PURE__*/React.createElement("span", {
                  className: "expense-category-badge",
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: `${categoryColor}18`,
                    color: categoryColor,
                    fontSize: 'var(--font-size-xs)',
                    fontWeight: 800
                  }
                }, getExpenseCategoryIcon(expenseCategory), getExpenseCategoryIcon(expenseCategory) ? '\u00A0' : '', categoryName),
                expenseTime && /*#__PURE__*/React.createElement("span", {
                  className: "expense-time-badge",
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: 'rgb(var(--a-brand-rgb, 79 70 229) / 0.08)',
                    color: 'var(--a-brand, #4F46E5)',
                    fontSize: 'var(--font-size-xs)',
                    fontWeight: 'bold'
                  }
                }, expenseTime),
                expense.payerId && /*#__PURE__*/React.createElement("span", {
                  className: "expense-payer-badge",
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: `${(activeParticipants.find(p => p.name === expense.payerId) || {}).color || '#64748B'}18`,
                    color: (activeParticipants.find(p => p.name === expense.payerId) || {}).color || '#64748B',
                    fontSize: 'var(--font-size-xs)',
                    fontWeight: 800
                  }
                }, expense.isSelfPay ? expense.payerId : `${expense.payerId} 선결제`),
                expense.isSelfPay && /*#__PURE__*/React.createElement("span", {
                  className: "expense-self-pay-badge",
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-full)',
                    backgroundColor: 'rgba(100, 116, 139, 0.14)',
                    color: '#475569',
                    fontSize: 'var(--font-size-xs)',
                    fontWeight: 800
                  }
                }, "자비부담")
              ),
              /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-base)', fontWeight: 'bold', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', width: '100%', wordBreak: 'break-all' } },
                expenseUrl ? /*#__PURE__*/React.createElement(React.Fragment, null,
                  expenseLabel,
                  /*#__PURE__*/React.createElement(UrlCapsuleBadge, { url: expenseUrl })
                ) : expenseLabel
              ),
              /*#__PURE__*/React.createElement("div", { style: { fontSize: '0.9rem', fontWeight: 800, color: Number(expense.amount) < 0 ? 'var(--status-green)' : '#DC2626' } },
                `${Number(expense.amount) < 0 ? '+' : '-'}${Math.abs(Number(expense.amount)).toLocaleString()}원`
              )
            )
          );
        }),
        /* Dedicated 28px bottom spacer ONLY for settlement list when expenses exist */
        /*#__PURE__*/React.createElement("div", {
          className: "date-modal-settlement-bottom-spacer",
          style: { height: '28px', minHeight: '28px', width: '100%', flexShrink: 0, clear: 'both' }
        })
      )
    ),

    /* Tab 5 Content: 메모 — date hashtag matches such as #260928 */
    activeTab === 'memo' && /*#__PURE__*/React.createElement(React.Fragment, null,
      /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }
      }, /*#__PURE__*/React.createElement("label", {
        style: { fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-muted)' }
      }, `날짜 태그 메모 (${dateTaggedMemos.length}개)`)),
      dateTaggedMemos.length === 0 ? /*#__PURE__*/React.createElement("div", {
        style: { textAlign: 'center', color: 'var(--text-muted)', padding: '24px 12px', fontSize: 'var(--font-size-md)', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)' }
      }, "이 날짜에 연결된 메모가 없습니다.") : MemoCard ? /*#__PURE__*/React.createElement("div", {
        className: "date-modal-memo-list",
        style: { display: 'flex', flexDirection: 'column', gap: '10px' }
      }, dateTaggedMemos.map(memo => /*#__PURE__*/React.createElement(MemoCard, {
        key: memo.id,
        memo,
        calendar,
        variant: "date-modal",
        // Keep the date sheet open and launch the same complete MemoView editor over it.
        // The legacy callback remains a fallback only while the lazily registered editor is
        // unavailable during an initial chunk load.
        onOpenEdit: () => {
          if (typeof MemoView === 'function') setEditingDateMemo(memo);
          else if (typeof onOpenEditMemo === 'function') onOpenEditMemo(memo);
        },
        onTogglePin: typeof onToggleMemoPin === 'function' ? () => onToggleMemoPin(memo) : () => {},
        onShare: typeof onShareMemo === 'function' ? () => onShareMemo(memo) : () => {},
        onSelectTag: typeof onSelectMemoTag === 'function' ? onSelectMemoTag : () => {},
        onCommentsChange: typeof onMemoCommentsChange === 'function' ? next => onMemoCommentsChange(memo, next) : () => {},
        getBorderColor: typeof getMemoBorderColor === 'function' ? getMemoBorderColor : undefined,
        onRequestConfirm,
        showToast,
        setActiveLightbox,
        effectivePinned: !!memo.isPinned
      }))) : /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', flexDirection: 'column', gap: '10px' }
      }, dateTaggedMemos.map((memo, index) => {
        const body = memo.text || memo.content || memo.body || memo.note || memo.memo || memo.description || '';
        const title = memo.title || '';
        const imageEntries = typeof getMessageImageEntries === 'function'
          ? getMessageImageEntries({ id: memo.id, text: body, imageUrl: memo.imageUrl, imageUrls: memo.imageUrls, thumbUrl: memo.thumbUrl, thumbUrls: memo.thumbUrls })
          : [];
        return /*#__PURE__*/React.createElement("article", {
          key: memo.id || index,
          style: { border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '12px', backgroundColor: 'var(--bg-card)' }
        },
          title && /*#__PURE__*/React.createElement("div", { style: { fontWeight: 800, marginBottom: '6px', color: 'var(--text-main)' } }, title),
          body && /*#__PURE__*/React.createElement("div", { style: { whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.5, color: 'var(--text-main)' } }, body),
          imageEntries.length > 0 && /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' } }, imageEntries.map((entry, imageIndex) => /*#__PURE__*/React.createElement(PhotoAssetThumb, {
            key: entry.assetKey || `${memo.id || index}-${imageIndex}`,
            photo: entry,
            alt: '메모 첨부 이미지',
            loading: 'lazy',
            decoding: 'async',
            style: { width: '72px', height: '72px', objectFit: 'cover', borderRadius: 'var(--radius-sm)' },
            onClick: () => {
              if (typeof setActiveLightbox !== 'function') return;
              const urls = imageEntries.map(item => item.full || item.thumb || item.imageUrl).filter(Boolean);
              if (urls.length) setActiveLightbox({
                urls,
                index: imageIndex,
                meta: imageEntries.map(item => ({
                  timestamp: memo.updatedAt || memo.createdAt || 0,
                  messageId: memo.id,
                  imageIndex: item.imageIndex,
                  thumb: item.thumb,
                  full: item.full,
                  tags: item.tags,
                  source: 'memo',
                  uploadSource: 'memo',
                  assetKey: item.assetKey,
                  mediaKey: item.mediaKey,
                  refKey: item.refKey,
                  slotKey: item.slotKey,
                  legacyKeys: item.legacyKeys
                }))
              });
            }
          })))
        );
      }))
    ),

    /* Tab 4 Content: 사진 */
    activeTab === 'photo' && /*#__PURE__*/React.createElement(React.Fragment, null,
      /* Hidden File Input */
      /*#__PURE__*/React.createElement("input", {
        ref: meetingPhotoInputRef,
        type: "file",
        accept: "image/jpeg, image/png, image/gif, image/webp, image/heic, image/heif, image/*",
        multiple: true,
        onChange: handleMeetingPhotoFiles,
        style: { display: 'none' }
      }),
      /* Title, Count Badge & Upload Button Header */
      /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }
      },
        /*#__PURE__*/React.createElement("label", {
          style: { fontSize: 'var(--font-size-md)', fontWeight: 800, color: 'var(--text-muted)' }
        }, `등록된 사진 (${visibleMeetingImages.length}장)`),
        !adminMode && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', alignItems: 'center', gap: '6px' }
        },
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "btn btn-action btn-action-outline",
            disabled: isSavingMeetingPhotos || !hasClipboardImage,
            onClick: handlePasteMeetingPhotos,
            title: hasClipboardImage ? undefined : '클립보드에 붙여넣을 이미지가 없습니다.',
            style: {
              height: '44px',
              minHeight: '44px',
              minWidth: '44px',
              padding: '0 16px',
              borderRadius: 'var(--radius-md)',
              fontSize: 'var(--font-size-md)',
              fontWeight: 800,
              cursor: isSavingMeetingPhotos ? 'wait' : 'pointer',
              boxSizing: 'border-box'
            }
          }, "붙여넣기"),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "btn btn-action btn-action-dark",
            disabled: isSavingMeetingPhotos,
            onClick: () => meetingPhotoInputRef.current && meetingPhotoInputRef.current.click(),
            title: "추가",
            "aria-label": "추가",
            style: {
              height: '44px', minHeight: '44px', width: '44px', minWidth: '44px', maxWidth: '44px', padding: 0,
              borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: isSavingMeetingPhotos ? 'wait' : 'pointer', flexShrink: 0, boxSizing: 'border-box', aspectRatio: '1 / 1'
            }
          }, isSavingMeetingPhotos ? "..." : (PlusIcon ? /*#__PURE__*/React.createElement(PlusIcon, { size: 16 }) : "+"))
        )
      ),
      /* Empty State or Photo Grid */
      visibleMeetingImages.length === 0 ? /*#__PURE__*/React.createElement("div", {
        style: { textAlign: 'center', color: 'var(--text-muted)', padding: '24px 0', fontSize: 'var(--font-size-md)', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)' }
      }, "등록된 사진이 없습니다.") : /*#__PURE__*/React.createElement(React.Fragment, null,
        visibleMeetingImages.length === 0 ? null : /*#__PURE__*/React.createElement("div", {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))',
          gap: '8px'
        }
      }, visibleMeetingImages.map((photo, index) => {
        const commentIdentity = getPhotoCommentIdentity(photo, visibleMeetingImages, { source: photo.source || 'meeting', meetingDate: dateStr }) || {};
        const commentCount = photoCommentBadgeCount(getPhotoCommentCount(commentIdentity, photoCommentCounts), photoCommentCounts, photo.commentCount);
        return /*#__PURE__*/React.createElement("div", {
        key: photo.id || `${photo.imageUrl}_${index}`,
        className: commentCount ? 'gallery-comment-heartbeat' : '',
        style: { position: 'relative', minWidth: 0, animationDelay: `${(index % 7) * 0.9}s` }
      },
        /*#__PURE__*/React.createElement(PhotoAssetThumb, {
          photo: {
            full: photo.imageUrl || photo.full || '',
            thumb: photo.thumbUrl || photo.thumb || photo.imageUrl || '',
            imageUrl: photo.imageUrl || '',
            thumbUrl: photo.thumbUrl || '',
            assetKey: photo.assetKey,
            tags: photo.tags
          },
          alt: "일정 사진",
          loading: "lazy",
          decoding: "async",
          referrerPolicy: "no-referrer",
          onBroken: (e, brokenInfo) => handleBrokenMeetingPhoto(photo, brokenInfo),
          onClick: () => {
            if (typeof setActiveLightbox === 'function') {
              // Lightbox expects { urls, index, meta } (array-shaped, for prev/next
              // navigation) -- NOT a single flat photo object. Passing a flat object left
              // `urls` undefined, which crashed Lightbox on `urls.length` and rendered a
              // blank white screen. 'chat-tag' entries (tag-matched chat photos with no
              // confirmedMeeting.photos entry of their own) route edit/delete/jump through
              // messageId/imageIndex like any other chat photo; real meeting-tab uploads
              // route through source:'meeting' + sourceMessageId/sourceImageIndex/
              // meetingDate/photoId (see handleDeletePhoto/handleSaveImageTags in app-main.js).
              setActiveLightbox({
                urls: visibleMeetingImages.map(p => p.imageUrl || p.thumbUrl),
                index,
                onPhotoDeleted: removeDeletedMeetingPhotoFromLocalCaches,
                meta: visibleMeetingImages.map(p => ({
                  timestamp: p.createdAt,
                  tags: p.tags,
                  // meetingPhotoIndex is a read-optimised projection, not a distinct media
                  // owner.  Its transport-only `meeting-index` source used to leak into the
                  // Lightbox, where it was neither recognised as an editable meeting photo nor
                  // consistently routed back to the original message.  Preserve chat-tagged
                  // results (they are genuinely chat-owned) but normalise every album/index
                  // record to the domain source the editor understands.
                  source: p.source === 'chat-tag' ? 'chat-tag' : 'meeting',
                  // A date-linked album entry (sourceMessageId) is only a reference: the photo's real
                  // origin is its source message -- a chat/gallery upload, or a 일정 upload -- so the
                  // Lightbox's 출처 row names (and jumps to) that, not "일정" for every album photo.
                  uploadSource: p.uploadSource || (p.source === 'chat-tag' ? 'chat' : resolveAlbumSourceUpload(p)),
                  messageId: p.sourceMessageId || p.messageId,
                  imageIndex: p.sourceImageIndex ?? p.imageIndex,
                  sourceMessageId: p.sourceMessageId,
                  sourceImageIndex: p.sourceImageIndex,
                  meetingDate: dateStr,
                  photoId: p.id,
                  assetKey: p.assetKey,
                  mediaKey: p.mediaKey,
                  refKey: p.refKey,
                  legacyKeys: p.legacyKeys
                }))
              });
            } else {
              const url = photo.imageUrl || photo.thumbUrl;
              if (url) window.open(url, '_blank', 'noopener,noreferrer');
            }
          },
          style: {
            width: '100%',
            aspectRatio: '1 / 1',
            objectFit: 'cover',
            display: 'block',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-primary)',
            cursor: 'pointer'
          }
        }),
        PhotoCommentCountBadge && /*#__PURE__*/React.createElement(PhotoCommentCountBadge, { count: commentCount })
        );
      })),
        /* Video link memos are rendered in the 메모 tab alongside their source text. */
      )
    )
  ))));

  // Bottom-sheet rule: never nest under ResizableModalContainer (CSS transform traps fixed).
  const participantSheet = isSheetOpen ? /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet-overlay lds-bd",
    style: { zIndex: 20050 },
    onClick: () => setIsSheetOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "bottom-sheet",
    onClick: e => e.stopPropagation()
  },
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
      /*#__PURE__*/React.createElement("h4", null, "참여자 선택"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
        onClick: () => setIsSheetOpen(false)
      }, "✕")
    ),
    /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
      activeParticipants.map(p => {
        const status = attendingParticipantIds.has(p.id) ? '참석함' : (participantId === p.id ? '선택됨' : '');
        const disabled = isSubmitting || Boolean(status);
        return /*#__PURE__*/React.createElement("button", {
          key: p.id,
          type: "button",
          className: "bottom-sheet-item",
          disabled: disabled,
          "aria-label": `${p.name}${status ? `, ${status}` : ''}`,
          onClick: () => {
            if (disabled) return;
            markDirty();
            setParticipantId(p.id);
            setNote(getExistingNoteForParticipant(p.id));
            setIsSheetOpen(false);
          },
          style: disabled ? { cursor: 'not-allowed', opacity: 0.58 } : undefined
        }, ParticipantBackdrop ? /*#__PURE__*/React.createElement(ParticipantBackdrop, { participant: p, name: p.name, dotSize: 12 }) : /*#__PURE__*/React.createElement("span", { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', color: p.color, fontWeight: 700 } }, /*#__PURE__*/React.createElement("span", { className: "color-dot", style: { backgroundColor: p.color, width: '12px', height: '12px' } }), p.name),
        status && /*#__PURE__*/React.createElement("span", { style: { marginLeft: 'auto', flexShrink: 0, color: 'var(--accent-primary)', fontSize: 'var(--font-size-sm)', fontWeight: 800 } }, status));
      })
    )
  )) : null;

  // Paste preview/confirm modal -- shown after clicking '붙여넣기' (photo tab) and before the
  // clipboard image(s) actually upload, so the user can see what's about to be attached.
  const pastePreviewModal = pastePreview ? /*#__PURE__*/React.createElement("div", {
    className: "modal-overlay lds-bd",
    style: { zIndex: 30000 },
    onClick: handleCancelPastePreview
  }, /*#__PURE__*/React.createElement((window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ResizableModalContainer) || "div", {
    className: "modal-container confirm-dialog-modal",
    onClick: e => e.stopPropagation(),
    style: { maxWidth: '360px', borderRadius: 'var(--radius-md)' }
  },
    /*#__PURE__*/React.createElement("h3", {
      style: { fontSize: '1.05rem', fontWeight: 800, marginBottom: '12px', color: 'var(--text-main)', textAlign: 'center' }
    }, `클립보드 이미지 ${pastePreview.previewUrls.length}장을 붙여넣을까요?`),
    /*#__PURE__*/React.createElement("div", {
      style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: '8px', marginBottom: '16px', maxHeight: '50vh', overflowY: 'auto' }
    }, pastePreview.previewUrls.map((url, i) => /*#__PURE__*/React.createElement("img", {
      key: i,
      src: url,
      alt: "붙여넣을 이미지 미리보기",
      style: { width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-primary)' }
    }))),
    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '10px', justifyContent: 'center' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-secondary",
        onClick: handleCancelPastePreview,
        style: { flex: 1, height: '36px', fontSize: 'var(--font-size-base)' }
      }, "취소"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-action-dark",
        onClick: handleConfirmPastePreview,
        style: { flex: 1, height: '36px', fontSize: 'var(--font-size-base)' }
      }, "업로드")
    )
  )) : null;

  // Reuse the full memo editor (media, video/link preview, tags, comments, share and delete)
  // rather than sending the user away from this date detail sheet or offering a partial form.
  const dateMemoEditorHost = editingDateMemo && typeof MemoView === 'function'
    ? /*#__PURE__*/React.createElement(MemoView, {
        key: editingDateMemo.id || 'editing-date-memo',
        calendar,
        memos: [editingDateMemo],
        chatMessages: [],
        hasMoreMemos: false,
        totalMemoCount: 1,
        onBack: () => {},
        showToast,
        onRequestConfirm,
        setActiveLightbox,
        onUpdateMemo: (memoId, patch) => {
          setDateMemoOverrides(previous => ({
            ...previous,
            [memoId]: { ...(previous[memoId] || editingDateMemo), ...patch }
          }));
        },
        onUpsertMemo: memo => {
          if (!memo?.id) return;
          setDateMemoOverrides(previous => ({ ...previous, [memo.id]: memo }));
          setEditingDateMemo(previous => previous?.id === memo.id ? memo : previous);
        },
        onDeleteMemo: memoId => {
          setDateMemoOverrides(previous => ({
            ...previous,
            [memoId]: { ...(previous[memoId] || editingDateMemo), id: memoId, _deleted: true }
          }));
        },
        editorOnly: true,
        initialEditingMemo: editingDateMemo,
        onEditorClosed: () => setEditingDateMemo(null),
        renderV2: () => null,
      })
    : null;
  const portaled = /*#__PURE__*/React.createElement(React.Fragment, null, portalContent, participantSheet, pastePreviewModal, dateMemoEditorHost);
  const portalRoot = (typeof document !== 'undefined' && isBentoSheet)
    ? (document.querySelector('.renewal-shell.v2-design') || document.body)
    : (typeof document !== 'undefined' ? document.body : null);
  return portalRoot && ReactDOM.createPortal
    ? ReactDOM.createPortal(portaled, portalRoot)
    : portaled;
}

  if (typeof window !== 'undefined') {
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    DateModal: DateModal,
  });
}
