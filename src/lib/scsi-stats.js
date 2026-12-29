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

// ── 방문 한 번에서 모을 수 있는 정보를 항목별로 센다 (개인을 식별하는 값은 저장하지 않는다)
T.dim = 'CREATE TABLE IF NOT EXISTS scsi_dim(day TEXT, dim TEXT, val TEXT, n INTEGER, PRIMARY KEY(day,dim,val))';
const clip = (v, n = 60) => String(v ?? '').trim().slice(0, n) || '알 수 없음';

export function uaInfo(ua = '') {
  const device = /iPad|Tablet|SM-T|Tab/i.test(ua) ? '태블릿' : /Mobi|Android|iPhone/i.test(ua) ? '모바일' : 'PC';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux|X11/i.test(ua) ? 'Linux' : '기타';
  const browser = /KAKAOTALK/i.test(ua) ? '카카오톡 앱' : /NAVER\(|naver/i.test(ua) ? '네이버 앱' : /Instagram/i.test(ua) ? '인스타그램 앱' : /FBAN|FBAV/i.test(ua) ? '페이스북 앱' : /Whale/i.test(ua) ? '웨일' : /SamsungBrowser/i.test(ua) ? '삼성 인터넷' : /Edg\//i.test(ua) ? 'Edge' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /CriOS|Chrome/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : '기타';
  return { device, os, browser };
}

export function botName(ua = '') {
  const m = /(googlebot|google-inspectiontool|adsbot|mediapartners|bingbot|yeti|daumoa|duckduckbot|gptbot|chatgpt|oai-searchbot|claudebot|claude-web|perplexity|ccbot|bytespider|amazonbot|applebot|petalbot|semrush|ahrefs|facebookexternalhit|twitterbot|kakaotalk-scrap|cloudflare)/i.exec(ua);
  return m ? m[1].toLowerCase() : '기타 봇';
}

// 유입 경로 이름과 검색어 (네이버 query 와 다음 q 와 빙 q 에 남아 있을 때만)
export function refInfo(refHeader, host) {
  if (!refHeader) return { ref: '직접 접속', kw: '' };
  let r; try { r = new URL(refHeader); } catch { return { ref: '직접 접속', kw: '' }; }
  const h = r.hostname.replace(/^www\./, '');
  if (h === host || h.endsWith('.scsi.kr')) return { ref: '내부 이동', kw: '' };
  const kw = r.searchParams.get('query') || r.searchParams.get('q') || '';
  const name = /google\./.test(h) ? '구글' : /naver\.com$/.test(h) ? '네이버' : /daum\.net$|kakao\.com$/.test(h) ? '다음·카카오' : /bing\.com$/.test(h) ? '빙' : /youtube\.com$|youtu\.be$/.test(h) ? '유튜브' : /instagram\.com$/.test(h) ? '인스타그램' : /facebook\.com$|fb\.com$/.test(h) ? '페이스북' : /threads\.(net|com)$/.test(h) ? '스레드' : /t\.co$|twitter\.com$|x\.com$/.test(h) ? 'X' : /tistory\.com$/.test(h) ? '티스토리' : /blog\.me$|naver\.com/.test(h) ? '네이버' : h;
  return { ref: clip(name), kw: clip(kw === '알 수 없음' ? '' : kw).replace('알 수 없음', '') };
}

// 사람 방문 한 번: 유입 기기 브라우저 OS 나라 도시 시간 요일 언어 신규 여부
export function trackVisit(env, ctx, request, url, returning) {
  if (!env?.DB || !ctx) return;
  const ua = request.headers.get('user-agent') ?? '', cf = request.cf ?? {};
  const { ref, kw } = refInfo(request.headers.get('referer'), url.hostname), u = uaInfo(ua);
  const k = new Date(Date.now() + 9 * 3600e3), day = k.toISOString().slice(0, 10), hour = String(k.getUTCHours()).padStart(2, '0'), wd = '일월화수목금토'[k.getUTCDay()];
  const lang = (request.headers.get('accept-language') ?? '').split(',')[0].split('-')[0].toLowerCase() || '없음';
  const dims = [['ref', ref], ['device', u.device], ['os', u.os], ['browser', u.browser], ['country', cf.country], ['city', cf.city ? `${cf.city}` : '알 수 없음'], ['hour', hour], ['wday', wd], ['lang', lang], ['new', returning ? '재방문' : '신규']];
  if (kw) dims.push(['kw', kw]);
  try { const r = new URL(request.headers.get('referer')); dims.push(['refurl', `${r.hostname.replace(/^www\./, '')}${r.pathname}`.replace(/\/$/, '') || r.hostname]); } catch { /* 직접 접속은 방문 전 주소가 없다 */ }
  ctx.waitUntil(bumpDims(env, day, dims));
}
export function trackBot(env, ctx, request) { if (env?.DB && ctx) ctx.waitUntil(bumpDims(env, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), [['bot', botName(request.headers.get('user-agent') ?? '')]])); }
export function trackMiss(env, ctx, path) { if (env?.DB && ctx) ctx.waitUntil(bumpDims(env, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), [['miss', clip(path)]])); }
export function trackClickPage(env, ctx, refHeader) { let p = '직접'; try { p = new URL(refHeader).pathname; } catch { /* 직접 */ } if (env?.DB && ctx) ctx.waitUntil(bumpDims(env, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), [['clickpage', clip(p)]])); }

async function bumpDims(env, day, dims) {
  const mk = () => dims.map(([d, v]) => env.DB.prepare('INSERT INTO scsi_dim(day,dim,val,n) VALUES(?,?,?,1) ON CONFLICT(day,dim,val) DO UPDATE SET n=n+1').bind(day, d, clip(v, d === 'refurl' ? 140 : 60)));
  await env.DB.batch(mk()).catch(() => env.DB.prepare(T.dim).run().then(() => env.DB.batch(mk()))).catch(() => {});
}

const rowsOf = async (env, sql, ...b) => { try { return (await env.DB.prepare(sql).bind(...b).all()).results ?? []; } catch { return []; } };
const num = (n) => Number(n ?? 0).toLocaleString('ko-KR');

export async function statsPage(env, days = 1) {
  days = [1, 7, 30].includes(days) ? days : 7;
  const d0 = kstDay(), d1 = kstDay(1), dN = kstDay(days - 1), dPrev = kstDay(days * 2 - 1), dPrevEnd = kstDay(days), d30 = kstDay(29), d14 = kstDay(13);
  const sum = async (t, from, to = '9999') => (await rowsOf(env, `SELECT COALESCE(SUM(n),0) s FROM ${t} WHERE day>=? AND day<=?`, from, to))[0]?.s ?? 0;
  const [vToday, vYest, vN, vPrev, v30, pN, pPrev, cN, cPrev] = await Promise.all([
    sum('scsi_visits', d0), sum('scsi_visits', d1, d1), sum('scsi_visits', dN), sum('scsi_visits', dPrev, dPrevEnd), sum('scsi_visits', d30),
    sum('scsi_pages', dN), sum('scsi_pages', dPrev, dPrevEnd), sum('scsi_clicks', dN), sum('scsi_clicks', dPrev, dPrevEnd),
  ]);
  const total = await totalScsi(env);
  const daily = await rowsOf(env, 'SELECT v.day day, v.n n, COALESCE((SELECT SUM(n) FROM scsi_pages p WHERE p.day=v.day),0) pv, COALESCE((SELECT SUM(n) FROM scsi_clicks c WHERE c.day=v.day),0) ck FROM scsi_visits v WHERE v.day>=? ORDER BY v.day DESC', d14);
  const top = await rowsOf(env, 'SELECT path,SUM(n) s FROM scsi_pages WHERE day>=? GROUP BY path ORDER BY s DESC LIMIT 25', dN);
  const clicks = await rowsOf(env, 'SELECT q,SUM(n) s FROM scsi_clicks WHERE day>=? GROUP BY q ORDER BY s DESC LIMIT 15', dN);
  const dim = async (name, lim = 12, from = dN) => rowsOf(env, 'SELECT val,SUM(n) s FROM scsi_dim WHERE dim=? AND day>=? GROUP BY val ORDER BY s DESC LIMIT ?', name, from, lim);
  const [ref, kw, device, browser, os, country, city, lang, nw, bots, miss, clickpage, hour, wday, refurl] = await Promise.all([
    dim('ref'), dim('kw', 20, d30), dim('device'), dim('browser'), dim('os'), dim('country'), dim('city', 15), dim('lang', 6), dim('new', 3), dim('bot', 15), dim('miss', 15, d30), dim('clickpage', 10), dim('hour', 24), dim('wday', 7), dim('refurl', 30),
  ]);
  const posts = (await rowsOf(env, 'SELECT COUNT(*) n, SUM(CASE WHEN t>? THEN 1 ELSE 0 END) w FROM scsi_posts', Date.now()))[0] ?? {};
  const dbTitles = await rowsOf(env, 'SELECT board,n,title FROM scsi_posts');
  const titleOf = new Map([...SCSI_INDEX.map((x) => [`/${x[0]}${x[1]}`, x[3]]), ...dbTitles.map((x) => [`/${x.board}${x.n}`, x.title])]);
  const max = Math.max(1, ...daily.map((x) => x.n));
  const delta = (a, b) => (b ? `<span style="color:${a >= b ? '#0a7' : '#c33'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}%</span>` : '');
  const card = (k, v, d = '') => `<div class="c"><div class="k">${k}</div><div class="v">${v}</div><div class="k">${d}</div></div>`;
  const pct = (rows) => { const t = rows.reduce((a, x) => a + x.s, 0) || 1; return rows.map((x) => [x.val, x.s, Math.round((x.s / t) * 100)]); };
  const list = (rows, empty = '아직 기록이 없습니다') => `<table>${rows.length ? pct(rows).map(([v, n, p]) => `<tr><td>${esc(v)}</td><td class="n">${num(n)}</td><td class="n" style="color:#888;width:46px">${p}%</td><td style="width:34%"><div class="bar" style="width:${p}%"></div></td></tr>`).join('') : `<tr><td>${empty}</td></tr>`}</table>`;
  const hours = Array.from({ length: 24 }, (_, h) => { const r = hour.find((x) => x.val === String(h).padStart(2, '0')); return [String(h).padStart(2, '0'), r?.s ?? 0]; });
  const hmax = Math.max(1, ...hours.map((x) => x[1]));
  const wdays = ['월', '화', '수', '목', '금', '토', '일'].map((w) => [w, wday.find((x) => x.val === w)?.s ?? 0]);
  const wmax = Math.max(1, ...wdays.map((x) => x[1]));
  const col = (arr, mx) => `<div style="display:flex;align-items:flex-end;gap:3px;height:90px;background:#fff;border:1px solid #e3e5e8;border-radius:10px;padding:8px 8px 4px">${arr.map(([l, v]) => `<div style="flex:1;text-align:center;font-size:10px;color:#888"><div style="height:${Math.max(2, Math.round((v / mx) * 64))}px;background:#06c;border-radius:3px 3px 0 0" title="${l} ${v}"></div>${l}</div>`).join('')}</div>`;
  const tab = (d, l) => `<a href="/0?d=${d}" style="padding:5px 12px;border-radius:14px;${d === days ? 'background:#111;color:#fff' : 'background:#e8eaee;color:#333'}">${l}</a>`;
  const sec = (t, body, note = '') => `<h2>${t}</h2>${body}${note ? `<p class="m">${note}</p>` : ''}`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>통계 | scsi.kr</title><style>body{margin:0;background:#f6f7f9;color:#222;font:15px/1.6 'Noto Sans KR',system-ui,sans-serif}.w{max-width:900px;margin:0 auto;padding:18px 14px 70px}h1{font-size:1.25rem;display:flex;justify-content:space-between;align-items:center}h2{font-size:1.05rem;margin:26px 0 8px}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:10px}.c{background:#fff;border:1px solid #e3e5e8;border-radius:10px;padding:10px 12px}.k{color:#777;font-size:12px}.v{font-size:1.4rem;font-weight:700}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e3e5e8;border-radius:10px;overflow:hidden}td,th{padding:7px 10px;border-bottom:1px solid #eee;text-align:left;font-size:14px;word-break:break-all}td.n{text-align:right;white-space:nowrap}.bar{height:8px;background:#06c;border-radius:4px}a{color:#06c;text-decoration:none}.m{color:#888;font-size:12px;margin-top:6px}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}</style></head><body><div class="w"><h1><span>scsi.kr 통계</span><a href="/write">글쓰기 ›</a></h1>
<div style="margin-top:8px;display:flex;gap:8px">${tab(1, '오늘')}${tab(7, '7일')}${tab(30, '30일')}</div>
<div class="g">${card('오늘 방문자', num(vToday))}${card('어제', num(vYest))}${card(`${days === 1 ? '오늘' : days + '일'} 방문자`, num(vN), `지난 같은 기간 대비 ${delta(vN, vPrev)}`)}${card('30일 방문자', num(v30))}${card('화면 숫자(누적)', esc(total))}</div>
<div class="g">${card(`${days === 1 ? '오늘' : days + '일'} 글 열람`, num(pN), `대비 ${delta(pN, pPrev)}`)}${card('방문당 열람', vN ? (pN / vN).toFixed(1) : '0', '높을수록 오래 머묾')}${card('쿠팡 클릭', num(cN), `대비 ${delta(cN, cPrev)}`)}${card('열람당 클릭률', pN ? ((cN / pN) * 100).toFixed(1) + '%' : '0%')}${card('새 글 / 예약', `${num(posts.n)} / ${num(posts.w)}`)}</div>
<p class="m">방문자는 같은 접속 주소를 1시간에 한 번만 셉니다. 글 열람은 열 때마다 셉니다. 아래 항목은 선택한 기간 기준이고 12월 29일부터 쌓입니다. 관리자 쿠키가 있는 접속은 세지 않습니다.</p>
${sec('최근 14일', `<table><tr><th>날짜</th><th class="n">방문자</th><th class="n">열람</th><th class="n">클릭</th><th></th></tr>${daily.length ? daily.map((x) => `<tr><td>${esc(x.day)}</td><td class="n">${num(x.n)}</td><td class="n">${num(x.pv)}</td><td class="n">${num(x.ck)}</td><td style="width:26%"><div class="bar" style="width:${Math.round((x.n / max) * 100)}%"></div></td></tr>`).join('') : '<tr><td colspan="5">아직 기록이 없습니다</td></tr>'}</table>`)}
${sec('인기 글 (열람수)', `<table>${top.length ? top.map((x) => `<tr><td><a href="${esc(x.path)}">${esc(titleOf.get(x.path) ?? (x.path === '/' ? '첫 화면' : x.path))}</a></td><td class="n">${num(x.s)}</td></tr>`).join('') : '<tr><td>아직 기록이 없습니다</td></tr>'}</table>`)}
<div class="two"><div>${sec('유입 경로', list(ref))}</div><div>${sec('신규와 재방문', list(nw))}</div></div>
${sec('방문 전 주소 (URL)', `<table>${refurl.length ? refurl.map((x) => `<tr><td><a href="https://${esc(x.val)}" target="_blank" rel="noopener noreferrer nofollow">${esc(x.val)}</a></td><td class="n">${num(x.s)}</td></tr>`).join('') : '<tr><td>아직 기록이 없습니다</td></tr>'}</table>`, '방문자가 이 사이트에 오기 직전에 있던 주소입니다. 주소 뒤의 검색어나 꼬리표는 뺀 값이고 직접 접속은 나오지 않습니다. 내부 이동은 scsi.kr 안의 글에서 글로 넘어온 경우입니다.')}
${sec('검색어 (최근 30일)', list(kw, '검색어가 주소에 남은 방문이 아직 없습니다'), '네이버와 다음 같이 검색어를 넘겨 주는 곳에서 온 방문만 보입니다. 구글은 검색어를 숨겨서 서치 콘솔에서 보세요.')}
<div class="two"><div>${sec('기기', list(device))}</div><div>${sec('운영체제', list(os))}</div><div>${sec('브라우저', list(browser))}</div><div>${sec('언어', list(lang))}</div></div>
<div class="two"><div>${sec('나라', list(country))}</div><div>${sec('도시', list(city))}</div></div>
${sec('시간대별 방문 (한국시간)', col(hours, hmax))}${sec('요일별 방문', col(wdays, wmax))}
<div class="two"><div>${sec('쿠팡 버튼 클릭 (상품)', list(clicks.map((x) => ({ val: x.q, s: x.s }))))}</div><div>${sec('클릭이 나온 글', list(clickpage))}</div></div>
${sec('검색 로봇과 크롤러 (열람 횟수)', list(bots), '구글봇 빙봇 네이버(yeti) 다음 같은 검색 로봇이 얼마나 찾아오는지입니다. 구글봇이 자주 오면 색인이 잘 되고 있다는 뜻입니다.')}
${sec('없는 주소로 들어온 요청 (30일)', list(miss, '없는 주소 요청이 없습니다'), '옛 사이트 주소 중 사본에 없어서 첫 화면으로 보낸 주소입니다. 많이 나오는 주소는 따로 연결해 주면 방문을 살릴 수 있습니다.')}
</div></body></html>`;
}

// usb.kr/0 통합 통계에 붙이는 scsi.kr 요약 (오늘 한국시간 0시부터 24시)
export async function scsiSiteStats(env) {
  if (!env?.DB) return null;
  try {
    const d0 = kstDay(), d7 = kstDay(6);
    const one = async (sql, ...b) => (await rowsOf(env, sql, ...b))[0]?.s ?? 0;
    const [vToday, v7, pToday, cToday] = await Promise.all([
      one('SELECT COALESCE(SUM(n),0) s FROM scsi_visits WHERE day>=?', d0), one('SELECT COALESCE(SUM(n),0) s FROM scsi_visits WHERE day>=?', d7),
      one('SELECT COALESCE(SUM(n),0) s FROM scsi_pages WHERE day>=?', d0), one('SELECT COALESCE(SUM(n),0) s FROM scsi_clicks WHERE day>=?', d0),
    ]);
    const top = async (dim, lim) => (await rowsOf(env, 'SELECT val,SUM(n) s FROM scsi_dim WHERE dim=? AND day>=? GROUP BY val ORDER BY s DESC LIMIT ?', dim, d0, lim)).map((x) => `${x.val} ${num(x.s)}`);
    const [urls, refs] = await Promise.all([top('refurl', 3), top('ref', 3)]);
    const lines = [];
    if (urls.length) lines.push(`방문 전 주소 ${urls.join(' · ')}`);
    if (refs.length) lines.push(`유입 ${refs.join(' · ')}`);
    return { name: 'scsi.kr', path: 'https://scsi.kr/0', kpis: [{ label: '오늘 방문자', value: num(vToday) }, { label: '오늘 글 열람', value: num(pToday) }, { label: '오늘 쿠팡 클릭', value: num(cToday) }, { label: '7일 방문자', value: num(v7) }], lines };
  } catch (e) { return { name: 'scsi.kr', path: 'https://scsi.kr/0', error: e.message }; }
}
