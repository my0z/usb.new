/**
 * vutykr 쇼핑 사이트들이 네이버 웹 검색에서 몇 위인지 매주 잰다. 결과는 각 사이트 KV 'rank' 에 쌓이고 사이트의 /0 통계에 뜬다.
 * 검색어는 사이트의 분야 이름에 "추천" 과 "가격 비교" 를 붙인 것이다. 네이버 검색 API 상위 100개 안에 우리 주소가 있으면 순위를 적는다 (없으면 0).
 * .env: NAVER_CLIENT_ID · NAVER_CLIENT_SECRET (하루 2만5천 건 무료 · 이 스크립트는 한 주에 300건쯤 쓴다)
 * 사용법: node generator/rank.js [--site moban] [--dry-run]
 */
import { loadEnv } from './lib/env.js';

loadEnv();
const API = 'https://api.cloudflare.com/client/v4';
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const args = process.argv.slice(2), only = args.includes('--site') ? args[args.indexOf('--site') + 1] : '', dry = args.includes('--dry-run');
const SITES = [
  ['vuty', 'vuty.kr', 'vutykr-data'], ['bodcar', 'bodcar.com', 'bodcar-data'], ['seareal', 'seareal.kr', 'seareal-data'],
  ['zakgong', 'zakgong.com', 'vutykr-data-zakgong'], ['pemily', 'pemily.kr', 'vutykr-data-pemily'], ['bebepong', 'bbping.kr', 'vutykr-data-bebepong'],
  ['noridong', 'noridong.com', 'vutykr-data-noridong'], ['moban', 'moban.kr', 'vutykr-data-moban'],
  ['mogun', 'mogun.kr', 'vutykr-data-mogun'], ['mohyo', 'mohh.kr', 'vutykr-data-mohyo'], ['mohon', 'zonsal.com', 'vutykr-data-mohon'], ['honsu', 'honsu.zakgong.com', 'vutykr-data-honsu']
];
const H = { Authorization: `Bearer ${TOKEN}` };
const kvBase = id => `${API}/accounts/${ACC}/storage/kv/namespaces/${id}`;
const kvGet = async (id, k) => { const r = await fetch(`${kvBase(id)}/values/${k}`, { headers: H }); return r.ok ? r.text() : null; };
const kvPut = async (id, k, v) => { const r = await fetch(`${kvBase(id)}/values/${k}`, { method: 'PUT', headers: { ...H, 'content-type': 'text/plain; charset=utf-8' }, body: v }); if (!r.ok) throw new Error(`KV PUT ${r.status}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function top100(q) {
  const r = await fetch(`https://openapi.naver.com/v1/search/webkr.json?query=${encodeURIComponent(q)}&display=100&start=1`, { headers: { 'X-Naver-Client-Id': process.env.NAVER_CLIENT_ID, 'X-Naver-Client-Secret': process.env.NAVER_CLIENT_SECRET }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`네이버 ${r.status}`);
  return (await r.json()).items || [];
}

(async () => {
  if (!process.env.NAVER_CLIENT_ID || !process.env.NAVER_CLIENT_SECRET) return console.log('NAVER_CLIENT_ID 와 NAVER_CLIENT_SECRET 이 없어 건너뜀');
  const ns = Object.fromEntries(((await (await fetch(`${API}/accounts/${ACC}/storage/kv/namespaces?per_page=100`, { headers: H })).json()).result || []).map(x => [x.title, x.id]));
  const date = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  for (const [id, host, kv] of SITES) {
    if (only && id !== only) continue;
    const n = ns[kv]; if (!n) continue;
    try {
      const d = JSON.parse((await kvGet(n, 'products')) || 'null');
      const cats = ((d && d.categories) || []).filter(c => c !== '전체');
      const qs = [...cats.flatMap(c => [`${c} 추천`, `${c} 가격 비교`])].slice(0, 36);
      const rows = [];
      for (const q of qs) {
        let pos = 0, url = '';
        try { const it = await top100(q); const i = it.findIndex(x => { try { const h = new URL(x.link).hostname; return h === host || h.endsWith('.' + host); } catch { return false; } }); if (i >= 0) { pos = i + 1; url = it[i].link; } } catch (e) { console.warn(id, q, e.message); }
        rows.push({ q, pos, url });
        await sleep(150);
      }
      const hist = JSON.parse((await kvGet(n, 'rank')) || '[]').filter(x => x.date !== date);
      const snap = { date, rows };
      console.log(id, '검색어', rows.length, '순위권', rows.filter(r => r.pos).length);
      if (!dry) await kvPut(n, 'rank', JSON.stringify([snap, ...hist].slice(0, 12)));
    } catch (e) { console.warn(id, '실패', e.message); }
  }
})();
