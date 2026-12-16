import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 데스크톱 셸의 왼쪽 인셋은 본문(margin-left) 한 곳에서만 만든다. 셸 padding-left 와 겹치면
// 본문이 사이드바에서 ~280px 더 떨어진다 (CSS 청크 로드 순서에 따라 나타나던 레이아웃 깨짐).
const css = readFileSync(new URL('../src/ui/v2/dest-chrome-late.css', import.meta.url), 'utf8');

test('desktop shell zeroes its own padding-left so the pane margin is the single inset', () => {
  const rule = /html:has\(\.renewal-shell\.v2-design\) \.renewal-shell\.v2-design \{[^}]*padding-left:\s*0 !important;/;
  assert.match(css, rule);
  assert.match(css, /> \.bp-app-shell \{[^}]*margin-left: var\(--v2-side-nav-width, 280px\) !important;/);
});

test('gallery bento card keeps the same desktop padding as its sibling cards', () => {
  const design = readFileSync(new URL('../src/ui/v2/design.css', import.meta.url), 'utf8');
  assert.match(design, /\.v2-design \.bp-bento-card\.bp-gallery-bleed \{\s*padding: var\(--lds-sp-4, 16px\) !important;/);
});

test('signed-out admin URLs open the login gate, not the marketing landing', () => {
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(main, /const adminEntry = /);
  assert.match(main, /if \(resetJustDone \|\| adminEntry \|\| accountStatusGate\) \{\s*const \{ renderAuthGate \}/);
  assert.match(main, /const accountStatusGate = authStatus === 'no-calendar' \|\| authStatus === 'disabled' \|\| authStatus === 'registration-pending'/);
});

test('service worker hands redirected navigations back to the browser instead of failing them', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /response\.type === 'opaqueredirect'\) return response;/);
});
