import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = (process.env.CULTURE_OWNER_BASE || 'https://pyw31337.github.io/culture/data').replace(/\/$/, '');
const marker = 'public-vite/data/culture-owner-source.json';
const stage = process.argv[2];
if (!stage) throw new Error('Staging directory is required');

async function fetchJson(file, timeout) {
  const response = await fetch(`${base}/${file}`, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(`CultureFlow ${file}: HTTP ${response.status}`);
  return response.json();
}

function version(manifest) {
  const { generatedAt, version, itemCount } = manifest;
  if (!Number.isFinite(Date.parse(generatedAt)) || !Number.isInteger(itemCount) || itemCount < 1) {
    throw new Error('Invalid CultureFlow build metadata');
  }
  return { generatedAt, version: typeof version === 'string' ? version : '', itemCount };
}

const match = (a, b) => a.generatedAt === b.generatedAt && a.version === b.version && a.itemCount === b.itemCount;
function output(changed) {
  console.log(changed ? 'New validated CultureFlow input staged.' : 'CultureFlow version already processed.');
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`, { flag: 'a' });
}

const current = version(await fetchJson('build-info.json', 15000));
const previous = existsSync(marker) ? JSON.parse(readFileSync(marker, 'utf8')) : null;
if (previous && Date.parse(current.generatedAt) < Date.parse(previous.generatedAt)) {
  throw new Error('CultureFlow returned an older build. Keeping the last publication.');
}
if (previous && match(current, previous) && process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch') {
  output(false);
} else {
  const performances = await fetchJson('performances.json', 90000);
  const confirmed = version(await fetchJson('build-info.json', 15000));
  if (!match(current, confirmed) || !Array.isArray(performances) || performances.length !== current.itemCount) {
    throw new Error('CultureFlow build changed during download or has an incomplete feed');
  }
  writeFileSync(join(stage, 'culture-owner-feed.json'), JSON.stringify(performances));
  writeFileSync(join(stage, 'culture-owner-source.json'), JSON.stringify({ owner: 'pyw31337/culture', ...current }, null, 2) + '\n');
  output(true);
}
