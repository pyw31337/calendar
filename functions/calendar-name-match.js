'use strict';

/**
 * 실명 → 캘린더 매칭 (서버 측).
 *
 * 규칙은 src/core/calendar-access-resolver.js 의 doesUserMatchParticipant 와 같아야 한다.
 * 두 구현이 어긋나지 않게 test/calendar-name-match.test.mjs 가 같은 입력으로 둘을 비교한다.
 *
 * 보안: 예전에는 두 글자 이름("은혜")을 3~4자 성명("송은혜")의 끝부분과 같다고 보았다.
 * 그러면 성만 빼고 이름 두 글자만 입력해도 그 사람이 속한 가족 캘린더 전부에 자동
 * 배정되었다. 이제 이름은 정규화한 전체 이름이 정확히 같고 3자 이상일 때만 같은 사람으로
 * 본다(짧은 이름·부분 이름은 자동 배정하지 않고 관리자 배정 대기로 둔다). 이메일이
 * 정확히 같으면 이름과 무관하게 같은 사람으로 본다.
 */

const CALENDAR_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 40;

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
  const withoutParens = raw.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim();
  const baseNorm = normalizeName(withoutParens);
  if (baseNorm) tokens.add(baseNorm);
  for (const part of withoutParens.split(/[\s,/|]+/)) {
    const norm = normalizeName(part);
    if (norm.length >= 2) tokens.add(norm);
  }
  return [...tokens];
}

// 정규화한 전체 이름이 정확히 같고 충분히 길 때만 같은 사람으로 본다. 두 글자 이하의
// 이름/부분 이름은 자동 매칭하지 않는다(짧은 이름으로 남의 캘린더에 들어오는 것을 막는다).
function isExactNameMatch(normalizedA, normalizedB) {
  return normalizedA === normalizedB && normalizedA.length >= MIN_NAME_LENGTH;
}

function isActiveParticipant(participant) {
  return Boolean(
    participant
    && typeof participant === 'object'
    && !participant.deletedAt
    && !participant.removedAt
    && !participant.isDeleted
  );
}

/** 이름(필수) 또는 이메일이 참여자 한 명과 같은 사람으로 보이는가. */
function doesPersonMatchParticipant({ name = '', email = '' } = {}, participant) {
  if (!isActiveParticipant(participant)) return false;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const participantEmail = String(participant.email || '').trim().toLowerCase();
  if (normalizedEmail && participantEmail && normalizedEmail === participantEmail) return true;

  const tokens = extractNameTokens(name);
  if (!tokens.length) return false;
  const candidates = [participant.name, participant.shortName, participant.nickname]
    .map(normalizeName)
    .filter(Boolean);
  for (const candidate of candidates) {
    for (const token of tokens) {
      if (isExactNameMatch(candidate, token)) return true;
    }
  }
  return false;
}

/** 입력 이름이 조회에 쓸 만큼 구체적인가 (두 글자 이하·빈 값으로 명단을 더듬는 것을 막는다). */
function isLookupableName(value) {
  const name = String(value || '').trim();
  return name.length <= MAX_NAME_LENGTH && normalizeName(name).length >= MIN_NAME_LENGTH;
}

/**
 * calendars: [{ id, title, participants: [] }]. 이름과 맞는 캘린더만 {id, title} 로 돌려준다.
 */
function matchCalendarsByName(calendars, { name = '', email = '' } = {}) {
  return resolveCalendarAssignment(calendars, { name, email }).matches;
}

/**
 * 이름 기반 자동 배정 판정(하드 규칙, 2026-12-24). 이름이 여러 캘린더 또는 여러 참여자와
 * 겹치면(중복 이름) 자동 배정을 보류한다(held). 참여자 이메일과 가입 이메일이 정확히 같은
 * 캘린더가 있으면 이메일로 판단해 그 캘린더만 배정한다. 보류된 계정은 관리자가 이메일로
 * 본인을 확인해 배정하거나, 양쪽 배정을 제거한 뒤 다시 배정한다(런북 참조).
 */
function resolveCalendarAssignment(calendars, { name = '', email = '' } = {}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!isLookupableName(name) && !normalizedEmail) return { matches: [], held: false, reason: '' };
  const list = Array.isArray(calendars) ? calendars : [];
  const summarize = calendar => ({ id: calendar.id, title: calendar.title });
  if (normalizedEmail) {
    const emailMatches = list.filter(calendar => (calendar.participants || []).some(participant => (
      isActiveParticipant(participant)
      && String(participant.email || '').trim().toLowerCase() === normalizedEmail
    )));
    if (emailMatches.length) return { matches: emailMatches.map(summarize), held: false, reason: 'email' };
  }
  const nameMatched = list.map(calendar => ({
    calendar,
    count: (calendar.participants || []).filter(participant => doesPersonMatchParticipant({ name, email: '' }, participant)).length
  })).filter(entry => entry.count > 0);
  const participantCount = nameMatched.reduce((sum, entry) => sum + entry.count, 0);
  if (nameMatched.length > 1 || participantCount > 1) {
    return {
      matches: [], held: true, reason: 'duplicate-name',
      candidateTitles: nameMatched.map(entry => entry.calendar.title)
    };
  }
  return { matches: nameMatched.map(entry => summarize(entry.calendar)), held: false, reason: '' };
}

function summarizeCalendarDoc(docId, data) {
  const calendar = data && typeof data.calendar === 'object' ? data.calendar : null;
  if (!calendar) return null;
  const id = String(calendar.id || String(docId || '').replace(/^cal_/, '')).trim();
  if (!CALENDAR_ID_RE.test(id) || id.startsWith('test_') || id.startsWith('stress_')) return null;
  const participants = Array.isArray(calendar.participants) ? calendar.participants.filter(isActiveParticipant) : [];
  if (!participants.length) return null;
  return { id, docId: String(docId || `cal_${id}`), title: String(calendar.title || id).trim(), participants };
}

/**
 * Admin SDK 로 캘린더 문서를 읽어 매칭용 요약을 만든다. 가입 화면에서 키 입력마다 호출될 수
 * 있어 결과를 짧게 캐시한다 (문서 읽기 비용 가드: docs/firebase-cost-guardrails.md).
 */
function createCalendarNameMatcher({ getFirestore, now = () => Date.now(), ttlMs = 60 * 1000 }) {
  let cache = null;
  async function loadCalendars() {
    if (cache && now() - cache.at < ttlMs) return cache.calendars;
    const snap = await getFirestore().collection('calendars').get();
    const calendars = [];
    snap.forEach(doc => {
      const summary = summarizeCalendarDoc(doc.id, doc.data());
      if (summary) calendars.push(summary);
    });
    cache = { at: now(), calendars };
    return calendars;
  }
  return {
    async match({ name = '', email = '' } = {}) {
      return matchCalendarsByName(await loadCalendars(), { name, email });
    },
    async matchDetailed({ name = '', email = '' } = {}) {
      return resolveCalendarAssignment(await loadCalendars(), { name, email });
    },
    resetCache() { cache = null; }
  };
}

module.exports = {
  MIN_NAME_LENGTH,
  MAX_NAME_LENGTH,
  doesPersonMatchParticipant,
  isLookupableName,
  matchCalendarsByName,
  resolveCalendarAssignment,
  summarizeCalendarDoc,
  createCalendarNameMatcher
};
