'use strict';

/**
 * 실명 → 캘린더 매칭 (서버 측).
 *
 * 규칙은 src/core/calendar-access-resolver.js 의 doesUserMatchParticipant 와 같아야 한다
 * ("송은혜"와 "은혜"가 같은 사람으로 인식되는 규칙). 두 구현이 어긋나지 않게
 * test/calendar-name-match-parity.test.mjs 가 같은 입력으로 둘을 비교한다.
 */

const HANGUL_ONLY_RE = /^[가-힣]+$/;
const CALENDAR_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MIN_NAME_LENGTH = 2;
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

function isHangulGivenNamePair(a, b) {
  if (!HANGUL_ONLY_RE.test(a) || !HANGUL_ONLY_RE.test(b)) return false;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  return shorter.length === 2 && longer.length >= 3 && longer.length <= 4 && longer.endsWith(shorter);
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
      if (candidate === token) return true;
      if (isHangulGivenNamePair(candidate, token)) return true;
    }
  }
  return false;
}

/** 입력 이름이 조회에 쓸 만큼 구체적인가 (한 글자·빈 값으로 명단을 더듬는 것을 막는다). */
function isLookupableName(value) {
  const name = String(value || '').trim();
  return name.length <= MAX_NAME_LENGTH && normalizeName(name).length >= MIN_NAME_LENGTH;
}

/**
 * calendars: [{ id, title, participants: [] }]. 이름과 맞는 캘린더만 {id, title} 로 돌려준다.
 */
function matchCalendarsByName(calendars, { name = '', email = '' } = {}) {
  if (!isLookupableName(name) && !String(email || '').trim()) return [];
  return (Array.isArray(calendars) ? calendars : [])
    .filter(calendar => (calendar.participants || []).some(participant => (
      doesPersonMatchParticipant({ name, email }, participant)
    )))
    .map(calendar => ({ id: calendar.id, title: calendar.title }));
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
    resetCache() { cache = null; }
  };
}

module.exports = {
  MIN_NAME_LENGTH,
  MAX_NAME_LENGTH,
  doesPersonMatchParticipant,
  isLookupableName,
  matchCalendarsByName,
  summarizeCalendarDoc,
  createCalendarNameMatcher
};
