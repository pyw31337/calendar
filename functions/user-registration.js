'use strict';

const { createCalendarNameMatcher, isLookupableName, summarizeCalendarDoc } = require('./calendar-name-match');

// 관리자 계정은 참여자 명단과 무관하게 항상 이용할 수 있다 (src/core/calendar-access-resolver.js 와 동일).
const EXTRA_ADMIN_EMAILS = ['pyw31337@gmail.com'];
// 가입 화면의 "이 이름이 어느 캘린더와 맞는지" 조회를 IP당 이 횟수로 제한한다.
const NAME_LOOKUP_WINDOW_MS = 10 * 60 * 1000;
const NAME_LOOKUP_MAX_REQUESTS = 60;

/**
 * Create Auth registration trigger and admin user-management Cloud Functions.
 * Keeps member access provisioning and admin revocation out of functions/index.js.
 */
function createUserRegistrationFunctions({
  seoulFunctions,
  seoulTriggerFunctions,
  getAuth,
  getFirestore,
  RESEND_API_KEY,
  MEDIA_BRIEF_FROM,
  NAVER_SMTP_APP_PASSWORD,
  MEDIA_BRIEF_RECIPIENT,
  NAVER_SMTP_ACCOUNT,
  isEmailDeliveryConfigured,
  isNaverSmtpConfigured,
  sendResendMail,
  sendNaverSmtpMail,
  escapeHtml,
  setAdminCorsHeaders,
  checkAdminAuthRateLimit,
  recordAdminAuthResult,
  getStoredAdminPasswordHash,
  sha256Hex
}) {
  async function isAccountManagerRequest(req) {
    const header = String(req.get('Authorization') || '');
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return false;
    try {
      const decoded = await getAuth().verifyIdToken(match[1], true);
      return decoded.email_verified === true
        && String(decoded.email || '').toLowerCase() === MEDIA_BRIEF_RECIPIENT.toLowerCase();
    } catch (_) {
      return false;
    }
  }

  async function verifyAdminMemberRequest(req, res) {
    setAdminCorsHeaders(res);
    if (req.method === 'OPTIONS') { res.status(204).send(''); return false; }
    if (req.method !== 'POST') { res.status(405).json({ ok: false }); return false; }
    const password = req.body && req.body.password;
    if (typeof password !== 'string' || !password.trim()) {
      res.status(400).json({ ok: false, message: 'password is required' });
      return false;
    }
    const rateState = await checkAdminAuthRateLimit(req.ip);
    if (rateState.blocked) {
      res.status(429).json({ ok: false, message: '너무 많은 시도가 있었습니다. 잠시 후 다시 시도해 주세요.' });
      return false;
    }
    const matches = sha256Hex(password.trim()) === await getStoredAdminPasswordHash();
    await recordAdminAuthResult(rateState, matches);
    if (!matches) {
      res.status(401).json({ ok: false, message: '관리자 비밀번호가 올바르지 않습니다.' });
      return false;
    }
    if (!(await isAccountManagerRequest(req))) {
      res.status(403).json({ ok: false, message: '회원 관리는 관리자 인증 계정에서만 사용할 수 있습니다.' });
      return false;
    }
    return true;
  }

  const nameMatcher = createCalendarNameMatcher({ getFirestore });

  function isAdminEmail(email) {
    const normalized = String(email || '').trim().toLowerCase();
    return Boolean(normalized) && (
      normalized === String(MEDIA_BRIEF_RECIPIENT || '').toLowerCase() || EXTRA_ADMIN_EMAILS.includes(normalized)
    );
  }

  // 고정 윈도우 방식 IP 제한. 문서는 Admin SDK 만 건드린다 (firestore.rules 기본 거부).
  async function takeNameLookupSlot(ip) {
    const docId = String(ip || 'unknown').replace(/[^a-zA-Z0-9.:_-]/g, '_').slice(0, 200) || 'unknown';
    const ref = getFirestore().collection('nameLookupAttempts').doc(docId);
    const now = Date.now();
    return getFirestore().runTransaction(async tx => {
      const snap = await tx.get(ref);
      const data = snap.exists ? snap.data() : null;
      const withinWindow = data && data.windowStart && (now - data.windowStart) < NAME_LOOKUP_WINDOW_MS;
      const count = withinWindow ? (data.count || 0) : 0;
      if (count >= NAME_LOOKUP_MAX_REQUESTS) return false;
      tx.set(ref, { count: count + 1, windowStart: withinWindow ? data.windowStart : now });
      return true;
    });
  }

  /**
   * 로그인 전 가입 화면용. 입력한 이름이 어느 캘린더 참여자와 맞는지 "캘린더 제목"만 돌려준다.
   * 참여자 명단·캘린더 ID 는 내보내지 않고, 너무 짧은 이름은 조회하지 않으며, IP당 횟수를 제한한다.
   */
  const lookupCalendarsByName = seoulFunctions().https.onRequest(async (req, res) => {
    setAdminCorsHeaders(res);
    if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
    if (req.method !== 'POST') { res.status(405).json({ ok: false, message: 'Method not allowed' }); return; }
    const name = req.body && req.body.name;
    if (typeof name !== 'string' || !isLookupableName(name)) {
      res.status(200).json({ ok: true, matches: [], tooShort: true });
      return;
    }
    try {
      if (!(await takeNameLookupSlot(req.ip))) {
        res.status(429).json({ ok: false, message: '잠시 후 다시 시도해 주세요.' });
        return;
      }
      const matches = await nameMatcher.match({ name });
      const titles = [...new Set(matches.map(item => item.title).filter(Boolean))];
      res.status(200).json({ ok: true, matches: titles.map(title => ({ title })) });
    } catch (error) {
      console.error('lookupCalendarsByName failed:', error);
      res.status(500).json({ ok: false, message: '이름을 확인하지 못했습니다.' });
    }
  });

  const onRegisteredAccountCreate = seoulTriggerFunctions().runWith({
    secrets: [RESEND_API_KEY, MEDIA_BRIEF_FROM, NAVER_SMTP_APP_PASSWORD]
  }).auth.user().onCreate(async user => {
    const providerIds = Array.isArray(user.providerData) ? user.providerData.map(item => item.providerId).filter(Boolean) : [];
    if (!providerIds.length || providerIds.every(id => id === 'anonymous')) return null;

    // 이메일 가입은 계정 생성 직후에 클라이언트가 updateProfile 로 이름을 저장한다. 이 트리거는
    // 생성 즉시 돌기 때문에 그 전에 읽으면 이름이 비어 가입 기록과 알림 메일에 "(미입력)"이
    // 찍힌다. 이름이 비어 있는 비소셜 가입은 잠깐 기다리며 다시 읽는다.
    if (!String(user.displayName || '').trim() && providerIds.includes('password')) {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        try {
          const fresh = await getAuth().getUser(user.uid);
          if (String(fresh.displayName || '').trim()) { user = fresh; break; }
        } catch (_) { break; }
      }
    }

    // 가입은 승인 없이 바로 이용 가능하다. 다만 열 수 있는 캘린더는 "정규화한 전체 이름이 참여자와
    // 정확히 같고 3자 이상인 캘린더"로 제한한다(accountAccess.calendarDocIds). 두 글자 이름·부분
    // 이름은 자동 배정하지 않는다(성만 빼고 이름 두 글자로 남의 캘린더가 열리던 문제). 맞는
    // 캘린더가 없으면 빈 목록 = 어느 캘린더도 못 열고 관리자 배정 대기. 확인 중 오류가 나도 빈 목록.
    let calendarMatches = [];
    let nameCheckFailed = false;
    const adminAccount = isAdminEmail(user.email);
    if (!adminAccount) {
      try {
        calendarMatches = await nameMatcher.match({ name: user.displayName, email: user.email });
      } catch (error) {
        nameCheckFailed = true;
        console.error('name match failed:', error);
      }
    }
    const needsAssignment = !adminAccount && calendarMatches.length === 0;
    const matchedTitles = [...new Set(calendarMatches.map(item => item.title).filter(Boolean))];
    const calendarDocIds = [...new Set(calendarMatches.map(item => item.docId || `cal_${item.id}`))];

    const db = getFirestore();
    const accessRef = db.collection('accountAccess').doc(user.uid);
    const registrationRef = db.collection('userRegistrations').doc(user.uid);
    const now = Date.now();
    let isNew = false;
    await db.runTransaction(async tx => {
      const existing = await tx.get(accessRef);
      if (existing.exists) return;
      isNew = true;
      const row = {
        uid: user.uid,
        email: String(user.email || '').slice(0, 320),
        displayName: String(user.displayName || '').slice(0, 120),
        providerIds,
        active: true,
        ...(adminAccount ? {} : { calendarDocIds }),
        createdAt: now,
        updatedAt: now
      };
      tx.create(accessRef, row);
      tx.create(registrationRef, {
        ...row,
        matchedCalendars: matchedTitles,
        emailStatus: 'pending',
        disabled: false
      });
    });
    if (!isNew) return null;

    const apiKey = String(process.env.RESEND_API_KEY || RESEND_API_KEY.value() || '').trim();
    const from = String(process.env.MEDIA_BRIEF_FROM || MEDIA_BRIEF_FROM.value() || '').trim();
    const smtpPassword = String(process.env.NAVER_SMTP_APP_PASSWORD || NAVER_SMTP_APP_PASSWORD.value() || '').trim();
    const dateLabel = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(new Date(now));
    const displayName = String(user.displayName || '').slice(0, 120);
    const email = String(user.email || '').slice(0, 320);
    const assignedLabel = adminAccount ? '(관리자 계정 — 전체)' : (matchedTitles.join(', ') || '없음');
    const subject = needsAssignment ? '[배정 필요] 렛츠 캘린더 신규 가입' : '렛츠 캘린더 신규 가입 알림';
    const text = [
      '렛츠 캘린더 신규 가입 알림',
      `가입 시각: ${dateLabel} (KST)`,
      `이름: ${displayName || '(미입력)'}`,
      `배정된 캘린더: ${assignedLabel}`,
      ...(needsAssignment ? [
        nameCheckFailed ? '※ 이름 확인 중 오류가 나 배정하지 못했습니다.' : '※ 이름이 어느 캘린더 참여자와도 맞지 않아 지금은 어느 캘린더도 열 수 없습니다.',
        '관리자 > 회원 목록에서 이 가입자에게 캘린더를 배정해 주세요.'
      ] : []),
      `이메일: ${email || '(미제공)'}`,
      `가입 방식: ${providerIds.join(', ')}`,
      `계정 ID: ${user.uid}`
    ].join('\n');
    const html = `<h2>렛츠 캘린더 신규 가입</h2><p>가입 시각: ${dateLabel} (KST)</p><p>이름: ${escapeHtml(displayName || '(미입력)')}</p><p>배정된 캘린더: ${escapeHtml(assignedLabel)}</p>${needsAssignment ? '<p><b>어느 캘린더도 배정되지 않았습니다. 관리자 &gt; 회원 목록에서 캘린더를 배정해 주세요.</b></p>' : ''}<p>이메일: ${escapeHtml(email || '(미제공)')}</p><p>가입 방식: ${escapeHtml(providerIds.join(', '))}</p><p>계정 ID: ${escapeHtml(user.uid)}</p>`;
    try {
      let providerMessageId = '';
      if (isEmailDeliveryConfigured({ apiKey, from })) {
        providerMessageId = await sendResendMail({
          apiKey, from, subject, html, text,
          idempotencyKey: `moyeora-registration-${user.uid}`
        });
      } else if (isNaverSmtpConfigured({ account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword })) {
        providerMessageId = await sendNaverSmtpMail({
          account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword,
          subject, html, text, dateKey: `signup-${user.uid}`, messageIdKey: `registration-${user.uid}`
        });
      } else {
        await registrationRef.set({ emailStatus: 'not-configured', emailCheckedAt: Date.now() }, { merge: true });
        return null;
      }
      await registrationRef.set({ emailStatus: 'sent', emailSentAt: Date.now(), providerMessageId }, { merge: true });
    } catch (error) {
      console.error('Registration notification failed:', error);
      await registrationRef.set({ emailStatus: 'failed', emailError: String(error?.message || error).slice(0, 300), emailCheckedAt: Date.now() }, { merge: true });
    }
    return null;
  });

  const listRegisteredUsers = seoulFunctions().https.onRequest(async (req, res) => {
    if (!(await verifyAdminMemberRequest(req, res))) return;
    try {
      const snap = await getFirestore().collection('userRegistrations').orderBy('createdAt', 'desc').limit(500).get();
      const registrations = snap.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
      const users = new Map();
      let pageToken;
      do {
        const page = await getAuth().listUsers(1000, pageToken);
        for (const user of page.users) users.set(user.uid, user);
        pageToken = page.pageToken;
      } while (pageToken);
      const accessRefs = registrations.map(row => getFirestore().collection('accountAccess').doc(row.uid));
      const accessDocs = accessRefs.length ? await getFirestore().getAll(...accessRefs) : [];
      const accessByUid = new Map(accessDocs.map(doc => [doc.id, doc.exists ? doc.data() : null]));
      const calendarsSnap = await getFirestore().collection('calendars').get();
      const calendars = [];
      calendarsSnap.forEach(doc => {
        const summary = summarizeCalendarDoc(doc.id, doc.data());
        if (summary) calendars.push({ docId: summary.docId, title: summary.title });
      });
      const rows = registrations.map(row => {
        const user = users.get(row.uid);
        const access = accessByUid.get(row.uid);
        return {
          uid: row.uid,
          email: row.email || user?.email || '',
          displayName: row.displayName || user?.displayName || '',
          providerIds: Array.isArray(row.providerIds) ? row.providerIds : [],
          createdAt: Number(row.createdAt) || Date.parse(user?.metadata?.creationTime || '') || 0,
          lastSignInAt: Date.parse(user?.metadata?.lastSignInTime || '') || 0,
          active: row.disabled !== true && row.active !== false && user?.disabled !== true,
          // 관리자 판정은 서버의 단일 목록(MEDIA_BRIEF_RECIPIENT + EXTRA_ADMIN_EMAILS)으로 내려준다.
          isAdmin: isAdminEmail(row.email || user?.email || ''),
          emailStatus: row.emailStatus || 'unknown',
          emailError: row.emailError || '',
          // null = 제한 없음(기존·관리자 계정), 배열 = 배정된 캘린더 문서 ID
          calendarDocIds: access && Array.isArray(access.calendarDocIds) ? access.calendarDocIds : null
        };
      });
      res.status(200).json({
        ok: true,
        users: rows,
        calendars,
        notifyEmail: String(MEDIA_BRIEF_RECIPIENT || '')
      });
    } catch (error) {
      console.error('listRegisteredUsers failed:', error);
      res.status(500).json({ ok: false, message: '가입 이력을 불러오지 못했습니다.' });
    }
  });

  const adminDisableRegisteredUser = seoulFunctions().https.onRequest(async (req, res) => {
    if (!(await verifyAdminMemberRequest(req, res))) return;
    const { uid } = req.body || {};
    if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
      res.status(400).json({ ok: false, message: 'uid is required' });
      return;
    }
    try {
      const user = await getAuth().getUser(uid);
      if (isAdminEmail(user.email)) {
        res.status(403).json({ ok: false, message: '관리자 계정은 이 화면에서 탈퇴 처리할 수 없습니다.' });
        return;
      }
      const now = Date.now();
      await getFirestore().collection('accountAccess').doc(uid).set({ active: false, updatedAt: now }, { merge: true });
      await getFirestore().collection('userRegistrations').doc(uid).set({ active: false, disabled: true, disabledAt: now }, { merge: true });
      await getAuth().updateUser(uid, { disabled: true });
      await getAuth().revokeRefreshTokens(uid);
      res.status(200).json({ ok: true, uid, disabledAt: now });
    } catch (error) {
      console.error('adminDisableRegisteredUser failed:', error);
      res.status(500).json({ ok: false, message: '계정을 탈퇴 처리하지 못했습니다.' });
    }
  });

  // 관리자가 가입자에게 열 수 있는 캘린더를 배정한다. 빈 배열 = 어느 캘린더도 못 연다.
  const adminSetAccountCalendars = seoulFunctions().https.onRequest(async (req, res) => {
    if (!(await verifyAdminMemberRequest(req, res))) return;
    const { uid, calendarDocIds } = req.body || {};
    if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
      res.status(400).json({ ok: false, message: 'uid is required' });
      return;
    }
    if (!Array.isArray(calendarDocIds) || calendarDocIds.length > 200
      || !calendarDocIds.every(id => typeof id === 'string' && /^cal_[A-Za-z0-9_-]{1,64}$/.test(id))) {
      res.status(400).json({ ok: false, message: 'calendarDocIds must be an array of cal_ ids' });
      return;
    }
    try {
      const target = await getAuth().getUser(uid);
      if (isAdminEmail(target.email)) {
        res.status(403).json({ ok: false, message: '관리자 계정은 캘린더를 제한할 수 없습니다.' });
        return;
      }
      const ids = [...new Set(calendarDocIds)];
      const now = Date.now();
      const ref = getFirestore().collection('accountAccess').doc(uid);
      if (!(await ref.get()).exists) {
        res.status(404).json({ ok: false, message: '가입 정보를 찾을 수 없습니다.' });
        return;
      }
      await ref.set({ calendarDocIds: ids, updatedAt: now }, { merge: true });
      await getFirestore().collection('userRegistrations').doc(uid).set({ calendarDocIds: ids, assignedAt: now }, { merge: true });
      res.status(200).json({ ok: true, uid, calendarDocIds: ids });
    } catch (error) {
      console.error('adminSetAccountCalendars failed:', error);
      res.status(500).json({ ok: false, message: '캘린더를 배정하지 못했습니다.' });
    }
  });

  return {
    adminSetAccountCalendars,
    lookupCalendarsByName,
    onRegisteredAccountCreate,
    listRegisteredUsers,
    adminDisableRegisteredUser
  };
}

module.exports = { createUserRegistrationFunctions };
