// scsi.kr 첫 화면의 블로그 모음(petpy zeroworker blog military 탭)을 각 블로그의 최신 글로 채운다
// 복사해 둔 화면에는 복사 시점의 글 8개씩이 박혀 있어서 새 글이 안 보였다. 피드를 읽을 수 없으면 복사본을 그대로 둔다
const HOSTS = ['petpy', 'zeroworker', 'blog', 'military'];
const PER = 8;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unent = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const tag = (b, n) => { const m = new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`).exec(b); return m ? m[1] : ''; };

function parse(xml) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/g) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/g) || [];
  const out = [];
  for (const b of blocks) {
    const title = unent(tag(b, 'title')).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    let link = unent(tag(b, 'link')).trim();
    if (!link) { const m = /<link[^>]*rel=['"]alternate['"][^>]*href=['"]([^'"]+)['"]/.exec(b) || /<link[^>]*href=['"]([^'"]+)['"][^>]*rel=['"]alternate['"]/.exec(b); link = m ? m[1] : ''; }
    let img = (/<media:thumbnail[^>]*url=['"]([^'"]+)['"]/.exec(b) || /<enclosure[^>]*url=['"]([^'"]+)['"]/.exec(b) || [])[1] || '';
    if (!img) { const body = unent(tag(b, 'description') || tag(b, 'content') || tag(b, 'content:encoded')); const m = /<img[^>]*src=["']([^"']+)["']/.exec(body); if (m) img = m[1]; }
    // 목록에는 옛 화면처럼 글 본문의 앞부분(120자)을 보여 준다 (본문이 없으면 제목)
    const raw = unent(tag(b, 'description') || tag(b, 'content') || tag(b, 'content:encoded'));
    const text = unent(raw.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
    const snippet = text.length > 120 ? text.slice(0, 120) : text;
    if ((snippet || title) && /^https?:\/\//.test(link)) out.push({ title: snippet || title, link, img: unent(img) });
    if (out.length >= PER) break;
  }
  return out;
}

async function feed(host, ctx) {
  const key = new Request(`https://feeds.local/${host}?v=2`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit.json();
  for (const path of ['/feeds/posts/default?alt=rss&max-results=' + PER, '/rss.xml', '/feed.xml']) {
    try {
      const r = await fetch(`https://${host}.scsi.kr${path}`, { headers: { 'user-agent': 'scsi-home/1.0' }, cf: { cacheTtl: 600 } });
      if (!r.ok) continue;
      const items = parse(await r.text());
      if (items.length) { const res = new Response(JSON.stringify(items), { headers: { 'cache-control': 'public,max-age=1800', 'content-type': 'application/json' } }); ctx && ctx.waitUntil ? ctx.waitUntil(cache.put(key, res.clone())) : await cache.put(key, res.clone()); return items; }
    } catch (e) {}
  }
  return null;
}

const pane = (items, on) => `<div class="${on ? 'on' : ''}"><div class="rssWrap">${items.map(x => `<a class="rssItem" href="${esc(x.link)}" target="_blank"><div class="rssThumb">${x.img ? `<img src="${esc(x.img)}" loading="lazy">` : ''}</div><div class="rssTitle">${esc(x.title)}</div></a>`).join('')}</div></div>`;

// 복사본의 탭 안쪽 4칸 중 읽어 온 블로그만 새 글로 바꾼다
export async function refreshBlogTabs(html, ctx) {
  const i = html.indexOf('<div id="cntrss4c0878">');
  if (i < 0) return html;
  const j = html.indexOf('<script>', i);
  if (j < 0) return html;
  const old = html.slice(i, j);
  const panes = old.split(/(?=<div class="(?:on|)"><div class="rssWrap">)/).filter(x => x.startsWith('<div class='));
  if (panes.length !== HOSTS.length) return html;
  const lists = await Promise.all(HOSTS.map(h => feed(h, ctx)));
  if (!lists.some(Boolean)) return html;
  const next = HOSTS.map((h, n) => lists[n] ? pane(lists[n], n === 0) : panes[n]).join('');
  return html.slice(0, i) + '<div id="cntrss4c0878">\n' + next + '\n</div>\n\n' + html.slice(j);
}
