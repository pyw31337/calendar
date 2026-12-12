// 데모용 유틸 브리지 스텁 — 실제 화면 컴포넌트(CalendarGrid, DateModal,
// PhotoGallery)가 window.GATHER_UI_DEPS / window.GATHER_APP_UTILS에서 찾는
// 순수 함수들을 데모 데이터만으로 구현한다. Firestore를 전혀 건드리지 않는다.
//
// 설치는 landing.js가 데모를 처음 마운트할 때 한 번만 수행하고, 기존 전역이
// 있으면 덮어쓰지 않는다(실제 앱과 절대 함께 뜨지 않으므로 충돌은 없지만,
// 방어적으로 기존 값이 있으면 그대로 둔다).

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
}
