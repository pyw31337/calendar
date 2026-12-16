const zlib = require('zlib');

// Admin 데이터풀 > 사진: "미태그 사진 불러오기"와 "중복사진 검사" 결과를 저장해 두고, 다음에
// 화면을 열 때 전체 photoIndex(수천 건)를 다시 읽지 않고 저장된 결과(문서 1~N개)만 읽는다.
// 결과는 gzip + base64 로 줄여 adminPhotoReports/{kind} 와 이어지는 조각 문서에 나눠 담는다.
// 클라이언트는 이 컬렉션을 직접 읽거나 쓸 수 없다 (firestore.rules 기본 거부). 관리자 비밀번호를
// 확인한 이 함수만 Admin SDK 로 접근한다.
const REPORT_KINDS = new Set(['untagged', 'dedup']);
const CHUNK_CHARS = 700 * 1024;
const MAX_CHUNKS = 8;
const COLLECTION = 'adminPhotoReports';

function createAdminPhotoReportFunctions({
  seoulFunctions,
  getFirestore,
  setAdminCorsHeaders,
  checkAdminAuthRateLimit,
  recordAdminAuthResult,
  getStoredAdminPasswordHash,
  sha256Hex
}) {
  const chunkId = (kind, index) => (index === 0 ? kind : `${kind}__${index}`);

  async function readReport(kind) {
    const db = getFirestore();
    const head = await db.collection(COLLECTION).doc(kind).get();
    if (!head.exists) return null;
    const meta = head.data() || {};
    const count = Math.max(1, Math.min(MAX_CHUNKS, Number(meta.chunks) || 1));
    let encoded = String(meta.data || '');
    if (count > 1) {
      const refs = [];
      for (let i = 1; i < count; i += 1) refs.push(db.collection(COLLECTION).doc(chunkId(kind, i)));
      const docs = await db.getAll(...refs);
      for (const doc of docs) {
        if (!doc.exists) return null;
        encoded += String((doc.data() || {}).data || '');
      }
    }
    try {
      const payload = JSON.parse(zlib.gunzipSync(Buffer.from(encoded, 'base64')).toString('utf8'));
      return { checkedAt: Number(meta.checkedAt) || 0, savedAt: Number(meta.savedAt) || 0, payload };
    } catch (err) {
      console.error('adminPhotoReports decode failed:', err);
      return null;
    }
  }

  async function writeReport(kind, checkedAt, payload) {
    const db = getFirestore();
    const encoded = zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf8')).toString('base64');
    const chunks = [];
    for (let i = 0; i < encoded.length; i += CHUNK_CHARS) chunks.push(encoded.slice(i, i + CHUNK_CHARS));
    if (chunks.length > MAX_CHUNKS) return false;
    const previous = await db.collection(COLLECTION).doc(kind).get();
    const previousChunks = previous.exists ? Math.max(1, Number((previous.data() || {}).chunks) || 1) : 1;
    const batch = db.batch();
    const savedAt = Date.now();
    batch.set(db.collection(COLLECTION).doc(kind), { kind, checkedAt, savedAt, chunks: chunks.length, encoding: 'gzip-base64', data: chunks[0] || '' });
    for (let i = 1; i < chunks.length; i += 1) {
      batch.set(db.collection(COLLECTION).doc(chunkId(kind, i)), { kind, index: i, data: chunks[i] });
    }
    for (let i = Math.max(1, chunks.length); i < previousChunks; i += 1) {
      batch.delete(db.collection(COLLECTION).doc(chunkId(kind, i)));
    }
    await batch.commit();
    return true;
  }

  const adminPhotoReports = seoulFunctions().https.onRequest(async (req, res) => {
    setAdminCorsHeaders(res);
    if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
    if (req.method !== 'POST') { res.status(405).json({ ok: false }); return; }
    const { password, action, kind } = req.body || {};
    if (typeof password !== 'string' || !password.trim()) { res.status(400).json({ ok: false }); return; }
    if (!REPORT_KINDS.has(kind) || !['get', 'save'].includes(action)) { res.status(400).json({ ok: false }); return; }
    const rateState = await checkAdminAuthRateLimit(req.ip);
    if (rateState.blocked) { res.status(429).json({ ok: false }); return; }
    const matches = sha256Hex(password.trim()) === await getStoredAdminPasswordHash();
    await recordAdminAuthResult(rateState, matches);
    if (!matches) { res.status(401).json({ ok: false }); return; }
    try {
      if (action === 'get') {
        const report = await readReport(kind);
        res.status(200).json({ ok: true, report });
        return;
      }
      const { payload } = req.body || {};
      const checkedAt = Number(req.body?.checkedAt) || Date.now();
      if (!payload || typeof payload !== 'object') { res.status(400).json({ ok: false }); return; }
      const saved = await writeReport(kind, checkedAt, payload);
      res.status(saved ? 200 : 413).json({ ok: saved, ...(saved ? {} : { message: '결과가 너무 커서 저장하지 못했습니다.' }) });
    } catch (err) {
      console.error('adminPhotoReports failed:', err);
      res.status(500).json({ ok: false });
    }
  });

  return { adminPhotoReports };
}

module.exports = { createAdminPhotoReportFunctions };
