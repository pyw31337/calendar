'use strict';
// firestore.rules / storage.rules: accountAccess/{uid}.calendarDocIds limits which calendars an
// account can open. No field = legacy account with full access; [] = no calendar at all.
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
const ONLY_A = 'assign-only-a';
const NONE = 'assign-none';

test.before(async () => {
  await seed(`accountAccess/${LEGACY}`, { active: { booleanValue: true } });
  await seed(`accountAccess/${ONLY_A}`, { active: { booleanValue: true }, calendarDocIds: list(['cal_a']) });
  await seed(`accountAccess/${NONE}`, { active: { booleanValue: true }, calendarDocIds: list([]) });
  for (const id of ['cal_a', 'cal_b']) {
    await seed(`calendars/${id}`, { lastModified: { integerValue: '1' } });
    await seed(`calendars/${id}/messages/m1`, { text: str('hello') });
  }
});

const read = (userId, path) => authenticatedFetch(`${documents}/${path}`, {}, userId).then(res => res.status);

test('an account without calendarDocIds keeps full access (legacy and admin accounts)', async () => {
  assert.equal(await read(LEGACY, 'calendars/cal_a'), 200);
  assert.equal(await read(LEGACY, 'calendars/cal_b'), 200);
  assert.equal(await read(LEGACY, 'calendars/cal_b/messages/m1'), 200);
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

test('storage: media of a calendar is limited to assigned accounts', { skip: !storageHost }, async () => {
  const object = calendarId => `http://${storageHost}/v0/b/${project}.appspot.com/o/${encodeURIComponent(`chatImages/${calendarId}/x.jpg`)}`;
  const status = (userId, calendarId) => authenticatedFetch(object(calendarId), {}, userId).then(res => res.status);
  // Allowed requests reach the (empty) bucket and 404; denied requests stop at the rules with 403.
  assert.equal(await status(LEGACY, 'a'), 404);
  assert.equal(await status(ONLY_A, 'a'), 404);
  assert.equal(await status(ONLY_A, 'b'), 403);
  assert.equal(await status(NONE, 'a'), 403);
});
