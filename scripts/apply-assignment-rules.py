import pathlib, re, sys
root = pathlib.Path('.')
def edit(path, pairs):
    p = root / path
    s = p.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            raise SystemExit(f'NOT FOUND in {path}: {old[:140]!r}')
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8')
    print('edited', path)
if 'resolveCalendarAssignment' in (root/'functions/calendar-name-match.js').read_text(encoding='utf-8'):
    print('already applied'); sys.exit(0)
edit('functions/calendar-name-match.js', [
    ("""function matchCalendarsByName(calendars, { name = '', email = '' } = {}) {
  if (!isLookupableName(name) && !String(email || '').trim()) return [];
  return (Array.isArray(calendars) ? calendars : [])
    .filter(calendar => (calendar.participants || []).some(participant => (
      doesPersonMatchParticipant({ name, email }, participant)
    )))
    .map(calendar => ({ id: calendar.id, title: calendar.title }));
}""",
     """function matchCalendarsByName(calendars, { name = '', email = '' } = {}) {
  return resolveCalendarAssignment(calendars, { name, email }).matches;
}

/**
 * 이름 기반 자동 배정 판정(하드 규칙, 2026-12-24). 이름이 여러 캘린더 또는 여러 참여자와
 * 겹치면(중복 이름) 자동 배정을 보류한다(held). 참여자 이메일과 가입 이메일이 정확히 같은
 * 캘린더가 있으면 이메일로 판단해 그 캘린더만 배정한다. 보류된 계정은 관리자가 이메일로
 * 본인을 확인해 배정하거나, 양쪽 배정을 제거한 뒤 다시 배정한다(런북 참조).
 */
function resolveCalendarAssignment(calendars, { name = '', email = '' } = {}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!isLookupableName(name) && !normalizedEmail) return { matches: [], held: false, reason: '' };
  const list = Array.isArray(calendars) ? calendars : [];
  const summarize = calendar => ({ id: calendar.id, title: calendar.title });
  if (normalizedEmail) {
    const emailMatches = list.filter(calendar => (calendar.participants || []).some(participant => (
      isActiveParticipant(participant)
      && String(participant.email || '').trim().toLowerCase() === normalizedEmail
    )));
    if (emailMatches.length) return { matches: emailMatches.map(summarize), held: false, reason: 'email' };
  }
  const nameMatched = list.map(calendar => ({
    calendar,
    count: (calendar.participants || []).filter(participant => doesPersonMatchParticipant({ name, email: '' }, participant)).length
  })).filter(entry => entry.count > 0);
  const participantCount = nameMatched.reduce((sum, entry) => sum + entry.count, 0);
  if (nameMatched.length > 1 || participantCount > 1) {
    return {
      matches: [], held: true, reason: 'duplicate-name',
      candidateTitles: nameMatched.map(entry => entry.calendar.title)
    };
  }
  return { matches: nameMatched.map(entry => summarize(entry.calendar)), held: false, reason: '' };
}"""),
    ("""    async match({ name = '', email = '' } = {}) {
      return matchCalendarsByName(await loadCalendars(), { name, email });
    },""",
     """    async match({ name = '', email = '' } = {}) {
      return matchCalendarsByName(await loadCalendars(), { name, email });
    },
    async matchDetailed({ name = '', email = '' } = {}) {
      return resolveCalendarAssignment(await loadCalendars(), { name, email });
    },"""),
    ("  matchCalendarsByName,", "  matchCalendarsByName,\n  resolveCalendarAssignment,"),
])
p = root/'functions/index.js'; s = p.read_text(encoding='utf-8')
s, n = re.subn(r"const DEFAULT_ADMIN_PASSWORD_HASH = '[^']*';[^\n]*\n", "// 관리자 기본 비밀번호 폴백 없음(하드 규칙, 2026-12-24). 저장된 해시가 없으면 관리자 비밀번호 로그인은 거부된다. 해시 설정은 docs/calendar-assignment-runbook.md 참조.\n", s)
assert n == 1, n
p.write_text(s, encoding='utf-8')
edit('functions/index.js', [
    ("return typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash) ? hash : DEFAULT_ADMIN_PASSWORD_HASH;",
     "return typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash) ? hash : null;"),
    ("async function sendResendMail({ apiKey, from, subject, html, text, idempotencyKey })",
     "async function sendResendMail({ apiKey, from, subject, html, text, idempotencyKey, to } )"),
    ("body: JSON.stringify({ from, to: [MEDIA_BRIEF_RECIPIENT], subject, html, text })",
     "body: JSON.stringify({ from, to: [to || MEDIA_BRIEF_RECIPIENT], subject, html, text })"),
    ("async function sendNaverSmtpMail({ account, appPassword, subject, html, text, dateKey, messageIdKey })",
     "async function sendNaverSmtpMail({ account, appPassword, subject, html, text, dateKey, messageIdKey, to } )"),
    ("      to: [MEDIA_BRIEF_RECIPIENT],", "      to: [to || MEDIA_BRIEF_RECIPIENT],"),
])
edit('functions/user-registration.js', [
    ("    let calendarMatches = [];", "    let calendarMatches = [];\n    let duplicateNameHeld = false;"),
    ("        calendarMatches = await nameMatcher.match({ name: user.displayName, email: user.email });",
     "        const detail = nameMatcher.matchDetailed\n          ? await nameMatcher.matchDetailed({ name: user.displayName, email: user.email })\n          : { matches: await nameMatcher.match({ name: user.displayName, email: user.email }) };\n        calendarMatches = detail.matches || [];\n        duplicateNameHeld = detail.held === true;"),
    ("        ...(adminAccount ? {} : { calendarDocIds }),",
     "        calendarDocIds: adminAccount ? [] : calendarDocIds,\n        fullAccess: adminAccount,"),
    ("const assignedLabel = adminAccount ? '(관리자 계정 — 전체)' : (matchedTitles.join(', ') || '없음');",
     "const assignedLabel = adminAccount ? '(관리자 계정 — 전체 접근 fullAccess)' : (matchedTitles.join(', ') || '없음');"),
    ("        nameCheckFailed ? '※ 이름 확인 중 오류가 나 배정하지 못했습니다.' : '※ 이름이 어느 캘린더 참여자와도 맞지 않아 지금은 어느 캘린더도 열 수 없습니다.',",
     "        duplicateNameHeld ? '※ 같은 이름이 여러 캘린더/참여자와 겹쳐 자동 배정을 보류했습니다. 이메일로 본인을 확인해 배정하거나, 양쪽 배정을 제거한 뒤 다시 배정해 주세요 (docs/calendar-assignment-runbook.md).' : nameCheckFailed ? '※ 이름 확인 중 오류가 나 배정하지 못했습니다.' : '※ 이름이 어느 캘린더 참여자와도 맞지 않아 지금은 어느 캘린더도 열 수 없습니다.',"),
    ("          // null = 제한 없음(기존·관리자 계정), 배열 = 배정된 캘린더 문서 ID\n          calendarDocIds: access && Array.isArray(access.calendarDocIds) ? access.calendarDocIds : null",
     "          // 하드 규칙: fullAccess === true 일 때만 전체 접근, 그 외에는 배열에 포함된 캘린더만.\n          // 필드 없음은 빈 배열로 내려준다(어느 캘린더도 열 수 없음).\n          fullAccess: Boolean(access && access.fullAccess === true),\n          calendarDocIds: access && Array.isArray(access.calendarDocIds) ? access.calendarDocIds : []"),
    ("  const adminSetAccountCalendars = seoulFunctions().https.onRequest(async (req, res) => {",
     "  const adminSetAccountCalendars = seoulFunctions().runWith({\n    secrets: [RESEND_API_KEY, MEDIA_BRIEF_FROM, NAVER_SMTP_APP_PASSWORD]\n  }).https.onRequest(async (req, res) => {"),
])
edit('functions/user-registration.js', [
    ("""      await registrationRef.set({ emailStatus: 'failed', emailError: String(error?.message || error).slice(0, 300), emailCheckedAt: Date.now() }, { merge: true });
    }
    return null;
  });""",
     """      await registrationRef.set({ emailStatus: 'failed', emailError: String(error?.message || error).slice(0, 300), emailCheckedAt: Date.now() }, { merge: true });
    }
    if (needsAssignment && email) {
      const waitSubject = '[렛츠 캘린더] 가입 완료 — 캘린더 배정 대기 중입니다';
      const waitText = [
        '렛츠 캘린더에 가입해 주셔서 감사합니다.',
        '',
        duplicateNameHeld
          ? '같은 이름이 여러 캘린더와 겹쳐 자동 배정을 보류했습니다. 관리자가 확인 후 배정해 드립니다.'
          : '아직 열 수 있는 캘린더가 배정되지 않았습니다. 관리자가 배정하면 메일로 알려 드립니다.',
        '배정이 완료될 때까지는 캘린더를 열 수 없습니다.'
      ].join('\\n');
      const waitHtml = `<h2>렛츠 캘린더 가입 완료</h2><p>${escapeHtml(waitText).replace(/\\n/g, '<br>')}</p>`;
      try {
        if (isEmailDeliveryConfigured({ apiKey, from })) {
          await sendResendMail({ apiKey, from, to: email, subject: waitSubject, html: waitHtml, text: waitText, idempotencyKey: `moyeora-assignment-waiting-${user.uid}` });
        } else if (isNaverSmtpConfigured({ account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword })) {
          await sendNaverSmtpMail({ account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword, to: email, subject: waitSubject, html: waitHtml, text: waitText, dateKey: `assignment-waiting-${user.uid}`, messageIdKey: `assignment-waiting-${user.uid}` });
        }
        await registrationRef.set({ assignmentWaitingEmailStatus: 'sent', assignmentWaitingEmailSentAt: Date.now() }, { merge: true });
      } catch (error) {
        console.error('Assignment waiting mail failed:', error);
        await registrationRef.set({ assignmentWaitingEmailStatus: 'failed', assignmentWaitingEmailError: String(error?.message || error).slice(0, 300) }, { merge: true });
      }
    }
    return null;
  });"""),
])
edit('functions/user-registration.js', [
    ("""      await ref.set({ calendarDocIds: ids, updatedAt: now }, { merge: true });
      await getFirestore().collection('userRegistrations').doc(uid).set({ calendarDocIds: ids, assignedAt: now }, { merge: true });
      res.status(200).json({ ok: true, uid, calendarDocIds: ids });""",
     """      await ref.set({ calendarDocIds: ids, updatedAt: now }, { merge: true });
      await getFirestore().collection('userRegistrations').doc(uid).set({ calendarDocIds: ids, assignedAt: now }, { merge: true });
      if (ids.length && target.email) {
        try {
          const calDocs = await getFirestore().getAll(...ids.map(id => getFirestore().collection('calendars').doc(id)));
          const assigned = calDocs.map((doc, index) => {
            const summary = doc.exists ? summarizeCalendarDoc(doc.id, doc.data()) : null;
            const calId = summary?.id || ids[index].replace(/^cal_/, '');
            return { title: summary?.title || calId, url: `https://pyw31337.github.io/calendar/app/${calId}/` };
          });
          const subject = '[렛츠 캘린더] 캘린더 배정이 완료되었습니다';
          const text = ['캘린더 배정이 완료되었습니다. 아래 링크에서 바로 열 수 있습니다.', '', ...assigned.map(item => `- ${item.title}: ${item.url}`)].join('\\n');
          const html = `<h2>캘린더 배정 완료</h2><p>아래 링크에서 바로 열 수 있습니다.</p><ul>${assigned.map(item => `<li><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul>`;
          const apiKey = String(process.env.RESEND_API_KEY || RESEND_API_KEY.value() || '').trim();
          const from = String(process.env.MEDIA_BRIEF_FROM || MEDIA_BRIEF_FROM.value() || '').trim();
          const smtpPassword = String(process.env.NAVER_SMTP_APP_PASSWORD || NAVER_SMTP_APP_PASSWORD.value() || '').trim();
          if (isEmailDeliveryConfigured({ apiKey, from })) {
            await sendResendMail({ apiKey, from, to: target.email, subject, html, text, idempotencyKey: `moyeora-assigned-${uid}-${now}` });
          } else if (isNaverSmtpConfigured({ account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword })) {
            await sendNaverSmtpMail({ account: NAVER_SMTP_ACCOUNT, appPassword: smtpPassword, to: target.email, subject, html, text, dateKey: `assigned-${uid}-${now}`, messageIdKey: `assigned-${uid}-${now}` });
          }
          await getFirestore().collection('userRegistrations').doc(uid).set({ assignmentEmailStatus: 'sent', assignmentEmailSentAt: Date.now() }, { merge: true });
        } catch (error) {
          console.error('Assignment mail failed:', error);
          await getFirestore().collection('userRegistrations').doc(uid).set({ assignmentEmailStatus: 'failed', assignmentEmailError: String(error?.message || error).slice(0, 300) }, { merge: true });
        }
      }
      res.status(200).json({ ok: true, uid, calendarDocIds: ids });"""),
])
