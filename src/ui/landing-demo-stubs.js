// 데모용 유틸 브리지 스텁 — 실제 화면 컴포넌트(CalendarGrid, DateModal,
// PhotoGallery)가 window.GATHER_UI_DEPS / window.GATHER_APP_UTILS에서 찾는
// 순수 함수들을 데모 데이터만으로 구현한다. Firestore를 전혀 건드리지 않는다.
//
// 설치는 landing.js가 데모를 처음 마운트할 때 한 번만 수행하고, 기존 전역이
// 있으면 덮어쓰지 않는다(실제 앱과 절대 함께 뜨지 않으므로 충돌은 없지만,
// 방어적으로 기존 값이 있으면 그대로 둔다).

// 순수 헬퍼 중 일부는 데모용으로 다시 쓰지 않고 이미 로드된 모듈의 실제 구현을 그대로
// 쓴다(앱의 bindGatherUiDeps가 GATHER_UI_DEPS에 옮겨 두는 것과 같은 역할).
import * as appDomainHelpers from '../core/app-domain-helpers.js';
import * as koreanHolidays from '../core/app-calendar-holidays.js';
import * as appPlaceMap from '../core/app-place-map.js';

// --- 순수 판정 함수 (실제 구현의 데모용 근사 — 원본 규칙은 GATHER_APP_UTILS에 있음) ---
export function demoGetActiveParticipants(calendar) {
  return (calendar?.participants || []).filter((p) => !p.deletedAt);
}

export function demoGetActiveAvailabilities(calendar) {
  return calendar?.availabilities || [];
}

export function demoGetConfirmedMeetings(calendar) {
  const m = calendar?.confirmedMeeting;
  if (!m) return [];
  return Array.isArray(m) ? m : [m];
}

export function demoIsDateConfirmedMeeting(calendar, dateStr) {
  return demoGetConfirmedMeetings(calendar).some((m) => m.date === dateStr);
}

export function demoGetAnniversariesForDate(dateStr, list = []) {
  // dateStr: 'YYYY-MM-DD'. yearly는 'MM-DD' 일치, once는 'YYYY-MM-DD' 일치,
  // range는 startDate <= dateStr <= endDate. dday는 targetDate 기준(데모 미사용).
  const mmdd = dateStr.slice(5);
  return (list || []).filter((ann) => {
    if (!ann) return false;
    if (ann.type === 'yearly') return ann.date === mmdd;
    if (ann.type === 'once') return ann.date === dateStr;
    if (ann.type === 'range') {
      return ann.startDate && ann.endDate && ann.startDate <= dateStr && dateStr <= ann.endDate;
    }
    if (ann.type === 'dday') return ann.targetDate === dateStr;
    return ann.date === dateStr || ann.date === mmdd;
  });
}

export function demoGetCalendarPlaces(calendar) {
  return calendar?.places || [];
}

export function demoGetCalendarSettlementCards(calendar) {
  return calendar?.settlementCards || [];
}

export function demoGetExpenseCategories(calendar, categories) {
  return categories || [];
}

export function demoGetExpenseCategory(calendar, categoryId, categories) {
  return (categories || []).find((c) => c.id === categoryId) || null;
}

export function demoIsExpenseIncomeEntry(expense) {
  return Number(expense?.amount || 0) < 0;
}

export function demoFormatDateWithDayName(dateStr) {
  if (!dateStr) return '';
  const dows = ['일', '월', '화', '수', '목', '금', '토'];
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${dows[d.getDay()]})`;
}

export function demoFormatShortDateWithDayName(dateStr) {
  return demoFormatDateWithDayName(dateStr);
}

// --- 갤러리용 스텁 ---
// 메시지 -> 이미지 항목 변환. 없으면 채팅 사진이 0건이 된다.
export function demoGetMessageImageEntries(msg) {
  const urls = Array.isArray(msg?.imageUrls) ? msg.imageUrls : (msg?.imageUrl ? [msg.imageUrl] : []);
  const thumbs = Array.isArray(msg?.thumbUrls) ? msg.thumbUrls : (msg?.thumbUrl ? [msg.thumbUrl] : []);
  return urls.map((url, i) => ({
    full: url,
    thumb: thumbs[i] || url,
    imageIndex: i,
    messageId: msg?.id,
    timestamp: msg?.timestamp,
    tags: msg?.tags || '',
    anniversaryId: msg?.anniversaryId,
    meetingDate: msg?.meetingDate,
  }));
}

export function demoGetPhotoAssetCommentKey() {
  return '';
}

// 라이트박스 스텁 컴포넌트: 데모에서는 사진을 눌러도 빈 화면이 뜨지 않게
// 아무것도 그리지 않는다. (PhotoGallery가 Lightbox가 없으면 크래시가 날 수 있다.)
export function DemoLightboxStub() {
  return null;
}

// 'YYYY-MM-DD' -> 'YYMMDD' (앱의 날짜 해시태그 규칙 — app-firebase-data.js의 dateStrToHashtag와 동일).
export function demoDateStrToHashtag(dateStr) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr).replace(/-/g, '').slice(2) : '';
}

// DateModal이 설명·메모·장소 메모를 그릴 때 쓰는 링크 뱃지 렌더러는 chat-render.js(앱-main 쪽)에
// 있다. 데모 텍스트에는 URL이 없으므로 텍스트 그대로 돌려준다(React 자식으로 유효한 문자열).
export function demoRenderTextWithUrlBadge(text) {
  return text == null ? null : String(text);
}

// --- 설치 ---
// categories: 데모 지출 카테고리 배열 (buildDemoData().expenseCategories).
export function installDemoStubs(categories = []) {
  const deps = (window.GATHER_UI_DEPS = window.GATHER_UI_DEPS || {});
  const utils = window.GATHER_APP_UTILS || {}; // GATHER_APP_UTILS는 Object.freeze된 객체라 없는 키를 추가하면 던진다. 없을 때 window에 빈 객체를 만들면 모듈이 캡처해 실제 utils를 놓칠 수 있어 만들지 않는다.
  const put = (obj, key, fn) => { if (typeof obj[key] !== 'function' && Object.isExtensible(obj)) obj[key] = fn; }; // 데모 컴포넌트는 GATHER_UI_DEPS를 호출 시점에 읽으므로 스텁은 deps에만 채우면 되고, utils는 확장 가능할 때만 채운다.

  // 달력/날짜 모달이 찾는 브리지 (ui-calendar-core.js, ui-date-modal.js)
  put(deps, 'getActiveParticipants', demoGetActiveParticipants);
  put(deps, 'getActiveAvailabilities', demoGetActiveAvailabilities);
  put(deps, 'getConfirmedMeetings', demoGetConfirmedMeetings);
  put(deps, 'isDateConfirmedMeeting', demoIsDateConfirmedMeeting);
  put(deps, 'getAnniversariesForDate', demoGetAnniversariesForDate);
  put(deps, 'getCalendarPlaces', demoGetCalendarPlaces);
  put(deps, 'getCalendarSettlementCards', demoGetCalendarSettlementCards);
  put(deps, 'getExpenseCategories', () => demoGetExpenseCategories(null, categories));
  put(deps, 'getExpenseCategory', (calendar, id) => demoGetExpenseCategory(calendar, id, categories));
  put(deps, 'isExpenseIncomeEntry', demoIsExpenseIncomeEntry);
  put(deps, 'formatDateWithDayName', demoFormatDateWithDayName);
  put(deps, 'formatShortDateWithDayName', demoFormatShortDateWithDayName);
  put(deps, 'getMessageImageEntries', demoGetMessageImageEntries);
  put(deps, 'getPhotoAssetCommentKey', demoGetPhotoAssetCommentKey);
  // 같은 함수들을 UTILS 쪽에도 둔다 (모듈마다 참조하는 네임스페이스가 다르다).
  put(utils, 'getActiveParticipants', demoGetActiveParticipants);
  put(utils, 'getActiveAvailabilities', demoGetActiveAvailabilities);
  put(utils, 'getConfirmedMeetings', demoGetConfirmedMeetings);
  put(utils, 'isDateConfirmedMeeting', demoIsDateConfirmedMeeting);
  put(utils, 'getAnniversariesForDate', demoGetAnniversariesForDate);
  put(utils, 'getCalendarPlaces', demoGetCalendarPlaces);
  put(utils, 'getCalendarSettlementCards', demoGetCalendarSettlementCards);
  put(utils, 'getExpenseCategories', () => demoGetExpenseCategories(null, categories));
  put(utils, 'getExpenseCategory', (calendar, id) => demoGetExpenseCategory(calendar, id, categories));
  put(utils, 'isExpenseIncomeEntry', demoIsExpenseIncomeEntry);
  put(utils, 'formatDateWithDayName', demoFormatDateWithDayName);
  put(utils, 'formatShortDateWithDayName', demoFormatShortDateWithDayName);
  put(utils, 'getMessageImageEntries', demoGetMessageImageEntries);
  put(utils, 'getPhotoAssetCommentKey', demoGetPhotoAssetCommentKey);

  // 라이트박스 스텁 (없으면 PhotoGallery 클릭 시 크래시 가능)
  const comps = (window.GATHER_UI_COMPONENTS = window.GATHER_UI_COMPONENTS || {});
  if (typeof comps.Lightbox !== 'function' && Object.isExtensible(comps)) comps.Lightbox = DemoLightboxStub;

  // 아이콘·컴포넌트 브리지: ui-icons.js와 ui-* 모듈은 자기 컴포넌트를 GATHER_UI_COMPONENTS에
  // 등록한다. 앱에서는 app-main의 bindGatherUiDeps()/syncIconsFromComponents()가 그 별칭들을
  // GATHER_UI_DEPS로 복사하지만, 랜딩은 app-main 청크를 불러오지 않으므로(PR #971 속도 개선)
  // 여기서 같은 복사를 해 둔다. PhotoGallery는 GalleryIcon을 __deps에서만 읽고, DateModal은
  // AutoGrowTextarea·UrlCapsuleBadge 등을 __deps에서만 읽어서 없으면 React #130/TypeError로 죽는다.
  Object.keys(comps).forEach((key) => {
    if (typeof comps[key] === 'function') put(deps, key, comps[key]);
  });
  // 순수 유틸(GATHER_APP_UTILS)도 앱에서는 bindGatherUiDeps가 DEPS에 일부 옮겨 두지만,
  // 랜딩-DateModal은 getPlaceCategories·normalizePlaceDateForSort·sanitizeText를 DEPS에서만
  // 직접 읽는다(폴백 없음). GATHER_APP_UTILS는 app-domain-helpers 경유로 이미 로드돼 있다.
  const appUtils = window.GATHER_APP_UTILS || {};
  Object.keys(appUtils).forEach((key) => {
    if (typeof appUtils[key] === 'function') put(deps, key, appUtils[key]);
  });
  // app-domain-helpers(ui-summary-gallery가 이미 불러오는 모듈)와 공휴일 계산·장소 카테고리
  // 마커 모듈의 함수들도 앱에서는 bindGatherUiDeps가 DEPS에 옮겨 둔다. DateModal·PhotoGallery는
  // autoGrowTextarea, getPhotoCommentCount, getHolidayNamesForDate, getPlaceCategoryMarkerContent
  // 등을 __deps에서만 읽는다.
  [appDomainHelpers, koreanHolidays, appPlaceMap].forEach((mod) => {
    Object.keys(mod).forEach((key) => {
      if (typeof mod[key] === 'function') put(deps, key, mod[key]);
    });
  });
  put(deps, 'dateStrToHashtag', demoDateStrToHashtag);
  put(deps, 'renderTextWithUrlBadge', demoRenderTextWithUrlBadge);
}
