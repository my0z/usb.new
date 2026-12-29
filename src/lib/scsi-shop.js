// scsi.kr 글 아래의 쿠팡 파트너스 상품 연결과 글 머리말(canonical 등) 보정
import { escapeHtml as esc } from './html.js';
import { countClick, trackClickPage } from './scsi-stats.js';
import { coupangConfigured, deeplink, searchUrl } from './coupang.js';

// 제목에 이 말이 있으면 이 상품 이름을 보여 준다 (효능이나 치료를 말하지 않는 일반 생활용품만)
const RULES = [
  [/로봇|아틀라스|휴머노이드/, ['로봇청소기', '코딩 로봇 장난감', '조립 로봇']],
  [/AI|인공지능|오픈AI|GPT|챗봇/i, ['노트북 거치대', '무선 마우스', '노트북 파우치']],
  [/스마트폰|폴드|갤럭시|아이폰|폰/, ['스마트폰 케이스', '강화유리 필름', '무선충전기']],
  [/메모리|SSD|반도체|램|저장/i, ['외장 SSD', 'USB 메모리', '마이크로SD카드']],
  [/임팩|드릴|공구|Kress|HPT|전동/i, ['전동드릴', '공구세트', '보호안경']],
  [/천식|흡입|건강|병원|의료|질환/, ['가습기', '공기청정기', '손소독제']],
  [/월급|부자|재테크|투자|주식|경제|연금|돈|환율/, ['가계부', '재테크 책', '저금통']],
  [/자동차|전기차|신차|운전/, ['차량용 휴대폰 거치대', '블랙박스', '차량용 청소기']],
  [/영화|예고편|넷플릭스|드라마|시리즈/, ['빔프로젝터', '블루투스 스피커', 'HDMI 케이블']],
  [/우주|과학|로켓|플라즈마|천문/, ['천체망원경', '과학 실험 키트', '별자리 무드등']],
  [/미디어파사드|축제|윈터|겨울|서울라이트/, ['핫팩', '방한 장갑', '보온 텀블러']],
];
const FALLBACK = { It: ['보조배터리', '무선이어폰', '스마트폰 거치대'], movie: ['빔프로젝터', '블루투스 스피커', '팝콘 메이커'], Life: ['보온 텀블러', '핸드크림', '전기장판'] };

export function termsFor(title, cat) {
  for (const [re, terms] of RULES) if (re.test(title)) return terms;
  return FALLBACK[cat] ?? FALLBACK.Life;
}

export function shopBox(title, cat) {
  const btn = termsFor(title, cat).map((q) => `<a href="/shop?q=${encodeURIComponent(q)}" target="_blank" rel="sponsored nofollow noopener" style="display:inline-block;margin:4px 6px 4px 0;padding:9px 14px;background:#111;color:#fff;border-radius:8px;text-decoration:none;font-size:14px">${esc(q)}</a>`).join('');
  return `<div id="shopbox" style="max-width:1100px;margin:24px auto;padding:16px 20px;background:#fff;border:1px solid #e3e5e8;border-radius:12px"><b style="font-size:1.05rem">함께 찾아보는 상품</b><div style="margin-top:8px">${btn}</div><p style="margin:8px 0 0;color:#888;font-size:12px">이 링크는 쿠팡 파트너스 활동의 일환으로 이에 따른 일정액의 수수료를 제공받을 수 있습니다. 구매 가격은 달라지지 않습니다. · <a href="/about" style="color:#888">소개</a> · <a href="/privacy" style="color:#888">개인정보처리방침</a></p></div>`;
}

// /shop?q= : 쿠팡 파트너스 검색 링크로 보낸다 (키워드별 30일 캐시)
export async function shopRedirect(env, url, ctx, human, request) {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
  if (q && human) { countClick(env, ctx, q); trackClickPage(env, ctx, request?.headers.get('referer')); }
  if (!q) return new Response(null, { status: 302, headers: { location: '/' } });
  let to = searchUrl(q);
  if (coupangConfigured(env)) { try { to = await deeplink(env, to); } catch (e) { console.warn(e.message); } }
  return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' } });
}

// 옛 글 페이지(정적 사본)의 머리말 보정: 제자리 주소(canonical)와 제목과 설명과 영상 구조화 정보
export function fixPostHead(htmlText, url) {
  const g = (re) => re.exec(htmlText)?.[1]?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() ?? '';
  const title = g(/<span class="bo_v_tit">([\s\S]*?)<\/span>/);
  const cat = g(/<span class="bo_v_cate">([\s\S]*?)<\/span>/) || 'Life';
  const yt = /youtubeCode\s*=\s*"([A-Za-z0-9_-]{11})"/.exec(htmlText)?.[1];
  if (!title) return { html: htmlText, title: '', cat };
  const canon = `https://scsi.kr${url.pathname}`;
  const d = /(\d\d)-(\d\d)-(\d\d) (\d\d):(\d\d)/.exec(htmlText);
  const up = d ? `20${d[1]}-${d[2]}-${d[3]}T${d[4]}:${d[5]}:00+09:00` : undefined;
  const desc = esc(title).slice(0, 150);
  let out = htmlText
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${canon}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)} | scsi.kr">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${desc}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${canon}">`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${desc}">`);
  if (yt) {
    out = out.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="https://i.ytimg.com/vi/${yt}/hqdefault.jpg">`);
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'VideoObject', name: title, description: title, thumbnailUrl: [`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`], ...(up ? { uploadDate: up } : {}), embedUrl: `https://www.youtube.com/embed/${yt}`, url: canon }).replace(/</g, '\\u003c');
    out = out.replace('</head>', `<script type="application/ld+json">${ld}</script>\n</head>`);
  }
  return { html: out, title, cat };
}

export const PAGES = {
  '/about': ['소개', '<p>scsi.kr 은 IT와 로봇과 AI와 생활 정보를 다루는 영상 모음 사이트입니다. 유튜브 영상을 소개하고 관련 정보를 정리합니다.</p><p>일부 링크는 쿠팡 파트너스 활동의 일환으로 수수료를 제공받을 수 있습니다. 구매 가격은 달라지지 않습니다.</p><p>문의: nores@scsi.kr</p>'],
  '/privacy': ['개인정보처리방침', '<p>scsi.kr 은 회원 가입을 받지 않고 이름이나 연락처 같은 개인정보를 직접 수집하지 않습니다.</p><p>방문 수를 세기 위한 집계 정보만 서버에 남기며 개인을 식별하지 않습니다. 접속 주소는 저장하지 않고 나라와 기기 종류와 유입 경로 같은 통계 항목만 합산해 기록합니다. 처음 온 방문자와 다시 온 방문자를 구분하기 위해 이름이 sv 인 쿠키를 1년 동안 저장하며 브라우저 설정에서 삭제할 수 있습니다.</p><p>이 사이트는 구글 애드센스 광고를 사용할 수 있습니다. 구글과 제3자 광고 업체는 쿠키를 사용해 방문자의 이전 방문 기록에 따라 광고를 보여 줄 수 있습니다. 방문자는 구글 광고 설정에서 맞춤 광고를 끌 수 있습니다.</p><p>일부 링크는 쿠팡 파트너스 활동의 일환으로 수수료를 제공받을 수 있습니다.</p><p>영상은 유튜브에서 퍼 온 것이며 저작권은 각 영상 제작자에게 있습니다. 삭제를 원하시면 nores@scsi.kr 로 알려 주세요.</p><p>문의: nores@scsi.kr</p>'],
};
export const pageHtml = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | scsi.kr</title><style>body{margin:0;background:#f6f7f9;color:#222;font:16px/1.8 'Noto Sans KR',system-ui,sans-serif}.w{max-width:720px;margin:0 auto;padding:24px 16px 60px}a{color:#06c}</style></head><body><div class="w"><h1>${esc(title)}</h1>${body}<p><a href="/">첫 화면으로</a></p></div></body></html>`;

// ── 영상 바로 아래에 넣는 블록: 쿠팡 상품 연결 + 다음에 볼 영상 카드 (글마다 다른 6개)
import { SCSI_INDEX } from './scsi-index.js';

export function pickNext(self, extra = []) {
  const pool = SCSI_INDEX.filter((x) => !(x[0] === self.board && x[1] === self.n)).map(([board, n, cat, title, yt]) => ({ board, n, cat, title, yt }));
  const same = pool.filter((x) => x.cat === self.cat), rest = pool.filter((x) => x.cat !== self.cat);
  const list = same.length >= 12 ? same : [...same, ...rest];
  const out = [...extra.filter((x) => !(x.board === self.board && x.n === self.n))].slice(0, 2);
  for (let k = 0; out.length < 6 && k < list.length * 2; k++) {
    const c = list[(self.n * 7 + k * 5) % list.length];
    if (!out.some((x) => x.board === c.board && x.n === c.n)) out.push(c);
  }
  return out;
}

export function nextBox(items) {
  const css = '<style>.nx{max-width:1100px;margin:24px auto;padding:16px 20px;background:#fff;border:1px solid #e3e5e8;border-radius:12px}.nx b{font-size:1.1rem}.nxg{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:12px}.nxg a{color:#222;text-decoration:none;display:block}.nxg img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:#eee;display:block}.nxg span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:6px;font-size:15px;line-height:1.4}@media(max-width:700px){.nxg{grid-template-columns:repeat(2,1fr);gap:10px}}</style>';
  return `${css}<div class="nx"><b>다음에 볼 영상</b><div class="nxg">${items.map((x) => `<a href="/${x.board}${x.n}"><img src="https://i.ytimg.com/vi/${x.yt}/hqdefault.jpg" alt="${esc(x.title)}" loading="lazy"><span>${esc(x.title)}</span></a>`).join('')}</div></div>`;
}

// 영상 아래 (본문 정보 줄 바로 앞)에 두 블록을 넣는다. 자리를 못 찾으면 맨 아래 앞에 넣는다
export function placeBlocks(htmlText, title, cat, self, extra = []) {
  const blocks = shopBox(title, cat).replace('margin:24px auto', 'margin:16px auto') + nextBox(pickNext({ ...self, cat }, extra));
  const anchor = '<section id="bo_v_info">';
  if (htmlText.includes(anchor)) return htmlText.replace(anchor, () => blocks + anchor);
  return htmlText.replace('<div id="ft"', () => blocks + '<div id="ft"');
}

// 첫 화면 영상 모음 위에 넣는 사이트별 상품 모음: 사이트마다 상품 5개를 무작위로 뽑아 사이트를 돌려 가며 보여 준다 (모두 쿠팡 파트너스 상품)
const GROUP_SITES = ['vuty.kr', 'bodcar.com', 'seareal.kr', 'zakgong.com', 'pemily.kr', 'bbping.kr', 'noridong.com', 'moban.kr', 'mogun.kr', 'mohh.kr', 'zonsal.com', 'vutyhon.com'];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hx = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function pickProducts(domain, n = 5) {
  try {
    const r = await fetch(`https://${domain}/api/products`, { cf: { cacheTtl: 900, cacheEverything: true }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return [];
    const d = await r.json();
    const ok = (d.products ?? []).filter((x) => x.name && x.image && x.url && x.price);
    return shuffle(ok).slice(0, n).map((x) => ({ n: String(x.name).slice(0, 60), i: x.image, p: Number(x.price), b: x.badge ? String(x.badge).slice(0, 8) : '', u: `https://${domain}${x.url}` }));
  } catch { return []; }
}

export async function siteProductsBox() {
  const sites = (await Promise.all(GROUP_SITES.map(async (d) => ({ d, items: await pickProducts(d) })))).filter((x) => x.items.length);
  if (!sites.length) return '';
  shuffle(sites);
  const card = (x) => `<a class="spc" href="${hx(x.u)}" target="_blank" rel="noopener sponsored nofollow"><span class="spi"><img src="${hx(x.i)}" alt="" loading="lazy" referrerpolicy="no-referrer">${x.b ? `<i>${hx(x.b)}</i>` : ''}</span><span class="spn">${hx(x.n)}</span><span class="spp">${x.p.toLocaleString('ko-KR')}원</span><em>쿠팡</em></a>`;
  const panes = sites.map((st, k) => `<div class="spw" data-k="${k}"${k ? ' hidden' : ''}><div class="sph"><a href="https://${st.d}/" target="_blank" rel="noopener sponsored">${st.d} 바로가기 ›</a></div><div class="spg">${st.items.map(card).join('')}</div></div>`).join('');
  const tabs = sites.map((st, k) => `<button type="button" class="spt${k ? '' : ' on'}" data-k="${k}">${st.d}</button>`).join('');
  const css = '#siteProducts{max-width:1100px;margin:18px auto;padding:14px 20px;background:#fff;border:1px solid #e3e5e8;border-radius:12px}#siteProducts .spb{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}#siteProducts .spt{border:1px solid #d9dde3;background:#f6f7f9;border-radius:999px;padding:5px 11px;font-size:13px;cursor:pointer;color:#333}#siteProducts .spt.on{background:#111;color:#fff;border-color:#111}#siteProducts .sph{text-align:right;font-size:13px;margin-bottom:6px}#siteProducts .sph a{color:#06c;text-decoration:none}#siteProducts .spg{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}#siteProducts .spc{position:relative;display:flex;flex-direction:column;gap:4px;text-decoration:none;color:#222;border:1px solid #eceef1;border-radius:10px;padding:8px;background:#fff}#siteProducts .spi{position:relative;display:block;aspect-ratio:1/1;overflow:hidden;border-radius:8px;background:#f1f2f4}#siteProducts .spi img{width:100%;height:100%;object-fit:cover}#siteProducts .spi i{position:absolute;left:4px;top:4px;font-style:normal;font-size:10px;background:#e03131;color:#fff;border-radius:4px;padding:1px 5px}#siteProducts .spn{font-size:13px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.7em}#siteProducts .spp{font-weight:700;font-size:14px}#siteProducts .spc em{position:absolute;right:6px;top:6px;font-style:normal;font-size:10px;padding:1px 6px;border-radius:8px;background:#fff1e6;color:#d9480f}@media(max-width:700px){#siteProducts .spg{grid-template-columns:repeat(2,1fr)}#siteProducts .spc:nth-child(n+5){display:none}}';
  const js = "(function(){var b=document.getElementById('siteProducts');if(!b)return;var t=[].slice.call(b.querySelectorAll('.spt')),w=[].slice.call(b.querySelectorAll('.spw')),n=0,h;function go(k){n=k;t.forEach(function(x,i){x.className='spt'+(i==k?' on':'')});w.forEach(function(x,i){x.hidden=i!=k})}t.forEach(function(x,i){x.onclick=function(){go(i);clearInterval(h);h=setInterval(nx,7000)}});function nx(){go((n+1)%w.length)}h=setInterval(nx,7000)})();";
  return `<div id="siteProducts"><style>${css}</style><b style="font-size:1.05rem">사이트별 추천 상품</b><div class="spb">${tabs}</div>${panes}<p style="margin:10px 0 0;font-size:12px;color:#777">쿠팡 표시가 있는 상품은 쿠팡 파트너스 활동으로 일정액의 수수료를 받을 수 있는 링크입니다. 가격과 재고는 바뀔 수 있으며 사이트마다 상품 5개를 무작위로 보여 줍니다.</p><script>${js}</script></div>`;
}
