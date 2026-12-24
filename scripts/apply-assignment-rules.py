import pathlib, sys
root = pathlib.Path('.')
def edit(path, pairs):
    p = root / path
    s = p.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'NOT FOUND in {path}: {old[:140]!r}')
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8')
    print('edited', path)
if (root/'docs/calendar-assignment-runbook.md').exists():
    print('already applied'); sys.exit(0)
# --- resolver tests ---
edit('test/calendar-access-resolver.test.mjs', [
    ("assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], undefined), ['kkot', 'cw', 'jhair']);",
     "assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], undefined), []);"),
    ("assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], null), ['kkot', 'cw', 'jhair']);",
     "assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], null), []);\n  assert.deepEqual(resolver.filterAllowedCalendarIds(['kkot', 'cw', 'jhair'], [], true), ['kkot', 'cw', 'jhair']);"),
    ("assert.equal(resolver.isCalendarAllowedForAccount('cw', undefined), true);",
     "assert.equal(resolver.isCalendarAllowedForAccount('cw', undefined), false);\n  assert.equal(resolver.isCalendarAllowedForAccount('cw', [], true), true);\n  assert.equal(resolver.isCalendarAllowedForAccount('cw', ['cal_cw'], false), true);"),
    ("    calendarIds: ['kkot', 'cw', 'jhair'],\n    lastActiveCalId: 'jhair'",
     "    calendarIds: ['kkot', 'cw', 'jhair'],\n    calendarDocIds: ['cal_kkot', 'cal_cw', 'cal_jhair'],\n    lastActiveCalId: 'jhair'"),
    ("    calendarIds: ['kkot', 'cw', 'jhair']\n  });",
     "    calendarIds: ['kkot', 'cw', 'jhair'],\n    fullAccess: true\n  });"),
    ("test('resolveCanChooseCalendars shows chooser only for admins or multi-calendar members'",
     "test('resolveCanChooseCalendars shows chooser only for fullAccess or multi-calendar members'"),
    ("      user: { uid: 'u-pyw', email: 'pyw213@naver.com', displayName: '' },\n      db,\n      calendarIds",
     "      user: { uid: 'u-pyw', email: 'pyw213@naver.com', displayName: '' },\n      db,\n      calendarIds,\n      fullAccess: true"),
    ("      user: { uid: 'u-yuri', email: 'yuri@example.com', displayName: '김유리' },\n      db,\n      calendarIds",
     "      user: { uid: 'u-yuri', email: 'yuri@example.com', displayName: '김유리' },\n      db,\n      calendarIds,\n      fullAccess: true"),
    ("      user: { uid: 'u-jy', email: 'jy@example.com', displayName: '유장용' },\n      db,\n      calendarIds",
     "      user: { uid: 'u-jy', email: 'jy@example.com', displayName: '유장용' },\n      db,\n      calendarIds,\n      calendarDocIds: ['cal_kkot']"),
    ("      user: { uid: 'u-eh', email: 'eh@example.com', displayName: '송은혜' },\n      db,\n      calendarIds",
     "      user: { uid: 'u-eh', email: 'eh@example.com', displayName: '송은혜' },\n      db,\n      calendarIds,\n      calendarDocIds: ['cal_cw']"),
])
# --- name-match / registration tests ---
edit('test/calendar-name-match.test.mjs', [
    ("test('a name that appears in several calendars matches all of them', () => {",
     "test('a duplicate name in several calendars is held, not auto-assigned', () => {"),
    ("""  assert.deepEqual(
    server.matchCalendarsByName(CALENDARS, { name: '박영우' }).map(item => item.title),
    ['가족', '모아엘가', '꽃잎반']
  );""",
     """  assert.deepEqual(server.matchCalendarsByName(CALENDARS, { name: '박영우' }), []);
  const held = server.resolveCalendarAssignment(CALENDARS, { name: '박영우' });
  assert.equal(held.held, true);
  assert.equal(held.reason, 'duplicate-name');"""),
    ("  const seoulFunctions = () => ({ https: { onRequest: fn => fn } });",
     "  const seoulFunctions = () => ({ runWith: () => ({ https: { onRequest: fn => fn } }), https: { onRequest: fn => fn } });"),
    ("    isEmailDeliveryConfigured: () => false, isNaverSmtpConfigured: () => false,",
     "    isEmailDeliveryConfigured: () => true, isNaverSmtpConfigured: () => false,"),
    ("    sendResendMail: async () => '', sendNaverSmtpMail: async () => '', escapeHtml: String,",
     "    sendResendMail: async mail => { sentMails.push(mail); return 'mail-id'; }, sendNaverSmtpMail: async () => '', escapeHtml: String,"),
    ("function buildFunctions(db, { getUser } = {}) {",
     "function buildFunctions(db, { getUser } = {}) {\n  const sentMails = [];"),
    ("  return { fns, trigger: () => triggerHandler };",
     "  return { fns, trigger: () => triggerHandler, sentMails };") ,
    ("  assert.equal('calendarDocIds' in db.docs.get('accountAccess/a1'), false);",
     "  assert.deepEqual(db.docs.get('accountAccess/a1').calendarDocIds, []);\n  assert.equal(db.docs.get('accountAccess/a1').fullAccess, true);"),
])
with open(root/'test/calendar-name-match.test.mjs', 'a', encoding='utf-8') as f:
    f.write('''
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
''')
# --- rules emulator tests ---
edit('functions/test/rules-calendar-assignment.emulator.test.js', [
    ("// account can open. No field = legacy account with full access; [] = no calendar at all.",
     "// account can open. Hard rule: fullAccess=true only for full access; no field or [] = no calendar."),
    ("const LEGACY = 'assign-legacy';", "const LEGACY = 'assign-legacy';\nconst FULL = 'assign-full';"),
    ("  await seed(`accountAccess/${LEGACY}`, { active: { booleanValue: true } });",
     "  await seed(`accountAccess/${LEGACY}`, { active: { booleanValue: true } });\n  await seed(`accountAccess/${FULL}`, { active: { booleanValue: true }, calendarDocIds: list([]), fullAccess: { booleanValue: true } });"),
    ("""test('an account without calendarDocIds keeps full access (legacy and admin accounts)', async () => {
  assert.equal(await read(LEGACY, 'calendars/cal_a'), 200);
  assert.equal(await read(LEGACY, 'calendars/cal_b'), 200);
  assert.equal(await read(LEGACY, 'calendars/cal_b/messages/m1'), 200);
});""",
     """test('an account without assignment info opens no calendar; fullAccess opens all', async () => {
  assert.equal(await read(LEGACY, 'calendars/cal_a'), 403);
  assert.equal(await read(LEGACY, 'calendars/cal_b'), 403);
  assert.equal(await read(LEGACY, 'calendars/cal_b/messages/m1'), 403);
  assert.equal(await read(FULL, 'calendars/cal_a'), 200);
  assert.equal(await read(FULL, 'calendars/cal_b'), 200);
  assert.equal(await read(FULL, 'calendars/cal_b/messages/m1'), 200);
});"""),
    ("    assert.equal(await read(LEGACY, path), 200, `legacy full access should read: ${path}`);",
     "    assert.equal(await read(LEGACY, path), 403, `unassigned should be denied: ${path}`);\n    assert.equal(await read(FULL, path), 200, `fullAccess should read: ${path}`);"),
    ("  assert.equal(await read(LEGACY, 'imageShares/img_calb_old1'), 200);",
     "  assert.equal(await read(LEGACY, 'imageShares/img_calb_old1'), 403);\n  assert.equal(await read(FULL, 'imageShares/img_calb_old1'), 200);"),
    ("  assert.equal(await status(LEGACY, 'a'), 404);",
     "  assert.equal(await status(LEGACY, 'a'), 403);\n  assert.equal(await status(FULL, 'a'), 404);"),
    ("  assert.equal(await status(LEGACY, 'sharedFiles/x.jpg'), 404);",
     "  assert.equal(await status(LEGACY, 'sharedFiles/x.jpg'), 403);\n  assert.equal(await status(FULL, 'sharedFiles/x.jpg'), 404);"),
])
# --- runbook ---
runbook = '''# 캘린더 배정 하드 규칙 런북 (2026-12-24 결정)

## 규칙

- 배정 정보가 없는 계정은 아무 캘린더도 볼 수 없다. 레거시 전체 허용 폴백은 제거됐다.
- 전체 캘린더 열람은 박영우·김유리만 가능하다. `accountAccess/{uid}.fullAccess === true` 인
  명시 필드가 있거나, 배정 목록(`calendarDocIds`)에 포함될 때만 허용한다.
  필드 없음·빈 배열은 거부한다.
- 송은혜는 모아엘가 캘린더(`cal_cw`)만 볼 수 있다.
  `calendarDocIds: ['cal_cw']`, `fullAccess: false` 로 둔다.
- 이름 기반 자동 배정은 유지한다. 단, 같은 이름이 여러 캘린더 또는 여러 참여자와 겹치면
  자동 배정을 보류한다. 참여자 이메일과 가입 이메일이 정확히 같으면 이메일로 판단해
  그 캘린더만 배정한다.
- 미배정 신규 가입: 관리자에게 `[배정 필요]` 메일, 가입자에게 배정 대기 안내 메일을 보낸다.
  관리자가 배정하면 가입자에게 배정된 캘린더 링크 메일을 보낸다.
- 공개 저장소의 관리자 기본 비밀번호 폴백은 제거됐다. 저장된 해시가 없으면
  관리자 비밀번호 로그인은 거부된다.

## 배포 전 데이터 채우기 (기존 사용자가 잠기지 않게)

실데이터 배정값은 저장소만으로 확인할 수 없다. 아래는 운영자가 Firebase 콘솔 또는
Admin SDK로 실데이터를 확인하며 수행해야 하며, 이 문서의 값은 결정된 목표 상태다.

1. `accountAccess` 컬렉션을 전수 조회해 각 계정의 `email`, `displayName`,
   `calendarDocIds`, `fullAccess`, `active` 를 표로 뽑는다.
2. 박영우·김유리 계정에 `fullAccess: true` 를 설정한다. (관리자 계정은 신규 가입 시
   서버가 자동으로 `fullAccess: true`, `calendarDocIds: []` 를 만든다.)
3. 송은혜 계정은 `calendarDocIds: ['cal_cw']`, `fullAccess: false` 로 맞춘다.
   다른 캘린더가 섞여 있으면 제거한다.
4. 그 외 기존 사용자: 실제로 쓰는 캘린더만 `calendarDocIds` 에 남기고
   `fullAccess: false` 를 명시한다. 필드가 없던 계정은 이 단계에서 반드시 채운다.
   채우지 않으면 배포 후 아무 캘린더도 열 수 없다.
5. 이름이 겹치는 계정(중복 이름)은 이메일로 본인을 확인한다. 확인이 안 되면
   양쪽 계정의 배정을 모두 비우고(`calendarDocIds: []`, `fullAccess: false`),
   본인 확인 후 한쪽에만 다시 배정한다.
6. `appConfig/adminAuth.passwordHash` 가 저장돼 있는지 확인한다. 없으면 배포 전에
   관리자 비밀번호의 sha256 해시를 Admin SDK/콘솔로 저장한다. 기본 비밀번호로는
   더 이상 로그인할 수 없다. 해시 값 자체는 저장소·문서·채팅에 남기지 않는다.
7. 위 채우기를 마친 뒤에야 규칙·클라이언트·함수를 배포한다. 배포 후 박영우·김유리
   (전체), 송은혜(모아엘가만), 미배정 테스트 계정(아무것도 안 보임)으로 확인한다.

## 배정 운영 절차

- 관리자 > 회원 목록에서 체크박스로 배정하고 저장하면 가입자에게 링크 메일이 간다.
- `[배정 필요]` 메일을 받으면 이름·이메일을 확인해 배정한다. 중복 이름 보류 메일이면
  위 5번 절차를 따른다.
- 전체 접근이 필요한 사람이 새로 생기면 코드가 아니라 데이터로 `fullAccess: true` 를
  설정하되, 박영우·김유리 외에는 원칙적으로 부여하지 않는다.
'''
(root/'docs/calendar-assignment-runbook.md').write_text(runbook, encoding='utf-8')
# --- signup doc pointer ---
p = root/'docs/signup-name-verification.md'
if p.exists():
    s = p.read_text(encoding='utf-8')
    note = '\n\n> 하드 규칙(2026-12-24): 배정 정보가 없는 계정은 아무 캘린더도 볼 수 없고, 전체 열람은 `fullAccess === true` 인 경우만 허용한다. 중복 이름은 자동 배정을 보류한다. 데이터 채우기와 운영 절차는 [calendar-assignment-runbook.md](calendar-assignment-runbook.md) 참조.\n'
    if 'calendar-assignment-runbook' not in s:
        p.write_text(s.rstrip() + note, encoding='utf-8')
# --- remove one-time workflow and this script ---
for path in ['.github/workflows/apply-assignment-rules.yml', 'scripts/apply-assignment-rules.py']:
    (root/path).unlink(missing_ok=True)
print('done')
