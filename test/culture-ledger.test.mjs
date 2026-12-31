import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildCultureQueue, buildCultureResolver, cultureFlowUrl, hasEnded, seoulToday, withCultureLink
} from '../scripts/lib/culture-ledger.mjs';
import { generateCultureLedger } from '../scripts/generate-culture-ledger.mjs';
import { completeMissingQueueItem } from '../scripts/missing-queue.mjs';

const now = new Date('2026-12-30T17:00:00Z'); // 2026-12-31 02:00 KST
const source = [
  { id: 'a', title: '존재하는 공연', aliasIds: ['alias-a'] },
  { id: 'b1', title: '동명 공연' },
  { id: 'b2', title: '동명 공연' },
  { id: 'c2', title: '변경된 공연' }
];
const index = { pages: ['/data/pages/page-001.json'], ids: { archived: 1 } };
const event = (id, title, endDate = '2027-01-02') => ({
  id, title, startDate: '2026-12-01', endDate, link: 'https://tickets.example.com/' + id
});
const emptyQueue = () => ({
  schema: 'lets.missing_queue.v1', service: 'calendar',
  updated_at: '2026-12-30T10:00:00+09:00', rule: 'keep', items: []
});

test('adds canonical Culture Flow links without changing external ticket links', () => {
  const resolver = buildCultureResolver(source, index);
  for (const id of ['a', 'alias-a', 'archived']) {
    const original = event(id, 'x');
    const out = withCultureLink(original, resolver);
    assert.equal(out.cultureUrl, 'https://pyw31337.github.io/culture/#p=' + id);
    assert.equal(out.link, original.link);
    assert.equal(Object.hasOwn(original, 'cultureUrl'), false);
  }
  assert.equal(cultureFlowUrl(' 공연_1 '), 'https://pyw31337.github.io/culture/#p=' + encodeURIComponent('공연_1'));
  const removed = withCultureLink({ ...event('gone', 'x'), cultureUrl: cultureFlowUrl('gone') }, resolver);
  assert.equal(Object.hasOwn(removed, 'cultureUrl'), false);
  assert.throws(() => buildCultureResolver([], index));
  assert.throws(() => buildCultureResolver(source, { pages: [], ids: {} }));
});

test('queues only unresolved events that have not ended in Korea time', () => {
  const resolver = buildCultureResolver(source, index);
  assert.equal(seoulToday(now), '2026-12-31');
  assert.equal(hasEnded(event('x', 'x', '2026-12-30'), '2026-12-31'), true);
  assert.equal(hasEnded(event('x', 'x', '2026-12-31'), '2026-12-31'), false);
  assert.equal(hasEnded({ id: 'x' }, '2026-12-31'), false);
  const items = [
    event('a', '존재하는 공연'),
    event('archived', '보관 공연'),
    event('missing', '없는 공연', '2026-12-31'),
    event('ended', '끝난 공연', '2026-12-30'),
    event('amb', '동명 공연'),
    event('c1', '변경된 공연'),
    { title: '잘못된 공연', endDate: '2027-01-01' }
  ];
  const result = buildCultureQueue({ items, resolver, previous: emptyQueue(), now });
  const byName = Object.fromEntries(result.doc.items.map(i => [i.name, i]));
  assert.equal(result.doc.items.length, 4);
  assert.equal(result.excludedEnded, 1);
  assert.equal(byName['없는 공연'].reason, 'not_found');
  assert.equal(byName['없는 공연'].status, 'open');
  assert.equal(byName['없는 공연'].owner, 'culture');
  assert.equal(byName['변경된 공연'].reason, 'stale');
  assert.equal(byName['잘못된 공연'].reason, 'invalid');
  assert.equal(byName['동명 공연'].status, 'ambiguous');
  assert.equal(byName['동명 공연'].reason, 'ambiguous');
  assert.deepEqual(byName['동명 공연'].candidates, ['b1', 'b2']);
  assert.deepEqual(byName['없는 공연'].ext.events, [{
    id: 'missing', start_date: '2026-12-01', end_date: '2026-12-31',
    source_url: 'https://tickets.example.com/missing'
  }]);
});

test('combines same normalized titles and preserves other queue items and history', () => {
  const resolver = buildCultureResolver(source, index);
  const manual = completeMissingQueueItem({
    name: '홍난파', entity_kind: 'person', owner: 'people', source_service: 'calendar',
    context_url: 'https://pyw31337.github.io/calendar/', count: 1,
    first_seen: '2026-12-01', last_seen: '2026-12-01'
  });
  const previous = { ...emptyQueue(), items: [manual] };
  const items = [event('x1', 'Same  Show'), event('x2', 'same show')];
  const first = buildCultureQueue({ items, resolver, previous, now }).doc;
  assert.equal(first.items.length, 2);
  assert.deepEqual(first.items[0], manual);
  assert.equal(first.items[1].count, 2);
  assert.equal(first.items[1].ext.events.length, 2);

  const later = new Date('2027-01-01T17:00:00Z');
  const second = buildCultureQueue({ items, resolver, previous: first, now: later }).doc;
  assert.deepEqual(second, first);

  first.items[1].status = 'rejected';
  const rejected = buildCultureQueue({ items, resolver, previous: first, now: later }).doc;
  assert.equal(rejected.items[1].status, 'rejected');

  const expired = buildCultureQueue({ items, resolver, previous: second, now: new Date('2027-01-03T00:00:00Z') }).doc;
  assert.deepEqual(expired.items, [manual]);
});

test('refresh writes links and queue, and a repeated run writes nothing', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'culture-ledger-'));
  try {
    fs.mkdirSync(path.join(root, 'public-vite', 'data'), { recursive: true });
    fs.mkdirSync(path.join(root, 'data'));
    const feed = path.join(root, 'public-vite', 'data', 'culture-performances.json');
    const queue = path.join(root, 'data', 'missing-queue.json');
    fs.writeFileSync(feed, JSON.stringify({
      generatedAt: '2026-12-30T00:00:00Z', count: 2,
      items: [event('a', '존재하는 공연'), event('missing', '없는 공연')]
    }) + '\n');
    fs.writeFileSync(queue, JSON.stringify(emptyQueue(), null, 2) + '\n');

    await generateCultureLedger({ root, source, index, now });
    const firstFeed = fs.readFileSync(feed, 'utf8');
    const firstQueue = fs.readFileSync(queue, 'utf8');
    assert.equal(JSON.parse(firstFeed).items[0].cultureUrl, cultureFlowUrl('a'));
    assert.equal(JSON.parse(firstQueue).items.length, 1);

    fs.utimesSync(feed, new Date(1000), new Date(1000));
    fs.utimesSync(queue, new Date(1000), new Date(1000));
    await generateCultureLedger({ root, source, index, now: new Date('2026-12-31T09:00:00Z') });
    assert.equal(fs.readFileSync(feed, 'utf8'), firstFeed);
    assert.equal(fs.readFileSync(queue, 'utf8'), firstQueue);
    assert.equal(fs.statSync(feed).mtimeMs, 1000);
    assert.equal(fs.statSync(queue).mtimeMs, 1000);

    await assert.rejects(generateCultureLedger({ root, source, index: { pages: [], ids: {} }, now }));
    assert.equal(fs.readFileSync(feed, 'utf8'), firstFeed);
    assert.equal(fs.readFileSync(queue, 'utf8'), firstQueue);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('committed projections contain only matching Culture Flow links', () => {
  for (const name of ['performances', 'festivals', 'sports', 'movies']) {
    const file = new URL('../public-vite/data/culture-' + name + '.json', import.meta.url);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const item of doc.items) {
      if (Object.hasOwn(item, 'cultureUrl')) assert.equal(item.cultureUrl, cultureFlowUrl(item.id));
    }
  }
});

test('daily workflow refreshes the queue before the 03:00 KST hub collection', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/culture-sync-daily.yml', import.meta.url), 'utf8');
  assert.match(workflow, /- cron: '0 17 \* \* \*'/);
  assert.match(workflow, /- cron: '43 19 \* \* \*'/);
  assert.match(workflow, /- cron: '43 9 \* \* \*'/);
  assert.match(workflow, /node scripts\/generate-culture-ledger\.mjs/);
  assert.match(workflow, /'data\/missing-queue\.json'/);
  assert.match(workflow, /permissions:\n {2}contents: write/);
});
