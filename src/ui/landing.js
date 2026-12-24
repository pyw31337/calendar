// 렛츠캘린더 소개 랜딩 — 비로그인 진입 화면.
// renderAuthGate / renderCalendarChooser와 같은 순수 DOM 렌더이다.
// React 앱 트리를 마운트하지 않는다(마운트하면 Firestore 구독이 즉시 시작되고,
// 비로그인 상태에서는 프로덕션 규칙에 막힌다 — survey-c §5 참조).
// 데모만 window.ReactDOM.createRoot로 섹션 안에 작은 React 루트를 만든다.
//
// 로그인 성공 후 auth-gate는 location.reload()로 boot를 처음부터 다시 돌리므로,
// 랜딩에서 별도의 로그인 후 리다이렉트 상태는 필요 없다.
//
// 상단 바는 서비스가 그리는 브랜드 한 줄뿐이고, 검색·로그인은 index.html이 로드하는
// 공통 SDK(lets-auth.js)가 이 행의 오른쪽 슬롯에 붙인다. 예전에는 랜딩이 자기 머리말에
// '렛츠 캘린더 + 로그인'을 직접 그려서 SDK의 검색·로그인과 겹쳐 두 줄처럼 보였다.

import { buildDemoData } from './landing-demo-data.js';
import { installDemoStubs } from './landing-demo-stubs.js';

const STATUS_NOTICE = {
  disabled: '이 계정은 이용이 중지되었습니다.',
  'no-calendar': '이용할 수 있는 캘린더가 아직 없습니다. 관리자가 확인 후 캘린더를 배정하면 이용할 수 있습니다.',
  'registration-pending': '가입 확인 중입니다. 잠시 후 다시 불러와 주세요. 계속 같으면 관리자에게 문의해 주세요.',
  unavailable: '로그인 서비스를 연결할 수 없습니다. 네트워크를 확인하고 다시 시도해 주세요.',
};

const DEMO_TOAST = '데모에서는 저장할 수 없어요. 로그인하면 내 모임에서 쓸 수 있습니다.';

// 히어로 이미지는 public-vite/에서 dist/ 루트로 복사된다. 배포 base(/calendar/)와
// PR 프리뷰 base(/calendar/pr-preview/pr-<n>/)가 모두 다르므로 BASE_URL로만 참조한다.
const HERO_PNG = `${import.meta.env.BASE_URL}hero-gathering.png`;
const HERO_WEBP = `${import.meta.env.BASE_URL}hero-gathering.webp`;
const ME_HREF = `${import.meta.env.BASE_URL}me.html`;

export function renderLanding(root, authApi, status = 'signed-out') {
  if (!root) return;
  root.dataset.booted = '0';
  root.dataset.landing = '1';
  const demo = buildDemoData();
  const notice = STATUS_NOTICE[status] || '';

  root.innerHTML = `
    <style>
    [data-landing]{--lg-ink:#172033;--lg-ink-soft:#3c4a63;--lg-sub:#5d6a85;--lg-line:#e4e8f0;--lg-blue:#315bd6;--lg-band:#f6f7fb;
      display:block;width:100%;min-height:100svh;box-sizing:border-box;background:var(--lg-band);color:var(--lg-ink);
      font-family:'Pretendard Variable',Pretendard,system-ui,-apple-system,'Malgun Gothic',sans-serif;font-weight:400;
      -webkit-font-smoothing:antialiased;word-break:keep-all}
    [data-landing] *{box-sizing:border-box}
    [data-landing] h1,[data-landing] h2,[data-landing] h3,[data-landing] p,[data-landing] ol,[data-landing] ul{margin:0}
    [data-landing] img{max-width:100%;height:auto}      [data-landing] .weekday-label:not(.sun):not(.sat){position:relative;z-index:5;visibility:visible!important;opacity:1!important;color:#5d6a85!important} [data-landing] .weekday-grid .weekday-label:nth-child(2){color:transparent!important;font-size:0!important} [data-landing] .weekday-grid .weekday-label:nth-child(2)::after{content:"월";font-size:13px;visibility:visible!important;opacity:1!important;color:#5d6a85!important}
    [data-landing] a:focus-visible,[data-landing] button:focus-visible{outline:2px solid var(--lg-blue);outline-offset:3px}
    [data-landing] .lg-wrap{width:100%;max-width:var(--lds-page-max,1320px);margin:0 auto;padding:0 var(--lds-gutter,clamp(16px,4vw,32px))}
    [data-landing] .lg-band{background:var(--lg-band)}
    [data-landing] .lg-band--white{background:#fff}
    [data-landing] .lg-section{padding-top:var(--lds-sec-gap,clamp(40px,6vw,72px));padding-bottom:var(--lds-sec-gap,clamp(40px,6vw,72px))}

    /* ── 상단 바 ───────────────────────────────────────────── */
    [data-landing] .lg-top{position:sticky;top:0;z-index:30;background:rgba(246,247,251,.88);backdrop-filter:saturate(140%) blur(10px);border-bottom:1px solid var(--lg-line)}
    [data-landing] .lg-top-in{display:flex;align-items:center;justify-content:space-between;gap:var(--lds-sp-3, 12px);min-height:60px}
    [data-landing] .lg-brand{display:inline-flex;align-items:center;gap:var(--lds-sp-2, 8px);min-height:44px;color:inherit;text-decoration:none;font-size:var(--lds-fs-body, 15px);font-weight:800;letter-spacing:-.01em;line-height:1;white-space:nowrap}
    [data-landing] .lg-brand-mark{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:var(--lds-r-md, 10px);background:linear-gradient(150deg,#3f6ae4,#24479f);box-shadow:0 6px 14px -6px rgba(49,91,214,.7);flex:none}
    [data-landing] .lg-brand-mark svg{display:block}
    /* 공용 메뉴·검색·마이페이지·로그인·메뉴 (LDS §14·§15) */
    [data-landing] .lg-nav{display:none;align-items:center;gap:2px;margin-left:auto}
    [data-landing] .lg-nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;border-radius:10px;color:var(--lg-ink-soft);font-size:14px;font-weight:700;text-decoration:none;white-space:nowrap}
    [data-landing] .lg-nav a:hover{background:#eef1f8;color:var(--lg-ink)}
    [data-landing] .lg-top-tools{display:flex;align-items:center;gap:2px;margin-left:auto}
    [data-landing] .lg-nav + .lg-top-tools{margin-left:0}
    [data-landing] .lg-tool{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0;border:0;border-radius:12px;background:transparent;color:#3c4a63;cursor:pointer;text-decoration:none}
    [data-landing] .lg-tool:hover{background:#eef1f8;color:#172033}
    [data-landing] .lg-tool svg{display:block;width:20px;height:20px}
    [data-landing] .lg-top-login{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #d7dce6;border-radius:12px;background:#fff;color:#172033;font:inherit;font-size:14px;font-weight:800;white-space:nowrap;cursor:pointer}
    [data-landing] .lg-top-login:hover{border-color:#b9c3d6}
    [data-landing] .lg-mnav{display:none;border-top:1px solid var(--lg-line);background:rgba(246,247,251,.98)}
    [data-landing] .lg-mnav.is-open{display:block}
    [data-landing] .lg-mnav-in{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:8px 0 12px}
    [data-landing] .lg-mnav-in a,[data-landing] .lg-mnav-in button{display:flex;align-items:center;min-height:48px;padding:0 12px;border:0;border-radius:12px;background:transparent;color:#172033;font:inherit;font-size:15px;font-weight:700;text-decoration:none;text-align:left;cursor:pointer;white-space:nowrap}
    [data-landing] .lg-mnav-in a:hover,[data-landing] .lg-mnav-in button:hover{background:#eef1f8}
    @media (min-width:760px){ [data-landing] .lg-nav{display:flex} [data-landing] .lg-menu-btn{display:none} }
    @media (max-width:479px){ [data-landing] .lg-top-login{display:none} }
    /* 터치 타깃 44px 보완 — 데모·로그인 화면의 작은 컨트롤(감사 2026-12-19) */
    [data-landing] .bp-month-nav-btn{min-width:44px;min-height:44px;justify-content:center;align-items:center}
    [data-landing] .v2-period-toggle{min-height:44px;padding:0 12px;display:inline-flex;align-items:center}
    [data-landing] .bp-settlement-card-badge{position:relative}
    [data-landing] .bp-settlement-card-badge::after{content:"";position:absolute;inset:-11px}
    [data-landing] div.summary-title.is-toggleable{min-height:44px;display:flex;align-items:center}
    [data-landing] .summary-more-btn{position:relative;min-height:44px;padding:10px 6px}
    [data-landing] .bp-floating-back-btn{width:44px !important;height:44px !important;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center}

    /* ── 히어로 ───────────────────────────────────────────── */
    [data-landing] .lg-hero-band{position:relative;overflow:hidden;background:var(--lg-band)}
    [data-landing] .lg-hero{position:relative;display:grid;grid-template-columns:minmax(0,1.02fr) minmax(0,.98fr);align-items:center;gap:clamp(28px,4vw,64px);padding:clamp(34px,5vw,72px) clamp(18px,4vw,32px) clamp(38px,6vw,84px)}
    [data-landing] .lg-eyebrow{font-size:var(--lds-fs-caption, 12px);font-weight:800;letter-spacing:.16em;color:var(--lg-blue)}
    [data-landing] .lg-h1{margin:var(--lds-sp-4, 16px) 0 0;font-size:var(--lds-fs-display,clamp(32px,5vw,48px));line-height:1.13;font-weight:800;letter-spacing:-.035em}
    [data-landing] .lg-lede{margin:var(--lds-sp-5, 20px) 0 0;max-width:33em;color:var(--lg-sub);font-size:clamp(15px,1.15vw,17px);line-height:1.72}
    [data-landing] .lg-cta{display:flex;flex-wrap:wrap;gap:var(--lds-sp-3, 12px);margin-top:clamp(22px,3vw,32px)}
    [data-landing] .lg-points{display:flex;flex-wrap:wrap;gap:var(--lds-sp-2, 8px) var(--lds-sp-5, 20px);margin-top:clamp(18px,2.4vw,26px);padding:0;list-style:none}
    [data-landing] .lg-points li{position:relative;padding-left:var(--lds-sp-4, 16px);color:var(--lg-ink-soft);font-size:var(--lds-fs-sm, 13px);font-weight:600;line-height:1.5}
    [data-landing] .lg-points li::before{content:"";position:absolute;left:0;top:5px;width:9px;height:5px;border-left:1.6px solid var(--lg-blue);border-bottom:1.6px solid var(--lg-blue);transform:rotate(-45deg)}
    [data-landing] .lg-hero-visual{position:relative;width:100%;border-radius:clamp(20px,2.4vw,30px);background:#f5f6fa;border:1px solid rgba(23,32,51,.05);
      box-shadow:0 40px 80px -52px rgba(23,32,51,.6),0 2px 10px rgba(23,32,51,.05);overflow:hidden}
    [data-landing] .lg-hero-visual img{display:block;width:100%;height:auto}

    /* ── 공통 버튼 ────────────────────────────────────────── */
    [data-landing] .lg-btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--lds-btn-h, 40px);padding:0 var(--lds-sp-5, 20px);border:0;border-radius:var(--lds-r-lg, 16px);
      font:inherit;font-size:var(--lds-fs-body, 15px);font-weight:800;cursor:pointer;text-decoration:none;transition:transform .16s ease,box-shadow .16s ease,background .16s ease,border-color .16s ease}
    [data-landing] .lg-btn:active{transform:translateY(1px)}
    [data-landing] .lg-btn-primary{background:var(--lg-blue);color:#fff;box-shadow:0 12px 26px -14px rgba(49,91,214,.95)}
    [data-landing] .lg-btn-primary:hover{background:#2a50c4}
    [data-landing] .lg-btn-ghost{border:1px solid #d7dce6;background:#fff;color:var(--lg-ink)}
    [data-landing] .lg-btn-ghost:hover{border-color:#b9c3d6}
    [data-landing] .lg-btn-lg{min-height:var(--lds-btn-h, 40px);padding:0 var(--lds-sp-6, 24px);font-size:var(--lds-fs-lg, 17px)}
    [data-landing] .lg-btn-white{background:#fff;color:#172033}
    [data-landing] .lg-btn-quiet{border:1px solid rgba(255,255,255,.3);background:transparent;color:#ccd6e8}
    [data-landing] .lg-btn-quiet:hover{border-color:rgba(255,255,255,.55)}

    /* ── 섹션 머리 ────────────────────────────────────────── */
    [data-landing] .lg-head{max-width:640px;margin-bottom:clamp(28px,4vw,52px)}
    [data-landing] .lg-head h2{margin:var(--lds-sp-3, 12px) 0 var(--lds-sp-3, 12px);font-size:clamp(24px,3.1vw,32px);line-height:1.22;font-weight:800;letter-spacing:-.03em}
    [data-landing] .lg-head-sub{color:var(--lg-sub);font-size:clamp(14.5px,1.1vw,15.5px);line-height:1.75}

    /* ── 핵심 가치 3 ─────────────────────────────────────── */
    [data-landing] .lg-values{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(22px,3.4vw,48px)}
    [data-landing] .lg-value{padding-top:var(--lds-sp-5, 20px);border-top:2px solid var(--lg-ink)}
    [data-landing] .lg-value-icon{display:block;margin-bottom:var(--lds-sp-4, 16px);color:var(--lg-blue)}
    [data-landing] .lg-value-kicker{margin-bottom:var(--lds-sp-3, 12px);font-size:var(--lds-fs-caption, 12px);font-weight:800;letter-spacing:.14em;color:var(--lg-blue)}
    [data-landing] .lg-value h3{font-size:var(--lds-fs-h3, 20px);font-weight:800;letter-spacing:-.02em}
    [data-landing] .lg-value p{margin-top:var(--lds-sp-2, 8px);color:var(--lg-sub);font-size:var(--lds-fs-body, 15px);line-height:1.72}
    [data-landing] .lg-value ul{display:grid;gap:var(--lds-sp-2, 8px);margin-top:var(--lds-sp-4, 16px);padding:0;list-style:none}
    [data-landing] .lg-value li{position:relative;padding-left:var(--lds-sp-4, 16px);color:var(--lg-ink-soft);font-size:var(--lds-fs-sm, 13px);line-height:1.6}
    [data-landing] .lg-value li::before{content:"";position:absolute;left:0;top:8px;width:5px;height:5px;border-radius:50%;background:#b7c3dc}

    /* ── 4단계 흐름 ──────────────────────────────────────── */
    [data-landing] .lg-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(16px,2.4vw,32px);padding:0;list-style:none}
    [data-landing] .lg-step{padding-top:var(--lds-sp-4, 16px);border-top:1px solid #cfd7e6}
    [data-landing] .lg-step-n{font-size:var(--lds-fs-caption, 12px);font-weight:800;letter-spacing:.1em;color:#8b97ae}
    [data-landing] .lg-step b{display:block;margin:var(--lds-sp-2, 8px) 0 var(--lds-sp-2, 8px);font-size:var(--lds-fs-lg, 17px);font-weight:800;letter-spacing:-.01em}
    [data-landing] .lg-step p{color:var(--lg-sub);font-size:var(--lds-fs-body, 15px);line-height:1.65}

    /* ── 데모 ────────────────────────────────────────────── */
    [data-landing] .lg-demo-badges{display:flex;align-items:center;gap:var(--lds-sp-2, 8px);margin-top:var(--lds-sp-4, 16px)}
    [data-landing] .lg-demo-badge{padding:var(--lds-sp-1, 4px) var(--lds-sp-2, 8px);border-radius:var(--lds-r-full, 999px);background:#edf2ff;color:#2a50c4;font-size:var(--lds-fs-caption, 12px);font-weight:800}
    [data-landing] .lg-tabs{display:flex;gap:var(--lds-sp-2, 8px);margin-bottom:var(--lds-sp-4, 16px);padding-bottom:var(--lds-sp-1, 4px);overflow-x:auto;scrollbar-width:none}
    [data-landing] .lg-tabs::-webkit-scrollbar{display:none}
    [data-landing] .lg-tab{min-height:var(--lds-btn-h, 40px);padding:0 var(--lds-sp-5, 20px);border:1px solid #d7dce6;border-radius:var(--lds-r-full, 999px);background:#fff;color:#526078;font:inherit;font-size:var(--lds-fs-body, 15px);font-weight:700;cursor:pointer;white-space:nowrap;transition:background .16s ease,color .16s ease,border-color .16s ease}
    [data-landing] .lg-tab:hover{border-color:#b9c3d6}
    [data-landing] .lg-tab[aria-selected="true"]{background:#172033;border-color:#172033;color:#fff}
    [data-landing] .lg-demo-panelbox{padding:clamp(12px,2.4vw,24px);border:1px solid var(--lg-line);border-radius:var(--lds-r-xl, 24px);background:#fff}
    [data-landing] .lg-demo-panelbox .v2-settlement{margin:0}
    /* V2 셸은 1200px 이상에서 PC 사이드 레일(280px)을 padding-left로 비워 둔다. 랜딩 데모에는
       레일이 없으므로 그 자리를 비우면 패널 안에 빈 회색 기둥만 남는다. 데모 패널에서는 끈다. */
    @media (min-width:1200px){ [data-landing] .lg-demo-panelbox .v2-design{padding-left:0 !important} }
    [data-landing] .lg-demo-tabpanel{min-height:320px}
    /* 데모 패널은 실제 화면 컴포넌트를 그대로 그린다. 정산 화면 CSS는 .v2-design 스코프
       아래에서만 매칭되므로(design.css·screens.css) 정산 패널이 그 스코프를 스스로 갖는다.
       다만 그 클래스가 걸리면 html/body/#root가 100%·overflow:hidden이 되어 랜딩 페이지가
       스크롤되지 않으므로, 랜딩이 떠 있는 동안만 그 전역 고정을 되돌린다.
       데모에 딸려오는 앱 셸 요소(메뉴 FAB)는 숨기고, 상단 바는 페이지 헤더가 아니라 패널 안의
       미리보기이므로 sticky를 풀어 랜딩 헤더 밑에 겹쳐 뜨지 않게 한다. */
    [data-landing] .lg-demo-tabpanel .weekday-label{visibility:visible!important;opacity:1!important}.lg-demo-tabpanel .bp-fab,
    [data-landing] .lg-demo-tabpanel .bp-menu-fab,[data-landing] .lg-demo-tabpanel .bp-home-menu-fab{display:none !important}
    html:has([data-landing]) .lg-demo-tabpanel .bp-header,
    html:has([data-landing]) .lg-demo-tabpanel .v2-page-header,
    html:has([data-landing]) .lg-demo-tabpanel .v2-dest-page > .bp-app-shell > .v2-page-header{position:static !important;top:auto !important}
    html:has([data-landing]),html:has([data-landing]) body,html:has([data-landing]) #root{height:auto !important;max-height:none !important;overflow:visible !important;overscroll-behavior:auto !important}
    html:has([data-landing]){scroll-behavior:smooth;scroll-padding-top:var(--lds-sp-16, 64px)}
    @media (prefers-reduced-motion: reduce) { html:has([data-landing]){scroll-behavior:auto} }

    /* ── (i) 안내 말풍선 ─────────────────────────────────── */
    [data-landing] .lg-info-wrap{position:relative;display:inline-block;vertical-align:middle}
    [data-landing] .lg-info{position:relative;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1px solid #b9c2d4;border-radius:50%;background:#fff;color:#526078;font:inherit;font-size:var(--lds-fs-caption, 12px);font-weight:800;line-height:1;cursor:pointer;padding:0}
    [data-landing] .lg-info::before{content:"";position:absolute;inset:-13px}
    [data-landing] .lg-info-pop{display:none;position:absolute;left:50%;top:24px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(260px,calc(100vw - 16px));padding:var(--lds-sp-3, 12px) var(--lds-sp-3, 12px);border:1px solid #e6e9f0;border-radius:var(--lds-r-md, 10px);background:#172033;color:#fff;font-size:var(--lds-fs-caption, 12px);font-weight:500;line-height:1.55;text-align:left;box-shadow:0 10px 30px #1b2c4833;white-space:normal}
    [data-landing] .lg-info-wrap:hover .lg-info-pop,[data-landing] .lg-info-wrap:focus-within .lg-info-pop,[data-landing] .lg-info-wrap.open .lg-info-pop{display:block}

    /* ── 마지막 CTA ──────────────────────────────────────── */
    [data-landing] .lg-final-card{display:flex;align-items:center;justify-content:space-between;gap:clamp(22px,4vw,56px);flex-wrap:wrap;
      padding:clamp(26px,4.5vw,56px);border-radius:clamp(20px,3vw,30px);
      background:radial-gradient(125% 150% at 88% -20%,#2b3b69 0%,#172033 58%);color:#fff}
    [data-landing] .lg-final-card h2{margin:var(--lds-sp-3, 12px) 0 var(--lds-sp-3, 12px);font-size:clamp(22px,2.7vw,32px);font-weight:800;letter-spacing:-.03em;line-height:1.24}
    [data-landing] .lg-final-card p{max-width:30em;color:#c3cede;font-size:var(--lds-fs-body, 15px);line-height:1.7}
    [data-landing] .lg-final-card .lg-eyebrow{color:#8fa9ef}
    [data-landing] .lg-final-actions{display:flex;flex-wrap:wrap;gap:var(--lds-sp-3, 12px)}

    /* ── 푸터 ────────────────────────────────────────────── */
    [data-landing] .lg-foot{border-top:1px solid var(--lg-line);background:var(--lg-band)}
    [data-landing] .lg-foot-in{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--lds-sp-3, 12px) var(--lds-sp-6, 24px);flex-wrap:wrap;padding-top:var(--lds-sp-6, 24px);padding-bottom:var(--lds-sp-8, 32px)}
    [data-landing] .lg-foot-brand{font-size:var(--lds-fs-sm, 13px);font-weight:800;letter-spacing:.01em}
    [data-landing] .lg-foot-note{max-width:44em;color:#8a94a8;font-size:var(--lds-fs-caption, 12px);line-height:1.65}

    /* ── 반응형 ──────────────────────────────────────────── */
    @media (max-width:1023px){
      [data-landing] .lg-hero{grid-template-columns:minmax(0,1fr);gap:clamp(26px,5vw,44px)}
      [data-landing] .lg-hero-visual{width:100%;max-width:540px;margin:0 auto}
      [data-landing] .lg-steps{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @media (max-width:860px){
      [data-landing] .lg-values{grid-template-columns:minmax(0,1fr);gap:var(--lds-sp-6, 24px)}
    }
    @media (max-width:600px){
      [data-landing] .lg-top-in{min-height:56px}
      [data-landing] .lg-h1{font-size:clamp(30px,8.4vw,40px)}
      [data-landing] .lg-cta .lg-btn{flex:1 1 auto}
      [data-landing] .lg-steps{grid-template-columns:minmax(0,1fr);gap:var(--lds-sp-5, 20px)}
      [data-landing] .lg-final-actions .lg-btn{flex:1 1 auto}
      [data-landing] .lg-demo-badges{margin-top:var(--lds-sp-4, 16px)}
    }
    </style>
    <main data-landing class="lg-page">
    <span id="top"></span>
    <header class="lg-top" role="banner">
      <div class="lg-wrap lg-top-in">
        <a class="lg-brand" href="#top" aria-label="Let's Calendar 처음으로">
          <span class="lg-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true" focusable="false">
              <rect x="3" y="5.5" width="18" height="15" rx="4" fill="#ffffff" fill-opacity="0.96"></rect>
              <path d="M3.4 10.4h17.2" stroke="#2b52c0" stroke-width="1.7" stroke-linecap="round"></path>
              <path d="M8 3.4v3.4M16 3.4v3.4" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round"></path>
              <circle cx="8.4" cy="14.6" r="1.25" fill="#2b52c0"></circle>
              <circle cx="12" cy="14.6" r="1.25" fill="#6f8ce0"></circle>
            </svg>
          </span>
          <span class="lg-brand-name">Let's Calendar</span>
        </a>
        <nav class="lg-nav" aria-label="주 메뉴">
          <a href="#lg-values">특징</a>
          <a href="#lg-steps">이용 흐름</a>
          <a href="#lg-demo">데모</a>
        </nav>
        <div class="lg-top-tools">
          <button type="button" class="lg-tool" data-lg-search aria-label="통합검색" title="통합검색"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"></circle><path d="M16.5 16.5 21 21"></path></svg></button>
          <a class="lg-tool" href="${ME_HREF}" aria-label="마이페이지" title="마이페이지"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="3.8"></circle><path d="M5 20c1.3-3.5 4-5 7-5s5.7 1.5 7 5"></path></svg></a>
          <button type="button" class="lg-top-login" data-lg-gate>로그인</button>
          <button type="button" class="lg-tool lg-menu-btn" data-lg-menu aria-expanded="false" aria-controls="lg-mnav" aria-label="메뉴" title="메뉴"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16"></path></svg></button>
        </div>
      </div>
      <div class="lg-mnav" id="lg-mnav" data-lg-mnav hidden>
        <nav class="lg-wrap lg-mnav-in" aria-label="메뉴">
          <a href="#lg-values">특징</a>
          <a href="#lg-steps">이용 흐름</a>
          <a href="#lg-demo">데모</a>
          <a href="${ME_HREF}">마이페이지</a>
          <button type="button" data-lg-gate>로그인하고 시작하기</button>
        </nav>
      </div>
    </header>

    ${notice ? `<div class="lg-wrap" role="status" style="padding-top:12px;color:#a33b38;font-size:14px">${notice}</div>` : ''}

    <section class="lg-hero-band" aria-label="서비스 소개">
      <div class="lg-wrap lg-hero">
        <div class="lg-hero-copy">
          <p class="lg-eyebrow">모임의 처음부터 끝까지</p>
          <h1 class="lg-h1">모임 하나를<br>처음부터 끝까지,<br>한곳에서</h1>
          <p class="lg-lede">약속 날짜를 모아 정하고, 밥값을 1/N로 나누고, 그날의 사진을 다시 꺼내 봅니다. 모임마다 흩어져 있던 일을 렛츠 캘린더 한 곳에서 끝냅니다.</p>
          <div class="lg-cta">
            <a class="lg-btn lg-btn-primary lg-btn-lg" href="#lg-demo">데모로 둘러보기</a>
            <button type="button" class="lg-btn lg-btn-ghost lg-btn-lg" data-lg-login>로그인하고 시작하기</button>
          </div>
          <ul class="lg-points">
            <li>설치 없이 웹에서 바로</li>
            <li>데모는 로그인 없이 체험</li>
            <li>모임마다 따로 관리</li>
          </ul>
        </div>
        <div class="lg-hero-visual">
          <picture>
            <source srcset="${HERO_WEBP}" type="image/webp">
            <img src="${HERO_PNG}" width="1400" height="1120" alt="렛츠 캘린더를 표현한 3D 일러스트. 일정 핀이 꽂힌 투명한 달력, 반으로 나뉜 정산 동전, 모임 사진 폴라로이드가 함께 놓여 있습니다." fetchpriority="high" decoding="async" data-lds-blur>
          </picture>
        </div>
      </div>
    </section>

    <section class="lg-band lg-band--white" aria-labelledby="lg-values-title">
      <div class="lg-wrap lg-section">
        <div class="lg-head">
          <p class="lg-eyebrow">왜 렛츠 캘린더</p>
          <h2 id="lg-values-title">날짜를 잡는 일부터<br>사진을 모으는 일까지</h2>
          <p class="lg-head-sub">모임은 약속이 잡히는 순간 끝나지 않습니다. 그날의 지출과 사진, 다음 모임의 후기까지 이어지죠. 렛츠 캘린더는 그 흐름을 한 줄로 이어 붙입니다.</p>
        </div>
        <div class="lg-values">
          <article class="lg-value">
            <svg class="lg-value-icon" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3.5"></rect><path d="M8 3v4M16 3v4M3 10.5h18"></path><circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"></circle></svg>
            <p class="lg-value-kicker">01 일정 조율</p>
            <h3>누가 언제 되는지,<br>한눈에</h3>
            <p>멤버들이 표시한 가능한 날짜를 한 달력에 모읍니다. 모두가 되는 날이 어디인지 바로 보입니다.</p>
            <ul>
              <li>가능한 날짜 모아 보기</li>
              <li>날짜를 누르면 참석·장소·정산까지</li>
              <li>기념일은 매년 달력에 표시</li>
            </ul>
          </article>
          <article class="lg-value">
            <svg class="lg-value-icon" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.4"></circle><path d="M12 3.6v16.8"></path><path d="M12 12h8.4"></path></svg>
            <p class="lg-value-kicker">02 1/N 정산</p>
            <h3>지출만 적으면<br>정산은 끝</h3>
            <p>누가 얼마를 냈는지 기록하면 1/N로 나눠 누가 누구에게 얼마를 보낼지 계산합니다. 송금 안내까지 함께 보여요.</p>
            <ul>
              <li>지출 기록 → 자동 분배 계산</li>
              <li>월별·연도별 정산 요약</li>
              <li>모임 카드별로 따로 관리</li>
            </ul>
          </article>
          <article class="lg-value">
            <svg class="lg-value-icon" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5"></rect><circle cx="9" cy="10" r="1.5"></circle><path d="M3.8 17.2 9 13l3.6 2.8L16 13l4.2 3.4"></path></svg>
            <p class="lg-value-kicker">03 추억 공유</p>
            <h3>다녀온 날들이<br>다시 모입니다</h3>
            <p>모임 사진과 기념일이 날짜별로 쌓이고, 보관함에서 여행·모임 단위로 다시 펼쳐집니다.</p>
            <ul>
              <li>날짜·모임별 사진 정리</li>
              <li>기념일과 여행 기록</li>
              <li>필요할 때 다시 꺼내 보기</li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <section class="lg-band" aria-labelledby="lg-steps-title">
      <div class="lg-wrap lg-section">
        <div class="lg-head">
          <p class="lg-eyebrow">이용 흐름</p>
          <h2 id="lg-steps-title">네 단계면 모임이 끝까지 갑니다</h2>
          <p class="lg-head-sub">모임을 만들고, 날짜를 정하고, 정산하고, 추억을 남기는 순서 그대로 화면이 이어집니다.</p>
        </div>
        <ol class="lg-steps">
          <li class="lg-step"><span class="lg-step-n">STEP 01</span><b>모임 만들기</b><p>모임 이름을 정하고 멤버를 초대합니다. 모임마다 달력이 하나씩 생깁니다.</p></li>
          <li class="lg-step"><span class="lg-step-n">STEP 02</span><b>날짜 정하기</b><p>가능한 날짜를 표시하면 모두가 되는 날이 보입니다. 날짜를 눌러 일정을 확정합니다.</p></li>
          <li class="lg-step"><span class="lg-step-n">STEP 03</span><b>정산하기</b><p>지출을 기록하면 1/N로 나눠 누가 얼마를 보낼지 자동으로 계산됩니다.</p></li>
          <li class="lg-step"><span class="lg-step-n">STEP 04</span><b>추억 남기기</b><p>사진과 기념일을 모아 두고, 보관함에서 다시 꺼내 봅니다.</p></li>
        </ol>
      </div>
    </section>

    <section id="lg-demo" class="lg-band lg-band--white" aria-labelledby="lg-demo-title" style="scroll-margin-top:76px">
      <div class="lg-wrap lg-section">
        <div class="lg-head" style="margin-bottom:clamp(20px,3vw,32px)">
          <p class="lg-eyebrow">직접 눌러보세요</p>
          <h2 id="lg-demo-title">데모로 먼저 둘러보기</h2>
          <p class="lg-head-sub">달을 넘기고, 날짜를 눌러 일정을 열고, 정산과 사진까지 확인해 보세요. 가상의 모임 데이터로 실제 화면을 그대로 체험합니다.</p>
          <div class="lg-demo-badges">
            <span class="lg-demo-badge">데모 화면입니다</span>
            <span class="lg-info-wrap"><button type="button" class="lg-info" aria-label="데모 안내 보기" aria-expanded="false">i</button><span class="lg-info-pop" role="tooltip">가상의 모임 데이터로 실제 화면을 체험하는 데모입니다. 저장되지 않으며, 실제 모임 데이터가 아닙니다.</span></span>
          </div>
        </div>
        <div role="tablist" aria-label="데모 화면 선택" class="lg-tabs">
          <button type="button" class="lg-tab" role="tab" data-lg-demo-tab="calendar" aria-selected="true">달력</button>
          <button type="button" class="lg-tab" role="tab" data-lg-demo-tab="settlement" aria-selected="false">정산</button>
          <button type="button" class="lg-tab" role="tab" data-lg-demo-tab="memories" aria-selected="false">추억</button>
        </div>
        <div class="lg-demo-panelbox">
          <div data-lg-demo-panel="calendar" class="lg-demo-tabpanel" role="tabpanel"></div>
          <div data-lg-demo-panel="settlement" class="lg-demo-tabpanel v2-design" role="tabpanel" hidden></div>
          <div data-lg-demo-panel="memories" class="lg-demo-tabpanel" role="tabpanel" hidden></div>
        </div>
        <div data-lg-demo-toast role="status" style="min-height:20px;margin-top:10px;color:#526078;font-size:13px"></div>
      </div>
    </section>

    <section class="lg-band" aria-label="시작하기">
      <div class="lg-wrap lg-section">
        <div class="lg-final-card">
          <div>
            <p class="lg-eyebrow">시작하기</p>
            <h2>다음 모임은<br>렛츠 캘린더에서 준비하세요</h2>
            <p>Google 계정 또는 이메일로 로그인하면 내 모임과 달력이 바로 열립니다. 아직 둘러보는 중이라면 위 데모부터 확인해 보세요.</p>
          </div>
          <div class="lg-final-actions">
            <button type="button" class="lg-btn lg-btn-white lg-btn-lg" data-lg-login>로그인하고 시작하기</button>
            <a class="lg-btn lg-btn-quiet lg-btn-lg" href="#lg-demo">데모 먼저 보기</a>
          </div>
        </div>
      </div>
    </section>

    <footer class="lg-foot">
      <div class="lg-wrap lg-foot-in">
        <p class="lg-foot-brand">렛츠 캘린더</p>
        <p class="lg-foot-note">데모 화면의 모임·멤버·사진은 모두 가상의 샘플이며 실제 데이터가 아닙니다. 데모에서는 어떤 내용도 저장되지 않습니다.</p>
      </div>
    </footer>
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
  root.querySelectorAll('[data-lg-login], [data-lg-gate]').forEach((button) => {
    button.addEventListener('click', () => { showAuthGate(); });
  });

  // --- 헤더 검색(공통 SDK 검색 시트) · 모바일 메뉴 토글 ---
  const searchBtn = root.querySelector('[data-lg-search]');
  if (searchBtn) {
    searchBtn.addEventListener('click', () => {
      if (window.LetsAuth && typeof window.LetsAuth.openSearch === 'function') window.LetsAuth.openSearch();
      else root.querySelector('#lg-demo')?.scrollIntoView({ behavior: 'smooth' });
    });
  }
  const menuBtn = root.querySelector('[data-lg-menu]');
  const mnav = root.querySelector('[data-lg-mnav]');
  if (menuBtn && mnav) {
    const setOpen = (open) => {
      mnav.hidden = !open;
      mnav.classList.toggle('is-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
    };
    menuBtn.addEventListener('click', () => setOpen(mnav.hidden));
    mnav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  }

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
      // LDS v5.9 §32-6 뼈대 먼저 보이기 — 데모 모듈을 불러오는 동안 패널에 공용 스켈레톤을 보여 준다.
      const skelPanel = root.querySelector(`[data-lg-demo-panel="${tab}"]`);
      if (skelPanel && !skelPanel.children.length) {
        skelPanel.innerHTML = '<div class="lds-skeleton-group" aria-busy="true" aria-label="데모를 불러오는 중" style="padding:8px 4px">'
          + '<span class="lds-skeleton lds-skeleton--title" aria-hidden="true"></span>'
          + '<span class="lds-skeleton lds-skeleton--text" aria-hidden="true"></span>'
          + '<span class="lds-skeleton lds-skeleton--text" aria-hidden="true"></span>'
          + '<span class="lds-skeleton lds-skeleton--text" aria-hidden="true"></span>'
          + '<span class="lds-skeleton lds-skeleton--text" aria-hidden="true"></span></div>';
      }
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
