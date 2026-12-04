// ---------- 메일 구독 /sub · /sub.js — 작업: 2026-12-04 18:35 ----------
// 작성 일시: 2026-12-04 18:35 — 사이트 8곳 상단에 구독 띠를 띄우고 메일 주소를 D1 subs 표에 모은다.
// 다른 사이트는 <script src="https://usb.kr/sub.js" defer></script> 한 줄만 넣으면 된다.

// 구독을 받을 수 있는 사이트. 여기에 없는 곳에서 온 요청은 거절한다
const SITES = /(^|\.)(usb\.kr|bodcar\.com|vuty\.kr|seareal\.kr|zakgong\.com|scsi\.kr|pemily\.kr|noridong\.com|bbping\.kr)$/;
const EMAIL = /^[^\s@<>"']{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/i;

const JS = `(function(){try{if(localStorage.getItem('sub-hide'))return}catch(e){}
var A='https://usb.kr/sub',d=document,b=d.createElement('div');b.id='subbar';
b.innerHTML='<style>#subbar{position:relative;z-index:50;background:#4f46e5;color:#fff;font:14px/1.4 system-ui,sans-serif}#subbar form{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:center;max-width:960px;margin:0 auto;padding:8px 40px 8px 12px}#subbar b{font-weight:700}#subbar input[type=email]{width:190px;padding:6px 10px;border:0;border-radius:6px;font:inherit}#subbar button{padding:6px 14px;border:0;border-radius:6px;background:#fff;color:#4f46e5;font:inherit;font-weight:700;cursor:pointer}#subbar label{font-size:12px;opacity:.9;display:flex;gap:4px;align-items:center}#subbar .x{position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;color:#fff;padding:4px 8px;font-size:18px}@media(max-width:600px){#subbar form{gap:4px 6px;padding:6px 34px 6px 10px}#subbar b{width:100%;text-align:center;font-size:13px}#subbar input[type=email]{flex:1;min-width:0}#subbar label{width:100%;justify-content:center;font-size:11px}}</style>'+
'<form><b>📩 가격 내려가면 메일로 알려드려요</b><input type="email" name="e" placeholder="메일 주소" required aria-label="메일 주소"><button>구독</button><label><input type="checkbox" name="ok" required> 광고성 정보 수신 동의 (주 1회 이하 · 언제든 해지)</label><button type="button" class="x" aria-label="닫기">×</button></form>';
d.body.insertBefore(b,d.body.firstChild);var f=b.querySelector('form');
function hide(){try{localStorage.setItem('sub-hide','1')}catch(e){}b.remove()}
b.querySelector('.x').onclick=hide;
f.onsubmit=function(ev){ev.preventDefault();var t=f.querySelector('button');t.disabled=true;
fetch(A,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({e:f.e.value,ok:f.ok.checked,page:location.pathname})}).then(function(r){return r.json()}).then(function(j){f.innerHTML='<b>'+(j.ok?'✓ 구독되었습니다. 고맙습니다':'다시 시도해 주세요')+'</b>';if(j.ok)setTimeout(hide,2500);else t.disabled=false}).catch(function(){t.disabled=false})}})();`;

const ensure = (db) => db.prepare('CREATE TABLE IF NOT EXISTS subs(email TEXT, site TEXT, page TEXT, t INTEGER, PRIMARY KEY(email, site))').run();

export async function subRoute(request, url, env) {
  if (url.pathname === '/sub.js') return new Response(JS, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  let site = '';
  try { site = new URL(request.headers.get('origin') ?? '').hostname.replace(/^www\./, ''); } catch {}
  const cors = SITES.test(site) ? { 'access-control-allow-origin': `https://${request.headers.get('origin').split('//')[1]}`, 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST' || !cors['access-control-allow-origin']) return new Response('Forbidden', { status: 403 });
  const j = await request.json().catch(() => ({}));
  const email = String(j.e ?? '').trim().toLowerCase();
  // shortcut: Origin 은 위조할 수 있어 남의 주소도 들어올 수 있다. 실제 발송 전에 확인 메일(더블 옵트인)을 꼭 붙인다
  if (!EMAIL.test(email) || j.ok !== true) return Response.json({ ok: false }, { status: 400, headers: cors });
  await ensure(env.DB);
  // 같은 사이트에 같은 주소는 한 번만 남는다. 동의 시각은 t 다
  await env.DB.prepare('INSERT OR IGNORE INTO subs(email,site,page,t) VALUES(?,?,?,?)').bind(email, site, String(j.page ?? '').slice(0, 200), Date.now()).run();
  return Response.json({ ok: true }, { headers: cors });
}

// 관리자: 사이트별 구독자 수와 최근 50명
export async function subsAdmin(env) {
  await ensure(env.DB);
  const [by, last] = await Promise.all([
    env.DB.prepare('SELECT site, COUNT(*) n FROM subs GROUP BY site ORDER BY n DESC').all(),
    env.DB.prepare('SELECT email, site, page, t FROM subs ORDER BY t DESC LIMIT 50').all(),
  ]);
  return Response.json({ bySite: by.results ?? [], recent: last.results ?? [] }, { headers: { 'cache-control': 'no-store' } });
}
