// scsi.kr 관리자 통계: 방문자(1시간 중복 제외) 글 열람수 인기 글 쿠팡 버튼 클릭
import { escapeHtml as esc } from './html.js';
import { SCSI_INDEX } from './scsi-index.js';
import { totalScsi } from './scsi-visits.js';

const kstDay = (off = 0) => new Date(Date.now() + 9 * 3600e3 - off * 864e5).toISOString().slice(0, 10);
const T = {
  pages: 'CREATE TABLE IF NOT EXISTS scsi_pages(day TEXT, path TEXT, n INTEGER, PRIMARY KEY(day,path))',
  clicks: 'CREATE TABLE IF NOT EXISTS scsi_clicks(day TEXT, q TEXT, n INTEGER, PRIMARY KEY(day,q))',
  visits: 'CREATE TABLE IF NOT EXISTS scsi_visits(day TEXT PRIMARY KEY, n INTEGER)',
};

async function bump(env, table, cols, vals) {
  const up = () => env.DB.prepare(`INSERT INTO ${table}(${cols.join(',')},n) VALUES(${cols.map(() => '?').join(',')},1) ON CONFLICT(${cols.join(',')}) DO UPDATE SET n=n+1`).bind(...vals).run();
  await up().catch(() => env.DB.prepare(T[table.replace('scsi_', '')]).run().then(up)).catch(() => {});
}

// 사람이 글이나 첫 화면을 열 때마다 센다 (중복 제외 없음)
export function countPage(env, ctx, path) {
  if (!env?.DB || !ctx) return;
  ctx.waitUntil(bump(env, 'scsi_pages', ['day', 'path'], [kstDay(), path]));
}
// 쿠팡 상품 버튼을 누른 횟수 (상품 이름별)
export function countClick(env, ctx, q) {
  if (!env?.DB || !ctx) return;
  ctx.waitUntil(bump(env, 'scsi_clicks', ['day', 'q'], [kstDay(), q]));
}

const rowsOf = async (env, sql, ...b) => { try { return (await env.DB.prepare(sql).bind(...b).all()).results ?? []; } catch { return []; } };
const num = (n) => Number(n ?? 0).toLocaleString('ko-KR');

export async function statsPage(env) {
  const d0 = kstDay(), d1 = kstDay(1), d7 = kstDay(6), d30 = kstDay(29), d14 = kstDay(13);
  const sum = async (t, col, from, to = '9999') => (await rowsOf(env, `SELECT COALESCE(SUM(n),0) s FROM ${t} WHERE ${col}>=? AND ${col}<=?`, from, to))[0]?.s ?? 0;
  const [vToday, vYest, v7, v30, pToday, p7, c7, cToday] = await Promise.all([
    sum('scsi_visits', 'day', d0), sum('scsi_visits', 'day', d1, d1), sum('scsi_visits', 'day', d7), sum('scsi_visits', 'day', d30),
    sum('scsi_pages', 'day', d0), sum('scsi_pages', 'day', d7), sum('scsi_clicks', 'day', d7), sum('scsi_clicks', 'day', d0),
  ]);
  const total = await totalScsi(env);
  const daily = await rowsOf(env, 'SELECT day,n FROM scsi_visits WHERE day>=? ORDER BY day DESC', d14);
  const top = await rowsOf(env, 'SELECT path,SUM(n) s FROM scsi_pages WHERE day>=? GROUP BY path ORDER BY s DESC LIMIT 20', d7);
  const clicks = await rowsOf(env, 'SELECT q,SUM(n) s FROM scsi_clicks WHERE day>=? GROUP BY q ORDER BY s DESC LIMIT 10', d30);
  const posts = (await rowsOf(env, 'SELECT COUNT(*) n, SUM(CASE WHEN t>? THEN 1 ELSE 0 END) w FROM scsi_posts', Date.now()))[0] ?? {};
  const dbTitles = await rowsOf(env, 'SELECT board,n,title FROM scsi_posts');
  const titleOf = new Map([...SCSI_INDEX.map((x) => [`/${x[0]}${x[1]}`, x[3]]), ...dbTitles.map((x) => [`/${x.board}${x.n}`, x.title])]);
  const max = Math.max(1, ...daily.map((x) => x.n));
  const card = (k, v) => `<div class="c"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>통계 | scsi.kr</title><style>body{margin:0;background:#f6f7f9;color:#222;font:15px/1.6 'Noto Sans KR',system-ui,sans-serif}.w{max-width:860px;margin:0 auto;padding:18px 14px 60px}h1{font-size:1.25rem;display:flex;justify-content:space-between;align-items:center}h2{font-size:1.05rem;margin:26px 0 8px}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.c{background:#fff;border:1px solid #e3e5e8;border-radius:10px;padding:10px 12px}.k{color:#777;font-size:12px}.v{font-size:1.4rem;font-weight:700}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e3e5e8;border-radius:10px;overflow:hidden}td,th{padding:7px 10px;border-bottom:1px solid #eee;text-align:left;font-size:14px}td.n{text-align:right;white-space:nowrap}.bar{height:8px;background:#06c;border-radius:4px}a{color:#06c;text-decoration:none}.m{color:#888;font-size:12px;margin-top:6px}</style></head><body><div class="w"><h1><span>scsi.kr 통계</span><a href="/write">글쓰기 ›</a></h1>
<div class="g">${card('오늘 방문자', num(vToday))}${card('어제', num(vYest))}${card('7일', num(v7))}${card('30일', num(v30))}${card('화면 숫자(누적)', esc(total))}</div>
<div class="g" style="margin-top:10px">${card('오늘 글 열람', num(pToday))}${card('7일 글 열람', num(p7))}${card('오늘 쿠팡 클릭', num(cToday))}${card('7일 쿠팡 클릭', num(c7))}${card('새 글 / 예약', `${num(posts.n)} / ${num(posts.w)}`)}</div>
<p class="m">방문자는 같은 접속 주소를 1시간에 한 번만 셉니다. 글 열람은 열 때마다 셉니다. 통계는 12월 29일부터 쌓입니다.</p>
<h2>최근 14일 방문자</h2><table>${daily.length ? daily.map((x) => `<tr><td>${esc(x.day)}</td><td class="n">${num(x.n)}</td><td style="width:50%"><div class="bar" style="width:${Math.round((x.n / max) * 100)}%"></div></td></tr>`).join('') : '<tr><td>아직 기록이 없습니다</td></tr>'}</table>
<h2>7일 인기 글 (열람수)</h2><table>${top.length ? top.map((x) => `<tr><td><a href="${esc(x.path)}">${esc(titleOf.get(x.path) ?? (x.path === '/' ? '첫 화면' : x.path))}</a></td><td class="n">${num(x.s)}</td></tr>`).join('') : '<tr><td>아직 기록이 없습니다</td></tr>'}</table>
<h2>30일 쿠팡 버튼 클릭 (상품 이름별)</h2><table>${clicks.length ? clicks.map((x) => `<tr><td>${esc(x.q)}</td><td class="n">${num(x.s)}</td></tr>`).join('') : '<tr><td>아직 기록이 없습니다</td></tr>'}</table>
<p class="m">클릭은 버튼을 누른 횟수입니다. 실제 구매와 수익은 쿠팡 파트너스 화면에서 확인하세요.</p></div></body></html>`;
}
