/**
 * Chat room view (P4-16)
 */

import { stableUiComponent } from '../core/lazy-ui-proxy.js';
import { matchMemePoolByKeyword } from '../core/meme-pool.js';
import { useChatTypingPresence } from '../core/chat-typing-presence.js';
import { findMemoShareUrlInText } from '../core/memo-share-link.js';
import { PanelResizeHandle } from './ui-widgets.js';
import { launchClipboardConfetti } from './celebrate-confetti.js';
import { showUndoableToast } from '../core/undo-toast.js';

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
const GATHER_APP_UTILS = window.GATHER_APP_UTILS || {};
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
function useChatSendGuard(onSend, canSend = true) {
  const sharedGuard = window.GATHER_APP_UTILS && window.GATHER_APP_UTILS.useChatSendGuard;
  if (typeof sharedGuard === 'function') return sharedGuard(onSend, canSend);
  const React = window.React;
  const lockRef = React.useRef(false);
  return React.useCallback((...args) => {
    const isAllowed = typeof canSend === 'function' ? canSend(...args) : Boolean(canSend);
    if (!isAllowed || lockRef.current) return;
    lockRef.current = true;
    let result;
    try {
      result = onSend && onSend(...args);
    } catch (error) {
      setTimeout(() => { lockRef.current = false; }, 250);
      console.error('chat send failed:', error);
      return;
    }
    Promise.resolve(result).catch(error => {
      console.error('chat send failed:', error);
    }).finally(() => {
      setTimeout(() => {
        lockRef.current = false;
      }, 250);
    });
  }, [onSend, canSend]);
}
/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}

function formatChatDividerDate(...args) {
  const f = __gatherUiDeps().formatChatDividerDate || GATHER_APP_UTILS.formatChatDividerDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatChatTime(...args) {
  const f = __gatherUiDeps().formatChatTime || GATHER_APP_UTILS.formatChatTime;
  return typeof f === 'function' ? f(...args) : undefined;
}
function readClipboardImageFiles(...args) {
  const f = __gatherUiDeps().readClipboardImageFiles || GATHER_APP_UTILS.readClipboardImageFiles;
  return typeof f === 'function' ? f(...args) : Promise.resolve([]);
}
function getImageFilesFromClipboardEvent(...args) {
  const f = __gatherUiDeps().getImageFilesFromClipboardEvent || GATHER_APP_UTILS.getImageFilesFromClipboardEvent;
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
function getPinnedNotices(...args) {
  const f = __gatherUiDeps().getPinnedNotices || GATHER_APP_UTILS.getPinnedNotices;
  return typeof f === 'function' ? f(...args) : undefined;
}
function renderTextWithUrlBadge(...args) {
  const f = __gatherUiDeps().renderTextWithUrlBadge || GATHER_APP_UTILS.renderTextWithUrlBadge;
  return typeof f === 'function' ? f(...args) : undefined;
}
function renderChatMessageBody(...args) {
  const f = __gatherUiDeps().renderChatMessageBody || GATHER_APP_UTILS.renderChatMessageBody;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatChatHeaderTitle(...args) {
  const f = __gatherUiDeps().formatChatHeaderTitle || GATHER_APP_UTILS.formatChatHeaderTitle;
  return typeof f === 'function' ? f(...args) : undefined;
}
function compactParticipantName(name) {
  const value = String(name || '').trim();
  return /^[가-힣]{3,4}$/.test(value) ? value.slice(1) : value;
}
function isEmojiOnlyChatText(...args) {
  const f = __gatherUiDeps().isEmojiOnlyChatText || GATHER_APP_UTILS.isEmojiOnlyChatText;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getDirectChatMediaInfo(...args) {
  const f = __gatherUiDeps().getDirectChatMediaInfo || GATHER_APP_UTILS.getDirectChatMediaInfo;
  return typeof f === 'function' ? f(...args) : undefined;
}

function memoShareConfig() {
  return { publicCalendarIds: window.GATHER_APP_CONFIG?.PUBLIC_CALENDAR_IDS || [] };
}

const MEMO_SHARE_CACHE_LIMIT = 120;
const memoShareCache = new Map();
const memoShareInflight = new Map();

function memoShareCacheKey(share) {
  return `${share?.calendarId || ''}:${share?.memoId || ''}`;
}

function cacheSharedMemo(key, memo) {
  memoShareCache.set(key, memo);
  if (memoShareCache.size > MEMO_SHARE_CACHE_LIMIT) {
    const oldestKey = memoShareCache.keys().next().value;
    if (oldestKey) memoShareCache.delete(oldestKey);
  }
}

async function fetchSharedMemo(share) {
  if (!share) return null;
  const db = __fb();
  if (db) {
    const snapshot = await db.collection('calendars').doc(`cal_${share.calendarId}`).collection('memos').doc(share.memoId).get();
    return snapshot?.exists ? { id: snapshot.id, ...snapshot.data() } : null;
  }
  const projectId = window.GATHER_FIREBASE_DEPS?.projectId || '';
  const decode = window.GATHER_FIREBASE_DEPS?.firestoreDocumentToJs;
  if (!projectId || typeof decode !== 'function') return null;
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/calendars/cal_${encodeURIComponent(share.calendarId)}/memos/${encodeURIComponent(share.memoId)}`,
    { cache: 'no-store' }
  );
  if (!response.ok) return null;
  return { id: share.memoId, ...decode(await response.json()) };
}

function readSharedMemo(share) {
  const key = memoShareCacheKey(share);
  if (!key) return Promise.resolve(null);
  if (memoShareCache.has(key)) return Promise.resolve(memoShareCache.get(key));
  if (memoShareInflight.has(key)) return memoShareInflight.get(key);
  const request = fetchSharedMemo(share).then(memo => {
    if (memo) cacheSharedMemo(key, memo);
    return memo;
  }).finally(() => memoShareInflight.delete(key));
  memoShareInflight.set(key, request);
  return request;
}

/**
 * A pasted internal memo link is deliberately rendered through the actual
 * MemoCard, rather than a second "chat preview" lookalike. This keeps image,
 * video, tag and comment behaviour identical to the memo page while the link
 * itself remains the fallback if the source is unavailable or unreadable.
 */
function ChatMemoShareCard({ share, calendar, onEditMemo, memoOverride = null, onMemoChange, setActiveLightbox, showToast, onRequestConfirm }) {
  const React = window.React;
  const MemoCard = window.GATHER_UI_COMPONENTS?.MemoCard || window.GATHER_UI_DEPS?.MemoCard;
  const [state, setState] = React.useState({ status: 'loading', memo: null });

  React.useEffect(() => {
    let disposed = false;
    setState({ status: 'loading', memo: null });
    readSharedMemo(share).then(memo => {
      if (!disposed) setState(memo ? { status: 'ready', memo } : { status: 'missing', memo: null });
    }).catch(() => {
      if (!disposed) setState({ status: 'missing', memo: null });
    });
    return () => { disposed = true; };
  }, [share?.calendarId, share?.memoId]);

  const openSourceMemo = async () => {
    if (share.calendarId === calendar?.id && state.memo && typeof onEditMemo === 'function') {
      if (typeof window.__gatherLoadViewUi === 'function') {
        await window.__gatherLoadViewUi('memo').catch(() => {});
      }
      onEditMemo(memoOverride || state.memo, share);
      return;
    }
    // A foreign-calendar item must keep its source context; the share route
    // is the only route that can resolve its source participant permissions.
    window.location.assign(share.url);
  };
  const copyShareUrl = async () => {
    try {
      await navigator.clipboard?.writeText(share.url);
      showToast?.('메모 공유 링크를 복사했습니다.', 'success');
    } catch (_) {
      showToast?.('메모 공유 링크를 복사하지 못했습니다.', 'error');
    }
  };
  const updateMemo = async patch => {
    const memo = state.memo;
    const db = __fb();
    if (!memo || !db) return false;
    try {
      const updatedAt = Date.now();
      await db.collection('calendars').doc(`cal_${share.calendarId}`).collection('memos').doc(share.memoId).update({ ...patch, updatedAt });
      const nextMemo = { ...memo, ...patch, updatedAt };
      cacheSharedMemo(memoShareCacheKey(share), nextMemo);
      onMemoChange?.(nextMemo);
      setState(previous => {
        if (!previous.memo) return previous;
        return { ...previous, memo: { ...previous.memo, ...patch, updatedAt } };
      });
      return true;
    } catch (_) {
      showToast?.('공유 메모를 저장하지 못했습니다. 권한과 연결 상태를 확인해 주세요.', 'error');
      return false;
    }
  };

  if (state.status === 'loading') {
    return /*#__PURE__*/React.createElement('div', {
      className: 'chat-memo-share-loading', role: 'status', 'aria-label': '공유 메모 불러오는 중'
    }, '공유 메모를 불러오는 중…');
  }
  if (state.status !== 'ready' || !state.memo || typeof MemoCard !== 'function') {
    return /*#__PURE__*/React.createElement('a', {
      className: 'chat-memo-share-fallback', href: share.url,
      onClick: event => { event.preventDefault(); openSourceMemo(); }
    }, '공유 메모 열기');
  }

  const memo = memoOverride || state.memo;
  if (memo?._deleted) {
    return /*#__PURE__*/React.createElement('div', {
      className: 'chat-memo-share-loading', role: 'status'
    }, '삭제된 메모입니다.');
  }
  return /*#__PURE__*/React.createElement('div', {
    // Do not mark this wrapper as data-stop-card-open. MemoCard checks that marker on every
    // ancestor before opening its editor, which made the card itself inert in chat. We still
    // stop propagation after MemoCard has received the click so the surrounding message bubble
    // cannot turn a memo edit into a chat-row action.
    className: 'chat-memo-share-card v2-memo-card-wrap',
    onClick: event => event.stopPropagation()
  }, /*#__PURE__*/React.createElement(MemoCard, {
    memo,
    calendar,
    variant: 'v2-page',
    onOpenEdit: openSourceMemo,
    onTogglePin: () => updateMemo({ isPinned: !memo.isPinned }),
    onShare: copyShareUrl,
    // Tags are metadata controls, not the open affordance. The card surface itself opens the
    // editor just like it does on the regular memo page.
    onSelectTag: () => {},
    onCommentsChange: comments => updateMemo({ comments }),
    onRequestConfirm,
    showToast,
    setActiveLightbox,
    effectivePinned: !!memo.isPinned,
  }));
}
export function ChatRoomView({
  calendar,
  memePool = [],
  onSendMemeImage,
  chatMessages,
  loadingOlderChat,
  hasMoreOlderChat,
  onLoadOlderChat,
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
  chatFileAttachments = [],
  setChatFileAttachments,
  chatReplyTarget = null,
  setChatReplyTarget,
  activeLightbox,
  setActiveLightbox,
  onSend,
  onDeleteMessage,
  onEditMessage,
  onAddPinnedNotice,
  onRemovePinnedNotice,
  onRegisterMenuActions,
  onBack,
  isHeaderVisible,
  handleChatScroll,
  onRevealChatInput,
  onToggleChatInputPin,
  chatMessagesContainerRef,
  showToast,
  onPromoteImageUrl,
  onSaveImageTags,
  onSearchTag,
  onShare,
  isDarkTheme,
  onToggleTheme,
  fontScalePercent,
  onDecreaseFont,
  onIncreaseFont,
  isChatNotifyEnabled,
  onToggleChatNotifications,
  onOpenGallery,
  onChangeView,
  stickyVideoKey,
  onActivateVideo,
  onDeletePhoto,
  onReplacePhoto,
  onJumpToChatMessage,
  onJumpToMemo,
  onJumpToMeetingDate,
  onGetChatMessageOrdinal,
  onGetGalleryPhotoOrdinal,
  onRequestConfirm,
  syncStatus = null,
  externalFocusMessageId = null
,
  onOpenAppSettings
,
  chatCount = 0,
  settlementBadge = null,
  galleryCount = 0,
  placeCount = 0,
  memoCount = 0,
  chatLastAuthor = null,
  settlementLastDate = null,
  galleryLastDate = null,
  placeLastName = null,
  memoLastTitleWord = null,
  renderV2
}) {
  const React = window.React;
  const { typingParticipantIds, announceTyping, stopTyping } = useChatTypingPresence({
    React,
    getDb: __fb,
    calendarId: calendar?.id,
    participantId: chatParticipantId
  });
  const HeaderSearchIcon = ({ size = 20 }) => /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, /*#__PURE__*/React.createElement("circle", { cx: "11", cy: "11", r: "8" }), /*#__PURE__*/React.createElement("path", { d: "m21 21-4.3-4.3" }));
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const BackArrowIcon = __comp.BackArrowIcon || __deps.BackArrowIcon;
  const SmallXIcon = __comp.SmallXIcon || __deps.SmallXIcon;
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon;
  const PencilIcon = __comp.PencilIcon || __deps.PencilIcon;
  const ReplyIcon = __comp.ReplyIcon || __deps.ReplyIcon;
  const ThreeLinesIcon = __comp.ThreeLinesIcon || __deps.ThreeLinesIcon;
  const SearchIcon = __comp.SearchIcon || __deps.SearchIcon || HeaderSearchIcon;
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
  const MegaphoneIcon = __comp.MegaphoneIcon || __deps.MegaphoneIcon;
  const EmojiPickerIcon = __comp.EmojiPickerIcon || __deps.EmojiPickerIcon;
  const ChatGalleryModal = __comp.ChatGalleryModal || __deps.ChatGalleryModal;
  const MemoView = __comp.MemoView || __deps.MemoView;
      const ChatSideMenu = __comp.ChatSideMenu || __deps.ChatSideMenu;
  const EmojiPickerSheet = __comp.EmojiPickerSheet || __deps.EmojiPickerSheet;
  const ImageProcessingOverlay = __comp.ImageProcessingOverlay || __deps.ImageProcessingOverlay;
  const ImageThumbRemoveButton = __comp.ImageThumbRemoveButton || __deps.ImageThumbRemoveButton;
  const InlineSearchBar = __comp.InlineSearchBar || __deps.InlineSearchBar;
  const Lightbox = stableUiComponent('Lightbox', __comp) || __deps.Lightbox;
  const ParticipantPickerButton = __comp.ParticipantPickerButton || __deps.ParticipantPickerButton;
  const getActiveParticipants = __deps.getActiveParticipants;
  const extractFirstUrl = __deps.extractFirstUrl;
  const autoGrowTextarea = __deps.autoGrowTextarea;
  const getChatLastReadTimestamp = __deps.getChatLastReadTimestamp;
  const setChatLastReadTimestamp = __deps.setChatLastReadTimestamp;
  const appendChatImageFiles = __deps.appendChatImageFiles;
  const classifyChatComposerFiles = __deps.classifyChatComposerFiles || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.classifyChatComposerFiles);
  const chatComposerAccept = (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.CHAT_COMPOSER_ACCEPT) || '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.rtf,application/pdf,image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,image/*';
  const createPendingChatFileAttachment = __deps.createPendingChatFileAttachment || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.createPendingChatFileAttachment);
  const formatChatFileSize = __deps.formatChatFileSize || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.formatChatFileSize);
  const getChatFileTypeLabel = __deps.getChatFileTypeLabel || (window.GATHER_CHAT_FILE_ATTACHMENTS && window.GATHER_CHAT_FILE_ATTACHMENTS.getChatFileTypeLabel);
  const DocumentLightbox = __comp.DocumentLightbox || __deps.DocumentLightbox;
  const confetti = __deps.confetti || window.confetti;
  const CONFETTI_Z_INDEX = __deps.CONFETTI_Z_INDEX;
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

  const [viewportBottom, setViewportBottom] = React.useState(0);
  const [composerHeight, setComposerHeight] = React.useState(0);
  // Keep the desktop composer at the original compact height on every open. Height is
  // intentionally session-local; a previous oversized drag must not become the new default.
  const COMPOSER_MIN_INPUT_HEIGHT = 44;
  const [composerInputHeight, setComposerInputHeight] = React.useState(COMPOSER_MIN_INPUT_HEIGHT);
  const MAX_COMPOSER_INPUT_HEIGHT = 360;
  const composerResizeRef = React.useRef(null);
  const memeTagDragRef = React.useRef(null);
  const textareaScrollRestoreRef = React.useRef(null);
  const chatComposerRef = React.useRef(null);
  const [isInputFocused, setIsInputFocused] = React.useState(false);
  // 밈 키보드: 입력 중인 텍스트가 memePool의 해시태그와 겹치면 "#태그 (n)" 칩을 보여주고,
  // 누르면 그 태그의 썸네일을 펼친다. 한 번에 하나의 태그만 펼쳐둔다(여러 개를 동시에 펼치면
  // 좁은 화면에서 입력창을 다 가림).
  const memeMatches = React.useMemo(() => matchMemePoolByKeyword(memePool, chatInput), [memePool, chatInput]);
  const [expandedMemeTag, setExpandedMemeTag] = React.useState(null);
  const [memePreviewItem, setMemePreviewItem] = React.useState(null);
  React.useEffect(() => {
    if (!memeMatches.some(m => m.tag === expandedMemeTag)) setExpandedMemeTag(null);
  }, [memeMatches, expandedMemeTag]);
  React.useEffect(() => {
    if (!memePreviewItem) return undefined;
    const handleEscape = event => {
      if (event.key === 'Escape') setMemePreviewItem(null);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [memePreviewItem]);
  // 'closed' (default -- nothing shown) | 'list' (existing notices + 공지 추가) | 'add' (textarea)
  const [noticePanelMode, setNoticePanelMode] = React.useState('closed');
  const [noticeInput, setNoticeInput] = React.useState('');
  const [isChatSideMenuOpen, setIsChatSideMenuOpen] = React.useState(false);
  const [isChatGalleryOpen, setIsChatGalleryOpen] = React.useState(false);
  const [chatMemoEditingTarget, setChatMemoEditingTarget] = React.useState(null);
  const [chatMemoOverrides, setChatMemoOverrides] = React.useState({});
  const [isMemoViewReady, setIsMemoViewReady] = React.useState(() => !!(window.GATHER_UI_COMPONENTS?.MemoView || window.GATHER_UI_DEPS?.MemoView));
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchFocusIndex, setSearchFocusIndex] = React.useState(0);
  const visibleChatMessages = React.useMemo(() => {
    return Array.isArray(chatMessages)
      ? chatMessages.filter(msg => msg && msg.uploadSource !== 'meeting' && msg.uploadSource !== 'gallery' && !meetingPhotoMessageIds.has(msg.id))
      : [];
  }, [chatMessages, meetingPhotoMessageIds]);

  React.useEffect(() => {
    if (chatMemoEditingTarget && !isMemoViewReady) {
      const loader = typeof window.__gatherLoadViewUi === 'function'
        ? window.__gatherLoadViewUi('memo')
        : import('./ui-memo-view.js');
      loader.then(() => setIsMemoViewReady(true)).catch(err => console.warn('Failed to load MemoView for chat editing', err));
    }
  }, [chatMemoEditingTarget, isMemoViewReady]);
  React.useEffect(() => {
    if (!isMemoViewReady && visibleChatMessages.some(m => m?.text && (m.text.includes('/memo/') || m.text.includes('view=memo')))) {
      if (typeof window.__gatherLoadViewUi === 'function') {
        window.__gatherLoadViewUi('memo').then(() => setIsMemoViewReady(true)).catch(() => {});
      }
    }
  }, [visibleChatMessages, isMemoViewReady]);

  // Live chat is a short window. A query must scan the whole message collection or
  // anything older than that window looks like it was never said.
  const [chatSearchArchive, setChatSearchArchive] = React.useState({ calId: '', status: 'idle', messages: null });
  const chatSearchArchiveRef = React.useRef(chatSearchArchive);
  chatSearchArchiveRef.current = chatSearchArchive;
  const chatSearchRequestRef = React.useRef(0);
  const chatSearchActive = Boolean(String(searchQuery || '').trim());
  React.useEffect(() => {
    const calId = calendar?.id || '';
    if (!chatSearchActive || !calId) return undefined;
    const current = chatSearchArchiveRef.current;
    if (current.calId === calId && (current.status === 'ready' || current.status === 'loading')) return undefined;
    const requestId = chatSearchRequestRef.current + 1;
    chatSearchRequestRef.current = requestId;
    const next = { calId, status: 'loading', messages: null };
    chatSearchArchiveRef.current = next;
    setChatSearchArchive(next);
    const fetchIndex = (typeof window !== 'undefined' && window.GATHER_UI_DEPS && window.GATHER_UI_DEPS.fetchCalendarSearchIndex) || null;
    const run = typeof fetchIndex === 'function' ? fetchIndex(calId) : Promise.reject(new Error('search index unavailable'));
    Promise.resolve(run).then(index => {
      if (chatSearchRequestRef.current !== requestId) return;
      const ready = {
        calId,
        status: 'ready',
        messages: Array.isArray(index?.chatMessages) ? index.chatMessages : []
      };
      chatSearchArchiveRef.current = ready;
      setChatSearchArchive(ready);
    }).catch(err => {
      console.warn('full chat search failed', err);
      if (chatSearchRequestRef.current !== requestId) return;
      const failed = { calId, status: 'error', messages: null };
      chatSearchArchiveRef.current = failed;
      setChatSearchArchive(failed);
    });
    return undefined;
  }, [chatSearchActive, calendar?.id]);

  const chatFeedMessages = React.useMemo(() => {
    const query = String(searchQuery || '').trim().toLowerCase();
    if (!query) return visibleChatMessages;
    const calId = calendar?.id || '';
    const archive = chatSearchArchive.calId === calId && Array.isArray(chatSearchArchive.messages)
      ? chatSearchArchive.messages
      : null;
    if (!archive) return visibleChatMessages;
    const blocked = (msg) => !msg
      || msg.uploadSource === 'meeting'
      || msg.uploadSource === 'gallery'
      || (msg.id && meetingPhotoMessageIds && typeof meetingPhotoMessageIds.has === 'function' && meetingPhotoMessageIds.has(msg.id));
    const byId = new Map();
    visibleChatMessages.forEach((msg, index) => {
      if (!msg) return;
      byId.set(msg.id || `live-${index}`, msg);
    });
    archive.forEach(msg => {
      if (blocked(msg) || !msg.id || byId.has(msg.id)) return;
      if (!String(msg.text || '').toLowerCase().includes(query)) return;
      byId.set(msg.id, msg);
    });
    return Array.from(byId.values()).sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
  }, [visibleChatMessages, searchQuery, chatSearchArchive, calendar?.id, meetingPhotoMessageIds]);
  const chatSearchPending = chatSearchActive && chatSearchArchive.status !== 'ready' && chatSearchArchive.status !== 'error';

  // Ordered list of message IDs matching the current search query (for ▲▼ navigation)
  const searchMatchIds = React.useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();
    if (!q) return [];
    return chatFeedMessages
      .filter(m => m.text && String(m.text).toLowerCase().includes(q))
      .map(m => m.id)
      .filter(id => !!id);
  }, [chatFeedMessages, searchQuery]);

  const clampedFocusIdx = searchMatchIds.length > 0
    ? Math.max(0, Math.min(searchFocusIndex, searchMatchIds.length - 1))
    : 0;
  const focusedMsgId = searchMatchIds.length > 0 ? searchMatchIds[clampedFocusIdx] : null;

  // Scroll focused match into view whenever it changes
  React.useEffect(() => {
    if (!focusedMsgId) return;
    const el = document.querySelector('[data-msg-row-id="' + focusedMsgId + '"]');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusedMsgId]);

  const pinnedNotices = getPinnedNotices(calendar);
  const revealedMsgId = useTapRevealedMsgId();

  // v2 shell (PC): the side-nav is always visible, so it has nowhere to route a "메뉴" button
  // click the way the mobile drawer does -- instead it wants to call this room's own 대화검색/
  // 공지사항 actions directly from the side-nav's per-tab submenu. Both bits of state are local
  // to this component (isSearchOpen/noticePanelMode), so hand them out via a plain callback-ref
  // registration instead of threading new "open" props through every render (this component
  // re-renders on every message; a stable registration effect is cheaper and simpler than a
  // boolean/counter prop). onRegisterMenuActions is optional -- the default (non-v2) shell never
  // passes it.
  React.useEffect(() => {
    if (typeof onRegisterMenuActions !== 'function') return undefined;
    onRegisterMenuActions({
      search: () => {
        if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) window.__gatherOpenPageSearch();
        else setIsSearchOpen(true);
      },
      notice: () => {
        if (pinnedNotices.length > 0) {
          setNoticePanelMode('list');
        } else {
          setNoticeInput('');
          setNoticePanelMode('add');
        }
      },
    });
    return () => onRegisterMenuActions(null);
  }, [onRegisterMenuActions, pinnedNotices.length]);

  // Read-up-to-here marker: capture the read timestamp as it was BEFORE this view marks
  // everything read, so the marker can be placed at the right spot in the message list.
  // Mirrors the same browser-storage key CommentsSection uses for its unread badge.
  const [priorReadTimestamp] = React.useState(() => getChatLastReadTimestamp(calendar.id));
  React.useEffect(() => {
    const latest = visibleChatMessages.length > 0 ? visibleChatMessages[visibleChatMessages.length - 1].timestamp : 0;
    if (latest > 0) setChatLastReadTimestamp(calendar.id, latest);
  }, [calendar.id, visibleChatMessages.length > 0 ? visibleChatMessages[visibleChatMessages.length - 1]?.timestamp : 0]);

  // Scroll-to-bottom floating button: shown once scrolled far enough away from the latest
  // message that swiping back down manually would be tedious.
  const [showScrollToBottom, setShowScrollToBottom] = React.useState(false);
  // "새로운 메시지" banner: distinct from the generic scroll-to-bottom button above -- this one
  // only appears when a message actually arrives WHILE the user is reading older history
  // (scrolled away from the bottom), replacing the generic button with a labeled pill so a new
  // message doesn't go unnoticed. Clears once the user scrolls back near the bottom themselves.
  const [hasNewMessageBelow, setHasNewMessageBelow] = React.useState(false);
  // Track the id of the newest (last) message rather than the array's length -- scrolling up
  // triggers onLoadOlderChat, which prepends older history and also grows this array's length,
  // but doesn't change what's actually newest. A length-only check fired the banner on every
  // such page of history even though nothing new had arrived at the bottom; comparing the last
  // message's id only fires when a message is genuinely appended at the end.
  const lastVisibleMsgIdRef = React.useRef(
    visibleChatMessages.length ? visibleChatMessages[visibleChatMessages.length - 1].id : null
  );
  React.useEffect(() => {
    const last = visibleChatMessages.length ? visibleChatMessages[visibleChatMessages.length - 1] : null;
    const lastId = last ? last.id : null;
    const appended = lastId != null && lastId !== lastVisibleMsgIdRef.current;
    lastVisibleMsgIdRef.current = lastId;
    if (!appended) return;
    const el = chatMessagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom > 200) setHasNewMessageBelow(true);
  }, [visibleChatMessages]);

  // Older-history pagination only fires from a scroll event (see onScroll below), but a chat
  // with just a handful of messages never overflows the container in the first place -- nothing
  // to scroll means the scroll event that would trigger onLoadOlderChat never fires, so "위로
  // 스크롤하면 이전 대화가 로드됩니다" sits there forever with no way to actually reach it. After
  // every render of the message list, top up automatically while there's still more history and
  // the container isn't scrollable yet.
  // An empty window is usually photo docs filtered out of the transcript. Auto-walking that
  // downloads the backlog and leaves "불러오는 중" beside the empty copy. Once real bubbles
  // exist, fill at most a few short pages so a photo tail cannot page forever.
  const autoOlderFillRef = React.useRef(0);
  React.useEffect(() => {
    autoOlderFillRef.current = 0;
  }, [calendar?.id]);
  React.useEffect(() => {
    if (!hasMoreOlderChat || loadingOlderChat || typeof onLoadOlderChat !== 'function') return;
    if (!visibleChatMessages.length || autoOlderFillRef.current >= 3) return;
    const el = chatMessagesContainerRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(() => {
      if (autoOlderFillRef.current >= 3) return;
      if (el.scrollHeight <= el.clientHeight + 1) {
        autoOlderFillRef.current += 1;
        onLoadOlderChat();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [visibleChatMessages, hasMoreOlderChat, loadingOlderChat, onLoadOlderChat]);
  // Confetti burst around a newly-sent bubble -- only for messages I just sent myself (not
  // ones arriving from other participants, and not the initial batch on mount). Anchors the
  // burst to the actual bubble's on-screen position via its data-msg-row-id, same pattern as
  // celebrateMoneyBurst's origin-element math elsewhere in the app.
  const prevLastMsgIdRef = React.useRef(undefined);
  React.useEffect(() => {
    return; // Disabled chat confetti per user request
    // eslint-disable-next-line no-unreachable -- kept in place to make re-enabling easy later
    const last = visibleChatMessages[visibleChatMessages.length - 1];
    const prevId = prevLastMsgIdRef.current;
    prevLastMsgIdRef.current = last ? last.id : null;
    if (prevId === undefined || !last || last.id === prevId) return;
    if (last.participantId !== chatParticipantId) return;
    if (typeof confetti !== 'function') return;
    requestAnimationFrame(() => {
      const el = chatMessagesContainerRef.current && last.id
        ? chatMessagesContainerRef.current.querySelector(`[data-msg-row-id="${last.id}"]`)
        : null;
      let origin = { y: 0.75 };
      if (el && typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        if (rect.width || rect.height) {
          origin = {
            x: (rect.left + rect.width / 2) / window.innerWidth,
            y: (rect.top + rect.height / 2) / window.innerHeight
          };
        }
      }
      try {
        confetti({ particleCount: 36, spread: 60, startVelocity: 26, gravity: 1.1, ticks: 90, origin, scalar: 0.85, zIndex: CONFETTI_Z_INDEX });
      } catch (err) {
        console.warn('Chat confetti error', err);
      }
    });
  }, [visibleChatMessages.length]);
  // '축하' fires when that bubble is actually on screen, including for someone who opens
  // the room later and scrolls onto the message. Once per message per visit.
  const celebratedChatIdsRef = React.useRef(new Set());
  React.useEffect(() => {
    const root = chatMessagesContainerRef?.current;
    if (!root || typeof IntersectionObserver !== 'function') return undefined;
    let queued = false;
    const observer = new IntersectionObserver(entries => {
      let hit = false;
      entries.forEach(entry => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.2) return;
        const id = entry.target.getAttribute('data-msg-row-id') || '';
        if (!id || celebratedChatIdsRef.current.has(id)) return;
        celebratedChatIdsRef.current.add(id);
        hit = true;
      });
      if (!hit || queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        launchClipboardConfetti();
      });
    }, { root, threshold: [0.2, 0.5] });
    const watch = () => {
      root.querySelectorAll('[data-celebrate="1"]').forEach(node => observer.observe(node));
    };
    watch();
    const changes = new MutationObserver(watch);
    changes.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      changes.disconnect();
    };
  }, [visibleChatMessages, chatMessagesContainerRef]);
  const handleScrollCombined = (e) => {
    if (handleChatScroll) handleChatScroll(e);
    const el = e.target;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const prevScrollTop = lastScrollTopRef.current;
    lastScrollTopRef.current = el.scrollTop;
    if (distanceFromBottom <= 60) {
      isAtBottomRef.current = true;
    } else if (el.scrollTop < prevScrollTop - 1) {
      // Only moving up (a swipe into history, a jump to an older message) leaves the bottom.
      isAtBottomRef.current = false;
    } else if (isAtBottomRef.current) {
      // Scroll events arrive a frame late. When messages, photos or an older page land between
      // our own pin and that event, it reports the list as short of the bottom although nobody
      // scrolled -- that used to unpin the room on open and leave it a few bubbles short of the
      // newest message (and then the keyboard opened on the wrong spot). Stay pinned.
      el.scrollTop = el.scrollHeight;
      lastScrollTopRef.current = el.scrollTop;
      return;
    }
    setShowScrollToBottom(distanceFromBottom > 200);
    if (distanceFromBottom <= 200) setHasNewMessageBelow(false);
  };
  const scrollToBottom = () => {
    if (chatMessagesContainerRef.current) {
      chatMessagesContainerRef.current.scrollTo({ top: chatMessagesContainerRef.current.scrollHeight, behavior: 'smooth' });
    }
  };
  const handleNewMessageBannerClick = () => {
    scrollToBottom();
    setHasNewMessageBelow(false);
  };

  // Message bubbles can grow taller AFTER they first render -- most notably a link preview
  // card (useLinkPreview/LinkPreviewCard in ui-shared.js), which fetches OpenGraph data
  // asynchronously and pops in a thumbnail/title card well after the initial send. The
  // chatMessages.length-keyed scroll-to-bottom effect (app-main.js) only fires once when the
  // message is first added, so that later growth used to push the bubble's bottom half under
  // the fixed .chat-composer bar with nothing to re-scroll it into view. Track whether the
  // user is (still) at the bottom and, if so, follow any subsequent height growth of the
  // message list so a freshly-sent bubble never ends up hidden behind the input field.
  const isAtBottomRef = React.useRef(true);
  const lastScrollTopRef = React.useRef(0);
  const messagesListInnerRef = React.useRef(null);
  React.useEffect(() => {
    const el = messagesListInnerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!isAtBottomRef.current) return;
      const container = chatMessagesContainerRef.current;
      if (container) container.scrollTop = container.scrollHeight;
    });
    ro.observe(el);
    // The scroll box itself shrinks when the keyboard opens (the V2 shell follows the visual
    // viewport) and grows back when it closes. Neither changes the list's content or fires a
    // scroll event -- and when iOS pans the visual viewport instead of shrinking it,
    // viewportBottom stays 0 too -- so watch the box as well to keep the newest message pinned.
    const container = chatMessagesContainerRef.current;
    if (container && container !== el) ro.observe(container);
    return () => ro.disconnect();
  }, []);
  // Land on the newest message when this view first mounts, not wherever the message list's
  // natural (top) scroll position happens to be. The V1 shell's own equivalent
  // (app-main.js, gated on `activeView === 'chat'`) never fires here because the V2 shell
  // tracks its own `activeTab` state instead of `activeView` (deliberately -- see
  // buildRenewalChatContext's docblock) -- V2 chat therefore opened scrolled to the top of
  // history until this ran. Mount-only (this component unmounts/remounts on every tab/view
  // switch away from and back to chat, in both shells), so it never fights the "새로운 메시지"
  // banner logic that intentionally does NOT auto-scroll for a message arriving while the user
  // is reading older history.
  React.useEffect(() => {
    const container = chatMessagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
    const t = setTimeout(() => { container.scrollTop = container.scrollHeight; }, 50);
    return () => clearTimeout(t);
  }, []);
  const canSendChatNow = () => !isChatSubmitting && (!!chatInput.trim() || chatImages.length > 0 || (chatFileAttachments && chatFileAttachments.length > 0));
  const triggerChatSend = useChatSendGuard(onSend, canSendChatNow);
  const handleSendPointerDown = (event) => {
    if (!canSendChatNow()) return;
    event.preventDefault();
    event.stopPropagation();
    stopTyping();
    triggerChatSend();
  };
  const handleSendClick = () => {
    stopTyping();
    triggerChatSend();
  };

  // Reply-in-progress ("답장"): tapping a bubble's reply button snapshots just enough of that
  // message to render the quote card (see renderReplyQuoteCard below) and to link back to it by
  // id -- not the live message object, so a later edit/delete of the original doesn't retroactively
  // change what the reply's quote shows (same behavior as KakaoTalk/Slack/Discord replies).
  const handleStartReply = (msg, imageCount, fileCount = 0) => {
    if (typeof setChatReplyTarget !== 'function' || !msg) return;
    let text = String(msg.text || '').trim();
    const files = fileCount || (Array.isArray(msg.fileAttachments) ? msg.fileAttachments.length : 0);
    if (!text && files > 0) text = files > 1 ? ('파일 ' + files + '개') : '파일';
    setChatReplyTarget({
      id: msg.id,
      participantId: msg.participantId,
      text: text.length > 200 ? text.slice(0, 200) : text,
      imageCount: imageCount || 0,
      fileCount: files
    });
    if (onRevealChatInput) onRevealChatInput();
    requestAnimationFrame(() => chatTextareaRef.current && chatTextareaRef.current.focus());
  };
  const handleCancelReply = () => {
    if (typeof setChatReplyTarget === 'function') setChatReplyTarget(null);
  };
  const replyQuoteLabel = (replyTo) => {
    if (!replyTo) return '';
    if (replyTo.text) return replyTo.text;
    const fileCount = Number(replyTo.fileCount) || 0;
    if (fileCount > 0) return fileCount > 1 ? `파일 ${fileCount}개` : '파일';
    const count = Number(replyTo.imageCount) || 0;
    return count > 1 ? `사진 ${count}장` : '사진';
  };

  // Note: chat notification on/off is fully owned by the App-level handleMainToggleNotifications,
  // reached here via the isChatNotifyEnabled/onToggleChatNotifications props (passed straight
  // through to ChatSideMenu) -- including the iOS false-positive-permission probe and the
  // NotificationPermissionHelpModal popup. A parallel local copy of this same state/handler/
  // auto-subscribe-effect used to live here too (pre-dating that unification) but was never
  // actually wired to anything -- removed as dead code that only duplicated App's own
  // subscribeUserToPush effect on every ChatRoomView mount.

  // Monitor visualViewport to shift layout above virtual keyboard on mobile devices.
  // Cross-browser notes:
  //  - iOS Safari: visualViewport.height shrinks when keyboard is up; offsetTop may be > 0 if
  //    the page has scrolled up to keep the input in view -- we must subtract offsetTop to get
  //    only the keyboard portion, not page scroll.
  //  - Android Chrome/Samsung: innerHeight truly shrinks with interactive-widget=resizes-content
  //    so the viewportBottom calc yields ~0. The layout simply follows the shrunk window.
  //  - Android Firefox: same as Chrome (innerHeight shrinks).
  //  - All: rAF coalesces rapid back-to-back events (Samsung keyboard auto-complete bar pop-in).
  const vpRafRef = React.useRef(null);
  React.useEffect(() => {
    const updateViewport = () => {
      if (!window.visualViewport) return;
      const active = document.activeElement;
      const isInputActive = !!(
        active &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') &&
        active.closest &&
        (active.closest('.chat-room-container') || active.closest('.chat-composer'))
      );
      // If no input inside the chat is focused, the virtual keyboard is definitely not open.
      // Reset viewportBottom to 0 to prevent mobile browser bottom toolbars/tab bars
      // (e.g. Samsung Internet, Chrome Android) from causing a false positive keyboard offset.
      if (!isInputActive) {
        setViewportBottom(0);
        return;
      }
      // offsetTop is non-zero on iOS when the browser scrolls the page to keep the input
      // in view -- that scroll portion is NOT keyboard, so subtract it.
      const offsetTop = window.visualViewport.offsetTop || 0;
      const diff = window.innerHeight - window.visualViewport.height - offsetTop;
      // Real mobile virtual keyboards are at least ~120px tall. Small differences (< 120px)
      // are browser chrome (address/tab bars) and must not shift the layout.
      if (diff > 120) {
        setViewportBottom(Math.round(diff));
      } else {
        setViewportBottom(0);
      }
    };
    const onVpEvent = () => {
      if (vpRafRef.current) cancelAnimationFrame(vpRafRef.current);
      vpRafRef.current = requestAnimationFrame(updateViewport);
    };

    // iOS Safari focus-in fallback: visualViewport resize fires late.
    // When a textarea inside the chat room gets focus, force a delayed measurement.
    const onFocus = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.closest && t.closest('.chat-room-container')) {
        setIsInputFocused(true);
        // Two-pass: immediate (catches partial-open) + 400ms (catches fully-open on iOS)
        setTimeout(updateViewport, 50);
        setTimeout(updateViewport, 400);
      }
    };
    const onBlur = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.closest && t.closest('.chat-room-container')) {
        const related = e.relatedTarget;
        if (related && related.closest && related.closest('.chat-composer')) {
          return;
        }
        setIsInputFocused(false);
        setViewportBottom(0);
        setTimeout(() => {
          const a = document.activeElement;
          if (a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') && a.closest &&
              (a.closest('.chat-composer') || a.closest('.chat-room-container'))) {
            setIsInputFocused(true);
            updateViewport();
            return;
          }
          setIsInputFocused(false);
          setViewportBottom(0);
        }, 60);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onVpEvent);
      window.visualViewport.addEventListener('scroll', onVpEvent);
    }
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    updateViewport();
    return () => {
      if (vpRafRef.current) cancelAnimationFrame(vpRafRef.current);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', onVpEvent);
        window.visualViewport.removeEventListener('scroll', onVpEvent);
      }
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
    };
  }, []);

  // Keyboard open/close: scroll to bottom AND ensure composer is always visible
  // when keyboard is up. On some Android browsers (Samsung Internet, Chrome), the keyboard
  // appears without a scroll event, so isHeaderVisible must be forced here too.
  React.useEffect(() => {
    // Only follow layout growth while the reader is already on the newest
    // messages. Hiding the composer while reading history used to set
    // scrollTop = scrollHeight, which flipped the scroll direction and
    // showed the chrome again on the next frame.
    if (!isAtBottomRef.current) return;
    if (chatMessagesContainerRef.current) {
      const container = chatMessagesContainerRef.current;
      container.scrollTop = container.scrollHeight;
      const t = setTimeout(() => {
        container.scrollTop = container.scrollHeight;
      }, 100);
      return () => clearTimeout(t);
    }
  // The fixed composer can grow by drag-resize without a visualViewport event. Re-anchor the
  // message list in that case as well, otherwise the newly taller composer covers the newest
  // bubbles even though the bottom padding has already been recalculated.
  }, [viewportBottom, composerHeight]);

  // Reserve the actual composer height so a tall reply preview can never cover the last bubble.
  React.useEffect(() => {
    const el = chatComposerRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.ceil(el.getBoundingClientRect().height);
      const root = el.closest && el.closest('.v2-chat');
      if (root) root.style.setProperty('--v2-chat-composer-space', `${Math.max(next, 0)}px`);
      setComposerHeight(prev => (Math.abs((prev || 0) - next) < 2 ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [chatReplyTarget, chatInput, chatImages, isInputFocused, viewportBottom]);

  const beginComposerResize = (event) => {
    if (event.isPrimary === false) return;
    event.preventDefault();
    event.stopPropagation();
    composerResizeRef.current = { startY: event.clientY, startHeight: composerInputHeight };
    if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveComposerResize = (event) => {
    const drag = composerResizeRef.current;
    if (!drag) return;
    const next = Math.max(COMPOSER_MIN_INPUT_HEIGHT, Math.min(MAX_COMPOSER_INPUT_HEIGHT, drag.startHeight + drag.startY - event.clientY));
    setComposerInputHeight(next);
  };
  const endComposerResize = () => { composerResizeRef.current = null; };
  const beginMemeTagDrag = (event) => {
    const row = event.currentTarget;
    memeTagDragRef.current = { startX: event.clientX, startScroll: row.scrollLeft, moved: false };
    if (row.setPointerCapture) row.setPointerCapture(event.pointerId);
  };
  const moveMemeTagDrag = (event) => {
    const row = event.currentTarget;
    const drag = memeTagDragRef.current;
    if (!drag) return;
    const delta = event.clientX - drag.startX;
    if (Math.abs(delta) > 3) drag.moved = true;
    row.scrollLeft = drag.startScroll - delta;
  };
  const endMemeTagDrag = () => { memeTagDragRef.current = null; };

  // Tag/meme matching causes a controlled-textarea rerender. Preserve the caret's lower
  // scroll position across that rerender so the viewport never jumps to the first line.
  React.useLayoutEffect(() => {
    const restore = textareaScrollRestoreRef.current;
    const el = chatTextareaRef.current;
    if (!restore || !el) return;
    textareaScrollRestoreRef.current = null;
    if (restore.scrollable === false) return;
    el.scrollTop = restore.keepBottom ? el.scrollHeight : restore.scrollTop;
  }, [chatInput, memeMatches]);

  const docFileInputRefChat = React.useRef(null);
  const [imageProcessingChat, setImageProcessingChat] = React.useState(null);
  const [activeDocumentLightbox, setActiveDocumentLightbox] = React.useState(null);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = React.useState(false);
  const insertEmojiIntoChatInput = (emoji) => {
    const textarea = chatTextareaRef.current;
    const start = textarea ? (textarea.selectionStart ?? chatInput.length) : chatInput.length;
    const end = textarea ? (textarea.selectionEnd ?? chatInput.length) : chatInput.length;
    const next = chatInput.slice(0, start) + emoji + chatInput.slice(end);
    setChatInput(next);
    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus();
        const pos = start + emoji.length;
        textarea.setSelectionRange(pos, pos);
      });
    }
  };
  const handleDocFileChangeChat = async (e) => {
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
        await appendChatImageFiles({
          files: classified.images,
          currentCount: chatImages.length,
          setImageProcessing: setImageProcessingChat,
          setChatImages,
          showToast
        });
      }
      if (classified.documents && classified.documents.length && typeof setChatFileAttachments === 'function') {
        const remaining = Math.max(0, 20 - (chatFileAttachments?.length || 0));
        const docs = classified.documents.slice(0, remaining).map(file => createPendingChatFileAttachment(file));
        if (classified.documents.length > remaining && showToast) showToast('파일은 최대 20개까지 첨부할 수 있습니다.', 'info');
        if (docs.length) {
          setChatFileAttachments(prev => [...(prev || []), ...docs]);
          showUndoableToast(showToast, docs.length + '개 파일 첨부완료', () => { setChatFileAttachments(prev => (prev || []).filter(item => !docs.includes(item))); return '첨부를 취소했습니다.'; });
        }
      }
    } catch (err) {
      console.error('handleDocFileChangeChat unexpected error:', err);
      if (showToast) showToast('파일 첨부 중 오류', 'error', 5000);
    } finally {
      setImageProcessingChat(null);
      e.target.value = '';
    }
  };
  const openDocumentLightbox = (list, index) => {
    setActiveDocumentLightbox({ attachments: list, index: index || 0 });
  };
  const handlePasteImagesChat = async (e) => {
    const pastedFiles = getImageFilesFromClipboardEvent(e);
    if (pastedFiles.length === 0) return;

    // Safari (and some share-sheet/clipboard providers) expose a generated image together
    // with the plain-text URL when a memo share is copied. Treat a standalone app memo link
    // as one semantic attachment: keep the URL and intentionally discard that clipboard
    // rendition. Without this guard, both the generated screenshot and the live MemoCard are
    // uploaded and the chat ends up showing the same memo twice.
    const clipboardText = e.clipboardData?.getData?.('text/plain') || '';
    const pastedMemoShare = findMemoShareUrlInText(clipboardText, memoShareConfig());
    if (pastedMemoShare?.isOnlyUrl) {
      e.preventDefault();
      e.stopPropagation();
      const textarea = e.currentTarget;
      const start = textarea?.selectionStart ?? chatInput.length;
      const end = textarea?.selectionEnd ?? chatInput.length;
      const nextText = `${chatInput.slice(0, start)}${pastedMemoShare.rawUrl}${chatInput.slice(end)}`;
      setChatInput(nextText);
      requestAnimationFrame(() => {
        if (!textarea) return;
        const caret = start + pastedMemoShare.rawUrl.length;
        textarea.focus();
        textarea.setSelectionRange(caret, caret);
      });
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    try {
      await appendChatImageFiles({
        files: pastedFiles,
        currentCount: chatImages.length,
        setImageProcessing: setImageProcessingChat,
        setChatImages,
        showToast,
        intakeSource: 'paste'
      });
    } catch (err) {
      console.error('handlePasteImagesChat unexpected error:', err);
      if (showToast) showToast('붙여넣은 사진 첨부 중 오류', 'error', 5000);
    } finally {
      setImageProcessingChat(null);
    }
  };
  const handleClickPasteImagesChat = async () => {
    const files = await readClipboardImageFiles(showToast);
    if (!files || files.length === 0) return;
    try {
      await appendChatImageFiles({
        files,
        currentCount: chatImages.length,
        setImageProcessing: setImageProcessingChat,
        setChatImages,
        showToast,
        intakeSource: 'paste'
      });
    } catch (err) {
      console.error('handleClickPasteImagesChat unexpected error:', err);
      if (showToast) showToast('붙여넣은 사진 첨부 중 오류', 'error', 5000);
    } finally {
      setImageProcessingChat(null);
    }
  };
  const participants = getActiveParticipants(calendar);
  const participantsMap = participants.reduce((acc, p) => {
    const id = String(p?.id ?? '').trim();
    if (id) acc[id] = p;
    return acc;
  }, {});
  const selectedParticipant = participants.find(p => p.id === chatParticipantId);
  const typingParticipants = typingParticipantIds
    .map(id => participantsMap[String(id ?? '').trim()])
    .filter(Boolean);
  // Firestore presence는 자기 자신을 제외하지만, 입력 중인 사용자는 자신의 상태도
  // 즉시 확인할 수 있어야 한다. 전송/blur 시 기존 stopTyping 경로가 이를 함께 닫는다.
  const selfTypingParticipant = chatInput && String(chatInput).trim() && chatParticipantId
    ? { ...(selectedParticipant || {}), id: String(chatParticipantId), name: selectedParticipant?.name || '나', __self: true }
    : null;
  const visibleTypingParticipants = selfTypingParticipant
    ? [...typingParticipants, selfTypingParticipant]
    : typingParticipants;
  // Kakao-style reply quote card, rendered at the top of a bubble when msg.replyTo is set --
  // shows the quoted sender + a 1-2 line snippet of what they said, and jumps back to that
  // original bubble (scroll + highlight, paginating through older history if needed) on tap.
  // The message list below is memoized (see renderedMessages) so typing, the typing indicator,
  // composer resizes, header show/hide and popups no longer rebuild every bubble. Row buttons
  // call through this ref so memoized rows always reach the latest handlers.
  const chatRowCallbacksRef = React.useRef(null);
  chatRowCallbacksRef.current = { handleStartReply, onEditMessage, setActiveLightbox, onActivateVideo, openDocumentLightbox, onJumpToChatMessage, onJumpToMemo };
  const chatRowCallbacks = React.useMemo(() => ({
    startReply: (...args) => chatRowCallbacksRef.current.handleStartReply(...args),
    editMessage: (msg) => { const f = chatRowCallbacksRef.current.onEditMessage; if (typeof f === 'function') f(msg); },
    setActiveLightbox: (...args) => { const f = chatRowCallbacksRef.current.setActiveLightbox; return typeof f === 'function' ? f(...args) : undefined; },
    onActivateVideo: (...args) => { const f = chatRowCallbacksRef.current.onActivateVideo; return typeof f === 'function' ? f(...args) : undefined; },
    openDocumentLightbox: (...args) => { const f = chatRowCallbacksRef.current.openDocumentLightbox; return typeof f === 'function' ? f(...args) : undefined; },
    jumpToMemo: (...args) => { const f = chatRowCallbacksRef.current.onJumpToMemo; return typeof f === 'function' ? f(...args) : undefined; },
  }), []);
  const renderReplyQuoteCard = (replyTo) => {
    if (!replyTo) return null;
    const qp = participantsMap[replyTo.participantId];
    return /*#__PURE__*/React.createElement("div", {
      className: "chat-reply-quote-card",
      onClick: e => {
        e.stopPropagation();
        const jump = chatRowCallbacksRef.current && chatRowCallbacksRef.current.onJumpToChatMessage;
        if (jump && replyTo.id) jump(replyTo.id);
      },
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        padding: '6px 8px',
        marginBottom: '6px',
        borderRadius: '8px',
        borderLeft: `3px solid ${qp?.color || '#94A3B8'}`,
        backgroundColor: 'rgba(148, 163, 184, 0.1)',
        cursor: onJumpToChatMessage ? 'pointer' : 'default'
      }
    },
      /*#__PURE__*/React.createElement("span", {
        style: { fontSize: 'var(--font-size-sm)', fontWeight: 700, color: qp?.color || '#64748B' }
      }, qp?.name || '알수없음'),
      /*#__PURE__*/React.createElement("span", {
        style: {
          fontSize: 'var(--font-size-md)',
          color: 'var(--text-main)',
          opacity: 0.75,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          wordBreak: 'break-word'
        }
      }, replyQuoteLabel(replyTo))
    );
  };
  const renderedMessages = React.useMemo(() => {
  let lastDateStr = '';
  let readMarkerInserted = false;
  const renderedMessages = [];
  chatFeedMessages.forEach((msg, idx) => {
    // 일정탭('meeting')/갤러리페이지('gallery')에서 올린 사진은 참조용 실제 채팅 메시지
    // 문서로 저장되긴 하지만(태그 편집·삭제·갤러리 정렬 번호 매기기가 이 문서를 가리킴),
    // 채팅 피드에는 노출되지 않아야 함 -- 갤러리/일정 레이어팝업 사진탭에서만 보여야 함.
    if (msg.uploadSource === 'meeting' || msg.uploadSource === 'gallery') return;
    if (!readMarkerInserted && priorReadTimestamp > 0 && msg.timestamp > priorReadTimestamp) {
      readMarkerInserted = true;
      renderedMessages.push(/*#__PURE__*/React.createElement("div", {
        key: `read-marker-${msg.timestamp}-${idx}`,
        style: {
          position: 'relative',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          margin: '16px 0'
        }
      },
        /*#__PURE__*/React.createElement("div", {
          style: { position: 'absolute', left: 0, right: 0, height: '1px', backgroundColor: '#FCA5A5', zIndex: 1 }
        }),
        /*#__PURE__*/React.createElement("span", {
          style: {
            position: 'relative', zIndex: 2, backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5',
            borderRadius: '12px', padding: '3px 12px', fontSize: 'var(--font-size-sm)', color: '#EF4444', fontWeight: 'bold'
          }
        }, '여기까지 읽으셨습니다')
      ));
    }
    const date = new Date(msg.timestamp);
    const dateStr = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    if (dateStr !== lastDateStr) {
      renderedMessages.push(/*#__PURE__*/React.createElement("div", {
        key: `divider-${msg.timestamp}-${idx}`,
        style: {
          position: 'relative',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          margin: '24px 0 16px'
        }
      },
        /* Line */
        /*#__PURE__*/React.createElement("div", {
          style: {
            position: 'absolute',
            left: 0,
            right: 0,
            height: '1px',
            backgroundColor: 'var(--border-subtle)',
            zIndex: 1
          }
        }),
        /* Date Badge */
        /*#__PURE__*/React.createElement("span", {
          style: {
            position: 'relative',
            zIndex: 2,
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            padding: '3px 12px',
            fontSize: 'var(--font-size-sm)',
            color: 'var(--text-muted)',
            fontWeight: 'bold'
          }
        }, formatChatDividerDate(msg.timestamp))
      ));
      lastDateStr = dateStr;
    }
    const p = participantsMap[msg.participantId];
    const isMe = msg.participantId === chatParticipantId;
    const timeStr = formatChatTime(msg.timestamp);
    const msgHasImages = !!(msg.imageUrl || (Array.isArray(msg.imageUrls) && msg.imageUrls.length > 0));
    const msgHasFiles = Array.isArray(msg.fileAttachments) && msg.fileAttachments.length > 0;
    const msgFileCount = msgHasFiles ? msg.fileAttachments.length : 0;
    const msgImageCount = Array.isArray(msg.imageUrls) && msg.imageUrls.length > 0 ? msg.imageUrls.length : (msg.imageUrl ? 1 : 0);
    const msgDirectMediaInfo = getDirectChatMediaInfo(extractFirstUrl(msg.text || ''));
    // App-owned memo share URL becomes a live MemoCard.
    // A standalone memo URL is a semantic attachment, even for older messages where a
    // clipboard provider accidentally persisted a screenshot in imageUrls. Render precisely
    // one live MemoCard in that case. A deliberate file attachment remains a composite message
    // because files have content that cannot be represented by the memo card.
    const memoShare = findMemoShareUrlInText(msg.text || '', memoShareConfig());
    const isMemoShareMessage = !!memoShare;
    const isMemoOnlyMessage = !!(memoShare && memoShare.isOnlyUrl && !msgHasFiles);
    const isEmbedMessage = msgDirectMediaInfo?.type === 'embed';
    // Wide enough that the embed's own .chat-media-resizable wrapper (see DirectChatMediaText)
    // has real headroom to drag-resize into on desktop, instead of immediately overflowing
    // this bubble's box the moment the user grows it past the old 820px ceiling.
    const chatBubbleMaxWidth = isMemoShareMessage
      ? 'min(100%, 440px)'
      : (isEmbedMessage ? 'calc(100% - 60px)' : '65%');
    const multiImageBubbleMaxWidth = msgImageCount >= 2
      ? `min(65%, calc(${msgImageCount >= 12 ? 6 : msgImageCount >= 5 ? 5 : msgImageCount === 2 ? 2 : 3} * 76px + (${msgImageCount >= 12 ? 6 : msgImageCount >= 5 ? 5 : msgImageCount === 2 ? 2 : 3} - 1) * 4px + 24px))`
      : chatBubbleMaxWidth;
    const bubbleWrapperMaxWidth = (!isEmbedMessage && msgImageCount >= 2) ? multiImageBubbleMaxWidth : chatBubbleMaxWidth;
    const chatMediaStyle = isEmbedMessage
      ? { maxWidth: '760px', embedMaxWidth: '760px', portraitEmbedMaxWidth: '360px', maxHeight: '72vh', marginBottom: msg.text ? '10px' : '0' }
      : { maxWidth: '420px', maxHeight: '62vh', marginBottom: msg.text ? '10px' : '0' };
    const isEmojiOnlyMessage = !isMemoShareMessage && isEmojiOnlyChatText(msg.text) && !msgHasImages && !msgHasFiles;
    const rowId = msg.id || `msg-${idx}`;
    const searchNeedle = String(searchQuery || '').trim().toLowerCase();
    const isSearchMatch = searchNeedle && msg.text && String(msg.text).toLowerCase().includes(searchNeedle);
    // Focused either by in-chat text search (isSearchMatch + arrow-key navigation) or by an
    // external jump-to-message request (Lightbox source link, admin/global search, ?msg= deep
    // link -- see focusChatMessage in app-main.js) -- both render identically, the same purple
    // border + up/down shake as the in-chat search feature has always used.
    const isSearchFocused = (isSearchMatch && rowId === focusedMsgId) || (!!externalFocusMessageId && rowId === externalFocusMessageId);
    // V2 follows the reference chat: the sender's own bubble is right-aligned without a
    // duplicate name badge. Incoming bubbles keep their participant badge.
    const showOwnNamePill = false;
    const memoShareCardNode = memoShare
      ? /*#__PURE__*/React.createElement(ChatMemoShareCard, {
        share: memoShare,
        calendar,
        onEditMemo: (memo, share) => setChatMemoEditingTarget({ memo, share }),
        memoOverride: chatMemoOverrides[memoShare.memoId] || null,
        onMemoChange: memo => setChatMemoOverrides(previous => ({ ...previous, [memo.id]: memo })),
        setActiveLightbox: chatRowCallbacks.setActiveLightbox,
        showToast,
        onRequestConfirm,
      })
      : null;
    const messageBody = isMemoOnlyMessage
      ? memoShareCardNode
      : (memoShareCardNode
        ? /*#__PURE__*/React.createElement(React.Fragment, null,
            renderChatMessageBody(msg, chatRowCallbacks.setActiveLightbox, chatMediaStyle, searchQuery, stickyVideoKey, chatRowCallbacks.onActivateVideo, false, chatRowCallbacks.openDocumentLightbox),
            /*#__PURE__*/React.createElement('div', { style: { marginTop: (msg.text || msgHasImages || msgHasFiles) ? '8px' : '0', width: '100%' } }, memoShareCardNode)
          )
        : renderChatMessageBody(msg, chatRowCallbacks.setActiveLightbox, chatMediaStyle, searchQuery, stickyVideoKey, chatRowCallbacks.onActivateVideo, false, chatRowCallbacks.openDocumentLightbox)
      );
    renderedMessages.push(/*#__PURE__*/React.createElement("div", {
      key: rowId,
      className: `msg-row-hover ${revealedMsgId === rowId ? 'msg-actions-revealed' : ''}${showOwnNamePill ? ' msg-row-own-with-pill' : ''}`,
      'data-msg-row-id': rowId,
      'data-celebrate': String(msg.text || msg.content || '').includes('축하') ? '1' : undefined,
      style: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: '8px',
        marginBottom: '12px',
        justifyContent: isMe ? 'flex-end' : 'flex-start'
      }
    }, (!isMe || showOwnNamePill) && /*#__PURE__*/React.createElement("span", {
      style: {
        backgroundColor: p?.color || '#94A3B8',
        color: '#FFFFFF',
        padding: '3px 8px',
        borderRadius: 'var(--radius-full)',
        fontSize: 'var(--font-size-md)',
        fontWeight: 'bold',
        flexShrink: 0,
        alignSelf: 'flex-start',
        marginTop: '2px'
      }
    }, compactParticipantName(p?.name) || '알수없음'), isMe ? [/*#__PURE__*/React.createElement("div", {
      key: "meta",
      style: {
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'flex-end',
        alignSelf: 'flex-end',
        gap: '4px',
        marginRight: '6px',
        flexShrink: 0,
        minWidth: '32px',
        padding: '2px 0'
      }
    },
      /* Top: Reply button (delete is available from the edit view) */
      /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', alignItems: 'center', gap: '4px' }
      },
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "msg-actions-group",
          onClick: () => chatRowCallbacks.startReply(msg, msgImageCount, msgFileCount),
          title: "답장",
          style: {
            width: '24px',
            height: '24px',
            border: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-card)',
            borderRadius: 'var(--radius-sm)',
            padding: 0,
            cursor: 'pointer',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }
        }, /*#__PURE__*/React.createElement(ReplyIcon, { size: 15 }))
      ),
      /* Bottom: Edit button + Timestamp */
      /*#__PURE__*/React.createElement("div", {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: '4px'
        }
      },
        /* Edit button */
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "msg-actions-group",
          onClick: () => chatRowCallbacks.editMessage(msg),
          title: "편집",
          style: {
            width: '24px',
            height: '24px',
            border: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-primary)',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            color: 'var(--text-muted)'
          }
        }, /*#__PURE__*/React.createElement(PencilIcon, { size: 12 })),
        /* Timestamp */
        /*#__PURE__*/React.createElement("span", {
          style: {
            fontSize: 'var(--font-size-xs)',
            color: 'var(--text-light)',
            lineHeight: '1.25',
            textAlign: 'right'
          }
        }, timeStr)
      )
    ), /*#__PURE__*/React.createElement("div", {
      key: "bubble-wrapper",
      // minWidth:0 overrides the flex item's default min-width:auto, which otherwise refuses to
      // shrink the bubble below its content's natural size (the classic flexbox overflow trap) --
      // without it, an oversized child (e.g. an embed sized by an imprecise vw estimate) can force
      // this box wider than message-row actually has room for.
      style: {
        position: 'relative',
        // The shared card itself is 420px wide. Give its wrapper that same definite width so
        // the sender row cannot retain the old 440px bubble allowance as a blank right gutter.
        width: isMemoOnlyMessage ? 'min(100%, 420px)' : undefined,
        maxWidth: bubbleWrapperMaxWidth,
        minWidth: 0,
        zIndex: 1,
        alignSelf: 'flex-end'
      }
    }, /*#__PURE__*/React.createElement("div", {
      key: isSearchFocused ? `bubble-focused-${rowId}` : undefined,
      className: isSearchFocused ? 'chat-search-focused-bubble' : (isSearchMatch ? 'chat-search-match-bubble' : ''),
      style: {
        position: 'relative',
        zIndex: 1,
        backgroundColor: isMemoOnlyMessage ? 'transparent' : 'var(--bg-card)',
        border: isMemoOnlyMessage ? 'none' : '1px solid var(--border-subtle)',
        borderRadius: isMemoOnlyMessage ? 0 : 'var(--radius-md)',
        padding: isMemoOnlyMessage ? 0 : (isEmojiOnlyMessage ? '12px 16px' : '8px 12px'),
        fontSize: isEmojiOnlyMessage ? '4rem' : '0.9rem',
        lineHeight: isEmojiOnlyMessage ? 1 : '1.4',
        color: 'var(--text-main)',
        wordBreak: 'keep-all',
        overflowWrap: 'break-word',
        whiteSpace: 'pre-wrap',
        boxShadow: isMemoOnlyMessage ? 'none' : '0 2px 6px rgba(0,0,0,0.06)',
        // Hard guarantee that text/media content never visually escapes the bubble's rounded
        // border, regardless of any upstream sizing imprecision (e.g. an embed's vw-estimated
        // width overshooting on a narrow viewport) -- overflow:hidden is spec-basic and behaves
        // identically across Chrome/Whale/Safari/Firefox, unlike relying purely on width math.
        overflow: isMemoOnlyMessage ? 'visible' : 'hidden'
      }
    }, renderReplyQuoteCard(msg.replyTo), messageBody), /*#__PURE__*/React.createElement("div", {
      style: {
        display: isMemoOnlyMessage ? 'none' : undefined,
        position: 'absolute',
        right: '-7px',
        top: '10px',
        width: 0,
        height: 0,
        borderTop: '7px solid transparent',
        borderBottom: '7px solid transparent',
        borderLeft: isSearchFocused
          ? '7px solid var(--a-brand, #7C3AED)'
          : isSearchMatch
            ? '7px solid rgb(var(--a-brand-rgb, 124 58 237) / 0.45)'
            : '7px solid var(--border-subtle)',
        zIndex: 2
      }
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        display: isMemoOnlyMessage ? 'none' : undefined,
        position: 'absolute',
        right: '-5px',
        top: '11px',
        width: 0,
        height: 0,
        borderTop: '6px solid transparent',
        borderBottom: '6px solid transparent',
        borderLeft: isSearchFocused
          ? '6px solid rgb(var(--a-brand-rgb, 124 58 237) / 0.06)'
          : isSearchMatch
            ? '6px solid rgb(var(--a-brand-rgb, 124 58 237) / 0.03)'
            : '6px solid var(--bg-card)',
        zIndex: 3
      }
    }))] : [/*#__PURE__*/React.createElement("div", {
      key: "bubble-wrapper",
      style: {
        position: 'relative',
        width: isMemoOnlyMessage ? 'min(100%, 420px)' : undefined,
        maxWidth: bubbleWrapperMaxWidth,
        minWidth: 0,
        zIndex: 1
      }
    }, /*#__PURE__*/React.createElement("div", {
      key: isSearchFocused ? `bubble-focused-${rowId}` : undefined,
      className: isSearchFocused ? 'chat-search-focused-bubble' : (isSearchMatch ? 'chat-search-match-bubble' : ''),
      style: {
        position: 'relative',
        zIndex: 1,
        backgroundColor: isMemoOnlyMessage ? 'transparent' : 'var(--bg-card)',
        border: isMemoOnlyMessage ? 'none' : '1px solid var(--border-subtle)',
        borderRadius: isMemoOnlyMessage ? 0 : 'var(--radius-md)',
        padding: isMemoOnlyMessage ? 0 : (isEmojiOnlyMessage ? '12px 16px' : '8px 12px'),
        fontSize: isEmojiOnlyMessage ? '4rem' : '0.9rem',
        lineHeight: isEmojiOnlyMessage ? 1 : '1.4',
        color: 'var(--text-main)',
        wordBreak: 'keep-all',
        overflowWrap: 'break-word',
        whiteSpace: 'pre-wrap',
        boxShadow: isMemoOnlyMessage ? 'none' : '0 2px 6px rgba(0,0,0,0.06)',
        // Hard guarantee that text/media content never visually escapes the bubble's rounded
        // border, regardless of any upstream sizing imprecision (e.g. an embed's vw-estimated
        // width overshooting on a narrow viewport) -- overflow:hidden is spec-basic and behaves
        // identically across Chrome/Whale/Safari/Firefox, unlike relying purely on width math.
        overflow: isMemoOnlyMessage ? 'visible' : 'hidden'
      }
    }, renderReplyQuoteCard(msg.replyTo), messageBody), /*#__PURE__*/React.createElement("div", {
      style: {
        display: isMemoOnlyMessage ? 'none' : undefined,
        position: 'absolute',
        left: '-7px',
        top: '10px',
        width: 0,
        height: 0,
        borderTop: '7px solid transparent',
        borderBottom: '7px solid transparent',
        borderRight: isSearchFocused
          ? '7px solid var(--a-brand, #7C3AED)'
          : isSearchMatch
            ? '7px solid rgb(var(--a-brand-rgb, 124 58 237) / 0.45)'
            : '7px solid var(--border-subtle)',
        zIndex: 2
      }
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        display: isMemoOnlyMessage ? 'none' : undefined,
        position: 'absolute',
        left: '-5px',
        top: '11px',
        width: 0,
        height: 0,
        borderTop: '6px solid transparent',
        borderBottom: '6px solid transparent',
        borderRight: isSearchFocused
          ? '6px solid rgb(var(--a-brand-rgb, 124 58 237) / 0.06)'
          : isSearchMatch
            ? '6px solid rgb(var(--a-brand-rgb, 124 58 237) / 0.03)'
            : '6px solid var(--bg-card)',
        zIndex: 3
      }
    })), /*#__PURE__*/React.createElement("div", {
      key: "meta",
      style: {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'flex-start',
        alignSelf: 'stretch',
        marginLeft: '6px',
        flexShrink: 0,
        minWidth: '32px',
        padding: '2px 0'
      }
    },
      /* Timestamp first so it sits right beside the bubble; the reply button (hidden until
         hover/tap) follows it instead of leaving an empty slot between bubble and time. */
      /* Timestamp */
      /*#__PURE__*/React.createElement("span", {
        style: {
          fontSize: 'var(--font-size-xs)',
          color: 'var(--text-light)',
          lineHeight: '1.25',
          textAlign: 'left'
        }
      }, timeStr),
      /* Reply button (no edit/delete for other participants) */
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "msg-actions-group",
        onClick: () => chatRowCallbacks.startReply(msg, msgImageCount, msgFileCount),
        title: "답장",
        style: {
          width: '24px',
          height: '24px',
          border: 'none',
          background: 'none',
          padding: 0,
          cursor: 'pointer',
          color: 'var(--text-light)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }
      }, /*#__PURE__*/React.createElement(ReplyIcon, { size: 15 })))]));
  });
  return renderedMessages;
  // participantsMap is rebuilt from calendar.participants every render; key on the source.
  }, [chatFeedMessages, calendar, chatParticipantId, priorReadTimestamp, revealedMsgId, searchQuery, focusedMsgId, externalFocusMessageId, stickyVideoKey, chatRowCallbacks, showToast, onRequestConfirm]);
  const __chatLegacyTree = /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "chat-room-container",
    style: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: `${viewportBottom}px`,
      backgroundColor: 'var(--bg-primary)',
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      maxWidth: '100%',
      height: '100%',
      overflowX: 'hidden',
      overflowY: 'hidden',
      zIndex: 1005,
      transition: 'bottom 0.12s ease-out'
    }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onBack,
    "aria-label": "뒤로가기",
    style: {
      position: 'fixed',
      top: 'calc(10px + env(safe-area-inset-top, 0px))',
      left: '10px',
      width: '36px',
      height: '36px',
      borderRadius: '50%',
      backgroundColor: 'var(--bg-card)',
      border: 'none',
      boxShadow: isHeaderVisible ? 'none' : '0 2px 8px rgba(0,0,0,0.12)',
      transition: 'box-shadow 0.2s ease',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      zIndex: 1020
    }
  }, /*#__PURE__*/React.createElement(BackArrowIcon, { size: 22 })),
  /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "chat-keyboard-reopen-btn",
    onClick: () => {
      const wasVisible = !!isHeaderVisible;
      if (onToggleChatInputPin) onToggleChatInputPin();
      else if (onRevealChatInput) onRevealChatInput();
      if (!wasVisible) requestAnimationFrame(() => chatTextareaRef.current && chatTextareaRef.current.focus());
    },
    "aria-label": isHeaderVisible ? "채팅 입력창 숨기기" : "채팅 입력창 열기",
    style: {
      position: 'fixed',
      left: '10px',
      // While the composer is showing, it sits directly on top of viewportBottom (the keyboard,
      // when open) at composerHeight px tall -- placing this button at the same +16px offset used
      // when the composer is hidden made it float on top of the composer/meme-keyboard strip
      // instead of above it. Only add composerHeight to the offset while visible.
      bottom: `calc(${viewportBottom}px + ${isHeaderVisible ? composerHeight + 16 : 16}px)`,
      width: '36px',
      height: '36px',
      borderRadius: '50%',
      backgroundColor: 'var(--bg-card)',
      border: '1px solid var(--border-subtle)',
      boxShadow: '0 2px 10px rgba(0,0,0,0.16)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      zIndex: 1020
    }
  }, isHeaderVisible ? /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  },
    /*#__PURE__*/React.createElement("path", { d: "M 20 4 A2 2 0 0 1 22 6" }),
    /*#__PURE__*/React.createElement("path", { d: "M 22 6 L 22 16.41" }),
    /*#__PURE__*/React.createElement("path", { d: "M 7 16 L 16 16" }),
    /*#__PURE__*/React.createElement("path", { d: "M 9.69 4 L 20 4" }),
    /*#__PURE__*/React.createElement("path", { d: "M14 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M18 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "m2 2 20 20" }),
    /*#__PURE__*/React.createElement("path", { d: "M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2" }),
    /*#__PURE__*/React.createElement("path", { d: "M6 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M8 12h.01" })
  ) : /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  },
    /*#__PURE__*/React.createElement("path", { d: "M10 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M12 12h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M14 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M16 12h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M18 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M6 8h.01" }),
    /*#__PURE__*/React.createElement("path", { d: "M7 16h10" }),
    /*#__PURE__*/React.createElement("path", { d: "M8 12h.01" }),
    /*#__PURE__*/React.createElement("rect", { width: "20", height: "16", x: "2", y: "4", rx: "2" })
  )), noticePanelMode === 'floating' && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setNoticePanelMode(pinnedNotices.length > 0 ? 'list' : 'add'),
    title: "공지",
    "aria-label": "공지 펼치기",
    style: {
      position: 'fixed',
      top: 'calc(10px + env(safe-area-inset-top, 0px))',
      right: '16px',
      width: '36px',
      height: '36px',
      borderRadius: '50%',
      backgroundColor: 'var(--bg-card)',
      border: 'none',
      boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      zIndex: 1000
    }
  }, /*#__PURE__*/React.createElement(MegaphoneIcon, { size: 18 })), /*#__PURE__*/React.createElement("div", {
    className: "chat-room-header",
    style: {
      position: 'fixed',
      top: 'env(safe-area-inset-top, 0px)',
      left: 0,
      right: 0,
      height: '56px',
      backgroundColor: 'var(--bg-card)',
      borderBottom: '1px solid var(--border-subtle)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 16px',
      zIndex: 1010,
      transition: 'transform 0.3s ease',
      transform: 'translateY(0)'
    }
  }, /*#__PURE__*/React.createElement("div", { style: { width: '32px', flexShrink: 0 } }), /*#__PURE__*/React.createElement("div", {
    style: PAGE_HEADER_TITLE_STYLE
  }, /*#__PURE__*/React.createElement("span", {
    style: { overflow: 'hidden', textOverflow: 'ellipsis' }
  }, formatChatHeaderTitle(calendar?.title), " 채팅")), /*#__PURE__*/React.createElement("div", {
    style: PAGE_HEADER_ACTIONS_WRAP_STYLE
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) {
        window.__gatherOpenPageSearch();
        return;
      }
      setIsSearchOpen(true);
      setSearchQuery('');
    },
    title: "대화 검색",
    "aria-label": "대화 검색",
    style: PAGE_HEADER_ICON_BTN_STYLE
  }, /*#__PURE__*/React.createElement(SearchIcon, { size: 20 })), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setIsChatSideMenuOpen(true),
    title: "채팅 메뉴",
    "aria-label": "채팅 메뉴 열기",
    style: PAGE_HEADER_ICON_BTN_STYLE
  }, /*#__PURE__*/React.createElement(ThreeLinesIcon, { size: 22 })))), /*#__PURE__*/React.createElement("div", {
    style: { flex: 1, position: 'relative', minHeight: 0 }
  }, /*#__PURE__*/React.createElement("div", {
    ref: chatMessagesContainerRef,
    className: "chat-messages-scroll",
    onScroll: handleScrollCombined,
    style: {
      position: 'absolute',
      inset: 0,
      overflowY: 'auto',
      padding: '16px',
      paddingTop: `calc(${isSearchOpen ? '124px' : '72px'} + env(safe-area-inset-top, 0px))`,
      // Static 152px alone only clears the composer at its rest position. Once the virtual
      // keyboard opens, the fixed .chat-composer rides up by viewportBottom px (see its own
      // `bottom: viewportBottom` below) -- without adding that same amount here, scrolling to
      // scrollHeight still leaves the newest bubble sitting right where the keyboard now covers
      // it, since the reserved bottom space never grew to match.
      // The emoji/meme sheet is positioned above the fixed composer and can be taller than the
      // composer itself. Reserve that CSS-variable height here as well, otherwise the last
      // bubbles slide underneath the sheet when thumbnails or the keyboard are expanded.
      paddingBottom: `calc(${Math.max(152, composerHeight + 24) + viewportBottom}px + var(--emoji-sheet-h, 0px) + 16px)`
    }
  }, !visibleChatMessages.length && (loadingOlderChat || calendar?.title === '캘린더 불러오는 중...') && /*#__PURE__*/React.createElement("div", {
    className: "bp-skel-list",
    role: "status",
    "aria-label": "대화 불러오는 중"
  }, [0, 1, 2, 3, 4].map(index => /*#__PURE__*/React.createElement("div", {
    key: index,
    className: `bp-skel-bubble ${index % 2 ? 'is-self' : 'is-other'}`,
    "aria-hidden": "true"
  }))), (loadingOlderChat || hasMoreOlderChat) && !( !visibleChatMessages.length && (loadingOlderChat || calendar?.title === '캘린더 불러오는 중...') ) && /*#__PURE__*/React.createElement("div", {
    style: { textAlign: 'center', fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', padding: '8px 0 12px' }
  }, loadingOlderChat ? '이전 대화를 불러오는 중…' : (
    !visibleChatMessages.length && typeof onLoadOlderChat === 'function'
      ? /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: () => onLoadOlderChat(),
        style: { border: 'none', background: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', textDecoration: 'underline', lineHeight: 1 }
      }, "이전 대화 더 보기")
      : (hasMoreOlderChat ? '위로 스크롤하면 이전 대화가 로드됩니다' : '')
  )), noticePanelMode === 'add' && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'sticky', top: 0, zIndex: 6,
      display: 'flex', flexDirection: 'column', gap: '8px',
      backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)',
      padding: '10px 12px', marginBottom: '12px', boxShadow: 'var(--shadow-md)'
    }
  },
    /*#__PURE__*/React.createElement("textarea", {
      className: "form-input",
      style: { width: '100%', resize: 'none', minHeight: '60px' },
      value: noticeInput,
      maxLength: 200,
      // Focus after the panel has painted and without scrolling: React's autoFocus scrolled the
      // field into view synchronously, forcing a full chat relayout while the panel opened.
      ref: el => {
        if (!el || el.__noticeFocused) return;
        el.__noticeFocused = true;
        requestAnimationFrame(() => { try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); } });
      },
      placeholder: "채팅방 상단에 고정할 공지를 입력하세요",
      onChange: e => { setNoticeInput(e.target.value); autoGrowTextarea(e.target, 200); }
    }),
    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-secondary", style: { flex: 1 },
        onClick: () => setNoticePanelMode(pinnedNotices.length > 0 ? 'list' : 'closed')
      }, "취소"),
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-secondary",
        style: { flex: 1, height: '44px', minHeight: '44px', backgroundColor: '#0F172A', borderColor: '#0F172A', color: '#FFFFFF', justifyContent: 'center' },
        onClick: () => {
          const trimmed = noticeInput.trim();
          if (!trimmed) {
            if (showToast) showToast('공지 내용을 입력해 주세요', 'error');
            const M = window.LDSMotion || window.LdsMotion;   // §32-4 흔들어 알리기
            const ta = document.querySelector('.modal-overlay textarea, .bottom-sheet-overlay textarea');
            if (M && M.shake && ta) M.shake(ta.closest('.form-field, .field') || ta);
            return;
          }
          onAddPinnedNotice && onAddPinnedNotice(trimmed, (participantsMap[chatParticipantId] || {}).name || '');
          setNoticeInput('');
          setNoticePanelMode('list');
        }
      }, "저장")
    )
  ), noticePanelMode === 'list' && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'sticky', top: 0, zIndex: 6,
      display: 'flex', flexDirection: 'column', gap: '8px',
      backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)',
      padding: '10px 12px', marginBottom: '12px', boxShadow: 'var(--shadow-md)'
    }
  },
    pinnedNotices.length === 0 ? /*#__PURE__*/React.createElement("div", {
      style: { fontSize: 'var(--font-size-md)', color: 'var(--text-muted)', textAlign: 'center', padding: '6px 0' }
    }, "등록된 공지가 없습니다.") : pinnedNotices.map(notice => /*#__PURE__*/React.createElement("div", {
      key: notice.id,
      style: {
        display: 'flex', alignItems: 'flex-start', gap: '8px',
        backgroundColor: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 'var(--radius-md)',
        padding: '10px 12px', fontSize: 'var(--font-size-md)', color: '#92400E', lineHeight: '1.5'
      }
    },
      /*#__PURE__*/React.createElement("div", { style: { flex: 1, wordBreak: 'break-word' } }, renderTextWithUrlBadge(notice.text)),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: () => onRemovePinnedNotice && onRemovePinnedNotice(notice.id),
        title: "공지 삭제",
        style: { background: 'none', border: 'none', cursor: 'pointer', color: '#92400E', flexShrink: 0, display: 'flex', alignItems: 'center' }
      }, /*#__PURE__*/React.createElement(TrashIcon, { size: 16 }))
    )),
    /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        style: { flex: 1, border: '1px solid #0F172A', borderRadius: 'var(--radius-md)', padding: '10px', fontWeight: 800, cursor: 'pointer', backgroundColor: '#0F172A', color: '#FFFFFF' },
        onClick: () => { setNoticeInput(''); setNoticePanelMode('add'); }
      }, "공지 추가"),
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-secondary", style: { flex: 1 },
        onClick: () => setNoticePanelMode('floating')
      }, "공지 접기")
    )
  ), noticePanelMode === 'closed' && pinnedNotices.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'sticky', top: 0, zIndex: 5,
      display: 'flex', flexDirection: 'column', gap: '6px',
      marginBottom: '12px'
    }
  }, pinnedNotices.map(notice => /*#__PURE__*/React.createElement("div", {
    key: notice.id,
    style: {
      display: 'flex', alignItems: 'flex-start', gap: '8px',
      backgroundColor: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 'var(--radius-md)',
      padding: '10px 12px', fontSize: 'var(--font-size-md)', color: '#92400E', lineHeight: '1.5'
    }
  },
    /*#__PURE__*/React.createElement("div", { style: { flex: 1, wordBreak: 'break-word' } },
      /*#__PURE__*/React.createElement("strong", null, "공지 "), renderTextWithUrlBadge(notice.text)
    )
  ))), /*#__PURE__*/React.createElement("div", { ref: messagesListInnerRef },
    renderedMessages.length === 0 && visibleTypingParticipants.length === 0 ? /*#__PURE__*/React.createElement("div", {
      style: {
        textAlign: 'center',
        color: 'var(--text-light)',
        fontSize: 'var(--font-size-base)',
        marginTop: '40px'
      }
    }, "\uC544\uC9C1 \uB4F1\uB85D\uB41C \uB300\uD654\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.") : renderedMessages,
    visibleTypingParticipants.map(participant => /*#__PURE__*/React.createElement("div", {
      key: `typing-${participant.__self ? 'self' : participant.id}`,
      className: `chat-typing-row${participant.__self ? ' chat-typing-row-self' : ''}`,
      role: "status",
      "aria-label": `${participant.name || '상대방'}님이 입력 중입니다`
    }, /*#__PURE__*/React.createElement("span", {
      className: "chat-typing-name",
      style: { backgroundColor: participant.color || '#94A3B8' }
    }, compactParticipantName(participant.name) || '알수없음'), /*#__PURE__*/React.createElement("span", {
      className: "chat-typing-bubble",
      "aria-hidden": "true"
    }, [0, 1, 2].map(index => /*#__PURE__*/React.createElement("span", {
      key: index,
      className: "chat-typing-dot",
      style: { animationDelay: `${index * 0.16}s` }
    })))))
  )), showScrollToBottom && !hasNewMessageBelow && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: scrollToBottom,
    "aria-label": "\uCD5C\uADFC \uB300\uD654\uB85C \uC774\uB3D9",
    style: {
      position: 'absolute',
      bottom: '16px',
      right: '16px',
      width: '36px',
      height: '36px',
      borderRadius: '50%',
      backgroundColor: 'var(--bg-card)',
      border: 'none',
      boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      zIndex: 50
    }
  }, /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", { stroke: "none", d: "M0 0h24v24H0z", fill: "none" }), /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))), hasNewMessageBelow && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: handleNewMessageBannerClick,
    "aria-label": "\uC0C8\uB85C\uC6B4 \uBA54\uC2DC\uC9C0\uB85C \uC774\uB3D9",
    style: {
      position: 'absolute',
      bottom: '16px',
      left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '8px 16px',
      borderRadius: 'var(--radius-full)',
      backgroundColor: 'var(--cta-fill, #4F46E5)',
      color: 'var(--on-cta, #FFFFFF)',
      border: 'none',
      boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
      cursor: 'pointer',
      fontSize: 'var(--font-size-md)',
      fontWeight: 700,
      whiteSpace: 'nowrap',
      zIndex: 51
    }
  }, "\uC0C8\uB85C\uC6B4 \uBA54\uC2DC\uC9C0", /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.5",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" })))), /*#__PURE__*/React.createElement("div", {
    className: "chat-composer",
    ref: chatComposerRef,
    style: {
      position: 'fixed',
      left: 0,
      right: 0,
      // Sit above emoji sheet when open (CSS var set by EmojiPickerSheet)
      bottom: `max(${viewportBottom}px, var(--emoji-sheet-h, 0px))`,
      backgroundColor: 'var(--bg-card)',
      borderTop: '1px solid var(--border-subtle)',
      padding: '18px 16px 12px 16px',
      zIndex: isEmojiPickerOpen ? 13050 : 1012,
      flexShrink: 0,
      transform: (isHeaderVisible || viewportBottom > 80 || isInputFocused || !!(chatInput && String(chatInput).trim()) || (chatImages && chatImages.length > 0) || (chatFileAttachments && chatFileAttachments.length > 0) || !!chatReplyTarget) ? 'translateY(0)' : 'translateY(calc(100% + 12px))',
      opacity: (isHeaderVisible || viewportBottom > 80 || isInputFocused || !!(chatInput && String(chatInput).trim()) || (chatImages && chatImages.length > 0) || (chatFileAttachments && chatFileAttachments.length > 0) || !!chatReplyTarget) ? 1 : 0,
      pointerEvents: (isHeaderVisible || viewportBottom > 80 || isInputFocused || !!(chatInput && String(chatInput).trim()) || (chatImages && chatImages.length > 0) || (chatFileAttachments && chatFileAttachments.length > 0) || !!chatReplyTarget) ? 'auto' : 'none',
      transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease, bottom 0.12s ease-out'
    }
  },
    /* Inner card wrapper (same border/radius as CommentsSection input card) */
      /*#__PURE__*/React.createElement("div", {
        className: `chat-composer-input-surface${(composerInputHeight > COMPOSER_MIN_INPUT_HEIGHT || (chatInput && (chatInput.includes('\n') || chatInput.length > 30))) ? ' is-multiline' : ''}`,
        style: {
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: (composerInputHeight > COMPOSER_MIN_INPUT_HEIGHT || (chatInput && (chatInput.includes('\n') || chatInput.length > 30))) ? 'var(--field-radius-multiline)' : 'var(--field-radius-single-line)',
        padding: '10px 12px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        position: 'relative',
        boxSizing: 'border-box',
        width: '100%'
      }
    },
      /* 밈 키보드: 입력창 바로 위, 이모지 피커와 같은 자리 개념. 매칭된 해시태그가 있을 때만
         보인다 -- 평소엔 아무 자리도 차지하지 않는다. */
      /*#__PURE__*/React.createElement(PanelResizeHandle, {
        label: "대화 입력창 높이 조절",
        value: composerInputHeight,
        min: COMPOSER_MIN_INPUT_HEIGHT,
        max: MAX_COMPOSER_INPUT_HEIGHT,
        onPointerDown: beginComposerResize,
        onPointerMove: moveComposerResize,
        onPointerUp: endComposerResize,
        onPointerCancel: endComposerResize,
        onKeyDown: event => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          setComposerInputHeight(height => Math.max(COMPOSER_MIN_INPUT_HEIGHT, Math.min(MAX_COMPOSER_INPUT_HEIGHT, height + (event.key === 'ArrowUp' ? 12 : -12))));
        }
      }),
      memeMatches.length > 0 && /*#__PURE__*/React.createElement("div", {
        className: "chat-composer-meme-area",
        style: { display: 'flex', flexDirection: 'column', gap: '8px' }
      },
        /*#__PURE__*/React.createElement("div", {
          className: "chat-composer-meme-tag-row",
          style: { display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px', cursor: 'grab' },
          onPointerDown: beginMemeTagDrag,
          onPointerMove: moveMemeTagDrag,
          onPointerUp: endMemeTagDrag,
          onPointerCancel: endMemeTagDrag
        }, memeMatches.map(({ tag, items }) => /*#__PURE__*/React.createElement("button", {
          key: tag,
          type: "button",
          'data-meme-tag': tag,
          onPointerDown: event => event.stopPropagation(),
          onClick: () => setExpandedMemeTag(prev => prev === tag ? null : tag),
          style: {
            flexShrink: 0, display: 'flex', alignItems: 'center', gap: '4px',
            padding: '6px 10px', borderRadius: 'var(--radius-full)',
            border: `1px solid ${expandedMemeTag === tag ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
            backgroundColor: expandedMemeTag === tag ? 'var(--accent-primary)' : 'var(--bg-primary)',
            color: expandedMemeTag === tag ? '#fff' : 'var(--text-main)',
            fontSize: 'var(--font-size-sm)', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
          }
        }, `#${tag} (${items.length})`,
          /*#__PURE__*/React.createElement("svg", {
            xmlns: "http://www.w3.org/2000/svg", width: "12", height: "12", viewBox: "0 0 24 24",
            fill: "none", stroke: "currentColor", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round",
            style: { transform: expandedMemeTag === tag ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }
          }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))
        ))),
        expandedMemeTag && /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }
        }, (memeMatches.find(m => m.tag === expandedMemeTag)?.items || []).map(item => /*#__PURE__*/React.createElement("button", {
          key: item.id,
          type: "button",
          onClick: () => setMemePreviewItem(item),
          style: {
            flexShrink: 0, width: '64px', height: '64px', padding: 0, borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)', overflow: 'hidden', cursor: 'pointer', backgroundColor: 'var(--bg-primary)'
          }
        }, /*#__PURE__*/React.createElement("img", {
          src: item.thumbUrl || item.fullUrl, alt: `#${expandedMemeTag}`, loading: "lazy",
          style: { width: '100%', height: '100%', objectFit: 'cover' }
        }))))
      ),
      /* Reply preview: shown above the textarea while replying to a specific bubble. The
         snippet mirrors renderReplyQuoteCard's label so what you see here is exactly what
         lands on the sent message's own quote card. */
      chatReplyTarget && /*#__PURE__*/React.createElement("div", {
        style: {
          '--reply-accent': participantsMap[chatReplyTarget.participantId]?.color || '#94A3B8',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '6px 8px',
          borderRadius: '8px',
          border: `1px solid ${participantsMap[chatReplyTarget.participantId]?.color || '#94A3B8'}`,
          borderLeft: `3px solid ${participantsMap[chatReplyTarget.participantId]?.color || '#94A3B8'}`,
          backgroundColor: 'rgba(148, 163, 184, 0.1)'
        }
      },
        /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 }
        },
          /*#__PURE__*/React.createElement("span", {
            style: { fontSize: 'var(--font-size-sm)', fontWeight: 800, color: 'var(--reply-accent)' }
          }, `${compactParticipantName(participantsMap[chatReplyTarget.participantId]?.name) || '알수없음'}님에게 답장`),
          /*#__PURE__*/React.createElement("span", {
            style: {
              fontSize: 'var(--font-size-md)',
              color: 'var(--text-main)',
              opacity: 0.75,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }
          }, replyQuoteLabel(chatReplyTarget))
        ),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          onClick: handleCancelReply,
          "aria-label": "답장 취소",
          style: {
            width: '22px',
            height: '22px',
            border: 'none',
            background: 'none',
            padding: 0,
            cursor: 'pointer',
            color: 'var(--text-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }
        }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 16 }))
      ),
      /* Textarea at top */
      /*#__PURE__*/React.createElement("textarea", {
        className: `chat-composer-textarea${(composerInputHeight > COMPOSER_MIN_INPUT_HEIGHT || (chatInput && (chatInput.includes('\n') || chatInput.length > 30))) ? ' is-multiline' : ''}`,
        "data-field-lines": (composerInputHeight > COMPOSER_MIN_INPUT_HEIGHT || (chatInput && (chatInput.includes('\n') || chatInput.length > 30))) ? 'multi' : '1',
        ref: chatTextareaRef,
        "aria-label": "메시지 입력",
        placeholder: "메시지를 입력하세요...",
        value: chatInput,
        maxLength: 5000,
        onFocus: () => setIsInputFocused(true),
        onBlur: () => {
          stopTyping();
          setTimeout(() => {
            const a = document.activeElement;
            if (a && a.closest && a.closest('.chat-composer')) {
              setIsInputFocused(true);
              return;
            }
            if ((chatInput && String(chatInput).trim()) || (chatImages && chatImages.length > 0) || (chatFileAttachments && chatFileAttachments.length > 0) || chatReplyTarget) {
              setIsInputFocused(true);
              return;
            }
            setIsInputFocused(false);
          }, 50);
        },
        onChange: e => {
          const textarea = e.target;
          const distanceFromBottom = textarea.scrollHeight - textarea.scrollTop - textarea.clientHeight;
          textareaScrollRestoreRef.current = {
            scrollTop: textarea.scrollTop,
            keepBottom: distanceFromBottom < 24 || textarea.selectionStart >= textarea.value.length,
            // Only a field with its own scrollbar can lose its scroll position on rerender;
            // skipping the restore otherwise avoids a forced relayout after every keystroke.
            scrollable: textarea.scrollHeight > textarea.clientHeight + 1,
          };
          setChatInput(e.target.value);
          announceTyping(e.target.value);
          const grown = autoGrowTextarea(e.target, MAX_COMPOSER_INPUT_HEIGHT);
          if (grown && typeof grown.contentHeight === 'number') {
            const nextHeight = Math.max(COMPOSER_MIN_INPUT_HEIGHT, Math.min(MAX_COMPOSER_INPUT_HEIGHT, grown.contentHeight + 4));
            setComposerInputHeight(height => (nextHeight > height ? nextHeight : height));
          } else {
            requestAnimationFrame(() => {
              const nextHeight = Math.max(COMPOSER_MIN_INPUT_HEIGHT, Math.min(MAX_COMPOSER_INPUT_HEIGHT, e.target.scrollHeight + 4));
              setComposerInputHeight(height => Math.max(height, nextHeight));
            });
          }
        },
        onPaste: handlePasteImagesChat,
        onKeyDown: e => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            stopTyping();
            triggerChatSend();
          }
        },
        style: {
          width: '100%',
          height: `${composerInputHeight}px`,
          minHeight: 'var(--field-single-line-height)',
          maxHeight: `${MAX_COMPOSER_INPUT_HEIGHT}px`,
          resize: 'none',
          border: 'none',
          background: 'none',
          padding: '2px 4px',
          fontSize: 'var(--font-size-base)',
          lineHeight: '1.4',
          fontFamily: 'inherit',
          outline: 'none',
          boxSizing: 'border-box',
          overflowY: 'auto'
        }
      }),

      /* Attached Images Preview (between Textarea and Action Row) */
      chatImages.length > 0 ? /*#__PURE__*/React.createElement("div", {
        className: "chat-composer-photos",
        style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px', alignSelf: 'flex-start' }
      }, chatImages.map((img, index) => /*#__PURE__*/React.createElement("div", {
        key: index,
        style: { position: 'relative', display: 'inline-block' }
      }, /*#__PURE__*/React.createElement("img", {
        src: img.thumbnail,
        alt: `첨부 미리보기 ${index + 1}`,
        decoding: 'async',
        style: {
          width: '60px',
          height: '60px',
          objectFit: 'cover',
          borderRadius: 'var(--radius-md)',
          display: 'block'
        }
      }), /*#__PURE__*/React.createElement(ImageThumbRemoveButton, {
        onClick: () => setChatImages(prev => prev.filter((_, idx) => idx !== index))
      })))) : null,

      chatFileAttachments && chatFileAttachments.length > 0 ? /*#__PURE__*/React.createElement("div", {
        className: "chat-composer-files",
        style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px', width: '100%' }
      }, chatFileAttachments.map((file, index) => /*#__PURE__*/React.createElement("div", {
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
          onClick: () => typeof setChatFileAttachments === 'function' && setChatFileAttachments(prev => prev.filter((_, idx) => idx !== index)),
          'aria-label': '파일 첨부 제거',
          style: { border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontWeight: 800, padding: '4px 6px' }
        }, '×')
      ))) : null,

      /* Hidden file input — single paperclip picker (images → photo pipeline, docs → fileAttachments) */
      /*#__PURE__*/React.createElement("input", {
        ref: docFileInputRefChat,
        type: "file",
        "aria-label": "사진 또는 파일 첨부",
        accept: chatComposerAccept,
        multiple: true,
        style: { position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0,0,0,0)', border: 0 },
        onChange: handleDocFileChangeChat
      }),

      /* Action Row (Select box, Camera, Send) at bottom */
      /*#__PURE__*/React.createElement("div", {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: '8px',
          marginTop: '2px'
        }
      },
        /* Left side: Participant select capsule button (shared component -- see ui-widgets.js) */
        /*#__PURE__*/React.createElement(ParticipantPickerButton, {
          participant: selectedParticipant,
          placeholder: "선택",
          onClick: () => setIsChatSheetOpen(true)
        }),

        /* Right side: Camera button & Send button */
        /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', alignItems: 'center', gap: '8px' }
        },
          /* Emoji Button */
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            onMouseDown: e => e.preventDefault(),
            onClick: () => setIsEmojiPickerOpen(true),
            title: "이모티콘",
            "aria-label": "이모티콘",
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
          /* File upload button (documents + images; images route to photo pipeline) */
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: () => docFileInputRefChat.current && docFileInputRefChat.current.click(),
            title: "사진 또는 파일 첨부",
            "aria-label": "사진 또는 파일 첨부",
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
            width: "18",
            height: "18",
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

          /* Clipboard Paste Button (mobile has no Ctrl+V, so this reads the OS clipboard directly) */
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            onClick: handleClickPasteImagesChat,
            title: "붙여넣기",
            "aria-label": "붙여넣기",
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
            width: "18",
            height: "18",
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "2",
            strokeLinecap: "round",
            strokeLinejoin: "round"
          }, /*#__PURE__*/React.createElement("path", { d: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" }), /*#__PURE__*/React.createElement("rect", { x: "9", y: "3", width: "6", height: "4", rx: "1" }))),

          /* Send Button */
          /*#__PURE__*/React.createElement("button", {
            type: "button",
            disabled: isChatSubmitting || (!chatInput.trim() && chatImages.length === 0 && !(chatFileAttachments && chatFileAttachments.length)),
            onPointerDown: handleSendPointerDown,
            onClick: handleSendClick,
            "aria-label": "전송",
            title: "전송",
            style: {
              height: '32px',
              padding: '0 16px',
              fontSize: 'var(--font-size-md)',
              fontWeight: 'bold',
              backgroundColor: '#57606F',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '16px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              opacity: (chatInput.trim() || chatImages.length > 0 || (chatFileAttachments && chatFileAttachments.length > 0)) && !isChatSubmitting ? 1 : 0.6
            }
          }, isChatSubmitting ? '...' : '전송')
        )
      )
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
  }) : null), imageProcessingChat && /*#__PURE__*/React.createElement(ImageProcessingOverlay, imageProcessingChat),
  activeDocumentLightbox && DocumentLightbox ? /*#__PURE__*/React.createElement(DocumentLightbox, {
    attachments: activeDocumentLightbox.attachments,
    index: activeDocumentLightbox.index,
    onClose: () => setActiveDocumentLightbox(null),
    onNavigate: i => setActiveDocumentLightbox(prev => prev ? { ...prev, index: i } : prev)
  }) : null,
  memePreviewItem && /*#__PURE__*/React.createElement("div", {
    className: "modal-overlay meme-preview-overlay lds-bd",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "밈 이미지 전송 확인",
    onClick: event => { if (event.target === event.currentTarget) setMemePreviewItem(null); },
    onKeyDown: event => { if (event.key === 'Escape') setMemePreviewItem(null); },
    tabIndex: -1
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal meme-preview-modal"
  }, /*#__PURE__*/React.createElement("img", {
    className: "meme-preview-image",
    src: memePreviewItem.fullUrl || memePreviewItem.thumbUrl,
    alt: '전송할 밈 이미지 미리보기'
  }), /*#__PURE__*/React.createElement("p", {
    className: "meme-preview-message"
  }, '이 이미지를 채팅창에 전송하시겠습니까?'), /*#__PURE__*/React.createElement("div", {
    className: "meme-preview-actions"
  }, /*#__PURE__*/React.createElement("button", {
    className: "meme-preview-cancel",
    type: 'button', onClick: () => setMemePreviewItem(null)
  }, '취소'), /*#__PURE__*/React.createElement("button", {
    className: "meme-preview-confirm",
    type: 'button', onClick: () => { const item = memePreviewItem; setMemePreviewItem(null); if (typeof onSendMemeImage === 'function') onSendMemeImage(item); }
  }, '확인')))),
  isEmojiPickerOpen && /*#__PURE__*/React.createElement(EmojiPickerSheet, {
    onSelect: insertEmojiIntoChatInput,
    onClose: () => setIsEmojiPickerOpen(false)
  }),
  isChatSideMenuOpen && /*#__PURE__*/React.createElement(ChatSideMenu, {
    weatherLocation: calendar && calendar.weatherLocation,
    onClose: () => setIsChatSideMenuOpen(false),
    onOpenSearch: () => {
      if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) {
        window.__gatherOpenPageSearch();
        return;
      }
      setIsSearchOpen(true);
      setSearchQuery('');
    },
    onOpenNoticeSettings: () => {
      if (pinnedNotices.length > 0) { setNoticePanelMode('list'); } else { setNoticeInput(''); setNoticePanelMode('add'); }
    },
    onOpenGallery: () => setIsChatGalleryOpen(true),
    onOpenShare: onShare,
    isDarkTheme: isDarkTheme,
    onChangeView: onChangeView,
    onToggleTheme: onToggleTheme,
    fontScalePercent: fontScalePercent,
    onDecreaseFont: onDecreaseFont,
    onIncreaseFont: onIncreaseFont,
    isChatNotifyEnabled: isChatNotifyEnabled,
    onToggleChatNotifications: onToggleChatNotifications,
    onOpenAppSettings: onOpenAppSettings,
    chatCount: chatCount,
    settlementBadge: settlementBadge,
    galleryCount: galleryCount,
    placeCount: placeCount,
    memoCount: memoCount,
    chatLastAuthor: chatLastAuthor,
    settlementLastDate: settlementLastDate,
    galleryLastDate: galleryLastDate,
    placeLastName: placeLastName,
    memoLastTitleWord: memoLastTitleWord
  }),
  isChatGalleryOpen && /*#__PURE__*/React.createElement(ChatGalleryModal, {
    chatMessages: chatMessages,
    calendar: calendar,
    onClose: () => setIsChatGalleryOpen(false),
    setActiveLightbox: setActiveLightbox,
    onDeletePhoto: onDeletePhoto,
    hasMoreOlderChat: hasMoreOlderChat,
    loadingOlderChat: loadingOlderChat,
    onLoadOlderChat: onLoadOlderChat,
    totalGalleryCount: 0
  }),
  typeof renderV2 !== 'function' && isSearchOpen && /*#__PURE__*/React.createElement(InlineSearchBar, {
    fixed: true,
    value: searchQuery,
    placeholder: "검색할 메시지를 입력하세요...",
    onChange: e => { setSearchQuery(e.target.value); setSearchFocusIndex(Number.MAX_SAFE_INTEGER); },
    trailing: /*#__PURE__*/React.createElement(React.Fragment, null,
      searchQuery && /*#__PURE__*/React.createElement("span", {
        style: {
          fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', flexShrink: 0,
          minWidth: '36px', textAlign: 'center', fontVariantNumeric: 'tabular-nums'
        }
      }, chatSearchArchive.status === 'error' && searchMatchIds.length === 0
        ? '검색 실패'
        : chatSearchPending
          ? '검색 중'
          : (searchMatchIds.length > 0 ? `${clampedFocusIdx + 1}/${searchMatchIds.length}` : '0/0')),
      /*#__PURE__*/React.createElement("button", {
        type: "button", disabled: searchMatchIds.length === 0,
        onClick: () => setSearchFocusIndex(i => {
          const currentIdx = i >= searchMatchIds.length ? searchMatchIds.length - 1 : i;
          const next = currentIdx - 1;
          return next < 0 ? searchMatchIds.length - 1 : next;
        }),
        title: "이전 결과",
        style: {
          border: 'none', background: 'none',
          cursor: searchMatchIds.length > 0 ? 'pointer' : 'default',
          color: searchMatchIds.length > 0 ? 'var(--text-main)' : 'var(--text-muted)',
          padding: '4px', display: 'flex', alignItems: 'center', flexShrink: 0,
          opacity: searchMatchIds.length > 0 ? 1 : 0.4
        }
      }, /*#__PURE__*/React.createElement("svg", {
        xmlns: "http://www.w3.org/2000/svg", width: "18", height: "18",
        viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
        strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round"
      }, /*#__PURE__*/React.createElement("path", { d: "m18 15-6-6-6 6" }))),
      /*#__PURE__*/React.createElement("button", {
        type: "button", disabled: searchMatchIds.length === 0,
        onClick: () => setSearchFocusIndex(i => {
          const currentIdx = i >= searchMatchIds.length ? searchMatchIds.length - 1 : i;
          const next = currentIdx + 1;
          return next >= searchMatchIds.length ? 0 : next;
        }),
        title: "다음 결과",
        style: {
          border: 'none', background: 'none',
          cursor: searchMatchIds.length > 0 ? 'pointer' : 'default',
          color: searchMatchIds.length > 0 ? 'var(--text-main)' : 'var(--text-muted)',
          padding: '4px', display: 'flex', alignItems: 'center', flexShrink: 0,
          opacity: searchMatchIds.length > 0 ? 1 : 0.4
        }
      }, /*#__PURE__*/React.createElement("svg", {
        xmlns: "http://www.w3.org/2000/svg", width: "18", height: "18",
        viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
        strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round"
      }, /*#__PURE__*/React.createElement("path", { d: "m6 9 6 6 6-6" }))),
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: () => { setIsSearchOpen(false); setSearchQuery(''); setSearchFocusIndex(0); },
        style: {
          border: 'none', background: 'none', cursor: 'pointer',
          color: 'var(--text-muted)', padding: '4px 6px', fontSize: 'var(--font-size-md)',
          fontWeight: 700, flexShrink: 0
        }
      }, "닫기")
    )
  }));

  // Keep a memo share inside the conversation. The existing full editor is rendered in
  // editor-only mode, so closing it returns precisely to this scroll position instead of
  // changing the page or constructing a reduced chat-specific editor.
  const activeMemoView = (typeof window !== 'undefined' && (window.GATHER_UI_COMPONENTS?.MemoView || window.GATHER_UI_DEPS?.MemoView)) || MemoView;
  const chatMemoEditorHost = chatMemoEditingTarget && typeof activeMemoView === 'function'
    ? /*#__PURE__*/React.createElement(activeMemoView, {
        key: chatMemoEditingTarget.memo?.id || 'chat-memo-editor',
        calendar,
        memos: [chatMemoEditingTarget.memo],
        chatMessages: [],
        hasMoreMemos: false,
        totalMemoCount: 1,
        onBack: () => {},
        showToast,
        onRequestConfirm,
        setActiveLightbox,
        onUpdateMemo: (memoId, patch) => {
          setChatMemoOverrides(previous => ({
            ...previous,
            [memoId]: { ...(previous[memoId] || chatMemoEditingTarget.memo), ...patch }
          }));
          if (chatMemoEditingTarget?.share?.memoId === memoId) {
            cacheSharedMemo(memoShareCacheKey(chatMemoEditingTarget.share), {
              ...(chatMemoOverrides[memoId] || chatMemoEditingTarget.memo), ...patch, id: memoId
            });
          }
        },
        onUpsertMemo: memo => {
          if (!memo?.id) return;
          setChatMemoOverrides(previous => ({ ...previous, [memo.id]: memo }));
          if (chatMemoEditingTarget?.share?.memoId === memo.id) {
            cacheSharedMemo(memoShareCacheKey(chatMemoEditingTarget.share), memo);
          }
          setChatMemoEditingTarget(previous => previous?.memo?.id === memo.id ? { ...previous, memo } : previous);
        },
        onDeleteMemo: memoId => {
          setChatMemoOverrides(previous => ({
            ...previous,
            [memoId]: { ...(previous[memoId] || chatMemoEditingTarget.memo), id: memoId, _deleted: true }
          }));
        },
        editorOnly: true,
        initialEditingMemo: chatMemoEditingTarget.memo,
        onEditorClosed: () => setChatMemoEditingTarget(null),
        renderV2: () => null,
      })
    : null;
  if (typeof renderV2 === 'function') {
    const searchNavStyle = {
      border: 'none', background: 'none',
      cursor: searchMatchIds.length > 0 ? 'pointer' : 'default',
      color: searchMatchIds.length > 0 ? 'var(--text-main)' : 'var(--text-muted)',
      padding: '4px', display: 'flex', alignItems: 'center', flexShrink: 0,
      opacity: searchMatchIds.length > 0 ? 1 : 0.4
    };
    const searchNavBtn = (label, path, step) => /*#__PURE__*/React.createElement("button", {
      type: "button",
      disabled: searchMatchIds.length === 0,
      title: label,
      "aria-label": label,
      onClick: () => setSearchFocusIndex(i => {
        const len = searchMatchIds.length;
        if (!len) return 0;
        const currentIdx = i >= len ? len - 1 : i;
        const next = currentIdx + step;
        if (next < 0) return len - 1;
        if (next >= len) return 0;
        return next;
      }),
      style: searchNavStyle
    }, /*#__PURE__*/React.createElement("svg", {
      xmlns: "http://www.w3.org/2000/svg", width: "18", height: "18",
      viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
      strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true
    }, /*#__PURE__*/React.createElement("path", { d: path })));
    return /*#__PURE__*/React.createElement(React.Fragment, null, renderV2({
      legacyView: __chatLegacyTree,
      calendar,
      onBack,
      onMenu: () => setIsChatSideMenuOpen(true),
      searchQuery,
      onSearchQuery: (value) => {
        setSearchQuery(typeof value === 'string' ? value : '');
        setSearchFocusIndex(Number.MAX_SAFE_INTEGER);
      },
      onSearchClose: () => setSearchFocusIndex(0),
      searchTrailing: /*#__PURE__*/React.createElement(React.Fragment, null,
        searchQuery && /*#__PURE__*/React.createElement("span", {
          style: {
            fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', flexShrink: 0,
            minWidth: '36px', textAlign: 'center', fontVariantNumeric: 'tabular-nums'
          }
        }, chatSearchArchive.status === 'error' && searchMatchIds.length === 0
          ? '검색 실패'
          : chatSearchPending
            ? '검색 중'
            : (searchMatchIds.length > 0 ? `${clampedFocusIdx + 1}/${searchMatchIds.length}` : '0/0')),
        searchNavBtn('이전 결과', 'm18 15-6-6-6 6', -1),
        searchNavBtn('다음 결과', 'm6 9 6 6 6-6', 1)
      ),
      onOpenGallery,
      onOpenNotice: () => {
        if (pinnedNotices.length > 0) setNoticePanelMode('list');
        else {
          setNoticeInput('');
          setNoticePanelMode('add');
        }
      },
      isSearchOpen,
      viewportBottom,
      slots: {},
    }), chatMemoEditorHost);
  }
  return /*#__PURE__*/React.createElement(React.Fragment, null, __chatLegacyTree, chatMemoEditorHost);
}

  if (typeof window !== 'undefined') {
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    ChatRoomView: ChatRoomView,
    ChatMemoShareCard: ChatMemoShareCard,
  });
}
