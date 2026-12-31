import test from 'node:test';
import assert from 'node:assert/strict';

// landing-demo-stubs.js reads window globals at call time; give it the same minimal browser-ish
// surface its own modules expect. Node runs each test file in its own process.
globalThis.window = globalThis;
const { installDemoStubs } = await import('../src/ui/landing-demo-stubs.js');

test('installDemoStubs copies icons and component aliases into GATHER_UI_DEPS without app-main', () => {
  const GalleryIcon = () => null;
  const AutoGrowTextarea = () => null;
  window.GATHER_UI_COMPONENTS = { GalleryIcon, AutoGrowTextarea, PhotoCommentCountBadge: () => null };
  window.GATHER_UI_DEPS = {};
  installDemoStubs([{ id: 'food', name: '식비' }]);
  const deps = window.GATHER_UI_DEPS;
  // PhotoGallery reads GalleryIcon from __deps only; missing → React #130 (2026-12-31 deploy regression).
  assert.equal(deps.GalleryIcon, GalleryIcon);
  assert.equal(deps.AutoGrowTextarea, AutoGrowTextarea);
  assert.equal(deps.PhotoCommentCountBadge, window.GATHER_UI_COMPONENTS.PhotoCommentCountBadge);
  // demo stubs already present must not be overwritten by the module syncs that follow.
  assert.deepEqual(deps.getActiveParticipants({ participants: [{ id: 'a' }, { id: 'b', deletedAt: 1 }] }), [{ id: 'a' }]);
});

test('installDemoStubs fills the pure helpers DateModal and PhotoGallery read from GATHER_UI_DEPS', () => {
  window.GATHER_UI_COMPONENTS = {};
  window.GATHER_UI_DEPS = {};
  installDemoStubs([{ id: 'food', name: '식비' }]);
  const deps = window.GATHER_UI_DEPS;
  // DateModal's useState initializer calls getPlaceCategories(calendar)[0] — an undefined dep threw.
  assert.equal(typeof deps.getPlaceCategories, 'function');
  assert.ok(Array.isArray(deps.getPlaceCategories({})));
  assert.equal(typeof deps.normalizePlaceDateForSort, 'function');
  assert.equal(typeof deps.sanitizeText, 'function');
  // CalendarGrid/DateModal call these directly; missing holiday names crashed DateModal (reading 'length').
  assert.deepEqual(deps.getHolidayNamesForDate('2026-12-25'), ['성탄절']);
  assert.ok(deps.getPlaceCategoryMarkerContent({ id: 'cafe' }).shapes.length > 0);
  assert.equal(deps.dateStrToHashtag('2026-12-06'), '261206');
  assert.equal(deps.renderTextWithUrlBadge('hello'), 'hello');
  assert.equal(typeof deps.getPhotoCommentCount, 'function');
  assert.equal(typeof deps.autoGrowTextarea, 'function');
});
