# Culture Flow 링크와 미해결 큐

## 생성

- scripts/sync-culture-performances.mjs는 투영 데이터를 만들 때 각 일정에 cultureUrl을 추가한다.
  기존 예매·원천 주소는 link에 그대로 둔다.
- cultureUrl은 공용 SDK의 LetsEntity.url('culture_item', id)와 같은
  https://pyw31337.github.io/culture/#p={encodeURIComponent(id)} 형식이다.
- 일정 ID가 Culture Flow의 performances.json(원본 ID 또는 aliasIds)이나
  performance-page-index.json에 있을 때만 링크를 넣는다. 연결되지 않으면 기존 링크를 제거한다.
- node scripts/generate-culture-ledger.mjs는 현재 투영 데이터의 링크와 data/missing-queue.json을
  갱신한다. 입력 데이터를 불러오지 못하면 아무 파일도 쓰지 않는다.
- 큐는 culture-performances.json 기준이며, 한국 시간으로 전날까지 끝난 일정은 제외한다.
  종료일이 오늘이면 아직 진행 중인 일정으로 본다.
- 분류: ID가 잘못되면 invalid, 같은 정규화 제목의 Culture Flow 후보가 2개 이상이면 ambiguous,
  후보가 1개이거나 이전에 Culture Flow 링크가 있었으면 stale, 그 외에는 not_found.
- 같은 정규화 제목의 일정은 하나의 큐 항목으로 묶고 count와 ext.events에 각 일정을 보존한다.
- 자동 생성된 항목은 해결되거나 종료되면 다음 실행에서 제거한다. 다른 출처의 큐 항목은 보존한다.

## 큐 ID

id = sha1(UTF-8 문자열 "service|kind|normalizedName")의 16진수 앞 12자리.
service는 calendar, 투영 일정의 kind는 culture_item이다.
normalizedName은 이름에 Unicode NFKC 정규화를 적용하고, 소문자로 바꾸고, 앞뒤 공백을 제거한 뒤,
연속된 공백 문자를 일반 공백 하나로 바꾼 값이다. lets 허브의 norm_name과 같은 규칙이다.
구현: scripts/missing-queue.mjs의 normalizeQueueName, missingQueueId.

status는 open, resolved, ambiguous, rejected 중 하나이며 새 항목은 open이다(모호한 항목은 ambiguous).
reason은 not_found, ambiguous, stale, invalid 중 하나다.
표준 필드와 id, status, candidates 이외의 항목 필드는 ext 객체 안에만 넣는다.

## 일정

.github/workflows/culture-sync-daily.yml
- 매일 02:00 KST: 링크와 큐만 갱신 (허브 수집 03:00 KST 이전)
- 매일 04:43, 18:43 KST 및 수동 실행: 기존 전체 동기화 후 링크와 큐 갱신
- 변경된 파일이 있을 때만 커밋한다. 기존 큐 항목의 내용이 같으면 last_seen도 유지한다.
