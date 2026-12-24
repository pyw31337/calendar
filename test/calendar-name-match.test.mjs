import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { doesUserMatchParticipant } from '../src/core/calendar-access-resolver.js';

const require = createRequire(import.meta.url);
const server = require('../functions/calendar-name-match.js');
const { createUserRegistrationFunctions } = require('../functions/user-registration.js');

const CW = { id: 'cw', title: '모아엘가', participants: [{ id: 'p1', name: '박영우' }, { id: 'p2', name: '송은혜' }, { id: 'p3', name: '김만식' }] };
const JHAIR = { id: 'jhair', title: '제이헤어', participants: [{ id: 'q1', name: '이정희' }, { id: 'q2', name: '박영우' }] };
const KKOT = { id: 'kkot', title: '꽃잎반', participants: [{ id: 'r1', name: '김꽃잎' }, { id: 'r2', name: '삭제됨', deletedAt: 1 }] };
const FAMILY = { id: 'fam', title: '가족', participants: [{ id: 'f1', name: '김유리' }, { id: 'f2', name: '김서준' }] };
const CALENDARS = [CW, JHAIR, KKOT, FAMILY];

test('server and client name matching agree on every case', () => {
  const people = ['송은혜', '은혜', '송 은혜', '박영우', '영우', '박영우(제이헤어)', '김', '', '  ', 'eunhye', '삭제됨', '이정희', '정희', '꽃잎', '김꽃잎'];
  const participants = [...CW.participants, ...JHAIR.participants, ...KKOT.participants,
    { name: 'Eunhye Song', shortName: 'eunhye' }, { name: '홍길동', email: 'Hong@Example.com' }];
  for (const person of people) {
    for (const participant of participants) {
      assert.equal(
        server.doesPersonMatchParticipant({ name: person }, participant),
        doesUserMatchParticipant({ userName: person }, participant),
        `${JSON.stringify(person)} vs ${JSON.stringify(participant)}`
      );
    }
  }
  assert.equal(
    server.doesPersonMatchParticipant({ name: 'x', email: 'hong@example.com' }, participants.at(-1)),
    doesUserMatchParticipant({ userName: 'x', userEmail: 'hong@example.com' }, participants.at(-1))
  );
});

test('full name "송은혜" resolves to the 모아엘가 calendar only; a two-letter given name does not', () => {
  for (const name of ['송은혜', '송 은혜']) {
    assert.deepEqual(server.matchCalendarsByName(CALENDARS, { name }), [{ id: 'cw', title: '모아엘가' }], name);
  }
  for (const name of ['은혜', '영우', '정희', '꽃잎']) {
    assert.deepEqual(server.matchCalendarsByName(CALENDARS, { name }), [], name);
  }
});

test('two-letter given names cannot open someone else\'s family calendar (유리 vs 김유리)', () => {
  assert.deepEqual(server.matchCalendarsByName([FAMILY], { name: '유리' }), []);
  assert.deepEqual(server.matchCalendarsByName([FAMILY], { name: '서준' }), []);
  assert.deepEqual(server.matchCalendarsByName([FAMILY], { name: '김유리' }), [{ id: 'fam', title: '가족' }]);
  assert.equal(server.doesPersonMatchParticipant({ name: '유리' }, FAMILY.participants[0]), false);
  assert.equal(doesUserMatchParticipant({ userName: '유리' }, FAMILY.participants[0]), false);
});

test('a duplicate name in several calendars is held, not auto-assigned', () => {
  assert.deepEqual(server.matchCalendarsByName(CALENDARS, { name: '박영우' }), []);
  const held = server.resolveCalendarAssignment(CALENDARS, { name: '박영우' });
  assert.equal(held.held, true);
  assert.equal(held.reason, 'duplicate-name');
});

test('stage names, one-letter names, blanks and removed participants match nothing', () => {
  for (const name of ['홍길동', '김', '', '   ', '삭제됨', '관리자']) {
    assert.deepEqual(server.matchCalendarsByName(CALENDARS, { name }), [], JSON.stringify(name));
  }
});

test('calendar summaries skip test calendars, bad ids and calendars without participants', () => {
  assert.equal(server.summarizeCalendarDoc('cal_test_x', { calendar: { id: 'test_x', title: 't', participants: [{ name: '가나' }] } }), null);
  assert.equal(server.summarizeCalendarDoc('cal_stress_1', { calendar: { id: 'stress_1', title: 't', participants: [{ name: '가나' }] } }), null);
  assert.equal(server.summarizeCalendarDoc('cal_a', { calendar: { id: 'a', title: 't', participants: [] } }), null);
  assert.equal(server.summarizeCalendarDoc('cal_a', {}), null);
  assert.deepEqual(server.summarizeCalendarDoc('cal_cw', { calendar: { id: 'cw', title: '모아엘가', participants: [{ name: '송은혜' }] } }),
    { id: 'cw', docId: 'cal_cw', title: '모아엘가', participants: [{ name: '송은혜' }] });
});

test('the matcher caches calendar reads between keystrokes', async () => {
  let reads = 0;
  let clock = 0;
  const getFirestore = () => ({
    collection: () => ({
      get: async () => {
        reads += 1;
        return { forEach: fn => CALENDARS.forEach(c => fn({ id: `cal_${c.id}`, data: () => ({ calendar: c }) })) };
      }
    })
  });
  const matcher = server.createCalendarNameMatcher({ getFirestore, now: () => clock, ttlMs: 60000 });
  await matcher.match({ name: '송은혜' });
  await matcher.match({ name: '은혜' });
  assert.equal(reads, 1);
  clock = 61000;
  await matcher.match({ name: '은혜' });
  assert.equal(reads, 2);
});

// ---- 서버 함수: 가입 트리거와 이름 조회 ----

function fakeFirestore() {
  const docs = new Map();
  const ref = (col, id) => ({
    col, id, key: `${col}/${id}`,
    set: async value => { docs.set(`${col}/${id}`, { ...(docs.get(`${col}/${id}`) || {}), ...value }); }
  });
  const db = {
    docs,
    collection(col) {
      return {
        doc: id => ref(col, id),
        get: async () => ({
          forEach: fn => CALENDARS.forEach(c => fn({ id: `cal_${c.id}`, data: () => ({ calendar: c }) }))
        })
      };
    },
    async runTransaction(fn) {
      const tx = {
        get: async r => ({ exists: docs.has(r.key), data: () => docs.get(r.key) }),
        create: (r, value) => { docs.set(r.key, { ...value }); },
        set: (r, value) => { docs.set(r.key, { ...(docs.get(r.key) || {}), ...value }); }
      };
      return fn(tx);
    }
  };
  return db;
}

function buildFunctions(db, { getUser } = {}) {
  const sentMails = [];
  let triggerHandler = null;
  const seoulTriggerFunctions = () => ({ runWith: () => ({ auth: { user: () => ({ onCreate: fn => { triggerHandler = fn; return fn; } }) } }) });
  const seoulFunctions = () => ({ runWith: () => ({ https: { onRequest: fn => fn } }), https: { onRequest: fn => fn } });
  const fns = createUserRegistrationFunctions({
    seoulFunctions, seoulTriggerFunctions,
    getAuth: () => ({ getUser: getUser || (async () => ({})) }),
    getFirestore: () => db,
    RESEND_API_KEY: { value: () => '' }, MEDIA_BRIEF_FROM: { value: () => '' }, NAVER_SMTP_APP_PASSWORD: { value: () => '' },
    MEDIA_BRIEF_RECIPIENT: 'admin@example.com', NAVER_SMTP_ACCOUNT: '',
    isEmailDeliveryConfigured: () => true, isNaverSmtpConfigured: () => false,
    sendResendMail: async mail => { sentMails.push(mail); return 'mail-id'; }, sendNaverSmtpMail: async () => '', escapeHtml: String,
    setAdminCorsHeaders: res => res.set('cors', '*'),
    checkAdminAuthRateLimit: async () => ({}), recordAdminAuthResult: async () => {}, getStoredAdminPasswordHash: async () => '', sha256Hex: String
  });
  return { fns, trigger: () => triggerHandler, sentMails };
}

const newUser = overrides => ({ uid: 'u1', email: 'someone@example.com', displayName: '송은혜', providerData: [{ providerId: 'password' }], ...overrides });

test('a sign-up whose full name matches a participant is activated and assigned only that calendar', async () => {
  const db = fakeFirestore();
  const { trigger } = buildFunctions(db);
  await trigger()(newUser({ displayName: '송은혜' }));
  assert.equal(db.docs.get('accountAccess/u1').active, true);
  assert.equal(db.docs.get('accountAccess/u1').reason, undefined);
  assert.equal(db.docs.get('accountAccess/u1').calendarDocIds.length, 1);
  assert.equal(db.docs.get('accountAccess/u1').calendarDocIds[0], 'cal_cw');
  assert.deepEqual(db.docs.get('userRegistrations/u1').matchedCalendars, ['모아엘가']);
});

test('a sign-up with only a two-letter given name is activated but gets no calendar (admin assignment)', async () => {
  const db = fakeFirestore();
  const { trigger } = buildFunctions(db);
  await trigger()(newUser({ uid: 'u4', displayName: '유리' }));
  assert.equal(db.docs.get('accountAccess/u4').active, true);
  assert.deepEqual(db.docs.get('accountAccess/u4').calendarDocIds, []);
  assert.deepEqual(db.docs.get('userRegistrations/u4').matchedCalendars, []);
  await trigger()(newUser({ uid: 'u5', displayName: '김유리' }));
  assert.deepEqual(db.docs.get('accountAccess/u5').calendarDocIds, ['cal_fam']);
});

test('a sign-up whose name matches nobody is active (no approval) but gets no calendar', async () => {
  const db = fakeFirestore();
  const { trigger } = buildFunctions(db);
  await trigger()(newUser({ uid: 'u2', displayName: '아무개' }));
  assert.equal(db.docs.get('accountAccess/u2').active, true);
  assert.deepEqual(db.docs.get('accountAccess/u2').calendarDocIds, []);
});

test('administrator accounts are active even though no participant matches', async () => {
  const db = fakeFirestore();
  const { trigger } = buildFunctions(db);
  await trigger()(newUser({ uid: 'a1', email: 'ADMIN@example.com', displayName: '' }));
  assert.equal(db.docs.get('accountAccess/a1').active, true);
  assert.deepEqual(db.docs.get('accountAccess/a1').calendarDocIds, []);
  assert.equal(db.docs.get('accountAccess/a1').fullAccess, true);
  await trigger()(newUser({ uid: 'a2', email: 'pyw31337@gmail.com', displayName: '' }));
  assert.equal(db.docs.get('accountAccess/a2').active, true);
});

test('if the participant lookup fails the account gets no calendar until an administrator assigns one', async () => {
  const db = fakeFirestore();
  const baseCollection = db.collection.bind(db);
  db.collection = col => ({ ...baseCollection(col), get: async () => { throw new Error('boom'); } });
  const { trigger } = buildFunctions(db);
  await trigger()(newUser({ uid: 'u3' }));
  assert.equal(db.docs.get('accountAccess/u3').active, true);
  assert.deepEqual(db.docs.get('accountAccess/u3').calendarDocIds, []);
});

function fakeRes() {
  const res = { statusCode: 0, body: undefined, headers: {} };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.status = code => { res.statusCode = code; return res; };
  res.json = body => { res.body = body; return res; };
  res.send = body => { res.body = body; return res; };
  return res;
}

test('the lookup endpoint returns only calendar titles, never ids or participant names', async () => {
  const { fns } = buildFunctions(fakeFirestore());
  const res = fakeRes();
  await fns.lookupCalendarsByName({ method: 'POST', ip: '1.1.1.1', body: { name: '송은혜' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, matches: [{ title: '모아엘가' }] });
  assert.ok(!JSON.stringify(res.body).includes('송은혜'));
  assert.ok(!JSON.stringify(res.body).includes('"cw"'));
});

test('the lookup endpoint refuses short names (two letters included) without reading calendars and answers no match for strangers', async () => {
  const { fns } = buildFunctions(fakeFirestore());
  for (const shortName of ['김', '유리', '은혜']) {
    const short = fakeRes();
    await fns.lookupCalendarsByName({ method: 'POST', ip: '2.2.2.2', body: { name: shortName } }, short);
    assert.deepEqual(short.body, { ok: true, matches: [], tooShort: true }, shortName);
  }
  const stranger = fakeRes();
  await fns.lookupCalendarsByName({ method: 'POST', ip: '2.2.2.2', body: { name: '아무개' } }, stranger);
  assert.deepEqual(stranger.body, { ok: true, matches: [] });
  const bad = fakeRes();
  await fns.lookupCalendarsByName({ method: 'GET', ip: '2.2.2.2', body: {} }, bad);
  assert.equal(bad.statusCode, 405);
});

test('the lookup endpoint rate-limits one IP', async () => {
  const { fns } = buildFunctions(fakeFirestore());
  let last;
  for (let i = 0; i < 61; i += 1) {
    last = fakeRes();
    await fns.lookupCalendarsByName({ method: 'POST', ip: '3.3.3.3', body: { name: '송은혜' } }, last);
  }
  assert.equal(last.statusCode, 429);
  const other = fakeRes();
  await fns.lookupCalendarsByName({ method: 'POST', ip: '4.4.4.4', body: { name: '송은혜' } }, other);
  assert.equal(other.statusCode, 200);
});

test('the trigger waits for a late profile name on password sign-ups', async () => {
  const db = fakeFirestore();
  let calls = 0;
  const { trigger } = buildFunctions(db, {
    getUser: async () => { calls += 1; return { ...newUser({ uid: 'u9' }), displayName: calls >= 2 ? '송은혜' : '' }; }
  });
  const originalSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = fn => originalSetTimeout(fn, 0);
  try {
    await trigger()(newUser({ uid: 'u9', displayName: '' }));
  } finally {
    globalThis.setTimeout = originalSetTimeout;
  }
  assert.equal(db.docs.get('accountAccess/u9').displayName, '송은혜');
  assert.equal(db.docs.get('accountAccess/u9').active, true);
  assert.deepEqual(db.docs.get('accountAccess/u9').calendarDocIds, ['cal_cw']);
});

test('email match resolves a duplicate name to only that calendar', () => {
  const calendars = [
    { id: 'a', title: 'A', participants: [{ id: 'p1', name: '박영우', email: 'a@example.com' }] },
    { id: 'b', title: 'B', participants: [{ id: 'p2', name: '박영우', email: 'b@example.com' }] }
  ];
  assert.deepEqual(server.matchCalendarsByName(calendars, { name: '박영우', email: 'b@example.com' }), [{ id: 'b', title: 'B' }]);
  assert.deepEqual(server.matchCalendarsByName(calendars, { name: '박영우', email: 'c@example.com' }), []);
});

test('unassigned sign-up mails the admin [배정 필요] and a waiting notice to the registrant', async () => {
  const db = fakeFirestore();
  const { trigger, sentMails } = buildFunctions(db);
  await trigger()(newUser({ uid: 'u7', email: 'wait@example.com', displayName: '아무개' }));
  assert.ok(sentMails.some(mail => mail.subject.includes('[배정 필요]')));
  assert.ok(sentMails.some(mail => mail.to === 'wait@example.com' && mail.subject.includes('배정 대기')));
});

test('duplicate-name sign-up is held with no calendar and notified', async () => {
  const db = fakeFirestore();
  const { trigger, sentMails } = buildFunctions(db);
  await trigger()(newUser({ uid: 'u8', email: 'dup@example.com', displayName: '박영우' }));
  assert.deepEqual(db.docs.get('accountAccess/u8').calendarDocIds, []);
  assert.ok(sentMails.some(mail => mail.subject.includes('[배정 필요]') && mail.text.includes('자동 배정을 보류')));
  assert.ok(sentMails.some(mail => mail.to === 'dup@example.com' && mail.subject.includes('배정 대기')));
});
