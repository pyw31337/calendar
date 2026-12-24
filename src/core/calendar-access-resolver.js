const ADMIN_EMAILS = new Set(['pyw213@naver.com', 'pyw31337@gmail.com']);
// 이름으로 자동 매칭하려면 정규화한 전체 이름이 정확히 같고 3자 이상이어야 한다
// (functions/calendar-name-match.js 의 MIN_NAME_LENGTH 와 같은 값).
export const MIN_NAME_MATCH_LENGTH = 3;
const choiceVisibilityCache = new Map();

export function isCalendarAdminUser(user, { isAdminSessionActive = false } = {}) {
  if (isAdminSessionActive) return true;
  const email = String(user?.email || '').trim().toLowerCase();
  return Boolean(email && ADMIN_EMAILS.has(email));
}

function normalizeName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s·•._-]+/g, '');
}

function extractNameTokens(value) {
  const raw = String(value || '').trim();
  if (!raw) return [];
  const tokens = new Set();
  const whole = normalizeName(raw);
  if (whole) tokens.add(whole);
  // Strip parenthetical suffixes like "박영우 (제이헤어)" and split multi-word names.
  const withoutParens = raw.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim();
  const baseNorm = normalizeName(withoutParens);
  if (baseNorm) tokens.add(baseNorm);
  for (const part of withoutParens.split(/[\s,/|]+/)) {
    const norm = normalizeName(part);
    if (norm.length >= 2) tokens.add(norm);
  }
  return [...tokens];
}

function isExactNameMatch(normalizedA, normalizedB) {
  return normalizedA === normalizedB && normalizedA.length >= MIN_NAME_MATCH_LENGTH;
}

/**
 * accountAccess/{uid}.calendarDocIds(예: ['cal_cw']) 기준으로 이 계정이 열 수 있는 캘린더 ID인지.
 * 하드 규칙(2026-12-24): 전체 열람은 fullAccess === true 인 명시 필드가 있을 때만 허용하고,
 * 그 외에는 calendarDocIds 배열에 'cal_<id>' 가 있을 때만 허용한다. 필드 없음·빈 배열·배정 정보 없음은 아무 캘린더도 열 수 없다.
 * firestore.rules 의 canAccessCalendarDoc / storage.rules 의 isCalendarId 와 같은 기준이다.
 */
export function isCalendarAllowedForAccount(calendarId, calendarDocIds, fullAccess = false) {
  const id = String(calendarId || '').trim();
  if (!id) return false;
  if (fullAccess === true) return true;
  if (!Array.isArray(calendarDocIds)) return false;
  return calendarDocIds.includes(`cal_${id}`) || calendarDocIds.includes(id);
}

export function filterAllowedCalendarIds(calendarIds, calendarDocIds, fullAccess = false) {
  const ids = [...new Set((Array.isArray(calendarIds) ? calendarIds : [])
    .map(id => String(id || '').trim())
    .filter(Boolean))];
  if (fullAccess === true) return ids;
  if (!Array.isArray(calendarDocIds)) return [];
  return ids.filter(id => isCalendarAllowedForAccount(id, calendarDocIds, fullAccess));
}

export function isActiveParticipant(participant) {
  return Boolean(
    participant
    && typeof participant === 'object'
    && !participant.deletedAt
    && !participant.removedAt
    && !participant.isDeleted
  );
}

export function doesUserMatchParticipant({ userName = '', userEmail = '' } = {}, participant) {
  if (!isActiveParticipant(participant)) return false;
  const normalizedEmail = String(userEmail || '').trim().toLowerCase();
  const participantEmail = String(participant.email || '').trim().toLowerCase();
  if (normalizedEmail && participantEmail && normalizedEmail === participantEmail) return true;

  const userTokens = extractNameTokens(userName);
  if (!userTokens.length) return false;

  const participantNames = [
    participant.name,
    participant.shortName,
    participant.nickname
  ]
    .map(normalizeName)
    .filter(Boolean);

  for (const candidate of participantNames) {
    for (const token of userTokens) {
      if (isExactNameMatch(candidate, token)) return true;
    }
  }
  return false;
}

export function summarizeCalendarRecord(calendarId, rawDocData) {
  const calendar = rawDocData?.calendar && typeof rawDocData.calendar === 'object' ? rawDocData.calendar : null;
  if (!calendar) return null;
  const id = String(calendar.id || calendarId || '').trim();
  if (!id) return null;
  const participants = Array.isArray(calendar.participants) ? calendar.participants.filter(isActiveParticipant) : [];
  return {
    id,
    title: String(calendar.title || id).trim(),
    description: String(calendar.description || '').trim(),
    accentColor: String(calendar.accentColor || '').trim(),
    participants
  };
}

export function matchCalendarsForUser(calendars, { userName = '', userEmail = '' } = {}) {
  return (Array.isArray(calendars) ? calendars : []).map(calendar => {
    const matchedParticipants = (calendar.participants || []).filter(participant => (
      doesUserMatchParticipant({ userName, userEmail }, participant)
    ));
    return {
      ...calendar,
      matchedParticipants
    };
  });
}

function withTimeout(promise, ms) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise(resolve => { timer = setTimeout(() => resolve(null), ms); })
  ]).finally(() => clearTimeout(timer));
}

export async function resolveCalendarLanding({
  user,
  db,
  calendarIds = [],
  lastActiveCalId = '',
  isAdminSessionActive = false,
  calendarDocIds,
  fullAccess = false,
  timeoutMs = 6000
} = {}) {
  const isAdmin = isCalendarAdminUser(user, { isAdminSessionActive });
  const ids = filterAllowedCalendarIds(calendarIds, calendarDocIds, fullAccess);
  if (!db || typeof db.collection !== 'function' || !ids.length) {
    return { all: [], matched: [], autoSelectCalId: null, autoParticipantId: '', isAdmin, canChoose: fullAccess === true, lastActiveCalId };
  }
  const snapshots = await withTimeout(
    Promise.all(ids.map(async id => {
      try {
        const doc = await db.collection('calendars').doc(`cal_${id}`).get();
        return doc?.exists ? summarizeCalendarRecord(id, doc.data()) : null;
      } catch (_) {
        return null;
      }
    })),
    timeoutMs
  );
  const all = (Array.isArray(snapshots) ? snapshots : []).filter(Boolean);
  const scored = matchCalendarsForUser(all, {
    userName: user?.displayName || '',
    userEmail: user?.email || ''
  });
  const matched = scored.filter(calendar => calendar.matchedParticipants.length > 0);
  const canChoose = fullAccess === true || matched.length > 1;
  const cacheKey = `${String(user?.uid || '')}|${String(user?.displayName || '').trim()}|${String(user?.email || '').trim().toLowerCase()}|${ids.join(',')}|${Array.isArray(calendarDocIds) ? calendarDocIds.join(',') : ''}|${fullAccess === true ? 'full' : ''}``;
  if (all.length > 0) {
    choiceVisibilityCache.set(cacheKey, canChoose);
  }
  if (matched.length === 1) {
    return {
      all: scored,
      matched,
      autoSelectCalId: matched[0].id,
      autoParticipantId: matched[0].matchedParticipants.length === 1
        ? String(matched[0].matchedParticipants[0].id || '')
        : '',
      isAdmin,
      canChoose,
      lastActiveCalId
    };
  }
  // 이름이 참여자 명단과 정확히 맞지 않아도, 관리자가 배정한 캘린더가 하나뿐이면
  // 굳이 선택 화면을 거치지 않고 바로 그 캘린더로 들어간다.
  if (all.length === 1 && scored.length === 1) {
    return {
      all: scored,
      matched,
      autoSelectCalId: scored[0].id,
      autoParticipantId: '',
      isAdmin,
      canChoose: fullAccess === true,
      lastActiveCalId
    };
  }
  return {
    all: scored,
    matched,
    autoSelectCalId: null,
    autoParticipantId: '',
    isAdmin,
    canChoose,
    lastActiveCalId
  };
}

export async function resolveCanChooseCalendars({
  user,
  db,
  calendarIds = [],
  isAdminSessionActive = false,
  calendarDocIds,
  fullAccess = false,
  timeoutMs = 6000
} = {}) {
  if (fullAccess === true) return true;
  const ids = filterAllowedCalendarIds(calendarIds, calendarDocIds, fullAccess);
  if (!user || !ids.length) return false;
  const cacheKey = `${String(user?.uid || '')}|${String(user?.displayName || '').trim()}|${String(user?.email || '').trim().toLowerCase()}|${ids.join(',')}|${Array.isArray(calendarDocIds) ? calendarDocIds.join(',') : ''}|${fullAccess === true ? 'full' : ''}``;
  if (choiceVisibilityCache.has(cacheKey)) {
    return choiceVisibilityCache.get(cacheKey);
  }
  const landing = await resolveCalendarLanding({ user, db, calendarIds: ids, isAdminSessionActive, calendarDocIds, fullAccess, timeoutMs });
  return Boolean(landing?.canChoose);
}

export function __resetCalendarResolverForTests() {
  choiceVisibilityCache.clear();
}
