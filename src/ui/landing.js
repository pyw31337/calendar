// 렛츠캘린더 소개 랜딩 — 비로그인 진입 화면.
// renderAuthGate / renderCalendarChooser와 같은 순수 DOM 렌더이다.
// React 앱 트리를 마운트하지 않는다(마운트하면 Firestore 구독이 즉시 시작되고,
// 비로그인 상태에서는 프로덕션 규칙에 막힌다 — survey-c §5 참조).
// 데모만 window.ReactDOM.createRoot로 섹션 안에 작은 React 루트를 만든다.
//
// 로그인 성공 후 auth-gate는 location.reload()로 boot를 처음부터 다시 돌리므로,
// 랜딩에서 별도의 로그인 후 리다이렉트 상태는 필요 없다.

import { buildDemoData } from './landing-demo-data.js';
import { installDemoStubs } from './landing-demo-stubs.js';

const STATUS_NOTICE = {
  disabled: '이 계정은 이용이 중지되었습니다.',
  'registration-pending': '이 계정은 아직 승인되지 않았습니다. 초대된 계정만 사용할 수 있습니다. 이메일 계정으로 로그인하거나 관리자에게 승인을 요청해 주세요.',
  unavailable: '로그인 서비스를 연결할 수 없습니다. 네트워크를 확인하고 다시 시도해 주세요.',
};

const DEMO_TOAST = '데모에서는 저장할 수 없어요. 로그인하면 내 모임에서 쓸 수 있습니다.';

export function renderLanding(root, authApi, status = 'signed-out') {
  if (!root) return;
  root.dataset.booted = '0';
  root.dataset.landing = '1';
  const demo = buildDemoData();
  const notice = STATUS_NOTICE[status] || '';

  root.innerHTML = `
    <style>
    [data-landing] .lg-info-wrap{position:relative;display:inline-block;vertical-align:middle}
    [data-landing] .lg-info{position:relative;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1px solid #b9c2d4;border-radius:50%;background:#fff;color:#526078;font:inherit;font-size:12px;font-weight:800;line-height:1;cursor:pointer;padding:0}
    [data-landing] .lg-info::before{content:"";position:absolute;inset:-13px}
    [data-landing] .lg-info-pop{display:none;position:absolute;left:50%;top:24px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(260px,calc(100vw - 16px));padding:10px 12px;border:1px solid #e6e9f0;border-radius:10px;background:#172033;color:#fff;font-size:12px;font-weight:500;line-height:1.55;text-align:left;box-shadow:0 10px 30px #1b2c4833;white-space:normal}
    [data-landing] .lg-info-wrap:hover .lg-info-pop,[data-landing] .lg-info-wrap:focus-within .lg-info-pop,[data-landing] .lg-info-wrap.open .lg-info-pop{display:block}
    [data-landing] .lg-btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:12px;font:inherit;font-size:15px;font-weight:800;cursor:pointer;text-decoration:none;box-sizing:border-box}
    [data-landing] .lg-btn-primary{border:0;background:#315bd6;color:#fff}
    [data-landing] .lg-btn-ghost{border:1px solid #d7dce6;background:#fff;color:#172033}
    [data-landing] .lg-tab{min-height:44px;padding:0 16px;border:1px solid #d7dce6;border-radius:999px;background:#fff;color:#526078;font:inherit;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
    [data-landing] .lg-tab[aria-selected="true"]{background:#172033;border-color:#172033;color:#fff}
    [data-landing] .lg-demo-tabpanel{min-height:320px}
    /* 데모 패널은 실제 화면 컴포넌트를 그대로 그린다. 정산 화면 CSS는 .v2-design 스코프
       아래에서만 매칭되므로(design.css·screens.css) 정산 패널이 그 스코프를 스스로 갖는다.
       다만 그 클래스가 걸리면 html/body/#root가 100%·overflow:hidden이 되어 랜딩 페이지가
       스크롤되지 않으므로, 랜딩이 떠 있는 동안만 그 전역 고정을 되돌린다.
       데모에 딸려오는 앱 셸 요소(메뉴 FAB)는 숨기고, 상단 바는 페이지 헤더가 아니라 패널 안의
       미리보기이므로 sticky를 풀어 랜딩 헤더 밑에 겹쳐 뜨지 않게 한다. */
    [data-landing] .lg-demo-tabpanel .bp-fab,
    [data-landing] .lg-demo-tabpanel .bp-menu-fab,[data-landing] .lg-demo-tabpanel .bp-home-menu-fab{display:none !important}
    html:has([data-landing]) .lg-demo-tabpanel .bp-header,
    html:has([data-landing]) .lg-demo-tabpanel .v2-page-header,
    html:has([data-landing]) .lg-demo-tabpanel .v2-dest-page > .bp-app-shell > .v2-page-header{position:static !important;top:auto !important}
    html:has([data-landing]),html:has([data-landing]) body,html:has([data-landing]) #root{height:auto !important;max-height:none !important;overflow:visible !important;overscroll-behavior:auto !important}
    @media (max-width: 420px) {
      [data-landing] .lg-hero h1{font-size:26px !important}
      [data-landing] .lg-grid-3{grid-template-columns:1fr !important}
      [data-landing] .lg-steps{grid-template-columns:1fr 1fr !important}
    }
    </style>
    <main data-landing style="min-height:100svh;box-sizing:border-box;width:100%;background:#f6f7fb;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#172033">
      <header style="position:sticky;top:0;z-index:20;background:#f6f7fbe6;backdrop-filter:blur(8px);border-bottom:1px solid #e6e9f0">
        <div style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:0 clamp(16px,4vw,24px);height:56px;display:flex;align-items:center;justify-content:space-between;gap:12px">
          <span style="font-size:15px;font-weight:800;letter-spacing:.02em">렛츠 캘린더</span>
          <button type="button" data-lg-login style="min-height:44px;padding:0 16px;border:0;border-radius:999px;background:#172033;color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer">로그인</button>
        </div>
      </header>

      ${notice ? `<div role="status" style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:12px clamp(16px,4vw,24px) 0;color:#a33b38;font-size:14px">${notice}</div>` : ''}

      <section class="lg-hero" style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:clamp(36px,8vw,72px) clamp(16px,4vw,24px) clamp(28px,5vw,48px);word-break:keep-all">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;color:#5a6780">렛츠 캘린더</div>
        <h1 style="margin:12px 0 10px;font-size:clamp(28px,6vw,44px);line-height:1.2;letter-spacing:-.02em">모임 하나를<br>처음부터 끝까지, 한곳에서</h1>
        <p style="margin:0 0 24px;max-width:560px;color:#657188;font-size:16px;line-height:1.65">약속 날짜 조율부터 정산, 추억 공유까지. 모임의 처음부터 끝까지 한곳에서 관리합니다. 로그인하지 않고 데모로 먼저 둘러볼 수 있어요.</p>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <a class="lg-btn lg-btn-primary" href="#lg-demo">데모로 둘러보기</a>
          <button type="button" class="lg-btn lg-btn-ghost" data-lg-login>로그인하고 시작하기</button>
        </div>
      </section>

      <section aria-label="주요 기능" style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:0 clamp(16px,4vw,24px) clamp(28px,5vw,48px)">
        <div class="lg-grid-3" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">
          <article style="box-sizing:border-box;min-width:0;padding:20px;border:1px solid #e6e9f0;border-radius:20px;background:#fff;word-break:keep-all">
            <h2 style="margin:0 0 6px;font-size:17px">일정 조율</h2>
            <p style="margin:0;color:#657188;font-size:14px;line-height:1.6">멤버들의 가능한 날짜를 모아 한눈에 봅니다. 날짜를 누르면 참석, 장소, 정산을 바로 확인할 수 있어요.</p>
          </article>
          <article style="box-sizing:border-box;min-width:0;padding:20px;border:1px solid #e6e9f0;border-radius:20px;background:#fff;word-break:keep-all">
            <h2 style="margin:0 0 6px;font-size:17px">정산</h2>
            <p style="margin:0;color:#657188;font-size:14px;line-height:1.6">지출을 기록하면 1/N으로 나눠 누가 얼마를 내고 받을지 자동으로 계산합니다. 송금 안내까지 한 번에 보여요.</p>
          </article>
          <article style="box-sizing:border-box;min-width:0;padding:20px;border:1px solid #e6e9f0;border-radius:20px;background:#fff;word-break:keep-all">
            <h2 style="margin:0 0 6px;font-size:17px">추억 공유</h2>
            <p style="margin:0;color:#657188;font-size:14px;line-height:1.6">모임 사진과 기념일을 모아 추억으로 정리합니다. 다녀온 날들이 날짜별로 다시 모여요.</p>
          </article>
        </div>
      </section>

      <section aria-label="사용 방법" style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:0 clamp(16px,4vw,24px) clamp(28px,5vw,48px)">
        <h2 style="margin:0 0 14px;font-size:20px">이렇게 사용합니다</h2>
        <ol class="lg-steps" style="margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px">
          <li style="box-sizing:border-box;min-width:0;padding:16px;border:1px solid #e6e9f0;border-radius:16px;background:#fff;word-break:keep-all"><b style="display:block;font-size:13px;color:#3058be;margin-bottom:4px">1 · 모임 만들기</b><span style="font-size:14px;line-height:1.55;color:#3c4a63">모임을 만들고 멤버를 초대하세요.</span></li>
          <li style="box-sizing:border-box;min-width:0;padding:16px;border:1px solid #e6e9f0;border-radius:16px;background:#fff;word-break:keep-all"><b style="display:block;font-size:13px;color:#3058be;margin-bottom:4px">2 · 날짜 정하기</b><span style="font-size:14px;line-height:1.55;color:#3c4a63">가능한 날짜를 표시하면 모임 날짜가 정해집니다.</span></li>
          <li style="box-sizing:border-box;min-width:0;padding:16px;border:1px solid #e6e9f0;border-radius:16px;background:#fff;word-break:keep-all"><b style="display:block;font-size:13px;color:#3058be;margin-bottom:4px">3 · 정산하기</b><span style="font-size:14px;line-height:1.55;color:#3c4a63">지출을 기록하면 1/N으로 나눠 정산합니다.</span></li>
          <li style="box-sizing:border-box;min-width:0;padding:16px;border:1px solid #e6e9f0;border-radius:16px;background:#fff;word-break:keep-all"><b style="display:block;font-size:13px;color:#3058be;margin-bottom:4px">4 · 추억 남기기</b><span style="font-size:14px;line-height:1.55;color:#3c4a63">사진과 기념일을 모아 다시 봅니다.</span></li>
        </ol>
      </section>

      <section id="lg-demo" aria-label="데모로 체험하기" style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:0 clamp(16px,4vw,24px) clamp(28px,5vw,48px);scroll-margin-top:72px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <h2 style="margin:0;font-size:20px">데모로 체험하기</h2>
          <span style="font-size:12px;font-weight:800;color:#3058be;background:#edf2ff;border-radius:999px;padding:3px 8px">데모 화면입니다</span>
          <span class="lg-info-wrap"><button type="button" class="lg-info" aria-label="데모 안내 보기" aria-expanded="false">i</button><span class="lg-info-pop" role="tooltip">가상의 모임 데이터로 실제 화면을 체험하는 데모입니다. 저장되지 않으며, 실제 모임 데이터가 아닙니다.</span></span>
        </div>
        <p style="margin:8px 0 16px;color:#657188;font-size:14px;line-height:1.6">달을 넘기고, 날짜를 눌러 일정을 보고, 정산과 사진을 확인해 보세요. 데모에서는 저장할 수 없습니다.</p>
        <div role="tablist" aria-label="데모 화면 선택" style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;margin-bottom:14px">
          <button type="button" class="lg-tab" role="tab" data-lg-demo-tab="calendar" aria-selected="true">달력</button>
          <button type="button" class="lg-tab" role="tab" data-lg-demo-tab="settlement" aria-selected="false">정산</button>
          <button type="button" class="lg-tab" role="tab" data-lg-demo-tab="memories" aria-selected="false">추억</button>
        </div>
        <div data-lg-demo-panel="calendar" class="lg-demo-tabpanel" role="tabpanel" style="box-sizing:border-box;border:1px solid #e6e9f0;border-radius:20px;background:#fff;padding:clamp(14px,3vw,20px)"></div>
        <div data-lg-demo-panel="settlement" class="lg-demo-tabpanel v2-design" role="tabpanel" hidden style="box-sizing:border-box;border:1px solid #e6e9f0;border-radius:20px;background:#fff;padding:clamp(14px,3vw,20px)"></div>
        <div data-lg-demo-panel="memories" class="lg-demo-tabpanel" role="tabpanel" hidden style="box-sizing:border-box;border:1px solid #e6e9f0;border-radius:20px;background:#fff;padding:clamp(14px,3vw,20px)"></div>
        <div data-lg-demo-toast role="status" style="min-height:20px;margin-top:10px;color:#526078;font-size:13px"></div>
      </section>

      <section aria-label="로그인" style="box-sizing:border-box;max-width:960px;margin:0 auto;padding:0 clamp(16px,4vw,24px) clamp(40px,6vw,64px)">
        <div style="box-sizing:border-box;padding:clamp(20px,5vw,28px);border:1px solid #e6e9f0;border-radius:24px;background:#172033;color:#fff;word-break:keep-all">
          <h2 style="margin:0 0 6px;font-size:20px">로그인하고 내 모임 보기</h2>
          <p style="margin:0 0 18px;color:#c3cede;font-size:14px;line-height:1.6">가입한 계정으로 로그인하면 내 캘린더와 모임이 보입니다. Google 계정 또는 이메일로 계속할 수 있어요.</p>
          <button type="button" class="lg-btn lg-btn-primary" data-lg-login style="background:#fff;color:#172033">로그인 화면으로 이동</button>
        </div>
        <p style="margin:16px 0 0;color:#8a94a8;font-size:12px;line-height:1.6">데모 화면의 모임, 멤버, 사진은 가상의 샘플입니다. 실제 데이터가 아닙니다.</p>
      </section>
    </main>`;

  // --- (i) 정보 마크: 호버·포커스는 CSS로, 클릭·터치는 토글로 연다. 바깥 클릭·Escape으로 닫는다.
  // auth-gate.js의 cal-info 패턴과 동일하게, 클릭으로 열 때만 위치를 클램프하고 아래로 넘치면 위로 뒤집는다.
  const clampInfoPop = (wrap) => {
    const pop = wrap.querySelector('.lg-info-pop');
    if (!pop) return;
    pop.style.left = '50%';
    pop.style.transform = 'translateX(-50%)';
    pop.style.top = '24px';
    pop.style.bottom = '';
    const margin = 8;
    const rect = pop.getBoundingClientRect();
    let dx = 0;
    if (rect.left < margin) dx = margin - rect.left;
    else if (rect.right > window.innerWidth - margin) dx = window.innerWidth - margin - rect.right;
    if (dx) pop.style.left = `calc(50% + ${dx}px)`;
    if (pop.getBoundingClientRect().bottom > window.innerHeight - margin) {
      pop.style.top = 'auto';
      pop.style.bottom = '24px';
    }
  };
  const closeInfoPops = () => root.querySelectorAll('.lg-info-wrap.open').forEach((wrap) => {
    wrap.classList.remove('open');
    wrap.querySelector('.lg-info')?.setAttribute('aria-expanded', 'false');
    const pop = wrap.querySelector('.lg-info-pop');
    if (pop) pop.style.cssText = '';
  });
  root.querySelectorAll('.lg-info').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const wrap = button.closest('.lg-info-wrap');
      const wasOpen = wrap?.classList.contains('open');
      closeInfoPops();
      if (wrap && !wasOpen) {
        wrap.classList.add('open');
        button.setAttribute('aria-expanded', 'true');
        clampInfoPop(wrap);
      }
    });
  });
  window.addEventListener('resize', () => root.querySelectorAll('.lg-info-wrap.open').forEach(clampInfoPop));
  document.addEventListener('click', closeInfoPops);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeInfoPops(); });

  // --- 로그인 화면으로 전환 (기존 auth-gate 재사용). 뒤로가기 버튼으로 랜딩에 돌아온다.
  const showAuthGate = async () => {
    const { renderAuthGate } = await import('./auth-gate.js');
    renderAuthGate(root, authApi, status, {
      onBack: () => renderLanding(root, authApi, status),
    });
  };
  root.querySelectorAll('[data-lg-login]').forEach((button) => {
    button.addEventListener('click', () => { showAuthGate(); });
  });

  // --- 데모: 탭 전환 + 지연 마운트 ---
  const toastEl = root.querySelector('[data-lg-demo-toast]');
  const showDemoToast = (msg) => { if (toastEl) toastEl.textContent = msg || ''; };
  // 정산 화면에서 날짜를 누르면 달력 탭으로 넘기고 해당 월을 보여준다.
  const demoBus = { selectMonth: null }; // { year, month } — 달력 데모가 구독한다.
  const mounted = new Set();
  const roots = new Map();

  const switchDemoTab = (tab) => {
    root.querySelectorAll('[data-lg-demo-tab]').forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.lgDemoTab === tab));
    });
    root.querySelectorAll('[data-lg-demo-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.lgDemoPanel !== tab;
    });
    if (!mounted.has(tab)) {
      mounted.add(tab);
      mountDemoTab(tab).catch((err) => {
        console.warn('[landing] demo mount failed:', tab, err);
        const panel = root.querySelector(`[data-lg-demo-panel="${tab}"]`);
        if (panel) panel.innerHTML = `<p style="color:#a33b38;font-size:14px">데모를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요. (${err?.message || err})</p>`;
      });
    }
  };
  root.querySelectorAll('[data-lg-demo-tab]').forEach((button) => {
    button.addEventListener('click', () => switchDemoTab(button.dataset.lgDemoTab));
  });

  async function mountDemoTab(tab) {
    const React = window.React;
    const ReactDOM = window.ReactDOM;
    if (!React || !ReactDOM?.createRoot) {
      throw new Error('React globals unavailable');
    }
    // 데모가 재사용하는 실제 컴포넌트(CalendarGrid·DateModal·PhotoGallery)는
    // window.GATHER_UI_COMPONENTS 네임스페이스에서 아이콘·공유 컴포넌트를
    // 꺼낸다. 앱에서는 component-aliases.js 지연 로드 브리지가 채우지만
    // 랜딩은 앱 부트를 타지 않으므로, 소유 모듈을 여기서 직접 import해
    // 등록 블록을 실행시킨다. 없으면 아이콘이 undefined로 렌더링돼
    // React error #130이 난다.
    await Promise.all([
      import('./ui-icons.js'),
      import('./ui-shared.js'),
      import('./ui-memo-view.js'),
      import('./ui-lightbox.js'),
      import('./ui-summary-gallery.js'),
    ]);
    installDemoStubs(demo.expenseCategories);
    const panel = root.querySelector(`[data-lg-demo-panel="${tab}"]`);
    if (!panel) return;
    if (tab === 'calendar') {
      const [{ CalendarGrid }, { DateModal }] = await Promise.all([
        import('./ui-calendar-core.js'),
        import('./ui-date-modal.js'),
      ]);
      const DemoCalendar = () => {
        const [monthDate, setMonthDate] = React.useState(() => new Date(demo.year, demo.month, 1));
        const [selectedDate, setSelectedDate] = React.useState(null);
        React.useEffect(() => {
          const onSelectMonth = (event) => {
            const { year, month } = event.detail || {};
            if (typeof year === 'number' && typeof month === 'number') {
              setMonthDate(new Date(year, month, 1));
            }
          };
          window.addEventListener('landing:demo-select-month', onSelectMonth);
          return () => window.removeEventListener('landing:demo-select-month', onSelectMonth);
        }, []);
        const blocked = () => { showDemoToast(DEMO_TOAST); return false; }; // false를 반환해야 컴포넌트가 성공 토스트로 데모 안내를 덮지 않는다.
        return React.createElement(React.Fragment, null,
          React.createElement(CalendarGrid, {
            monthDate,
            calendar: demo.calendar,
            anniversaries: demo.anniversaries,
            onPrevMonth: () => setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)),
            onNextMonth: () => setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)),
            onToday: () => setMonthDate(new Date(demo.year, demo.month, 1)),
            onJumpToMonth: (y, m) => setMonthDate(new Date(y, m, 1)),
            onSelectDate: (dateStr) => setSelectedDate(dateStr),
          }),
          selectedDate ? React.createElement(DateModal, {
            dateStr: selectedDate,
            calendar: demo.calendar,
            anniversaries: demo.anniversaries,
            memos: demo.memos,
            chatMessages: demo.demoMessages,
            onClose: () => setSelectedDate(null),
            showToast: showDemoToast,
            // 쓰기는 데모에서 막는다(토스트 안내). 조회 콜백은 데모 데이터로 답한다.
            onSave: blocked,
            onConfirmMeeting: blocked,
            onSaveExpense: blocked,
            onDeleteExpense: blocked,
            onFetchDateTaggedMessages: async (tag) => demo.demoMessages.filter((m) => (m.meetingDate && tag?.includes?.(m.meetingDate)) || (m.anniversaryId && tag?.includes?.(m.anniversaryId))),
            onFetchDateTaggedMemos: async (tag) => demo.memos.filter((m) => (m.text || '').includes(tag || '')),
            onFetchMeetingAlbum: async () => demo.demoMessages,
          }) : null);
      };
      const r = ReactDOM.createRoot(panel);
      roots.set('calendar', r);
      r.render(React.createElement(DemoCalendar));
    }
    if (tab === 'settlement') {
      const [{ SettlementScreen }] = await Promise.all([
        import('./v2/screens.js'), import('./v2/reference-settlement.css'), // 정산 전용 CSS는 renderSettlementScreen 경유가 아니면 로드되지 않는다.
      ]);
      const DemoSettlement = () => {
        const [ym, setYm] = React.useState({ year: demo.year, month: demo.month });
        const [activeTab, setActiveTab] = React.useState('total');
        return React.createElement(SettlementScreen, {
          calendar: demo.calendar,
          cards: demo.calendar.settlementCards,
          allTimeExpense: demo.settlementSummary.allTimeExpense,
          displayIncome: demo.settlementSummary.displayIncome,
          displayExpense: demo.settlementSummary.displayExpense,
          displayBalance: demo.settlementSummary.displayBalance,
          rows: demo.settlementRows,
          year: ym.year,
          month: ym.month,
          activeTab,
          onMonth: (y, m) => setYm({ year: y, month: m }),
          onTab: (t) => setActiveTab(t),
          onSelectDate: (dateStr) => {
            const d = new Date(`${dateStr}T00:00:00`);
            if (!Number.isNaN(d.getTime())) {
              window.dispatchEvent(new CustomEvent('landing:demo-select-month', { detail: { year: d.getFullYear(), month: d.getMonth() } }));
            }
            switchDemoTab('calendar');
          },
          onEdit: () => showDemoToast(DEMO_TOAST),
          onOpenCreate: () => showDemoToast(DEMO_TOAST),
          onBack: () => {},
          onMenu: () => {},
          onShare: () => showDemoToast('데모에서는 공유할 수 없어요.'),
          onList: () => {},
        });
      };
      const r = ReactDOM.createRoot(panel);
      roots.set('settlement', r);
      r.render(React.createElement(DemoSettlement));
    }
    if (tab === 'memories') {
      const [{ PhotoGallery }] = await Promise.all([
        import('./ui-summary-gallery.js'),
      ]);
      // 추억 그룹은 데모 데이터로 직접 계산한다(기념일 범위 + 사진 소속 판정).
      // 실제 computeArchiveMemoryGroups와 같은 규칙: anniversaryId 일치 → 날짜 태그 → meetingDate 순.
      const memoryGroups = demo.anniversaries
        .filter((ann) => ann.type === 'range' && ann.startDate && ann.endDate)
        .map((ann) => {
          const photos = demo.demoMessages.filter((m) => {
            if (m.anniversaryId === ann.id) return true;
            if (m.meetingDate && m.meetingDate >= ann.startDate && m.meetingDate <= ann.endDate) return true;
            return false;
          });
          return { ...ann, photos };
        })
        .filter((g) => g.photos.length > 0);
      const DemoMemories = () => React.createElement(React.Fragment, null,
        memoryGroups.length ? React.createElement('div', { style: { display: 'grid', gap: '10px', marginBottom: '16px' } },
          memoryGroups.map((g) => React.createElement('div', {
            key: g.id,
            style: { display: 'flex', gap: '12px', alignItems: 'center', padding: '12px', border: '1px solid #e6e9f0', borderRadius: '14px', background: '#f8f9fd' },
          },
            React.createElement('img', {
              src: g.photos[0].thumbUrls?.[0] || g.photos[0].imageUrls?.[0] || '',
              alt: g.title,
              style: { width: '64px', height: '64px', borderRadius: '12px', objectFit: 'cover', flex: 'none' },
            }),
            React.createElement('div', { style: { minWidth: 0 } },
              React.createElement('b', { style: { display: 'block', fontSize: '15px' } }, g.title),
              React.createElement('span', { style: { fontSize: '13px', color: '#657188' } }, `${g.startDate} ~ ${g.endDate} · 사진 ${g.photos.length}장`))))) : null,
        React.createElement(PhotoGallery, {
          chatMessages: demo.demoMessages,
          memos: demo.memos,
          calendar: demo.calendar,
          showToast: showDemoToast,
          onViewAll: () => {},
          onJumpToMeetingDate: (dateStr) => {
            const d = new Date(`${dateStr}T00:00:00`);
            if (!Number.isNaN(d.getTime())) {
              window.dispatchEvent(new CustomEvent('landing:demo-select-month', { detail: { year: d.getFullYear(), month: d.getMonth() } }));
            }
            switchDemoTab('calendar');
          },
          onJumpToChatMessage: () => showDemoToast(DEMO_TOAST),
          onJumpToMemo: () => showDemoToast(DEMO_TOAST),
        }));
      const r = ReactDOM.createRoot(panel);
      roots.set('memories', r);
      r.render(React.createElement(DemoMemories));
    }
  }

  // 첫 탭(달력)은 바로 마운트한다. 나머지 탭은 처음 눌렀을 때 지연 로드한다.
  switchDemoTab('calendar');
  // demoBus는 외부에서 달력 월을 바꾸는 용도로 남겨둔다(정산 화면의 날짜 클릭 등).
  demoBus.selectMonth = (year, month) => {
    window.dispatchEvent(new CustomEvent('landing:demo-select-month', { detail: { year, month } }));
  };
  root.__landingDemoBus = demoBus;
}
