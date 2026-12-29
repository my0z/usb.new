// scsi.kr 새 글: 옛 그누보드를 대신해 D1 에 글을 저장하고 옛 글 페이지와 같은 틀(public/scsi/_post.tpl)로 그린다.
// 글쓰기는 관리자만: ADMIN_KEY 로 /write?key=키 를 한 번 열면 쿠키(pk)가 남는다.
import { escapeHtml as esc } from './html.js';
import { placeBlocks } from './scsi-shop.js';
import { liveCount } from './scsi-visits.js';
import { statsPage } from './scsi-stats.js';

export const BOARDS = { glr: { name: '창작', base: 200 }, youngstoryzero: { name: '뚜벅이영지', base: 100 } };
const CATS = ['Life', 'It', 'movie'];
const YT = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/;

async function ensure(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS scsi_posts(id INTEGER PRIMARY KEY AUTOINCREMENT, board TEXT NOT NULL, n INTEGER NOT NULL, cat TEXT, title TEXT NOT NULL, yt TEXT NOT NULL, url TEXT, body TEXT, hits INTEGER DEFAULT 0, t INTEGER NOT NULL)').run();
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS scsi_posts_bn ON scsi_posts(board,n)').run();
}
const kst = (t) => new Date(Number(t) + 9 * 3600e3).toISOString();
const stamp = (t) => { const s = kst(t); return `${s.slice(2, 10)} ${s.slice(11, 16)}`; };
const stampShort = (t) => kst(t).slice(2, 10).replace(/-/g, '.');
const thumb = (yt) => `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

function isAdmin(request, url, env) {
  const key = env?.ADMIN_KEY;
  if (!key) return false;
  return url.searchParams.get('key') === key || (request.headers.get('cookie') ?? '').split(/;\s*/).includes(`pk=${key}`);
}

async function oembedTitle(yt) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + yt)}`);
    if (!r.ok) return '';
    return String((await r.json()).title ?? '').trim();
  } catch { return ''; }
}

export async function latestPosts(env, n = 6) {
  if (!env?.DB) return [];
  try { await ensure(env.DB); return (await env.DB.prepare('SELECT board,n,cat,title,yt,hits,t FROM scsi_posts WHERE t<=? ORDER BY t DESC LIMIT ?').bind(Date.now(), n).all()).results ?? []; } catch { return []; }
}

const page = (inner) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>글쓰기 | scsi.kr</title><style>body{margin:0;background:#f6f7f9;color:#222;font:16px/1.7 'Noto Sans KR',system-ui,sans-serif}.w{max-width:720px;margin:0 auto;padding:20px 16px 60px}h1{font-size:1.3rem}label{display:block;margin:14px 0 4px;font-weight:700}input,select,textarea{width:100%;box-sizing:border-box;padding:11px;border:1px solid #ccc;border-radius:8px;font:inherit;background:#fff}textarea{min-height:120px}button{margin-top:16px;background:#111;color:#fff;border:0;border-radius:8px;padding:12px 22px;font:inherit;cursor:pointer}.row{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #e3e5e8;align-items:center}.row a{color:#222;text-decoration:none}.row form{margin:0}.row button{margin:0;padding:6px 12px;background:#b00}.muted{color:#888;font-size:.9rem}</style></head><body><div class="w">${inner}</div></body></html>`;

// 글쓰기와 지우기 (관리자만)
export async function postsAdmin(request, url, env) {
  const p = url.pathname.replace(/\/+$/, '');
  if (p !== '/write' && p !== '/write/delete' && p !== '/write/fill') return null;
  if (!env?.DB) return html(page('<h1>글쓰기</h1><p>저장소가 연결되지 않았습니다.</p>'), 503);
  if (!isAdmin(request, url, env)) return html(page('<h1>글쓰기</h1><p>관리자만 쓸 수 있습니다.</p>'), 403);
  await ensure(env.DB);
  const cookie = url.searchParams.get('key') ? { 'set-cookie': `pk=${env.ADMIN_KEY}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` } : {};
  const done = (res) => { for (const [k, v] of Object.entries(cookie)) res.headers.set(k, v); return res; };

  if (p === '/write/fill' && request.method === 'POST') {
    const msg = await autoFill(env);
    return html(page(`<h1>자동 채우기</h1><pre style="white-space:pre-wrap">${esc(msg)}</pre><p><a href="/write">돌아가기</a></p>`));
  }
  if (p === '/write/delete' && request.method === 'POST') {
    const id = Number((await request.formData()).get('id'));
    if (id) await env.DB.prepare('DELETE FROM scsi_posts WHERE id=?').bind(id).run();
    return Response.redirect(`${url.origin}/write`, 303);
  }
  if (request.method === 'POST') {
    const f = await request.formData();
    const board = String(f.get('board') ?? ''), cfg = BOARDS[board];
    const cat = CATS.includes(String(f.get('cat'))) ? String(f.get('cat')) : 'Life';
    const ids = [...new Set(String(f.get('urls') ?? '').split(/\s+/).map((u) => YT.exec(u)?.[1]).filter(Boolean))].slice(0, 20);
    if (!cfg || !ids.length) return html(page('<h1>글쓰기</h1><p>게시판과 유튜브 주소를 확인하세요. 주소에서 영상 번호(11자)를 찾지 못했습니다.</p><p><a href="/write">돌아가기</a></p>'), 400);
    const perDay = Math.max(0, Math.min(48, Number(f.get('per_day')) || 0));
    const gap = perDay ? Math.round(864e5 / perDay) : 0;
    const one = String(f.get('title') ?? '').trim().slice(0, 150), bodyIn = String(f.get('body') ?? '').trim().slice(0, 5000);
    let n = ((await env.DB.prepare('SELECT MAX(n) m FROM scsi_posts WHERE board=?').bind(board).first())?.m ?? cfg.base - 1);
    const start = Date.now();
    let made = 0, last = '';
    for (const [i, yt] of ids.entries()) {
      if (await env.DB.prepare('SELECT 1 x FROM scsi_posts WHERE yt=?').bind(yt).first()) continue; // 이미 올린 영상은 건너뛴다
      const title = (ids.length === 1 && one) || (await oembedTitle(yt)).slice(0, 150);
      if (!title) continue;
      n += 1;
      await env.DB.prepare('INSERT INTO scsi_posts(board,n,cat,title,yt,url,body,hits,t) VALUES(?,?,?,?,?,?,?,?,?)').bind(board, n, cat, title, yt, `https://youtu.be/${yt}`, (ids.length === 1 && bodyIn) || title, 0, start + made * gap).run();
      made += 1; last = `/${board}${n}`;
    }
    if (!made) return html(page('<h1>글쓰기</h1><p>올릴 새 영상이 없습니다. 이미 올렸거나 제목을 가져오지 못했습니다.</p><p><a href="/write">돌아가기</a></p>'), 400);
    return done(Response.redirect(made === 1 && !gap ? `${url.origin}${last}` : `${url.origin}/write`, 303));
  }
  const rows = (await env.DB.prepare('SELECT id,board,n,title,t FROM scsi_posts ORDER BY t DESC LIMIT 60').all()).results ?? [];
  const list = rows.length ? rows.map((r) => `<div class="row"><a href="/${r.board}${r.n}">${esc(r.title)} <span class="muted">${r.board}${r.n} · ${r.t > Date.now() ? '예약 ' : ''}${stamp(r.t)}</span></a><form method="post" action="/write/delete" onsubmit="return confirm('지울까요?')"><input type="hidden" name="id" value="${r.id}"><button>삭제</button></form></div>`).join('') : '<p class="muted">아직 새 글이 없습니다.</p>';
  const opts = Object.entries(BOARDS).map(([k, v]) => `<option value="${k}">${esc(v.name)} (${k})</option>`).join('');
  return done(html(page(`<h1>글쓰기</h1><form method="post" action="/write"><label>게시판</label><select name="board">${opts}</select><label>분류</label><select name="cat">${CATS.map((c) => `<option>${c}</option>`).join('')}</select><label>유튜브 주소 (한 줄에 하나 · 한 번에 20개까지)</label><textarea name="urls" placeholder="https://youtu.be/..." required style="min-height:140px"></textarea><label>하루에 공개할 개수 (비우면 모두 바로 공개 · 4면 6시간마다 하나)</label><input name="per_day" type="number" min="0" max="48" placeholder="0"><label>제목 (주소가 하나일 때만 · 비우면 유튜브 제목)</label><input name="title" maxlength="150"><label>본문 (주소가 하나일 때만 · 비우면 제목)</label><textarea name="body"></textarea><button>올리기</button></form><form method="post" action="/write/fill" style="margin-top:14px"><button style="background:#06c">지금 자동 채우기 (하루 한 번)</button></form><h1 style="margin-top:36px">최근 글</h1>${list}`)));
}

const cards = (rows) => rows.map((r) => `  <a href="${r.board}${r.n}" class="post_card">\n    <img src="https://img.youtube.com/vi/${r.yt}/hqdefault.jpg" alt="${esc(r.title)}">\n    <div class="title">${esc(r.title)}</div>\n    <div class="date">${stampShort(r.t)}</div>\n  </a>\n`).join('');

// 새 글 한 편 (/glr200 같은 주소). 없으면 null
export async function postPage(url, env, ctx, asset, human) {
  const m = /^\/(glr|youngstoryzero)(\d+)$/.exec(url.pathname);
  if (!m || !env?.DB) return null;
  try { await ensure(env.DB); } catch { return null; }
  const row = await env.DB.prepare('SELECT id,board,n,cat,title,yt,url,body,hits,t FROM scsi_posts WHERE board=? AND n=? AND t<=?').bind(m[1], Number(m[2]), Date.now()).first();
  if (!row) return null;
  const tpl = await asset('/scsi/_post.tpl');
  if (!tpl) return null;
  if (human && ctx) ctx.waitUntil(env.DB.prepare('UPDATE scsi_posts SET hits=hits+1 WHERE id=?').bind(row.id).run().catch(() => {}));
  const recent = (await env.DB.prepare('SELECT board,n,title,yt,t FROM scsi_posts WHERE t<=? ORDER BY t DESC LIMIT 6').bind(Date.now()).all()).results ?? [];
  const canon = `https://scsi.kr/${row.board}${row.n}`;
  const map = {
    TITLE: esc(row.title), BOARDNAME: esc(BOARDS[row.board].name), CANON: canon, THUMB: thumb(row.yt), LK: `/${row.board}${row.n}lk`, URL: esc(row.url),
    DESC: esc(String(row.body).replace(/\s+/g, ' ').slice(0, 150)),
    LD: JSON.stringify({ '@context': 'https://schema.org', '@type': 'VideoObject', name: row.title, description: String(row.body).replace(/\s+/g, ' ').slice(0, 300), thumbnailUrl: [thumb(row.yt)], uploadDate: new Date(Number(row.t)).toISOString(), embedUrl: `https://www.youtube.com/embed/${row.yt}`, url: canon }).replace(/</g, '\\u003c'),
    CAT: esc(row.cat), BODY: esc(row.body).replace(/\r?\n/g, '<BR>'), HITS: String(row.hits + 1), DATE: stamp(row.t), YT: row.yt, CARDS: cards(recent),
  };
  const out = tpl.replace(/\{\{([A-Z]+)\}\}/g, (_, k) => map[k] ?? '');
  const extra = recent.filter((x) => !(x.board === row.board && x.n === row.n)).slice(0, 2);
  return new Response(await liveCount(placeBlocks(out, row.title, row.cat, { board: row.board, n: row.n }, extra), env), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public,max-age=60,s-maxage=300' } });
}

// glr번호lk / youngstoryzero번호lk 이동 대상
export async function postLink(board, n, env) {
  if (!env?.DB) return null;
  try { await ensure(env.DB); return (await env.DB.prepare('SELECT url FROM scsi_posts WHERE board=? AND n=? AND t<=?').bind(board, n, Date.now()).first())?.url ?? null; } catch { return null; }
}

// 메인 갤러리 맨 앞에 새 글을 넣는다 (전체 12칸 안에서 옛 글 뒤쪽을 덜어 낸다)
export async function injectHome(htmlText, env) {
  const rows = await latestPosts(env, 6);
  if (!rows.length) return htmlText;
  const head = '<ul id="randomPostList">';
  const i = htmlText.indexOf(head);
  if (i < 0) return htmlText;
  const j = htmlText.indexOf('</ul>', i);
  const old = htmlText.slice(i + head.length, j).match(/<li class="post-item">[\s\S]*?<\/li>/g) ?? [];
  const mine = rows.map((r) => `<li class="post-item"><div class="post-hit">${Number(r.hits).toLocaleString('ko-KR')}</div>\n<a href="/${r.board}${r.n}" class="post-thumb-link"><img src="https://i.ytimg.com/vi/${r.yt}/sddefault.jpg" alt="${esc(r.title)}" loading="lazy"></a>\n<a href="/${r.board}${r.n}" class="post-subject-link">${esc(r.title)}</a>\n</li>`);
  const keep = old.slice(0, Math.max(0, 12 - mine.length));
  return htmlText.slice(0, i + head.length) + '\n' + [...mine, ...keep].join('\n') + '\n' + htmlText.slice(j);
}

// sitemap.xml 끝에 새 글 주소를 붙인다
export async function injectSitemap(xml, env) {
  if (!env?.DB) return xml;
  try {
    await ensure(env.DB);
    const rows = (await env.DB.prepare('SELECT board,n FROM scsi_posts WHERE t<=? ORDER BY t DESC LIMIT 500').bind(Date.now()).all()).results ?? [];
    return xml.replace('</urlset>', rows.map((r) => `<url><loc>https://scsi.kr/${r.board}${r.n}</loc></url>\n`).join('') + '</urlset>');
  } catch { return xml; }
}

// ── 자동 채우기: 유튜브 공식 검색(YouTube Data API v3)으로 주제별 인기 영상을 골라 하루 몇 개씩 예약 공개한다
// 필요: 워커 비밀값 YT_API_KEY (없으면 아무것도 하지 않는다). 하루 검색 3번 = 300 단위 (무료 하루 10000 단위)
// 선택: AUTO_PER_DAY (기본 3) AUTO_TOPICS (쉼표로 구분 · 기본은 아래 목록) AUTO_BOARD (기본 glr)
const TOPICS = [['AI 신기술 소식', 'It'], ['로봇 신제품', 'It'], ['스마트폰 신제품 리뷰', 'It'], ['재테크 투자 경제', 'Life'], ['건강 생활 정보', 'Life'], ['자동차 신차', 'It'], ['영화 예고편', 'movie'], ['우주 과학', 'It']];
const deent = (t) => String(t).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export async function autoFill(env) {
  if (!env?.DB || !env.YT_API_KEY) return '키 없음 (YT_API_KEY 를 워커 비밀값으로 넣어야 합니다)';
  await ensure(env.DB);
  const perDay = Math.max(1, Math.min(12, Number(env.AUTO_PER_DAY) || 3));
  const board = BOARDS[env.AUTO_BOARD] ? env.AUTO_BOARD : 'glr', cfg = BOARDS[board];
  const topics = env.AUTO_TOPICS ? String(env.AUTO_TOPICS).split(',').map((q) => [q.trim(), 'Life']).filter((x) => x[0]) : TOPICS;
  // 오늘 이미 자동으로 올렸으면 건너뛴다 (하루 한 번)
  const since = Date.now() - 20 * 3600e3;
  if ((await env.DB.prepare('SELECT COUNT(*) n FROM scsi_posts WHERE t>=? AND body LIKE ?').bind(since, '%\u200b').first())?.n > 0) return '오늘 이미 채웠습니다';
  const day = Math.floor(Date.now() / 864e5);
  const gap = Math.round(864e5 / perDay);
  let n = ((await env.DB.prepare('SELECT MAX(n) m FROM scsi_posts WHERE board=?').bind(board).first())?.m ?? cfg.base - 1), made = 0, log = [];
  for (let k = 0; k < topics.length && made < perDay; k++) {
    const [q, cat] = topics[(day * perDay + k) % topics.length];
    const u = new URL('https://www.googleapis.com/youtube/v3/search');
    u.search = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict', regionCode: 'KR', relevanceLanguage: 'ko', order: 'viewCount', maxResults: '15', publishedAfter: new Date(Date.now() - 14 * 864e5).toISOString(), q, key: env.YT_API_KEY }).toString();
    const r = await fetch(u);
    if (!r.ok) { log.push(`${q}: ${r.status}`); continue; }
    for (const it of (await r.json()).items ?? []) {
      const yt = it.id?.videoId, title = deent(it.snippet?.title ?? '').trim().slice(0, 150);
      if (!yt || !title || it.snippet?.liveBroadcastContent !== 'none') continue;
      if (await env.DB.prepare('SELECT 1 x FROM scsi_posts WHERE yt=?').bind(yt).first()) continue;
      n += 1;
      // 본문 끝의 보이지 않는 글자(zero-width space)는 자동으로 올린 글 표시다
      await env.DB.prepare('INSERT INTO scsi_posts(board,n,cat,title,yt,url,body,hits,t) VALUES(?,?,?,?,?,?,?,?,?)').bind(board, n, cat, title, yt, `https://youtu.be/${yt}`, `${title}\u200b`, 0, Date.now() + made * gap).run();
      log.push(`${board}${n} ${title}`); made += 1; break;
    }
  }
  return `${made}개 추가\n${log.join('\n')}`;
}

// scsi.kr/0 : 관리자 암호창. 맞으면 쿠키(pk)를 심고 통계 화면으로 보낸다
export async function scsiLogin(request, url, env) {
  const p = url.pathname.replace(/\/+$/, '');
  if (p !== '/0' && p !== '/0/login') return null;
  const form = (msg = '') => new Response(page(`<form method="post" action="/0/login" style="max-width:360px;margin:14vh auto 0"><p style="margin:0 0 12px;font-weight:700">관리자 암호</p>${msg ? `<p style="color:#c00;margin:0 0 10px">${esc(msg)}</p>` : ''}<input type="password" name="key" autocomplete="current-password" autofocus required><button style="width:100%">들어가기</button></form>`).replace('<title>글쓰기 | scsi.kr</title>', '<title>관리자 | scsi.kr</title>'), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  if (!env?.ADMIN_KEY) return form('관리자 키가 설정되지 않았습니다');
  if (request.method === 'POST' && p === '/0/login') {
    const given = String((await request.formData()).get('key') ?? '');
    if (given !== env.ADMIN_KEY) return form('암호가 맞지 않습니다');
    return new Response(null, { status: 303, headers: { location: '/0', 'set-cookie': `pk=${env.ADMIN_KEY}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });
  }
  if (isAdmin(request, url, env)) return new Response(await statsPage(env, Number(url.searchParams.get('d')) || 1), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  return form();
}
