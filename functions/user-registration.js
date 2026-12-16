'use strict';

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
        createdAt: now,
        updatedAt: now
      };
      tx.create(accessRef, row);
      tx.create(registrationRef, {
        ...row,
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
    const text = [
      '렛츠 캘린더 신규 가입 알림',
      `가입 시각: ${dateLabel} (KST)`,
      `이름: ${displayName || '(미입력)'}`,
      `이메일: ${email || '(미제공)'}`,
      `가입 방식: ${providerIds.join(', ')}`,
      `계정 ID: ${user.uid}`
    ].join('\n');
    const html = `<h2>렛츠 캘린더 신규 가입</h2><p>가입 시각: ${dateLabel} (KST)</p><p>이름: ${escapeHtml(displayName || '(미입력)')}</p><p>이메일: ${escapeHtml(email || '(미제공)')}</p><p>가입 방식: ${escapeHtml(providerIds.join(', '))}</p><p>계정 ID: ${escapeHtml(user.uid)}</p>`;
    try {
      let providerMessageId = '';
      if (isEmailDeliveryConfigured({ apiKey, from })) {
        providerMessageId = await sendResendMail({
          apiKey, from, subject: '렛츠 캘린더 신규 가입 알림', html, text,
          idempotencyKey: `moyeora-registration-${user.uid}`
        });
      } else if (isNaverSmtpConfigured({ account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword })) {
        providerMessageId = await sendNaverSmtpMail({
          account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword,
          subject: '렛츠 캘린더 신규 가입 알림', html, text, dateKey: `signup-${user.uid}`, messageIdKey: `registration-${user.uid}`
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
      const rows = registrations.map(row => {
        const user = users.get(row.uid);
        return {
          uid: row.uid,
          email: row.email || user?.email || '',
          displayName: row.displayName || user?.displayName || '',
          providerIds: Array.isArray(row.providerIds) ? row.providerIds : [],
          createdAt: Number(row.createdAt) || Date.parse(user?.metadata?.creationTime || '') || 0,
          lastSignInAt: Date.parse(user?.metadata?.lastSignInTime || '') || 0,
          active: row.disabled !== true && row.active !== false && user?.disabled !== true,
          emailStatus: row.emailStatus || 'unknown',
          emailError: row.emailError || ''
        };
      });
      res.status(200).json({ ok: true, users: rows });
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
      if (String(user.email || '').toLowerCase() === MEDIA_BRIEF_RECIPIENT.toLowerCase()) {
        res.status(403).json({ ok: false, message: '관리자 알림 계정은 이 화면에서 탈퇴 처리할 수 없습니다.' });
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

  return {
    onRegisteredAccountCreate,
    listRegisteredUsers,
    adminDisableRegisteredUser
  };
}

module.exports = { createUserRegistrationFunctions };
