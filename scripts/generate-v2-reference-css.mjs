// Design exports are inputs only. Namespace their CSS; never ship the mock runtime/data.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import postcss from 'postcss';

for (const [name, scope, output] of [
  ['BentoPinkFinal', '.v2-design', 'reference-home.css'],
  ['ChatFull', '.v2-chat', 'reference-chat.css'],
  ['MemoFull', '.v2-memo', 'reference-memo.css'],
  ['PlacesFull', '.v2-places', 'reference-places.css'],
  ['SettlementFull', '.v2-settlement', 'reference-settlement.css'],
]) {
  const html = execFileSync('unzip', ['-p', `designv2/${name}-html.zip`, `${name}.dc.html`], { encoding: 'utf8' });
  const css = postcss.parse(html.match(/<style>([\s\S]*?)<\/style>/)[1]);
  const animations = new Map();
  css.walkComments(comment => comment.remove());
  css.walkAtRules(/keyframes$/, rule => {
    animations.set(rule.params, `bp-${rule.params}`);
    rule.params = `bp-${rule.params}`;
  });
  css.walkRules(rule => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    rule.selectors = rule.selectors.map(selector => {
      let value = selector.replace(/\.([a-zA-Z_][\w-]*)/g, '.bp-$1');
      value = value.replace(/:root|(?<![\w.-])body(?![\w-])/g, scope);
      return value.startsWith(scope) ? value : `${scope} ${value}`;
    });
  });
  // Brand/status-green fills take --on-brand/--on-status ink instead of a literal white: the dark
  // theme's fills are bright lime, where white text is unreadable (test/on-brand-ink-guard.test.mjs).
  css.walkRules(rule => {
    let fill = '';
    rule.walkDecls(/^background(-color)?$/, decl => { fill = decl.value; });
    if (!fill || /gradient/i.test(fill)) return;
    const ink = /var\(--status-green\b/.test(fill) ? '--on-status' : (/var\(--(brand|v2-primary|accent-primary)\b/.test(fill) ? '--on-brand' : '');
    if (!ink) return;
    rule.walkDecls('color', decl => {
      if (/^(#fff(fff)?|white)$/i.test(decl.value.trim())) decl.value = `var(${ink}, white)`;
    });
  });
  // Literal purple hover shades (#6D28D9) would flash purple over the dark theme's lime buttons;
  // --cta-fill-hover is defined for Theme 2 only (dest-chrome-late.css), light keeps the literal.
  css.walkRules(rule => {
    if (!/:hover|:active/.test(rule.selector)) return;
    rule.walkDecls(/^background(-color)?$/, decl => {
      const m = decl.value.trim().match(/^(#6D28D9|#7C3AED|#7C2FE5)$/i);
      if (m) decl.value = `var(--cta-fill-hover, ${m[1]})`;
    });
  });
  css.walkDecls(decl => {
    if (/animation/.test(decl.prop)) {
      decl.value = decl.value.replace(/[a-zA-Z][\w-]*/g, word => animations.get(word) || word);
    }
  });
  // 디자인시스템 이행: 생성 CSS의 글자·간격·반경·굵기 리터럴을 토큰 단계로 수렴한다.
  const FS_REM = { '0.6': 12, '.67': 12, '.68': 12, '0.7': 12, '.71': 12, '.72': 12, '0.72': 12, '0.75': 12, '.75': 12,
    '0.76': 13, '.76': 13, '0.78': 13, '.78': 13, '0.8': 13, '.8': 13, '0.82': 13, '.82': 13, '0.825': 13, '.83': 13, '0.84': 13,
    '0.86': 15, '.86': 15, '0.875': 15, '0.88': 15, '0.9': 15, '0.92': 15, '0.9375': 15, '0.95': 15, '.96': 15, '0.96': 15, '0.98': 15,
    '1': 17, '1.02': 17, '1.05': 17, '1.08': 17, '1.1': 17, '1.15': 17,
    '1.2': 20, '1.25': 20, '1.3': 20, '1.35': 20, '1.4': 24, '1.5': 24, '1.7': 24 };
  const FS_NAME = { 12: 'fs-caption', 13: 'fs-sm', 15: 'fs-body', 17: 'fs-lg', 20: 'fs-h3', 24: 'fs-h2' };
  const SP = { 4: 4, 5: 4, 6: 8, 7: 8, 8: 8, 9: 8, 10: 12, 11: 12, 12: 12, 13: 12, 14: 16, 15: 16, 16: 16, 17: 16,
    18: 20, 19: 20, 20: 20, 21: 20, 22: 24, 23: 24, 24: 24, 25: 24, 26: 24, 28: 24, 29: 32, 30: 32, 32: 32, 34: 32,
    36: 32, 38: 40, 40: 40, 44: 48, 46: 48, 48: 48, 50: 48, 52: 48, 56: 64, 60: 64, 64: 64, 68: 64, 72: 64, 76: 64, 80: 64 };
  const SP_NAME = { 4: 'sp-1', 8: 'sp-2', 12: 'sp-3', 16: 'sp-4', 20: 'sp-5', 24: 'sp-6', 32: 'sp-8', 40: 'sp-10', 48: 'sp-12', 64: 'sp-16' };
  const RADIUS = { 3: 6, 4: 6, 5: 6, 6: 6, 7: 10, 8: 10, 9: 10, 10: 10, 11: 16, 12: 16, 13: 16, 14: 16, 15: 16, 16: 16,
    17: 16, 18: 16, 20: 24, 21: 24, 22: 24, 24: 24, 25: 24, 26: 24, 28: 24, 30: 24, 32: 24, 99: 999, 999: 999, 9999: 999 };
  const R_NAME = { 6: 'r-sm', 10: 'r-md', 16: 'r-lg', 24: 'r-xl', 999: 'r-full' };
  css.walkDecls(decl => {
    if (/clamp\(|var\(|calc\(|max\(|min\(/.test(decl.value)) return;
    if (decl.prop === 'font-size') {
      decl.value = decl.value.replace(/([0-9]*\.[0-9]+|[0-9]+)rem\b/g, (m, v) =>
        FS_REM[v] ? `var(--lds-${FS_NAME[FS_REM[v]]}, ${FS_REM[v]}px)` : m);
      decl.value = decl.value.replace(/(?<![0-9.\-])(10|11|12|12\.5|13|13\.5|14|14\.5|15|15\.5|16|16\.5|17|18|19|20|21|22|24|28|32)px\b/g,
        (m, v) => { const px = { 10: 12, 11: 12, 12: 12, '12.5': 12, 13: 13, '13.5': 13, 14: 15, '14.5': 15, 15: 15, '15.5': 15,
          16: 17, '16.5': 17, 17: 17, 18: 17, 19: 20, 20: 20, 21: 20, 22: 24, 24: 24, 28: 32, 32: 32 }[v];
          const name = px === 32 ? 'fs-h1' : FS_NAME[px]; return `var(--lds-${name}, ${px}px)`; });
    } else if (/^(margin|padding)(-|$)|^(row-|column-)?gap$/.test(decl.prop)) {
      decl.value = decl.value.replace(/(?<![0-9.\-])([0-9]+(?:\.[0-9]+)?)px\b/g, (m, v) =>
        SP[v] ? `var(--lds-${SP_NAME[SP[v]]}, ${SP[v]}px)` : m);
    } else if (decl.prop === 'border-radius') {
      decl.value = decl.value.replace(/(?<![0-9.\-])([0-9]+(?:\.[0-9]+)?)px\b/g, (m, v) =>
        RADIUS[v] ? `var(--lds-${R_NAME[RADIUS[v]]}, ${RADIUS[v]}px)` : m);
    } else if (decl.prop === 'font-weight' && decl.value.trim() === '900') {
      decl.value = decl.value.replace('900', '800');
    } else if (decl.prop === 'min-height' && decl.value.trim() === '44px') {
      decl.value = 'var(--lds-hit, 44px)';
    }
  });
  let cssText = css.toString();
  // The design exports name 'Pretendard'; the loaded web font (index.html, jsDelivr dynamic
  // subset) registers as 'Pretendard Variable'.
  cssText = cssText.replace(/'Pretendard',/g, "'Pretendard Variable', 'Pretendard',");
  // Phase1 dark tokens: do not re-literal V1 theme surface/text tokens under .v2-*.
  cssText = cssText.replace(
    /(--(?:bg-primary|bg-card|border-subtle|text-main|text-muted|text-light|surface-success|surface-confirmed))\s*:\s*#[0-9A-Fa-f]+\s*;?/g,
    '',
  );
  writeFileSync(
    `src/ui/v2/${output}`,
    `/* Generated from ${name}.dc.html. Run node scripts/generate-v2-reference-css.mjs. */\n` +
      `/* Phase1 dark tokens: surface/text vars inherit from V1 :root[data-theme] — do not re-literal light resets. */\n` +
      `${cssText}\n`,
  );
}
