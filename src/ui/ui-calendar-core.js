import { stableUiComponent } from '../core/lazy-ui-proxy.js';
import { shortParticipantName } from './v2/view-data.js';
import { canonicalPhotoAssetKey } from '../core/photo-asset.js';
import { routeSearchParams } from '../core/app-address.js';
import { showUndoableToast } from '../core/undo-toast.js';
import { PhotoAssetThumb } from './photo-asset-thumb.js';
import { useCalendarMonthSwipe } from './calendar-month-swipe.js';
import { LikeButton } from './like-button.js';
import { useParticipantSync } from '../core/current-participant.js';
import { SearchResultLogRow as WidgetSearchResultLogRow, ParticipantPickerButton as WidgetParticipantPickerButton, ParticipantBadge as WidgetParticipantBadge } from './ui-widgets.js';
import { memoCommentDraftKey, loadMemoDraft, normalizeMemoDraft } from '../core/memo-draft-store.js';
import { useMemoDraftAutosave } from './memo-draft-ui.js';
import { pickSearchCategory } from './search-history.js';
const localTodaySeoul = (n) => window.GATHER_APP_UTILS?.todaySeoulDateKey?.(n) || '';
const localAddDays = (iso, d) => window.GATHER_APP_UTILS?.addDaysToDateKey?.(iso, d) || iso;

/**
 * Calendar grid, comments, memo card, polls, search (P4-19)
 */

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
const GATHER_APP_CALENDAR_DATA = window.GATHER_APP_CALENDAR_DATA || {};
const GATHER_APP_UTILS = window.GATHER_APP_UTILS || {};
const GATHER_APP_CONSTANTS = window.GATHER_APP_CONSTANTS || {};
const BULK_NO_PARTICIPANT_ID = GATHER_APP_CONSTANTS.BULK_NO_PARTICIPANT_ID || '__none__';
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
function getActiveAvailabilities(calendar) {
  const f = __gatherUiDeps().getActiveAvailabilities || GATHER_APP_UTILS.getActiveAvailabilities;
  return typeof f === 'function' ? f(calendar) : [];
}
function getCalendarPolls(calendar) {
  const f = __gatherUiDeps().getCalendarPolls || GATHER_APP_UTILS.getCalendarPolls;
  return typeof f === 'function' ? f(calendar) : [];
}
function useModalDirtyGuard(...args) {
  return __gatherUiDeps().useModalDirtyGuard(...args);
}
function computeKoreanHolidaysForYear(year) {
  const f = __gatherUiDeps().computeKoreanHolidaysForYear;
  return typeof f === 'function' ? f(year) : [];
}
/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}
function withFirestoreReadTimeout(promise, timeoutMs = 9000) {
  let timer = null;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Firestore search read timed out')), timeoutMs);
  });
  return Promise.race([promise, deadline]).finally(() => { if (timer) clearTimeout(timer); });
}

function getStoredChatParticipantId(...args) {
  const fn = (window.GATHER_APP_NOTIFICATIONS || {}).getStoredChatParticipantId;
  return typeof fn === 'function' ? fn(...args) : '';
}
function formatCommentDate(...args) {
  const f = __gatherUiDeps().formatCommentDate || GATHER_APP_UTILS.formatCommentDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatDateWithDayName(...args) {
  const f = __gatherUiDeps().formatDateWithDayName || GATHER_APP_UTILS.formatDateWithDayName;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatPollDeadline(...args) {
  const f = __gatherUiDeps().formatPollDeadline || GATHER_APP_UTILS.formatPollDeadline;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getActivePollOptions(...args) {
  const f = __gatherUiDeps().getActivePollOptions || GATHER_APP_UTILS.getActivePollOptions;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isPollClosed(...args) {
  const f = __gatherUiDeps().isPollClosed || GATHER_APP_UTILS.isPollClosed;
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
function computeCalendarSearchMatches(...args) {
  const f = __gatherUiDeps().computeCalendarSearchMatches || GATHER_APP_UTILS.computeCalendarSearchMatches;
  return typeof f === 'function' ? f(...args) : undefined;
}
function describeImageProcessingFailures(...args) {
  const f = __gatherUiDeps().describeImageProcessingFailures || GATHER_APP_UTILS.describeImageProcessingFailures;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatLogTimestamp(...args) {
  const f = __gatherUiDeps().formatLogTimestamp || GATHER_APP_UTILS.formatLogTimestamp;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getImageFilesFromClipboardEvent(...args) {
  const f = __gatherUiDeps().getImageFilesFromClipboardEvent || GATHER_APP_UTILS.getImageFilesFromClipboardEvent;
  return typeof f === 'function' ? f(...args) : undefined;
}
function processImageFilesSequentially(...args) {
  const f = __gatherUiDeps().processImageFilesSequentially || GATHER_APP_UTILS.processImageFilesSequentially;
  return typeof f === 'function' ? f(...args) : undefined;
}
const KOREAN_LUNAR_HOLIDAY_DATES = GATHER_APP_CALENDAR_DATA.KOREAN_LUNAR_HOLIDAY_DATES || {};
function getKoreanSolarTermsForYear(...args) {
  const f = __gatherUiDeps().getKoreanSolarTermsForYear || GATHER_APP_UTILS.getKoreanSolarTermsForYear;
  return typeof f === 'function' ? f(...args) : undefined;
}
function useTapRevealedMsgId(...args) {
  const f = __gatherUiDeps().useTapRevealedMsgId || GATHER_APP_UTILS.useTapRevealedMsgId;
  if (typeof f === 'function') return f(...args);
  const React = window.React;
  const [revealedId, setRevealedId] = React.useState(null);
  React.useEffect(() => {
    let timer = null;
    // See useTapRevealedMsgId in app-ui-hooks.js: ignore the compatibility mousedown that
    // follows touchend/pointerup so one tap leaves edit/reply visible until the next tap.
    let ignoreMouseUntil = 0;
    const noteTouch = () => {
      ignoreMouseUntil = Date.now() + 800;
    };
    const handler = e => {
      if (e.type === 'touchstart') noteTouch();
      if (e.type === 'mousedown' && Date.now() < ignoreMouseUntil) return;
      if (e.target && e.target.closest && e.target.closest('.msg-actions-group, .msg-actions-group-inline')) {
        return;
      }
      const target = e.target && e.target.closest ? e.target.closest('[data-msg-row-id]') : null;
      const id = target ? target.getAttribute('data-msg-row-id') : null;
      setRevealedId(prev => (prev === id ? null : id));
      if (timer) clearTimeout(timer);
      if (id) {
        timer = setTimeout(() => setRevealedId(null), 4000);
      }
    };
    const passive = { passive: true };
    document.addEventListener('touchstart', handler, passive);
    document.addEventListener('touchend', noteTouch, passive);
    document.addEventListener('touchcancel', noteTouch, passive);
    document.addEventListener('mousedown', handler);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('touchstart', handler, passive);
      document.removeEventListener('touchend', noteTouch, passive);
      document.removeEventListener('touchcancel', noteTouch, passive);
      document.removeEventListener('mousedown', handler);
    };
  }, []);
  return revealedId;
}
function getConfirmedMeetings(...args) {
  const f = __gatherUiDeps().getConfirmedMeetings || GATHER_APP_UTILS.getConfirmedMeetings;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAnniversariesForDate(...args) {
  const f = __gatherUiDeps().getAnniversariesForDate || GATHER_APP_UTILS.getAnniversariesForDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function renderChatMessageBody(...args) {
  const f = __gatherUiDeps().renderChatMessageBody || GATHER_APP_UTILS.renderChatMessageBody;
  return typeof f === 'function' ? f(...args) : undefined;
}
function parseTextWithLinks(...args) {
  const f = __gatherUiDeps().parseTextWithLinks || GATHER_APP_UTILS.parseTextWithLinks;
  return typeof f === 'function' ? f(...args) : undefined;
}
function highlightKeyword(...args) {
  const f = __gatherUiDeps().highlightKeyword || GATHER_APP_UTILS.highlightKeyword;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getChatLastReadTimestamp(...args) {
  const f = __gatherUiDeps().getChatLastReadTimestamp || GATHER_APP_UTILS.getChatLastReadTimestamp;
  return typeof f === 'function' ? f(...args) : undefined;
}
function setChatLastReadTimestamp(...args) {
  const f = __gatherUiDeps().setChatLastReadTimestamp || GATHER_APP_UTILS.setChatLastReadTimestamp;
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
function getPollOptionVoterIds(...args) {
  const f = __gatherUiDeps().getPollOptionVoterIds || GATHER_APP_UTILS.getPollOptionVoterIds;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getAnniversaryDisplayColor(...args) {
  const f = __gatherUiDeps().getAnniversaryDisplayColor || GATHER_APP_UTILS.getAnniversaryDisplayColor;
  return typeof f === 'function' ? f(...args) : undefined;
}


// Shared text style for anniversary/festival badges: pale tinted background (set by the
// caller) with the category color itself as the text color, wrapping up to 2 lines when the
// title doesn't fit -- text-align/text-align-last left-aligns the first line and right-aligns
// the (possibly different) last line, so a title cut across two lines still shows both its
// start and its end at a glance instead of only the start.
function ANNIVERSARY_BADGE_TEXT_STYLE(displayColor) {
  return {
    flex: '0 1 auto',
    minWidth: 0,
    fontSize: 'var(--font-size-2xs)',
    fontWeight: 800,
    color: displayColor,
    lineHeight: 1.3,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  };
}

export function CalendarGrid({
  anniversaries = [],
  calendar,
  isLoading = false,
  monthDate,
  onPrevMonth,
  onNextMonth,
  onToday,
  onJumpToMonth,
  onSelectDate,
  compact = false,
  onMoveAvailability,
  onParticipantClick
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const CalendarCheckIcon = __comp.CalendarCheckIcon || __deps.CalendarCheckIcon;
  const CoinIcon = __comp.CoinIcon || __deps.CoinIcon;
  const CakeIcon = __comp.CakeIcon || __deps.CakeIcon;
  const BalloonIcon = __comp.BalloonIcon || __deps.BalloonIcon;
  const ConfettiIcon = __comp.ConfettiIcon || __deps.ConfettiIcon;
  const TicketsPlaneIcon = __comp.TicketsPlaneIcon || __deps.TicketsPlaneIcon;
  const MessageCircleMoreIcon = __comp.MessageCircleMoreIcon || __deps.MessageCircleMoreIcon;
  const CookingPotIcon = __comp.CookingPotIcon || __deps.CookingPotIcon;
  const BaseballIcon = __comp.BaseballIcon || __deps.BaseballIcon;
  const BasketballIcon = __comp.BasketballIcon || __deps.BasketballIcon;
  const VolleyballIcon = __comp.VolleyballIcon || __deps.VolleyballIcon;
  const SoccerBallIcon = __comp.SoccerBallIcon || __deps.SoccerBallIcon;
  const HandballIcon = __comp.HandballIcon || __deps.HandballIcon;
  const ClapperboardIcon = __comp.ClapperboardIcon || __deps.ClapperboardIcon;
  const ParticipantBadge = __comp.ParticipantBadge || __deps.ParticipantBadge || WidgetParticipantBadge;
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
    const iconMap = {
      '🎂': CakeIcon, '🎈': BalloonIcon, '🎉': ConfettiIcon, '✈️': TicketsPlaneIcon, '💬': MessageCircleMoreIcon,
      '⚾': BaseballIcon, '🏀': BasketballIcon, '🏐': VolleyballIcon, '⚽': SoccerBallIcon, '🤾': HandballIcon,
      '🎬': ClapperboardIcon
    };
    const Icon = iconMap[ann.icon];
    return Icon ? /*#__PURE__*/React.createElement(Icon, { size }) : ann.icon;
  };
  const getActiveParticipants = __deps.getActiveParticipants;

  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const [isPickerOpen, setIsPickerOpen] = React.useState(false);
  const [pickerYear, setPickerYear] = React.useState(year);
  const [pickerMonth, setPickerMonth] = React.useState(month);

  // Water-ripple hover effect (replaces the old bordered-box hover): a single delegated
  // pointer listener on the whole grid, not one per cell, updates --mx/--my (the pointer's
  // position within whichever cell it's currently over) so that cell's CSS radial-gradient
  // glow can track it. Ripples themselves follow the classic "material ripple" codepen
  // technique (https://codepen.io/LukeDiamantopoulos/pen/xXpaRj): a real span is appended
  // to the cell, sized/positioned in JS so it can grow to fully cover the cell, then a class
  // toggle drives its CSS transform/opacity transition; the span removes itself on
  // transitionend rather than living as a fixed-size pseudo-element. The origin is snapped to
  // whichever edge of the cell the pointer's entry coordinate is closest to, so the ripple
  // reads as entering from that boundary rather than blooming from an arbitrary point inside
  // the cell. Reading clientX/Y and writing the custom properties straight to the DOM (not
  // through React state) keeps this at native mousemove frequency without triggering a
  // re-render on every pixel of movement.
  const daysGridRef = React.useRef(null);
  React.useEffect(() => {
    const grid = daysGridRef.current;
    if (!grid || typeof window === 'undefined') return undefined;
    if (window.matchMedia && window.matchMedia('(hover: none)').matches) return undefined;
    let lastCell = null;
    const updatePosition = (cell, clientX, clientY) => {
      const rect = cell.getBoundingClientRect();
      const mx = ((clientX - rect.left) / rect.width) * 100;
      const my = ((clientY - rect.top) / rect.height) * 100;
      cell.style.setProperty('--mx', `${mx}%`);
      cell.style.setProperty('--my', `${my}%`);
    };
    const spawnRipple = (cell, clientX, clientY) => {
      const rect = cell.getBoundingClientRect();
      let x = clientX - rect.left;
      let y = clientY - rect.top;
      // Snap the origin onto whichever edge the pointer is nearest to -- that's the boundary
      // it actually crossed to enter this cell -- instead of leaving it at the raw entry
      // sample, which can land a few px inside depending on mousemove timing.
      const distLeft = x;
      const distRight = rect.width - x;
      const distTop = y;
      const distBottom = rect.height - y;
      const minDist = Math.min(distLeft, distRight, distTop, distBottom);
      if (minDist === distLeft) x = 0;
      else if (minDist === distRight) x = rect.width;
      else if (minDist === distTop) y = 0;
      else y = rect.height;
      // The ripple must grow large enough to fully cover the cell from this origin, so size it
      // to the farthest of the four corners.
      const maxDist = Math.max(
        Math.hypot(x, y),
        Math.hypot(rect.width - x, y),
        Math.hypot(x, rect.height - y),
        Math.hypot(rect.width - x, rect.height - y)
      );
      const diameter = maxDist * 2;
      const ripple = document.createElement('span');
      ripple.className = 'day-cell-ripple';
      ripple.style.width = `${diameter}px`;
      ripple.style.height = `${diameter}px`;
      ripple.style.left = `${x - maxDist}px`;
      ripple.style.top = `${y - maxDist}px`;
      ripple.addEventListener('transitionend', () => ripple.remove(), { once: true });
      cell.appendChild(ripple);
      // Force layout before adding the active class so the scale/opacity transition actually
      // runs instead of starting from its already-active end state.
      void ripple.offsetWidth;
      ripple.classList.add('is-active');
    };
    const handleMove = (clientX, clientY, target) => {
      const cell = target && target.closest ? target.closest('.day-cell') : null;
      if (!cell || !grid.contains(cell)) {
        lastCell = null;
        return;
      }
      if (cell !== lastCell) {
        updatePosition(cell, clientX, clientY);
        spawnRipple(cell, clientX, clientY);
        lastCell = cell;
      } else {
        updatePosition(cell, clientX, clientY);
      }
    };
    const onMouseMove = e => handleMove(e.clientX, e.clientY, e.target);
    const onMouseLeave = () => {
      lastCell = null;
    };
    const onTouchMove = e => {
      const touch = e.touches && e.touches[0];
      if (!touch) return;
      handleMove(touch.clientX, touch.clientY, document.elementFromPoint(touch.clientX, touch.clientY));
    };
    grid.addEventListener('mousemove', onMouseMove);
    grid.addEventListener('mouseleave', onMouseLeave);
    grid.addEventListener('touchmove', onTouchMove, { passive: true });
    grid.addEventListener('touchend', onMouseLeave);
    return () => {
      grid.removeEventListener('mousemove', onMouseMove);
      grid.removeEventListener('mouseleave', onMouseLeave);
      grid.removeEventListener('touchmove', onTouchMove);
      grid.removeEventListener('touchend', onMouseLeave);
    };
  }, [monthDate]);

  // Touch equivalent of the desktop-only HTML5 draggable/onDragStart/onDrop badge-move below --
  // native Drag-and-Drop never fires from touch input on any mobile browser, so without this a
  // participant badge simply couldn't be moved between dates on a phone at all. Implemented as a
  // long-press-then-drag gesture (not a plain touchmove-drag) specifically so a normal vertical
  // scroll that happens to start on a badge still scrolls the page instead of accidentally
  // grabbing it -- touchDragRef tracks the pending/active gesture, isTouchDragging mirrors
  // whether it's actually dragging (vs. just pressed) for the body touch-action lock below, and
  // touchDropTargetDate is which day-cell is currently under the finger (for the highlight).
  const TOUCH_LONG_PRESS_MS = 350;
  const TOUCH_MOVE_CANCEL_PX = 10;
  const touchDragRef = React.useRef(null);
  const justTouchDraggedRef = React.useRef(false);
  const [isTouchDragging, setIsTouchDragging] = React.useState(false);
  const [touchDragBadge, setTouchDragBadge] = React.useState(null); // { name, color, x, y } | null
  const [touchDropTargetDate, setTouchDropTargetDate] = React.useState(null);

  // touch-action:'auto' stays in effect (native scroll works normally) until the long-press
  // actually fires -- see handleBadgeTouchStart below, which is also the only place drag state
  // gets created, so the browser never fights a scroll gesture that never intended to be a drag.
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

  const findDayCellDateAt = (x, y) => {
    const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
    const cell = el && typeof el.closest === 'function' ? el.closest('.day-cell') : null;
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
    // Cleared on the next tick rather than immediately -- the browser's compatibility click (if
    // any survives touchend's preventDefault below) fires essentially synchronously after, and
    // the badge's onClick checks this flag to avoid also opening the participant view right
    // after a drag-to-move.
    setTimeout(() => { justTouchDraggedRef.current = false; }, 300);
    if (targetDate && targetDate !== state.sourceDate && typeof onMoveAvailability === 'function') {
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
      timer: null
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

  const handleBadgeTouchMove = event => {
    const state = touchDragRef.current;
    if (!state) return;
    const touch = Array.from(event.touches).find(t => t.identifier === state.touchId);
    if (!touch) return;
    if (!state.dragging) {
      const dx = Math.abs(touch.clientX - state.startX);
      const dy = Math.abs(touch.clientY - state.startY);
      if (dx > TOUCH_MOVE_CANCEL_PX || dy > TOUCH_MOVE_CANCEL_PX) {
        // Moved before the long-press committed -- this is a normal scroll/swipe, not a drag.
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

  const calendarSwipe = useCalendarMonthSwipe({
    onMonthDelta: delta => {
      if (delta > 0) onNextMonth?.();
      else onPrevMonth?.();
    },
    isInteractionLocked: () => isTouchDragging || Boolean(touchDragRef.current?.dragging)
  });

  // Sync picker values when month navigates externally
  React.useEffect(() => {
    setPickerYear(year);
    setPickerMonth(month);
  }, [year, month]);
  const handlePickerApply = () => {
    onJumpToMonth(pickerYear, pickerMonth);
    setIsPickerOpen(false);
  };
  const MONTH_NAMES = Array.isArray(GATHER_APP_CALENDAR_DATA.MONTH_NAMES) ? GATHER_APP_CALENDAR_DATA.MONTH_NAMES : ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const prevLastDate = new Date(year, month, 0).getDate();
  const days = [];

  // Fill previous month days
  for (let i = firstDay - 1; i >= 0; i--) {
    const d = prevLastDate - i;
    const prevMonthDate = new Date(year, month - 1, d);
    const dateStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}-${String(prevMonthDate.getDate()).padStart(2, '0')}`;
    days.push({
      dayNum: d,
      dateStr,
      isCurrentMonth: false
    });
  }

  // Fill current month days
  for (let i = 1; i <= lastDate; i++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
    days.push({
      dayNum: i,
      dateStr,
      isCurrentMonth: true
    });
  }

  // Fill next month days to complete the 7-column grid
  const totalCells = Math.ceil(days.length / 7) * 7;
  const nextDaysNeeded = totalCells - days.length;
  for (let i = 1; i <= nextDaysNeeded; i++) {
    const nextMonthDate = new Date(year, month + 1, i);
    const dateStr = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}-${String(nextMonthDate.getDate()).padStart(2, '0')}`;
    days.push({
      dayNum: i,
      dateStr,
      isCurrentMonth: false
    });
  }
  // Multi-day (연일) festival/event anniversaries render as one connected bar spanning the day
  // cells they cover within a week row, instead of a separate badge repeated on each day -- a
  // bar can't visually cross a week-row boundary in a grid, so each row gets its own segment of
  // a given festival. Rendered as extra .days-grid children with explicit grid placement (see
  // festivalBars.map below) rather than nested inside any single day-cell, since day-cell has
  // overflow:hidden and would clip a bar extending past its own box into the grid gap.
  const festivalBars = React.useMemo(() => {
    const bars = [];
    const rowCount = Math.ceil(days.length / 7);
    for (let row = 0; row < rowCount; row++) {
      const rowDays = days.slice(row * 7, row * 7 + 7);
      const byId = new Map();
      rowDays.forEach((day, col) => {
        getAnniversariesForDate(day.dateStr, anniversaries).forEach(ann => {
          if (ann.type !== 'range') return;
          if (!byId.has(ann.id)) byId.set(ann.id, { ...ann, row, startCol: col, endCol: col });
          else byId.get(ann.id).endCol = col;
        });
      });
      byId.forEach(bar => bars.push(bar));
    }
    // A festival spanning multiple week rows produces one bar segment per row above -- number
    // them in row order (0, 1, 2...) per festival id so alternating weeks can alternate their
    // icon+text alignment (1st week left, 2nd week right, 3rd week left, ...).
    const spanIndexById = new Map();
    bars.forEach(bar => {
      const nextIndex = spanIndexById.has(bar.id) ? spanIndexById.get(bar.id) + 1 : 0;
      spanIndexById.set(bar.id, nextIndex);
      bar.spanIndex = nextIndex;
    });
    // Total segment count per festival id lets each segment know whether it's the true start,
    // the true end, or a middle link of the chain -- used below to round only the edge that
    // isn't visually continuing into another row (see the border-radius comment near
    // FESTIVAL_BAR_HEIGHT's use).
    const totalSegmentsById = new Map();
    bars.forEach(bar => {
      totalSegmentsById.set(bar.id, (totalSegmentsById.get(bar.id) || 0) + 1);
    });
    bars.forEach(bar => {
      bar.totalSegments = totalSegmentsById.get(bar.id);
      bar.isFirstSegment = bar.spanIndex === 0;
      bar.isLastSegment = bar.spanIndex === bar.totalSegments - 1;
    });
    // Two range-type anniversaries (e.g. a 지역축제 + 문화행사, or a self-made 기념일, registered
    // on overlapping dates) used to render as two bars stacked in the exact same grid cell,
    // painting directly on top of each other. Assign each bar in a row the lowest stack `level`
    // that doesn't collide (by column range) with any bar already assigned in that row -- a
    // greedy interval-graph coloring, same idea a day-grid calendar (e.g. FullCalendar) uses for
    // overlapping multi-day events. Bars are sorted by startCol first so left-to-right visual
    // order stays stable regardless of Map iteration order.
    const barsByRow = new Map();
    bars.forEach(bar => {
      if (!barsByRow.has(bar.row)) barsByRow.set(bar.row, []);
      barsByRow.get(bar.row).push(bar);
    });
    barsByRow.forEach(rowBars => {
      rowBars.sort((a, b) => a.startCol - b.startCol);
      const levelEnds = []; // levelEnds[level] = endCol of the last bar placed at that level
      rowBars.forEach(bar => {
        let level = levelEnds.findIndex(endCol => endCol < bar.startCol);
        if (level === -1) level = levelEnds.length;
        levelEnds[level] = bar.endCol;
        bar.level = level;
      });
    });
    return bars;
  }, [days.map(d => d.dateStr).join('|'), anniversaries]);
  // How many stacked bar rows (see `level` above) each date needs reserved beneath its own
  // content -- the tallest stack any bar covering that date belongs to, so a same-day regular
  // anniversary badge stacks above every bar instead of being covered by the topmost one.
  const festivalCoveredDates = React.useMemo(() => {
    const map = new Map();
    festivalBars.forEach(bar => {
      for (let col = bar.startCol; col <= bar.endCol; col++) {
        const day = days[bar.row * 7 + col];
        if (!day) continue;
        map.set(day.dateStr, Math.max(map.get(day.dateStr) || 0, bar.level + 1));
      }
    });
    return map;
  }, [festivalBars]);
  // Matches the single-line ellipsis title in ANNIVERSARY_BADGE_TEXT_STYLE.
  const FESTIVAL_BAR_HEIGHT = 24;
  // Mobile-only plain-color line (see festivalBars.flatMap below) -- no icon, no text, just a
  // thin bar, half the height of the day-cell's own participant dot on mobile (.days-grid
  // .participant-badge in app.css): both title text and any icon (SVG or emoji) are unreadable
  // at that width anyway, so this stays as compact as possible.
  const FESTIVAL_BAR_HEIGHT_MOBILE = 4;
  // Overlapping-date bars stack via marginBottom = level * height, which left adjacent levels
  // touching with zero visual separation. A small fixed gap between stacked levels makes each
  // bar read as a distinct badge instead of one solid block.
  const FESTIVAL_BAR_STACK_GAP = 2;
  const availMap = React.useMemo(() => getActiveAvailabilities(calendar).reduce((acc, entry) => {
    if (!acc[entry.date]) acc[entry.date] = [];
    acc[entry.date].push(entry);
    return acc;
  }, {}), [calendar.availabilities]);
  const participantsMap = React.useMemo(() => getActiveParticipants(calendar).reduce((acc, p) => {
    acc[p.id] = p;
    return acc;
  }, {}), [calendar.participants]);
  const totalPartCount = Object.keys(participantsMap).length;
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
  const lunarLabelMap = React.useMemo(() => {
    const map = {};
    [year - 1, year, year + 1].forEach(y => {
      const lunar = KOREAN_LUNAR_HOLIDAY_DATES[y];
      if (!lunar) return;
      map[lunar.seollal] = '음력 1.1';
      map[lunar.chuseok] = '음력 8.15';
      map[lunar.buddha] = '음력 4.8';
    });
    return map;
  }, [year]);
  const gridTree = /*#__PURE__*/React.createElement("div", {
    className: "calendar-card",
    style: {
      position: 'relative'
    }
  }, isLoading && /*#__PURE__*/React.createElement("div", {
    className: "calendar-loading-overlay bp-cal-skel",
    role: "status",
    "aria-live": "polite",
    "aria-label": "캘린더를 불러오는 중"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bp-cal-skel-nav",
    "aria-hidden": "true"
  }), /*#__PURE__*/React.createElement("div", {
    className: "bp-cal-skel-grid",
    "aria-hidden": "true"
  }, Array.from({ length: 35 }, (_, index) => /*#__PURE__*/React.createElement("span", {
    key: index,
    className: "bp-cal-skel-cell"
  })))), /*#__PURE__*/React.createElement("div", {
    className: "calendar-nav",
    style: compact ? { flexWrap: 'nowrap' } : undefined
  }, /*#__PURE__*/React.createElement("div", {
    className: "month-display",
    style: {
      cursor: 'pointer',
      userSelect: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '6px'
    },
    onClick: () => setIsPickerOpen(v => !v),
    title: "\uD074\uB9AD\uD558\uC5EC \uB144\uC6D4 \uC774\uB3D9"
  }, compact ? `${String(year).slice(2)}.${String(month + 1).padStart(2, '0')}` : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", {
    className: "month-display-year-full"
  }, `${year}\uB144 `), /*#__PURE__*/React.createElement("span", {
    className: "month-display-year-short"
  }, `${String(year).slice(2)}\uB144 `), `${month + 1}\uC6D4`), /*#__PURE__*/React.createElement("span", {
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
    title: "\uC774\uC804\uB2EC",
    "aria-label": "\uC774\uC804\uB2EC",
    style: { padding: '8px' },
    onClick: () => calendarSwipe.navigateByMonth(-1)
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
    title: "\uC624\uB298",
    "aria-label": "\uC624\uB298",
    style: { padding: '8px' },
    onClick: onToday
  }, /*#__PURE__*/React.createElement(CalendarCheckIcon, null)), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "btn btn-secondary calendar-month-nav-btn",
    title: "\uB2E4\uC74C\uB2EC",
    "aria-label": "\uB2E4\uC74C\uB2EC",
    style: { padding: '8px' },
    onClick: () => calendarSwipe.navigateByMonth(1)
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
  }))))), (() => {
    const sheet = isPickerOpen && /*#__PURE__*/React.createElement("div", {
      className: "bottom-sheet-overlay lds-bd",
      onClick: () => setIsPickerOpen(false)
    }, /*#__PURE__*/React.createElement("div", {
      className: "bottom-sheet",
      onClick: e => e.stopPropagation()
    },
      /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-header" },
        /*#__PURE__*/React.createElement("h4", null, "\uC5F0\uC6D4 \uC120\uD0DD"),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' },
          onClick: () => setIsPickerOpen(false)
        }, "\u2715")
      ),
      /*#__PURE__*/React.createElement("div", { className: "bottom-sheet-body" },
        /*#__PURE__*/React.createElement("div", { style: { marginBottom: '16px' } },
          /*#__PURE__*/React.createElement("label", {
            style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }
          }, "\uB144\uB3C4"),
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-secondary", style: { padding: '4px 10px', fontSize: 'var(--font-size-base)' },
              onClick: () => setPickerYear(y => y - 1)
            }, "\u25C0"),
            /*#__PURE__*/React.createElement("span", {
              style: { fontWeight: 800, fontSize: '1.1rem', minWidth: '60px', textAlign: 'center' }
            }, pickerYear, "\uB144"),
            /*#__PURE__*/React.createElement("button", {
              type: "button", className: "btn btn-secondary", style: { padding: '4px 10px', fontSize: 'var(--font-size-base)' },
              onClick: () => setPickerYear(y => y + 1)
            }, "\u25B6")
          )
        ),
        /*#__PURE__*/React.createElement("div", { style: { marginBottom: '16px' } },
          /*#__PURE__*/React.createElement("label", {
            style: { fontSize: 'var(--font-size-md)', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }
          }, "\uC6D4"),
          /*#__PURE__*/React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' } },
            MONTH_NAMES.map((name, idx) => /*#__PURE__*/React.createElement("button", {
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
        }, pickerYear, "\uB144 ", pickerMonth + 1, "\uC6D4\uB85C \uC774\uB3D9")
      )
    ));
    return sheet && typeof document !== 'undefined' && ReactDOM.createPortal ? ReactDOM.createPortal(sheet, document.body) : sheet;
  })(), /*#__PURE__*/React.createElement("div", {
    className: "calendar-month-swipe-surface",
    "aria-label": "캘린더 월 이동: 좌우로 쓸어 이전 또는 다음 달 보기",
    ...calendarSwipe.surfaceProps
  }, /*#__PURE__*/React.createElement("div", {
    className: calendarSwipe.contentClassName,
    style: calendarSwipe.contentStyle
  }, /*#__PURE__*/React.createElement("div", {
    className: "weekday-grid"
  }, /*#__PURE__*/React.createElement("div", {
    className: "weekday-label sun"
  }, "\uC77C"), /*#__PURE__*/React.createElement("div", {
    className: "weekday-label"
  }, "\uC6D4"), /*#__PURE__*/React.createElement("div", {
    className: "weekday-label"
  }, "\uD654"), /*#__PURE__*/React.createElement("div", {
    className: "weekday-label"
  }, "\uC218"), /*#__PURE__*/React.createElement("div", {
    className: "weekday-label"
  }, "\uBAA9"), /*#__PURE__*/React.createElement("div", {
    className: "weekday-label"
  }, "\uAE08"), /*#__PURE__*/React.createElement("div", {
    className: "weekday-label sat"
  }, "\uD1A0")), /*#__PURE__*/React.createElement("div", {
    className: "days-grid",
    ref: daysGridRef
  }, [days.map(({
    dayNum,
    dateStr,
    isCurrentMonth
  }, idx) => {
    const todayStr = localTodaySeoul();
    const isToday = isCurrentMonth && dateStr === todayStr;
    const entries = (availMap[dateStr] || []).filter(e => participantsMap[e.participantId] || e.participantId === BULK_NO_PARTICIPANT_ID);
    const uniqueActiveParts = new Set(entries.filter(e => participantsMap[e.participantId]).map(e => e.participantId));
    const isAllAvailable = totalPartCount > 0 && uniqueActiveParts.size === totalPartCount;
    const holidayNames = holidayMap[dateStr];
    const isHoliday = !!holidayNames && holidayNames.length > 0;
    const lunarLabel = lunarLabelMap[dateStr];
    const isConfirmed = isDateConfirmedMeeting(calendar, dateStr);
    const hasExpenses = (() => {
      const entry = getConfirmedMeetings(calendar).find(m => m.date === dateStr);
      return entry && Array.isArray(entry.expenses) && entry.expenses.length > 0;
    })();
    const solarTermName = !isHoliday && !isAllAvailable ? solarTermMap[dateStr] : null;
    // Range-type (연일 festival/event) anniversaries are excluded here -- they render as a
    // connected bar overlay (see festivalBars above) instead of a per-day badge.
    const cellAnns = getAnniversariesForDate(dateStr, anniversaries).filter(ann => ann.type !== 'range');
    const hasHeundeulDosirak = cellAnns.some(isHeundeulDosirakAnn);
    const festivalStackDepth = festivalCoveredDates.get(dateStr) || 0;
    // Holiday name stays visible (red date styling), but when the day is also a confirmed
    // meeting we append ·확정 -- otherwise users only see '개천절' and re-tap 모임확정,
    // which toggles the confirmation OFF. Then '전원', then solar term.
    const holidayLabel = isHoliday ? holidayNames.join('·') : '';
    // Holiday name stays red; when also confirmed, ·확정 is a nested purple span so both
    // statuses remain readable. Non-holiday confirmed days keep plain purple '확정'.
    const cornerText = isHoliday
      ? holidayLabel
      : isConfirmed ? '확정' : isAllAvailable ? '전원' : solarTermName;
    const cornerColor = isHoliday ? '#EF4444' : isConfirmed ? 'var(--a-brand, #7C3AED)' : isAllAvailable ? 'var(--status-green)' : '#94A3B8';
    const cornerTitle = isHoliday
      ? ((lunarLabel ? `${holidayNames.join(', ')} (${lunarLabel})` : holidayNames.join(', ')) + (isConfirmed ? ' · 확정' : ''))
      : (isConfirmed ? '모임 확정' : undefined);
    const columnDow = idx % 7; // 0=Sun .. 6=Sat, since each week row starts on Sunday
    const isSunday = columnDow === 0;
    const isTouchDropTarget = isTouchDragging && touchDropTargetDate === dateStr;
    return /*#__PURE__*/React.createElement("div", {
      key: idx,
      className: `day-cell ${isCurrentMonth ? '' : 'other-month'} ${isConfirmed ? 'confirmed-meeting' : isAllAvailable ? 'all-available' : ''}${hasHeundeulDosirak ? ' day-cell-ann-jiggle' : ''}`,
      "data-date-str": dateStr,
      // Explicit grid placement (rather than relying on auto-flow) so a festival-bar overlay
      // (see festivalBars below), which must also use explicit placement to span multiple
      // columns, can share this exact cell instead of the grid's auto-placement treating the
      // bar's reserved cells as occupied and shifting every subsequent day-cell over.
      style: {
        gridRowStart: Math.floor(idx / 7) + 1,
        gridColumnStart: (idx % 7) + 1,
        ...(isTouchDropTarget ? { outline: '2px solid var(--accent-primary)', outlineOffset: '-2px' } : {}),
        "--cell-index": idx
      },
      onClick: event => {
        if (calendarSwipe.justSwipedRef.current) return;
        // LDS v5.9 §32-2 그 자리에서 펼치기 — 누른 날짜 칸에서 일정 상세 시트가 이어서 펼쳐진다.
        const M = window.LDSMotion || window.LdsMotion;
        if (M && M.expandInPlace && event && event.currentTarget) {
          M.expandInPlace(event.currentTarget, () => new Promise(res => {
            onSelectDate(dateStr);
            requestAnimationFrame(() => requestAnimationFrame(res));
          }), { target: '.modal-overlay .modal-container' });
        } else {
          onSelectDate(dateStr);
        }
      },
      onDragOver: event => {
        event.preventDefault();
      },
      onDrop: event => {
        event.preventDefault();
        event.stopPropagation();
        try {
          const rawData = event.dataTransfer.getData('text/plain');
          if (!rawData) return;
          const data = JSON.parse(rawData);
          if (data.sourceDate === dateStr) return;
          if (typeof onMoveAvailability === 'function') {
            onMoveAvailability(data.entryReferId, data.sourceDate, dateStr, data.participantId, data.participantName);
          }
        } catch (err) {
          console.error('Drop error:', err);
        }
      }
    },
      /* Day cell header row (Date number & holiday/corner label) */
      /*#__PURE__*/React.createElement("div", {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '4px',
          width: '100%'
        }
      },
        /* Left: Date number & Coin icon */
        /*#__PURE__*/React.createElement("div", {
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            flexShrink: 0
          }
        },
          /*#__PURE__*/React.createElement("span", {
            className: isToday ? "day-number day-number-today" : "day-number",
            style: isToday ? {
              backgroundColor: '#3B82F6',
              color: '#FFFFFF',
              borderRadius: '50%',
              fontWeight: '800',
              boxShadow: '0 2px 4px rgba(59, 130, 246, 0.4)',
              flexShrink: 0
            } : isHoliday || isSunday ? {
              color: '#EF4444',
              fontWeight: '800',
              flexShrink: 0
            } : { flexShrink: 0 }
          }, dayNum),
          hasExpenses && /*#__PURE__*/React.createElement(CoinIcon, null)
        ),
        /* Right: Holiday / status label */
        cornerText && /*#__PURE__*/React.createElement("span", {
          className: `day-corner-label${isHoliday ? ' is-holiday' : ''}${isAllAvailable ? ' is-all-available' : ''}`,
          title: cornerTitle,
          style: {
            fontSize: 'var(--font-size-2xs)',
            fontWeight: isHoliday || isAllAvailable ? 800 : 600,
            color: cornerColor,
            lineHeight: 1.2,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            textAlign: 'right'
          }
        }, cornerText, isHoliday && isConfirmed ? /*#__PURE__*/React.createElement("span", {
          style: {
            color: 'var(--v2-accent, #7C3AED)'
          }
        }, "·확정") : null)
      ),

      /* Middle: Schedule badges container */
      /*#__PURE__*/React.createElement("div", {
        className: "badges-container"
      }, entries.map(e => {
        const isNone = e.participantId === BULK_NO_PARTICIPANT_ID;
        const p = isNone
          ? { id: BULK_NO_PARTICIPANT_ID, name: '일정', color: '#94A3B8' }
          : participantsMap[e.participantId];
        if (!p) return null;
        return /*#__PURE__*/React.createElement(ParticipantBadge, {
          key: p.id + (e.id || e.date || ''),
          participant: p,
          asDot: true,
          style: { cursor: 'pointer' },
          draggable: !isNone,
          onDragStart: isNone ? undefined : (event => {
            event.stopPropagation();
            event.dataTransfer.setData('text/plain', JSON.stringify({
              entryReferId: e.id,
              sourceDate: dateStr,
              participantId: e.participantId,
              participantName: p.name
            }));
          }),
          onTouchStart: isNone ? undefined : (event => { event.stopPropagation(); handleBadgeTouchStart(event, e, p, dateStr); }),
          onTouchMove: isNone ? undefined : (event => { event.stopPropagation(); handleBadgeTouchMove(event); }),
          onTouchEnd: isNone ? undefined : (event => { event.stopPropagation(); handleBadgeTouchEnd(event); }),
          onTouchCancel: isNone ? undefined : (event => { event.stopPropagation(); handleBadgeTouchCancel(); }),
          onClick: event => {
            event.stopPropagation();
            if (justTouchDraggedRef.current) return;
            if (!isNone && typeof onParticipantClick === 'function') {
              onParticipantClick(p.name, dateStr);
            } else if (typeof onSelectDate === 'function') {
              onSelectDate(dateStr);
            }
          },
          title: e.note ? `${p.name}: ${e.note}` : p.name
        }, /*#__PURE__*/React.createElement("span", {
          className: "badge-name"
        }, /^[가-힣]{3,4}$/.test(String(p.name || '').trim()) ? String(p.name).trim().slice(1) : p.name));
      })),

      /* PC Anniversary Badge (desktop-only, soft banner cards at the bottom of schedules) */
      cellAnns.length > 0 && /*#__PURE__*/React.createElement("div", {
        className: `day-anniversary-desktop${hasHeundeulDosirak ? ' day-ann-jiggle-row' : ''}`,
        style: {
          flexDirection: 'column',
          gap: '2px',
          width: '100%',
          marginTop: 'auto',
          paddingTop: '8px',
          pointerEvents: 'none',
          overflow: hasHeundeulDosirak ? 'visible' : undefined
        }
      }, cellAnns.map((ann, aIdx) => {
        const displayColor = getAnniversaryDisplayColor(ann, calendar);
        const isHeundeul = isHeundeulDosirakAnn(ann);
        return /*#__PURE__*/React.createElement("div", {
          key: ann.id || aIdx,
          className: isHeundeul ? 'day-anniversary-badge-jiggle' : undefined,
          style: {
            height: '24px',
            minHeight: '24px',
            backgroundColor: `${displayColor}22`,
            padding: '3px 8px',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            alignItems: 'center',
            // Single-day anniversary badges always stay left-aligned (only a multi-week
            // festival bar alternates left/right by week -- see festivalBars below).
            justifyContent: 'flex-start',
            gap: '4px',
            width: '100%',
            boxSizing: 'border-box',
            color: displayColor,
            overflow: isHeundeul ? 'visible' : undefined
          }
        }, renderAnniversaryIcon(ann, isHeundeul ? 17 : 12), /*#__PURE__*/React.createElement("span", {
          style: ANNIVERSARY_BADGE_TEXT_STYLE(displayColor)
        }, ann.title));
      })),

      /* Mobile Anniversary Icon Badge (mobile-only, circular icons containing emoji with participant color) */
      cellAnns.length > 0 && /*#__PURE__*/React.createElement("div", {
        className: `day-anniversary-mobile${hasHeundeulDosirak ? ' day-ann-jiggle-row' : ''}`,
        style: {
          gap: '3px',
          justifyContent: 'center',
          width: '100%',
          marginTop: 'auto',
          paddingTop: '6px',
          pointerEvents: 'none',
          boxSizing: 'border-box',
          flexWrap: 'wrap',
          overflow: hasHeundeulDosirak ? 'visible' : undefined
        }
      }, cellAnns.map((ann, aIdx) => {
        const displayColor = getAnniversaryDisplayColor(ann, calendar);
        const isHeundeul = isHeundeulDosirakAnn(ann);
        // 흔들도시락은 애니메이션이 붙은 특수 아이콘이라 원형 그대로 유지한다. 일반 기념일은
        // 아이콘 없는 캡슐(막대) 모양인데, 하루짜리든 연일(festival-bar)이든 두께가 똑같아
        // 보여야 하므로 FESTIVAL_BAR_HEIGHT_MOBILE과 동일한 값을 쓴다 -- 참여자 점과도
        // 혼동되지 않는다(원형이 아니라 셀 가로폭을 꽉 채우는 막대라서).
        const badgeSize = isHeundeul ? 18 : FESTIVAL_BAR_HEIGHT_MOBILE;
        return /*#__PURE__*/React.createElement("div", {
          key: ann.id || aIdx,
          title: ann.title,
          className: isHeundeul ? 'day-anniversary-badge-jiggle' : undefined,
          style: isHeundeul ? {
            width: `${badgeSize}px`,
            height: `${badgeSize}px`,
            borderRadius: '50%',
            backgroundColor: displayColor,
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 'var(--font-size-2xs)',
            flexShrink: 0,
            overflow: 'visible'
          } : {
            width: '100%',
            height: `${badgeSize}px`,
            borderRadius: 'var(--radius-full)',
            backgroundColor: displayColor,
            flexShrink: 0
          }
        }, isHeundeul ? renderAnniversaryIcon(ann, 10) : null);
      })),

      /* Reserves room at the bottom of this cell for the festival-bar overlay drawn as a
         separate .days-grid child (see festivalBars below) -- unconditional on cellAnns so it
         also protects plain attendee badges from being covered, not just other anniversaries.
         Sized via CSS custom property + .festival-bar-spacer (app.css) instead of a hardcoded
         desktop-height inline style, so it shrinks to match FESTIVAL_BAR_HEIGHT_MOBILE on small
         viewports -- otherwise every day under a festival bar reserved 24px/level even on mobile,
         where the bar itself is only 8px tall, leaving a large unused gap under the day number. */
      festivalStackDepth > 0 && /*#__PURE__*/React.createElement("div", {
        className: "festival-bar-spacer",
        style: { '--festival-stack-depth': festivalStackDepth, flexShrink: 0, width: '100%' }
      })
    );
  }), festivalBars.flatMap(bar => {
    const displayColor = getAnniversaryDisplayColor(bar, calendar);
    const gridPlacementStyle = {
      gridRowStart: bar.row + 1,
      gridColumnStart: bar.startCol + 1,
      gridColumnEnd: bar.endCol + 2,
      alignItems: 'flex-end',
      pointerEvents: 'none',
      boxSizing: 'border-box',
      // .day-cell has position:relative, so it always paints in the positioned-elements
      // layer above any position:static sibling regardless of DOM order -- without also
      // being positioned here, this bar would render invisibly underneath every day-cell.
      position: 'relative',
      zIndex: 1,
      // A grid item's automatic minimum width defaults to its content's min-content size
      // (here, the unwrapped title text) unless overridden -- without this, a long title
      // forces its spanned column(s) wide enough to fit the whole word, squeezing every
      // other column in the row down to a sliver. minWidth:0 lets the item shrink to the
      // track's actual size and leaves the inner pill's own overflow/ellipsis to truncate it.
      minWidth: 0
    };
    const borderRadius = bar.totalSegments === 1
      ? 'var(--radius-sm)'
      : bar.isFirstSegment
        ? '8px 0 0 8px'
        : bar.isLastSegment
          ? '0 8px 8px 0'
          : '0';
    return [
      // Tablet/PC: unchanged icon+title banner.
      /*#__PURE__*/React.createElement("div", {
        key: `festival-bar-desktop-${bar.id}-${bar.row}`,
        className: "festival-bar-desktop",
        style: { ...gridPlacementStyle, display: 'flex' }
      }, /*#__PURE__*/React.createElement("div", {
        style: {
          width: '100%',
          height: `${FESTIVAL_BAR_HEIGHT}px`,
          // Bars whose date ranges overlap (see `level` assignment in festivalBars above) stack
          // upward from the bottom of the cell instead of painting on top of each other -- level 0
          // sits flush at the bottom, level 1 sits one bar-height above it, and so on.
          marginBottom: bar.level > 0 ? `${bar.level * (FESTIVAL_BAR_HEIGHT + FESTIVAL_BAR_STACK_GAP)}px` : undefined,
          backgroundColor: `${displayColor}22`,
          borderRadius,
          padding: bar.totalSegments > 1 && bar.isLastSegment ? '3px 10px 3px 8px' : '3px 8px',
          display: 'flex',
          alignItems: 'center',
          // Icon+text renders as one content-sized chunk (not stretched to fill the bar) so this
          // justifyContent can actually move it -- alternates left/right by which week of the
          // festival's span this bar segment is (see spanIndex in festivalBars above).
          justifyContent: bar.spanIndex % 2 === 0 ? 'flex-start' : 'flex-end',
          gap: '4px',
          boxSizing: 'border-box',
          color: displayColor
        }
      }, renderAnniversaryIcon(bar, 12), /*#__PURE__*/React.createElement("span", {
        style: ANNIVERSARY_BADGE_TEXT_STYLE(displayColor)
      }, bar.title))),
      // Mobile: both the title text and any category icon (SVG or emoji) are unreadable/oversized
      // at phone width, so this is now a plain solid-color line with nothing on it -- no icon at
      // all, matching the single-day mobile badge (day-anniversary-mobile above), which dropped
      // its icon for the same reason.
      /*#__PURE__*/React.createElement("div", {
        key: `festival-bar-mobile-${bar.id}-${bar.row}`,
        className: "festival-bar-mobile",
        style: { ...gridPlacementStyle, display: 'none' }
      }, /*#__PURE__*/React.createElement("div", {
        style: {
          width: '100%',
          height: `${FESTIVAL_BAR_HEIGHT_MOBILE}px`,
          marginBottom: bar.level > 0 ? `${bar.level * (FESTIVAL_BAR_HEIGHT_MOBILE + FESTIVAL_BAR_STACK_GAP)}px` : undefined,
          backgroundColor: displayColor,
          borderRadius,
          boxSizing: 'border-box'
        }
      }))
    ];
  })]))));

  // Floating badge that follows the finger while a touch drag is active (see
  // handleBadgeTouchStart above) -- portaled straight to <body> so it renders above everything
  // regardless of where CalendarGrid itself sits in the DOM, and isn't affected by any ancestor
  // establishing its own containing block (transform/filter/etc. would otherwise break a plain
  // position:fixed descendant).
  const touchDragIndicator = touchDragBadge && typeof document !== 'undefined' && ReactDOM.createPortal
    ? ReactDOM.createPortal(/*#__PURE__*/React.createElement("div", {
      style: {
        position: 'fixed',
        left: `${touchDragBadge.x}px`,
        top: `${touchDragBadge.y}px`,
        transform: 'translate(-50%, -130%)',
        backgroundColor: touchDragBadge.color,
        color: '#FFFFFF',
        padding: '6px 12px',
        borderRadius: 'var(--radius-full)',
        fontSize: 'var(--font-size-md)',
        fontWeight: 800,
        boxShadow: '0 8px 20px rgba(0,0,0,0.28)',
        pointerEvents: 'none',
        zIndex: 100001,
        whiteSpace: 'nowrap'
      }
    }, touchDragBadge.name), document.body)
    : null;

  return touchDragIndicator
    ? /*#__PURE__*/React.createElement(React.Fragment, null, gridTree, touchDragIndicator)
    : gridTree;
}

export function CommentsSection({
  calendar,
  recentMessages,
  chatMessages = [],
  totalChatCount: totalChatCountProp,
  previewHydrationExhausted = false,
  chatInput,
  setChatInput,
  chatParticipantId,
  setChatParticipantId,
  isChatSheetOpen,
  setIsChatSheetOpen,
  isChatSubmitting,
  chatTextareaRef,
  chatImage: chatImages,
  setChatImage: setChatImages,
  activeLightbox,
  setActiveLightbox,
  onSend,
  onDeleteMessage,
  onEditMessage,
  onMore,
  showToast,
  onPromoteImageUrl,
  onSaveImageTags,
  onSearchTag,
  onDeletePhoto,
  onReplacePhoto,
  onJumpToChatMessage,
  onJumpToMemo,
  onJumpToMeetingDate,
  onGetChatMessageOrdinal,
  onGetGalleryPhotoOrdinal,
  onRequestConfirm
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const ChatSectionIcon = __comp.ChatSectionIcon || __deps.ChatSectionIcon;
  const Lightbox = stableUiComponent('Lightbox', __comp) || __deps.Lightbox;
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon;
  const PencilIcon = __comp.PencilIcon || __deps.PencilIcon;
  const getActiveParticipants = __deps.getActiveParticipants;

  const participants = getActiveParticipants(calendar);
  const participantsMap = participants.reduce((acc, p) => {
    acc[p.id] = p;
    return acc;
  }, {});
  const meetingPhotoMessageIds = React.useMemo(() => {
    const ids = new Set();
    const meetings = typeof getConfirmedMeetings === 'function' ? getConfirmedMeetings(calendar) : [];
    meetings.forEach(meeting => {
      (Array.isArray(meeting?.photos) ? meeting.photos : []).forEach(photo => {
        const messageId = String(photo?.sourceMessageId || '').trim();
        if (!messageId) return;
        const mediaKey = String(photo?.mediaKey || photo?.assetKey || '').trim().toLowerCase();
        const uploadSource = String(photo?.uploadSource || '').trim().toLowerCase();
        const source = String(photo?.source || '').trim().toLowerCase();
        if (!(mediaKey.startsWith('meeting:') || uploadSource === 'meeting' || source === 'meeting')) return;
        ids.add(messageId);
      });
    });
    return ids;
  }, [calendar]);
  const visibleChatMessages = React.useMemo(() => {
    return Array.isArray(chatMessages)
      ? chatMessages.filter(msg => msg && msg.uploadSource !== 'meeting' && msg.uploadSource !== 'gallery' && !meetingPhotoMessageIds.has(msg.id))
      : [];
  }, [chatMessages, meetingPhotoMessageIds]);
  const visibleRecentMessages = React.useMemo(() => {
    return Array.isArray(recentMessages)
      ? recentMessages.filter(msg => msg && msg.uploadSource !== 'meeting' && msg.uploadSource !== 'gallery' && !meetingPhotoMessageIds.has(msg.id))
      : [];
  }, [recentMessages, meetingPhotoMessageIds]);
  const [isCollapsed, setIsCollapsed] = React.useState(true); // default closed
  const revealedMsgId = useTapRevealedMsgId();

  // Total chat count + read/unread badge, tracked locally per calendar (no server-side
  // read state). visibleChatMessages only includes actual chat, not meeting/gallery photo docs.
  const totalChatCount = (typeof totalChatCountProp === 'number' && totalChatCountProp >= visibleChatMessages.length)
    ? totalChatCountProp
    : Math.max(visibleChatMessages.length, typeof totalChatCountProp === 'number' ? totalChatCountProp : 0);
  const latestChatTimestamp = visibleChatMessages.length > 0 ? visibleChatMessages[visibleChatMessages.length - 1].timestamp : 0;
  const [, setLastReadTimestamp] = React.useState(() => getChatLastReadTimestamp(calendar.id));
  React.useEffect(() => {
    setLastReadTimestamp(getChatLastReadTimestamp(calendar.id));
  }, [calendar.id]);
  const toggleCommentsSection = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      if (next === false && latestChatTimestamp > 0) {
        setChatLastReadTimestamp(calendar.id, latestChatTimestamp);
        setLastReadTimestamp(latestChatTimestamp);
      }
      return next;
    });
  };
  const previewSourceMessages = React.useMemo(() => {
    if (visibleChatMessages.length > 0) return visibleChatMessages;
    return Array.isArray(visibleRecentMessages) ? visibleRecentMessages.filter(Boolean).slice().reverse() : [];
  }, [visibleChatMessages, visibleRecentMessages]);
  const previewRecentMessages = React.useMemo(() => {
    return previewSourceMessages.length > 0 ? previewSourceMessages.slice(-5) : [];
  }, [previewSourceMessages]);
  const hasAnyChat = totalChatCount > 0 || previewSourceMessages.length > 0;
  const emptyChatMessage = (totalChatCount > 0 && !previewHydrationExhausted)
    ? '최근 채팅을 불러오는 중…'
    : (hasAnyChat ? '표시할 최근 채팅이 없습니다.' : '등록된 채팅이 없습니다.');
  const openFullChat = (event) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (typeof onMore === 'function') onMore();
  };

  // 일정탭('meeting')/갤러리페이지('gallery')에서 올린 사진은 참조용 실제 채팅 메시지
  // 문서로 저장되지만 채팅 피드에는 노출되지 않아야 함 -- ChatRoomView(ui-chat-room.js)의
  // 같은 필터를 이 메인화면 채팅 미리보기 위젯에도 동일하게 적용.
  const messagesToShow = isCollapsed
    ? previewRecentMessages.slice(-3)
    : previewRecentMessages;

  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    style: { textAlign: 'left' }
  },
  /* Header */
  /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '10px',
      gap: '8px',
      cursor: 'pointer'
    },
    onClick: toggleCommentsSection
  }, /*#__PURE__*/React.createElement("div", {
    className: "summary-title",
    style: { color: 'var(--text-main)', marginBottom: 0, display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }
  }, /*#__PURE__*/React.createElement(ChatSectionIcon, null), "채팅"),
  /*#__PURE__*/React.createElement("div", {
    style: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }
  },
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: openFullChat,
      style: {
        background: 'none',
        border: 'none',
        color: '#3B82F6',
        fontSize: 'var(--font-size-md)',
        fontWeight: 800,
        cursor: 'pointer',
        padding: '4px 6px',
        whiteSpace: 'nowrap'
      }
    }, "전체보기")
  )),
  /* List Background Panel -- one continuous gray canvas the individual white message
     bubbles float on, instead of each message having its own separate gray card */
  /*#__PURE__*/React.createElement("div", {
    style: {
      backgroundColor: 'var(--bg-primary)',
      borderRadius: 'var(--radius-md)',
      padding: '12px',
      minHeight: '48px'
    }
  }, messagesToShow.length === 0 ? /*#__PURE__*/React.createElement("div", {
    style: { color: 'var(--text-muted)', fontSize: 'var(--font-size-base)', padding: '8px 0', textAlign: 'center' }
  }, emptyChatMessage) : /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', flexDirection: 'column', gap: '10px' }
  }, messagesToShow.map(msg => {
    const p = participantsMap[msg.participantId];
    const dateInfo = formatCommentDate(msg.timestamp);
    const isMsgMe = msg.participantId === chatParticipantId;
    const badgeColor = p?.color || '#94A3B8';
    const badgeName = p?.name || '알수없음';

    /* === SHARED ELEMENTS === */
    // linkPreviewOnly=true keeps OG cards compact on the dashboard. File cards still come from
    // renderChatMessageBody once ui-chat-files has registered renderChatFileAttachments; the
    // chip fallback below covers the brief window (or a failed chunk) where that helper is
    // missing so a file-only message never renders as an empty bubble.
    const bodyFromShared = renderChatMessageBody(msg, setActiveLightbox, { maxWidth: '120px', maxHeight: '90px', isMiniChat: true }, '', null, null, true);
    const previewFiles = Array.isArray(msg.fileAttachments) ? msg.fileAttachments.filter(f => f && f.url) : [];
    const hasSharedFileRenderer = !!(window.GATHER_UI_COMPONENTS && typeof window.GATHER_UI_COMPONENTS.renderChatFileAttachments === 'function');
    const fallbackFileChips = (!hasSharedFileRenderer && previewFiles.length > 0)
      ? /*#__PURE__*/React.createElement('div', {
          style: { display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }
        }, previewFiles.map((file, idx) => /*#__PURE__*/React.createElement('div', {
          key: file.id || `${file.url}-${idx}`,
          style: {
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            padding: '6px 10px', borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-primary)',
            fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-main)',
            maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
          },
          title: file.name || '파일'
        }, file.name || '파일')))
      : null;
    const bubbleContent = fallbackFileChips
      ? /*#__PURE__*/React.createElement(React.Fragment, null, bodyFromShared, fallbackFileChips)
      : bodyFromShared;

    const editSvg = PencilIcon
      ? /*#__PURE__*/React.createElement(PencilIcon, { size: 12 })
      : /*#__PURE__*/React.createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '2.5', strokeLinecap: 'round', strokeLinejoin: 'round' },
          /*#__PURE__*/React.createElement('path', { stroke: 'none', d: 'M0 0h24v24H0z', fill: 'none' }),
          /*#__PURE__*/React.createElement('path', { d: 'M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4' }),
          /*#__PURE__*/React.createElement('path', { d: 'M13.5 6.5l4 4' })
        );
    /* === UNIFIED CARD LAYOUT (badge + edit/delete on one header row, full-width bubble
       below, single-line timestamp bottom-right) === */
    return /*#__PURE__*/React.createElement('div', {
      key: msg.id,
      className: `msg-row-hover ${revealedMsgId === msg.id ? 'msg-actions-revealed' : ''}`,
      'data-msg-row-id': msg.id,
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '6px'
      }
    },
      /* Header row: name badge left; timestamp always visible top-right, with
         edit/delete (own messages only) appearing to its right on hover/tap */
      /*#__PURE__*/React.createElement('div', {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }
      },
        /*#__PURE__*/React.createElement('span', {
          style: { backgroundColor: badgeColor, color: '#FFFFFF', padding: '3px 10px', borderRadius: 'var(--radius-full)', fontSize: 'var(--font-size-sm)', fontWeight: 'bold', whiteSpace: 'nowrap' }
        }, badgeName),
        /*#__PURE__*/React.createElement('div', {
          style: { display: 'flex', alignItems: 'center', gap: '6px' }
        },
          /*#__PURE__*/React.createElement('span', {
            style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-light)', whiteSpace: 'nowrap' }
          }, `${dateInfo.dateStr.replace('(', ' (')} ${dateInfo.timeStr}`),
          isMsgMe ? /*#__PURE__*/React.createElement('div', {
            className: 'msg-actions-group-inline',
            style: { display: 'flex', alignItems: 'center', gap: '4px' }
          },
            /* Edit Button */
            /*#__PURE__*/React.createElement('button', {
              type: 'button', onClick: () => onEditMessage && onEditMessage(msg), title: '편집',
              style: { width: '22px', height: '22px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, color: 'var(--text-muted)' }
            }, editSvg),
            /* Delete Button */
            /*#__PURE__*/React.createElement('button', {
              type: 'button', onClick: () => onDeleteMessage && onDeleteMessage(msg), title: '삭제',
              style: { width: '22px', height: '22px', border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }
            }, /*#__PURE__*/React.createElement(TrashIcon, { size: 14 }))
          ) : null
        )
      ),
      /* Full-width bubble with top tail pointing to name badge */
      /*#__PURE__*/React.createElement('div', { style: { position: 'relative', marginTop: '2px' } },
        /* Outer tail (border color) */
        /*#__PURE__*/React.createElement('div', {
          style: { position: 'absolute', top: '-7px', left: '18px', width: 0, height: 0, borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderBottom: '7px solid var(--border-subtle)', zIndex: 2 }
        }),
        /* Inner tail (white fill) */
        /*#__PURE__*/React.createElement('div', {
          style: { position: 'absolute', top: '-5px', left: '19px', width: 0, height: 0, borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderBottom: '6px solid var(--bg-card)', zIndex: 3 }
        }),
        /* Bubble container */
        /*#__PURE__*/React.createElement('div', {
          style: { backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '10px 12px', fontSize: 'var(--font-size-base)', lineHeight: '1.4', color: 'var(--text-main)', wordBreak: 'keep-all', overflowWrap: 'break-word', whiteSpace: 'pre-wrap', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', position: 'relative', zIndex: 1 }
        }, bubbleContent)
      )
    );
  })
  )),
  activeLightbox ? /*#__PURE__*/React.createElement(Lightbox, {
    urls: activeLightbox.urls,
    index: activeLightbox.index,
    meta: activeLightbox.meta,
    onClose: () => setActiveLightbox(null),
    onNavigate: i => setActiveLightbox(prev => prev ? { ...prev, index: i } : prev),
    onPhotoDeleted: activeLightbox.onPhotoDeleted,
    showToast,
    onPromoteImageUrl,
    onSaveImageTags,
    onSearchTag,
    onDeletePhoto,
    onReplacePhoto,
    onJumpToChatMessage,
    onJumpToMemo,
    onJumpToMeetingDate,
    onGetChatMessageOrdinal,
    onGetGalleryPhotoOrdinal,
    onRequestConfirm
  }) : null));
}

// One fold rule for memo comments everywhere a memo is shown (memo page, date sheet, home,
// search): the latest comment is visible (the "is anyone reacting?" signal) and the earlier ones
// sit behind a single 더보기/접기 toggle placed where they unfold, above it.
// While the viewer is writing a comment the whole thread is shown.
export const MEMO_COMMENT_PREVIEW_COUNT = 1;
export function MemoCommentFold({ comments, renderComment, forceExpanded = false }) {
  const React = window.React;
  const [expanded, setExpanded] = React.useState(false);
  const list = Array.isArray(comments) ? comments : [];
  const hiddenCount = Math.max(0, list.length - MEMO_COMMENT_PREVIEW_COUNT);
  const open = expanded || forceExpanded;
  const offset = open || !hiddenCount ? 0 : hiddenCount;
  const visible = list.slice(offset);
  return /*#__PURE__*/React.createElement(React.Fragment, null,
    hiddenCount > 0 && !forceExpanded && /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "memo-comment-fold-toggle",
      "aria-expanded": open,
      "data-stop-card-open": "true",
      onClick: e => { e.stopPropagation(); setExpanded(v => !v); }
    },
      /*#__PURE__*/React.createElement("svg", {
        width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2",
        strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true",
        style: { transform: open ? 'none' : 'rotate(180deg)', transition: 'transform 200ms ease' }
      }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" })),
      open ? '댓글 접기' : `이전 댓글 ${hiddenCount}개 더보기`
    ),
    // Index stays the comment's position in the whole thread so row keys/dividers are stable.
    visible.map((comment, index) => renderComment(comment, index + offset))
  );
}

export function MemoCard({ memo, calendar, onOpenEdit, onTogglePin, onShare, onSelectTag, onCommentsChange, getBorderColor, onRequestConfirm, showToast, effectivePinned, hidePinButton = false, variant = 'page', setActiveLightbox = null, searchQuery = '' }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const ChatParticipantSheet = __comp.ChatParticipantSheet || __deps.ChatParticipantSheet;
  const LinkPreviewCard = __comp.LinkPreviewCard || __deps.LinkPreviewCard;
  const ClickToPlayVideoCard = __comp.ClickToPlayVideoCard || __deps.ClickToPlayVideoCard;
    const MessageCommentIcon = __comp.MessageCommentIcon || __deps.MessageCommentIcon;
  const ParticipantPickerButton = __comp.ParticipantPickerButton || __deps.ParticipantPickerButton || WidgetParticipantPickerButton;
  const PencilIcon = __comp.PencilIcon || __deps.PencilIcon;
  const ShareIcon = __comp.ShareIcon || __deps.ShareIcon;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const AutoGrowTextarea = __comp.AutoGrowTextarea || __deps.AutoGrowTextarea;
  // 'page' = memo-page standard module; 'preview' = main-screen section customization.
  const isPreview = variant === 'preview';
  // The date sheet shows the memo exactly like the memo page: date in the footer, one comment
  // action there (not a second one in the tag row).
  const isPageLayout = variant === 'v2-page' || variant === 'date-modal';
  const sanitizeText = __deps.sanitizeText;
  const extractFirstUrl = __deps.extractFirstUrl;
  const extractAllUrlInfosLoose = __deps.extractAllUrlInfosLoose || __deps.extractAllUrlInfos;

  const imageUrls = memo.imageUrls || [];
  const thumbUrls = memo.thumbUrls || [];
  const memoFirstUrl = extractFirstUrl(memo.text);
  const memoPreviewUrls = (() => {
    const list = memoFirstUrl ? [memoFirstUrl] : [];
    const infos = typeof extractAllUrlInfosLoose === 'function' ? extractAllUrlInfosLoose(memo.text || '') : [];
    infos.forEach(info => { if (info && info.url && !list.includes(info.url)) list.push(info.url); });
    return list;
  })();
  const memoLinkPreviews = Array.isArray(memo.linkPreviews) ? memo.linkPreviews : [];
  const cachedPreviewForUrl = (url) => {
    const fromArr = memoLinkPreviews.find(p => p && p.url === url);
    if (fromArr) return fromArr;
    if (url && memo.linkPreview && (memo.linkPreview.url === url || url === memoFirstUrl)) return memo.linkPreview;
    return null;
  };
  // Per-URL media info so each link preview can show its own "영상 바로보기" when that URL
  // plays inline (YouTube/Vimeo/direct video). A single first-URL flag left later cards looking
  // like plain OG previews with no play button. TikTok stays playsInline:false (opens externally).
  const mediaInfoForUrl = (url) => (url ? getDirectChatMediaInfo(url) : null);
  const memoMediaInfo = mediaInfoForUrl(memoFirstUrl);
  const isInlinePlayableUrl = (url) => {
    const info = mediaInfoForUrl(url);
    return !!(info && info.playsInline);
  };
  const displayMemoText = (() => {
    if (!memo.text) return '';
    if (!(memo.linkPreview || memoLinkPreviews.length || memoMediaInfo || memoPreviewUrls.length)) return memo.text;
    let text = memo.text;
    const infos = typeof extractAllUrlInfosLoose === 'function' ? extractAllUrlInfosLoose(memo.text) : [];
    infos.forEach(info => { if (info && info.raw) text = text.split(info.raw).join(''); });
    if (memoFirstUrl && text === memo.text) text = removeFirstUrl(text);
    return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  })();
  const memoMeta = (() => {
    const value = memo.updatedAt ?? memo.createdAt;
    if (!value) return '';
    const rawValue = value && typeof value.toDate === 'function' ? value.toDate() : value;
    const date = new Date(rawValue);
    if (Number.isNaN(date.getTime())) return '';
    const weekday = ['일', '월', '화', '수', '목', '금', '토'][date.getDay()];
    const pad = value => String(value).padStart(2, '0');
    return `${pad(date.getMonth() + 1)}.${pad(date.getDate())}(${weekday}) ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  })();
  const [openVideoByUrl, setOpenVideoByUrl] = React.useState({});

  // Comments: stored inline on the memo doc as a size-capped array (see hasValidMemoShape in
  // firestore.rules -- comments.size() <= 200, no per-comment shape lock). Composer mirrors the
  // tag-input module's pattern.
  const comments = memo.comments || [];
  const [isCommentComposerOpen, setIsCommentComposerOpen] = React.useState(false);
  const [focusedCommentId, setFocusedCommentId] = React.useState('');
  React.useEffect(() => {
    const read = () => {
      try {
        const params = routeSearchParams(window.location);
        const onMemoScreen = params.get('view') === 'memo' || params.get('tab') === 'memo';
        const targetMemo = params.get('memo') || params.get('memoFocus') || '';
        const comment = params.get('comment') || '';
        setFocusedCommentId(onMemoScreen && targetMemo && String(targetMemo) === String(memo.id) ? String(comment) : '');
      } catch (_) {
        setFocusedCommentId('');
      }
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [memo.id]);
  const [commentText, setCommentText] = React.useState('');
  const [commentParticipantId, setCommentParticipantId] = React.useState(() => getStoredChatParticipantId(calendar?.id, calendar));
  useParticipantSync(React, calendar?.id, setCommentParticipantId);
  const [isCommentPartOpen, setIsCommentPartOpen] = React.useState(false);
  const [editingCommentId, setEditingCommentId] = React.useState(null);
  const [isSavingComment, setIsSavingComment] = React.useState(false);
  const commentInputRef = React.useRef(null);
  // New-comment draft autosave (core/memo-draft-store.js): reopening this memo's composer
  // brings back the half-typed comment; sending it or 취소 clears it. Editing an existing
  // comment is not drafted.
  const commentDraftKey = memoCommentDraftKey(calendar?.id, memo.id);
  const [commentDraftChecked, setCommentDraftChecked] = React.useState(false);
  React.useEffect(() => {
    if (!isCommentComposerOpen || editingCommentId) { setCommentDraftChecked(false); return; }
    if (!commentText) {
      const draft = loadMemoDraft(commentDraftKey);
      if (draft && draft.text) setCommentText(draft.text);
    }
    setCommentDraftChecked(true);
  }, [isCommentComposerOpen, editingCommentId, commentDraftKey]);
  const commentDraftAutosave = useMemoDraftAutosave({
    key: commentDraftKey,
    active: isCommentComposerOpen && !editingCommentId && commentDraftChecked,
    fields: { text: commentText },
    baseline: normalizeMemoDraft({}),
  });
  const refocusComposerField = (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.refocusComposerField)
    || __deps.refocusComposerField
    || ((ref) => { const el = ref && ref.current; if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); } } });
  const commentPart = (calendar?.participants || []).find(p => p.id === commentParticipantId);

  // Latest thread + writer for 되돌리기, which can run after this card re-rendered.
  const commentsRef = React.useRef(comments);
  commentsRef.current = comments;
  const onCommentsChangeRef = React.useRef(onCommentsChange);
  onCommentsChangeRef.current = onCommentsChange;
  const handleSaveComment = async (e) => {
    e.stopPropagation();
    const text = commentText.trim();
    if (!text || !commentParticipantId || isSavingComment) return;
    const now = Date.now();
    const wasEditing = !!editingCommentId;
    const commentBefore = wasEditing ? (comments.find(c => c.id === editingCommentId) || null) : null;
    const savedCommentId = editingCommentId || `cmt_${now}_${Math.random().toString(36).slice(2, 8)}`;
    const nextComments = editingCommentId
      ? comments.map(c => c.id === editingCommentId ? { ...c, text, participantId: commentParticipantId, updatedAt: now } : c)
      : [...comments, { id: savedCommentId, participantId: commentParticipantId, text, createdAt: now }];
    setIsSavingComment(true);
    try {
      const saved = await Promise.resolve(onCommentsChange(nextComments));
      if (saved === false) return;
      if (!wasEditing) commentDraftAutosave.clear(commentDraftKey);
      setCommentText('');
      setEditingCommentId(null);
      // Keep composer open + focused so mobile keyboard stays for the next comment.
      setIsCommentComposerOpen(true);
      showUndoableToast(showToast, wasEditing ? '댓글이 수정되었습니다' : '댓글이 등록되었습니다', async () => {
        const latest = commentsRef.current || [];
        if (!latest.some(c => c.id === savedCommentId)) return false;
        const reverted = commentBefore
          ? latest.map(c => c.id === savedCommentId ? { ...c, text: commentBefore.text, participantId: commentBefore.participantId, updatedAt: Date.now() } : c)
          : latest.filter(c => c.id !== savedCommentId);
        const ok = await Promise.resolve(onCommentsChangeRef.current(reverted));
        if (ok === false) return false;
        return commentBefore ? '댓글 수정을 되돌렸습니다' : '댓글 등록을 되돌렸습니다';
      });
      refocusComposerField(commentInputRef);
    } finally {
      setIsSavingComment(false);
    }
  };

  const handleCancelComment = e => {
    if (e) e.stopPropagation();
    if (!editingCommentId) commentDraftAutosave.clear(commentDraftKey);
    setEditingCommentId(null);
    setCommentText('');
    setIsCommentComposerOpen(false);
  };

  const handleStartEditComment = (e, comment) => {
    e.stopPropagation();
    setEditingCommentId(comment.id);
    setCommentText(comment.text);
    setCommentParticipantId(comment.participantId);
    setIsCommentComposerOpen(true);
  };

  const handleDeleteComment = (e, comment) => {
    e.stopPropagation();
    const commentId = typeof comment === 'string' ? comment : comment?.id;
    if (!commentId) return;
    const target = typeof comment === 'object' && comment ? comment : comments.find(c => c.id === commentId);
    const author = (calendar?.participants || []).find(p => p.id === (target?.participantId || ''));
    const authorName = author?.name || '참여자';
    const snippet = sanitizeText(String(target?.text || ''), 40);
    const message = snippet
      ? `${authorName}님의 '${snippet}' 댓글을 삭제하시겠습니까?`
      : `${authorName}님의 댓글을 삭제하시겠습니까?`;
    const doDelete = async () => {
      const previousComments = comments.slice();
      const saved = await Promise.resolve(onCommentsChange(previousComments.filter(c => c.id !== commentId)));
      if (saved === false) return;
      if (editingCommentId === commentId) {
        setEditingCommentId(null);
        setCommentText('');
        setIsCommentComposerOpen(false);
      }
      if (typeof showToast === 'function') {
        showToast('댓글이 삭제되었습니다', 'delete', 5000, async () => {
          const restored = await Promise.resolve(onCommentsChange(previousComments));
          if (restored !== false && typeof showToast === 'function') showToast('댓글 삭제를 되돌렸습니다', 'success', 3000);
        });
      }
    };
    if (typeof onRequestConfirm === 'function') {
      onRequestConfirm('댓글 삭제', message, doDelete);
    }
  };

  // Reusable multi-image proportional CSS Grid to cleanly fit layout inside card.
  // Click opens the shared app Lightbox (same host as chat); stopPropagation so card edit stays closed.
  const openMemoLightbox = (index) => {
    if (typeof setActiveLightbox !== 'function' || imageUrls.length === 0) return;
    const urls = imageUrls.slice();
    const memoImageTags = Array.isArray(memo.imageTags) ? memo.imageTags : [];
    const meta = urls.map((full, imageIndex) => {
      const thumb = thumbUrls[imageIndex] || full;
      const assetKey = canonicalPhotoAssetKey({ full, thumb, imageUrl: full });
      const slotKey = memo.id ? `memo:${memo.id}:${imageIndex}` : '';
      return {
        timestamp: memo.updatedAt || memo.createdAt || 0,
        messageId: memo.id,
        imageIndex,
        thumb,
        full,
        tags: String(memoImageTags[imageIndex] || ''),
        source: 'memo',
        uploadSource: 'memo',
        assetKey,
        mediaKey: assetKey,
        refKey: assetKey,
        slotKey,
        legacyKeys: slotKey && slotKey !== assetKey ? [slotKey] : []
      };
    });
    setActiveLightbox({ urls, index: Math.max(0, Math.min(index, urls.length - 1)), meta });
  };

  const renderMemoCardImages = () => {
    if (imageUrls.length === 0) return null;
    if (imageUrls.length === 1) {
      return /*#__PURE__*/React.createElement(PhotoAssetThumb, {
        photo: { full: imageUrls[0], thumb: thumbUrls[0] || imageUrls[0], imageUrl: imageUrls[0], thumbUrl: thumbUrls[0] || '' },
        alt: "메모 첨부 이미지",
        loading: 'lazy',
        decoding: 'async',
        "data-stop-card-open": true,
        onClick: (e) => { if (e) { e.stopPropagation(); e.preventDefault(); } openMemoLightbox(0); },
        // Square like the multi-image grid tiles below (was a 140px-tall full-width strip that
        // cropped most photos to a sliver).
        style: { display: 'block', width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--radius-sm)', marginBottom: '8px', cursor: setActiveLightbox ? 'pointer' : undefined }
      });
    }

    const cols = imageUrls.length === 2 ? 2 : 3;
    const maxW = imageUrls.length === 2 ? '100%' : '100%';
    const count = Math.min(6, imageUrls.length);
    return /*#__PURE__*/React.createElement("div", {
      "data-stop-card-open": true,
      style: {
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gap: '4px',
        width: '100%',
        maxWidth: maxW,
        marginBottom: '8px'
      }
    }, imageUrls.slice(0, count).map((full, idx) => /*#__PURE__*/React.createElement(PhotoAssetThumb, {
      key: canonicalPhotoAssetKey({ full, thumb: thumbUrls[idx] || full, imageUrl: full }) || idx,
      photo: { full, thumb: thumbUrls[idx] || full, imageUrl: full, thumbUrl: thumbUrls[idx] || '' },
      alt: `메모 첨부 이미지 ${idx + 1}`,
      loading: 'lazy',
      decoding: 'async',
      "data-stop-card-open": true,
      onClick: (e) => { if (e) { e.stopPropagation(); e.preventDefault(); } openMemoLightbox(idx); },
      style: {
        display: 'block',
        width: '100%',
        aspectRatio: '1',
        borderRadius: '4px',
        objectFit: 'cover',
        cursor: setActiveLightbox ? 'pointer' : undefined
      }
    })));
  };

  return /*#__PURE__*/React.createElement("article", {
    id: `memo-${memo.id}`,
    "data-memo-id": memo.id,
    "data-memo-pinned": memo.isPinned ? 'true' : undefined,
    onClick: (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, button, a, [data-stop-card-open]')) return;
      if (typeof onOpenEdit === 'function') onOpenEdit(memo);
    },
    style: {
      backgroundColor: (memo.color && memo.color !== 'var(--bg-card)' && memo.color !== '#fff' && memo.color !== '#FFFFFF') ? memo.color : (isPreview ? 'var(--bg-primary)' : (variant === 'date-modal' ? 'var(--bg-card)' : 'var(--bg-card)')),
      border: isPageLayout ? '1px solid var(--v2-card-border, #eceaf5)' : (variant === 'date-modal' ? '1px solid var(--border-subtle)' : '0'),
      borderRadius: isPageLayout ? '14px' : 'var(--radius-md)',
      padding: isPageLayout ? '14px 16px' : '12px',
      cursor: 'pointer',
      boxShadow: isPageLayout ? 'var(--v2-card-shadow, 0 1px 3px rgba(30,27,46,0.04), 0 4px 12px rgba(30,27,46,0.03))' : (variant === 'date-modal' ? 'none' : '0 2px 5px rgba(0,0,0,0.03)'),
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      transition: 'box-shadow 0.2s ease',
      boxSizing: 'border-box'
    },
    // Keep the visual pinned state tied to the saved pin, not `effectivePinned`.
    // The latter also covers the temporary "최근 활동" treatment and must not make an
    // otherwise unpinned memo look permanently fixed.
    className: "memo-card-hover v2-memo-card-contract" + (memo.isPinned ? " is-pinned" : "")
  },
    // The card also contains share, pin, link, image, and comment controls.  It therefore
    // cannot itself be a role=button without nesting interactive elements.  Keep a dedicated
    // keyboard entry point for the card editor while pointer users can still click card space.
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      "aria-label": `${memo.title || '메모'} 열기`,
      onClick: (e) => { e.stopPropagation(); if (typeof onOpenEdit === 'function') onOpenEdit(memo); },
      style: {
        position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px',
        overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0
      }
    }, "메모 열기"),
    /*#__PURE__*/React.createElement("div", {
      className: "memo-card-header-row" + (isPageLayout ? " is-page-layout" : ""),
      style: {
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'nowrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        width: '100%',
        minWidth: 0
      }
    },
    /* Keep all three actions in one flex row.  The previous implementation positioned each
       control independently (and then applied a second set of V2 offsets in CSS), so the
       heart, share and pin glyphs could sit on different baselines or drift into the title
       when a card was narrow.  A single anchored row gives every icon the same compact 24px slot,
       while the buttons' pseudo-elements retain the mobile-friendly hit area. */
    /*#__PURE__*/React.createElement("div", {
      className: "memo-card-action-group" + (hidePinButton ? " is-no-pin" : ""),
      "data-stop-card-open": true,
      role: "group",
      "aria-label": "메모 동작",
      style: {
        position: 'relative',
        inset: 'auto',
        display: 'inline-flex',
        flex: '0 0 auto',
        flexDirection: 'row',
        flexWrap: 'nowrap',
        alignItems: 'center',
        gap: '8px',
        order: 2,
        height: '28px'
      }
    },
      /* 좋아요 -- first in the visual row, matching the established 좋아요 · 공유 · 고정 order. */
      memo.id && /*#__PURE__*/React.createElement(LikeButton, {
        calendarId: calendar?.id,
        size: 16,
        className: 'memo-card-like-btn',
        style: { position: 'relative', inset: 'auto', width: '24px', height: '28px', padding: '6px 3px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 24px' },
        item: { kind: 'memo', ref: String(memo.id), title: memo.title || String(memo.text || memo.content || '').split('\n')[0].slice(0, 80) || '메모', subtitle: String(memo.text || memo.content || '').replace(/\s+/g, ' ').slice(0, 120), thumb: (Array.isArray(memo.thumbUrls) && memo.thumbUrls[0]) || (Array.isArray(memo.imageUrls) && memo.imageUrls[0]) || memo.imageUrl || '', target: { memoId: String(memo.id) } }
      }),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: (e) => {
          e.stopPropagation();
          if (onShare) onShare(memo);
        },
        onPointerDown: (e) => e.stopPropagation(),
        onTouchStart: (e) => e.stopPropagation(),
        title: "메모 공유",
        style: { position: 'relative', inset: 'auto', width: '24px', height: '28px', padding: '6px 3px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', opacity: 0.2, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 24px' },
        className: "memo-card-share-btn"
      }, /*#__PURE__*/React.createElement(ShareIcon, { size: 16 })),
      /* Pin action toggle button (stops click propagation so it doesn't open edit modal!) --
         hidden entirely on the main-screen preview (hidePinButton), which has no "고정" concept. */
      !hidePinButton && /*#__PURE__*/React.createElement("button", {
        type: "button",
        "data-stop-card-open": true,
        onClick: (e) => {
          e.stopPropagation();
          if (typeof onTogglePin === 'function') onTogglePin();
        },
        onPointerDown: (e) => e.stopPropagation(),
        onTouchStart: (e) => e.stopPropagation(),
        title: effectivePinned && !memo.isPinned ? "최근 활동 고정 해제" : undefined,
        "aria-label": effectivePinned ? (effectivePinned && !memo.isPinned ? "최근 활동 고정 해제" : "메모 고정 해제") : "메모 고정",
        style: {
          position: 'relative', inset: 'auto',
          width: '24px', height: '28px',
          padding: '6px 3px',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: 'none', border: 'none', cursor: 'pointer',
          // Unpinned = the same gray as the share icon next to it (it used to pick up the brand
          // purple from the V2 card CSS even when off).
          color: effectivePinned ? '#F59E0B' : 'var(--text-muted)',
          opacity: effectivePinned ? 1 : 0.4,
          zIndex: 2,
          touchAction: 'manipulation',
          flex: '0 0 24px'
        },
        className: "memo-card-pin-btn" + (effectivePinned ? " is-pinned" : "")
      }, effectivePinned ?
      /* ON state filled pin SVG */
      /*#__PURE__*/React.createElement("svg", {
        xmlns: "http://www.w3.org/2000/svg", width: "16", height: "16", viewBox: "0 0 24 24", fill: "currentColor", className: "icon icon-tabler icon-tabler-filled icon-tabler-pin"
      }, /*#__PURE__*/React.createElement("path", { stroke: "none", d: "M0 0h24v24H0z", fill: "none" }), /*#__PURE__*/React.createElement("path", { d: "M15.113 3.21l.094 .083l5.5 5.5a1 1 0 0 1 -1.175 1.59l-3.172 3.171l-1.424 3.797a1 1 0 0 1 -.158 .277l-.07 .08l-1.5 1.5a1 1 0 0 1 -1.32 .082l-.095 -.083l-2.793 -2.792l-3.793 3.792a1 1 0 0 1 -1.497 -1.32l.083 -.094l3.792 -3.793l-2.792 -2.793a1 1 0 0 1 -.083 -1.32l.083 -.094l1.5 -1.5a1 1 0 0 1 .258 -.187l.098 -.042l3.796 -1.425l3.171 -3.17a1 1 0 0 1 1.497 -1.26z" }))
      :
      /* OFF state outline pin SVG */
      /*#__PURE__*/React.createElement("svg", {
        xmlns: "http://www.w3.org/2000/svg", width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", className: "icon icon-tabler icons-tabler-outline icon-tabler-pin"
      }, /*#__PURE__*/React.createElement("path", { stroke: "none", d: "M0 0h24v24H0z", fill: "none" }), /*#__PURE__*/React.createElement("path", { d: "M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4" }), /*#__PURE__*/React.createElement("path", { d: "M9 15l-4.5 4.5" }), /*#__PURE__*/React.createElement("path", { d: "M14.5 4l5.5 5.5" }))
      )
    ),

    /* Title if exists -- paddingRight clears the share icon (and pin icon, when shown) */
    memo.title && /*#__PURE__*/React.createElement("div", {
      className: "v2-memo-card-title",
      style: {
        fontSize: '1rem',
        fontWeight: isPageLayout ? 800 : 'bold',
        color: 'var(--text-main)',
        marginBottom: 0,
        lineHeight: isPageLayout ? '1.25' : undefined,
        paddingRight: 0,
        flex: '1 1 auto',
        minWidth: 0,
        order: 1,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        wordBreak: 'break-all'
      }
    }, highlightKeyword(memo.title, searchQuery)),
    ),
    variant !== 'preview' && !isPageLayout && memoMeta && /*#__PURE__*/React.createElement("div", {
      className: "v2-memo-card-meta",
    }, memoMeta),

    /* Images */
    renderMemoCardImages(),

    /* Content Body -- when a link preview card is available below, the bare URL inside the
       text is redundant (same link shown twice), so it's stripped from the body here only.
       memo.linkPreview is the source of truth for whether the preview actually has content
       (same field LinkPreviewCard's cachedData reads), so this stays in sync with it. */
    displayMemoText && /*#__PURE__*/React.createElement("div", {
      className: "v2-memo-card-body",
      style: {
        fontSize: isPageLayout ? '0.76rem' : 'var(--font-size-md)',
        color: isPageLayout ? 'var(--v2-ink-2, #6b6580)' : 'var(--text-main)',
        lineHeight: '1.5',
        marginBottom: isPageLayout ? '10px' : undefined,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'break-word',
        wordBreak: 'break-all'
      }
    }, parseTextWithLinks(displayMemoText, searchQuery)),


    /* Media Embed or Link Preview Card under the card content if applicable */
    memoPreviewUrls.length > 0 && /*#__PURE__*/React.createElement("div", {
      style: { marginTop: '8px', width: '100%' },
      "data-stop-card-open": "true",
      onClick: e => e.stopPropagation()
    },
      /* One preview + optional play button per URL (same pattern as date-modal / gallery link cards) */
      memoPreviewUrls.map((url, idx) => {
        const urlMediaInfo = mediaInfoForUrl(url);
        const urlIsVideo = isInlinePlayableUrl(url);
        const urlVideoOpen = !!openVideoByUrl[url];
        return /*#__PURE__*/React.createElement(React.Fragment, {
          key: url
        },
          /*#__PURE__*/React.createElement(LinkPreviewCard, {
            url: url,
            fallbackTitle: idx === 0 ? (memo.title || (memo.text ? removeFirstUrl(memo.text).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim() : '')) : '',
            cachedData: cachedPreviewForUrl(url),
            stretch: true,
            noBorder: isPreview,
            marginTop: idx > 0 ? 8 : null
          }),
          urlIsVideo && /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: e => {
              e.stopPropagation();
              setOpenVideoByUrl(prev => ({ ...prev, [url]: !prev[url] }));
            },
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              width: '100%',
              height: '32px',
              minHeight: '32px',
              padding: '0 12px',
              marginTop: '6px',
              boxSizing: 'border-box',
              borderRadius: 'var(--radius-md)',
              border: 'none',
              backgroundColor: 'color-mix(in srgb, var(--bg-primary) 96%, black)',
              color: urlVideoOpen ? 'var(--text-muted)' : 'var(--primary)',
              fontSize: 'var(--font-size-sm)',
              fontWeight: 700,
              cursor: 'pointer'
            }
          },
            urlVideoOpen ? [
              /*#__PURE__*/React.createElement(SmallXIcon, { key: 'close', size: 13 }),
              /*#__PURE__*/React.createElement("span", { key: 'label' }, "영상 닫기")
            ] : [
              /*#__PURE__*/React.createElement("svg", {
                key: 'play',
                viewBox: "0 0 24 24", width: "13", height: "13", fill: "currentColor"
              }, /*#__PURE__*/React.createElement("path", { d: "M8 5v14l11-7z" })),
              /*#__PURE__*/React.createElement("span", { key: 'label' }, "영상 바로보기")
            ]
          ),
          urlIsVideo && urlVideoOpen && /*#__PURE__*/React.createElement("div", {
            style: { marginTop: '8px', width: '100%' }
          }, /*#__PURE__*/React.createElement(ClickToPlayVideoCard, {
            url: url,
            mediaInfo: urlMediaInfo,
            fallbackTitle: idx === 0
              ? (memo.title || (memo.text ? removeFirstUrl(memo.text).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim() : ''))
              : (cachedPreviewForUrl(url)?.title || ''),
            cachedData: cachedPreviewForUrl(url)
          }))
        );
      })
    ),

    /* Tags container if exists */
    /*#__PURE__*/React.createElement("div", {
      className: "v2-memo-card-tags",
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: isPageLayout ? '5px' : '6px',
        marginTop: isPageLayout ? '4px' : '10px'
      }
    },
      /* Writer badge:
         In V2 (variant === 'v2-page' or V2 shell active): 8px x 8px circle, no text, no shadow/border.
         In V1 (legacy): original capsule badge with writer's name. */
      (() => {
        const writer = (calendar?.participants || []).find(p => p.id === memo.participantId);
        if (!writer) return null;
        return /*#__PURE__*/React.createElement("span", {
          className: "v2-author-dot v2-memo-author-dot",
          role: "img",
          tabIndex: 0,
          "data-author-name": writer.name || '작성자',
          "aria-label": `${writer.name || '작성자'} 작성자`,
          title: writer.name || '작성자',
          onClick: e => e.stopPropagation(),
          style: {
            width: '8px',
            height: '8px',
            minWidth: '8px',
            minHeight: '8px',
            maxWidth: '8px',
            maxHeight: '8px',
            borderRadius: '50%',
            backgroundColor: writer.color || '#94A3B8',
            flexShrink: 0
          }
        });
      })(),
      
      /* Tags */
      memo.tags && memo.tags.length > 0 && memo.tags.map(tag => /*#__PURE__*/React.createElement("span", {
        key: tag,
        onClick: (e) => {
          e.stopPropagation();
          onSelectTag(tag);
        },
        style: isPageLayout ? {
          display: 'inline',
          padding: 0,
          border: 0,
          borderRadius: 0,
          backgroundColor: 'transparent',
          color: 'var(--brand, #7C2FE5)',
          fontSize: '0.75rem',
          fontWeight: 700,
          lineHeight: 1.2,
          cursor: 'pointer',
          whiteSpace: 'nowrap'
        } : {
          fontSize: 'var(--font-size-xs)', fontWeight: '600',
          color: '#2563EB', backgroundColor: 'rgba(37, 99, 235, 0.08)',
          padding: '3px 8px', borderRadius: '4px',
          cursor: 'pointer', lineHeight: 1,
          whiteSpace: 'nowrap'
        }
      }, highlightKeyword(tag, searchQuery))),

      /* Comment toggle button -- only in legacy/non-page layout (in page layout it sits in footer) */
      !isPageLayout && /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: (e) => {
          e.stopPropagation();
          setEditingCommentId(null);
          setCommentText('');
          setIsCommentComposerOpen(v => !v);
        },
        title: "댓글",
        "aria-label": "댓글",
        className: "memo-card-comment-toggle",
        style: {
          marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', padding: '2px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: (comments.length > 0 || isCommentComposerOpen) ? 'var(--accent-primary)' : '#94A3B8', flexShrink: 0
        }
      }, /*#__PURE__*/React.createElement(MessageCommentIcon, { size: 18 }), /*#__PURE__*/React.createElement("span", {
        style: { marginLeft: '4px', fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand, #7C2FE5)' }
      }, comments.length > 0 ? `댓글 ${comments.length}` : "댓글"))
    ),

    /* Comment list -- no background, thin divider line between rows instead */
    comments.length > 0 && /*#__PURE__*/React.createElement("div", {
      className: "v2-memo-card-comments",
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: isPageLayout ? '4px' : '2px',
        marginTop: '8px'
      }
    },
      /*#__PURE__*/React.createElement(MemoCommentFold, {
        comments,
        forceExpanded: isCommentComposerOpen || !!focusedCommentId,
        renderComment: (comment, commentIdx) => {
          const author = (calendar?.participants || []).find(p => p.id === comment.participantId);
          const commentDomId = comment.id || `${comment.participantId || 'comment'}-${comment.createdAt || 'undated'}-${commentIdx}`;
          const isFocusedComment = !!focusedCommentId && String(comment.id || '') === focusedCommentId;
          return /*#__PURE__*/React.createElement("div", {
            key: commentDomId,
            "data-comment-id": comment.id || '',
            className: isFocusedComment ? 'chat-search-focused-bubble' : undefined,
            ref: isFocusedComment ? (node) => {
              if (!node || node.dataset.commentFocused === '1') return;
              node.dataset.commentFocused = '1';
              try { node.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) { node.scrollIntoView(); }
            } : undefined,
            onClick: e => e.stopPropagation(),
            style: {
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: isPageLayout ? '7px 10px' : '6px 2px',
              borderRadius: isPageLayout ? '10px' : 0,
              backgroundColor: isPageLayout ? 'var(--brand-soft, #f3eeff)' : 'transparent',
              borderTop: (!isPageLayout && commentIdx > 0) ? '1px solid color-mix(in srgb, var(--bg-primary) 96%, black)' : 'none'
            }
          },
            /*#__PURE__*/React.createElement("span", {
              className: "memo-comment-author-dot",
              role: "img",
              tabIndex: 0,
              "aria-label": `${author?.name || '알 수 없는 작성자'} 작성자`,
              "data-author-name": author?.name || '알 수 없는 작성자',
              title: author?.name || '알 수 없는 작성자',
              style: { width: '8px', height: '8px', borderRadius: '50%', backgroundColor: author?.color || '#94A3B8', flexShrink: 0 }
            }),
            /*#__PURE__*/React.createElement("span", {
              style: { flex: 1, minWidth: 0, fontSize: 'var(--font-size-md)', color: 'var(--text-main)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word' }
            }, typeof (window.GATHER_UI_DEPS || {}).renderTextWithUrlBadge === 'function'
              ? window.GATHER_UI_DEPS.renderTextWithUrlBadge(comment.text)
              : comment.text),
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "memo-comment-edit-btn",
              onClick: e => handleStartEditComment(e, comment),
              title: "편집",
              "aria-label": "댓글 편집",
              style: { background: 'none', border: 'none', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', color: 'var(--text-muted)', flexShrink: 0, position: 'relative' }
            }, /*#__PURE__*/React.createElement(PencilIcon, { size: 12 }))
          );
        }
      })),

    variant !== 'preview' && /*#__PURE__*/React.createElement("div", {
      className: "memo-card-comment-footer",
      onClick: e => e.stopPropagation(),
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        marginTop: '8px',
        paddingTop: 0,
        color: 'var(--v2-ink-3, #9793a3)',
        fontSize: '0.75rem',
        fontWeight: 500,
        width: '100%',
        boxSizing: 'border-box'
      }
    },
      /*#__PURE__*/React.createElement("span", {
        className: "memo-card-comment-count",
        style: {
          marginRight: 'auto',
          color: 'var(--v2-ink-3, #9793a3)',
          fontWeight: 500,
          fontSize: '0.75rem',
          lineHeight: 1.2
        }
      }, isPageLayout ? (memoMeta || '') : `댓글 ${comments.length}개`),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "memo-card-comment-toggle",
        onClick: e => {
          e.stopPropagation();
          setEditingCommentId(null);
          setCommentText('');
          setIsCommentComposerOpen(v => !v);
        },
        title: "댓글 입력",
        "aria-label": comments.length ? `댓글 ${comments.length}개` : "댓글 입력",
        style: {
          border: 0,
          background: 'transparent',
          boxShadow: 'none',
          padding: '3px 2px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
          color: 'var(--brand, #7C2FE5)',
          fontSize: '0.75rem',
          fontWeight: 700,
          cursor: 'pointer'
        }
      }, isPageLayout
        ? /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M20 11.5a7.5 7.5 0 0 1-8 7.45 8.4 8.4 0 0 1-3.4-.7L4 19.5l1.25-3.2A7.3 7.3 0 0 1 4.5 12 7.5 7.5 0 0 1 12 4.5a7.5 7.5 0 0 1 8 7Z" }))
        : /*#__PURE__*/React.createElement(MessageCommentIcon, { size: 16 }),
        comments.length > 0 ? `댓글 ${comments.length}` : "댓글")
    ),

    /* Comment composer -- always column (input, then picker left / cancel+save right).
       See .comment-composer rules in app.css. */
    isCommentComposerOpen && /*#__PURE__*/React.createElement("div", {
      className: "comment-composer",
      onClick: e => e.stopPropagation(),
      style: { marginTop: '8px' }
    },
      AutoGrowTextarea && /*#__PURE__*/React.createElement(AutoGrowTextarea, {
        className: "comment-composer-input",
        textareaRef: commentInputRef,
        value: commentText,
        onChange: e => setCommentText(e.target.value),
        onClick: e => e.stopPropagation(),
        onKeyDown: e => {
          e.stopPropagation();
          // Allow Enter for newlines; Cmd/Ctrl+Enter saves (matches chat composer).
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            if (e.nativeEvent && e.nativeEvent.isComposing) return;
            e.preventDefault();
            handleSaveComment(e);
          }
        },
        placeholder: "댓글을 입력하세요...",
        rows: 1,
        minHeight: 30,
        maxHeight: 200,
        style: {
          width: '100%',
          fontSize: '0.8rem',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-sm)',
          padding: '6px 8px',
          backgroundColor: 'var(--bg-card)',
          color: 'var(--text-main)',
          outline: 'none',
          boxSizing: 'border-box'
        }
      }),
      /*#__PURE__*/React.createElement("div", { className: "comment-composer-footer" },
        /*#__PURE__*/React.createElement(ParticipantPickerButton, {
          participant: commentPart && isPageLayout
            ? { ...commentPart, name: shortParticipantName(commentPart.name) }
            : commentPart,
          onClick: () => setIsCommentPartOpen(true)
        }),
        /*#__PURE__*/React.createElement("div", { className: "comment-composer-buttons" },
          /* Editing an existing comment: 삭제 sits here (left of 취소/저장) instead of as a
             trash icon beside every comment. */
          editingCommentId && /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "item-edit-delete-btn",
            onClick: e => {
              const target = comments.find(c => c.id === editingCommentId);
              if (target) handleDeleteComment(e, target);
            },
            style: {
              flexShrink: 0, height: '30px', padding: '0 10px', marginRight: 'auto', borderRadius: 'var(--radius-sm)',
              border: 'none', background: 'none', color: 'var(--status-red, #DC2626)',
              fontSize: 'var(--font-size-md)', fontWeight: 'bold', cursor: 'pointer'
            }
          }, "삭제"),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: handleCancelComment,
            style: {
              flexShrink: 0, height: '30px', padding: '0 12px', borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-card)', color: 'var(--text-muted)',
              fontSize: 'var(--font-size-md)', fontWeight: 'bold', cursor: 'pointer'
            }
          }, "취소"),
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: handleSaveComment,
            disabled: !commentText.trim() || !commentParticipantId || isSavingComment,
            style: {
              flexShrink: 0, height: '30px', padding: '0 12px', borderRadius: 'var(--radius-sm)', border: 'none',
              backgroundColor: 'var(--accent-primary)', color: 'var(--on-brand, #FFFFFF)', fontSize: 'var(--font-size-md)', fontWeight: 'bold',
              cursor: isSavingComment ? 'wait' : 'pointer', opacity: (commentText.trim() && commentParticipantId && !isSavingComment) ? 1 : 0.5
            }
          }, isSavingComment ? "저장 중…" : "저장")
        )
      )
    ),

    isCommentPartOpen && /*#__PURE__*/React.createElement(ChatParticipantSheet, {
      calendar: calendar,
      selectedId: commentParticipantId,
      onSelect: id => { setCommentParticipantId(id); setIsCommentPartOpen(false); },
      onClose: () => setIsCommentPartOpen(false)
    })
  );
}

export function PollList({ calendar, onCreatePoll, onEditPoll, onVotePoll, onCancelVote, onRequestConfirm, expandSignal }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const PollSectionIcon = __comp.PollSectionIcon || __deps.PollSectionIcon;
  const ParticipantBadge = __comp.ParticipantBadge || __deps.ParticipantBadge || WidgetParticipantBadge;
  const SectionCountBadge = __comp.SectionCountBadge || __deps.SectionCountBadge;
  const SectionToggleButton = __comp.SectionToggleButton || __deps.SectionToggleButton;
  const SettingsIcon = __comp.SettingsIcon || __deps.SettingsIcon;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const getActiveParticipants = __deps.getActiveParticipants;
  const renderTextWithUrlBadge = __deps.renderTextWithUrlBadge;

  // Closed (deadline-passed) polls stay in 진행중 투표 rather than disappearing -- they're shown
  // with a "confirmed" treatment (dimmed card + winning-option badge) instead of being filtered
  // out, so the group can still see what was decided without having to dig through poll history.
  // Explicitly hidden polls (poll.hidden, toggled from the poll edit modal) are the one case that
  // does disappear from here -- they still show in 캘린더 설정 > 일반's unfiltered poll list, so
  // the toggle can be reversed there.
  const polls = getCalendarPolls(calendar).filter(poll => !poll.hidden);
  const participants = getActiveParticipants(calendar);
  const participantsMap = participants.reduce((acc, participant) => {
    acc[participant.id] = participant;
    return acc;
  }, {});
  const [isCollapsed, setIsCollapsed] = React.useState(true); // default closed
  const [openPollIds, setOpenPollIds] = React.useState({});

  // Header's "투표" main-menu button bumps expandSignal to force this section open (and its
  // poll cards visible) even if the user had collapsed it -- scrolling here without expanding
  // would otherwise land on an empty-looking, collapsed header.
  React.useEffect(() => {
    if (expandSignal) setIsCollapsed(false);
  }, [expandSignal]);

  // A poll can be visually open two ways: the whole section is expanded (!isCollapsed), or
  // it was opened individually while the section stayed collapsed (openPollIds[id]). The
  // section-level arrow button needs to know if ANYTHING is open to decide its direction --
  // toggling the raw isCollapsed flag alone would expand a section that's already showing an
  // individually-opened poll (since isCollapsed was never flipped to false for that), instead
  // of closing it like the button visually promises.
  const anyPollOpen = !isCollapsed || Object.values(openPollIds).some(Boolean);
  const togglePollList = () => {
    if (anyPollOpen) {
      setIsCollapsed(true);
      setOpenPollIds({});
    } else {
      setIsCollapsed(false);
    }
  };

  return /*#__PURE__*/React.createElement("section", {
    className: "polls-panel",
    style: { textAlign: 'left' }
  }, /*#__PURE__*/React.createElement("div", {
    className: "polls-panel-header",
    style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' },
    onClick: togglePollList
  }, /*#__PURE__*/React.createElement("div", {
    className: "summary-title",
    style: { color: 'var(--text-main)', marginBottom: 0, display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }
  }, /*#__PURE__*/React.createElement(PollSectionIcon, null), "\uC9C4\uD589\uC911 \uD22C\uD45C ", /*#__PURE__*/React.createElement(SectionCountBadge, { count: polls.length })),
  /*#__PURE__*/React.createElement(SectionToggleButton, {
    collapsed: !anyPollOpen,
    onToggle: togglePollList,
    label: anyPollOpen ? "진행중 투표 접기" : "진행중 투표 펼치기"
  })), polls.length === 0 ? /*#__PURE__*/React.createElement("div", {
    style: { color: 'var(--text-muted)', fontSize: 'var(--font-size-base)', padding: '10px 0', textAlign: 'center' }
  }, "\uC544\uC9C1 \uC0DD\uC131\uB41C \uD22C\uD45C\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.") : /*#__PURE__*/React.createElement("div", {
    className: "polls-section"
  }, polls.map(poll => {
    const isOptionsVisible = !isCollapsed || !!openPollIds[poll.id];
    const closed = isPollClosed(poll);
    // Winning option(s) for a closed poll -- ties mark every tied option, and a poll nobody
    // voted on marks none (no (투표확정) badge shown anywhere in that case). Used to both pin
    // the winning row(s) to the top of the option list and tag them with a badge in place,
    // rather than a separate summary line under the title/description.
    const winningOptionIds = (() => {
      if (!closed) return new Set();
      const optionsWithVotes = getActivePollOptions(poll).map(option => ({
        id: option.id,
        count: getPollOptionVoterIds(poll, option.id).length
      }));
      const maxVotes = optionsWithVotes.reduce((max, o) => Math.max(max, o.count), 0);
      if (maxVotes <= 0) return new Set();
      return new Set(optionsWithVotes.filter(o => o.count === maxVotes).map(o => o.id));
    })();
    const orderedOptions = (() => {
      const active = getActivePollOptions(poll);
      if (!closed || winningOptionIds.size === 0) return active;
      const winners = active.filter(option => winningOptionIds.has(option.id));
      const rest = active.filter(option => !winningOptionIds.has(option.id));
      return [...winners, ...rest];
    })();
    // A closed poll's winning row stays visible under the description even while the section/
    // this poll is collapsed, instead of disappearing along with the rest of the option list --
    // expanding still shows every option (winner first, per orderedOptions above).
    const showOptionList = isOptionsVisible || (closed && winningOptionIds.size > 0);
    const visibleOptions = isOptionsVisible ? orderedOptions : orderedOptions.filter(option => winningOptionIds.has(option.id));
    // 미참여: active roster members who haven't voted on ANY option of this poll yet (union
    // across options, not per-option) -- who still needs a nudge to vote at all.
    const votedParticipantIds = new Set(
      getActivePollOptions(poll).flatMap(option => getPollOptionVoterIds(poll, option.id))
    );
    const nonVoters = participants.filter(p => !votedParticipantIds.has(p.id));
    const renderNonVoterBadges = className => nonVoters.length > 0 && /*#__PURE__*/React.createElement("div", {
      key: className, className
    },
      /*#__PURE__*/React.createElement("span", {
        style: { fontSize: 'var(--font-size-xs)', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap' }
      }, "미참여"),
      nonVoters.map(p => /*#__PURE__*/React.createElement(ParticipantBadge, {
        key: p.id,
        participant: p,
        asDot: true,
        style: { opacity: 0.65 }
      }))
    );

    const togglePollOptions = (event) => {
      if (isCollapsed) {
        event.stopPropagation();
        setOpenPollIds(prev => ({
          ...prev,
          [poll.id]: !prev[poll.id]
        }));
      }
    };

    return /*#__PURE__*/React.createElement("section", {
      key: poll.id,
      className: "poll-card",
      style: closed ? { backgroundColor: 'var(--bg-primary)' } : undefined
    }, /*#__PURE__*/React.createElement("div", {
      className: "poll-header",
      style: {
        alignItems: 'center',
        marginBottom: showOptionList ? '12px' : '0'
      }
    }, /*#__PURE__*/React.createElement("div", {
      onClick: togglePollOptions,
      "data-no-press-feedback": true,
      style: { cursor: isCollapsed ? 'pointer' : 'default', flex: 1 }
    }, /*#__PURE__*/React.createElement("div", {
      className: "poll-title",
      style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }
    }, poll.title, poll.deadline && /*#__PURE__*/React.createElement("span", {
      className: closed ? 'poll-deadline-badge is-closed' : 'poll-deadline-badge is-open',
      style: {
        fontSize: 'var(--font-size-xs)', fontWeight: 800, padding: '2px 8px', borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap'
      }
    }, closed ? '마감됨' : `마감 ${formatPollDeadline(poll.deadline)}`)), poll.description && /*#__PURE__*/React.createElement("div", {
      className: "poll-desc"
    }, renderTextWithUrlBadge(poll.description))), renderNonVoterBadges('poll-nonvoters-desktop'), /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "btn btn-secondary",
      title: "\uD22C\uD45C \uC124\uC815",
      style: { padding: '8px' },
      onClick: () => onEditPoll(poll)
    }, /*#__PURE__*/React.createElement(SettingsIcon, null))), renderNonVoterBadges('poll-nonvoters-mobile'), showOptionList && /*#__PURE__*/React.createElement("div", {
      className: "poll-option-list"
    }, visibleOptions.map((option, index) => {
      const voterIds = getPollOptionVoterIds(poll, option.id).filter(participantId => participantsMap[participantId]);
      const voteCount = voterIds.length;
      // Relative to the participant roster, not the sum of votes across options, so an option
      // everyone voted for reads as a full 100% bar even on a multi-select poll.
      const percent = participants.length > 0 ? Math.min(100, Math.round(voteCount / participants.length * 100)) : 0;
      const isWinner = winningOptionIds.has(option.id);
      return /*#__PURE__*/React.createElement("div", {
        key: option.id,
        className: `poll-option-row${isWinner ? ' is-confirmed-winner' : ''}`
      }, /*#__PURE__*/React.createElement("div", {
        className: "poll-option-main"
      }, /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }
      }, isWinner && /*#__PURE__*/React.createElement("span", {
        className: "poll-confirmed-badge"
      }, "투표확정"), /*#__PURE__*/React.createElement("span", null, option.text)), option.url && /*#__PURE__*/React.createElement("span", {
        className: "poll-option-link",
        onClick: event => {
          event.stopPropagation();
          window.open(option.url, '_blank', 'noopener,noreferrer');
        },
        title: "\uC0C8\uCC3D\uC73C\uB85C \uB9C1\uD06C \uC5F4\uAE30"
      }, option.url)), /*#__PURE__*/React.createElement("div", {
        className: "poll-result-row"
      }, /*#__PURE__*/React.createElement("div", {
        className: "poll-progress",
        title: `${percent}%`
      }, /*#__PURE__*/React.createElement("div", {
        className: "poll-progress-fill",
        style: { width: `${percent}%` }
      })), /*#__PURE__*/React.createElement("span", {
        className: "poll-vote-count"
      }, voteCount, "\uD45C")), /*#__PURE__*/React.createElement("div", {
        className: "poll-vote-actions"
      }, /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-secondary",
        onClick: () => onVotePoll(poll, option),
        style: closed ? { display: 'none' } : undefined
      }, "\uD22C\uD45C\uD558\uAE30"), voterIds.length > 0 && /*#__PURE__*/React.createElement("div", {
        className: "poll-voter-badges"
      }, voterIds.map(participantId => {
        const participant = participantsMap[participantId];
        return /*#__PURE__*/React.createElement("span", {
          key: participantId,
          className: "v2-author-dot",
          role: "img",
          tabIndex: 0,
          "data-author-name": participant.name,
          title: participant.name,
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            verticalAlign: 'middle'
          }
        },
          /*#__PURE__*/React.createElement("span", {
            style: {
              display: 'inline-block',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: participant.color
            }
          }),
          !closed && /*#__PURE__*/React.createElement("button", {
            type: "button",
            className: "poll-voter-remove",
            title: `${participant.name} \uD22C\uD45C \uCDE8\uC18C`,
            onClick: event => {
              event.stopPropagation();
              onRequestConfirm('투표 취소', `${participant.name}님 투표를 취소하시겠습니까?`, () => {
                onCancelVote(poll, option, participant.id);
              });
            }
          }, /*#__PURE__*/React.createElement(SmallXIcon, null)));
      }))));
    })));
  })));
}

const SEARCH_CULTURE_GENRE_LABELS = {
  classic_tradition: '클래식/전통',
  play: '연극',
  musical: '뮤지컬',
  concert: '콘서트',
  exhibition: '전시',
  activity: '체험',
  museum: '박물관',
  baseball: '야구',
  basketball: '농구',
  volleyball: '배구',
  soccer: '축구',
  handball: '핸드볼',
  movie: '영화'
};
const SEARCH_CULTURE_KIND_LABELS = {
  performance: '문화행사',
  festival: '지역축제',
  sports: '스포츠',
  movie: '영화'
};
function searchCultureGenreLabel(code) {
  const raw = String(code || '').trim();
  if (!raw) return '';
  if (SEARCH_CULTURE_GENRE_LABELS[raw]) return SEARCH_CULTURE_GENRE_LABELS[raw];
  if (/^[a-z0-9_]+$/i.test(raw)) return '';
  return raw;
}
function searchCultureKindLabel(kind) {
  return SEARCH_CULTURE_KIND_LABELS[kind] || '';
}
function inferSearchCultureKind(item) {
  if (!item) return '';
  if (item.searchKind) return item.searchKind;
  if (item.kind && SEARCH_CULTURE_KIND_LABELS[item.kind]) return item.kind;
  const byCategory = { festival: 'festival', event: 'performance', performance: 'performance', sports: 'sports', movie: 'movie' };
  if (byCategory[item.category] || byCategory[item.anniversaryCategory]) {
    return byCategory[item.category] || byCategory[item.anniversaryCategory];
  }
  if (item.genre === 'movie') return 'movie';
  if (['baseball', 'basketball', 'volleyball', 'soccer', 'handball'].includes(item.genre)) return 'sports';
  return 'performance';
}
function searchCultureSourcePath(item) {
  const kind = searchCultureKindLabel(inferSearchCultureKind(item)) || '콘텐츠';
  const sub = searchCultureGenreLabel(item?.subGenre) || searchCultureGenreLabel(item?.genre);
  return sub && sub !== kind ? `${kind} · ${sub}` : kind;
}

export function GlobalSearchModal({
  calendar,
  chatMessages,
  memos,
  customCultureItems = [],
  onClose,
  onSelectDate,
  onOpenChatMessage,
  onOpenImage,
  onOpenMemo,
  onOpenPlaces,
  onOpenContent,
  initialQuery = '',
  inline = false,
  onQueryChange = null,
  initialCategory = null,
  onCategoryChange = null
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SearchCategoryTabs = __comp.SearchCategoryTabs || __deps.SearchCategoryTabs;
  const UnderlineTabs = __comp.UnderlineTabs || __deps.UnderlineTabs;
  const SearchIcon = __comp.SearchIcon || __deps.SearchIcon;
  const SearchResultLogRow = __comp.SearchResultLogRow || __deps.SearchResultLogRow || WidgetSearchResultLogRow;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const formatChatFileSize = __deps.formatChatFileSize
    || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.formatChatFileSize);
  const getChatFileTypeLabel = __deps.getChatFileTypeLabel
    || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.getChatFileTypeLabel);

  const [query, setQuery] = React.useState(initialQuery);
  // The 통합검색 page reports its query so Back from an opened result can restore it.
  const onQueryChangeRef = React.useRef(onQueryChange);
  onQueryChangeRef.current = onQueryChange;
  React.useEffect(() => {
    if (typeof onQueryChangeRef.current === 'function') onQueryChangeRef.current(query);
  }, [query]);
  const inputRef = React.useRef(null);
  React.useEffect(() => { inputRef.current?.focus(); }, []);

  const q = query.trim().toLowerCase();

  // chatMessages/memos are capped for display, so searching that array would miss older items.
  // A deliberate search is a correctness operation: query the complete server collections with
  // server source instead of silently returning a plausible-looking recent-only answer.
  const [fullHistory, setFullHistory] = React.useState(null);
  const [isLoadingFullHistory, setIsLoadingFullHistory] = React.useState(false);
  const [catalogContent, setCatalogContent] = React.useState([]);
  React.useEffect(() => {
    if (!q || fullHistory || isLoadingFullHistory || !calendar?.id) return;
    setIsLoadingFullHistory(true);
    const fetchIndex = __gatherUiDeps().fetchCalendarSearchIndex;
    let indexPromise;
    if (typeof fetchIndex === 'function') indexPromise = fetchIndex(calendar.id);
    else if (__fb()) indexPromise = Promise.all([
        withFirestoreReadTimeout(__fb().collection('calendars').doc(`cal_${calendar.id}`).collection('messages').get({ source: 'server' })),
        withFirestoreReadTimeout(__fb().collection('calendars').doc(`cal_${calendar.id}`).collection('memos').get({ source: 'server' }))
      ]).then(([messagesSnap, memosSnap]) => ({
        chatMessages: messagesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })),
        memos: memosSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })),
        customCultureItems: []
      }));
    else indexPromise = Promise.reject(new Error('search index unavailable'));
    indexPromise.then(index => {
      setFullHistory(index || { chatMessages: [], memos: [], customCultureItems: [] });
    }).catch(err => {
      console.warn('Full-history search fetch failed, falling back to already-loaded data:', err);
      setFullHistory({ chatMessages: [], memos: [], customCultureItems: [] });
    }).finally(() => {
      setIsLoadingFullHistory(false);
    });
  }, [q, fullHistory, isLoadingFullHistory, calendar?.id]);

  // Content feeds are static, immutable snapshots. Hydrate them only when a search is
  // actually requested, then search the complete catalog rather than the currently mounted
  // content tab's 60-card render window.
  React.useEffect(() => {
    if (!q || catalogContent.length > 0) return;
    // document.baseURI, not location: under /app/<id>/ the page's <base> points at the site root.
    const base = (typeof document !== 'undefined' && document.baseURI) ? new URL('./', document.baseURI).href : '/';
    Promise.all(['culture-performances', 'culture-festivals', 'culture-sports', 'culture-movies'].map(name =>
      fetch(`${base}data/${name}.json`, { cache: 'no-store' }).then(res => res.ok ? res.json() : { items: [] }).catch(() => ({ items: [] }))
    )).then(payloads => {
      const feedKinds = ['performance', 'festival', 'sports', 'movie'];
      const today = localTodaySeoul();
      const addDays = (iso, days) => localAddDays(iso, days) || iso;
      const stillListed = (item, kind) => {
        if (kind === 'movie' || item.genre === 'movie') {
          const release = /^\d{4}-\d{2}-\d{2}$/.test(String(item.releaseDate || item.startDate || '')) ? String(item.releaseDate || item.startDate) : '';
          if (!release || release > today) return true;
          const end = /^\d{4}-\d{2}-\d{2}$/.test(String(item.endDate || '')) && item.endDate !== release
            ? item.endDate
            : addDays(release, 28);
          return end >= today;
        }
        const end = item.endDate || item.startDate || '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(end))) return true;
        return end >= today;
      };
      const byId = new Map();
      payloads.forEach((payload, index) => (Array.isArray(payload?.items) ? payload.items : []).forEach(item => {
        if (!item?.id || byId.has(item.id)) return;
        const kind = item.kind || feedKinds[index];
        if (!stillListed(item, kind)) return;
        byId.set(item.id, { ...item, searchKind: kind });
      }));
      setCatalogContent(Array.from(byId.values()));
    });
  }, [q, catalogContent.length]);

  const contentSearchItems = React.useMemo(() => {
    const byId = new Map();
    [...(fullHistory?.customCultureItems || []), ...(customCultureItems || []), ...catalogContent].forEach(item => {
      if (item?.id) byId.set(item.id, item);
    });
    return Array.from(byId.values());
  }, [fullHistory, customCultureItems, catalogContent]);
  const contentMatches = React.useMemo(() => {
    if (!q) return [];
    return contentSearchItems.filter(item => {
      const kind = inferSearchCultureKind(item);
      const haystack = [
        item?.title, item?.description, item?.genre, item?.subGenre, item?.venue, item?.address,
        searchCultureGenreLabel(item?.genre), searchCultureGenreLabel(item?.subGenre),
        searchCultureKindLabel(kind), '콘텐츠', '컨텐츠'
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [contentSearchItems, q]);
  const matches = React.useMemo(
    () => computeCalendarSearchMatches(calendar, fullHistory?.chatMessages || chatMessages, fullHistory?.memos || memos, q),
    [calendar, fullHistory, chatMessages, memos, q]
  );

  const SimpleBottomSheetPicker = __deps.SimpleBottomSheetPicker;

  const isMobile = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 640px)').matches;

  const tabDefs = [
    { key: 'schedules', label: '일정', count: (matches.schedules || []).length },
    { key: 'chat', label: '채팅', count: (matches.chat || []).length },
    { key: 'photos', label: '사진', count: (matches.photos || []).length },
    { key: 'places', label: '장소', count: (matches.places || []).length },
    { key: 'tags', label: '사진 태그', count: (matches.tags || []).length },
    { key: 'expenses', label: '정산', count: (matches.expenses || []).length },
    { key: 'memos', label: '메모', count: (matches.memos || []).length },
    { key: 'files', label: '파일', count: (matches.files || []).length },
    { key: 'content', label: '콘텐츠', count: contentMatches.length }
  ];
  const hasResults = tabDefs.some(t => t.count > 0);

  const [activeTab, setActiveTabState] = React.useState(initialCategory || 'schedules');
  // Back from an opened result remounts the 통합검색 page with the category the user had picked
  // (initialCategory). Results can arrive a beat later, so that choice wins over the "first
  // non-empty category" jump below as soon as it has matches, until the user picks another tab.
  const preferredCategoryRef = React.useRef(initialCategory || null);
  const onCategoryChangeRef = React.useRef(onCategoryChange);
  onCategoryChangeRef.current = onCategoryChange;
  const setActiveTab = React.useCallback((key) => {
    preferredCategoryRef.current = null;
    setActiveTabState(key);
  }, []);
  React.useEffect(() => {
    if (typeof onCategoryChangeRef.current === 'function') onCategoryChangeRef.current(activeTab);
  }, [activeTab]);
  // Whenever the query (or its results) changes, jump to the first category that actually has
  // matches instead of leaving the user staring at an empty tab.
  React.useEffect(() => {
    if (!q) return;
    setActiveTabState(prev => pickSearchCategory(prev, preferredCategoryRef.current, tabDefs));
  }, [q, matches.schedules.length, matches.chat.length, (matches.photos || []).length, (matches.places || []).length, (matches.tags || []).length, matches.expenses.length, matches.memos.length, (matches.files || []).length, contentMatches.length]);

  const finishPick = React.useCallback((next) => {
    if (typeof next === 'function') next();
    if (!inline && typeof onClose === 'function') onClose();
  }, [inline, onClose]);

  const SEARCH_KIND = {
    schedules: { label: '일정', color: 'var(--v2-primary, #7C2FE5)' },
    chat: { label: '채팅', color: '#2563EB' },
    photos: { label: '사진', color: 'var(--v2-accent, #8B5CF6)' },
    places: { label: '장소', color: '#0D9488' },
    tags: { label: '사진 태그', color: 'var(--v2-accent, #7C3AED)' },
    expenses: { label: '정산', color: '#DC2626' },
    memos: { label: '메모', color: '#CA8A04' },
    files: { label: '파일', color: '#4B5563' },
    content: { label: '콘텐츠', color: '#EA580C' }
  };

  // The default view is a single chronological result stream. Category tabs remain
  // available for drilling down, but users no longer need to guess which tab contains
  // a matching record. This is intentionally deterministic text search, not AI.
  const allResults = React.useMemo(() => {
    const rows = [];
    (matches.schedules || []).forEach(item => rows.push({
      id: `schedule_${item.date}_${item.participantId}`,
      kind: 'schedules',
      pathLabel: item.participantName || '',
      title: item.note || item.participantName || '일정',
      meta: '',
      timeStr: formatDateWithDayName(item.date),
      onClick: () => finishPick(() => onSelectDate?.(item.date, { tab: 'participant', participantId: item.participantId })),
      sortStamp: item.date
    }));
    (matches.chat || []).forEach(item => rows.push({
      id: `chat_${item.id}`,
      kind: 'chat',
      pathLabel: item.participantName || '',
      title: item.text || '사진/미디어',
      meta: '',
      timeStr: formatLogTimestamp(item.timestamp),
      onClick: () => finishPick(() => onOpenChatMessage?.(item.id)),
      sortStamp: String(item.timestamp || 0).padStart(14, '0')
    }));
    (matches.photos || []).forEach((item, idx) => rows.push({
      id: `photo_${item.id || idx}`,
      kind: 'photos',
      pathLabel: '캘린더 사진',
      title: item.tags || '일정 사진',
      meta: '',
      timeStr: item.date ? formatDateWithDayName(item.date) : '',
      onClick: () => finishPick(() => { if (item.date) onSelectDate?.(item.date, { tab: 'photo' }); }),
      sortStamp: item.date || ''
    }));
    (matches.places || []).forEach(item => rows.push({
      id: `place_${item.id}`,
      kind: 'places',
      pathLabel: item.alias || item.name || '장소',
      title: item.name || item.alias || '장소',
      meta: item.memo || item.address || '',
      timeStr: item.address || '',
      onClick: () => finishPick(() => onOpenPlaces?.(item.id)),
      sortStamp: item.visitDate || ''
    }));
    (matches.expenses || []).forEach(item => rows.push({
      id: `expense_${item.id}`,
      kind: 'expenses',
      pathLabel: item.categoryName || '정산',
      title: item.label || item.url || '정산 항목',
      meta: `${item.amount < 0 ? '+' : '-'}${Math.abs(Number(item.amount)).toLocaleString()}원`,
      timeStr: formatDateWithDayName(item.date),
      onClick: () => finishPick(() => onSelectDate?.(item.date, { tab: 'settlement', expenseId: item.id })),
      sortStamp: item.date || ''
    }));
    (matches.memos || []).forEach(item => rows.push({
      id: `memo_${item.id}`,
      kind: 'memos',
      pathLabel: item.participantName || '',
      title: item.title || '메모',
      meta: item.text ? (item.text.length > 80 ? item.text.slice(0, 80) + '…' : item.text) : '',
      timeStr: formatLogTimestamp(item.createdAt),
      onClick: () => finishPick(() => onOpenMemo?.(item.id)),
      sortStamp: String(item.createdAt || 0).padStart(14, '0')
    }));
    (matches.tags || []).forEach(item => rows.push({
      id: `tag_${item.messageId}_${item.directMediaUrl ? 'direct' : item.imageIndex}`,
      kind: 'tags',
      pathLabel: '채팅 사진',
      title: item.tags || '사진 태그',
      meta: '',
      timeStr: '',
      thumb: item.thumb,
      onClick: () => finishPick(() => onOpenImage?.(item.messageId, item.imageIndex, item.directMediaUrl)),
      sortStamp: String(item.timestamp || 0).padStart(14, '0')
    }));
    (matches.files || []).forEach(item => rows.push({
      id: `file_${item.messageId}_${item.id}`,
      kind: 'files',
      pathLabel: item.participantName || '',
      title: item.name || '파일',
      meta: [typeof getChatFileTypeLabel === 'function' ? getChatFileTypeLabel(item) : '', typeof formatChatFileSize === 'function' ? formatChatFileSize(item.size) : ''].filter(Boolean).join(' · '),
      timeStr: formatLogTimestamp(item.uploadedAt),
      onClick: () => finishPick(() => onOpenChatMessage?.(item.messageId)),
      sortStamp: String(item.uploadedAt || 0).padStart(14, '0')
    }));
    contentMatches.forEach(item => {
      const venue = item.venue && item.venue !== '장소 확인 필요' ? item.venue : '';
      const address = item.address || '';
      rows.push({
        id: `content_${item.id}`,
        kind: 'content',
        pathLabel: searchCultureSourcePath(item),
        title: item.title || '제목 없음',
        meta: venue || address,
        timeStr: item.dateLabel || item.startDate || item.releaseDate || '',
        onClick: () => finishPick(() => {
          if (typeof onOpenContent === 'function') {
            const cultureKind = inferSearchCultureKind(item);
            const tabMap = { festival: 'festival', performance: 'culture', sports: 'sports', movie: 'movies' };
            onOpenContent({ ...item, contentTab: tabMap[cultureKind] || 'festival' });
          }
        }),
        sortStamp: String(item.startDate || item.releaseDate || item.createdAt || '')
      });
    });
    return rows.sort((a, b) => String(b.sortStamp || '').localeCompare(String(a.sortStamp || '')));
  }, [matches, contentMatches, finishPick, onOpenChatMessage, onOpenMemo, onOpenPlaces, onOpenContent, onOpenImage, onSelectDate]);

  const visibleResults = allResults.filter(item => item.kind === activeTab);

  const renderResultRow = (item) => /*#__PURE__*/React.createElement(SearchResultLogRow, {
    key: item.id,
    kindLabel: SEARCH_KIND[item.kind]?.label || '',
    kindColor: SEARCH_KIND[item.kind]?.color,
    badgeName: item.pathLabel ? highlightKeyword(item.pathLabel, q) : '',
    timeStr: item.timeStr,
    title: highlightKeyword(item.title, q),
    onClick: item.onClick
  }, item.meta ? highlightKeyword(item.meta, q) : null);

  const Frame = inline ? 'div' : ResizableModalContainer;
  const categoryPicker = isMobile && SimpleBottomSheetPicker ? /*#__PURE__*/React.createElement("div", {
    className: "global-search-category-wrap"
  }, /*#__PURE__*/React.createElement(SimpleBottomSheetPicker, {
    title: "검색 항목 선택",
    value: activeTab,
    options: tabDefs.map(t => {
      const hasCount = (t.count || 0) >= 1;
      const isMulti = String(t.count || 0).length > 1;
      return {
        value: t.key,
        label: /*#__PURE__*/React.createElement(React.Fragment, null, `${t.label} `, /*#__PURE__*/React.createElement("span", {
          className: `global-search-count-badge${hasCount ? ' has-count' : ''} ${isMulti ? 'is-multi-digit' : 'is-single-digit'}`,
          "data-digits": isMulti ? "multi" : "single",
          style: {
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            minWidth: '18px', height: '18px',
            width: isMulti ? 'auto' : '18px',
            aspectRatio: isMulti ? 'auto' : '1 / 1',
            borderRadius: '9999px',
            backgroundColor: hasCount ? 'var(--brand, #7C2FE5)' : 'var(--bg-secondary, #E2E8F0)',
            color: hasCount ? 'var(--on-brand, #FFFFFF)' : 'var(--text-muted, #475569)',
            fontSize: 'var(--font-size-sm)', fontWeight: 'bold',
            padding: isMulti ? '0 5px' : '0',
            marginLeft: '4px'
          }
        }, t.count))
      };
    }),
    onSelect: setActiveTab
  })) : null;

  const tabBar = q && hasResults ? (categoryPicker || (UnderlineTabs ? /*#__PURE__*/React.createElement(UnderlineTabs, {
    options: tabDefs.map(t => ({ value: t.key, label: t.label, badge: t.count })),
    value: activeTab,
    onChange: setActiveTab,
    activeColor: inline ? 'var(--v2-primary, #7C2FE5)' : 'var(--a-brand, #7C3AED)',
    variant: 'flush',
    className: 'global-search-tabs'
  }) : /*#__PURE__*/React.createElement(SearchCategoryTabs, { tabs: tabDefs, activeKey: activeTab, onSelect: setActiveTab, containerStyle: { width: '100%' } }))) : null;

  return /*#__PURE__*/React.createElement("div", {
    className: inline ? "global-search-page" : "modal-overlay",
    onClick: inline ? undefined : onClose,
    style: inline ? undefined : { zIndex: 11000 }
  }, /*#__PURE__*/React.createElement(Frame, {
    className: inline ? "global-search-page-card" : "modal-container",
    onClick: e => e.stopPropagation(),
    style: inline ? undefined : { maxWidth: '520px' }
  },
    /*#__PURE__*/React.createElement("div", { className: inline ? "modal-header global-search-header" : "modal-header" },
      /*#__PURE__*/React.createElement("h3", { style: { fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' } },
        /*#__PURE__*/React.createElement(SearchIcon, null), "검색"
      ),
      inline && /*#__PURE__*/React.createElement("input", {
        ref: inputRef,
        type: "text",
        className: "global-search-header-input",
        placeholder: "검색어를 입력해 주세요.",
        value: query,
        onChange: e => setQuery(e.target.value)
      }),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: onClose,
        'aria-label': '검색 닫기',
        style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }
      }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }))
    ),
    inline && tabBar,
    /*#__PURE__*/React.createElement("div", { className: `modal-body${!q || !hasResults ? ' is-empty' : ''}` },
      !inline && /*#__PURE__*/React.createElement("input", {
        ref: inputRef,
        type: "text",
        className: "form-input",
        style: { width: '100%' },
        placeholder: "일정, 채팅, 사진, 장소, 정산, 메모, 파일 검색...",
        value: query,
        onChange: e => setQuery(e.target.value)
      }),

      isLoadingFullHistory && /*#__PURE__*/React.createElement("div", {
        style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', marginTop: inline ? 0 : '8px' }
      }, "전체 기록에서 검색 중..."),

      !inline && tabBar,

      !q && /*#__PURE__*/React.createElement("div", {
        className: "global-search-empty"
      }, "검색어를 입력해 주세요."),
      q && !hasResults && !isLoadingFullHistory && /*#__PURE__*/React.createElement("div", {
        className: "global-search-empty"
      }, "검색 결과가 없습니다."),

      q && hasResults && activeTab === 'tags' && /*#__PURE__*/React.createElement("div", {
        className: "global-search-tag-grid",
        style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(88px, 100%), 1fr))', gap: '10px' }
      },
        matches.tags.map(entry => /*#__PURE__*/React.createElement("button", {
          key: `${entry.messageId}_${entry.directMediaUrl ? 'direct' : entry.imageIndex}`,
          type: "button",
          title: entry.tags,
          onClick: () => finishPick(() => onOpenImage && onOpenImage(entry.messageId, entry.imageIndex, entry.directMediaUrl)),
          style: { padding: 0, border: 0, background: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '4px' }
        },
          /*#__PURE__*/React.createElement("img", {
            src: entry.thumb,
            alt: entry.tags || '태그된 사진',
            loading: "lazy",
            decoding: "async",
            style: { width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 'var(--radius-sm)' }
          }),
          /*#__PURE__*/React.createElement("span", {
            style: { fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
          }, highlightKeyword(entry.tags || '', q))
        ))
      ),

      q && hasResults && activeTab !== 'tags' && /*#__PURE__*/React.createElement("div", {
        className: "global-search-result-list"
      }, visibleResults.map(renderResultRow))
    )
  ));
}

export function EditMessageModal({
  message,
  calendar,
  onSave,
  onDeleteMessage,
  onClose,
  onRequestConfirm,
  showToast
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const ChatParticipantSheet = __comp.ChatParticipantSheet || __deps.ChatParticipantSheet;
  const EmojiPickerIcon = __comp.EmojiPickerIcon || __deps.EmojiPickerIcon;
  const EmojiPickerSheet = __comp.EmojiPickerSheet || __deps.EmojiPickerSheet;
  const ImageProcessingOverlay = __comp.ImageProcessingOverlay || __deps.ImageProcessingOverlay;
  const ImageThumbRemoveButton = __comp.ImageThumbRemoveButton || __deps.ImageThumbRemoveButton;
  const ParticipantPickerButton = __comp.ParticipantPickerButton || __deps.ParticipantPickerButton || WidgetParticipantPickerButton;
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (function Shell(p) { return React.createElement('div', p, p.children); });
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon;
  const autoGrowTextarea = __deps.autoGrowTextarea;
  const appendChatImageFiles = __deps.appendChatImageFiles;
  const classifyChatComposerFiles = __deps.classifyChatComposerFiles
    || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.classifyChatComposerFiles);
  const createPendingChatFileAttachment = __deps.createPendingChatFileAttachment
    || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.createPendingChatFileAttachment);
  const formatChatFileSize = __deps.formatChatFileSize
    || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.formatChatFileSize);
  const getChatFileTypeLabel = __deps.getChatFileTypeLabel
    || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.getChatFileTypeLabel);
  const chatComposerAccept = (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.CHAT_COMPOSER_ACCEPT)
    || '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.rtf,application/pdf,image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,image/*';

  const [text, setText] = React.useState(message.text || '');
  const [participantId, setParticipantId] = React.useState(message.participantId || '');
  const [isPartSheetOpen, setIsPartSheetOpen] = React.useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = React.useState(false);
  const part = (calendar.participants || []).find(p => p.id === participantId);
  const [images, setImages] = React.useState(() => {
    const urls = Array.isArray(message.imageUrls) && message.imageUrls.length > 0
      ? message.imageUrls
      : (message.imageUrl ? [message.imageUrl] : []);
    const thumbs = Array.isArray(message.thumbUrls) && message.thumbUrls.length > 0
      ? message.thumbUrls
      : (message.thumbUrl ? [message.thumbUrl] : []);
    return urls.map((url, idx) => ({ original: url, thumbnail: thumbs[idx] || url, isExisting: true }));
  });
  const [fileAttachments, setFileAttachments] = React.useState(() => (
    Array.isArray(message.fileAttachments) ? message.fileAttachments.slice() : []
  ));
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRefEdit = React.useRef(null);
  const [imageProcessingEdit, setImageProcessingEdit] = React.useState(null);
  const editTextareaRef = React.useRef(null);
  React.useEffect(() => {
    const grow = () => {
      const el = editTextareaRef.current;
      if (!el || typeof autoGrowTextarea !== 'function') return;
      // Grow to fit existing message body on open (and after emoji/image changes).
      // Cap is large; modal-body scroll handles viewport overflow.
      autoGrowTextarea(el, 5000);
    };
    grow();
    requestAnimationFrame(() => {
      grow();
      requestAnimationFrame(grow);
    });
  }, [text, images.length]);
  const editMessageDirtySnapshot = () => JSON.stringify([
    text,
    participantId,
    images.map(img => [img.original, img.thumbnail, img.isExisting ? 1 : 0]),
    fileAttachments.map(f => [f.id || '', f.name || '', f.url || '', f.size || 0])
  ]);
  const { requestClose, overlayOnClick } = useModalDirtyGuard(
    onClose,
    onRequestConfirm,
    undefined,
    true,
    editMessageDirtySnapshot,
    message?.id || 'new'
  );

  const handleFileChangeEdit = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const classified = typeof classifyChatComposerFiles === 'function'
        ? classifyChatComposerFiles(files)
        : { images: Array.from(files || []).filter(f => /^image\//i.test(f.type || '')), documents: [], rejected: [] };
      if (classified.rejected && classified.rejected.length && showToast) {
        const hasVideo = classified.rejected.some(r => r.reason === 'video');
        const hasLarge = classified.rejected.some(r => r.reason === 'too-large');
        if (hasVideo) showToast('동영상은 업로드할 수 없습니다.', 'error');
        else if (hasLarge) showToast('파일이 너무 큽니다 (최대 20MB).', 'error');
        else showToast('지원하지 않는 파일 형식입니다.', 'error');
      }
      if (classified.images && classified.images.length) {
        if (typeof appendChatImageFiles === 'function') {
          await appendChatImageFiles({
            files: classified.images,
            currentCount: images.length,
            setImageProcessing: setImageProcessingEdit,
            setChatImages: setImages,
            showToast
          });
        } else {
          const remainingSlots = 200 - images.length;
          const filesToProcess = classified.images.slice(0, Math.max(0, remainingSlots));
          if (!filesToProcess.length) {
            if (showToast) showToast('사진 최대 200장', 'error');
          } else {
            setImageProcessingEdit({ current: 0, total: filesToProcess.length });
            const { succeeded, failed } = await processImageFilesSequentially(
              filesToProcess,
              progress => setImageProcessingEdit(progress)
            );
            if (succeeded.length > 0) setImages(prev => [...prev, ...succeeded]);
            if (failed.length > 0 && showToast) showToast(describeImageProcessingFailures(failed), 'error', 5000);
          }
        }
      }
      if (classified.documents && classified.documents.length && typeof createPendingChatFileAttachment === 'function') {
        const remaining = Math.max(0, 20 - (fileAttachments?.length || 0));
        const docs = classified.documents.slice(0, remaining).map(file => createPendingChatFileAttachment(file));
        if (classified.documents.length > remaining && showToast) showToast('파일은 최대 20개까지 첨부할 수 있습니다.', 'info');
        if (docs.length) {
          setFileAttachments(prev => [...(prev || []), ...docs]);
          showUndoableToast(showToast, docs.length + '개 파일 첨부완료', () => { setFileAttachments(prev => (prev || []).filter(item => !docs.includes(item))); return '첨부를 취소했습니다.'; });
        }
      }
    } catch (err) {
      console.error('handleFileChangeEdit unexpected error:', err);
      if (showToast) showToast('파일 첨부 중 오류', 'error', 5000);
    } finally {
      setImageProcessingEdit(null);
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if ((!text.trim() && images.length === 0) || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const saved = await onSave(text.trim(), images, participantId, fileAttachments);
      if (saved !== false) onClose();
    } catch (err) {
      console.error('EditMessageModal save error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteFromEdit = () => {
    if (isSubmitting || typeof onDeleteMessage !== 'function') return;
    onDeleteMessage(message);
    onClose();
  };

  const insertEmojiIntoEditInput = (emoji) => {
    const textarea = editTextareaRef.current;
    const start = textarea ? (textarea.selectionStart ?? text.length) : text.length;
    const end = textarea ? (textarea.selectionEnd ?? text.length) : text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus();
        const pos = start + emoji.length;
        textarea.setSelectionRange(pos, pos);
        if (typeof autoGrowTextarea === 'function') autoGrowTextarea(textarea, 5000);
      });
    }
  };

  // Mirrors the main composer's handlePasteImagesChat -- the edit textarea had no paste handler
  // at all before this, so Ctrl+V (or a right-click "이미지 복사" paste) here silently did
  // nothing while the same gesture in the composer attached the image with a progress overlay.
  const handlePasteImagesEdit = async (e) => {
    const pastedFiles = getImageFilesFromClipboardEvent(e);
    if (pastedFiles.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      await appendChatImageFiles({
        files: pastedFiles,
        currentCount: images.length,
        setImageProcessing: setImageProcessingEdit,
        setChatImages: setImages,
        showToast,
        intakeSource: 'paste'
      });
    } catch (err) {
      console.error('handlePasteImagesEdit unexpected error:', err);
      if (showToast) showToast('붙여넣은 사진 첨부 중 오류', 'error', 5000);
    } finally {
      setImageProcessingEdit(null);
    }
  };

  const handleClickPasteImagesEdit = async () => {
    const files = await readClipboardImageFiles(showToast);
    if (!files || files.length === 0) return;
    try {
      await appendChatImageFiles({
        files,
        currentCount: images.length,
        setImageProcessing: setImageProcessingEdit,
        setChatImages: setImages,
        showToast,
        intakeSource: 'paste'
      });
    } catch (err) {
      console.error('handleClickPasteImagesEdit unexpected error:', err);
      if (showToast) showToast('붙여넣은 사진 첨부 중 오류', 'error', 5000);
    } finally {
      setImageProcessingEdit(null);
    }
  };

  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "modal-overlay lds-bd",
    onClick: e => { if (!isSubmitting) overlayOnClick(e); },
    style: { zIndex: 11000 }
  }, /*#__PURE__*/React.createElement(ResizableModalContainer, {
    className: "modal-container",
    onClick: e => e.stopPropagation(),
    style: {
      width: '92%',
      maxWidth: '520px',
      borderRadius: '20px',
      // Grow with content; ResizableModalContainer also clamps to visualViewport
      maxHeight: 'min(92vh, 100dvh)',
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-header",
    style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0 }
  }, /*#__PURE__*/React.createElement("h3", {
    style: { fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }
  }, "채팅 수정"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => { if (!isSubmitting) requestClose(); },
    style: { background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }
  }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }))),
  // .modal-body handles the actual grow-then-scroll behavior (flex:1 1 auto, min-height:0,
  // overflow-y:auto, capped by .modal-container's own visualViewport-aware max-height set in
  // ResizableModalContainer) -- so this modal naturally grows taller with the message's content,
  // up to the visible screen height, and only then scrolls internally. The header/footer stay
  // pinned outside this scrolling region so the 취소/수정 buttons are never clipped off-screen.
  /*#__PURE__*/React.createElement("div", {
    className: "modal-body",
    style: {
      padding: '16px',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      flex: '1 1 auto',
      minHeight: 0,
      overflowY: 'auto'
    }
  },
  images.length > 0 ? /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignSelf: 'flex-start' }
  }, images.map((img, index) => /*#__PURE__*/React.createElement("div", {
    key: index,
    style: { position: 'relative', display: 'inline-block' }
  }, /*#__PURE__*/React.createElement("img", {
    src: img.thumbnail,
    alt: `수정 이미지 미리보기 ${index + 1}`,
    decoding: 'async',
    style: {
      width: '80px',
      height: '80px',
      objectFit: 'cover',
      borderRadius: 'var(--radius-md)',
      display: 'block',
      border: '1px solid var(--border-subtle)'
    }
  }), /*#__PURE__*/React.createElement(ImageThumbRemoveButton, {
    onClick: () => setImages(prev => prev.filter((_, idx) => idx !== index))
  })))) : null,
  /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      backgroundColor: 'var(--bg-primary)',
      border: '1px solid var(--border-subtle)',
      borderRadius: 'var(--radius-md)',
      padding: '8px'
    }
  }, /*#__PURE__*/React.createElement("textarea", {
    ref: editTextareaRef,
    placeholder: "수정할 채팅을 입력하세요...",
    value: text,
    onChange: e => {
      setText(e.target.value);
      // Grow with content; modal-body scrolls if the popup would exceed the viewport.
      autoGrowTextarea(e.target, 5000);
    },
    onPaste: handlePasteImagesEdit,
    style: {
      display: 'block',
      width: '100%',
      minHeight: '80px',
      resize: 'none',
      border: 'none',
      backgroundColor: 'transparent',
      fontSize: 'var(--font-size-base)',
      lineHeight: '1.45',
      fontFamily: 'inherit',
      outline: 'none',
      boxSizing: 'border-box',
      // Full width — emoji/image actions sit on their own row below (no paddingRight reserved).
      paddingRight: 0,
      paddingBottom: '4px',
      overflowY: 'hidden'
    }
  }),
  fileAttachments && fileAttachments.length > 0 ? /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px', width: '100%' }
  }, fileAttachments.map((file, index) => /*#__PURE__*/React.createElement("div", {
    key: file.id || index,
    style: {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
      border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)',
      padding: '8px 10px', backgroundColor: 'var(--bg-secondary)'
    }
  },
    /*#__PURE__*/React.createElement("div", { style: { minWidth: 0, flex: 1 } },
      /*#__PURE__*/React.createElement("div", {
        style: { fontWeight: 800, fontSize: 'var(--font-size-md)', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word' }
      }, file.name || '파일'),
      /*#__PURE__*/React.createElement("div", {
        style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', fontWeight: 600 }
      }, [typeof getChatFileTypeLabel === 'function' ? getChatFileTypeLabel(file) : '', typeof formatChatFileSize === 'function' ? formatChatFileSize(file.size) : ''].filter(Boolean).join(' · '))
    ),
    /*#__PURE__*/React.createElement("button", {
      type: 'button',
      onClick: () => setFileAttachments(prev => prev.filter((_, idx) => idx !== index)),
      'aria-label': '파일 첨부 제거',
      style: { border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontWeight: 800, padding: '4px 6px' }
    }, '×')
  ))) : null,
  /*#__PURE__*/React.createElement("input", {
    ref: fileInputRefEdit,
    type: "file",
    accept: chatComposerAccept,
    multiple: true,
    style: { position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0,0,0,0)', border: 0 },
    onChange: handleFileChangeEdit
  }), /*#__PURE__*/React.createElement("div", {
    style: { display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '6px' }
  },
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => setIsEmojiPickerOpen(true),
      title: "이모티콘 추가",
      style: {
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        border: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--bg-card)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        padding: 0,
        color: 'var(--text-muted)'
      }
    }, /*#__PURE__*/React.createElement(EmojiPickerIcon, null)),
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => fileInputRefEdit.current && fileInputRefEdit.current.click(),
      title: "파일 업로드",
      "aria-label": "파일 업로드",
      style: {
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        border: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--bg-card)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        padding: 0,
        color: 'var(--text-muted)'
      }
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
      className: "lucide lucide-paperclip"
    }, /*#__PURE__*/React.createElement("path", {
      d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"
    }))),
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: handleClickPasteImagesEdit,
      title: "붙여넣기",
      style: {
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        border: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--bg-card)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        padding: 0,
        color: 'var(--text-muted)'
      }
    }, /*#__PURE__*/React.createElement("svg", {
      xmlns: "http://www.w3.org/2000/svg", width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round"
    }, /*#__PURE__*/React.createElement("path", { d: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" }), /*#__PURE__*/React.createElement("rect", { x: "9", y: "3", width: "6", height: "4", rx: "1" }))))
  )), /*#__PURE__*/React.createElement("div", {
    className: "modal-footer",
    style: { display: 'flex', padding: '12px 18px', borderTop: '1px solid var(--border-subtle)', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }
  },
    /* Participant reassignment -- fixes a message posted under the wrong participant */
    /*#__PURE__*/React.createElement(ParticipantPickerButton, {
      participant: part,
      onClick: () => setIsPartSheetOpen(true)
    }),
    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn",
        disabled: isSubmitting,
        onClick: handleDeleteFromEdit,
        title: "삭제",
        style: {
          height: '44px', minHeight: '44px', fontSize: 'var(--font-size-base)', padding: '0 14px',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
          border: '1px solid #EF4444', color: '#EF4444', background: 'var(--bg-card)',
          borderRadius: 'var(--radius-sm)', cursor: isSubmitting ? 'not-allowed' : 'pointer'
        }
      }, TrashIcon ? /*#__PURE__*/React.createElement(TrashIcon, { size: 16 }) : '삭제'),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-secondary",
        disabled: isSubmitting,
        onClick: onClose,
        style: { height: '44px', minHeight: '44px', fontSize: 'var(--font-size-base)', padding: '0 16px' }
      }, "취소"),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "btn btn-poll-create",
        disabled: isSubmitting || (!text.trim() && images.length === 0 && !(fileAttachments && fileAttachments.length)),
        onClick: handleSave,
        style: { height: '44px', minHeight: '44px', fontSize: 'var(--font-size-base)', padding: '0 16px', opacity: (text.trim() || images.length > 0 || (fileAttachments && fileAttachments.length > 0)) && !isSubmitting ? 1 : 0.6 }
      }, isSubmitting ? '...' : "수정")
    )
  ))), isPartSheetOpen && /*#__PURE__*/React.createElement(ChatParticipantSheet, {
    calendar: calendar,
    selectedId: participantId,
    onSelect: id => { setParticipantId(id); setIsPartSheetOpen(false); },
    onClose: () => setIsPartSheetOpen(false)
  }), isEmojiPickerOpen && /*#__PURE__*/React.createElement(EmojiPickerSheet, {
    onSelect: insertEmojiIntoEditInput,
    onClose: () => setIsEmojiPickerOpen(false)
  }), imageProcessingEdit && /*#__PURE__*/React.createElement(ImageProcessingOverlay, imageProcessingEdit));
}

  if (typeof window !== 'undefined') {
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    CalendarGrid: CalendarGrid,
    CommentsSection: CommentsSection,
    MemoCard: MemoCard,
    MemoCommentFold: MemoCommentFold,
    PollList: PollList,
    GlobalSearchModal: GlobalSearchModal,
    EditMessageModal: EditMessageModal,
  });
}
