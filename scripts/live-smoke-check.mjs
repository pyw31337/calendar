const DEFAULT_BASE_URL = 'https://pyw31337.github.io/calendar/';
const baseUrl = process.env.CALENDAR_LIVE_BASE_URL || DEFAULT_BASE_URL;
const cacheBust = process.env.CALENDAR_LIVE_CACHE_BUST || Date.now().toString(36);
const expectedBuildSha = String(process.env.EXPECTED_BUILD_SHA || '').trim();
const REQUEST_TIMEOUT_MS = 6_000;
// Pages' CDN normally updates within a minute, but a freshly published artifact
// can remain behind an edge cache for more than two minutes.  Keep the live
// smoke strict about the exact build while allowing enough time for that
// documented propagation race instead of recording a false failed deployment.
const DEPLOY_PROPAGATION_RETRY_MS = 10_000;
const DEFAULT_DEPLOY_PROPAGATION_ATTEMPTS = 25;
const configuredDeployAttempts = Number.parseInt(process.env.PAGES_DEPLOY_MAX_ATTEMPTS || '', 10);
const maxDeployAttempts = expectedBuildSha
  ? (Number.isFinite(configuredDeployAttempts) && configuredDeployAttempts > 0
      ? configuredDeployAttempts
      : DEFAULT_DEPLOY_PROPAGATION_ATTEMPTS)
  : 1;

const pages = [
  '?id=kkot',
  '?id=jhair',
  '?id=cw',
  '?id=cw&view=chat',
  '?id=cw&view=memo',
  '?id=cw&view=places',
  '?id=cw&view=gallery',
  '?id=kkot&view=places',
  '?id=kkot&view=gallery',
  '?id=kkot&view=memo',
  '?id=jhair&view=chat',
  '?admin=1',
  '?admin=1&id=cw',
  '?admin=1&id=jhair',
  '?admin=1&search=%EB%B0%95&cal=all',
  '?admin=1&restore=1'
];

const sharePages = [
  ['kkot', '꽃잎반 캘린더'],
  ['cw', '모아엘가 캘린더'],
  ['jhair', '제이헤어 캘린더']
];

const CLASSIC_REQUIRED_SCRIPT_MARKERS = [
  'assets/app-main.js',
  'assets/app-utils.js',
  'assets/app-notifications.js',
  'assets/firebase-services.js',
  'assets/ui-side-menu.js',
  'assets/ui-icons.js',
  'assets/ui-widgets.js',
  'assets/ui-shared.js',
  'assets/ui-date-modal.js',
  'assets/ui-chat-room.js',
  'assets/ui-places.js',
  'assets/ui-admin-dashboard.js'
];

function withCacheBust(path) {
  if (path.startsWith('assets/') || path.startsWith('/')) {
    return new URL(path.replace(/^\//, ''), baseUrl).toString();
  }
  const sep = path.includes('?') ? '&' : '?';
  return new URL(`${path}${sep}_v=${cacheBust}`, baseUrl).toString();
}

function resolveAssetUrl(path, fallbackBase = baseUrl) {
  const normalized = String(path || '').replace(/^\/?\.\//, '').replace(/^\//, '');
  return new URL(normalized.startsWith('assets/') ? normalized : path, normalized.startsWith('assets/') ? baseUrl : fallbackBase).toString();
}

function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}

async function checkUrl(url, validate) {
  const response = await fetchWithTimeout(url, {
    redirect: 'follow',
    headers: { 'Cache-Control': 'no-cache' }
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  validate?.(text, url);
  console.log(`[live-smoke] ${response.status} ${url} bytes=${text.length}`);
  return text;
}

function isViteHtml(html) {
  return html.includes('type="module"') && /assets\/index-[^"]+\.js/.test(html);
}

function isClassicHtml(html) {
  return html.includes('assets/app-main.js') && html.includes('assets/app-utils.js');
}

const indexBaseUrl = new URL('.', baseUrl).toString();
let indexText = '';
for (let attempt = 1; attempt <= maxDeployAttempts; attempt += 1) {
  const indexUrl = `${indexBaseUrl}?_v=${cacheBust}-${attempt}`;
  try {
    indexText = await checkUrl(indexUrl, (html, url) => {
      if (!html.includes('<div id="root">')) throw new Error(`Missing root element: ${url}`);
      if (!isViteHtml(html) && !isClassicHtml(html)) {
        throw new Error(`Unrecognized deployment HTML (neither Vite nor classic): ${url}`);
      }
      if (expectedBuildSha) {
        const match = html.match(/<meta\s+name="build-sha"\s+content="([^"]*)"/i);
        if (!match || match[1] !== expectedBuildSha) {
          throw new Error(`Deployed build SHA mismatch at ${url}: expected ${expectedBuildSha}, got ${match?.[1] || 'missing'}`);
        }
        console.log(`[live-smoke] build SHA verified ${expectedBuildSha}`);
      }
    });
    break;
  } catch (error) {
    const isDeployRace = expectedBuildSha && String(error?.message || '').includes('Deployed build SHA mismatch');
    if (!isDeployRace || attempt === maxDeployAttempts) throw error;
    console.log(`[live-smoke] Pages propagation pending (${attempt}/${maxDeployAttempts}); retrying in ${DEPLOY_PROPAGATION_RETRY_MS / 1_000}s`);
    await new Promise(resolve => setTimeout(resolve, DEPLOY_PROPAGATION_RETRY_MS));
  }
}

const mode = isViteHtml(indexText) ? 'vite' : 'classic';
console.log(`[live-smoke] deployment mode: ${mode}`);

for (const page of pages) {
  await checkUrl(withCacheBust(page), (html, url) => {
    if (!html.includes('<div id="root">')) throw new Error(`Missing root element: ${url}`);
    if (mode === 'vite') {
      if (!isViteHtml(html)) throw new Error(`Expected Vite module bundle on ${url}`);
    } else {
      if (!html.includes('assets/app-utils.js')) throw new Error(`Missing app-utils: ${url}`);
      if (!html.includes('assets/app-notifications.js')) throw new Error(`Missing app-notifications: ${url}`);
    }
  });
}

for (const [calendarId, expectedTitle] of sharePages) {
  await checkUrl(withCacheBust(`share/${calendarId}/`), (html, url) => {
    if (!html.includes(`<title>${expectedTitle}</title>`)) {
      throw new Error(`Share page title mismatch: ${url}`);
    }
    if (!html.includes(`property="og:title" content="${expectedTitle}"`)) {
      throw new Error(`Share page og:title mismatch: ${url}`);
    }
    if (!html.includes(`href="https://pyw31337.github.io/calendar/?id=${calendarId}"`)) {
      throw new Error(`Share page canonical mismatch: ${url}`);
    }
    if (!html.includes(`property="og:url" content="https://pyw31337.github.io/calendar/share/${calendarId}/"`)) {
      throw new Error(`Share page og:url mismatch: ${url}`);
    }
    if (!html.includes(`github.io/calendar/?id=${calendarId}`)) {
      throw new Error(`Share page redirect target mismatch: ${url}`);
    }
  });
}

if (mode === 'vite') {
  const jsMatch = indexText.match(/src="([^"]*assets\/index-[^"]+\.js)"/);
  const cssMatch = indexText.match(/href="([^"]*assets\/index-[^"]+\.css)"/);
  if (!jsMatch) throw new Error('Vite index missing assets/index-*.js');
  if (!cssMatch) throw new Error('Vite index missing assets/index-*.css');

  const jsUrl = new URL(jsMatch[1], baseUrl).toString();
  const cssUrl = new URL(cssMatch[1], baseUrl).toString();

  const jsBody = await checkUrl(jsUrl, (text, url) => {
    if (!text.trim()) throw new Error(`Empty JS entry: ${url}`);
  });
  await checkUrl(cssUrl, (text, url) => {
    if (!text.trim()) throw new Error(`Empty CSS bundle: ${url}`);
  });

  const chunkUrls = [...new Set([
    ...[...indexText.matchAll(/["']([^"']*assets\/[^"']+\.js)["']/g)].map(m => resolveAssetUrl(m[1], baseUrl)),
    ...[...jsBody.matchAll(/["']([^"']*assets\/[^"']+\.js)["']/g)].map(m => resolveAssetUrl(m[1], jsUrl))
  ])];
  let combined = jsBody;
  let totalBytes = jsBody.length;
  for (const cu of chunkUrls.slice(0, 40)) {
    try {
      const response = await fetchWithTimeout(cu, { redirect: 'follow' });
      if (!response.ok) throw new Error(`${response.status} ${cu}`);
      const body = await response.text();
      if (body && body.length) {
        combined += body;
        totalBytes += body.length;
        console.log(`[live-smoke] chunk ${cu.split('/').pop()} bytes=${body.length}`);
      }
    } catch (e) {
      console.log(`[live-smoke] chunk skip ${cu}: ${e.message}`);
    }
  }
  if (totalBytes < 100000) throw new Error(`Vite JS chunks too small total=${totalBytes}`);
  for (const needle of ['AdminDashboard', 'MemoView', 'ChatRoomView', 'GATHER_APP_CONSTANTS', 'createRoot']) {
    if (!combined.includes(needle)) throw new Error(`Marker "${needle}" missing across Vite chunks`);
    console.log(`[live-smoke] marker ok ${needle} @ vite-chunks`);
  }
} else {
  for (const marker of CLASSIC_REQUIRED_SCRIPT_MARKERS) {
    if (!indexText.includes(marker)) throw new Error(`index.html missing required script: ${marker}`);
  }
  const assetPaths = [...new Set(
    [...indexText.matchAll(/src="(assets\/(?:app|ui|firebase)[^"]+\.js(?:\?v=[^"]+)?)"/g)].map(m => m[1])
  )];
  if (assetPaths.length < 10) throw new Error(`Too few asset scripts parsed (${assetPaths.length})`);
  console.log(`[live-smoke] parsed ${assetPaths.length} asset scripts from index`);
  for (const asset of assetPaths) {
    await checkUrl(withCacheBust(asset), (text, url) => {
      if (!text.trim()) throw new Error(`Empty asset response: ${url}`);
    });
  }
  const criticalChecks = [
    ['ui-side-menu.js', 'MainSideMenu'],
    ['ui-icons.js', 'GATHER_UI_COMPONENTS'],
    ['ui-widgets.js', 'UrlCapsuleBadge'],
    ['app-main.js', 'GATHER_APP_CONSTANTS']
  ];
  for (const [file, needle] of criticalChecks) {
    const fromIndex = assetPaths.find(p => p.includes(file));
    const finalUrl = withCacheBust(fromIndex || `assets/${file}`);
    const body = await (await fetchWithTimeout(finalUrl, { redirect: 'follow' })).text();
    if (!body.includes(needle)) throw new Error(`Marker "${needle}" missing in ${finalUrl}`);
    console.log(`[live-smoke] marker ok ${needle} @ ${fromIndex || file}`);
  }
}

const FUNCTIONS_BASE = 'https://asia-northeast3-metro-live-2918e.cloudfunctions.net';
const functionProbes = [
  ['rebuildPhotoIndex', [405], 'Method not allowed'],
  ['listPublicCalendarSummaries', [401], 'Sign-in required'],
  // The proxy now treats an empty request as a valid coordinate-mode probe and returns a
  // structured empty result, so the smoke contract must not require the retired 400 response.
  ['kakaoLocalSearchProxy', [200], '"ok":true']
];
const FUNCTION_PROBE_TIMEOUT_MS = 25_000;
for (const [name, okCodes, needle] of functionProbes) {
  const url = `${FUNCTIONS_BASE}/${name}`;
  let response;
  let text = '';
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      response = await fetchWithTimeout(url, { redirect: 'follow' }, FUNCTION_PROBE_TIMEOUT_MS);
      text = await response.text();
      break;
    } catch (err) {
      lastError = err;
      if (attempt < 2) {
        console.warn(`[live-smoke] function probe retry ${name} after ${err.message}`);
        await new Promise(r => setTimeout(r, 2000));
      }
    }
  }
  if (!response) throw lastError;
  if (response.status === 404) throw new Error(`Cloud Function missing (not deployed): ${name}`);
  if (!okCodes.includes(response.status)) {
    throw new Error(`Cloud Function ${name} unexpected ${response.status}`);
  }
  if (needle && !text.includes(needle)) throw new Error(`Cloud Function ${name} body mismatch`);
  console.log(`[live-smoke] function ok ${name} ${response.status}`);
}
const photoIndexTrigger = await fetchWithTimeout(`${FUNCTIONS_BASE}/onMessagePhotoIndexWrite`, { redirect: 'follow' }, FUNCTION_PROBE_TIMEOUT_MS);
if (photoIndexTrigger.status === 404) {
  throw new Error('Cloud Function missing (not deployed): onMessagePhotoIndexWrite');
}
console.log(`[live-smoke] function trigger onMessagePhotoIndexWrite ${photoIndexTrigger.status}`);

console.log('Live smoke check passed.');
