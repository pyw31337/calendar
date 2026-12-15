import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCalendarContext, mergeMeetingContext } from '../functions/media-analysis-candidates.js';

// The Mac worker reads through listMediaAnalysisCandidates because Firestore rules no longer let
// an unauthenticated process read the photo index. These tests pin the two things that make that
// endpoint safe and useful: it sends only the fields the classifier reads, and its meeting merge
// agrees with the briefing (canonical subcollection wins, tombstones stay deleted).

test('calendar context carries only the fields the classifier reads', () => {
  const context = buildCalendarContext({
    calendar: {
      id: 'jhair',
      title: '제이헤어',
      availabilities: Array.from({ length: 50 }, (_, index) => ({ date: `2026-12-${String(index + 1).padStart(2, '0')}` })),
      activityLogs: [{ id: 'log' }],
      participants: [{ id: 'p1', name: '영우' }, { id: 'p2', name: '' }, { id: 'p3', name: '지운', deletedAt: 1 }],
      places: [{ id: 'legacy', name: '옛 장소', photos: [{ id: 'big' }], memo: 'x'.repeat(200) }]
    },
    places: [{ id: 'pl1', name: '황금어장', lat: 37.5, lng: 127, photos: [{ id: 'big' }], deletedAt: undefined }],
    meetings: []
  });
  assert.equal(context.id, 'jhair');
  assert.deepEqual(context.participants, [{ id: 'p1', name: '영우' }]);
  assert.deepEqual(context.places, [{ id: 'pl1', name: '황금어장', lat: 37.5, lng: 127 }]);
  assert.equal('availabilities' in context, false);
  assert.equal('activityLogs' in context, false);
  assert.equal(JSON.stringify(context).includes('big'), false, 'photo arrays never travel');
});

test('canonical meetings win over the legacy copy and a tombstone stays deleted', () => {
  const merged = mergeMeetingContext(
    [
      { date: '2026-11-21', title: '레거시 제목', expenses: [{ amount: 1 }] },
      { date: '2026-11-28', title: '지워질 모임' },
      { date: '2026-12-05', title: '레거시에만 있는 모임' }
    ],
    [
      { date: '2026-11-21', title: '황금어장 회식', confirmed: true },
      { date: '2026-11-28', deletedAt: 1, title: '지워질 모임' }
    ]
  );
  assert.deepEqual(merged.map(row => row.title), ['황금어장 회식', '레거시에만 있는 모임']);
  assert.deepEqual(merged[0].expenses, [{ amount: 1 }], 'a thin canonical row keeps legacy detail');
  assert.equal(merged.some(row => row.date === '2026-11-28'), false);
});

test('a meeting row is trimmed to identity fields', () => {
  const context = buildCalendarContext({
    calendar: {},
    places: [],
    meetings: [{ id: '2027-01-01', date: '2027-01-01', title: '신년 모임', confirmed: true, photos: [{ id: 'big' }], expenses: [{ amount: 5 }] }]
  });
  assert.deepEqual(context.confirmedMeeting, [
    { id: '2027-01-01', date: '2027-01-01', title: '신년 모임', confirmed: true }
  ]);
});
