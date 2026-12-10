// Keeps <meta name="theme-color"> in step with what sits right under the status bar.
//
// index.html ships a single static purple (#4F46E5). Safari (iOS 15+) and Android Chrome tint
// the status-bar / top browser strip with it, so in dark mode the strip stayed purple above a
// lime hero or a black page header. The color now follows the theme and the page: the home tab
// opens on the hero slab (purple in light, Theme 2 lime in dark), every other tab on its own
// page header (white in light, near-black in dark).
// The hero color also follows the color theme's point color (<html data-accent>, color-themes.css).
const THEME_COLORS = {
  light: { home: '#4F46E5', page: '#FFFFFF', accents: { orange: '#FF5F0F', blue: '#1F6BFF', pink: '#FF2D6F' } },
  dark: { home: '#C9FD58', page: '#1C1C1E', accents: { orange: '#FF7A1A', blue: '#4DA3FF', pink: '#FF4F8B' } }
};

export function resolveThemeColor(theme, isHome, accent = '') {
  const palette = THEME_COLORS[theme === 'dark' ? 'dark' : 'light'];
  if (!isHome) return palette.page;
  return palette.accents[accent] || palette.home;
}

function currentTheme(doc) {
  // 통합 로그인 SDK(lets-auth)는 data-lets-theme 에 테마를 쓰고, 앱은 data-theme 을 쓴다.
  // 둘 중 어느 쪽으로 어두워져도 브라우저 상단 색이 어긋나지 않게 함께 본다.
  const el = doc.documentElement;
  const mode = el.getAttribute('data-theme') || el.getAttribute('data-lets-theme');
  return mode === 'dark' ? 'dark' : 'light';
}

function currentAccent(doc) {
  return doc.documentElement.getAttribute('data-accent') || '';
}

function writeThemeColor(doc, color) {
  const metas = doc.querySelectorAll('meta[name="theme-color"]');
  if (metas.length === 0) {
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', color);
    doc.head.appendChild(meta);
    return;
  }
  metas.forEach(meta => {
    if (meta.getAttribute('content') !== color) meta.setAttribute('content', color);
  });
}

// Applies now and again whenever <html data-theme> or data-accent flips. Returns a cleanup function.
export function syncThemeColor(isHome, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.documentElement) return () => {};
  const apply = () => writeThemeColor(doc, resolveThemeColor(currentTheme(doc), isHome, currentAccent(doc)));
  apply();
  if (typeof MutationObserver !== 'function') return () => {};
  const observer = new MutationObserver(apply);
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-lets-theme', 'data-accent'] });
  return () => observer.disconnect();
}
