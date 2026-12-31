import { SCSI_LK } from './lib/scsi-lk.js';
import { htmlResponse, escapeHtml } from './lib/html.js';
import { feature } from './lib/scsi-flags.js';
import { scsiSiteStats, countPage, trackVisit, trackBot, trackMiss } from './lib/scsi-stats.js';
import { countScsi, liveCount } from './lib/scsi-visits.js';
import { siteProductsBox, placeBlocks, shopRedirect, fixPostHead, PAGES, pageHtml } from './lib/scsi-shop.js';
import { refreshBlogTabs } from './lib/scsi-blogs.js';
import { scsiLogin, postsAdmin, postPage as scsiPostPage, postLink, injectHome, injectSitemap, autoFill, latestPosts } from './lib/scsi-posts.js';
import { homePage } from './views/home.js';
import { postPage } from './views/post.js';
import { listPage, categoriesPage } from './views/list.js';
import { aboutPage, privacyPage } from './views/about.js';
import { statsPage } from './views/stats.js';
import { bestGroups, bestIndexPage, bestPage, bestUrl } from './views/best.js';
import { dealsPage } from './views/deals.js';
import { goPage } from './views/go.js';
import { mailRoute } from './lib/mail.js';
import { subRoute, subsAdmin, sendDigest } from './lib/subs.js';
import { boardRoute, recentPosts, countVisit, exStats } from './lib/board.js';
import { firecrawlCredits } from './lib/firecrawl.js';
import { ASSET_VERSION, setTracking, setInlineCss } from './views/layout.js';
import { gaReport, gscReport, gscOpportunities } from './lib/ga.js';
import { cfUsage } from './lib/cloudflare.js';
import { siblingStats, siblingProxy, bannerSummary } from './lib/siblings.js';
import { coupangConfigured, deeplink, searchUrl, productCount } from './lib/coupang.js';
import { categories, getCategory, categoryOfPost } from './data/categories.js';
import { getStore, searchSummaries, excerpt } from './data/store.js';
import { imgProxy } from './views/components.js';

const HTML_CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400';
const FEED_CACHE = 'public, max-age=0, s-maxage=1800, stale-while-revalidate=86400';
const PAGE_SIZE = 30;
const IMAGE_HOST_SUFFIXES = ['.coupangcdn.com', '.coupang.com', '.ytimg.com'];
const IMAGE_HOSTS = ['coupangcdn.com', 'coupang.com'];
const OUT_HOST_SUFFIXES = ['.coupang.com', 'coupa.ng'];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|scrape|headless|phantom|selenium|puppeteer|playwright|curl|wget|python|java\/|go-http|okhttp|axios|node|gptbot|chatgpt|oai-search|claude|anthropic|perplexity|bytespider|ccbot|cohere|diffbot|amazonbot|applebot|petalbot|yeti|daumoa|kakaotalk-scrap|yandex|semrush|ahrefs|mj12|dotbot|facebookexternalhit|whatsapp|telegram|discord|slack|lighthouse|pagespeed|pingdom|uptime|monitor/i;

// Link 헤더는 Cloudflare Early Hints(103) 로 나가 HTML 이 도착하기 전에 CSS 와 폰트 연결을 시작한다
const EARLY_HINTS = [
  '<https://fonts.googleapis.com>; rel=preconnect',
  '<https://fonts.gstatic.com>; rel=preconnect; crossorigin',
  '<https://cdn.jsdelivr.net>; rel=preconnect; crossorigin',
].join(', ');

function page(body, { status = 200, cache = HTML_CACHE, noindex = false } = {}) {
  return htmlResponse(body, { status, headers: { 'cache-control': cache, link: EARLY_HINTS, ...(noindex ? { 'x-robots-tag': 'noindex, nofollow' } : {}) } });
}

function xml(body, cache = FEED_CACHE) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': cache },
  });
}

function text(body, type = 'text/plain; charset=utf-8', cache = FEED_CACHE) {
  return new Response(body, { headers: { 'content-type': type, 'cache-control': cache } });
}

function redirect(location, status = 301) {
  return new Response(null, { status, headers: { location } });
}

function postHref(origin, slug) {
  return `${origin}/${encodeURIComponent(slug)}`;
}

/** 사진에서 쿠팡 검색어로 쓸 제품명 한 줄을 읽는다. */
async function productFromPhoto(env, file) {
  if (!env?.AI) throw new Error('AI 바인딩이 없다');
  const model = env.VISION_MODEL || '@cf/meta/llama-3.2-11b-vision-instruct';
  const input = {
    prompt: '이 사진에 있는 전자제품의 브랜드와 모델명을 쇼핑몰 검색어로 쓸 수 있게 한 줄로만 답하라. 설명 없이 제품명만. 브랜드나 모델명이 안 보이면 제품 종류와 특징을 한국어로 짧게 (예: 맥세이프 보조배터리 10000mAh).',
    image: [...new Uint8Array(await file.arrayBuffer())],
    max_tokens: 60,
  };
  let r;
  try {
    r = await env.AI.run(model, input);
  } catch (e) {
    // 라마 모델은 계정당 한 번 'agree' 프롬프트로 라이선스에 동의해야 한다 (오류 5016). 동의를 보내고 한 번 다시 부른다.
    if (!/5016|'agree'/.test(String(e?.message))) throw e;
    await env.AI.run(model, { prompt: 'agree' });
    r = await env.AI.run(model, input);
  }
  const text = String(r?.response ?? r?.choices?.[0]?.message?.content ?? r?.description ?? '').trim();
  const name = text.split('\n')[0].replace(/^[\s"'*:-]+|[\s"'*.]+$/g, '').slice(0, 80);
  if (!name) throw new Error('제품명을 못 읽었다');
  return name;
}

/** 검색어가 발행할 만한 제품 종류인지 판단해 D1 에 넣는다. 검색 응답 뒤에 waitUntil 로 돈다. */
async function judgeKeyword(env, store, q) {
  if (!env?.AI || q.length < 2 || q.length > 30 || /[<>{}\[\]"'`$]/.test(q) || (await store.hasKeyword(q))) return;
  // 하루 호출 상한 (기본 30번): AI 사용료를 최소로 묶는다 상한은 환경변수 JUDGE_DAILY 로 바꾼다
  const cap = Number(env.JUDGE_DAILY ?? 30), capKey = new Request(`https://judge-cap.invalid/${new Date().toISOString().slice(0, 10)}`);
  try {
    const hit = await caches.default.match(capKey), used = hit ? Number(await hit.text()) : 0;
    if (used >= cap) return;
    await caches.default.put(capKey, new Response(String(used + 1), { headers: { 'cache-control': 'max-age=86400' } }));
  } catch {}
  const r = await env.AI.run(env.JUDGE_MODEL || '@cf/meta/llama-3.1-8b-instruct', {
    messages: [
      { role: 'system', content: '전자기기·가전 리뷰 사이트의 편집자다. 검색어가 "리뷰 글로 쓸 만한 전자기기나 가전 제품 종류" 인지 판단한다. 사람 이름 · 브랜드만 있는 것 · 성인 · 의약품 · 식품 · 의류 · 모호한 단어는 아니오. JSON 하나만 출력: {"ok":true|false,"keyword":"분류 키워드 (예: 보조배터리 · 공백 없이)","t":"글이 노릴 검색어 (예: 맥세이프 보조배터리 추천)"}' },
      { role: 'user', content: `검색어: ${q}` },
    ],
    max_tokens: 120,
  });
  const text = String(r?.response ?? r?.choices?.[0]?.message?.content ?? '');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return;
  let j;
  try {
    j = JSON.parse(m[0]);
  } catch {
    return;
  }
  if (!j.ok || (await productCount(env, q)) < 3) return store.rejectKeyword(q);
  await store.addKeyword({ q, keyword: String(j.keyword || q).replace(/\s+/g, '').slice(0, 30), t: String(j.t || `${q} 추천`).slice(0, 60) });
}

// /0 관리자 화면 로그인 창: 암호를 POST 로 보내 맞으면 쿠키를 심고 원래 화면으로 보낸다 (암호가 주소에 남지 않는다)
function loginPage(next, msg = '') {
  const safe = /^\/0(\/[a-z0-9/_-]*)?$/.test(next) ? next : '/0';
  return page(`<meta name="viewport" content="width=device-width,initial-scale=1"><form method="post" action="/0/login" style="font:16px system-ui;max-width:360px;margin:18vh auto 0;padding:0 16px"><p style="margin:0 0 12px;font-weight:700">관리자 암호</p>${msg ? `<p style="color:#c00;margin:0 0 10px">${escapeHtml(msg)}</p>` : ''}<input type="hidden" name="next" value="${escapeHtml(safe)}"><input type="password" name="key" autocomplete="current-password" autofocus required style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #bbb;border-radius:8px;font:inherit"><button style="margin-top:12px;width:100%;padding:12px;border:0;border-radius:8px;background:#111;color:#fff;font:inherit;cursor:pointer">들어가기</button></form>`, { status: 401, cache: 'no-store', noindex: true });
}

function isAdmin(request, url, env) {
  const key = env?.ADMIN_KEY;
  return !key || url.searchParams.get('key') === key || (request.headers.get('cookie') ?? '').includes(`adm=${key}`);
}

// 메일 구독 띠 한 줄 (scsi.kr 사본은 usb.kr 의 /sub.js 를 절대 주소로 불러온다)
const SCSI_SUB = false; // 구독 입력칸을 scsi.kr 에서 일단 숨긴다 (다시 켜려면 true)
const withSub = (html) => (!SCSI_SUB || html.includes('/sub.js') ? html : html.replace('</body>', () => '<script src="https://usb.kr/sub.js" defer></script></body>'));

// scsi.kr 정적 사본: public/scsi/ 의 파일을 그대로 낸다 (도메인을 이 워커에 연결하기 전에는 usb.kr/scsi/ 로 미리 본다)
async function serveScsi(env, url, request, ctx) {
  const staging = url.hostname === 'ex.scsi.kr'; // 시험 주소만 검색에서 숨기고 본 도메인은 숨기지 않는다
  const human = request.method === 'GET' && !BOT_UA.test(request.headers.get('user-agent') ?? '') && request.cf?.botManagement?.verifiedBot !== true;
  const isPage = url.pathname === '/' || url.pathname === '/index.html' || /^\/board(\/\d+)?\/?$/.test(url.pathname);
  if (human && isPage) countVisit(env, ctx);
  const isPost = /^\/(glr|youngstoryzero)\d+$/.test(url.pathname);
  const adminCookie = env?.ADMIN_KEY && (request.headers.get('cookie') ?? '').split(/;\s*/).includes(`pk=${env.ADMIN_KEY}`);
  const returning = /(?:^|;\s*)sv=1/.test(request.headers.get('cookie') ?? '');
  if (human && !staging && !adminCookie && (isPage || isPost)) { countScsi(env, ctx, request); countPage(env, ctx, url.pathname.replace(/\/index\.html$/, '/')); trackVisit(env, ctx, request, url, returning); } // 맨 아래 방문자 수 (같은 접속 주소는 1시간에 한 번) 와 통계 항목
  else if (request.method === 'GET' && !staging && !human && (isPage || isPost) && BOT_UA.test(request.headers.get('user-agent') ?? '')) trackBot(env, ctx, request);
  const br = await boardRoute(request, url, env);
  if (br) return br;
  if (url.pathname === '/shop') return shopRedirect(env, url, ctx, human, request); // 쿠팡 파트너스 검색 링크
  const sp = PAGES[url.pathname.replace(/\/+$/, '')];
  if (sp) return new Response(pageHtml(sp[0], sp[1]), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public,max-age=3600' } });
  const sl = await scsiLogin(request, url, env); // scsi.kr/0 암호창
  if (sl) return sl;
  const pa = await postsAdmin(request, url, env); // /write : 새 글 쓰기 (관리자만)
  if (pa) return pa;
  const lk = /^\/glr(\d+)lk$/.exec(url.pathname); // 옛 사이트의 외부 링크 이동 주소
  if (lk && SCSI_LK[lk[1]]) return redirect(SCSI_LK[lk[1]], 302);
  const nlk = /^\/(glr|youngstoryzero)(\d+)lk$/.exec(url.pathname); // 새 글의 외부 링크 이동
  if (nlk) { const to = await postLink(nlk[1], Number(nlk[2]), env); if (to) return redirect(to, 302); }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  for (const cand of [p, p + '.html']) {
    const r = await env.ASSETS.fetch(new Request(`${url.origin}/scsi${cand}`));
    if (r.ok) {
      const h = new Headers(r.headers); // public/_headers 가 /scsi/* 에 noindex 를 붙여 두므로 (usb.kr/scsi/ 시험 사본용) 본 도메인에서는 지운다
      if (staging) h.set('x-robots-tag', 'noindex'); else h.delete('x-robots-tag'); // 시험 주소만 검색에 잡히지 않게 한다
      if (cand === '/index.html' || cand === '/') { // 메인 맨 아래에 게시판 최근 글을 끼워 넣는다
        const posts = await recentPosts(env, 5);
        const box = `<div style="max-width:1100px;margin:24px auto;padding:16px 20px;background:#fff;border:1px solid #e3e5e8;border-radius:12px"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:1.1rem">게시판</b><a href="/board" style="color:#555">더보기 ›</a></div>${posts.length ? posts.map((x) => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid #eee"><a href="/board/${x.id}" style="color:#222;text-decoration:none">${escapeHtml(x.title)}</a><span style="color:#999;font-size:.85rem">${new Date(Number(x.t) + 9 * 3600e3).toISOString().slice(0, 10)}</span></div>`).join('') : '<p style="color:#999;margin:10px 0 0">아직 글이 없습니다.</p>'}</div>`;
        let home = (await r.text()).replace('<div id="ft"', box + '<div id="ft"');
        if (feature('sites', staging)) { const sb = await siteProductsBox(); if (sb) home = home.replace('<div id="tabrss4c0878">', () => sb + '<div id="tabrss4c0878">'); } // 블로그 모음(탭) 바로 위 // 시험 중: ex 에서만
        if (feature('blogs', staging)) home = await refreshBlogTabs(home, ctx); // 블로그 모음을 각 블로그의 최신 글로 채운다 (시험 중: ex 에서만)
        const text = withSub(await liveCount(await injectHome(home, env), env));
        h.delete('content-length');
        return new Response(text, { status: 200, headers: h });
      }
      if (cand === '/sitemap.xml') { h.delete('content-length'); h.delete('etag'); h.set('cache-control', 'public,max-age=300'); return new Response(await injectSitemap(await r.text(), env), { status: 200, headers: h }); }
      if ((h.get('content-type') ?? '').includes('text/html')) {
        h.delete('content-length'); h.delete('etag');
        let text = await r.text();
        if (/^\/(glr|youngstoryzero)\d+$/.test(p) && feature('shop', staging)) { // 옛 글: 머리말을 보정하고 쿠팡 상품 연결을 끼워 넣는다
          const fx = fixPostHead(text, url); text = fx.html;
          if (fx.title) { const mm = /^\/(glr|youngstoryzero)(\d+)$/.exec(p); text = placeBlocks(text, fx.title, fx.cat, { board: mm[1], n: Number(mm[2]) }, await latestPosts(env, 2)); }
        }
        return new Response(withSub(await liveCount(text, env)), { status: 200, headers: h });
      }
      return new Response(r.body, { status: 200, headers: h });
    }
  }
  const asset = async (path) => { const r = await env.ASSETS.fetch(new Request(`${url.origin}${path}`)); return r.ok ? r.text() : null; };
  const np = request.method === 'GET' ? await scsiPostPage(url, env, ctx, asset, human) : null; // 새 글 (D1)
  if (np) return np;
  return staging ? new Response('Not Found', { status: 404 }) : null; // 본 도메인에서는 사본에 없는 주소를 옛 서버에 그대로 넘긴다
}

function notFound(url) {
  // 본 도메인에서 돌 때는 옛 사이트가 없으니 홈으로 보낸다
  return redirect(url.hostname === 'usb.kr' ? '/' : `https://usb.kr${url.pathname}`, 301);
}

/* ── 이미지 프록시 · 아웃바운드 (기존 usb.kr 과 동일 규칙) ─────── */

function decodeImgToken(token) {
  let b64 = token.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  return decodeURIComponent(escape(atob(b64)));
}

function isAllowedImageHost(host) {
  return IMAGE_HOSTS.includes(host) || IMAGE_HOST_SUFFIXES.some((s) => host.endsWith(s));
}

let cssLoaded = false;

async function proxyImage(token, nobg, w) {
  let target;
  try {
    target = new URL(decodeImgToken(token));
  } catch {
    return new Response('Invalid image', { status: 400 });
  }
  if (target.protocol !== 'https:' || !isAllowedImageHost(target.hostname)) {
    return new Response('Invalid image host', { status: 400 });
  }
  // 이미지 변환은 과금되므로 쓰지 않고 원본을 그대로 낸다 (크기와 배경 제거 요청은 무시한다)
  try {
    // 쿠팡 이미지 서버가 봇 UA 나 연속 요청에 가끔 HTML 을 준다 (변환기가 415 로 거절). 브라우저 UA 로 부르고 실패는 캐시하지 않는다.
    // 변환이 두 번 실패하면 변환 없이 원본이라도 낸다. 깨진 그림보다 JPEG 가 낫다.
    const headers = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36', accept: 'image/avif,image/webp,image/*,*/*;q=0.8' };
    const cache = { cacheTtlByStatus: { '200-299': 2592000, '300-599': 0 }, cacheEverything: true };
    let res = await fetch(target.toString(), { headers, cf: cache });
    const firstErr = res.ok ? '' : `${res.status} ${res.headers.get('cf-resized') ?? ''}`;
    if (!res.ok) res = await fetch(target.toString(), { headers, cf: cache });
    if (!res.ok) res = await fetch(target.toString(), { headers, cf: cache });
    if (!res.ok) return new Response(`Image fetch failed (${res.status} ${res.headers.get('cf-resized') ?? ''})`, { status: 502, headers: { 'cache-control': 'no-store' } });
    const type = res.headers.get('content-type') ?? '';
    if (type && !type.startsWith('image/')) return new Response('Not an image', { status: 400 });
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > MAX_IMAGE_BYTES) return new Response('Image too large', { status: 413 });
    return new Response(res.body, {
      headers: { 'content-type': type || 'image/webp', 'cache-control': 'public, max-age=31536000, immutable', 'cf-resized': res.headers.get('cf-resized') ?? 'none', ...(firstErr ? { 'x-img-err': firstErr } : {}) },
    });
  } catch (e) {
    return new Response(`Image proxy error: ${e.message}`, { status: 502 });
  }
}

function outbound(url, request, env, ctx) {
  const dest = url.searchParams.get('u');
  if (!dest) return new Response('Missing url', { status: 400 });
  let parsed;
  try {
    parsed = new URL(dest);
  } catch {
    return new Response('Invalid url', { status: 400 });
  }
  const ok = parsed.protocol === 'https:' && OUT_HOST_SUFFIXES.some((s) => parsed.hostname === s.replace(/^\./, '') || parsed.hostname.endsWith(s));
  if (!ok) return new Response('Invalid destination', { status: 400 });
  const slug = url.searchParams.get('s') ?? '';
  const h = (k) => request.headers.get(k) ?? '';
  const bot = BOT_UA.test(h('user-agent')) || request.cf?.botManagement?.verifiedBot === true;
  // 사람 클릭만 센다. 링크를 따라다니는 크롤러는 UA 로 다 못 거르므로 사용자 조작으로 시작한 이동(sec-fetch-user) 이거나 우리 페이지에서 온 이동만 인정한다.
  const human = !bot && (h('sec-fetch-user') === '?1' || (h('sec-fetch-mode') === 'navigate' && /^https:\/\/(www\.)?usb\.kr\//.test(h('referer'))));
  const direct = () => new Response(null, { status: 302, headers: { location: dest, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  if (url.searchParams.get('go')) return direct(); // 안내 페이지에서 넘어온 요청은 이미 센 클릭이라 다시 세지 않고 바로 보낸다
  if (slug && human && ctx) ctx.waitUntil(getStore(env).recordClick(slug.slice(0, 80)));
  if (bot) return direct(); // 검색 로봇과 링크 검사기는 바로 보낸다
  const next = new URL(url);
  next.searchParams.set('go', '1');
  return goPage(next.pathname + next.search);
}

/* ── 피드 · 사이트맵 ───────────────────────────────────────── */

function rssFeed(origin, list) {
  const items = list
    .slice(0, 50)
    .map((p) => {
      // 인스타그램 · 스레드 자동 게시 도구(Make · IFTTT 등)가 RSS 로 사진을 받아가게 대표 사진을 넣는다
      const image = p.products?.[0]?.image;
      const img = image ? `${origin}${imgProxy(image, { w: 600 })}` : null;
      return `    <item>
      <title>${escapeHtml(p.title)}</title>
      <link>${postHref(origin, p.slug)}</link>
      <guid isPermaLink="true">${postHref(origin, p.slug)}</guid>
      <pubDate>${new Date(p.createdAt).toUTCString()}</pubDate>
      <category>${escapeHtml(categoryOfPost(p)?.name ?? p.keyword ?? '')}</category>
      <description>${escapeHtml(p.tldr || p.metaDescription || excerpt(p.intro, 200))}</description>${img ? `\n      <enclosure url="${img}" type="image/webp" length="0" />\n      <media:content url="${img}" medium="image" />\n      <media:thumbnail url="${img}" />` : ''}
    </item>`;
    })
    .join('\n');
  return xml(`<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>USB.KR</title>
    <link>${origin}/</link>
    <atom:link href="${origin}/rss.xml" rel="self" type="application/rss+xml" />
    <description>전자기기 스펙과 가격을 비교하는 리뷰 매거진</description>
    <language>ko</language>
    <lastBuildDate>${new Date(list[0]?.createdAt ?? Date.now()).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`);
}

function sitemap(origin, list) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${origin}/`, priority: '1.0', lastmod: String(list[0]?.createdAt ?? '').slice(0, 10) || undefined },
    { loc: `${origin}/posts`, priority: '0.7' },
    { loc: `${origin}/best`, priority: '0.8', lastmod: today },
    { loc: `${origin}/deals`, priority: '0.8', lastmod: today },
    ...bestGroups(list).map((g) => ({ loc: `${origin}${bestUrl(g.keyword)}`, priority: '0.8', lastmod: today })),
    { loc: `${origin}/categories`, priority: '0.5' },
    { loc: `${origin}/about`, priority: '0.3' },
    ...categories.map((c) => ({ loc: `${origin}/category/${c.slug}`, priority: '0.6' })),
    ...list.map((p) => ({ loc: postHref(origin, p.slug), lastmod: String(p.createdAt).slice(0, 10), priority: '0.8', image: p.products?.[0]?.image ? `${origin}${imgProxy(p.products[0].image)}` : null, title: p.title })),
  ];
  const body = urls
    .map(
      (u) => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}
    <priority>${u.priority}</priority>${u.image ? `\n    <image:image><image:loc>${escapeHtml(u.image)}</image:loc><image:title>${escapeHtml(u.title)}</image:title></image:image>` : ''}
  </url>`,
    )
    .join('\n');
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>`);
}

const LLMS_INTRO = `# usb.kr

> 실시간 쿠팡 가격 데이터를 기반으로 전자기기 스펙과 가격을 비교하는 한국어 리뷰 매거진이다. AI 가 작성한 참고용 콘텐츠이며 정확한 스펙은 판매 페이지에서 확인을 권한다.
> 인용할 때는 글 제목과 URL 을 함께 표기해 달라. 가격은 게재 시점 기준이다.
`;

function llmsTxt(origin, list) {
  const lines = list.slice(0, 40).map((p) => `- [${p.title}](${postHref(origin, p.slug)}): ${p.tldr || p.metaDescription || ''}`);
  return text(`${LLMS_INTRO}
## 최근 게시글

${lines.join('\n')}

## 전문
- [llms-full.txt](${origin}/llms-full.txt): 최근 글 30건의 본문 전체
`);
}

/** AI 검색용 전문. 최근 30건의 제목 · 요약 · 본문 · 제품 · FAQ 를 마크다운으로 준다. */
function llmsFullTxt(origin, posts) {
  const strip = (h) => String(h ?? '').replace(/<\/(p|h\d|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  const docs = posts.map((p) => {
    const cat = categoryOfPost(p)?.name ?? p.keyword;
    const products = (p.products ?? []).map((x, i) => `${i + 1}. ${x.name} — ${Number(x.price) > 0 ? `${Number(x.price).toLocaleString('ko-KR')}원` : '가격 미확인'}`).join('\n');
    const sections = (p.sections ?? []).map((s) => `### ${s.heading ?? ''}\n${strip(s.body_html)}`).join('\n\n');
    const faq = (p.faq ?? []).map((f) => `- Q: ${f.q}\n  A: ${strip(f.a)}`).join('\n');
    return `## ${p.title}
- URL: ${postHref(origin, p.slug)}
- 게재: ${String(p.createdAt).slice(0, 10)} · 분류: ${cat} · 키워드: ${p.keyword}
${p.tldr ? `- 한줄요약: ${p.tldr}\n` : ''}
${strip(p.intro)}

${sections}
${products ? `\n### 다룬 제품 (쿠팡 · 게재 시점 가격)\n${products}\n` : ''}${faq ? `\n### 자주 묻는 질문\n${faq}\n` : ''}${p.outro ? `\n${strip(p.outro)}\n` : ''}`;
  });
  return text(`${LLMS_INTRO}\n${docs.join('\n\n---\n\n')}\n`);
}

/* ── 라우터 ────────────────────────────────────────────────── */

async function route(url, env, request, ctx) {
  const store = getStore(env);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const canonical = `${url.origin}${path}`;

  if (path === '/') {
    const [summaries, popular, deals] = await Promise.all([store.summaries(), store.popular(6), store.deals()]);
    return page(homePage({ canonical, summaries, popular, deals }));
  }

  if (path === '/reviews') return redirect('/posts');

  if (path === '/posts') {
    const all = await store.summaries();
    const pageNo = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const items = all.slice((pageNo - 1) * PAGE_SIZE, pageNo * PAGE_SIZE);
    return page(
      listPage({
        eyebrow: pageNo > 1 ? `전체 글 · ${pageNo}페이지` : '전체 글',
        title: '비교와 리뷰 전체',
        description: '발행 순서대로 모아 둔 목록이다.',
        items,
        total: all.length,
        canonical: pageNo > 1 ? `${canonical}?page=${pageNo}` : canonical,
        active: '',
      }),
    );
  }

  if (path === '/categories') {
    const all = await store.summaries();
    const counts = new Map();
    for (const s of all) {
      const c = categoryOfPost(s);
      if (c) counts.set(c.slug, (counts.get(c.slug) ?? 0) + 1);
    }
    return page(categoriesPage({ canonical, counts }));
  }

  if (path === '/about') return page(aboutPage({ canonical }));

  if (path === '/deals') return page(dealsPage({ canonical, deals: await store.deals() }));
  if (path === '/best' || path.startsWith('/best/')) {
    const [summaries, views] = await Promise.all([store.summaries(), store.viewsByPath()]);
    const groups = bestGroups(summaries, views);
    if (path === '/best') return page(bestIndexPage({ canonical, groups }));
    let keyword;
    try {
      keyword = decodeURIComponent(path.slice(6));
    } catch {
      return notFound(url);
    }
    const group = groups.find((g) => g.keyword === keyword);
    if (!group) return notFound(url);
    return page(bestPage({ canonical: `${url.origin}${bestUrl(keyword)}`, group }));
  }
  // 검색창에서 추가된 키워드. 발행기가 풀에 합친다
  if (path === '/0/keywords') {
    if (!isAdmin(request, url, env)) return notFound(url);
    return Response.json(await store.keywords(), { headers: { 'cache-control': 'no-store' } });
  }
  // 서치콘솔에서 순위 4~30위인 검색어. 발행기가 새 글 키워드와 손볼 글을 고른다
  if (path === '/0/gsc') {
    if (!isAdmin(request, url, env)) return notFound(url);
    return Response.json(await gscOpportunities(env, ctx).catch(() => []), { headers: { 'cache-control': 'no-store' } });
  }
  // VM 발행기가 가져가는 대기 목록
  if (path === '/0/queue') {
    if (!isAdmin(request, url, env)) return notFound(url);
    return Response.json(await store.pendingGen(), { headers: { 'cache-control': 'no-store' } });
  }
  if (path === '/0') {
    const key = env?.ADMIN_KEY;
    if (!isAdmin(request, url, env)) return loginPage('/0');
    const [summaries, visits, ga, gsc, runs, clicks, queue, extraKeywords, cf, siblings0, ex, scsiS, fc, bns] = await Promise.all([
      store.summaries(),
      store.visitStats(),
      gaReport(env, ctx).catch((e) => ({ error: e.message })),
      gscReport(env, ctx).catch((e) => ({ error: e.message })),
      store.genRuns(),
      store.clickStats(),
      store.genQueue(),
      store.keywords(30),
      cfUsage(env, ctx).catch((e) => ({ error: e.message })),
      siblingStats(env, ctx).catch(() => []),
      exStats(env),
      scsiSiteStats(env),
      firecrawlCredits(env, ctx).catch((e) => ({ error: e.message })),
      bannerSummary(env, ctx).catch(() => null),
    ]);
    const siblings = [...siblings0, ...(ex ? [ex] : []), ...(scsiS ? [scsiS] : [])]; // ex.scsi.kr 은 같은 워커라 직접 센 값을 붙인다
    const res = page(statsPage({ canonical, summaries, visits, ga, gsc, runs, clicks, queue, extraKeywords, cf, siblings, fc, bns, msg: url.searchParams.get('msg') ?? '', siteUrl: env?.SITE_URL || url.origin, psiKey: env?.PSI_KEY ?? '', viduOffpeak: env?.VIDU_OFFPEAK ?? '' }), { cache: 'no-store', noindex: true });
    if (key) res.headers.set('set-cookie', `adm=${key}; Path=/0; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
    return res;
  }
  if (path === '/privacy') return page(privacyPage({ canonical }));

  if (path === '/search') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
    // 검색창은 쿠팡 파트너스 검색으로 보낸다. 키워드마다 딥링크를 만들어 30일 캐시하고 클릭은 search 로 센다. 키가 없으면 사이트 안 검색
    if (q && coupangConfigured(env)) {
      const link = await deeplink(env, searchUrl(q)).catch((e) => (console.warn(e.message), searchUrl(q)));
      if (ctx) ctx.waitUntil(Promise.all([store.recordClick('search'), (BOT_UA.test(request.headers.get('user-agent') ?? '') ? Promise.resolve() : judgeKeyword(env, store, q)).catch((e) => console.warn(`검색어 판단 실패: ${e.message}`))]));
      return new Response(null, { status: 302, headers: { location: link, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
    }
    const items = searchSummaries(await store.summaries(), q).slice(0, 60);
    return page(
      listPage({
        eyebrow: '검색',
        title: q ? `"${q}" 검색 결과` : '검색',
        description: q ? `${items.length}건을 찾았다.` : '제품명이나 키워드를 입력해 보자.',
        items,
        canonical,
        active: '',
        empty: '일치하는 글이 없다. 다른 키워드로 찾아보자.',
      }),
      { cache: 'no-store', noindex: true },
    );
  }

  const categoryMatch = path.match(/^\/category\/([a-z0-9-]+)$/);
  if (categoryMatch) {
    const category = getCategory(categoryMatch[1]);
    if (!category) return notFound(url);
    const all = await store.summaries();
    const items = all.filter((s) => categoryOfPost(s)?.slug === category.slug).slice(0, 60);
    return page(
      listPage({
        eyebrow: '카테고리',
        title: category.name,
        description: category.desc,
        items,
        canonical,
        active: category.slug,
        best: bestGroups(all).filter((g) => g.category?.slug === category.slug),
      }),
    );
  }

  if (path === '/rss.xml' || path === '/feed.xml') return rssFeed(url.origin, await store.summaries());
  if (path === '/sitemap.xml') return sitemap(url.origin, await store.summaries());
  if (path === '/llms.txt') return llmsTxt(url.origin, await store.summaries());
  if (path === '/llms-full.txt') {
    const slugs = (await store.summaries()).slice(0, 30).map((s) => s.slug);
    return llmsFullTxt(url.origin, await store.getMany(slugs));
  }
  // IndexNow 키 확인 파일
  if (env?.INDEXNOW_KEY && path === `/${env.INDEXNOW_KEY}.txt`) return text(env.INDEXNOW_KEY);
  if (path === '/robots.txt') {
    const ai = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'anthropic-ai', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Bytespider', 'CCBot', 'Amazonbot', 'meta-externalagent', 'DuckAssistBot', 'YouBot', 'cohere-ai'];
    return text(`User-agent: *\nAllow: /\nDisallow: /out\nDisallow: /search\nDisallow: /0\nDisallow: /img/\nDisallow: /hit\n\nUser-agent: Yeti\nAllow: /\nDisallow: /out\nDisallow: /search\nDisallow: /0\n\n${ai.map((b) => `User-agent: ${b}\nAllow: /\n`).join('\n')}\nSitemap: ${url.origin}/sitemap.xml\n# AI 안내: ${url.origin}/llms.txt · 전문 ${url.origin}/llms-full.txt\n`);
  }

  if (path === '/healthz') {
    const all = await store.summaries();
    return Response.json({ ok: true, posts: all.length, source: env?.POSTS ? 'kv' : 'fixtures' }, { headers: { 'cache-control': 'no-store' } });
  }

  // 작성 일시: 2026-10-13 11:08 — 발행기가 KV 에 넣은 AI 참고 이미지 (base64 JPEG). 읽기만 한다.
  const gen = path.match(/^\/gen\/([a-z0-9]{5})\.jpg$/);
  if (gen) {
    const b64 = await env?.POSTS?.get(`genimg:${gen[1]}`);
    if (!b64) return new Response('Not found', { status: 404 });
    return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  if (path.startsWith('/img/')) return proxyImage(path.slice(5), url.searchParams.get('nobg') === '1', Number(url.searchParams.get('w')));
  if (path === '/out') return outbound(url, request, env, ctx);

  if (path.startsWith('/post/')) return redirect(`/${path.slice(6)}`);

  // 마지막으로 글 슬러그. 숫자 또는 "키워드-숫자" 형태이며 한글이 포함될 수 있다.
  const slugMatch = path.match(/^\/([^/]+)$/);
  if (slugMatch) {
    let slug;
    try {
      slug = decodeURIComponent(slugMatch[1]);
    } catch {
      return notFound(url);
    }
    const [post, all, views] = await Promise.all([store.get(slug), store.summaries(), store.viewCount(slug)]);
    if (!post) return notFound(url);
    const cat = categoryOfPost(post);
    const same = all.filter((s) => s.slug !== slug && cat && categoryOfPost(s)?.slug === cat.slug);
    const rest = all.filter((s) => s.slug !== slug && !same.includes(s));
    const related = [...same, ...rest].slice(0, 3);
    const best = bestGroups(all).find((g) => g.keyword === post.keyword) ?? null;
    return page(postPage(post, { canonical: postHref(url.origin, slug), related, views, best }));
  }

  return notFound(url);
}

const srcOf = (h) => !h ? '직접 접속' : /google\./.test(h) ? '구글' : /naver\./.test(h) ? '네이버' : /daum\.|kakao\./.test(h) ? '다음 카카오' : /bing\./.test(h) ? '빙' : /threads\./.test(h) ? '스레드' : /instagram\./.test(h) ? '인스타그램' : /facebook\.|(^|\.)fb\./.test(h) ? '페이스북' : /youtube\./.test(h) ? '유튜브' : '기타 사이트';
const maskIp = (ip) => { // 셋째 자리를 별표로 가린 값만 쓴다
  if (!ip) return '';
  if (ip.includes(':')) { const g = ip.split(':'); if (g.length > 2) g[2] = '*'; return g.slice(0, 4).join(':'); }
  const g = ip.split('.');
  return g.length === 4 ? `${g[0]}.${g[1]}.*.${g[3]}` : '';
};

export default {
  // 매일 10시(한국) 가격 내림 소식 메일
  async scheduled(event, env, ctx) { ctx.waitUntil(sendDigest(env).then((l) => console.log(l.join(' | ')))); ctx.waitUntil(autoFill(env).then((m) => console.log('scsi 자동 채우기:', m)).catch((e) => console.log('scsi 자동 채우기 오류', e.message))); },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // 옛 호스팅이 맡던 전달 주소: go.scsi.kr 은 usb.kr 로 보낸다 (zeroworker.scsi.kr 은 블로그가 직접 쓴다)
    if (url.hostname === 'go.scsi.kr') return redirect(`https://usb.kr${url.pathname}${url.search}`, 301);
    if (url.hostname === 'www.scsi.kr') return redirect(`https://scsi.kr${url.pathname}${url.search}`, 301);
    if (url.hostname === 'ex.scsi.kr' && (request.method === 'GET' || url.pathname.startsWith('/board'))) return serveScsi(env, url, request, ctx);
    if (url.hostname === 'scsi.kr') { // 도메인 이전: 사본에 있는 주소는 여기서 내고 없는 주소와 로그인 같은 요청은 옛 서버로 그대로 넘긴다 (라우트 방식으로 연결했을 때 동작)
      if (request.method === 'GET' || request.method === 'HEAD' || url.pathname.startsWith('/board') || url.pathname === '/0/login') {
        const r = await serveScsi(env, url, request, ctx);
        if (r) { // 첫 방문 표시 쿠키 (신규와 재방문을 가르는 데만 쓴다)
          if (request.method === 'GET' && r.status === 200 && (r.headers.get('content-type') ?? '').includes('text/html') && !/(?:^|;\s*)sv=1/.test(request.headers.get('cookie') ?? '')) { const r2 = new Response(r.body, r); r2.headers.append('set-cookie', 'sv=1; Path=/; Max-Age=31536000; Secure; SameSite=Lax'); return r2; }
          return r;
        }
      }
      // 옛 서버는 해지했으므로 사본에 없는 주소는 첫 화면으로 보낸다 (자기 자신을 다시 부르면 무한 반복된다)
      if (request.method === 'GET' && !BOT_UA.test(request.headers.get('user-agent') ?? '')) trackMiss(env, ctx, url.pathname);
      return request.method === 'GET' || request.method === 'HEAD' ? redirect('https://scsi.kr/', 302) : new Response('Not Found', { status: 404 });
    }
    // cdn.*.scsi.kr 이미지 주소: 와일드카드 경로가 image-proxy 워커의 도메인보다 먼저 받으므로 같은 동작(jsDelivr my0z/fast@run)을 여기서도 한다
    if (/^cdn(\.[a-z0-9-]+)*\.scsi\.kr$/.test(url.hostname)) {
      const file = url.pathname.replace(/^\/+/, '').trim();
      if (!file) return new Response('Not Found', { status: 404 });
      const res = await fetch('https://cdn.jsdelivr.net/gh/my0z/fast@run/' + encodeURIComponent(file), { cf: { cacheEverything: true, cacheTtl: 31536000 } });
      if (!res.ok) return new Response('Not Found', { status: res.status });
      const h = new Headers(res.headers); h.set('Cache-Control', 'public,max-age=31536000,immutable');
      return new Response(res.body, { status: res.status, headers: h });
    }
    if (url.hostname.endsWith('.scsi.kr')) return redirect(`https://scsi.kr${url.pathname}${url.search}`, 302); // 없는 서브도메인은 본 사이트로 보낸다
    setTracking(env);
    if (!cssLoaded && env?.ASSETS) {
      cssLoaded = true; // 실패해도 다시 안 읽는다. 그때는 <link> 로 낸다
      const css = await env.ASSETS.fetch(new Request(`${url.origin}/assets/styles.css`)).then((r) => (r.ok ? r.text() : '')).catch(() => '');
      if (css) setInlineCss(css);
    }

    // 정식 주소는 usb.kr 하나. 옛 n.usb.kr 링크와 www 는 같은 경로로 301 해 검색 신뢰를 한곳에 모은다
    if ((url.hostname === 'n.usb.kr' || url.hostname === 'www.usb.kr') && request.method !== 'POST') {
      return redirect(`https://usb.kr${url.pathname}${url.search}`, 301);
    }

    // 작성 일시: 2026-12-03 21:24 — mail.usb.kr 로 들어오면 메일 보내기 화면으로 보낸다 (쿠키가 usb.kr/0 에 걸려 있어 본 도메인에서 연다)
    if (url.hostname === 'mail.usb.kr') return redirect(`https://usb.kr/0/mail${url.search || '?m=1'}`, 302);
    // 작성 일시: 2026-12-06 16:30 — domain.usb.kr 은 내 도메인 목록으로 보낸다 (관리자 쿠키가 usb.kr/0 에 있다)
    if (url.hostname === 'domain.usb.kr') return redirect(`https://usb.kr/0/domains${url.search || '?m=1'}`, 302);

    // 작성 일시: 2026-12-04 18:35 — 메일 구독 띠(/sub.js)와 구독 접수(/sub). 사이트 8곳이 같이 쓴다
    if (url.pathname === '/sub.js' || url.pathname === '/sub' || url.pathname === '/sub/confirm' || url.pathname === '/sub/unsub') return subRoute(request, url, env);
    if (url.pathname === '/0/domains') { // 내 도메인 목록과 오늘(한국시간 0시부터 24시) 방문자 수
      // 작성 일시: 2026-12-06 16:30 — ?key= 로 열면 쿠키를 심고 주소에서 키를 지운다. 키가 없으면 메인으로 보내지 않고 이유를 보여 준다
      if (env?.ADMIN_KEY && url.searchParams.get('key') === env.ADMIN_KEY) return new Response(null, { status: 302, headers: { location: '/0/domains', 'set-cookie': `adm=${env.ADMIN_KEY}; Path=/0; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });
      if (!isAdmin(request, url, env)) return loginPage('/0/domains');
      let rows = [];
      try { const r = await fetch('https://vuty.kr/api/today-visitors', { signal: AbortSignal.timeout(15000) }); rows = r.ok ? await r.json() : []; } catch { /* 빈 목록 */ }
      const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), utc = new Date().toISOString().slice(0, 10);
      const one = (sql, day) => env.DB.prepare(sql).bind(day).first().then((r) => r?.n ?? 0).catch(() => null);
      const [usbN, scsiN] = await Promise.all([one('SELECT COALESCE(SUM(n),0) n FROM visits WHERE day=?', utc), one('SELECT n FROM scsi_visits WHERE day=?', kst)]);
      rows.unshift({ id: 'usb', host: 'usb.kr', domains: ['usb.kr'], u: usbN, pv: 1 }, { id: 'scsi', host: 'scsi.kr', domains: ['scsi.kr', 'ex.scsi.kr'], u: scsiN ?? 0, pv: 1 });
      const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const tr = rows.map((r) => `<tr><td><a href="https://${esc(r.host)}" target="_blank" rel="noopener">${esc(r.host)}</a><small>${esc(r.domains.filter((d) => d !== r.host).join(' · '))}</small></td><td class="n">${r.u == null ? '-' : Number(r.u).toLocaleString('ko-KR')}${r.pv ? '*' : ''}</td></tr>`).join('');
      const sum = rows.reduce((a, r) => a + (r.u || 0), 0);
      return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>내 도메인</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:640px;margin:24px auto;padding:0 16px}table{width:100%;border-collapse:collapse}td,th{padding:9px 6px;border-bottom:1px solid #8884;text-align:left}th:last-child,.n{text-align:right;font-variant-numeric:tabular-nums;font-weight:700}small{display:block;color:#888}.sch{display:flex;gap:8px;margin:0 0 14px}.sch input{flex:1;min-width:0;padding:10px 12px;border:1px solid #8886;border-radius:10px;font:inherit;background:transparent;color:inherit}.sch button{padding:10px 14px;border:0;border-radius:10px;background:#4f46e5;color:#fff;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}</style><h1>내 도메인</h1><form class="sch" action="https://hosting.kr/domain/search" method="get" target="_blank" rel="noopener"><input type="text" name="q" placeholder="새 도메인 검색 (예: mohon)" required autocomplete="off"><button type="submit">hosting.kr 검색</button></form><table><tr><th>도메인</th><th>오늘 방문자</th></tr>${tr || '<tr><td colspan="2">목록을 가져오지 못했습니다</td></tr>'}<tr><td><b>합계</b></td><td class="n">${sum.toLocaleString('ko-KR')}</td></tr></table><p><small>한국시간 오늘 0시부터 24시 · 사람 방문자 (중복 제외) · *는 중복을 못 빼는 방문 횟수 (usb.kr 은 세계시 기준 날짜)</small></p>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/0/subs') return isAdmin(request, url, env) ? subsAdmin(env) : notFound(url);

    // 방문 비콘. 자바스크립트를 실행한 브라우저만 보내므로 크롤러와 AI 봇은 제외된다.
    if (request.method === 'POST' && url.pathname === '/hit') {
      const ua = request.headers.get('user-agent') ?? '';
      const bot = BOT_UA.test(ua) || request.cf?.botManagement?.verifiedBot === true;
      const [rawPath, rawRef = ''] = (await request.text()).slice(0, 600).split('\n');
      const path = rawPath.slice(0, 200).replace(/[^\w\-\/%.]/g, '');
      const returning = /(^|;\s*)uv=1(;|$)/.test(request.headers.get('cookie') ?? '');
      let refHost = ''; try { refHost = new URL(rawRef).hostname; } catch (e) {}
      const meta = { src: refHost && /(^|\.)usb\.kr$/.test(refHost) ? null : srcOf(refHost), cc: request.cf?.country === 'KR' ? '한국' : request.cf?.country ? '해외' : '알 수 없음', dev: /ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)) ? '태블릿' : /mobi|android|iphone|ipod/i.test(ua) ? '모바일' : 'PC', hr: String(new Date(Date.now() + 9 * 3600e3).getUTCHours()).padStart(2, '0') };
      if (!bot && path && path !== '/0' && ctx) ctx.waitUntil(getStore(env).recordVisit(path, returning, maskIp(request.headers.get('cf-connecting-ip') ?? ''), meta));
      return new Response(null, { status: 204, headers: returning ? {} : { 'set-cookie': 'uv=1; Max-Age=31536000; Path=/; Secure; SameSite=Lax' } });
    }

    // 가격 내림 소식 메일: 관리자 시험 (기본은 보낼 예정만 보여 주고 ?send=1 이면 실제로 보낸다)
    if (url.pathname === '/0/digest') {
      if (!env?.ADMIN_KEY || !isAdmin(request, url, env)) return new Response('Forbidden', { status: 403 });
      return new Response((await sendDigest(env, { dry: url.searchParams.get('send') !== '1' })).join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    }
    // 작성 일시: 2026-12-03 20:11 — 관리자: 메일 발송. 캐시를 타지 않게 여기서 처리한다. ADMIN_KEY 가 없으면 열지 않고 이유를 알려준다
    if (url.pathname === '/0/mail') {
      if (!env?.ADMIN_KEY) return page('<meta name="viewport" content="width=device-width"><p>ADMIN_KEY 시크릿이 없어 메일 보내기가 잠겨 있습니다</p>', { status: 503, cache: 'no-store', noindex: true });
      if (!isAdmin(request, url, env)) return page('<meta name="viewport" content="width=device-width"><p style="font:16px system-ui;max-width:420px;margin:15vh auto;padding:0 16px">관리자 키가 필요합니다. 주소 끝에 <b>?key=내키</b> 를 붙여 한 번 여세요.<br>예: mail.usb.kr/?key=내키</p>', { status: 401, cache: 'no-store', noindex: true });
      const r = await mailRoute(request, url, env);
      const res = new Response(r.body, r);
      // 주소에 ?key= 로 들어온 경우에도 쿠키를 심어야 폼 전송(POST)이 통과한다
      if (url.searchParams.get('key') === env.ADMIN_KEY) res.headers.append('set-cookie', `adm=${env.ADMIN_KEY}; Path=/0; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
      return res;
    }

    // 관리자 로그인 창의 암호 확인 (맞으면 쿠키를 심는다)
    if (url.pathname === '/0/login' && request.method === 'POST') {
      const f = await request.formData();
      const key = env?.ADMIN_KEY, given = String(f.get('key') ?? ''), next = String(f.get('next') ?? '/0');
      if (!key || given !== key) return loginPage(next, '암호가 맞지 않습니다');
      const to = /^\/0(\/[a-z0-9/_-]*)?$/.test(next) ? next : '/0';
      return new Response(null, { status: 303, headers: { location: to, 'set-cookie': `adm=${key}; Path=/0; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });
    }

    // 관리자: 글 생성 요청 지우기 (대기 · 완료 · 실패 상관없이)
    if (request.method === 'POST' && url.pathname === '/0/gen/delete') {
      if (!isAdmin(request, url, env)) return notFound(url);
      const form = await request.formData();
      const id = form.get('id');
      if (id) await getStore(env).deleteGen(id);
      return redirect('/0', 303);
    }

    // 관리자: 글 생성 요청 넣기 (폼) · 결과 적기 (VM 발행기)
    if (request.method === 'POST' && (url.pathname === '/0/gen' || url.pathname === '/0/queue')) {
      if (!isAdmin(request, url, env)) return notFound(url);
      const store = getStore(env);
      if (url.pathname === '/0/gen') {
        const form = await request.formData();
        let q = String(form.get('q') ?? '').trim().slice(0, 80);
        const photo = form.get('photo');
        let msg = '';
        if (!q && photo && typeof photo === 'object' && photo.size > 0) {
          try {
            q = await productFromPhoto(env, photo);
            msg = `사진에서 읽은 제품명: ${q}`;
          } catch (e) {
            msg = `사진 인식 실패: ${e.message}`;
          }
        }
        const keyword = String(form.get('keyword') ?? '').trim().replace(/\s+/g, '').slice(0, 40) || q;
        if (q) await store.enqueueGen(q, keyword);
        return redirect(`/0${msg ? `?msg=${encodeURIComponent(msg)}` : ''}`, 303);
      }
      const body = await request.json().catch(() => ({}));
      if (body?.id) await store.finishGen(body.id, Boolean(body.ok), body.ok ? body.slug : body.err);
      return Response.json({ ok: true });
    }

    // 관리자: bodcar.com · vuty.kr · seareal.kr · zakgong.com 의 /0 을 비번 없이 그대로 중계한다 (탭 전환·삭제 POST 도 같이 넘어간다)
    const sibMatch = url.pathname.match(/^\/0\/go\/(bodcar|vuty|seareal|zakgong|pemily|bebepong)$/);
    if (sibMatch) {
      if (!isAdmin(request, url, env)) return notFound(url);
      const res = await siblingProxy(sibMatch[1], request, env);
      return res ?? notFound(url);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    }

    if (url.pathname !== '/' && url.pathname.endsWith('/')) {
      const target = new URL(url);
      target.pathname = url.pathname.replace(/\/+$/, '');
      return Response.redirect(target.toString(), 301);
    }

    // 엣지 캐시: 공개 HTML 은 5분간 KV 를 건너뛴다 (응답의 s-maxage 를 따른다)
    const isImg = url.pathname.startsWith('/img/');
    const cacheable = request.method === 'GET' && (!url.search || isImg) && !['/0', '/search', '/healthz'].includes(url.pathname) && typeof caches !== 'undefined';
    // 캐시 키에 버전을 넣어 새 배포가 이전 캐시를 자동으로 버리게 한다. 이미지는 폭(w) 마다 따로 둔다
    const cacheKey = cacheable ? new Request(`${url.origin}${url.pathname}?${isImg ? `${url.searchParams}&` : ''}v=${ASSET_VERSION}`) : null;
    if (cacheable) {
      const hit = await caches.default.match(cacheKey);
      if (hit) return hit;
    }
    const response = await route(url, env, request, ctx);
    if (cacheable && response.status === 200 && ctx) ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
    if (request.method === 'HEAD') {
      return new Response(null, { status: response.status, headers: response.headers });
    }
    return response;
  },
};
