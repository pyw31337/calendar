import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { completeMissingQueueItem, missingQueueId, normalizeQueueName, migrateMissingQueue, validateMissingQueue } from '../scripts/missing-queue.mjs';

const now = new Date('2026-12-31T01:45:00Z');
const sample = () => ({
  name: '홍난파',
  entity_kind: 'person',
  owner: 'people',
  source_service: 'calendar',
  context_url: 'https://pyw31337.github.io/calendar/',
  context_snippet: '작곡: 홍난파',
  count: 2,
  reason: 'not_found',
  first_seen: '2026-12-30',
  last_seen: '2026-12-31'
});
const completeSample = () => ({
  id: missingQueueId('calendar', 'person', '홍난파'),
  ...sample(),
  status: 'open'
});
const standard = () => ({
  schema: 'lets.missing_queue.v1',
  service: 'calendar',
  updated_at: '2026-12-31T10:45:00+09:00',
  items: [completeSample()]
});

test('committed missing queue follows lets.missing_queue.v1', () => {
  const doc = JSON.parse(fs.readFileSync(new URL('../data/missing-queue.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateMissingQueue(doc), []);
});

test('migrates legacy queues without losing entries or extra metadata', () => {
  const first = sample();
  const second = { ...sample(), name: '서울특별시', kind: 'org', note: 'keep me' };
  delete second.entity_kind;
  delete second.owner;
  delete second.source_service;
  const legacy = { queue: [first, second], rule: 'legacy rule' };
  const before = structuredClone(legacy);
  const out = migrateMissingQueue(legacy, now);
  assert.deepEqual(legacy, before);
  assert.equal(out.updated_at, '2026-12-31T10:45:00+09:00');
  assert.equal(out.rule, 'legacy rule');
  assert.equal(Object.hasOwn(out, 'queue'), false);
  assert.deepEqual(out.items, [
    completeSample(),
    completeMissingQueueItem({ ...sample(), name: '서울특별시', entity_kind: 'org', note: 'keep me' })
  ]);
  assert.deepEqual(out.items[1].ext, { note: 'keep me' });
  assert.equal(Object.hasOwn(out.items[1], 'note'), false);
  assert.deepEqual(migrateMissingQueue(out, new Date('2027-01-01T00:00:00Z')), out);
  assert.deepEqual(migrateMissingQueue({ queue: [], rule: 'r' }, now), { ...standard(), rule: 'r', items: [] });
});

test('rejects invalid standard queues', () => {
  const mutations = [
    d => { d.schema = 'other'; },
    d => { d.service = 'music'; },
    d => { d.updated_at = '2026-12-31'; },
    d => { d.items = {}; },
    d => { d.queue = []; },
    d => { d.items[0].name = ''; },
    d => { d.items[0].owner = 'law'; },
    d => { d.items[0].entity_kind = 'unknown'; },
    d => { d.items[0].source_service = 'music'; },
    d => { d.items[0].context_url = '/calendar/'; },
    d => { d.items[0].context_url = 'javascript:alert(1)'; },
    d => { d.items[0].count = 0; },
    d => { d.items[0].count = '2'; },
    d => { d.items[0].first_seen = '2026-02-30'; },
    d => { d.items[0].last_seen = '2026-12-29'; },
    d => { delete d.items[0].last_seen; },
    d => { d.items[0].ext = { candidates_count: -1 }; },
    d => { d.items[0] = 'name only'; },
    d => { delete d.items[0].id; },
    d => { d.items[0].id = '000000000000'; },
    d => { d.items.push({ ...d.items[0] }); },
    d => { delete d.items[0].status; },
    d => { d.items[0].status = 'pending'; },
    d => { delete d.items[0].reason; },
    d => { d.items[0].reason = 'unknown'; },
    d => { d.items[0].note = 'must be in ext'; },
    d => { d.items[0].ext = []; },
    d => { d.items[0].status = 'ambiguous'; d.items[0].reason = 'ambiguous'; },
    d => { d.items[0].status = 'ambiguous'; d.items[0].reason = 'ambiguous'; d.items[0].candidates = ['a']; },
    d => { d.items[0].status = 'ambiguous'; d.items[0].reason = 'ambiguous'; d.items[0].candidates = ['a', 'a']; },
    d => { d.items[0].status = 'ambiguous'; d.items[0].reason = 'not_found'; d.items[0].candidates = ['a', 'b']; },
    d => { d.items[0].reason = 'ambiguous'; d.items[0].candidates = ['a', 'b']; },
    d => { d.items[0].candidates = 'a'; }
  ];
  assert.deepEqual(validateMissingQueue(standard()), []);
  for (const mutate of mutations) {
    const d = standard();
    mutate(d);
    assert.notEqual(validateMissingQueue(d).length, 0, mutate.toString());
  }
});

test('migration fails instead of dropping entries that cannot be converted', () => {
  assert.throws(() => migrateMissingQueue({ queue: ['name only'] }, now));
  assert.throws(() => migrateMissingQueue({ queue: [{ name: '홍난파', entity_kind: 'person' }] }, now));
  assert.throws(() => migrateMissingQueue({ queue: [sample()], items: [] }, now));
  assert.throws(() => migrateMissingQueue({ queue: [{ ...sample(), kind: 'org' }] }, now));
});

test('deployment still publishes the missing queue', () => {
  const copy = fs.readFileSync(new URL('../scripts/copy-static-to-dist.mjs', import.meta.url), 'utf8');
  assert.match(copy, /'data\/missing-queue\.json'/);
});

test('derives ids from normalized names and accepts all allowed states', () => {
  assert.equal(normalizeQueueName('  ＡＢＣ\t공연   이름 \n'), 'abc 공연 이름');
  const expected = createHash('sha1').update('calendar|culture_item|abc 공연 이름', 'utf8').digest('hex').slice(0, 12);
  assert.equal(missingQueueId('calendar', 'culture_item', 'ＡＢＣ  공연 이름'), expected);

  for (const status of ['open', 'resolved', 'rejected']) {
    for (const reason of ['not_found', 'stale', 'invalid']) {
      const d = standard();
      Object.assign(d.items[0], { status, reason, ext: { note: 'ok' } });
      assert.deepEqual(validateMissingQueue(d), []);
    }
  }
  const d = standard();
  Object.assign(d.items[0], { status: 'ambiguous', reason: 'ambiguous', candidates: ['a', 'b'], ext: { candidates_count: 2 } });
  assert.deepEqual(validateMissingQueue(d), []);

  const previous = { ...standard(), items: [{ ...sample(), note: 'from earlier version' }] };
  const migrated = migrateMissingQueue(previous, now);
  assert.deepEqual(migrated.items, [{ ...completeSample(), ext: { note: 'from earlier version' } }]);
});

test('candidate counts live inside ext and legacy top-level counts migrate', () => {
  const legacy = standard();
  Object.assign(legacy.items[0], { status: 'ambiguous', reason: 'ambiguous', candidates: ['a', 'b'], candidates_count: 2 });
  assert.notEqual(validateMissingQueue(legacy).length, 0);
  const migrated = migrateMissingQueue(legacy, now);
  assert.equal(Object.hasOwn(migrated.items[0], 'candidates_count'), false);
  assert.equal(migrated.items[0].ext.candidates_count, 2);
  assert.deepEqual(validateMissingQueue(migrated), []);

  const published = JSON.parse(fs.readFileSync(new URL('../data/missing-queue.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateMissingQueue(published), []);
});
