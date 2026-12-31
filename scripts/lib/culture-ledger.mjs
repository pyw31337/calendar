// Culture Flow deep links and the daily unresolved-event queue.
import fs from 'node:fs';
import { CULTURE_FLOW_ORIGIN } from './culture-normalize.mjs';
import { kstTimestamp, missingQueueId, normalizeQueueName, SCHEMA, SERVICE, validateMissingQueue } from '../missing-queue.mjs';

const BASE = (process.env.CULTURE_OWNER_BASE || CULTURE_FLOW_ORIGIN + '/data').replace(/\/$/, '');
export const GENERATED_BY = 'culture-ledger';
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const keyOf = id => String(id).normalize('NFC');
const validId = id => typeof id === 'string' && id.trim().length > 0 && id === id.trim();

// Same form as the shared lets SDK: LetsEntity.url('culture_item', id).
export function cultureFlowUrl(id) {
  return CULTURE_FLOW_ORIGIN + '/#p=' + encodeURIComponent(String(id).trim());
}

async function fetchJson(file, timeout = 30000) {
  const response = await fetch(BASE + '/' + file, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error('CultureFlow ' + file + ': HTTP ' + response.status);
  return response.json();
}

export async function loadCultureSource() {
  const file = process.env.CULTURE_SYNC_SOURCE_FILE || '';
  const source = file
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : await fetchJson('performances.json', 90000);
  if (!Array.isArray(source) || source.length === 0) throw new Error('CultureFlow source must be a non-empty array');
  return source;
}

export async function loadCulturePageIndex() {
  const file = process.env.CULTURE_SYNC_INDEX_FILE || '';
  const index = file
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : await fetchJson('performance-page-index.json');
  validatePageIndex(index);
  return index;
}

function validatePageIndex(index) {
  if (!isObject(index) || !Array.isArray(index.pages) || !index.pages.length || !isObject(index.ids) || !Object.keys(index.ids).length) {
    throw new Error('CultureFlow performance-page-index.json is invalid or empty');
  }
}

// Culture Flow resolves deep links against both its current feed and its published page index,
// including IDs that have left the current feed but remain available on Culture Flow.
export function buildCultureResolver(source, index = null) {
  if (!Array.isArray(source) || source.length === 0) throw new Error('CultureFlow source must be a non-empty array');
  const ids = new Set();
  const byTitle = new Map();
  for (const item of source) {
    if (!isObject(item) || item.id == null || String(item.id) === '') continue;
    const id = String(item.id);
    ids.add(keyOf(id));
    for (const alias of Array.isArray(item.aliasIds) ? item.aliasIds : []) {
      if (alias != null && String(alias) !== '') ids.add(keyOf(alias));
    }
    const title = normalizeQueueName(item.title);
    if (title) {
      if (!byTitle.has(title)) byTitle.set(title, new Set());
      byTitle.get(title).add(id);
    }
  }
  if (!ids.size) throw new Error('CultureFlow source contains no ids');
  if (index !== null) {
    validatePageIndex(index);
    for (const [id, page] of Object.entries(index.ids)) {
      if (Number.isInteger(page) && page >= 1 && page <= index.pages.length) ids.add(keyOf(id));
    }
  }
  return {
    resolves: id => validId(id) && ids.has(keyOf(id)),
    candidates: title => [...(byTitle.get(normalizeQueueName(title)) || [])].sort()
  };
}

// Keeps the original external link and replaces any previous Culture Flow link.
export function withCultureLink(item, resolver) {
  const out = { ...item };
  delete out.cultureUrl;
  if (resolver.resolves(item.id)) out.cultureUrl = cultureFlowUrl(item.id);
  return out;
}

export function seoulToday(now = new Date()) {
  return kstTimestamp(now).slice(0, 10);
}

// An event ending today is still running. Undated events have not ended.
export function hasEnded(item, today) {
  const end = item.endDate || item.startDate || '';
  return Boolean(end) && String(end).slice(0, 10) < today;
}

function classify(item, resolver) {
  if (!validId(item.id)) return { status: 'open', reason: 'invalid', candidates: [] };
  const candidates = resolver.candidates(item.title);
  if (candidates.length >= 2) return { status: 'ambiguous', reason: 'ambiguous', candidates };
  if (candidates.length === 1 || item.cultureUrl) return { status: 'open', reason: 'stale', candidates: [] };
  return { status: 'open', reason: 'not_found', candidates: [] };
}

const PRIORITY = { ambiguous: 3, invalid: 2, stale: 1, not_found: 0 };

function eventSummary(item) {
  const out = {};
  if (item.id != null && item.id !== '') out.id = String(item.id);
  if (item.startDate) out.start_date = item.startDate;
  if (item.endDate) out.end_date = item.endDate;
  if (item.venue) out.venue = item.venue;
  if (item.link) out.source_url = item.link;
  return out;
}

export function buildCultureQueue({ items, resolver, previous, now = new Date() }) {
  if (!Array.isArray(items)) throw new Error('projected culture items must be an array');
  const today = seoulToday(now);
  const previousById = new Map((previous?.items || []).map(item => [item.id, item]));
  const preserved = (previous?.items || []).filter(item => item.ext?.generated_by !== GENERATED_BY);
  const preservedIds = new Set(preserved.map(item => item.id));
  const groups = new Map();
  let excludedEnded = 0;

  for (const item of items) {
    if (!item || resolver.resolves(item.id)) continue;
    if (hasEnded(item, today)) {
      excludedEnded++;
      continue;
    }
    const name = String(item.title || '').trim() || String(item.id || '').trim() || '알 수 없는 일정';
    const id = missingQueueId(SERVICE, 'culture_item', name);
    if (!groups.has(id)) groups.set(id, { id, name, events: [] });
    groups.get(id).events.push({ item, ...classify(item, resolver) });
  }

  const generated = [];
  for (const group of groups.values()) {
    if (preservedIds.has(group.id)) throw new Error('generated queue id conflicts with an existing item: ' + group.id);
    const strongest = group.events.reduce((a, b) => PRIORITY[b.reason] > PRIORITY[a.reason] ? b : a);
    const candidates = strongest.reason === 'ambiguous'
      ? [...new Set(group.events.flatMap(e => e.candidates))].sort()
      : [];
    const first = group.events[0].item;
    const old = previousById.get(group.id);
    const record = {
      id: group.id,
      name: group.name,
      entity_kind: 'culture_item',
      owner: 'culture',
      source_service: SERVICE,
      context_url: 'https://pyw31337.github.io/calendar/',
      context_snippet: [group.name, first.dateLabel || first.startDate, first.venue].filter(Boolean).join(' / ').slice(0, 200),
      count: group.events.length,
      reason: strongest.reason,
      first_seen: old?.first_seen || today,
      last_seen: today,
      status: old?.status === 'rejected' ? 'rejected' : strongest.status,
      ...(first.id != null && first.id !== '' ? { raw_id: String(first.id) } : {}),
      ...(strongest.reason === 'ambiguous' ? { candidates } : {}),
      ext: {
        ...(strongest.reason === 'ambiguous' ? { candidates_count: candidates.length } : {}),
        generated_by: GENERATED_BY,
        feed: 'culture-performances.json',
        events: group.events.map(e => eventSummary(e.item))
      }
    };
    if (old) {
      // Keep the last change date when the gap is unchanged, so identical daily observations
      // do not produce a commit that only moves timestamps.
      const withoutSeen = value => {
        const copy = { ...value };
        delete copy.last_seen;
        return JSON.stringify(copy);
      };
      if (old.last_seen && withoutSeen(old) === withoutSeen(record)) record.last_seen = old.last_seen;
    }
    generated.push(record);
  }

  generated.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const nextItems = [...structuredClone(preserved), ...generated];
  const doc = {
    schema: SCHEMA,
    service: SERVICE,
    updated_at: kstTimestamp(now),
    ...Object.fromEntries(Object.entries(previous || {}).filter(([k]) => !['schema', 'service', 'updated_at', 'items'].includes(k))),
    items: nextItems
  };
  if (previous && JSON.stringify(previous.items) === JSON.stringify(nextItems)) {
    doc.updated_at = previous.updated_at;
  }
  const errors = validateMissingQueue(doc);
  if (errors.length) throw new Error(errors.join('\n'));
  return {
    doc,
    events: generated.reduce((n, item) => n + item.count, 0),
    excludedEnded
  };
}

export function writeIfChanged(file, content) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
  return true;
}
