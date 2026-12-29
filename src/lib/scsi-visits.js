// scsi.kr 맨 아래 방문자 수: 옛 사이트가 보여 주던 누적 값(228316)에서 이어서 사람의 글 열람을 D1 에 센다
const BASE = 228316;
const TBL = 'CREATE TABLE IF NOT EXISTS scsi_visits(day TEXT PRIMARY KEY, n INTEGER)';

// 같은 접속 주소는 REPEAT_HOURS 시간이 지난 뒤에야 다시 센다 (주소는 해시만 캐시 키로 쓰고 따로 저장하지 않는다)
const REPEAT_HOURS = 6;

async function seenRecently(request) {
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip || typeof caches === 'undefined') return false;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`scsi-visit|${ip}`));
  const id = [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  const key = new Request(`https://visit.invalid/${id}`);
  if (await caches.default.match(key)) return true;
  await caches.default.put(key, new Response('1', { headers: { 'cache-control': `public, max-age=${REPEAT_HOURS * 3600}` } }));
  return false;
}

export function countScsi(env, ctx, request) {
  if (!env?.DB || !ctx) return;
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  ctx.waitUntil((async () => {
    if (request && await seenRecently(request).catch(() => false)) return;
    const up = () => env.DB.prepare('INSERT INTO scsi_visits(day,n) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1').bind(day).run();
    await up().catch(() => env.DB.prepare(TBL).run().then(up)).catch(() => {});
  })());
}

// 화면에 보일 누적 값 (점으로 천 단위를 나눈 옛 모양 그대로: 228.316)
export async function totalScsi(env) {
  let n = 0;
  try { n = (await env.DB.prepare('SELECT COALESCE(SUM(n),0) n FROM scsi_visits').first())?.n ?? 0; } catch { /* 표가 아직 없으면 0 */ }
  return String(BASE + Number(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// HTML 안의 접속자집계 숫자 자리를 실제 값으로 바꾼다
export async function liveCount(html, env) {
  if (!env?.DB || !html.includes('접속자집계 시작')) return html;
  const v = await totalScsi(env);
  // 링크 없이 숫자만 보여 준다 (옛 사이트의 통계 주소 링크는 뺀다). 글 페이지는 따옴표 모양이 다르다
  return html.replace(/(접속자집계 시작 \{ -->\s*)<a [^>]*?style=(?:"([^"]*)"|'([^']*)')[^>]*>\[\s*[\d.]+\s*\]<\/a>/, (_, pre, s1, s2) => `${pre}<span style="${s1 ?? s2}">[ ${v} ]</span>`);
}
