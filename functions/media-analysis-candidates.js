'use strict';

// Shared shape of the worker's read model. The Mac worker cannot read Firestore directly (the
// production rules only allow signed-in calendar members), so listMediaAnalysisCandidates builds
// this context on the server. It is deliberately small: only the fields the Vision classifier
// actually uses, so a 400-place calendar does not turn every page fetch into a megabyte of JSON.

// Fields the classifier reads from a place row (see tools/local-media-worker/analysis-evidence.mjs
// and src/core/photo-tag-identity.js). Photo arrays and memos are never sent.
const PLACE_FIELDS = ['id', 'name', 'title', 'alias', 'aliases', 'lat', 'lng', 'latitude', 'longitude', 'updatedAt'];

// Fields the classifier reads from a meeting row. Whether a meeting has a place matters to the
// briefing, not to the classifier, so those identity fields travel without expense/photo arrays.
const MEETING_FIELDS = ['id', 'date', 'title', 'name', 'note', 'label', 'confirmed', 'place', 'placeName', 'location', 'address', 'venue'];

function liveRow(row) {
  return Boolean(row) && !row.deletedAt && !row.removedAt && !row.isDeleted;
}

function asRowList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return value && typeof value === 'object' ? Object.values(value).filter(Boolean) : [];
}

function pickFields(row, keys) {
  const source = row && typeof row === 'object' ? row : {};
  const out = {};
  keys.forEach(key => {
    if (source[key] !== undefined && source[key] !== null) out[key] = source[key];
  });
  return out;
}

// Mirrors the merge the briefing uses (functions/media-analysis-brief-data.js): the canonical
// subcollection wins over a legacy copy embedded in the calendar document, and a tombstoned
// meeting disappears from both instead of being resurrected by the legacy copy.
function mergeMeetingContext(embedded, documents) {
  const merged = new Map();
  asRowList(embedded).forEach(row => {
    const key = String(row.date || row.targetDate || row.id || '');
    if (key) merged.set(key, row);
  });
  asRowList(documents).forEach(row => {
    const key = String(row.date || row.targetDate || row.id || '');
    if (!key) return;
    if (!liveRow(row)) { merged.delete(key); return; }
    merged.set(key, { ...(merged.get(key) || {}), ...row });
  });
  return [...merged.values()].filter(liveRow);
}

function buildCalendarContext({ calendar = {}, places = [], meetings = [] } = {}) {
  const source = calendar && typeof calendar === 'object' ? calendar : {};
  return {
    id: String(source.id || ''),
    title: String(source.title || ''),
    participants: asRowList(source.participants).filter(liveRow)
      .map(row => ({ id: String(row.id || row.name || ''), name: String(row.name || '') }))
      .filter(row => row.name),
    customPersonTags: asRowList(source.customPersonTags).filter(liveRow),
    personTags: asRowList(source.personTags).filter(liveRow),
    places: asRowList(places).filter(liveRow).map(row => pickFields(row, PLACE_FIELDS)),
    confirmedMeeting: mergeMeetingContext(source.confirmedMeeting, meetings)
      .map(row => pickFields(row, MEETING_FIELDS))
  };
}

module.exports = {
  PLACE_FIELDS,
  MEETING_FIELDS,
  liveRow,
  asRowList,
  pickFields,
  mergeMeetingContext,
  buildCalendarContext
};
