const esc = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function errorText(error) {
  const code = String(error?.code || '');
  if (code.includes('email-already-in-use')) return '이미 가입된 이메일입니다. 로그인해 주세요.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return '이메일 또는 비밀번호를 확인해 주세요.';
  if (code.includes('weak-password')) return '비밀번호는 6자 이상 입력해 주세요.';
  if (code.includes('popup-blocked')) return '팝업이 차단됐습니다. 브라우저에서 팝업을 허용해 주세요.';
  if (code.includes('operation-not-allowed')) return '이메일/비밀번호 로그인이 아직 활성화되지 않았습니다. 잠시 후 다시 시도해 주세요.';
  return error?.message || '로그인 중 문제가 생겼습니다. 다시 시도해 주세요.';
}

export function renderAuthGate(root, authApi, status = 'signed-out') {
  if (!root) return;
  root.dataset.booted = '0';
  root.innerHTML = `
    <main style="min-height:100svh;display:grid;place-items:center;padding:24px;background:#f6f7fb;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#172033">
      <section style="width:min(100%,420px);padding:28px;border:1px solid #e6e9f0;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1b2c4814">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;color:#71809a">LET'S CALENDAR</div>
        <h1 style="margin:10px 0 6px;font-size:25px">로그인하고 시작하기</h1>
        <p style="margin:0 0 22px;color:#657188;line-height:1.55">가입한 계정으로 로그인하면 캘린더와 모임 정보를 볼 수 있습니다.</p>
        <div data-auth-notice style="margin-bottom:14px;color:#a33b38;font-size:14px" role="status">${status === 'disabled' ? '이 계정은 이용이 중지되었습니다.' : status === 'registration-pending' ? '가입 정보를 확인 중입니다. 잠시 후 새로고침해 주세요.' : status === 'unavailable' ? '로그인 서비스를 연결할 수 없습니다. 네트워크를 확인하고 다시 시도해 주세요.' : ''}</div>
        <div style="height:1px;background:#e8ebf1;margin:18px 0"></div>
        <div data-auth-mode style="display:flex;gap:8px;margin-bottom:16px">
          <button type="button" data-mode="login" style="flex:1;height:38px;border:0;border-radius:10px;background:#edf2ff;color:#3058be;font-weight:700;cursor:pointer">로그인</button>
          <button type="button" data-mode="signup" style="flex:1;height:38px;border:0;border-radius:10px;background:transparent;color:#69758a;font-weight:700;cursor:pointer">회원가입</button>
        </div>
        <form data-auth-form style="display:grid;gap:12px">
          <label data-name-wrap hidden style="display:grid;gap:6px;font-size:13px;font-weight:700">이름<input data-name autocomplete="name" maxlength="80" style="height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit"></label>
          <label style="display:grid;gap:6px;font-size:13px;font-weight:700">이메일<input data-email type="email" autocomplete="email" required style="height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit"></label>
          <label style="display:grid;gap:6px;font-size:13px;font-weight:700">비밀번호<input data-password type="password" autocomplete="current-password" minlength="6" required style="height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit"></label>
          <button data-submit type="submit" style="height:48px;margin-top:4px;border:0;border-radius:12px;background:#315bd6;color:#fff;font:inherit;font-weight:800;cursor:pointer">로그인</button>
        </form>
      </section>
    </main>`;

  const notice = root.querySelector('[data-auth-notice]');
  const form = root.querySelector('[data-auth-form]');
  const email = root.querySelector('[data-email]');
  const password = root.querySelector('[data-password]');
  const nameWrap = root.querySelector('[data-name-wrap]');
  const name = root.querySelector('[data-name]');
  const submit = root.querySelector('[data-submit]');
  let mode = 'login';
  const setBusy = busy => {
    submit.disabled = busy;
    submit.textContent = busy ? '잠시만요…' : mode === 'login' ? '로그인' : '회원가입';
  };
  const setMode = next => {
    mode = next;
    nameWrap.style.display = mode === 'signup' ? 'grid' : 'none';
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    root.querySelectorAll('[data-mode]').forEach(button => {
      const active = button.dataset.mode === mode;
      button.style.background = active ? '#edf2ff' : 'transparent';
      button.style.color = active ? '#3058be' : '#69758a';
    });
    submit.textContent = mode === 'login' ? '로그인' : '회원가입';
    notice.textContent = '';
  };
  root.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
  setMode('login');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    notice.textContent = '';
    setBusy(true);
    try {
      if (mode === 'signup') await authApi.createEmailAccount(email.value, password.value, name.value);
      else await authApi.signInWithEmail(email.value, password.value);
      window.location.reload();
    } catch (error) {
      notice.textContent = errorText(error);
      setBusy(false);
    }
  });
  if (status === 'registration-pending') {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '다시 확인';
    retry.style.cssText = 'width:100%;height:42px;margin-top:12px;border:1px solid #d7dce6;border-radius:10px;background:#fff;font:inherit;font-weight:700;cursor:pointer';
    retry.addEventListener('click', () => window.location.reload());
    form.after(retry);
  }
  root.dataset.authGate = '1';
}
