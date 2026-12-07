const HANGUL_ONLY_RE = /^[가-힣]+$/;
const ADMIN_EMAILS = new Set(['pyw213@naver.com', 'pyw31337@gmail.com']);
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

function isHangulGivenNamePair(a, b) {
  if (!HANGUL_ONLY_RE.test(a) || !HANGUL_ONLY_RE.test(b)) return false;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  return shorter.length === 2 && longer.length >= 3 && longer.length <= 4 && longer.endsWith(shorter);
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
      if (candidate === token) return true;
      if (isHangulGivenNamePair(candidate, token)) return true;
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
  timeoutMs = 6000
} = {}) {
  const isAdmin = isCalendarAdminUser(user, { isAdminSessionActive });
  const ids = [...new Set((Array.isArray(calendarIds) ? calendarIds : []).map(id => String(id || '').trim()).filter(Boolean))];
  if (!db || typeof db.collection !== 'function' || !ids.length) {
    return { all: [], matched: [], autoSelectCalId: null, autoParticipantId: '', isAdmin, canChoose: isAdmin, lastActiveCalId };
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
  const canChoose = isAdmin || matched.length > 1;
  const cacheKey = `${String(user?.uid || '')}|${String(user?.displayName || '').trim()}|${String(user?.email || '').trim().toLowerCase()}|${ids.join(',')}`;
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
  timeoutMs = 6000
} = {}) {
  if (isCalendarAdminUser(user, { isAdminSessionActive })) return true;
  const ids = [...new Set((Array.isArray(calendarIds) ? calendarIds : []).map(id => String(id || '').trim()).filter(Boolean))];
  if (!user || !ids.length) return false;
  const cacheKey = `${String(user?.uid || '')}|${String(user?.displayName || '').trim()}|${String(user?.email || '').trim().toLowerCase()}|${ids.join(',')}`;
  if (choiceVisibilityCache.has(cacheKey)) {
    return choiceVisibilityCache.get(cacheKey);
  }
  const landing = await resolveCalendarLanding({ user, db, calendarIds: ids, isAdminSessionActive, timeoutMs });
  return Boolean(landing?.canChoose);
}

export function __resetCalendarResolverForTests() {
  choiceVisibilityCache.clear();
}
