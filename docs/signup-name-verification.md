# 가입 이름 확인과 캘린더 배정

## 동작 (정책: 승인 없이 가입, 캘린더는 이름으로 배정)

1. 가입 화면은 이름을 필수로 받는다. 입력하는 동안 `lookupCalendarsByName`(로그인 전 호출 가능, 캘린더 **제목**만 반환,
   IP당 10분 60회)으로 참여자 명단과 대조해, 맞으면 이름칸 오른쪽에 캘린더 칩(모아엘가·제이헤어 …)을 보여주고,
   맞지 않으면 작은 빨간 글씨 "실명이 아닌 이름으로는 서비스를 이용할 수 없습니다."를 보여준다. (가입 자체는 막지 않는다.)
2. 가입 즉시 `accountAccess/{uid}.active = true` (승인 불필요). Auth onCreate 트리거(`onRegisteredAccountCreate`)가
   이름이 맞는 캘린더의 문서 ID를 `accountAccess/{uid}.calendarDocIds` (예: `["cal_cw"]`)에 기록한다.
3. 이름이 어느 참여자와도 안 맞으면 `calendarDocIds = []` → **어느 캘린더도 열 수 없다.** 사용자에게는
   "이용할 수 있는 캘린더가 아직 없습니다" 화면(다시 확인 / 다른 계정으로 로그인)이 나오고,
   관리자(MEDIA_BRIEF_RECIPIENT)에게 제목 `[배정 필요] 렛츠 캘린더 신규 가입` 메일이 간다.
4. 접근 제한은 화면이 아니라 보안 규칙이다: `firestore.rules`의 `isCalendarDoc`, `storage.rules`의 `isCalendarId`가
   `calendarDocIds`에 없는 캘린더를 거부한다.
5. **`calendarDocIds` 필드가 없는 계정(기존 가입자·관리자)은 예전처럼 전체 접근**이다.

## 관리자가 배정하는 법

- 관리자 > 회원 탭 > "캘린더 배정" 열에서 `배정 필요 (접속 불가)`를 펼쳐 캘린더를 체크 → `배정 저장`
  (`adminSetAccountCalendars`). 사용자는 "다시 확인"을 누르면 바로 들어온다.
- 대안(콘솔): Firebase 콘솔 > Firestore > `accountAccess/{uid}` > `calendarDocIds` 를 문자열 배열로 수정 (`cal_` + 캘린더 ID).

## 배포 순서 (중요)

Cloud Function 과 규칙을 **함께** 배포한다: Actions > "Deploy Firebase backend (manual)" > `functions,firestore:rules,storage`.
규칙만 먼저 나가면 새 가입자가 필드 없이 만들어져 전체 접근이 된다.

## 테스트

- `functions/test/rules-calendar-assignment.emulator.test.js` (에뮬레이터: 기존/배정/빈 목록, 쓰기·자기 수정 차단, 스토리지)
- `test/calendar-name-match.test.mjs`, `test/app-auth.test.mjs`
