// Refreshes Culture Flow links on the existing projections and regenerates data/missing-queue.json.
// Called at the end of scripts/sync-culture-performances.mjs and by the daily workflow,
// including runs where the Culture Flow version has not changed.
//   node scripts/generate-culture-ledger.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCultureQueue, buildCultureResolver, loadCulturePageIndex, loadCultureSource,
  withCultureLink, writeIfChanged
} from './lib/culture-ledger.mjs';
import { migrateMissingQueue } from './missing-queue.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const LEDGER_FEEDS = [
  'culture-performances.json',
  'culture-festivals.json',
  'culture-sports.json',
  'culture-movies.json'
];

export async function generateCultureLedger({ root = ROOT, source, index, now = new Date() } = {}) {
  // Load and validate every input before writing anything, so an outage leaves all files intact.
  const [loadedSource, loadedIndex] = await Promise.all([
    source ?? loadCultureSource(),
    index ?? loadCulturePageIndex()
  ]);
  const resolver = buildCultureResolver(loadedSource, loadedIndex);
  const writes = [];
  let performances = null;

  for (const name of LEDGER_FEEDS) {
    const file = path.join(root, 'public-vite', 'data', name);
    if (!fs.existsSync(file)) {
      if (name === 'culture-performances.json') throw new Error('missing projection: ' + name);
      continue;
    }
    const raw = fs.readFileSync(file, 'utf8');
    const doc = JSON.parse(raw);
    if (!doc || !Array.isArray(doc.items)) throw new Error('invalid projection: ' + name);
    if (name === 'culture-performances.json') performances = doc.items;
    const items = doc.items.map(item => withCultureLink(item, resolver));
    const changed = JSON.stringify(items) !== JSON.stringify(doc.items);
    if (changed) writes.push([file, JSON.stringify({ ...doc, items }) + '\n']);
    console.log('[culture-ledger] ' + name + ': ' + items.filter(item => item.cultureUrl).length + '/' + items.length + ' linked');
  }

  const queueFile = path.join(root, 'data', 'missing-queue.json');
  const previous = migrateMissingQueue(JSON.parse(fs.readFileSync(queueFile, 'utf8')), now);
  const result = buildCultureQueue({ items: performances, resolver, previous, now });
  writes.push([queueFile, JSON.stringify(result.doc, null, 2) + '\n']);
  console.log('[culture-ledger] queue: ' + result.doc.items.length + ' item(s), ' + result.events +
    ' unresolved current event(s); excluded ended: ' + result.excludedEnded);

  for (const [file, content] of writes) {
    if (writeIfChanged(file, content)) console.log('[culture-ledger] wrote ' + path.relative(root, file));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  generateCultureLedger().catch(error => {
    console.error('[culture-ledger] ' + error.message);
    process.exitCode = 1;
  });
}
