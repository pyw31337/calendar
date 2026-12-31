// Validates and migrates data/missing-queue.json to lets.missing_queue.v1.
// Contract: https://github.com/pyw31337/all/blob/main/docs/ledger-link-contract.md (section 5.1)
// Required/optional record fields: pyw31337/all ledger-registry.json, gap_loop.record_schema.
//
//   node scripts/missing-queue.mjs           validate the committed file
//   node scripts/missing-queue.mjs --write   migrate a legacy file (fails without writing on invalid data)
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'lets.missing_queue.v1';
export const SERVICE = 'calendar';

export const KIND_TO_OWNER = Object.freeze({
  person: 'people', org: 'people', case: 'people',
  statute: 'law', precedent: 'law', bill: 'law',
  insu_product: 'insu', insu_insurer: 'insu', insu_scene: 'insu',
  issue: 'news', news_entity: 'news',
  music_track: 'music', music_playlist: 'music',
  artwork: 'art', art_artist: 'art', art_museum: 'art',
  culture_item: 'culture',
  stock: 'asset', apt: 'asset',
  camp_place: 'camp',
  cctv_camera: 'cctv',
  metro_station: 'metro',
  cart_product: 'cart', cart_query: 'cart',
  meat_item: 'meat',
  hair_salon: 'hair'
});

export const STATUSES = Object.freeze(['open', 'resolved', 'ambiguous', 'rejected']);
export const REASONS = Object.freeze(['not_found', 'ambiguous', 'stale', 'invalid']);

// Standard record fields from the contract and ledger registry, plus the interim id/status rules.
// Every other record field must live inside ext.
export const ITEM_FIELDS = Object.freeze([
  'id', 'name', 'entity_kind', 'owner', 'source_service', 'context_url', 'context_snippet',
  'count', 'reason', 'first_seen', 'last_seen', 'status', 'candidates',
  'raw_id', 'ext'
]);

// Same normalization as the lets hub (norm_name): Unicode NFKC, lowercase, trim,
// and collapse every run of whitespace into one ASCII space.
export function normalizeQueueName(name) {
  return String(name ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
}

// First 12 lowercase hex characters of SHA-1 over UTF-8 "<service>|<kind>|<normalized name>".
export function missingQueueId(service, kind, name) {
  return createHash('sha1').update(service + '|' + kind + '|' + normalizeQueueName(name), 'utf8').digest('hex').slice(0, 12);
}

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim().length > 0;

function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function isTimestamp(v) {
  if (typeof v !== 'string') return false;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/);
  return Boolean(m && isDate(m[1]) && Number(m[2]) < 24 && Number(m[3]) < 60 && Number(m[4]) < 60 && Number.isFinite(Date.parse(v)));
}

function isHttpUrl(v) {
  if (!isText(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateMissingQueue(doc) {
  const errors = [];
  if (!isObject(doc)) return ['document must be an object'];
  if (doc.schema !== SCHEMA) errors.push('schema must be ' + SCHEMA);
  if (doc.service !== SERVICE) errors.push('service must be ' + SERVICE);
  if (!isTimestamp(doc.updated_at)) errors.push('updated_at must be an ISO 8601 timestamp with a timezone');
  // missing.html reads the legacy key first, and an empty legacy array is truthy.
  if (Object.hasOwn(doc, 'queue')) errors.push('legacy queue key must be migrated to items and removed');
  if (!Array.isArray(doc.items)) {
    errors.push('items must be an array');
    return errors;
  }
  const seenIds = new Set();
  doc.items.forEach((item, index) => {
    const at = 'items[' + index + ']';
    if (!isObject(item)) {
      errors.push(at + ' must be an object');
      return;
    }
    if (!isText(item.name)) errors.push(at + '.name must be a non-empty string');
    if (typeof item.entity_kind !== 'string' || !Object.hasOwn(KIND_TO_OWNER, item.entity_kind)) {
      errors.push(at + '.entity_kind is not a known entity kind');
    } else if (item.owner !== KIND_TO_OWNER[item.entity_kind]) {
      errors.push(at + '.owner must be ' + KIND_TO_OWNER[item.entity_kind]);
    }
    if (item.source_service !== SERVICE) errors.push(at + '.source_service must be ' + SERVICE);
    if (!isHttpUrl(item.context_url)) errors.push(at + '.context_url must be an absolute http(s) URL');
    if (!Number.isInteger(item.count) || item.count < 1) errors.push(at + '.count must be a positive integer');
    if (!isDate(item.first_seen)) errors.push(at + '.first_seen must be a YYYY-MM-DD date');
    if (!isDate(item.last_seen)) errors.push(at + '.last_seen must be a YYYY-MM-DD date');
    if (isDate(item.first_seen) && isDate(item.last_seen) && item.first_seen > item.last_seen) {
      errors.push(at + '.first_seen must not be after last_seen');
    }
    if (Object.hasOwn(item, 'context_snippet') && typeof item.context_snippet !== 'string') {
      errors.push(at + '.context_snippet must be a string');
    }
    if (!REASONS.includes(item.reason)) errors.push(at + '.reason must be one of ' + REASONS.join(', '));
    if (!STATUSES.includes(item.status)) errors.push(at + '.status must be one of ' + STATUSES.join(', '));
    if (isText(item.name) && typeof item.entity_kind === 'string') {
      const expected = missingQueueId(SERVICE, item.entity_kind, item.name);
      if (item.id !== expected) errors.push(at + '.id must be ' + expected);
    }
    if (seenIds.has(item.id)) errors.push(at + '.id is duplicated');
    seenIds.add(item.id);
    if (Object.hasOwn(item, 'candidates')) {
      if (!Array.isArray(item.candidates) || !item.candidates.every(isText) || new Set(item.candidates).size !== item.candidates.length) {
        errors.push(at + '.candidates must be an array of unique non-empty ids');
      }
    }
    if (item.status === 'ambiguous' && item.reason !== 'ambiguous') {
      errors.push(at + '.reason must be ambiguous when status is ambiguous');
    }
    if (item.reason === 'ambiguous' && !['ambiguous', 'resolved', 'rejected'].includes(item.status)) {
      errors.push(at + '.status must be ambiguous when reason is ambiguous');
    }
    if (item.status === 'ambiguous' || item.reason === 'ambiguous') {
      if (!Array.isArray(item.candidates) || item.candidates.length < 2) {
        errors.push(at + '.candidates must contain at least two candidate ids');
      }
      if (Array.isArray(item.candidates) && isObject(item.ext) && Object.hasOwn(item.ext, 'candidates_count') && item.ext.candidates_count !== item.candidates.length) {
        errors.push(at + '.ext.candidates_count must equal the number of candidates');
      }
    }
    if (Object.hasOwn(item, 'ext') && !isObject(item.ext)) errors.push(at + '.ext must be an object');
    for (const key of Object.keys(item)) {
      if (!ITEM_FIELDS.includes(key)) errors.push(at + '.' + key + ' must be placed inside ext');
    }
    if (isObject(item.ext) && Object.hasOwn(item.ext, 'candidates_count') && (!Number.isInteger(item.ext.candidates_count) || item.ext.candidates_count < 0)) {
      errors.push(at + '.ext.candidates_count must be a non-negative integer');
    }
  });
  return errors;
}

export function kstTimestamp(now = new Date()) {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 19) + '+09:00';
}

function assignAlias(item, field, alias, index) {
  if (!Object.hasOwn(item, alias)) return;
  if (Object.hasOwn(item, field) && item[field] !== item[alias]) {
    throw new Error('items[' + index + '] has conflicting ' + field + ' and ' + alias);
  }
  item[field] = item[alias];
  delete item[alias];
}

// Never drops or merges entries. Unknown extra item metadata is preserved inside ext.
export function completeMissingQueueItem(entry, index = 0) {
  if (!isObject(entry)) throw new Error('items[' + index + '] must be an object');
  const item = {};
  const extras = {};
  if (Object.hasOwn(entry, 'ext') && !isObject(entry.ext)) throw new Error('items[' + index + '].ext must be an object');
  for (const [key, value] of Object.entries(entry)) {
    if (ITEM_FIELDS.includes(key)) item[key] = value;
    else extras[key] = value;
  }
  if (Object.keys(extras).length) {
    for (const key of Object.keys(extras)) {
      if (item.ext && Object.hasOwn(item.ext, key)) throw new Error('items[' + index + '] has conflicting ext.' + key);
    }
    item.ext = { ...(item.ext || {}), ...extras };
  }
  if (item.reason === undefined) item.reason = item.status === 'ambiguous' ? 'ambiguous' : 'not_found';
  if (item.status === undefined) item.status = item.reason === 'ambiguous' ? 'ambiguous' : 'open';
  if (item.id === undefined && isText(item.name) && typeof item.entity_kind === 'string') {
    item.id = missingQueueId(SERVICE, item.entity_kind, item.name);
  }
  const { id, ...rest } = item;
  return { id, ...rest };
}

export function migrateMissingQueue(doc, now = new Date()) {
  if (!isObject(doc)) throw new Error('document must be an object');
  let result;
  if (doc.schema === SCHEMA) {
    result = structuredClone(doc);
    if (Array.isArray(result.items)) result.items = result.items.map(completeMissingQueueItem);
  } else {
    if (doc.schema !== undefined) throw new Error('unsupported schema: ' + doc.schema);
    if (!Array.isArray(doc.queue)) throw new Error('legacy queue must be an array');
    if (Object.hasOwn(doc, 'items')) throw new Error('legacy document also contains items');
    const { queue, ...rest } = structuredClone(doc);
    if (rest.service !== undefined && rest.service !== SERVICE) throw new Error('legacy service is not ' + SERVICE);
    const { updated_at: previousUpdatedAt, service: _service, ...extra } = rest;
    const items = queue.map((entry, index) => {
      if (!isObject(entry)) throw new Error('items[' + index + '] must be an object');
      const item = entry;
      assignAlias(item, 'name', 'query', index);
      assignAlias(item, 'entity_kind', 'kind', index);
      if (item.owner === undefined && typeof item.entity_kind === 'string' && Object.hasOwn(KIND_TO_OWNER, item.entity_kind)) {
        item.owner = KIND_TO_OWNER[item.entity_kind];
      }
      if (item.source_service === undefined) item.source_service = SERVICE;
      if (item.count === undefined) item.count = 1;
      return completeMissingQueueItem(item, index);
    });
    result = {
      schema: SCHEMA,
      service: SERVICE,
      updated_at: kstTimestamp(now),
      ...extra,
      ...(previousUpdatedAt !== undefined ? { legacy_updated_at: previousUpdatedAt } : {}),
      items
    };
  }
  const errors = validateMissingQueue(result);
  if (errors.length) throw new Error(errors.join('\n'));
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const paths = args.filter(a => a !== '--write');
  const file = paths[0] || fileURLToPath(new URL('../data/missing-queue.json', import.meta.url));
  try {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (write) {
      const migrated = migrateMissingQueue(doc);
      fs.writeFileSync(file, JSON.stringify(migrated, null, 2) + '\n');
      console.log('missing-queue: wrote ' + migrated.items.length + ' item(s) as ' + SCHEMA);
    } else {
      const errors = validateMissingQueue(doc);
      if (errors.length) throw new Error(errors.join('\n'));
      console.log('missing-queue: ' + doc.items.length + ' item(s), valid ' + SCHEMA);
    }
  } catch (error) {
    console.error('missing-queue: ' + error.message);
    process.exitCode = 1;
  }
}
