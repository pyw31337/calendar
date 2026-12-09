function errorText(error, provider = 'email') {
  const code = String(error?.code || '');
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

export function renderAuthGate(root, authApi, status = 'signed-out') {
  if (!root) return;
  root.dataset.booted = '0';
  root.innerHTML = `
    <style>.lauth-fab{display:none!important}</style>
    <main data-auth-gate style="min-height:100svh;display:grid;place-items:center;box-sizing:border-box;width:100%;padding:clamp(12px,4vw,24px);background:#f6f7fb;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#172033">
      <section style="box-sizing:border-box;width:min(100%,420px);min-width:0;padding:clamp(20px,6vw,28px);word-break:keep-all;border:1px solid #e6e9f0;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1b2c4814">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;color:#5a6780">렛츠 캘린더</div>
        <h1 style="margin:10px 0 6px;font-size:25px">로그인하고 시작하기</h1>
        <p style="margin:0 0 22px;color:#657188;line-height:1.55">약속 일정 조율부터 정산, 추억 공유까지 모임 하나를 처음부터 끝까지 한곳에서 관리합니다. 가입한 계정으로 로그인하면 내 캘린더와 모임을 볼 수 있습니다.</p>
        <div data-auth-notice style="margin-bottom:14px;color:#a33b38;font-size:14px" role="status">${status === 'disabled' ? '이 계정은 이용이 중지되었습니다.' : status === 'registration-pending' ? '이 계정은 아직 승인되지 않았습니다. 초대된 계정만 사용할 수 있습니다. 이메일 계정으로 로그인하거나 관리자에게 승인을 요청해 주세요.' : status === 'unavailable' ? '로그인 서비스를 연결할 수 없습니다. 네트워크를 확인하고 다시 시도해 주세요.' : ''}</div>
        <button type="button" data-google style="width:100%;height:48px;display:flex;align-items:center;justify-content:center;gap:10px;border:1px solid #d7dce6;border-radius:12px;background:#fff;color:#172033;font:inherit;font-size:15px;font-weight:700;cursor:pointer">${GOOGLE_MARK}<span>Google로 계속하기</span></button>
        <div style="display:flex;align-items:center;gap:12px;margin:18px 0;color:#5f6b7e;font-size:12px"><span style="height:1px;flex:1;background:#e8ebf1"></span><span>또는 이메일로 계속하기</span><span style="height:1px;flex:1;background:#e8ebf1"></span></div>
        <div data-auth-mode style="display:flex;gap:8px;margin-bottom:16px">
          <button type="button" data-mode="login" style="flex:1;height:44px;border:0;border-radius:10px;background:#edf2ff;color:#3058be;font-weight:700;cursor:pointer">로그인</button>
          <button type="button" data-mode="signup" style="flex:1;height:44px;border:0;border-radius:10px;background:transparent;color:#69758a;font-weight:700;cursor:pointer">회원가입</button>
        </div>
        <form data-auth-form style="display:grid;gap:12px">
          <label data-name-wrap hidden style="display:grid;gap:6px;font-size:13px;font-weight:700">이름<input data-name autocomplete="name" maxlength="80" style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"></label>
          <label style="display:grid;gap:6px;font-size:13px;font-weight:700">이메일<input data-email type="email" autocomplete="email" required style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"></label>
          <label style="display:grid;gap:6px;font-size:13px;font-weight:700">비밀번호<input data-password type="password" autocomplete="current-password" minlength="6" required style="box-sizing:border-box;width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px"></label>
          <div data-reset-wrap style="display:flex;justify-content:flex-end;margin:-10px 0 -8px"><button type="button" data-reset-password style="border:0;background:transparent;color:#526078;font:inherit;font-size:12px;font-weight:700;cursor:pointer;padding:0;min-height:44px">비밀번호를 잊으셨나요?</button></div>
          <button data-submit type="submit" style="height:48px;margin-top:4px;border:0;border-radius:12px;background:#315bd6;color:#fff;font:inherit;font-size:15px;font-weight:800;cursor:pointer">로그인</button>
        </form>
      </section>
    </main>`;

  const notice = root.querySelector('[data-auth-notice]');
  const googleButton = root.querySelector('[data-google]');
  const form = root.querySelector('[data-auth-form]');
  const email = root.querySelector('[data-email]');
  const password = root.querySelector('[data-password]');
  const nameWrap = root.querySelector('[data-name-wrap]');
  const name = root.querySelector('[data-name]');
  const resetWrap = root.querySelector('[data-reset-wrap]');
  const resetBtn = root.querySelector('[data-reset-password]');
  const submit = root.querySelector('[data-submit]');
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
    submit.textContent = busy ? '잠시만요…' : mode === 'login' ? '로그인' : '회원가입';
  };
  const setMode = (next, { clearNotice = true } = {}) => {
    mode = next;
    nameWrap.hidden = mode !== 'signup';
    nameWrap.style.display = mode === 'signup' ? 'grid' : 'none';
    name.required = mode === 'signup';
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
  if (resetParam === '1' && status === 'signed-out') {
    setNotice('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.', true);
  }
  googleButton?.addEventListener('click', async () => {
    setNotice('');
    setBusy(true);
    try {
      await authApi.signInWithGoogle();
      window.location.reload();
    } catch (error) {
      setNotice(errorText(error, 'google'));
      setBusy(false);
    }
  });
  resetBtn?.addEventListener('click', async () => {
    const targetEmail = String(email.value || '').trim();
    if (!targetEmail) {
      setNotice('비밀번호 재설정 메일을 받을 이메일을 먼저 입력해 주세요.');
      email.focus();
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
  form.addEventListener('submit', async event => {
    event.preventDefault();
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'signup') await authApi.createEmailAccount(email.value, password.value, name.value);
      else await authApi.signInWithEmail(email.value, password.value);
      window.location.reload();
    } catch (error) {
      setNotice(errorText(error, 'email'));
      setBusy(false);
    }
  });
  if (status === 'registration-pending' || status === 'disabled') {
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;margin-top:12px';
    if (status === 'registration-pending') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '다시 확인';
      retry.style.cssText = 'flex:1;height:42px;border:1px solid #d7dce6;border-radius:10px;background:#fff;font:inherit;font-weight:700;cursor:pointer';
      retry.addEventListener('click', () => window.location.reload());
      actions.appendChild(retry);
    }
    if (typeof authApi?.signOutRegisteredUser === 'function') {
      const signOutBtn = document.createElement('button');
      signOutBtn.type = 'button';
      signOutBtn.textContent = '다른 계정으로 로그인';
      signOutBtn.style.cssText = 'flex:1;height:42px;border:1px solid #d7dce6;border-radius:10px;background:#fff;color:#526078;font:inherit;font-weight:700;cursor:pointer';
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
