import { matchCalendarsForUser } from '../core/calendar-access-resolver.js';

function esc(value) {
  return String(value || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function renderCalendarChooser(root, {
  user = null,
  landing = { all: [], matched: [], lastActiveCalId: '' },
  onSelectCalendar,
  onSignOut
} = {}) {
  if (!root) return;
  const userName = String(user?.displayName || '').trim();
  const userEmail = String(user?.email || '').trim();
  const allCalendars = Array.isArray(landing?.all) ? landing.all : [];
  const initialMatched = Array.isArray(landing?.matched) ? landing.matched : [];
  const lastActiveCalId = String(landing?.lastActiveCalId || '').trim();
  const isAdmin = Boolean(landing?.isAdmin);
  const hasMultipleMatches = initialMatched.length > 1;

  root.dataset.booted = '0';
  root.innerHTML = `
    <style>.cal-check{appearance:none;-webkit-appearance:none;flex:none;width:22px;height:22px;margin:0;border:1.5px solid #cbd5e1;border-radius:6px;background:#fff center/14px no-repeat;cursor:pointer;vertical-align:middle}.cal-check:checked{background-color:#315bd6;border-color:#315bd6;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E")}.cal-check:focus-visible{outline:2px solid #315bd6;outline-offset:2px}</style>
    <main style="min-height:100svh;display:grid;place-items:center;padding:24px;background:#f6f7fb;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#172033">
      <section style="width:min(100%,460px);padding:28px;border:1px solid #e6e9f0;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1b2c4814">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;color:#71809a">LET'S CALENDAR</div>
        <h1 style="margin:10px 0 6px;font-size:24px">${hasMultipleMatches ? '캘린더를 선택해 주세요' : '참여 중인 캘린더 찾기'}</h1>
        <p data-chooser-subtitle style="margin:0 0 18px;color:#657188;line-height:1.55;font-size:14px">${
          hasMultipleMatches
            ? `${esc(userName || userEmail || '회원')}님이 여러 캘린더에 등록되어 있습니다. 들어갈 캘린더를 선택하세요.`
            : `${userName ? `<strong>${esc(userName)}</strong>` : '현재 계정'} 이름과 일치하는 캘린더를 찾지 못했습니다. 캘린더에 등록된 이름으로 찾거나 목록에서 선택해 주세요.`
        }</p>
        <div style="display:grid;gap:8px;margin-bottom:16px">
          <label style="display:grid;gap:6px;font-size:13px;font-weight:700">
            <span>내 이름(별칭)으로 찾기</span>
            <input data-name-filter type="search" value="${esc(userName)}" placeholder="예: 박영우, 영우" maxlength="80" style="height:44px;padding:0 12px;border:1px solid #d7dce6;border-radius:10px;font:inherit;font-size:16px">
          </label>
          <label data-save-name-wrap style="display:${hasMultipleMatches ? 'none' : 'flex'};align-items:center;gap:8px;font-size:13px;color:#526078;cursor:pointer">
            <input data-save-name type="checkbox" class="cal-check" ${!userName || !initialMatched.length ? 'checked' : ''}>
            <span>입력한 이름을 내 프로필에 저장해 다음부터 자동으로 들어가기</span>
          </label>
        </div>
        <div data-calendar-list style="display:grid;gap:10px"></div>
        <div style="height:1px;background:#e8ebf1;margin:18px 0"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px;color:#657188">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(userEmail || userName || '')}</span>
          <button type="button" data-signout style="flex-shrink:0;border:0;background:transparent;color:#3058be;font:inherit;font-weight:700;cursor:pointer;padding:6px 4px">로그아웃</button>
        </div>
      </section>
    </main>
  `;

  const listEl = root.querySelector('[data-calendar-list]');
  const filterInput = root.querySelector('[data-name-filter]');
  const saveNameCheckbox = root.querySelector('[data-save-name]');
  const signOutBtn = root.querySelector('[data-signout]');
  let busy = false;

  const renderCards = queryText => {
    const scored = matchCalendarsForUser(allCalendars, {
      userName: queryText,
      userEmail
    });
    const matched = scored.filter(cal => cal.matchedParticipants.length > 0);
    const ordered = !isAdmin && hasMultipleMatches
      ? (String(queryText || '').trim() ? matched : initialMatched)
      : [
          ...matched,
          ...scored.filter(cal => cal.matchedParticipants.length === 0)
        ];
    if (!ordered.length) {
      listEl.innerHTML = '<div style="padding:16px;border-radius:12px;background:#f7f8fc;color:#657188;font-size:14px">불러올 수 있는 캘린더가 없습니다.</div>';
      return;
    }
    listEl.innerHTML = ordered.map(cal => {
      const isMatch = cal.matchedParticipants.length > 0;
      const isRecent = lastActiveCalId && cal.id === lastActiveCalId;
      const matchedLabel = cal.matchedParticipants.map(p => p.name || p.shortName || '').filter(Boolean).join(', ');
      const memberCount = Array.isArray(cal.participants) ? cal.participants.length : 0;
      return `
        <button type="button" data-cal-id="${esc(cal.id)}" style="width:100%;text-align:left;padding:14px 16px;border:1px solid ${isMatch ? '#b6c7f6' : '#e6e9f0'};border-radius:14px;background:${isMatch ? '#f5f8ff' : '#fff'};cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;font:inherit;color:#172033">
          <span style="min-width:0;display:grid;gap:4px">
            <span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong style="font-size:16px">${esc(cal.title)}</strong>
              ${isMatch ? `<span style="padding:2px 8px;border-radius:999px;background:#dce6ff;color:#274cb0;font-size:12px;font-weight:700">${esc(matchedLabel)} 참여 중</span>` : ''}
              ${isRecent ? '<span style="padding:2px 8px;border-radius:999px;background:#eef1f6;color:#526078;font-size:12px;font-weight:700">최근 방문</span>' : ''}
            </span>
            <span style="font-size:13px;color:#657188;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cal.description || `참여자 ${memberCount}명`)}</span>
          </span>
          <span style="flex-shrink:0;color:#3058be;font-weight:800;font-size:14px">입장 →</span>
        </button>
      `;
    }).join('');

    listEl.querySelectorAll('[data-cal-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        const calId = btn.dataset.calId;
        const picked = ordered.find(item => item.id === calId);
        const typedName = String(filterInput?.value || '').trim();
        const shouldSaveName = Boolean(saveNameCheckbox?.checked && typedName && typedName !== userName);
        btn.style.opacity = '0.65';
        try {
          if (shouldSaveName && typeof user?.updateProfile === 'function') {
            await user.updateProfile({ displayName: typedName.slice(0, 80) }).catch(() => {});
          }
          await onSelectCalendar?.(calId, picked?.matchedParticipants?.[0]?.id || '');
        } finally {
          busy = false;
          btn.style.opacity = '';
        }
      });
    });
  };

  renderCards(userName);
  filterInput?.addEventListener('input', () => renderCards(filterInput.value));
  signOutBtn?.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      await onSignOut?.();
    } finally {
      busy = false;
    }
  });
  root.dataset.calendarChooser = '1';
}

/**
 * 계정에 배정되지 않은 캘린더 주소(?id=cw 등)로 들어왔을 때 보여 주는 안내 화면.
 * 빈 화면·권한 오류 대신 사유를 알리고, 열 수 있는(배정된) 캘린더로 바로 이동할 수 있게 한다.
 */
export function renderCalendarAccessNotice(root, {
  requestedCalendarId = '',
  landing = { all: [] },
  user = null,
  onSelectCalendar,
  onSignOut
} = {}) {
  if (!root) return;
  const allowedCalendars = Array.isArray(landing?.all) ? landing.all : [];
  const userName = String(user?.displayName || '').trim();
  const userEmail = String(user?.email || '').trim();
  const requestedLabel = requestedCalendarId ? ` (id: ${esc(requestedCalendarId)})` : '';
  const message = allowedCalendars.length
    ? '요청하신 캘린더는 이 계정에 배정되어 있지 않습니다. 아래에서 열 수 있는 캘린더를 선택해 주세요.'
    : '요청하신 캘린더는 이 계정에 배정되어 있지 않습니다. 관리자에게 캘린더 배정을 요청해 주세요.';

  root.dataset.booted = '0';
  root.innerHTML = `
    <main style="min-height:100svh;display:grid;place-items:center;padding:24px;background:#f6f7fb;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;color:#172033">
      <section style="width:min(100%,460px);padding:28px;border:1px solid #e6e9f0;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1b2c4814">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;color:#71809a">LET'S CALENDAR</div>
        <h1 style="margin:10px 0 6px;font-size:24px">이 캘린더는 열 수 없습니다</h1>
        <p style="margin:0 0 18px;color:#657188;line-height:1.55;font-size:14px">${esc(requestedLabel)}${esc(message)}</p>
        <div data-allowed-list style="display:grid;gap:10px"></div>
        <div style="height:1px;background:#e8ebf1;margin:18px 0"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px;color:#657188">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(userEmail || userName || '')}</span>
          <button type="button" data-signout style="flex-shrink:0;border:0;background:transparent;color:#3058be;font:inherit;font-weight:700;cursor:pointer;padding:6px 4px">로그아웃</button>
        </div>
      </section>
    </main>
  `;

  const listEl = root.querySelector('[data-allowed-list]');
  const signOutBtn = root.querySelector('[data-signout]');
  let busy = false;
  if (allowedCalendars.length) {
    listEl.innerHTML = allowedCalendars.map(cal => `
      <button type="button" data-cal-id="${esc(cal.id)}" style="width:100%;text-align:left;padding:14px 16px;border:1px solid #b6c7f6;border-radius:14px;background:#f5f8ff;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;font:inherit;color:#172033">
        <span style="min-width:0;display:grid;gap:4px">
          <strong style="font-size:16px">${esc(cal.title)}</strong>
          <span style="font-size:13px;color:#657188;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cal.description || '')}</span>
        </span>
        <span style="flex-shrink:0;color:#3058be;font-weight:800;font-size:14px">입장 →</span>
      </button>
    `).join('');
    listEl.querySelectorAll('[data-cal-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        btn.style.opacity = '0.65';
        try {
          await onSelectCalendar?.(btn.dataset.calId, '');
        } finally {
          busy = false;
          btn.style.opacity = '';
        }
      });
    });
  } else {
    listEl.innerHTML = `
      <div style="padding:14px 16px;border-radius:12px;background:#f7f8fc;color:#526078;font-size:14px;line-height:1.55">지금은 이 계정에 배정된 캘린더가 없습니다. 관리자가 배정한 뒤 다시 확인해 주세요.</div>
      <button type="button" data-retry style="width:100%;min-height:44px;border:1px solid #d7dce6;border-radius:12px;background:#fff;color:#3058be;font:inherit;font-weight:700;cursor:pointer">다시 확인</button>
    `;
    listEl.querySelector('[data-retry]')?.addEventListener('click', () => window.location.reload());
  }
  signOutBtn?.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try { await onSignOut?.(); } finally { busy = false; }
  });
  root.dataset.calendarAccessNotice = '1';
}
