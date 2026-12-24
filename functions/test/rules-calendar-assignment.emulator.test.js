'use strict';
// firestore.rules / storage.rules: accountAccess/{uid}.calendarDocIds limits which calendars an
// account can open. Hard rule: fullAccess=true only for full access; no field or [] = no calendar.
// Global shared resources (memePool/sharedFiles/linkPreviews/weatherCache/stats) require at least
// one assigned calendar; imageShares are limited to the calendar the share belongs to; hairShops
// and memePool Storage uploads are administrator-only.
//   npm run test:functions:emulator   (from the repo root)
const test = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedFetch } = require('./firestore-auth-context');

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host) throw new Error('Run under `firebase emulators:exec` (FIRESTORE_EMULATOR_HOST unset).');
const storageHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST || process.env.STORAGE_EMULATOR_HOST || '';
const project = process.env.GCLOUD_PROJECT || 'demo-moyeora';
const documents = `http://${host}/v1/projects/${project}/databases/(default)/documents`;

const str = value => ({ stringValue: value });
const num = value => ({ integerValue: String(value) });
const list = ids => ({ arrayValue: ids.length ? { values: ids.map(str) } : {} });

async function seed(path, fields) {
  const response = await fetch(`${documents}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  assert.equal(response.status, 200, `seed ${path}: ${await response.text()}`);
}

const LEGACY = 'assign-legacy';
const FULL = 'assign-full';
const ONLY_A = 'assign-only-a';
const NONE = 'assign-none';
const ADMIN = 'assign-admin';
const ADMIN_EMAIL = 'pyw213@naver.com';

test.before(async () => {
  await seed(`accountAccess/${LEGACY}`, { active: { booleanValue: true } });
  await seed(`accountAccess/${FULL}`, { active: { booleanValue: true }, calendarDocIds: list([]), fullAccess: { booleanValue: true } });
  await seed(`accountAccess/${ONLY_A}`, { active: { booleanValue: true }, calendarDocIds: list(['cal_a']) });
  await seed(`accountAccess/${NONE}`, { active: { booleanValue: true }, calendarDocIds: list([]) });
  await seed(`accountAccess/${ADMIN}`, { active: { booleanValue: true }, fullAccess: { booleanValue: true }, calendarDocIds: list([]) });
  for (const id of ['cal_a', 'cal_b']) {
    await seed(`calendars/${id}`, { lastModified: { integerValue: '1' } });
    await seed(`calendars/${id}/messages/m1`, { text: str('hello') });
  }
  // Global shared resources that used to be open to every active account.
  await seed('memePool/m1', { name: str('meme'), url: str('https://example.test/meme.jpg') });
  await seed('sharedFiles/h1', { name: str('file.pdf') });
  await seed('linkPreviews/0123456789abcdef', { url: str('https://example.test') });
  await seed('weatherCache/37.5_126.8', { temp: { doubleValue: 1.5 } });
  await seed('appConfig/linkPreviewStats', { cachedCount: num(1) });
  // Image shares belong to a calendar (imageShares.calendarId has no cal_ prefix).
  await seed('imageShares/img_cala_old1', { id: str('img_cala_old1'), calendarId: str('a') });
  await seed('imageShares/img_calb_old1', { id: str('img_calb_old1'), calendarId: str('b') });
  // Legacy hair-shop collection (from the old metro-live project) is admin-only here.
  await seed('hairShops/shop1', { name: str('shop') });
  await seed('hairShops/shop1/reservations/r1', { name: str('reservation') });
});

const read = (userId, path) => authenticatedFetch(`${documents}/${path}`, {}, userId).then(res => res.status);
const readAs = (userId, path, options) => authenticatedFetch(`${documents}/${path}`, {}, userId, options).then(res => res.status);
const writeAs = (userId, path, fields, options) => authenticatedFetch(`${documents}/${path}`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields })
}, userId, options).then(res => res.status);

test('an account without assignment info opens no calendar; fullAccess opens all', async () => {
  assert.equal(await read(LEGACY, 'calendars/cal_a'), 403);
  assert.equal(await read(LEGACY, 'calendars/cal_b'), 403);
  assert.equal(await read(LEGACY, 'calendars/cal_b/messages/m1'), 403);
  assert.equal(await read(FULL, 'calendars/cal_a'), 200);
  assert.equal(await read(FULL, 'calendars/cal_b'), 200);
  assert.equal(await read(FULL, 'calendars/cal_b/messages/m1'), 200);
});

test('an assigned account opens its own calendar and nothing else', async () => {
  assert.equal(await read(ONLY_A, 'calendars/cal_a'), 200);
  assert.equal(await read(ONLY_A, 'calendars/cal_a/messages/m1'), 200);
  assert.equal(await read(ONLY_A, 'calendars/cal_b'), 403);
  assert.equal(await read(ONLY_A, 'calendars/cal_b/messages/m1'), 403);
});

test('an account with an empty assignment opens no calendar', async () => {
  assert.equal(await read(NONE, 'calendars/cal_a'), 403);
  assert.equal(await read(NONE, 'calendars/cal_b'), 403);
  assert.equal(await read(NONE, 'calendars/cal_a/messages/m1'), 403);
});

test('an assigned account cannot write into a calendar it is not assigned to', async () => {
  const body = JSON.stringify({ fields: { text: str('x') } });
  const write = (userId, path) => authenticatedFetch(`${documents}/${path}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body
  }, userId).then(res => res.status);
  assert.equal(await write(NONE, 'calendars/cal_a/messages/m2'), 403);
  assert.equal(await write(ONLY_A, 'calendars/cal_b/messages/m2'), 403);
});

test('an account cannot change its own assignment', async () => {
  const res = await authenticatedFetch(`${documents}/accountAccess/${NONE}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { active: { booleanValue: true }, calendarDocIds: list(['cal_a', 'cal_b']) } })
  }, NONE);
  assert.equal(res.status, 403);
  assert.equal(await read(NONE, 'calendars/cal_a'), 403);
});

test('global shared collections require at least one assigned calendar', async () => {
  for (const path of ['memePool/m1', 'sharedFiles/h1', 'linkPreviews/0123456789abcdef', 'weatherCache/37.5_126.8', 'appConfig/linkPreviewStats']) {
    assert.equal(await read(NONE, path), 403, `unassigned should be denied: ${path}`);
    assert.equal(await read(ONLY_A, path), 200, `assigned should read: ${path}`);
    assert.equal(await read(LEGACY, path), 403, `unassigned should be denied: ${path}`);
    assert.equal(await read(FULL, path), 200, `fullAccess should read: ${path}`);
  }
  const listNone = await authenticatedFetch(`${documents}/memePool`, {}, NONE);
  const listAssigned = await authenticatedFetch(`${documents}/memePool`, {}, ONLY_A);
  assert.equal(listNone.status, 403);
  assert.equal(listAssigned.status, 200);
});

test('image shares are limited to the calendar they belong to', async () => {
  assert.equal(await read(ONLY_A, 'imageShares/img_cala_old1'), 200);
  assert.equal(await read(ONLY_A, 'imageShares/img_calb_old1'), 403);
  assert.equal(await read(NONE, 'imageShares/img_cala_old1'), 403);
  assert.equal(await read(LEGACY, 'imageShares/img_calb_old1'), 403);
  assert.equal(await read(FULL, 'imageShares/img_calb_old1'), 200);

  const shareFields = (id, calendarId) => ({
    id: str(id), calendarId: str(calendarId), source: str('message'), messageId: str('m1'),
    imageIndex: num(0), thumbUrl: str(''), createdAt: { integerValue: '1' }
  });
  const idA = 'img_a_new1';
  const idB = 'img_b_new1';
  assert.equal(await writeAs(ONLY_A, `imageShares/${idA}`, shareFields(idA, 'a')), 200);
  assert.equal(await writeAs(ONLY_A, `imageShares/${idB}`, shareFields(idB, 'b')), 403);
  assert.equal(await writeAs(NONE, 'imageShares/img_a_new2', shareFields('img_a_new2', 'a')), 403);
});

test('hairShops is administrator-only', async () => {
  const adminOptions = { email: ADMIN_EMAIL };
  assert.equal(await read(ADMIN, 'hairShops/shop1'), 403, 'admin flag needs the admin email claim');
  assert.equal(await readAs(ADMIN, 'hairShops/shop1', adminOptions), 200);
  assert.equal(await readAs(ADMIN, 'hairShops/shop1/reservations/r1', adminOptions), 200);
  assert.equal(await writeAs(ADMIN, 'hairShops/shop1', { name: str('renamed') }, adminOptions), 200);
  assert.equal(await writeAs(ADMIN, 'hairShops/shop1/reservations/r1', { name: str('r2') }, adminOptions), 200);
  for (const userId of [NONE, ONLY_A, LEGACY]) {
    assert.equal(await read(userId, 'hairShops/shop1'), 403, `read denied for ${userId}`);
    assert.equal(await writeAs(userId, 'hairShops/shop1', { name: str('nope') }), 403, `write denied for ${userId}`);
    assert.equal(await read(userId, 'hairShops/shop1/reservations/r1'), 403, `reservation denied for ${userId}`);
  }
});

test('storage: media of a calendar is limited to assigned accounts', { skip: !storageHost }, async () => {
  const object = calendarId => `http://${storageHost}/v0/b/${project}.appspot.com/o/${encodeURIComponent(`chatImages/${calendarId}/x.jpg`)}`;
  const status = (userId, calendarId) => authenticatedFetch(object(calendarId), {}, userId).then(res => res.status);
  // Allowed requests reach the (empty) bucket and 404; denied requests stop at the rules with 403.
  assert.equal(await status(LEGACY, 'a'), 403);
  assert.equal(await status(FULL, 'a'), 404);
  assert.equal(await status(ONLY_A, 'a'), 404);
  assert.equal(await status(ONLY_A, 'b'), 403);
  assert.equal(await status(NONE, 'a'), 403);
});

test('storage: sharedFiles and memePool need an assigned calendar; meme uploads are admin-only', { skip: !storageHost }, async () => {
  const bucket = `http://${storageHost}/v0/b/${project}.appspot.com`;
  const object = name => `${bucket}/o/${encodeURIComponent(name)}`;
  const status = (userId, name, options) => authenticatedFetch(object(name), {}, userId, options).then(res => res.status);
  assert.equal(await status(NONE, 'sharedFiles/x.jpg'), 403);
  assert.equal(await status(ONLY_A, 'sharedFiles/x.jpg'), 404);
  assert.equal(await status(LEGACY, 'sharedFiles/x.jpg'), 403);
  assert.equal(await status(FULL, 'sharedFiles/x.jpg'), 404);
  assert.equal(await status(NONE, 'memePool/x.jpg'), 403);
  assert.equal(await status(ONLY_A, 'memePool/x.jpg'), 404);
  assert.equal(await status(ADMIN, 'memePool/x.jpg', { email: ADMIN_EMAIL }), 404);

  // Firebase Storage 클라이언트가 보내는 것과 같은 multipart/related 업로드(메타데이터 + 파일 본문).
  const upload = (userId, name, options) => {
    const boundary = 'gather_test_boundary';
    const metadata = JSON.stringify({ name, contentType: 'image/jpeg' });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`),
      Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);
    return authenticatedFetch(`${bucket}/o?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'X-Goog-Upload-Protocol': 'multipart'
      },
      body
    }, userId, options).then(res => res.status);
  };
  assert.equal(await upload(NONE, 'sharedFiles/new.jpg'), 403);
  assert.equal(await upload(ONLY_A, 'sharedFiles/new.jpg'), 200);
  assert.equal(await upload(ONLY_A, 'memePool/new.jpg'), 403);
  assert.equal(await upload(ADMIN, 'memePool/new.jpg', { email: ADMIN_EMAIL }), 200);
});
