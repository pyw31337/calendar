function errorText(error, provider = 'email') {
  const code = String(error?.code || '');
  if (code.includes('missing-display-name')) return '이름을 입력해 주세요.';
  if (code.includes('display-name-not-saved')) return '이름을 저장하지 못해 가입을 완료하지 못했습니다. 다시 시도해 주세요.';
  if (code.includes('email-already-in-use')) return '이미 가입된 이메일입니다. 로그인해 주세요.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return '이메일 또는 비밀번호를 확인해 주세요.';
  if (code.includes('weak-password')) return '비밀번호는 6자 이상 입력해 주세요.';
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) return 'Google 로그인이 취소되었습니다.';
  if (code.includes('popup-blocked')) return '팝업이 차단됐습니다. 브라우저에서 팝업을 허용해 주세요.';
  if (code.includes('account-exists-with-different-credential')) return '이미 다른 로그인 방식으로 가입된 이메일입니다. 기존 방식으로 로그인해 주세요.';
  if (code.includes('unauthorized-domain')) return '현재 도메인이 Firebase Auth 승인 도메인에 등록되지 않았습니다.';
  if (code.includes('unauthorized-continue-uri')) return '비밀번호 재설정 링크의 도메인이 Firebase 승인 도메인에 없습니다. 관리자에게 문의해 주세요.';
  if (code.includes('too-many-requests')) return '요청이 너무 잦아 잠시 막혔습니다. 1~2분 뒤에 다시 시도해 주세요.';
  if (code.includes('invalid-email')) return '이메일 주소 형식을 확인해 주세요.';
  if (code.includes('network-request-failed')) return '네트워크 연결을 확인하고 다시 시도해 주세요.';
  if (code.includes('operation-not-allowed')) {
    return provider === 'google'
      ? 'Google 로그인이 아직 Firebase 콘솔에서 활성화되지 않았습니다. 이메일로 로그인하거나 관리자에게 문의해 주세요.'
      : '이메일/비밀번호 로그인이 아직 활성화되지 않았습니다. 잠시 후 다시 시도해 주세요.';
  }
  return error?.message || '로그인 중 문제가 생겼습니다. 다시 시도해 주세요.';
}

const GOOGLE_MARK = `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.96 10.71A5.41 5.41 0 0 1 3.68 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"/></svg>`;

// 비밀번호 보기(눈) 아이콘. EYE_ON은 "가려진 상태 — 누르면 보인다"는 뜻의 눈,
// EYE_OFF는 "보이는 상태 — 누르면 가려진다"는 뜻의 빗금 친 눈이다.
const EYE_ON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>`;

// 샘플 미리보기용 정적 일정. 실제 사용자 데이터가 아니며, 화면에도
// "샘플 화면입니다" 배지와 (i) 안내로 그 뜻을 밝힌다.
// 달은 접속한 달(연·월)을 그대로 쓰므로, 시간이 지나도 샘플이 낡은 달로
// 보이지 않는다. 날짜(6/12/19/24일)는 어느 달에나 있다.
const SAMPLE_NOW = new Date();
const SAMPLE_YEAR = SAMPLE_NOW.getFullYear();
const SAMPLE_MONTH = SAMPLE_NOW.getMonth();
const SAMPLE_EVENTS = [
  { day: 6, label: '송년 모임' },
  { day: 12, label: '정산 마감' },
  { day: 19, label: '사진 공유' },
  { day: 24, label: '크리스마스 모임' },
];

export function renderAuthGate(root, authApi, status = 'signed-out', opts = {}) {
  if (!root) return;
  root.dataset.booted = '0';
  // 랜딩에서 로그인 화면으로 전환했을 때만 "서비스 소개로 돌아가기" 버튼을
  // 보여준다. opts.onBack이 없으면 기존 동작과 완전히 동일하다.
  // (landing.js가 onBack으로 renderLanding을 다시 부른다. 순환 import를
  // 피하기 위해 auth-gate는 landing을 import하지 않고 콜백만 받는다.)
  const backButtonHtml = typeof opts?.onBack === 'function'
    ? `<button type="button" data-auth-back style="align-self:flex-start;min-height:44px;padding:0 12px;margin-bottom:4px;border:0;border-radius:10px;background:transparent;color:#526078;font:inherit;font-size:14px;font-weight:700;cursor:pointer">← 서비스 소개로 돌아가기</button>`
    : '';
  root.innerHTML = `
    <style>.lauth-fab{display:none!important}
    .cal-info-wrap{position:relative;display:inline-block;vertical-align:middle}
    .cal-info{position:relative;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1px solid #b9c2d4;border-radius:50%;background:#fff;color:#526078;font:inherit;font-size:12px;font-weight:800;line-height:1;cursor:pointer;padding:0}
    .cal-info::before{content:"";position:absolute;inset:-13px} /* 320px P1-2: 보이는 18px 유지, 터치 영역 44px */
    .cal-info-pop{display:none;position:absolute;left:50%;top:24px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(240px,calc(100vw - 16px));padding:10px 12px;border:1px solid #e6e9f0;border-radius:10px;background:#172033;color:#fff;font-size:12px;font-weight:500;line-height:1.55;text-align:left;box-shadow:0 10px 30px #1b2c4833;white-space:normal}
    .cal-info-wrap:hover .cal-info-pop,.cal-info-wrap:focus-within .cal-info-pop,.cal-info-wrap.open .cal-info-pop{display:block}
    .cal-sample-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;font-size:12px;text-align:center}
    .cal-sample-cal .dow{color:#8a94a8;font-weight:700;padding:4px 0}
    .cal-sample-cal .day{position:relative;aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:8px;color:#3c4a63}
    .cal-sample-cal .day.has-event{background:#edf2ff;color:#3058be;font-weight:800}
    .cal-sample-cal .day.has-event::after{content:"";position:absolute;left:50%;bottom:5px;transform:translateX(-50%);width:4px;height:4px;border-radius:50%;background:#3058be}
    /* LDS §30-5·§29-7 — 기본 체크박스 대신 커스텀 체크박스(22px, 터치 44px 라벨) */
    label[data-remember-wrap]{min-height:44px}
    .cal-check{appearance:none;-webkit-appearance:none;flex:none;width:22px;height:22px;margin:0;border:1.5px solid #cbd5e1;border-radius:6px;background:#fff center/14px no-repeat;cursor:pointer;transition:background-color .15s ease,border-color .15s ease;vertical-align:middle}
    .cal-check:checked{background-color:#315bd6;border-color:#315bd6;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E")}
    .cal-check:focus-visible{outline:2px solid #315bd6;outline-offset:2px}
    </style>
    <main data-auth-gate style="min-height:100svh;display:flex;flex-direction:column;align-items:center;gap:16px;box-sizing:border-box;width:100%;padding:clamp(12px,4vw,24px);background:#f6f7fb;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#172033">
      ${backButtonHtml}
      <section style="box-sizing:border-box;width:min(100%,420px);min-width:0;padding:clamp(20px,6vw,28px);word-break:keep-all;border:1px solid #e6e9f0;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1b2c4814">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;color:#5a6780">Let's Calendar</div>
        <h1 style="margin:10px 0 6px;font-size:25px">로그인하고 시작하기</h1>
        <p style="margin:0 0 22px;color:#657188;line-height:1.55">약속 일정 조율부터 정산, 추억 공유까지 모임 하나를 처음부터 끝까지 한곳에서 관리합니다. 가입한 계정으로 로그인하면 내 캘린더와 모임을 볼 수 있습니다.</p>
        <div data-auth-notice style="margin-bottom:14px;color:#a33b38;font-size:14px" role="status">${status === 'no-calendar' ? '이용할 수 있는 캘린더가 아직 없습니다. 관리자가 확인 후 캘린더를 배정하면 이용할 수 있습니다. 배정이 끝나면 "다시 확인"을 눌러 주세요.' : status === 'disabled' ? '이 계정은 이용이 중지되었습니다.' : status === 'registration-pending' ? '가입 확인 중입니다. 잠시 후 "다시 확인"을 눌러 주세요. 계속 같으면 관리자에게 문의해 주세요.' : status === 'unavailable' ? '로그인 서비스를 연결할 수 없습니다. 네트워크를 확인하고 다시 시도해 주세요.' : ''}</div>
        <div data-login-view>
          <button type="button" data-google style="width:100%;height:48px;display:flex;align-items:center;justify-content:center;gap:10px;border:1px solid #d7dce6;border-radius:12px;background:#fff;color:#172033;font:inherit;font-size:15px;font-weight:700;cursor:pointer">${GOOGLE_MARK}<span>Google로 계속하기</span></button>
          <div style="display:flex;align-items:center;gap:12px;margin:18px 0;color:#5f6b7e;font-size:12px"><span style="height:1px;flex:1;background:#e8ebf1"></span><span>또는 이메일로 계속하기</span><span style="height:1px;flex:1;background:#e8ebf1"></span></div>
          <div data-auth-mode style="display:flex;gap:8px;margin-bottom:16px">
            <button type="button" data-mode="login" style="flex:1;height:44px;border:0;border-radius:10px;background:#edf2ff;color:#3058be;font-weight:700;cursor:pointer">로그인</button>
            <button type="button" data-mode="signup" style="flex:1;height:44px;border:0;border-radius:10px;background:transparent;color:#69758a;font-weight:700;cursor:pointer">회원가입</button>
          </div>
          <form data-auth-form novalidate style="display:grid;gap:12px">
            <div data-name-wrap hidden style="display:grid;gap:6px;font-size:13px;font-weight:700">
              <label for="gather-signup-name">이름</label>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
                <input id="gather-signup-name" data-name autocomplete="name" maxlength="80" style="box-sizing:border-box;flex:1 1 150px;min-width:0;height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px">
                <span data-name-match aria-live="polite" style="display:none;flex-wrap:wrap;align-items:center;gap:6px"></span>
              </div>
              <div data-name-hint role="status" style="font-size:12px;font-weight:600;line-height:1.4;color:#657188">성함을 입력하면 참여 중인 캘린더를 확인해 드립니다.</div>
            </div>
            <label style="display:grid;gap:6px;font-size:13px;font-weight:700">이메일<input data-email type="email" autocomplete="email" required style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"></label>
            <label style="display:grid;gap:6px;font-size:13px;font-weight:700"><span>비밀번호 <span class="cal-info-wrap"><button type="button" class="cal-info" aria-label="비밀번호 규칙 보기" aria-expanded="false">i</button><span class="cal-info-pop" role="tooltip">비밀번호는 6자 이상으로 정해 주세요.</span></span></span><span style="position:relative;display:block"><input data-password type="password" autocomplete="current-password" minlength="6" required style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 52px 0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"><button type="button" data-toggle-password aria-label="비밀번호 보기" aria-pressed="false" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);width:44px;height:44px;display:flex;align-items:center;justify-content:center;border:0;background:transparent;color:#69758a;cursor:pointer">${EYE_ON}</button></span></label>
            <label data-confirm-wrap hidden style="display:grid;gap:6px;font-size:13px;font-weight:700">비밀번호 확인<span style="position:relative;display:block"><input data-password-confirm type="password" autocomplete="new-password" minlength="6" style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 52px 0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"><button type="button" data-toggle-password aria-label="비밀번호 보기" aria-pressed="false" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);width:44px;height:44px;display:flex;align-items:center;justify-content:center;border:0;background:transparent;color:#69758a;cursor:pointer">${EYE_ON}</button></span></label>
            <label data-remember-wrap style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#526078;cursor:pointer"><input data-remember type="checkbox" class="cal-check" checked> 로그인 상태 유지 <span class="cal-info-wrap"><button type="button" class="cal-info" aria-label="로그인 상태 유지 안내 보기" aria-expanded="false">i</button><span class="cal-info-pop" role="tooltip">이 기기에서 로그인 상태를 유지합니다. 체크를 해제하면 브라우저를 닫을 때 로그아웃됩니다.</span></span></label>
            <div data-reset-wrap style="display:flex;justify-content:flex-end;margin:-10px 0 -8px"><button type="button" data-reset-password style="border:0;background:transparent;color:#526078;font:inherit;font-size:12px;font-weight:700;cursor:pointer;padding:0;min-height:44px">비밀번호를 잊으셨나요?</button></div>
            <button data-submit type="submit" style="height:48px;margin-top:4px;border:0;border-radius:12px;background:#315bd6;color:#fff;font:inherit;font-size:15px;font-weight:800;cursor:pointer">로그인</button>
          </form>
        </div>
        <div data-reset-view hidden>
          <h2 style="margin:0 0 6px;font-size:19px">비밀번호 찾기</h2>
          <p style="margin:0 0 16px;color:#657188;font-size:14px;line-height:1.55">가입한 이메일로 비밀번호 재설정 메일을 보냅니다.</p>
          <form data-reset-form novalidate style="display:grid;gap:12px">
            <label style="display:grid;gap:6px;font-size:13px;font-weight:700">이메일<input data-reset-email type="email" autocomplete="email" required style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"></label>
            <button data-reset-submit type="submit" style="height:48px;border:0;border-radius:12px;background:#315bd6;color:#fff;font:inherit;font-size:15px;font-weight:800;cursor:pointer">재설정 메일 보내기</button>
            <button type="button" data-reset-back style="height:44px;border:1px solid #d7dce6;border-radius:10px;background:#fff;color:#526078;font:inherit;font-size:14px;font-weight:700;cursor:pointer">로그인으로 돌아가기</button>
          </form>
        </div>
      </section>
      <section data-sample-preview aria-label="샘플 미리보기" style="box-sizing:border-box;width:min(100%,420px);min-width:0;padding:clamp(20px,6vw,28px);word-break:keep-all;border:1px solid #e6e9f0;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1b2c4814">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <h2 style="margin:0;font-size:16px">샘플 미리보기</h2>
          <span style="font-size:12px;font-weight:800;color:#3058be;background:#edf2ff;border-radius:999px;padding:3px 8px">샘플 화면입니다</span>
          <span class="cal-info-wrap"><button type="button" class="cal-info" aria-label="샘플 미리보기 안내 보기" aria-expanded="false">i</button><span class="cal-info-pop" role="tooltip">샘플 일정입니다. 실제 데이터가 아니며, 로그인하면 내 캘린더와 모임이 보입니다.</span></span>
        </div>
        <div data-sample-month-title style="margin:14px 0 6px;font-size:14px;font-weight:800">2026년 12월</div>
        <div data-sample-month></div>
        <ul data-sample-events style="margin:12px 0 0;padding:0;list-style:none;display:grid;gap:6px;font-size:13px;color:#3c4a63"></ul>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:14px">
          <span style="font-size:12px;font-weight:700;color:#526078;background:#f1f3f8;border-radius:999px;padding:5px 10px">일정 조율</span>
          <span style="font-size:12px;font-weight:700;color:#526078;background:#f1f3f8;border-radius:999px;padding:5px 10px">정산</span>
          <span style="font-size:12px;font-weight:700;color:#526078;background:#f1f3f8;border-radius:999px;padding:5px 10px">추억 공유</span>
        </div>
      </section>
    </main>`;

  if (typeof opts?.onBack === 'function') {
    root.querySelector('[data-auth-back]')?.addEventListener('click', () => opts.onBack());
  }
  const notice = root.querySelector('[data-auth-notice]');
  const googleButton = root.querySelector('[data-google]');
  const form = root.querySelector('[data-auth-form]');
  const email = root.querySelector('[data-email]');
  const password = root.querySelector('[data-password]');
  const nameWrap = root.querySelector('[data-name-wrap]');
  const name = root.querySelector('[data-name]');
  const confirmWrap = root.querySelector('[data-confirm-wrap]');
  const confirmInput = root.querySelector('[data-password-confirm]');
  const rememberWrap = root.querySelector('[data-remember-wrap]');
  const remember = root.querySelector('[data-remember]');
  const resetWrap = root.querySelector('[data-reset-wrap]');
  const resetBtn = root.querySelector('[data-reset-password]');
  const submit = root.querySelector('[data-submit]');
  const loginView = root.querySelector('[data-login-view]');
  const resetView = root.querySelector('[data-reset-view]');
  const resetForm = root.querySelector('[data-reset-form]');
  const resetEmail = root.querySelector('[data-reset-email]');
  const resetSubmit = root.querySelector('[data-reset-submit]');
  const resetBack = root.querySelector('[data-reset-back]');
  let mode = 'login';
  const resetParam = (() => {
    try { return new URLSearchParams(globalThis.location?.search || '').get('reset'); } catch (_) { return null; }
  })();
  const setNotice = (message, isSuccess = false) => {
    notice.style.color = isSuccess ? '#1e6f43' : '#a33b38';
    notice.textContent = message || '';
  };
  const setBusy = busy => {
    submit.disabled = busy;
    if (googleButton) googleButton.disabled = busy;
    if (resetBtn) resetBtn.disabled = busy;
    if (resetSubmit) {
      resetSubmit.disabled = busy;
      resetSubmit.textContent = busy ? '보내는 중…' : '재설정 메일 보내기';
    }
    submit.textContent = busy ? '잠시만요…' : mode === 'login' ? '로그인' : '회원가입';
  };
  // 로그인/비밀번호 찾기 화면 전환. 재설정 화면에서는 로그인 폼을 숨기고,
  // 이메일 입력란에는 로그인 폼에 적었던 이메일을 미리 채워 둔다.
  const setView = next => {
    const isReset = next === 'reset';
    if (loginView) loginView.hidden = isReset;
    if (resetView) resetView.hidden = !isReset;
    if (isReset) {
      if (resetEmail && !resetEmail.value) resetEmail.value = String(email.value || '').trim();
      setNotice('');
      resetEmail?.focus();
    }
  };
  const setMode = (next, { clearNotice = true } = {}) => {
    mode = next;
    nameWrap.hidden = mode !== 'signup';
    nameWrap.style.display = mode === 'signup' ? 'grid' : 'none';
    name.required = mode === 'signup';
    confirmWrap.hidden = mode !== 'signup';
    confirmWrap.style.display = mode === 'signup' ? 'grid' : 'none';
    confirmInput.required = mode === 'signup';
    if (rememberWrap) rememberWrap.style.display = mode === 'login' ? 'flex' : 'none';
    if (resetWrap) resetWrap.style.display = mode === 'login' ? 'flex' : 'none';
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    root.querySelectorAll('[data-mode]').forEach(button => {
      const active = button.dataset.mode === mode;
      button.style.background = active ? '#edf2ff' : 'transparent';
      button.style.color = active ? '#3058be' : '#69758a';
    });
    submit.textContent = mode === 'login' ? '로그인' : '회원가입';
    if (clearNotice) setNotice('');
  };
  root.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
  setMode('login', { clearNotice: false });

  // 이름 확인: 입력한 이름이 어느 캘린더 참여자와 맞는지 서버에 물어, 맞으면 입력칸 오른쪽에
  // 매칭 캘린더를 보여 준다. 이름이 맞지 않아도 가입은 막지 않고(자동 승인), 가입 후 관리자가
  // 캘린더를 배정한다. 따라서 "실명이 아니면 이용할 수 없다" 같은 붉은 경고는 쓰지 않는다.
  const nameHint = root.querySelector('[data-name-hint]');
  const nameMatchBox = root.querySelector('[data-name-match]');
  const NAME_UNMATCHED_HINT = '이 이름으로 배정된 캘린더가 없습니다. 가입하면 관리자가 확인 후 캘린더를 배정합니다.';
  const nameCheck = { token: 0, timer: null, status: 'idle', titles: [], value: '' };
  const renderNameCheck = () => {
    if (nameCheck.status === 'matched') {
      nameHint.style.display = 'none';
      nameMatchBox.style.display = 'flex';
      nameMatchBox.replaceChildren(...nameCheck.titles.map(title => {
        const chip = document.createElement('span');
        chip.textContent = title;
        chip.style.cssText = 'padding:4px 10px;border-radius:999px;background:#dce6ff;color:#274cb0;font-size:12px;font-weight:700;white-space:nowrap';
        return chip;
      }));
      return;
    }
    nameMatchBox.style.display = 'none';
    nameMatchBox.replaceChildren();
    nameHint.style.display = 'block';
    nameHint.style.color = '#657188';
    if (nameCheck.status === 'unavailable') {
      nameHint.textContent = '지금은 이름을 확인할 수 없습니다. 가입하면 관리자가 확인 후 캘린더를 배정합니다.';
    } else if (nameCheck.status === 'short') {
      nameHint.textContent = '성함을 모두 입력해 주세요.';
    } else if (nameCheck.status === 'unmatched') {
      nameHint.textContent = NAME_UNMATCHED_HINT;
    } else {
      nameHint.textContent = '성함을 입력하면 참여 중인 캘린더를 확인해 드립니다.';
    }
  };
  const checkName = async value => {
    const token = ++nameCheck.token;
    const result = typeof authApi?.lookupCalendarsByName === 'function'
      ? await authApi.lookupCalendarsByName(value)
      : { status: 'unavailable', titles: [] };
    if (token !== nameCheck.token) return result; // 그 사이 이름이 바뀌었다면 화면은 건드리지 않는다
    Object.assign(nameCheck, { status: result.status, titles: result.titles || [], value });
    renderNameCheck();
    return result;
  };
  name.addEventListener('input', () => {
    clearTimeout(nameCheck.timer);
    nameCheck.token += 1;
    const value = String(name.value || '').trim();
    const normalizedLength = value.replace(/[\s·•._-]+/g, '').length;
    Object.assign(nameCheck, {
      status: normalizedLength > 0 && normalizedLength < 3 ? 'short' : 'idle',
      titles: [],
      value: ''
    });
    renderNameCheck();
    // 전체 이름이 3자 이상일 때만 서버에 묻는다(두 글자 이하 이름은 자동 매칭하지 않는다).
    if (normalizedLength < 3) return;
    nameCheck.timer = setTimeout(() => { checkName(value); }, 350);
  });
  renderNameCheck();
  if (resetParam === '1' && status === 'signed-out') {
    setNotice('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.', true);
  }
  // (i) 정보 마크: 호버·포커스는 CSS(:hover/:focus-within)로, 클릭·터치는
  // 아래 토글로 연다. 바깥 클릭·Escape으로 닫는다.
  // 320px P1-1: 툴팁이 뷰포트를 벗어나지 않게 클릭으로 열 때 위치를 클램프하고,
  // 화면 아래로 넘치면 위로 뒤집는다. (호버·포커스 경로에는 적용되지 않음 — 320px 터치 경로는 클릭 토글이다.)
  const clampInfoPop = (wrap) => {
    const pop = wrap.querySelector('.cal-info-pop');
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
  const closeInfoPops = () => root.querySelectorAll('.cal-info-wrap.open').forEach(wrap => {
    wrap.classList.remove('open');
    wrap.querySelector('.cal-info')?.setAttribute('aria-expanded', 'false');
    const pop = wrap.querySelector('.cal-info-pop');
    if (pop) pop.style.cssText = '';
  });
  root.querySelectorAll('.cal-info').forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation();
      const wrap = button.closest('.cal-info-wrap');
      const wasOpen = wrap?.classList.contains('open');
      closeInfoPops();
      if (wrap && !wasOpen) {
        wrap.classList.add('open');
        button.setAttribute('aria-expanded', 'true');
        clampInfoPop(wrap);
      }
    });
  });
  window.addEventListener('resize', () => root.querySelectorAll('.cal-info-wrap.open').forEach(clampInfoPop));
  document.addEventListener('click', closeInfoPops);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeInfoPops(); });
  // 비밀번호 보기(눈) 토글. 입력란 옆 버튼이 같은 래퍼 안의 input을 찾는다.
  root.querySelectorAll('[data-toggle-password]').forEach(button => {
    button.addEventListener('click', () => {
      const input = button.parentElement?.querySelector('input');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기');
      button.innerHTML = show ? EYE_OFF : EYE_ON;
      input.focus();
    });
  });
  // 샘플 미리보기: 2026년 12월 달력(요일 맞춤은 Date로 계산)과 샘플 일정 목록.
  const renderSamplePreview = () => {
    const monthEl = root.querySelector('[data-sample-month]');
    const eventsEl = root.querySelector('[data-sample-events]');
    const titleEl = root.querySelector('[data-sample-month-title]');
    if (!monthEl || !eventsEl) return;
    if (titleEl) titleEl.textContent = `${SAMPLE_YEAR}년 ${SAMPLE_MONTH + 1}월`;
    const firstDow = new Date(SAMPLE_YEAR, SAMPLE_MONTH, 1).getDay();
    const daysInMonth = new Date(SAMPLE_YEAR, SAMPLE_MONTH + 1, 0).getDate();
    const eventDays = new Map(SAMPLE_EVENTS.map(event => [event.day, event.label]));
    const dows = ['일', '월', '화', '수', '목', '금', '토'];
    let html = '<div class="cal-sample-cal">' + dows.map(dow => `<span class="dow">${dow}</span>`).join('');
    for (let i = 0; i < firstDow; i += 1) html += '<span></span>';
    for (let day = 1; day <= daysInMonth; day += 1) {
      html += `<span class="day${eventDays.has(day) ? ' has-event' : ''}">${day}</span>`;
    }
    html += '</div>';
    monthEl.innerHTML = html;
    const weekday = day => dows[new Date(SAMPLE_YEAR, SAMPLE_MONTH, day).getDay()];
    eventsEl.innerHTML = SAMPLE_EVENTS.map(event => `<li><b>${SAMPLE_MONTH + 1}월 ${event.day}일(${weekday(event.day)})</b> · ${event.label}</li>`).join('');
  };
  renderSamplePreview();
  // "로그인 상태 유지": Firebase 기본 지속 방식은 local(브라우저를 닫아도 유지)
  // 이므로, 체크 해제는 로그인 전에 setPersistence('session')으로 명시해야
  // 한다. 실패해도 로그인은 기본 방식으로 진행한다.
  const applyPersistence = async () => {
    try { await authApi.setAuthPersistence?.(remember?.checked === false ? 'session' : 'local'); } catch (_) {}
  };
  googleButton?.addEventListener('click', async () => {
    setNotice('');
    setBusy(true);
    try {
      await applyPersistence();
      await authApi.signInWithGoogle();
      window.location.reload();
    } catch (error) {
      setNotice(errorText(error, 'google'));
      setBusy(false);
    }
  });
  // 비밀번호 찾기: 별도 화면으로 전환한다. 예전처럼 이메일이 비었다고
  // 빨간 문구만 띄우지 않는다.
  resetBtn?.addEventListener('click', () => setView('reset'));
  resetBack?.addEventListener('click', () => setView('login'));
  resetForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const targetEmail = String(resetEmail.value || '').trim();
    if (!targetEmail) {
      setNotice('비밀번호 재설정 메일을 받을 이메일을 입력해 주세요.');
      resetEmail.focus();
      return;
    }
    if (!EMAIL_RE.test(targetEmail)) {
      setNotice('이메일 주소 형식을 확인해 주세요.');
      resetEmail.focus();
      return;
    }
    setNotice('');
    setBusy(true);
    try {
      await authApi.sendPasswordReset?.(targetEmail);
      setNotice('비밀번호 재설정 메일을 보냈습니다. 받은편지함에 없으면 스팸함(Junk)도 확인해 주세요. 링크는 1시간 동안 사용할 수 있습니다.', true);
    } catch (error) {
      setNotice(errorText(error, 'email'));
    } finally {
      setBusy(false);
    }
  });
  // 빈 제출·형식 오류를 브라우저 기본 영문 메시지 대신 한글로 직접 안내한다.
  // 폼에 novalidate를 달아 네이티브 말풍선을 끄고, 여기서 검사한다.
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const failValidation = (field, message) => {
    setNotice(message);
    // LDS v5.9 §32-4 흔들어 알리기 — 입력칸과 그 감싼 필드에 공용 셰이크
    const M = typeof window !== 'undefined' ? (window.LDSMotion || window.LdsMotion) : null;
    if (M && M.shake && field) M.shake(field.closest('.form-field, .field, .auth-field') || field);
    field?.focus();
    return false;
  };
  const validateAuthForm = () => {
    if (mode === 'signup' && !String(name.value || '').trim()) return failValidation(name, '이름을 입력해 주세요.');
    const targetEmail = String(email.value || '').trim();
    if (!targetEmail) return failValidation(email, '이메일을 입력해 주세요.');
    if (!EMAIL_RE.test(targetEmail)) return failValidation(email, '이메일 주소 형식을 확인해 주세요.');
    const pw = String(password.value || '');
    if (!pw) return failValidation(password, '비밀번호를 입력해 주세요.');
    // Firebase Auth의 약한 비밀번호 기준은 6자 이상이다(기존 errorText의
    // weak-password 문구와 minlength="6"과 일치).
    if (pw.length < 6) return failValidation(password, '비밀번호는 6자 이상 입력해 주세요.');
    if (mode === 'signup') {
      const cf = String(confirmInput.value || '');
      if (!cf) return failValidation(confirmInput, '비밀번호를 한 번 더 입력해 주세요.');
      if (cf !== pw) return failValidation(confirmInput, '비밀번호가 일치하지 않습니다. 다시 확인해 주세요.');
    }
    return true;
  };
  form.addEventListener('input', () => { if (notice.textContent) setNotice(''); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!validateAuthForm()) return;
    setNotice('');
    setBusy(true);
    try {
      await applyPersistence();
      if (mode === 'signup') {
        await authApi.createEmailAccount(email.value, password.value, name.value);
      }
      else await authApi.signInWithEmail(email.value, password.value);
      window.location.reload();
    } catch (error) {
      setNotice(errorText(error, 'email'));
      setBusy(false);
    }
  });
  if (status === 'registration-pending' || status === 'disabled' || status === 'no-calendar') {
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;margin-top:12px';
    if (status === 'registration-pending' || status === 'no-calendar') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '다시 확인';
      retry.style.cssText = 'flex:1;box-sizing:border-box;min-height:44px;height:auto;padding:6px 8px;line-height:1.35;font-size:14px;border:1px solid #d7dce6;border-radius:10px;background:#fff;font-weight:700;cursor:pointer';
      retry.addEventListener('click', () => window.location.reload());
      actions.appendChild(retry);
    }
    if (typeof authApi?.signOutRegisteredUser === 'function') {
      const signOutBtn = document.createElement('button');
      signOutBtn.type = 'button';
      signOutBtn.textContent = '다른 계정으로 로그인';
      signOutBtn.style.cssText = 'flex:1;box-sizing:border-box;min-height:44px;height:auto;padding:6px 8px;line-height:1.35;font-size:14px;border:1px solid #d7dce6;border-radius:10px;background:#fff;color:#526078;font-weight:700;cursor:pointer';
      signOutBtn.addEventListener('click', async () => {
        await authApi.signOutRegisteredUser();
        window.location.reload();
      });
      actions.appendChild(signOutBtn);
    }
    if (actions.children.length) form.after(actions);
  }
  root.dataset.authGate = '1';
}
