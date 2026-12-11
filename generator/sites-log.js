/**
 * vutykr 쇼핑 사이트들의 "가격 소식" 글을 매일 1건씩 올린다. 사이트마다 KV 'logs' 에 쓰면 각 사이트의 /log 가 읽어 보여 준다.
 * 사실은 코드가 사이트의 상품 목록에서 계산해 모델에 넘기고 모델은 문단만 쓴다. 글에 나온 숫자가 계산한 사실에 없으면 모델 글을 버리고 정해진 문장으로 대신한다.
 * 쿠팡 API 는 부르지 않는다 (시간당 10회 제한은 워커가 쓴다).
 * 사용법: node generator/sites-log.js [--site moban] [--dry-run] [--force]
 */
import { loadEnv } from './lib/env.js';
import { generateJson, parseJsonLoose } from './lib/llm.js';

loadEnv();
const API = 'https://api.cloudflare.com/client/v4';
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const args = process.argv.slice(2), only = args.includes('--site') ? args[args.indexOf('--site') + 1] : '', dry = args.includes('--dry-run'), force = args.includes('--force');

// id, 대표 주소, KV 이름 (finds 는 닫혀 있어 뺀다)
const SITES = [
  ['vuty', 'vuty.kr', 'vutykr-data'], ['bodcar', 'bodcar.com', 'bodcar-data'], ['seareal', 'seareal.kr', 'seareal-data'],
  ['zakgong', 'zakgong.com', 'vutykr-data-zakgong'], ['pemily', 'pemily.kr', 'vutykr-data-pemily'], ['bebepong', 'bbping.kr', 'vutykr-data-bebepong'],
  ['noridong', 'noridong.com', 'vutykr-data-noridong'], ['moban', 'moban.kr', 'vutykr-data-moban'],
  ['mogun', 'mogun.kr', 'vutykr-data-mogun'], ['mohyo', 'mohh.kr', 'vutykr-data-mohyo'], ['mohon', 'zonsal.com', 'vutykr-data-mohon'], ['honsu', 'honsu.zakgong.com', 'vutykr-data-honsu']
];

const H = { Authorization: `Bearer ${TOKEN}` };
const kvBase = id => `${API}/accounts/${ACC}/storage/kv/namespaces/${id}`;
const kvGet = async (id, k) => { const r = await fetch(`${kvBase(id)}/values/${k}`, { headers: H, signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`KV GET ${k} ${r.status}`); return r.text(); };
const kvPut = async (id, k, v) => { const r = await fetch(`${kvBase(id)}/values/${k}`, { method: 'PUT', headers: { ...H, 'content-type': 'text/plain; charset=utf-8' }, body: v, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`KV PUT ${k} ${r.status}`); };

const kst = () => new Date(Date.now() + 9 * 3600e3);
const today = () => kst().toISOString().slice(0, 10);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 한국어 문장에 쉼표를 쓰지 않는다. 가격도 쉼표 없이 만원 단위로 적는다
const nocomma = s => String(s).replace(/,\s*/g, ' ').replace(/ {2,}/g, ' ');
const price = n => n < 10000 ? `${n}원` : `${Math.round(n / 1000) / 10}만원`.replace('.0만', '만');
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const TYPES = ['rank', 'band', 'high', 'rocket'];
function plan(list, cats, logs) {
  const recent = logs.slice(0, 14).map(l => l.key);
  const opts = [];
  for (const c of cats) {
    const L = list.filter(p => p.category === c && p.price);
    if (L.length < 6) continue;
    if (L.filter(p => p.price >= 100000).length >= 3) opts.push([c, 'high', 3]);
    if (L.filter(p => p.rocket === 1).length >= 4 && L.length >= 8) opts.push([c, 'rocket', 2]);
    opts.push([c, 'rank', 2], [c, 'band', 1]);
  }
  return opts.filter(([c, t]) => !recent.includes(c + ':' + t)).sort((a, b) => b[2] - a[2] || Math.random() - .5)[0];
}

// 사실만 계산한다
function facts(list, c, type) {
  const L = list.filter(p => p.category === c && p.price);
  const pick = type === 'high' ? L.filter(p => p.price >= 100000).sort((a, b) => b.price - a.price)
    : type === 'rocket' ? L.filter(p => p.rocket === 1) : L;
  const top = pick.slice(0, 5);
  return { cat: c, type, count: L.length, min: Math.min(...L.map(p => p.price)), max: Math.max(...L.map(p => p.price)), median: med(L.map(p => p.price)), rocketN: L.filter(p => p.rocket === 1).length, top: top.map(p => ({ name: p.name.slice(0, 40), price: p.price, rocket: p.rocket === 1 })), ids: top.map(p => p.id) };
}
const TITLE = { rank: '인기 상품 가격 비교', band: '가격대별 한눈에 보기', high: '10만원 이상 프리미엄 비교', rocket: '로켓배송 가격 비교' };

const SYSTEM = `당신은 한국 쇼핑 사이트의 에디터다. 주어진 사실만 써서 짧은 가격 소식 글의 문단을 쓴다.
규칙:
- JSON 하나만 출력한다. 형식: {"intro":"2문장","sections":[{"h":"소제목","p":"2~3문장"},{"h":"소제목","p":"2~3문장"}],"outro":"1~2문장"}
- 경어체로 쓴다. 쉼표를 쓰지 않는다. 느낌표와 이모지와 과장 표현을 쓰지 않는다.
- 숫자는 주어진 사실에 있는 값만 쓴다. 없는 기능이나 효능이나 후기를 지어내지 않는다.
- 상품명은 사실에 적힌 이름을 그대로 쓴다. 사라고 강요하지 않는다.`;

const NUM = /\d[\d.]*/g;
function validate(g, f) {
  const allowed = new Set([f.count, f.rocketN, f.min, f.max, f.median, ...f.top.map(p => p.price)].flatMap(n => [String(n), price(n), String(Math.round(n / 1000) / 10), String(Math.round(n / 10000))]));
  for (const t of f.top) for (const m of t.name.match(NUM) || []) allowed.add(m);
  const txt = JSON.stringify(g);
  if (!g || !g.intro || !Array.isArray(g.sections) || g.sections.length < 2) return false;
  if (txt.length < 250) return false;
  const bad = (txt.match(NUM) || []).map(x => x.replace(/\.$/, '')).filter(x => !(/^\d{1,2}$/.test(x) && Number(x) <= 10) && !allowed.has(x) && !allowed.has(x.replace(/^0+/, ''))); // 한두 자리 작은 수(둘 셋 같은 세는 말)는 허용
  if (bad.length) console.warn('사실에 없는 숫자:', bad.slice(0, 8).join(' '));
  return bad.length === 0;
}

function fallback(f) {
  const n = f.top[0];
  return {
    intro: `${f.cat} 분야에서 쿠팡 인기 기준으로 모은 상품 ${f.count}개를 가격 중심으로 다시 정리했습니다.`,
    sections: [
      { h: '가격 분포', p: `가장 낮은 가격은 ${price(f.min)}이고 가장 높은 가격은 ${price(f.max)}입니다. 중간 가격은 ${price(f.median)}입니다.` },
      { h: '눈에 띄는 상품', p: `${n ? `${n.name} 상품은 ${price(n.price)}에 올라와 있습니다.` : ''} 로켓배송 상품은 ${f.rocketN}개입니다.` }
    ],
    outro: '가격과 재고는 쿠팡에서 수시로 바뀌니 구매 전에 한 번 더 확인해 주세요.'
  };
}

async function write(f) {
  try {
    const out = await generateJson(SYSTEM, `분야 ${f.cat} · 글 종류 ${TITLE[f.type]}\n사실: ${JSON.stringify(f)}`);
    const g = parseJsonLoose(out.text);
    if (validate(g, f)) return { g, by: out.model };
    console.warn('검증 실패 → 정해진 문장으로 대신한다');
  } catch (e) { console.warn('모델 실패:', String(e.message).slice(0, 160)); }
  return { g: fallback(f), by: 'template' };
}

const list2html = f => `<ul>${f.top.map(p => `<li><strong>${esc(nocomma(p.name))}</strong> ${price(p.price)}${p.rocket ? ' 로켓배송' : ''}</li>`).join('')}</ul>`;

async function run(id, host, kvName, nsMap) {
  const ns = nsMap[kvName];
  if (!ns) return console.warn(id, 'KV 를 못 찾음');
  const logs = JSON.parse((await kvGet(ns, 'logs')) || '[]');
  if (!force && logs[0] && String(logs[0].date).slice(0, 10) === today()) return console.log(id, '오늘 글 있음');
  const d = JSON.parse((await kvGet(ns, 'products')) || 'null');
  const list = (d && d.products) || [];
  if (list.length < 20) return console.log(id, '상품이 모자라 건너뜀', list.length);
  const cats = (d.categories || []).filter(c => c !== '전체');
  const pl = plan(list, cats, logs);
  if (!pl) return console.log(id, '고를 주제 없음');
  const [c, type] = pl;
  const f = facts(list, c, type);
  const { g, by } = await write(f);
  const md = `${kst().getUTCMonth() + 1}월 ${kst().getUTCDate()}일`;
  const title = nocomma(`${c} ${TITLE[type]} ${md}`);
  const body = `<p>${esc(nocomma(g.intro))}</p>` + g.sections.map(s => `<h2>${esc(nocomma(s.h))}</h2><p>${esc(nocomma(s.p))}</p>`).join('') + `<h2>${esc(c)} 상품 ${f.top.length}개</h2>${list2html(f)}` + (g.outro ? `<p>${esc(nocomma(g.outro))}</p>` : '');
  const entry = { slug: `${today()}-${Buffer.from(c).toString('hex').slice(0, 8)}-${type}`, key: `${c}:${type}`, date: today(), title, desc: nocomma(g.intro).slice(0, 140), body, ids: f.ids, by };
  console.log(id, title, by);
  if (dry) return console.log(JSON.stringify(entry, null, 1).slice(0, 1500));
  await kvPut(ns, 'logs', JSON.stringify([entry, ...logs.filter(l => l.slug !== entry.slug)].slice(0, 60))); // 같은 날 다시 쓰면 바꿔 넣는다
}

(async () => {
  if (!ACC || !TOKEN) throw new Error('CLOUDFLARE_ACCOUNT_ID 와 CLOUDFLARE_API_TOKEN 이 필요하다');
  const r = await fetch(`${API}/accounts/${ACC}/storage/kv/namespaces?per_page=100`, { headers: H });
  const nsMap = Object.fromEntries(((await r.json()).result || []).map(x => [x.title, x.id]));
  // 한 번에 한 사이트만 돈다 (모델이 느려서). 오늘 글이 없는 첫 사이트를 고른다
  for (const [id, host, kv] of SITES) {
    if (only && id !== only) continue;
    try {
      const before = Date.now();
      await run(id, host, kv, nsMap);
      if (!only && !dry && Date.now() - before > 2000) break; // 글을 썼다면 이번 회차는 여기까지
    } catch (e) { console.warn(id, '실패', e.message); }
  }
})();
