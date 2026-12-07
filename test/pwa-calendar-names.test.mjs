import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const calendars = ['cw', 'kkot', 'jhair'];
const genericName = '렛츠 캘린더';

test('calendar PWA manifests keep private calendar names out of public metadata', () => {
  for (const id of calendars) {
    const manifest = JSON.parse(fs.readFileSync(`manifest-${id}.json`, 'utf8'));
    assert.equal(manifest.name, genericName, `manifest-${id}.json name`);
    assert.equal(manifest.short_name, genericName, `manifest-${id}.json short_name`);
  }
});

test('early PWA title maps keep public install labels generic', () => {
  for (const file of ['src/index.html', 'index.html']) {
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /titleByCalendar\s*=\s*\{[^}]*렛츠 캘린더/);
    assert.doesNotMatch(html, /꽃잎반|모아엘가|제이헤어/);
    assert.match(html, new RegExp(`var titles = \\{[^}]*${genericName}`));
  }
});
