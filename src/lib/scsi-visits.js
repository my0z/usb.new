// scsi.kr 맨 아래 방문자 수: 옛 사이트가 보여 주던 누적 값(228316)에서 이어서 사람의 글 열람을 D1 에 센다
const BASE = 228316;
const TBL = 'CREATE TABLE IF NOT EXISTS scsi_visits(day TEXT PRIMARY KEY, n INTEGER)';

export function countScsi(env, ctx) {
  if (!env?.DB || !ctx) return;
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  ctx.waitUntil((async () => {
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
  // 옛 사이트에서 usb.kr 의 Cloudflare 통계 주소가 그대로 남아 있었다: scsi.kr 영역 통계로 바꾼다
  return html.replace(/(접속자집계 시작 \{ -->\s*<a [^>]*>)\[\s*[\d.]+\s*\]/, (_, a) => `${a.replace(/href="[^"]*"/, 'href="https://dash.cloudflare.com/709dcc6af36c8ee7b6d3d99e7a9fe422/scsi.kr/analytics/traffic"')}[ ${v} ]`);
}
