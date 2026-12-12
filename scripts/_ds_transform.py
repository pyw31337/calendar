"""렛츠캘린더 디자인시스템 이행 변환 (2026-12-12).

저장소 루트에서 실행하면 원본 소스만 변환한다.
- src/index.html: 토큰·기본형 링크
- src/app.css: 루트 변수 매핑 + 리터럴 치환
- src/ui/v2/*.css: 리터럴 치환
- src/ui/landing.js: 인라인 <style> 블록만 리터럴 치환
- scripts/generate-v2-reference-css.mjs: 토큰 매핑 단계 추가
각 치환은 횟수를 세고, 핵심 항목은 허용오차 ±5로 assert한다.
"""
import collections
import pathlib
import re

E = pathlib.Path('.')
counts = collections.Counter()

TOKENS_LINK = '<link rel="stylesheet" href="https://pyw31337.github.io/lets/sdk/lds-tokens.css?v=1.0.0" />'
BASE_LINK = '<link rel="stylesheet" href="https://pyw31337.github.io/lets/sdk/lds-base.css?v=1.0.0" />'


def exact(path, pairs, label):
    s = path.read_text()
    for old, new, want in pairs:
        got = s.count(old)
        assert abs(got - want) <= 5 and got > 0, f'{path}: {old!r} count {got} != {want}'
        s = s.replace(old, new)
        counts[label] += got
    path.write_text(s)


exact(E / 'src/index.html', [
    ('<script src="https://pyw31337.github.io/lets/sdk/lets-auth.js?v=20261211d"></script>',
     TOKENS_LINK + '\n' + BASE_LINK + '\n'
     '<script src="https://pyw31337.github.io/lets/sdk/lets-auth.js?v=20261211d"></script>', 1),
], 'index token links')

FS_REM = {}
for v in ['0.6', '.67', '.68', '0.7', '.71', '.72', '0.72', '0.75', '.75']:
    FS_REM[v] = 'fs-caption, 12'
for v in ['0.76', '.76', '0.78', '.78', '0.8', '.8', '0.82', '.82',
          '0.825', '.83', '0.84']:
    FS_REM[v] = 'fs-sm, 13'
for v in ['0.86', '.86', '0.875', '0.88', '0.9', '0.92', '0.9375',
          '0.95', '.96', '0.96', '0.98']:
    FS_REM[v] = 'fs-body, 15'
for v in ['1', '1.02', '1.05', '1.08', '1.1', '1.15']:
    FS_REM[v] = 'fs-lg, 17'
for v in ['1.2', '1.25', '1.3', '1.35']:
    FS_REM[v] = 'fs-h3, 20'
for v in ['1.4', '1.5', '1.7']:
    FS_REM[v] = 'fs-h2, 24'
for v in ['2.9', '3.4', '4.35']:
    FS_REM[v] = 'fs-display, 48'
FS_PX = {'10': 'fs-caption, 12', '11': 'fs-caption, 12',
         '12': 'fs-caption, 12', '12.5': 'fs-caption, 12',
         '13': 'fs-sm, 13', '13.5': 'fs-sm, 13',
         '14': 'fs-body, 15', '14.5': 'fs-body, 15', '15': 'fs-body, 15',
         '15.5': 'fs-body, 15', '16': 'fs-lg, 17', '16.5': 'fs-lg, 17',
         '17': 'fs-lg, 17', '18': 'fs-lg, 17', '19': 'fs-h3, 20',
         '20': 'fs-h3, 20', '21': 'fs-h3, 20', '22': 'fs-h2, 24',
         '24': 'fs-h2, 24', '28': 'fs-h1, 32', '32': 'fs-h1, 32'}
SP = {'4': 'sp-1, 4', '5': 'sp-1, 4',
      '6': 'sp-2, 8', '7': 'sp-2, 8', '8': 'sp-2, 8', '9': 'sp-2, 8',
      '10': 'sp-3, 12', '11': 'sp-3, 12', '12': 'sp-3, 12', '13': 'sp-3, 12',
      '14': 'sp-4, 16', '15': 'sp-4, 16', '16': 'sp-4, 16', '17': 'sp-4, 16',
      '18': 'sp-5, 20', '19': 'sp-5, 20', '20': 'sp-5, 20', '21': 'sp-5, 20',
      '22': 'sp-6, 24', '23': 'sp-6, 24', '24': 'sp-6, 24', '25': 'sp-6, 24',
      '26': 'sp-6, 24', '28': 'sp-6, 24',
      '29': 'sp-8, 32', '30': 'sp-8, 32', '32': 'sp-8, 32', '34': 'sp-8, 32',
      '36': 'sp-8, 32', '38': 'sp-10, 40', '40': 'sp-10, 40',
      '44': 'sp-12, 48', '46': 'sp-12, 48', '48': 'sp-12, 48',
      '50': 'sp-12, 48', '52': 'sp-12, 48',
      '56': 'sp-16, 64', '60': 'sp-16, 64', '64': 'sp-16, 64',
      '68': 'sp-16, 64', '72': 'sp-16, 64', '76': 'sp-16, 64',
      '80': 'sp-16, 64'}
RADIUS = {'3': 'r-sm, 6', '4': 'r-sm, 6', '5': 'r-sm, 6', '6': 'r-sm, 6',
          '7': 'r-md, 10', '8': 'r-md, 10', '9': 'r-md, 10', '10': 'r-md, 10',
          '11': 'r-lg, 16', '12': 'r-lg, 16', '13': 'r-lg, 16',
          '14': 'r-lg, 16', '15': 'r-lg, 16', '16': 'r-lg, 16',
          '17': 'r-lg, 16', '18': 'r-lg, 16',
          '20': 'r-xl, 24', '21': 'r-xl, 24', '22': 'r-xl, 24',
          '24': 'r-xl, 24', '25': 'r-xl, 24', '26': 'r-xl, 24',
          '28': 'r-xl, 24', '30': 'r-xl, 24', '32': 'r-xl, 24',
          '99': 'r-full, 999', '999': 'r-full, 999', '9999': 'r-full, 999'}
FW = {'900': '800'}


def tok(spec):
    name, val = spec.split(', ')
    if name == 'fs-display':
        return 'var(--lds-fs-display, clamp(32px, 5vw, 48px))'
    return f'var(--lds-{name}, {val}px)'


def decl_sub(s, props, mapping, label, unit='px'):
    def repl(m):
        if 'clamp(' in m.group(2) or 'var(' in m.group(2) or 'calc(' in m.group(2) \
                or 'max(' in m.group(2) or 'min(' in m.group(2):
            return m.group(0)

        def one(mm):
            v = mm.group(1)
            if v in mapping:
                counts[f'{label} {v}{unit}'] += 1
                return tok(mapping[v])
            return mm.group(0)
        return m.group(1) + re.sub(
            r'(?<![0-9.\-])([0-9]*\.[0-9]+|[0-9]+)' + unit + r'\b', one, m.group(2))
    return re.sub(r'((?:' + props + r')\s*:\s*)([^;}]+)', repl, s)


def literal_rules(s):
    s = decl_sub(s, r'font-size', FS_REM, 'font-size', unit='rem')
    s = decl_sub(s, r'font-size', FS_PX, 'font-size')
    s = decl_sub(s, r'(?:margin|padding)(?:-[a-z]+)?|gap|row-gap|column-gap',
                 SP, 'spacing')
    s = decl_sub(s, r'border-radius', RADIUS, 'radius')

    def fw(m):
        if m.group(2) in FW:
            counts[f'font-weight {m.group(2)}'] += 1
            return m.group(1) + FW[m.group(2)]
        return m.group(0)
    s = re.sub(r'(font-weight\s*:\s*)([0-9]+)\b', fw, s)
    s, n = re.subn(r'(min-height\s*:\s*)44px\b', r'\g<1>var(--lds-hit, 44px)', s)
    counts['min-height 44'] += n
    return s


p = E / 'src/app.css'
exact(p, [
    ("  --font-sans: 'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;",
     "  --font-sans: var(--lds-font-sans, 'Pretendard Variable', Pretendard, sans-serif);\n"
     '  /* 디자인시스템 이행: 액센트 배리에이션(인디고)만 토큰으로 덮어쓴다.\n'
     '     바탕·잉크·선 색은 자체 다크 블록이 값만 바꾸는 구조라 리터럴로\n'
     '     유지한다(다크에서 뒤집히는 토큰에 매핑하면 충돌). */\n'
     '  --lds-accent: var(--accent-primary); --lds-accent-deep: var(--accent-secondary);\n'
     '  --lds-accent-soft: var(--surface-hover-tint); --lds-focus: var(--accent-primary);', 1),
    ('  --radius-lg: 10px;', '  --radius-lg: var(--lds-r-md, 10px);', 1),
    ('  --radius-md: 10px;', '  --radius-md: var(--lds-r-md, 10px);', 1),
    ('  --radius-sm: 6px;', '  --radius-sm: var(--lds-r-sm, 6px);', 1),
    ('  --radius-full: 9999px;', '  --radius-full: var(--lds-r-full, 999px);', 1),
    ('  --space-1: 4px;', '  --space-1: var(--lds-sp-1, 4px);', 1),
    ('  --space-2: 8px;', '  --space-2: var(--lds-sp-2, 8px);', 1),
    ('  --space-3: 12px;', '  --space-3: var(--lds-sp-3, 12px);', 1),
    ('  --space-4: 16px;', '  --space-4: var(--lds-sp-4, 16px);', 1),
    ('  --space-5: 20px;', '  --space-5: var(--lds-sp-5, 20px);', 1),
    ('  --space-6: 24px;', '  --space-6: var(--lds-sp-6, 24px);', 1),
    ('  --space-8: 32px;', '  --space-8: var(--lds-sp-8, 32px);', 1),
    ('  --space-10: 40px;', '  --space-10: var(--lds-sp-10, 40px);', 1),
    ('  --font-size-2xs: max(12px, 0.75rem);',
     '  --font-size-2xs: var(--lds-fs-caption, 12px);', 1),
    ('  --font-size-xs: max(12px, 0.75rem);',
     '  --font-size-xs: var(--lds-fs-caption, 12px);', 1),
    ('  --font-size-sm: max(12px, 0.75rem);',
     '  --font-size-sm: var(--lds-fs-caption, 12px);', 1),
    ('  --font-size-md: max(12px, 0.8rem);',
     '  --font-size-md: var(--lds-fs-sm, 13px);', 1),
    ('  --font-size-base: max(12px, 0.85rem);',
     '  --font-size-base: var(--lds-fs-body, 15px);', 1),
], 'app root mapping')
p.write_text(literal_rules(p.read_text()))

exact(E / 'src/ui/v2/design.css', [
    ('  --v2-fs-2xs: max(12px, 0.75rem);   /* never under 12px, even at 80% root scale */',
     '  --v2-fs-2xs: var(--lds-fs-caption, 12px);', 1),
    ('  --v2-fs-xs: max(12px, 0.75rem);',
     '  --v2-fs-xs: var(--lds-fs-caption, 12px);', 1),
    ('  --v2-fs-sm: max(12px, 0.75rem);',
     '  --v2-fs-sm: var(--lds-fs-caption, 12px);', 1),
    ('  --v2-fs-md: 0.90rem;    /* tested V2 chat body scale */',
     '  --v2-fs-md: var(--lds-fs-body, 15px);', 1),
    ('  --v2-fs-base: 0.94rem;  /* mock nav item 0.82 + ~15%; keep the tested V2 type scale */',
     '  --v2-fs-base: var(--lds-fs-body, 15px);', 1),
    ('  --v2-fs-lg: 0.94rem;    /* mock memo title 0.86 + ~9% */',
     '  --v2-fs-lg: var(--lds-fs-body, 15px);', 1),
    ('  --v2-fs-title: 1.2rem; /* tested V2 title scale */',
     '  --v2-fs-title: var(--lds-fs-h3, 20px);', 1),
], 'v2 type scale mapping')

for css in sorted((E / 'src/ui/v2').glob('*.css')):
    css.write_text(literal_rules(css.read_text()))
    counts['v2 css files'] += 1

p = E / 'src/ui/landing.js'
s = p.read_text()
exact_pairs = [
    ('[data-landing] .lg-wrap{width:100%;max-width:1120px;margin:0 auto;padding:0 clamp(18px,4vw,32px)}',
     '[data-landing] .lg-wrap{width:100%;max-width:var(--lds-page-max,1320px);margin:0 auto;'
     'padding:0 var(--lds-gutter,clamp(16px,4vw,32px))}', 1),
    ('[data-landing] .lg-section{padding:clamp(48px,7vw,96px) 0}',
     '[data-landing] .lg-section{padding:var(--lds-sec-gap,clamp(40px,6vw,72px)) 0}', 1),
    ('font-size:clamp(32px,4.3vw,58px)',
     'font-size:var(--lds-fs-display,clamp(32px,5vw,48px))', 1),
    ('font-size:clamp(24px,3.1vw,38px)', 'font-size:clamp(24px,3.1vw,32px)', 1),
]
for old, new, want in exact_pairs:
    got = s.count(old)
    assert abs(got - want) <= 5 and got > 0, f'landing: {old!r} count {got}'
    s = s.replace(old, new)
    counts['landing special'] += got


def style_repl(m):
    counts['landing style blocks'] += 1
    return m.group(1) + literal_rules(m.group(2)) + m.group(3)


s2 = re.sub(r'(<style>)(.*?)(</style>)', style_repl, s, flags=re.S)
assert s2 != s, 'landing.js style block'
p.write_text(s2)

p = E / 'scripts/generate-v2-reference-css.mjs'
s = p.read_text()
anchor = "  let cssText = css.toString();"
assert s.count(anchor) == 1, 'generator anchor'
mapping_js = """  // 디자인시스템 이행: 생성 CSS의 글자·간격·반경·굵기 리터럴을 토큰 단계로 수렴한다.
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
    if (/clamp\\(|var\\(|calc\\(|max\\(|min\\(/.test(decl.value)) return;
    if (decl.prop === 'font-size') {
      decl.value = decl.value.replace(/([0-9]*\\.[0-9]+|[0-9]+)rem\\b/g, (m, v) =>
        FS_REM[v] ? `var(--lds-${FS_NAME[FS_REM[v]]}, ${FS_REM[v]}px)` : m);
      decl.value = decl.value.replace(/(?<![0-9.\\-])(10|11|12|12\\.5|13|13\\.5|14|14\\.5|15|15\\.5|16|16\\.5|17|18|19|20|21|22|24|28|32)px\\b/g,
        (m, v) => { const px = { 10: 12, 11: 12, 12: 12, '12.5': 12, 13: 13, '13.5': 13, 14: 15, '14.5': 15, 15: 15, '15.5': 15,
          16: 17, '16.5': 17, 17: 17, 18: 17, 19: 20, 20: 20, 21: 20, 22: 24, 24: 24, 28: 32, 32: 32 }[v];
          const name = px === 32 ? 'fs-h1' : FS_NAME[px]; return `var(--lds-${name}, ${px}px)`; });
    } else if (/^(margin|padding)(-|$)|^(row-|column-)?gap$/.test(decl.prop)) {
      decl.value = decl.value.replace(/(?<![0-9.\\-])([0-9]+(?:\\.[0-9]+)?)px\\b/g, (m, v) =>
        SP[v] ? `var(--lds-${SP_NAME[SP[v]]}, ${SP[v]}px)` : m);
    } else if (decl.prop === 'border-radius') {
      decl.value = decl.value.replace(/(?<![0-9.\\-])([0-9]+(?:\\.[0-9]+)?)px\\b/g, (m, v) =>
        RADIUS[v] ? `var(--lds-${R_NAME[RADIUS[v]]}, ${RADIUS[v]}px)` : m);
    } else if (decl.prop === 'font-weight' && decl.value.trim() === '900') {
      decl.value = decl.value.replace('900', '800');
    } else if (decl.prop === 'min-height' && decl.value.trim() === '44px') {
      decl.value = 'var(--lds-hit, 44px)';
    }
  });
"""
s = s.replace(anchor, mapping_js + anchor)
counts['generator mapping'] += 1
p.write_text(s)

exact(E / 'scripts/check-design-rules.mjs', [
    (r"if (!/font-size:\\s*(0\\.88rem|1rem|16px)/.test(css)) {",
     r"if (!/font-size:\\s*(0\\.88rem|1rem|16px|max\\(16px|var\\(--lds-(input-fs|fs-lg))/.test(css)) {", 1),
], 'design guard token form')

for k in sorted(counts):
    print(k, counts[k])
print('total', sum(counts.values()))
