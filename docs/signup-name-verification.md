# 가입 이름 확인과 캘린더 배정

## 동작 (정책: 승인 없이 가입, 캘린더는 이름으로 배정)

1. 가입 화면은 이름을 필수로 받는다. 입력하는 동안 `lookupCalendarsByName`(로그인 전 호출 가능, 캘린더 **제목**만 반환,
   IP당 10분 60회)으로 참여자 명단과 대조해, 정규화한 **전체 이름이 정확히 같고 3자 이상**이면 이름칸 오른쪽에
   캘린더 칩(모아엘가·제이헤어 …)을 보여준다. 맞지 않으면 "이 이름으로 배정된 캘린더가 없습니다.
   가입하면 관리자가 확인 후 캘린더를 배정합니다." 안내를 회색으로 보여준다. (가입 자체는 막지 않는다.)
   두 글자 이하 이름("유리" 같은 이름만 입력)은 서버에 조회하지 않고 자동 배정하지 않는다 →
   관리자 배정 대기. 예전처럼 "이름 두 글자 = 3~4자 성명의 끝부분"으로 보던 부분 매칭은 제거했다.
2. 가입 즉시 `accountAccess/{uid}.active = true` (승인 불필요). Auth onCreate 트리거(`onRegisteredAccountCreate`)가
   이름이 맞는 캘린더의 문서 ID를 `accountAccess/{uid}.calendarDocIds` (예: `["cal_cw"]`)에 기록한다.
3. 이름이 어느 참여자와도 안 맞거나 두 글자 이하이면 `calendarDocIds = []` → **어느 캘린더도 열 수 없다.** 사용자에게는
   "이용할 수 있는 캘린더가 아직 없습니다" 화면(다시 확인 / 다른 계정으로 로그인)이 나오고,
   관리자(MEDIA_BRIEF_RECIPIENT)에게 제목 `[배정 필요] 렛츠 캘린더 신규 가입` 메일이 간다.
4. 접근 제한은 화면이 아니라 보안 규칙이다: `firestore.rules`의 `isCalendarDoc`, `storage.rules`의 `isCalendarId`가
   `calendarDocIds`에 없는 캘린더를 거부한다. 캘린더 배정이 없는 계정은 전역 공유 경로
   (`memePool`·`sharedFiles`·`linkPreviews`·`weatherCache`·`appConfig/*Stats`와 `sharedFiles/`·`memePool/` Storage)도
   쓸 수 없다(`hasAnyCalendarAccess()`). `imageShares`는 그 문서의 `calendarId`에 배정된 경우만 읽고 쓴다.
   `hairShops`는 렛츠캘린더 기능이 아닌 옛 프로젝트 레거시라 관리자(`isAdmin()`)만 쓰고, `memePool/` Storage
   업로드·삭제도 관리자만 할 수 있다.
5. **`calendarDocIds` 필드가 없는 계정(기존 가입자·관리자)은 예전처럼 전체 접근**이다.
6. 일부 캘린더만 배정된 사용자가 배정되지 않은 캘린더 주소(`?id=cw` 등)로 들어오면 앱 셸 대신
   "이 캘린더는 열 수 없습니다" 안내 화면에서 배정된 캘린더로 이동하게 한다. 캘린더 선택기·사이드 메뉴의
   "캘린더 선택"도 배정된 캘린더만 보여준다.
7. 레거시 전체 접근 계정(관리자 제외)은 회원 목록의 체크박스가 전부 체크되어 보이고, 해제한 캘린더만
   차단된다. 관리자 판정은 서버가 내려주는 `isAdmin`(관리자 이메일 2개: pyw213@naver.com, pyw31337@gmail.com)이다.

## 관리자가 배정하는 법

- 관리자 > 회원 탭 > "캘린더 배정" 열에서 `배정 필요 (접속 불가)`를 펼쳐 캘린더를 체크 → `배정 저장`
  (`adminSetAccountCalendars`). 사용자는 "다시 확인"을 누르면 바로 들어온다.
- 대안(콘솔): Firebase 콘솔 > Firestore > `accountAccess/{uid}` > `calendarDocIds` 를 문자열 배열로 수정 (`cal_` + 캘린더 ID).

## 배포 순서 (중요)

Cloud Function 과 규칙을 **함께** 배포한다: Actions > "Deploy Firebase backend (manual)" > `functions,firestore:rules,storage`.
규칙만 먼저 나가면 새 가입자가 필드 없이 만들어져 전체 접근이 된다.

## 테스트

- `functions/test/rules-calendar-assignment.emulator.test.js` (에뮬레이터: 기존/배정/빈 목록, 쓰기·자기 수정 차단,
  전역 공유 경로·imageShares·hairShops·관리자·스토리지 제한)
- `test/calendar-name-match.test.mjs`, `test/calendar-access-resolver.test.mjs`, `test/app-auth.test.mjs`

> 하드 규칙(2026-12-24): 배정 정보가 없는 계정은 아무 캘린더도 볼 수 없고, 전체 열람은 `fullAccess === true` 인 경우만 허용한다. 중복 이름은 자동 배정을 보류한다. 데이터 채우기와 운영 절차는 [calendar-assignment-runbook.md](calendar-assignment-runbook.md) 참조.
