// ---------- 메일 구독 /sub · /sub.js — 작업: 2026-12-04 18:35 ----------
// 작성 일시: 2026-12-04 18:35 — 사이트 8곳 상단에 구독 띠를 띄우고 메일 주소를 D1 subs 표에 모은다.
// 다른 사이트는 <script src="https://usb.kr/sub.js" defer></script> 한 줄만 넣으면 된다.

// 구독을 받을 수 있는 사이트. 여기에 없는 곳에서 온 요청은 거절한다
const SITES = /(^|\.)(usb\.kr|bodcar\.com|vuty\.kr|seareal\.kr|zakgong\.com|scsi\.kr|pemily\.kr|noridong\.com|bbping\.kr|moban\.kr|mogun\.kr|mohh\.kr)$/;
const EMAIL = /^[^\s@<>"']{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/i;

const JS = `(function(){try{if(Date.now()-Number(localStorage.getItem('sub-hide')||0)<43200000)return}catch(e){}
var A='https://usb.kr/sub',d=document,b=d.createElement('div');b.id='subbar';
b.innerHTML='<style>#subbar{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;box-shadow:0 -4px 16px rgba(0,0,0,.25);background:#4f46e5;color:#fff;font:14px/1.4 system-ui,sans-serif}#subbar form{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:center;max-width:960px;margin:0 auto;padding:8px 40px 8px 12px}#subbar b{font-weight:700}#subbar input[type=email]{width:190px;padding:6px 10px;border:0;border-radius:6px;font:inherit}#subbar button{padding:6px 14px;border:0;border-radius:6px;background:#fff;color:#4f46e5;font:inherit;font-weight:700;cursor:pointer}#subbar label{font-size:12px;opacity:.9;display:flex;gap:4px;align-items:center}#subbar .x{position:absolute;right:8px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,.25);color:#fff;width:28px;height:28px;padding:0;border-radius:50%;font-size:18px;line-height:1}@media(max-width:600px){#subbar form{gap:4px 6px;padding:6px 34px 6px 10px}#subbar b{width:100%;text-align:center;font-size:13px}#subbar input[type=email]{flex:1;min-width:0}#subbar label{width:100%;justify-content:center;font-size:11px}}</style>'+
'<form><b>📩 가격 내려가면 메일로 알려드려요</b><input type="email" name="e" placeholder="메일 주소" required aria-label="메일 주소"><button>구독</button><label><input type="checkbox" name="ok" required> 광고성 정보 수신 동의 (주 1회 이하 · 언제든 해지)</label><button type="button" class="x" aria-label="닫기">×</button></form>';
d.body.appendChild(b);var pb=d.body.style.paddingBottom;d.body.style.paddingBottom=b.offsetHeight+'px';addEventListener('resize',function(){if(b.isConnected)d.body.style.paddingBottom=b.offsetHeight+'px'});var f=b.querySelector('form');
function hide(){try{localStorage.setItem('sub-hide',String(Date.now()))}catch(e){}b.remove();d.body.style.paddingBottom=pb}
b.querySelector('.x').onclick=hide;
function msg(m){var n=f.querySelector('.m');if(!n){n=d.createElement('b');n.className='m';f.appendChild(n)}n.textContent=m;clearTimeout(msg.t);msg.t=setTimeout(function(){n.remove()},3000)}
f.onsubmit=function(ev){ev.preventDefault();var t=f.querySelector('button');t.disabled=true;
fetch(A,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({e:f.e.value,ok:f.ok.checked,page:location.pathname})}).then(function(r){return r.json()}).then(function(j){if(j.ok){f.innerHTML=j.already?'<b>이미 구독 확정된 주소입니다</b>':'<b>✓ 확인 메일을 보냈습니다. 메일의 확인 링크를 눌러야 구독이 확정됩니다</b>';setTimeout(hide,6000)}else{t.disabled=false;msg('다시 시도해 주세요')}}).catch(function(){t.disabled=false;msg('다시 시도해 주세요')})}})();`;

let ready = false;
const ensure = async (db) => {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS subs(email TEXT, site TEXT, page TEXT, t INTEGER, tok TEXT, ok INTEGER DEFAULT 0, unsub INTEGER DEFAULT 0, PRIMARY KEY(email, site))').run();
  for (const c of ['tok TEXT', 'ok INTEGER DEFAULT 0', 'unsub INTEGER DEFAULT 0', 'last INTEGER DEFAULT 0']) await db.prepare('ALTER TABLE subs ADD COLUMN ' + c).run().catch(() => {}); // 이미 있으면 넘어간다
  ready = true;
};
// 확인 메일을 보낼 수 있는 도메인 (Cloudflare Email Service 에 올린 것). 그 밖의 사이트는 usb.kr 로 보낸다
const FROMS = ['usb.kr', 'bodcar.com', 'vuty.kr', 'seareal.kr', 'zakgong.com', 'scsi.kr', 'pemily.kr'];
const H = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const wonF = (n) => Number(n).toLocaleString('ko-KR') + '원';
// 가운데 정렬 메일 틀. 맨 위에 추천 상품 썸네일과 링크를 넣는다
const look = (th) => { const C = { p1: '#6d28d9', p2: '#db2777', soft: '#faf5ff', ink: '#1f1147', bg: '#ede9fe', ...(th ?? {}) }; return { C, G: `background:${C.p1};background-image:linear-gradient(135deg,${C.p1} 0%,${C.p2} 100%)`, P1: C.p1, PB: C.bg }; };
function mailHtml(name, host, picks, bodyHtml, th) {
  const { C, G } = look(th);
  const cards = (picks ?? []).map((p) => `<td style="padding:6px;text-align:center;vertical-align:top;width:${Math.floor(100 / picks.length)}%"><a href="${H(p.url)}" style="text-decoration:none;color:${C.ink};display:block;background:#fff;border-radius:16px;padding:8px;box-shadow:0 6px 16px rgba(0,0,0,.12)"><img src="${H(p.image)}" width="150" alt="${H(p.name)}" style="width:100%;max-width:150px;height:150px;object-fit:cover;border-radius:12px;display:block;margin:0 auto"><span style="font-size:12.5px;line-height:1.4;display:block;margin:8px 2px 4px;height:35px;overflow:hidden">${H(p.name)}</span>${p.price ? `<b style="font-size:15px;color:${C.p1}">${wonF(p.price)}</b>` : ''}<span style="display:block;margin-top:6px;font-size:12px;font-weight:800;color:#fff;${G};border-radius:999px;padding:5px 0">보러가기 →</span></a></td>`).join('');
  const top = cards ? `<div style="background:${C.soft};border-radius:18px;padding:14px 8px;margin:0 0 22px"><p style="margin:0 0 10px;font-size:14px;font-weight:800;color:${C.p1};letter-spacing:.02em">🔥 오늘의 추천 상품</p><table role="presentation" align="center" style="margin:0 auto;border-collapse:collapse;width:100%"><tr>${cards}</tr></table></div>` : '';
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:${C.bg}"><div style="max-width:580px;margin:0 auto;padding:20px 12px;text-align:center;font:15px/1.7 system-ui,'Malgun Gothic',sans-serif;color:${C.ink}"><div style="${G};border-radius:24px 24px 0 0;padding:30px 18px 26px"><a href="https://${H(host)}" style="font-size:26px;font-weight:900;color:#fff;text-decoration:none;letter-spacing:-.02em">${H(name)}</a><div style="margin-top:6px;font-size:13px;color:#fff;opacity:.9;letter-spacing:.08em">✨ 가격 소식 ✨</div></div><div style="background:#fff;border-radius:0 0 24px 24px;padding:24px 16px 26px;box-shadow:0 10px 30px rgba(0,0,0,.1)">${top}${bodyHtml}</div><p style="font-size:12px;color:#777;margin:16px 0 0">${H(host)} · 쿠팡 파트너스 활동의 일환으로 수수료를 받을 수 있습니다</p></div></body></html>`;
}
async function picksOf(site) {
  try { const r = await fetch(`https://${site}/api/drops`, { signal: AbortSignal.timeout(8000) }); if (r.ok) { const j = await r.json(); return { picks: j.picks ?? [], name: j.name ?? site, theme: j.theme }; } } catch { /* 추천 없이 보낸다 */ }
  return { picks: [], name: site, theme: null };
}
const page = (t, body, go) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t}</title><body style="font:16px/1.7 system-ui,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;text-align:center"><h1 style="font-size:22px">${t}</h1><p>${body}</p>${go ? `<p style="color:#777;font-size:14px"><span id="n">5</span>초 후 <a href="https://${go}/">${go}</a> 로 이동합니다.</p><script>var n=5,e=document.getElementById('n'),t=setInterval(function(){n--;e.textContent=n;if(n<=0){clearInterval(t);location.href='https://${go}/'}},1000)</script>` : ''}</p>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
// 사이트 자기 도메인으로 보낸다. 그 도메인이 아직 메일 서비스에 등록되지 않아 실패하면 usb.kr 로 다시 보낸다
async function sendAs(env, site, name, msg) {
  try { return await env.EMAIL.send({ from: { email: `no-reply@${site}`, name }, ...msg }); } catch (e) {
    if (site === 'usb.kr') throw e;
    return await env.EMAIL.send({ from: { email: 'no-reply@usb.kr', name }, ...msg });
  }
}
async function sendConfirm(env, email, site, tok) {
  const dom = FROMS.find((d) => site === d || site.endsWith('.' + d)) ?? 'usb.kr';
  const lh = SITES.test(site) ? site : 'usb.kr'; // 링크도 사이트 자기 주소로
  const link = `https://${lh}/sub/confirm?t=${tok}`, off = `https://${lh}/sub/unsub?t=${tok}`;
  const { picks, name, theme } = lh === 'usb.kr' ? { picks: [], name: site, theme: null } : await picksOf(site);
  const { G } = look(theme);
  const text = `${site} 에서 가격 소식 메일 구독 신청을 받았습니다.\n\n본인이 신청했다면 아래 링크를 눌러 확인해 주세요. 확인하기 전에는 광고성 메일을 보내지 않습니다.\n${link}\n\n신청한 적이 없다면 이 메일을 무시하세요. 아무 일도 일어나지 않습니다.\n수신을 원하지 않으면 ${off} 에서 바로 거부할 수 있습니다.`;
  const body = `<p>${H(site)} 에서 가격 소식 메일 구독 신청을 받았습니다.</p><p>본인이 신청했다면 아래 버튼을 눌러 확인해 주세요.<br>확인하기 전에는 광고성 메일을 보내지 않습니다.</p><p style="margin:22px 0"><a href="${link}" style="${G};color:#fff;padding:14px 34px;border-radius:999px;text-decoration:none;font-weight:800;font-size:16px;display:inline-block">구독 확인하기</a></p><p style="font-size:13px;color:#888">신청한 적이 없다면 이 메일을 무시하세요. 아무 일도 일어나지 않습니다.<br>수신을 원하지 않으면 <a href="${off}" style="color:#888">여기</a>에서 바로 거부할 수 있습니다.</p>`;
  await sendAs(env, site, '구독확인', { to: email, subject: `[${site}] 구독 확인을 부탁드립니다`, text, html: mailHtml(name, site, picks, body, theme) });
}

export async function subRoute(request, url, env) {
  if (url.pathname === '/sub/confirm' || url.pathname === '/sub/unsub') {
    const tok = (url.searchParams.get('t') ?? '').slice(0, 64);
    if (!/^[0-9a-f-]{36}$/.test(tok)) return page('잘못된 링크입니다', '메일의 링크를 다시 눌러 주세요.');
    await ensure(env.DB);
    const on = url.pathname === '/sub/confirm';
    const row = await env.DB.prepare('SELECT site FROM subs WHERE tok=?').bind(tok).first().catch(() => null);
    const go = row && SITES.test(row.site) ? row.site : '';
    const r = await (on ? env.DB.prepare('UPDATE subs SET ok=1, unsub=0 WHERE tok=? AND unsub=0') : env.DB.prepare('UPDATE subs SET unsub=1, ok=0 WHERE tok=?')).bind(tok).run();
    if (!r.meta?.changes) return page('처리할 구독이 없습니다', on ? '이미 수신을 거부했거나 없는 신청입니다.' : '이미 처리되었거나 없는 신청입니다.', go);
    return page(on ? '구독이 확정되었습니다' : '수신을 거부했습니다', on ? '고맙습니다. 가격 소식을 주 1회 이하로 보내 드립니다. 언제든 메일 안의 링크로 거부할 수 있습니다.' : '앞으로 광고성 메일을 보내지 않습니다.', go);
  }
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
  const tok = crypto.randomUUID();
  const ins = await env.DB.prepare('INSERT OR IGNORE INTO subs(email,site,page,t,tok,ok,unsub) VALUES(?,?,?,?,?,0,0)').bind(email, site, String(j.page ?? '').slice(0, 200), Date.now(), tok).run();
  // 새로 들어온 주소에만 확인 메일을 보낸다 (더블 옵트인: 받은 사람이 링크를 눌러야 ok=1)
  let already = false;
  if (ins.meta?.changes) {
    if (!env.EMAIL) return Response.json({ ok: false }, { status: 503, headers: cors });
    try { await sendConfirm(env, email, site, tok); } catch (e) {
      await env.DB.prepare('DELETE FROM subs WHERE email=? AND site=? AND tok=?').bind(email, site, tok).run().catch(() => {});
      return Response.json({ ok: false }, { status: 502, headers: cors });
    }
  }
  else { // 이미 신청한 주소: 아직 확정 전이거나 거부했던 경우에는 확인 메일을 다시 보낸다 (1분에 한 번)
    const row = await env.DB.prepare('SELECT tok, ok, unsub, t FROM subs WHERE email=? AND site=?').bind(email, site).first().catch(() => null);
    if (row && row.ok && !row.unsub) already = true;
    else if (row && Date.now() - row.t > 60000 && env.EMAIL) {
      const nt = row.unsub ? crypto.randomUUID() : row.tok;
      await env.DB.prepare('UPDATE subs SET tok=?, unsub=0, ok=0, t=? WHERE email=? AND site=?').bind(nt, Date.now(), email, site).run().catch(() => {});
      try { await sendConfirm(env, email, site, nt); } catch { return Response.json({ ok: false }, { status: 502, headers: cors }); }
    }
  }
  return Response.json({ ok: true, already }, { headers: cors });
}

// 관리자: 사이트별 구독자 수와 최근 50명
export async function subsAdmin(env) {
  await ensure(env.DB);
  const [by, last] = await Promise.all([
    env.DB.prepare('SELECT site, SUM(ok=1 AND unsub=0) confirmed, SUM(ok=0 AND unsub=0) pending, SUM(unsub=1) unsub FROM subs GROUP BY site ORDER BY confirmed DESC').all(),
    env.DB.prepare('SELECT email, site, page, t, ok, unsub FROM subs ORDER BY t DESC LIMIT 50').all(),
  ]);
  return Response.json({ bySite: by.results ?? [], recent: last.results ?? [] }, { headers: { 'cache-control': 'no-store' } });
}

// ---------- 가격 내림 소식 메일 (매일 한 번 돈다 · 한 사람에게 7일에 한 번까지) ----------
// 확인(더블 옵트인)을 마치고 거부하지 않은 구독자에게만 보낸다. 그 사이트에서 오늘 내린 상품이 3개 이상일 때만 보낸다.
const WEEK = 7 * 86400e3, MAX_PER_RUN = 80, MIN_DROPS = 3;
const won = (n) => (n >= 10000 ? `${Math.round(n / 1000) / 10}만원`.replace('.0만', '만') : `${n}원`);
export async function sendDigest(env, { dry = false } = {}) {
  await ensure(env.DB);
  const due = (await env.DB.prepare('SELECT email, site, tok FROM subs WHERE ok=1 AND unsub=0 AND tok IS NOT NULL AND last < ? ORDER BY last LIMIT 400').bind(Date.now() - WEEK).all()).results ?? [];
  const bySite = new Map();
  for (const r of due) bySite.set(r.site, [...(bySite.get(r.site) ?? []), r]);
  const log = []; let sent = 0;
  for (const [site, subs] of bySite) {
    let info = null;
    try { const r = await fetch(`https://${site}/api/drops`, { signal: AbortSignal.timeout(15000) }); if (r.ok) info = await r.json(); } catch { /* 다음 사이트로 */ }
    const drops = (info?.drops ?? []).filter((d) => d.pct >= 5);
    if (drops.length < MIN_DROPS) { log.push(`${site} 내린 상품 ${drops.length}개라 건너뜀 (대기 ${subs.length}명)`); continue; }
    const dom = FROMS.find((d) => site === d || site.endsWith('.' + d)) ?? 'usb.kr';
    for (const u of subs) {
      if (sent >= MAX_PER_RUN) { log.push('한 번에 보낼 수 있는 수를 넘어 나머지는 다음 회차로'); return log; }
      const off = `https://${SITES.test(site) ? site : 'usb.kr'}/sub/unsub?t=${u.tok}`;
      const lines = drops.map((d) => `- ${d.name}\n  ${won(d.old)} → ${won(d.cur)} (${d.pct}% 내림)${d.rocket ? ' 로켓배송' : ''}\n  ${d.url}`).join('\n\n');
      const text = `${info.name} 에서 최근 가격이 내린 상품을 알려 드립니다.\n\n${lines}\n\n이 사이트가 기록한 가격 기준이며 가격과 재고는 쿠팡에서 수시로 바뀝니다. 구매 전에 쿠팡에서 확인해 주세요.\n${info.name} 는 쿠팡 파트너스 활동의 일환으로 이 링크를 통한 구매에 수수료를 받을 수 있습니다.\n\n수신을 원하지 않으면 아래 링크를 눌러 주세요 (바로 거부됩니다).\n${off}\n발신 ${site} · 문의 help@${site.replace(/^www\./, '')}`;
      const { P1, PB } = look(info.theme);
      const html = mailHtml(info.name, site, info.picks, `<p>최근 가격이 내린 상품을 알려 드립니다.</p><table role="presentation" align="center" style="margin:0 auto;border-collapse:collapse;width:100%">${drops.map((d) => `<tr><td style="padding:8px 0;border-bottom:1px dashed ${PB};text-align:center"><a href="${H(d.url)}" style="color:#222;text-decoration:none">${d.image ? `<img src="${H(d.image)}" width="72" height="72" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:10px;display:block;margin:0 auto 6px">` : ''}<b>${H(d.name)}</b><br><span style="color:#999;text-decoration:line-through">${wonF(d.old)}</span> → <b style="color:#e11d48">${wonF(d.cur)}</b> (${d.pct}% 내림)${d.rocket ? ' 로켓배송' : ''}</a></td></tr>`).join('')}</table><p style="font-size:12px;color:#888;margin-top:18px">이 사이트가 기록한 가격 기준이며 가격과 재고는 쿠팡에서 수시로 바뀝니다. 구매 전에 쿠팡에서 확인해 주세요.<br>쿠팡 파트너스 활동의 일환으로 이 링크를 통한 구매에 수수료를 받을 수 있습니다.</p><p style="font-size:12px;color:#888">수신을 원하지 않으면 <a href="${off}" style="color:#888">여기</a>를 눌러 주세요 (바로 거부됩니다).<br>문의 help@${H(site.replace(/^www\./, ''))}</p>`, info.theme);
      if (!dry) {
        try { await sendAs(env, site, '가격소식', { to: u.email, subject: `(광고) [${info.name}] 가격이 내린 상품 ${drops.length}개`, text, html }); } catch (e) { log.push(`${site} 발송 실패 ${String(e.message).slice(0, 60)}`); continue; }
        await env.DB.prepare('UPDATE subs SET last=? WHERE email=? AND site=?').bind(Date.now(), u.email, u.site).run();
      }
      sent++;
    }
    log.push(`${site} ${dry ? '보낼 예정' : '발송'} ${subs.length}명 · 내린 상품 ${drops.length}개`);
  }
  if (!log.length) log.push(`보낼 구독자 없음 (대기 ${due.length}명)`);
  return log;
}
