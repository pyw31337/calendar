// Admin 데이터풀 > 사진 결과 저장소.
// - 브라우저 저장소(localStorage): 화면을 열자마자 마지막 결과를 바로 보여 준다.
// - 서버 저장소(adminPhotoReports, 관리자 전용 함수 경유): 다른 기기에서도 같은 결과를 본다.
// 서버에서는 결과 문서 1~몇 개만 읽으므로 매번 전체 사진 목록(수천 건)을 다시 읽는 것보다 훨씬 싸다.

const LOCAL_PREFIX = 'letscal.admin.photoReport.';
const LEGACY_BUCKET = 'metro-live-2918e.firebasestorage.app';
const CURRENT_BUCKET = 'letscalendar-app.firebasestorage.app';

// 예전 저장소(metro-live-2918e)는 결제 계정이 꺼져 있어 모든 요청이 402 로 실패한다. 같은 파일이
// 현재 저장소(letscalendar-app)에 같은 경로로 옮겨져 있으므로 주소의 저장소 이름만 바꿔 읽는다.
export function rewriteLegacyStorageBucket(url) {
  const raw = String(url || '');
  return raw.includes(LEGACY_BUCKET) ? raw.split(LEGACY_BUCKET).join(CURRENT_BUCKET) : raw;
}

// 중복사진 결과는 수천 건이라 localStorage 용량(약 5MB)을 넘길 수 있어 IndexedDB 에 저장한다.
function openReportDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const req = indexedDB.open('letscal-admin-reports', 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('reports'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readLocalPhotoReport(kind) {
  try {
    const db = await openReportDb();
    return await new Promise(resolve => {
      const req = db.transaction('reports', 'readonly').objectStore('reports').get(kind);
      req.onsuccess = () => resolve(req.result && req.result.payload ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch (_) {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(LOCAL_PREFIX + kind) || 'null');
      return parsed && parsed.payload ? parsed : null;
    } catch (_e) { return null; }
  }
}

export async function writeLocalPhotoReport(kind, report) {
  try {
    const db = await openReportDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('reports', 'readwrite');
      if (!report) tx.objectStore('reports').delete(kind);
      else tx.objectStore('reports').put(report, kind);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {
    try {
      if (!report) window.localStorage.removeItem(LOCAL_PREFIX + kind);
      else window.localStorage.setItem(LOCAL_PREFIX + kind, JSON.stringify(report));
    } catch (_e) { /* 저장 공간이 부족하면 서버 저장소만 사용한다 */ }
  }
}

async function callAdminPhotoReports(password, body) {
  const projectId = window.__gatherFirebaseConfig?.projectId || window.firebaseConfig?.projectId || '';
  if (!projectId) throw new Error('Firebase 프로젝트 설정을 찾을 수 없습니다.');
  const response = await fetch(`https://asia-northeast3-${encodeURIComponent(projectId)}.cloudfunctions.net/adminPhotoReports`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, ...body })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) throw new Error(payload.message || `저장된 결과를 처리하지 못했습니다 (${response.status}).`);
  return payload;
}

export async function fetchRemotePhotoReport(password, kind) {
  const result = await callAdminPhotoReports(password, { action: 'get', kind });
  return result.report || null;
}

export async function saveRemotePhotoReport(password, kind, report) {
  await callAdminPhotoReports(password, { action: 'save', kind, checkedAt: report.checkedAt, payload: report.payload });
}

export function formatCheckedAt(ms) {
  const n = Number(ms) || 0;
  if (!n) return '';
  return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(new Date(n));
}

export const PHOTO_SOURCE_LABELS = { chat: '채팅', gallery: '갤러리', memo: '메모', meeting: '모임 사진', anniversary: '기념일' };

export function photoSourceLabel(source) {
  const key = String(source || '').trim();
  return PHOTO_SOURCE_LABELS[key] || key || '—';
}

const CALENDAR_TITLES = { cw: '모아엘가', kkot: '꽃잎반', jhair: '제이헤어' };
export function calendarTitleFallback(calendarId) {
  return CALENDAR_TITLES[calendarId] || calendarId;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return '—';
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`;
  return `${(n / (1024 * 1024)).toFixed(1)}MB`;
}
