import test from 'node:test';
import assert from 'node:assert/strict';

const resolver = await import('../src/core/calendar-access-resolver.js');

function fakeDb(recordsById) {
  return {
    collection(name) {
      assert.equal(name, 'calendars');
      return {
        doc(docId) {
          return {
            async get() {
              const id = docId.replace(/^cal_/, '');
              const cal = recordsById[id];
              return cal ? { exists: true, data: () => ({ calendar: cal }) } : { exists: false };
            }
          };
        }
      };
    }
  };
}

test('resolveCalendarLanding auto-selects single calendar matching user displayName', async () => {
  const db = fakeDb({
    kkot: {
      id: 'kkot',
      title: '꽃잎반 캘린더',
      participants: [{ id: 'p1', name: '김철수' }]
    },
    cw: {
      id: 'cw',
      title: '모아엘가 캘린더',
      participants: [{ id: 'p2', name: '이영희' }]
    },
    jhair: {
      id: 'jhair',
      title: '제이헤어',
      participants: [
        { id: 'p3', name: '박영우' },
        { id: 'p4', name: '김철수', deletedAt: 1700000000000 }
      ]
    }
  });
  const result = await resolver.resolveCalendarLanding({
    user: { displayName: '김철수', email: 'cs@example.com' },
    db,
    calendarIds: ['kkot', 'cw', 'jhair'],
    calendarDocIds: ['cal_kkot', 'cal_cw', 'cal_jhair'],
    lastActiveCalId: 'jhair'
  });
  assert.equal(result.autoSelectCalId, 'kkot');
  assert.equal(result.autoParticipantId, 'p1');
  assert.equal(result.matched.length, 1);
});

test('resolveCalendarLanding matches exact full names and parenthetical Google profile names only', () => {
  assert.equal(
    resolver.doesUserMatchParticipant({ userName: '박영우' }, { id: 'p1', name: '박영우' }),
    true
  );
  assert.equal(
    resolver.doesUserMatchParticipant({ userName: '박영우 (가족)' }, { id: 'p1', name: '박영우' }),
    true
  );
  // 보안: 두 글자 부분 이름(성 제외)이나 한 글자로는 같은 사람으로 보지 않는다.
  assert.equal(
    resolver.doesUserMatchParticipant({ userName: '영우' }, { id: 'p1', name: '박영우' }),
    false
  );
  assert.equal(
    resolver.doesUserMatchParticipant({ userName: '유리' }, { id: 'p2', name: '김유리' }),
    false
  );
  assert.equal(
    resolver.doesUserMatchParticipant({ userName: '우' }, { id: 'p1', name: '박영우' }),
    false
  );
  // 이메일이 정확히 같으면 이름과 무관하게 같은 사람으로 본다.
  assert.equal(
    resolver.doesUserMatchParticipant({ userName: '유리', userEmail: 'YURI@example.com' }, { id: 'p2', name: '김유리', email: 'yuri@example.com' }),
    true
  );
});

test('calendar assignment filters which calendars an account may open', () => {
  assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], undefined), []);
  assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], null), []);
  assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], [], true), ['kkot', 'cw', 'jhair']);
  assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], ['cal_cw']), ['cw']);
  assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], []), []);
  assert.equal(resolver.isCalendarAllowedForAccount('cw', ['cal_cw']), true);
  assert.equal(resolver.isCalendarAllowedForAccount('cb', ['cal_cw']), false);
  assert.equal(resolver.isCalendarAllowedForAccount('cw', undefined), false);
  assert.equal(resolver.isCalendarAllowedForAccount('cw', [], true), true);
  assert.equal(resolver.isCalendarAllowedForAccount('cw', ['cal_cw'], false), true);
});

test('resolveCalendarLanding hides calendars that are not assigned to the account', async () => {
  resolver.__resetCalendarResolverForTests();
  const db = fakeDb({
    kkot: { id: 'kkot', title: '꽃잎반 캘린더', participants: [{ id: 'p1', name: '김유리' }] },
    cw: { id: 'cw', title: '모아엘가 캘린더', participants: [{ id: 'p2', name: '김유리' }] },
    jhair: { id: 'jhair', title: '제이헤어', participants: [{ id: 'p3', name: '김유리' }] }
  });
  const restricted = await resolver.resolveCalendarLanding({
    user: { displayName: '김유리' },
    db,
    calendarIds: ['kkot', 'cw', 'jhair'],
    calendarDocIds: ['cal_cw']
  });
  assert.deepEqual(restricted.all.map(c => c.id), ['cw']);
  assert.deepEqual(restricted.matched.map(c => c.id), ['cw']);
  assert.equal(restricted.autoSelectCalId, 'cw');

  const none = await resolver.resolveCalendarLanding({
    user: { displayName: '김유리' },
    db,
    calendarIds: ['kkot', 'cw', 'jhair'],
    calendarDocIds: []
  });
  assert.deepEqual(none.all, []);
  assert.equal(none.autoSelectCalId, null);

  // 이름이 참여자와 맞지 않아도 배정된 캘린더가 하나뿐이면 바로 그 캘린더로 들어간다.
  const onlyOne = await resolver.resolveCalendarLanding({
    user: { displayName: '아무개' },
    db,
    calendarIds: ['kkot', 'cw', 'jhair'],
    calendarDocIds: ['cal_jhair']
  });
  assert.deepEqual(onlyOne.all.map(c => c.id), ['jhair']);
  assert.equal(onlyOne.matched.length, 0);
  assert.equal(onlyOne.autoSelectCalId, 'jhair');
});

test('resolveCalendarLanding returns chooser state when multiple or zero calendars match', async () => {
  const db = fakeDb({
    kkot: { id: 'kkot', title: '꽃잎반 캘린더', participants: [{ id: 'p1', name: '박영우' }] },
    cw: { id: 'cw', title: '모아엘가 캘린더', participants: [{ id: 'p2', name: '박영우' }] },
    jhair: { id: 'jhair', title: '제이헤어', participants: [{ id: 'p3', name: '김유리' }] }
  });
  const multi = await resolver.resolveCalendarLanding({
    user: { displayName: '박영우' },
    db,
    calendarIds: ['kkot', 'cw', 'jhair'],
    fullAccess: true
  });
  assert.equal(multi.autoSelectCalId, null);
  assert.deepEqual(multi.matched.map(c => c.id), ['kkot', 'cw']);

  const none = await resolver.resolveCalendarLanding({
    user: { displayName: 'Youngwoo Park' },
    db,
    calendarIds: ['kkot', 'cw', 'jhair'],
    fullAccess: true
  });
  assert.equal(none.autoSelectCalId, null);
  assert.equal(none.matched.length, 0);
  assert.equal(none.all.length, 3);
});

test('resolveCanChooseCalendars shows chooser only for fullAccess or multi-calendar members', async () => {
  resolver.__resetCalendarResolverForTests();
  const db = fakeDb({
    kkot: {
      id: 'kkot',
      title: '꽃잎반 캘린더',
      participants: [{ id: 'k1', name: '박영우' }, { id: 'k2', name: '김유리' }, { id: 'k3', name: '유장용' }]
    },
    cw: {
      id: 'cw',
      title: '모아엘가 캘린더',
      participants: [{ id: 'c1', name: '박영우' }, { id: 'c2', name: '김유리' }, { id: 'c3', name: '송은혜' }]
    },
    jhair: {
      id: 'jhair',
      title: '제이헤어',
      participants: [{ id: 'j1', name: '박영우' }, { id: 'j2', name: '김유리' }]
    }
  });
  const calendarIds = ['kkot', 'cw', 'jhair'];

  assert.equal(
    await resolver.resolveCanChooseCalendars({
      user: { uid: 'u-pyw', email: 'pyw213@naver.com', displayName: '' },
      db,
      calendarIds,
      fullAccess: true
    }),
    true
  );
  assert.equal(
    await resolver.resolveCanChooseCalendars({
      user: { uid: 'u-yuri', email: 'yuri@example.com', displayName: '김유리' },
      db,
      calendarIds,
      fullAccess: true
    }),
    true
  );
  assert.equal(
    await resolver.resolveCanChooseCalendars({
      user: { uid: 'u-jy', email: 'jy@example.com', displayName: '유장용' },
      db,
      calendarIds,
      calendarDocIds: ['cal_kkot']
    }),
    false
  );
  assert.equal(
    await resolver.resolveCanChooseCalendars({
      user: { uid: 'u-eh', email: 'eh@example.com', displayName: '송은혜' },
      db,
      calendarIds,
      calendarDocIds: ['cal_cw']
    }),
    false
  );
});
