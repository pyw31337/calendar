// 데모 데이터 — 렛츠캘린더 랜딩 페이지의 인터랙티브 데모 전용.
// 실제 사용자 데이터가 아니며, 백엔드(Firestore)에 절대 쓰지 않는다.
// 모든 날짜는 접속한 달 기준으로 계산하므로 시간이 지나도 샘플이 낡아 보이지 않는다
// (auth-gate.js의 SAMPLE_EVENTS와 같은 패턴: 어느 달에나 있는 6/12/19/24일 사용).
// 사진은 Base64 SVG data URI이다. 갤러리의 URL 게이트(isGalleryThumbUrl)는
// data:image/...;base64 또는 http(s)://만 통과하므로, 상대경로 이미지는 쓸 수 없다.
// 계좌번호는 데모에 넣지 않는다(isAccountNumberHidden: true + 빈 문자열).

export const DEMO_PHOTOS = {
  summit: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjRjk3MzE2Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjN0MyRDEyIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjZykiLz48Y2lyY2xlIGN4PSI0MDAiIGN5PSIxMTAiIHI9IjYyIiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIwLjI1Ii8+PHBhdGggZD0iTTAgMzgwIEwxNDAgMjIwIEwyNTAgMzQwIEwzNjAgMjEwIEw1MTIgMzgwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjIyIi8+PHBhdGggZD0iTTAgNDMwIEwxODAgMzAwIEwzMjAgNDIwIEw1MTIgMzMwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjE4Ii8+PHRleHQgeD0iMzYiIHk9IjQ1MiIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iNDQiIGZvbnQtd2VpZ2h0PSI4MDAiIGZpbGw9IiNmZmZmZmYiPuygleyDgeyXkOyEnDwvdGV4dD48dGV4dCB4PSIzNiIgeT0iNDkwIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSIyNCIgZmlsbD0iI2ZmZmZmZiIgb3BhY2l0eT0iMC44NSI+64uo7ZKNIOyCsO2WiSDCtyAx7J287LCoPC90ZXh0Pjwvc3ZnPg==',
  ridge: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjMEVBNUU5Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMUUzQThBIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjZykiLz48Y2lyY2xlIGN4PSI0MDAiIGN5PSIxMTAiIHI9IjYyIiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIwLjI1Ii8+PHBhdGggZD0iTTAgMzgwIEwxNDAgMjIwIEwyNTAgMzQwIEwzNjAgMjEwIEw1MTIgMzgwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjIyIi8+PHBhdGggZD0iTTAgNDMwIEwxODAgMzAwIEwzMjAgNDIwIEw1MTIgMzMwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjE4Ii8+PHRleHQgeD0iMzYiIHk9IjQ1MiIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iNDQiIGZvbnQtd2VpZ2h0PSI4MDAiIGZpbGw9IiNmZmZmZmYiPuuKpeyEoOq4uDwvdGV4dD48dGV4dCB4PSIzNiIgeT0iNDkwIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSIyNCIgZmlsbD0iI2ZmZmZmZiIgb3BhY2l0eT0iMC44NSI+64uo7ZKNIOyCsO2WiSDCtyAx7J287LCoPC90ZXh0Pjwvc3ZnPg==',
  lunch: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjRjU5RTBCIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjOTI0MDBFIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjZykiLz48Y2lyY2xlIGN4PSI0MDAiIGN5PSIxMTAiIHI9IjYyIiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIwLjI1Ii8+PHBhdGggZD0iTTAgMzgwIEwxNDAgMjIwIEwyNTAgMzQwIEwzNjAgMjEwIEw1MTIgMzgwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjIyIi8+PHBhdGggZD0iTTAgNDMwIEwxODAgMzAwIEwzMjAgNDIwIEw1MTIgMzMwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjE4Ii8+PHRleHQgeD0iMzYiIHk9IjQ1MiIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iNDQiIGZvbnQtd2VpZ2h0PSI4MDAiIGZpbGw9IiNmZmZmZmYiPuygkOyLrCDrj4Tsi5zrnb08L3RleHQ+PHRleHQgeD0iMzYiIHk9IjQ5MCIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMjQiIGZpbGw9IiNmZmZmZmYiIG9wYWNpdHk9IjAuODUiPuygleq4sCDrqqjsnoQgwrcgNuydvDwvdGV4dD48L3N2Zz4=',
  group: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjMTBCOTgxIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMDY0RTNCIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjZykiLz48Y2lyY2xlIGN4PSI0MDAiIGN5PSIxMTAiIHI9IjYyIiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIwLjI1Ii8+PHBhdGggZD0iTTAgMzgwIEwxNDAgMjIwIEwyNTAgMzQwIEwzNjAgMjEwIEw1MTIgMzgwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjIyIi8+PHBhdGggZD0iTTAgNDMwIEwxODAgMzAwIEwzMjAgNDIwIEw1MTIgMzMwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjE4Ii8+PHRleHQgeD0iMzYiIHk9IjQ1MiIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iNDQiIGZvbnQtd2VpZ2h0PSI4MDAiIGZpbGw9IiNmZmZmZmYiPuuLqOyytCDsgqzsp4Q8L3RleHQ+PHRleHQgeD0iMzYiIHk9IjQ5MCIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMjQiIGZpbGw9IiNmZmZmZmYiIG9wYWNpdHk9IjAuODUiPuygleq4sCDrqqjsnoQgwrcgNuydvDwvdGV4dD48L3N2Zz4=',
  descent: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjOEI1Q0Y2Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjNEMxRDk1Ii8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjZykiLz48Y2lyY2xlIGN4PSI0MDAiIGN5PSIxMTAiIHI9IjYyIiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIwLjI1Ii8+PHBhdGggZD0iTTAgMzgwIEwxNDAgMjIwIEwyNTAgMzQwIEwzNjAgMjEwIEw1MTIgMzgwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjIyIi8+PHBhdGggZD0iTTAgNDMwIEwxODAgMzAwIEwzMjAgNDIwIEw1MTIgMzMwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjE4Ii8+PHRleHQgeD0iMzYiIHk9IjQ1MiIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iNDQiIGZvbnQtd2VpZ2h0PSI4MDAiIGZpbGw9IiNmZmZmZmYiPu2VmOyCsOq4uDwvdGV4dD48dGV4dCB4PSIzNiIgeT0iNDkwIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSIyNCIgZmlsbD0iI2ZmZmZmZiIgb3BhY2l0eT0iMC44NSI+7KCV6riwIOuqqOyehCDCtyA27J28PC90ZXh0Pjwvc3ZnPg==',
  dinner: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjRUM0ODk5Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjODMxODQzIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjZykiLz48Y2lyY2xlIGN4PSI0MDAiIGN5PSIxMTAiIHI9IjYyIiBmaWxsPSIjZmZmZmZmIiBvcGFjaXR5PSIwLjI1Ii8+PHBhdGggZD0iTTAgMzgwIEwxNDAgMjIwIEwyNTAgMzQwIEwzNjAgMjEwIEw1MTIgMzgwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjIyIi8+PHBhdGggZD0iTTAgNDMwIEwxODAgMzAwIEwzMjAgNDIwIEw1MTIgMzMwIEw1MTIgNTEyIEwwIDUxMiBaIiBmaWxsPSIjMDAwMDAwIiBvcGFjaXR5PSIwLjE4Ii8+PHRleHQgeD0iMzYiIHk9IjQ1MiIgZm9udC1mYW1pbHk9InNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iNDQiIGZvbnQtd2VpZ2h0PSI4MDAiIGZpbGw9IiNmZmZmZmYiPuuSt+2SgOydtDwvdGV4dD48dGV4dCB4PSIzNiIgeT0iNDkwIiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSIyNCIgZmlsbD0iI2ZmZmZmZiIgb3BhY2l0eT0iMC44NSI+7KCV6riwIOuqqOyehCDCtyA27J28PC90ZXh0Pjwvc3ZnPg==',
};

// 데모 모임: "주말 등산 모임" — 가상의 모임명·멤버이다. 실제 사람이 아니다.
export function buildDemoData(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-based
  const d = (day) => {
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
  };
  const ts = (day, hour = 12) => new Date(year, month, day, hour, 0, 0).getTime();

  const participants = [
    { id: 'p-minjun', name: '민준', color: '#EF4444' },
    { id: 'p-seoyeon', name: '서연', color: '#3B82F6' },
    { id: 'p-jiho', name: '지호', color: '#10B981' },
    { id: 'p-haeun', name: '하은', color: '#F59E0B' },
  ];

  // 가능일(참석 표시): 6일 정기 모임 전원 참석, 24일 모임 3명 참석.
  const availabilities = [
    { date: d(6), participantId: 'p-minjun' },
    { date: d(6), participantId: 'p-seoyeon' },
    { date: d(6), participantId: 'p-jiho' },
    { date: d(6), participantId: 'p-haeun' },
    { date: d(24), participantId: 'p-minjun' },
    { date: d(24), participantId: 'p-seoyeon' },
    { date: d(24), participantId: 'p-jiho' },
  ];

  // 기념일: 단풍 산행(1~2일, 연일 범위) — 추억 그룹의 기준이 된다.
  const anniversaries = [
    {
      id: 'ann-autumn-hike', title: '단풍 산행', category: 'travel', type: 'range',
      startDate: d(1), endDate: d(2), date: d(1),
      description: '가을 단풍 보러 떠난 1박 2일 산행',
      photos: [],
    },
    {
      id: 'ann-settle', title: '정산 마감', category: 'event', type: 'once',
      date: d(12), description: '정기 모임 정산 마감일',
      photos: [],
    },
  ];

  // 확정 모임(6일) + 지출 내역. 수입 1건(음수, 회비 입금)을 섞어 합계 규칙을 보여준다.
  const confirmedMeeting = [
    {
      date: d(6), note: '정기 모임',
      expenses: [
        { id: 'e1', label: '저녁 식사', amount: 120000, categoryId: 'food', payerId: 'p-minjun', createdAt: ts(6, 19) },
        { id: 'e2', label: '카페', amount: 36000, categoryId: 'cafe', payerId: 'p-seoyeon', createdAt: ts(6, 21) },
        { id: 'e3', label: '회비 입금', amount: -50000, categoryId: 'etc', payerId: 'p-jiho', isIncome: true, createdAt: ts(6, 10) },
      ],
      photos: [],
    },
  ];

  // 정산 카드 1개. amount는 공금 지출 합계(120000 + 36000 = 156000)와 일치시킨다.
  // 개인별 금액은 저장하지 않고 렌더 시 calculateSettlementRows로 계산한다.
  const settlementCards = [
    {
      id: 'set_demo1', title: `${month + 1}월 정기 모임 정산`, status: 'active',
      createdAt: new Date(year, month, 6).toISOString(),
      updatedAt: new Date(year, month, 6).toISOString(),
      participants: ['민준', '서연', '지호', '하은'], participantCount: 4,
      participantRows: [
        { id: 'pr1', participantId: 'p-minjun', memo: '' },
        { id: 'pr2', participantId: 'p-seoyeon', memo: '' },
        { id: 'pr3', participantId: 'p-jiho', memo: '입금완료' },
        { id: 'pr4', participantId: 'p-haeun', memo: '' },
      ],
      personalExpenses: [{ participantId: 'p-minjun', amount: 120000 }],
      amount: 156000, perPersonAmount: 39000,
      bankName: '토스뱅크', otherBankName: '', depositorName: '민준',
      accountNumber: '', isAccountNumberHidden: true,
      monthStr: `${year}-${String(month + 1).padStart(2, '0')}`,
      checkedItemKeys: [`${d(6)}_e1_120000`, `${d(6)}_e2_36000`],
    },
  ];

  // 갤러리용 데모 메시지(채팅 사진). full/thumb에 Base64 SVG data URI를 넣는다.
  // meetingDate/anniversaryId/tags가 추억 그룹핑의 기준이다.
  const demoMessages = [
    { id: 'm-summit', text: '정상에서 한 장', participantId: 'p-minjun', timestamp: ts(1, 11), imageUrls: [DEMO_PHOTOS.summit], thumbUrls: [DEMO_PHOTOS.summit], anniversaryId: 'ann-autumn-hike', tags: '' },
    { id: 'm-ridge', text: '능선길 풍경', participantId: 'p-seoyeon', timestamp: ts(2, 10), imageUrls: [DEMO_PHOTOS.ridge], thumbUrls: [DEMO_PHOTOS.ridge], anniversaryId: 'ann-autumn-hike', tags: '' },
    { id: 'm-lunch', text: '점심 도시락', participantId: 'p-jiho', timestamp: ts(6, 12), imageUrls: [DEMO_PHOTOS.lunch], thumbUrls: [DEMO_PHOTOS.lunch], meetingDate: d(6), tags: '' },
    { id: 'm-group', text: '단체 사진', participantId: 'p-haeun', timestamp: ts(6, 15), imageUrls: [DEMO_PHOTOS.group], thumbUrls: [DEMO_PHOTOS.group], meetingDate: d(6), tags: '' },
    { id: 'm-descent', text: '하산길', participantId: 'p-minjun', timestamp: ts(6, 17), imageUrls: [DEMO_PHOTOS.descent], thumbUrls: [DEMO_PHOTOS.descent], meetingDate: d(6), tags: '' },
    { id: 'm-dinner', text: '뒷풀이', participantId: 'p-seoyeon', timestamp: ts(6, 19), imageUrls: [DEMO_PHOTOS.dinner], thumbUrls: [DEMO_PHOTOS.dinner], meetingDate: d(6), tags: '' },
  ];

  const calendar = {
    id: 'demo-calendar',
    title: '주말 등산 모임',
    settlementBaseBudget: 100000,
    participants,
    availabilities,
    anniversaries,
    confirmedMeeting,
    settlementCards,
  };

  // 정산 요약 숫자 (SettlementScreen props용 — 직접 계산해 넣는다):
  // allTimeIncome = 기초 예산 100000 + 수입 50000 = 150000
  // allTimeExpense = 공금 지출 156000 (자비부담 없음)
  // displayBalance = 150000 - 156000 = -6000
  const settlementSummary = {
    allTimeExpense: 156000,
    displayIncome: 150000,
    displayExpense: 156000,
    displayBalance: -6000,
  };

  // SettlementScreen 일자별 행
  const settlementRows = [
    {
      meeting: { date: d(6), note: '정기 모임' },
      items: [
        { id: 'e1', label: '저녁 식사', amount: 120000, category: { id: 'food', name: '식비', color: '#EF4444' }, payerId: 'p-minjun' },
        { id: 'e2', label: '카페', amount: 36000, category: { id: 'cafe', name: '카페', color: '#F59E0B' }, payerId: 'p-seoyeon' },
        { id: 'e3', label: '회비 입금', amount: -50000, category: { id: 'etc', name: '기타', color: '#64748B' }, payerId: 'p-jiho', isIncome: true },
      ],
    },
  ];

  const expenseCategories = [
    { id: 'food', name: '식비', color: '#EF4444' },
    { id: 'cafe', name: '카페', color: '#F59E0B' },
    { id: 'transport', name: '교통', color: '#3B82F6' },
    { id: 'etc', name: '기타', color: '#64748B' },
  ];

  return {
    year, month, calendar, anniversaries, demoMessages,
    settlementSummary, settlementRows, expenseCategories,
    // 달력 데모에서 날짜를 눌렀을 때 보여줄 메모 (날짜 태그 포함)
    memos: [
      { id: 'memo-1', text: `정기 모임 장소는 북한산 입구에서 만나요. #${d(6)}`, createdAt: ts(5, 20) },
    ],
  };
}
