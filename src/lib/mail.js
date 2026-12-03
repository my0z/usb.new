// ---------- 메일 발송 /0/mail (Cloudflare Email Service) — 작업: 2026-12-03 21:50 ----------
// 작성 일시: 2026-12-03 18:57 — Cloudflare 에 올린 도메인이면 어느 주소로든 보낸다. send_email 바인딩 EMAIL 과 시크릿 ADMIN_KEY 가 있어야 한다.
import { escapeHtml, htmlResponse } from './html.js';

// 보낼 수 있는 도메인. Cloudflare Email Service 에 올린 것만 실제로 나간다. 도메인을 더하면 여기에 적는다
const DOMAINS = ['usb.kr', 'bodcar.com', 'vuty.kr', 'seareal.kr', 'zakgong.com', 'scsi.kr'];
const MAX_FILES = 10;
const MAX_MB = 24; // Cloudflare 한도는 본문 포함 합계 25MiB

function view(v, msg, status = 200, log = []) {
  const val = (n) => escapeHtml(v[n] ?? '');
  const ok = /^보냈/.test(msg);
  const dom = v.domain || DOMAINS[0];
  const item = (r) => `<li class="${r.ok ? '' : 'bad'}"><i></i><div><b>${escapeHtml(r.subject)}</b><small>${escapeHtml(r.from_addr)} → ${escapeHtml(r.to_addr)}${r.files ? ` · 첨부 ${r.files}` : ''}${r.ok ? '' : ` · ${escapeHtml(r.err)}`}</small></div><time>${new Date(r.t + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')}</time></li>`;
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메일 보내기</title>
<style>
:root{color-scheme:light dark;--bg:#eceef5;--card:#fff;--line:#e4e7ee;--ink:#14171f;--sub:#6b7280;--acc:#4f46e5;--acc2:#7c3aed;--ok:#059669;--bad:#dc2626;--soft:#f5f6fa}
@media(prefers-color-scheme:dark){:root{--bg:#0a0c11;--card:#141720;--line:#252a37;--ink:#eef0f5;--sub:#8e96a6;--acc:#818cf8;--acc2:#a78bfa;--ok:#34d399;--bad:#f87171;--soft:#1a1e29}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:24px 16px 56px;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:660px;margin:0 auto}
.hero{position:relative;overflow:hidden;margin-bottom:16px;padding:22px 22px 20px;border-radius:20px;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed 55%,#db2777);box-shadow:0 18px 40px -18px #7c3aed}
.hero:after{content:"";position:absolute;right:-60px;top:-60px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.12)}
.hero a{position:absolute;right:18px;top:16px;z-index:1;color:rgba(255,255,255,.8);text-decoration:none;font-size:13px}.hero a:hover{color:#fff}
.hero h1{margin:0 0 14px;font-size:22px;letter-spacing:-.4px}
.pv{display:inline-flex;align-items:center;gap:10px;max-width:100%;padding:8px 14px 8px 8px;border-radius:999px;background:rgba(255,255,255,.18);backdrop-filter:blur(6px)}
.pv i{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#fff;color:var(--acc);font:700 14px system-ui;font-style:normal}
.pv span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.toast{display:flex;gap:10px;margin:0 0 16px;padding:13px 16px;border-radius:14px;font-weight:600;border:1px solid var(--bad);color:var(--bad);background:color-mix(in srgb,var(--bad) 10%,var(--card));animation:in .35s ease}
.toast.ok{border-color:var(--ok);color:var(--ok);background:color-mix(in srgb,var(--ok) 10%,var(--card))}
@keyframes in{from{opacity:0;transform:translateY(-8px)}}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;box-shadow:0 14px 34px -18px rgba(20,23,31,.28);overflow:hidden}
.f{display:flex;align-items:center;gap:12px;padding:0 20px;border-bottom:1px solid var(--line);transition:background .15s}
.f>span{flex:none;width:60px;font-size:13px;color:var(--sub)}
.f input{flex:1;min-width:0;padding:15px 0;font:inherit;color:var(--ink);background:none;border:0;outline:0}
.f:focus-within{background:var(--soft);box-shadow:inset 3px 0 var(--acc)}
.f.dm{align-items:flex-start;padding-top:12px;padding-bottom:12px}.f.dm>span{padding-top:6px}
.chips{display:flex;flex-wrap:wrap;gap:6px;flex:1}
.chips label{cursor:pointer}.chips input{position:absolute;opacity:0;pointer-events:none}
.chips b{display:block;padding:6px 13px;border-radius:999px;font-weight:500;font-size:13px;border:1px solid var(--line);background:var(--soft);color:var(--sub);transition:.15s}
.chips label:hover b{border-color:var(--acc);color:var(--ink)}
.chips input:checked+b{color:#fff;border-color:transparent;background:linear-gradient(135deg,#4f46e5,#7c3aed);box-shadow:0 4px 12px -4px #7c3aed}
.chips input:focus-visible+b{outline:2px solid var(--acc);outline-offset:2px}
.at{flex:none;color:var(--sub)}
textarea{display:block;width:100%;min-height:240px;padding:18px 20px;font:inherit;line-height:1.7;color:var(--ink);background:none;border:0;outline:0;resize:vertical}
textarea:focus{background:var(--soft)}
#files{display:flex;flex-wrap:wrap;gap:6px}#files:not(:empty){padding:12px 20px 0}
#files span{padding:5px 11px;border-radius:999px;font-size:12px;background:var(--soft);border:1px solid var(--line)}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:14px 20px;border-top:1px solid var(--line);background:var(--soft)}
.drop{display:flex;align-items:center;gap:8px;padding:9px 15px;border:1.5px dashed var(--line);border-radius:999px;color:var(--sub);font-size:13px;cursor:pointer;transition:.15s}
.drop:hover,.drop.on{border-color:var(--acc);color:var(--acc);background:var(--card)}.drop input{display:none}
.chk{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--sub);cursor:pointer}.chk input{accent-color:var(--acc)}
.cnt{font-size:12px;color:var(--sub);font-variant-numeric:tabular-nums}
button{display:flex;align-items:center;gap:8px;margin-left:auto;padding:12px 28px;font:inherit;font-weight:700;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed);border:0;border-radius:999px;cursor:pointer;box-shadow:0 8px 20px -8px #7c3aed;transition:transform .12s,box-shadow .12s}
button:hover{transform:translateY(-2px);box-shadow:0 12px 24px -8px var(--acc)}button:active{transform:none}
button:disabled{opacity:.7;cursor:wait}button:disabled:before{content:"";width:14px;height:14px;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;animation:sp .7s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.hint{margin:8px 6px 0;font-size:12px;color:var(--sub);text-align:right}
h2{margin:32px 6px 10px;font-size:14px;color:var(--sub);font-weight:600}
.log{list-style:none;margin:0;padding:0}
.log li{display:flex;align-items:center;gap:12px;padding:13px 18px;border-bottom:1px solid var(--line)}.log li:last-child{border:0}
.log i{flex:none;width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px color-mix(in srgb,var(--ok) 20%,transparent)}
.log .bad i{background:var(--bad);box-shadow:0 0 0 4px color-mix(in srgb,var(--bad) 20%,transparent)}
.log div{flex:1;min-width:0}.log b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.log small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--sub)}.log time{flex:none;font-size:12px;color:var(--sub)}
@media(max-width:480px){.f>span{width:48px}.f{padding:0 14px}textarea{padding:16px 14px}.bar{padding:12px 14px}}
</style>
<main><div class="hero"><a href="/0">‹ 관리자</a><h1>✉️ 메일 보내기</h1><div class="pv"><i id="av">?</i><span id="pv">아이디@${escapeHtml(dom)}</span></div></div>
${msg ? `<p class="toast${ok ? ' ok' : ''}">${ok ? '✅' : '⚠️'} ${escapeHtml(msg)}</p>` : ''}
<form class="card" method="post" action="/0/mail" enctype="multipart/form-data">
<label class="f"><span>아이디</span><input name="id" value="${val('id')}" placeholder="한글도 됩니다" required autocapitalize="off" maxlength="64"><b class="at">@</b></label>
<div class="f dm"><span>도메인</span><div class="chips">${DOMAINS.map((d) => `<label><input type="radio" name="domain" value="${d}"${d === dom ? ' checked' : ''}><b>${d}</b></label>`).join('')}</div></div>
<label class="f"><span>이름</span><input name="name" value="${val('name')}" placeholder="보내는 이름 (선택)" maxlength="60"></label>
<label class="f"><span>받는 사람</span><input name="to" type="email" value="${val('to')}" placeholder="name@example.com" required></label>
<label class="f"><span>답장</span><input name="reply" type="email" value="${val('reply')}" placeholder="답장 받을 주소 (선택)"></label>
<label class="f"><span>제목</span><input name="subject" value="${val('subject')}" placeholder="제목" required maxlength="200"></label>
<textarea name="text" placeholder="내용을 쓰세요" required>${val('text')}</textarea>
<div id="files"></div>
<div class="bar"><label class="drop" id="drop">📎 파일 첨부 (${MAX_FILES}개 · ${MAX_MB}MB)<input type="file" name="files" multiple></label>
<label class="chk"><input type="checkbox" name="html" value="1"${v.html ? ' checked' : ''}> HTML</label><span class="cnt" id="cnt"></span><button>보내기</button></div>
</form><p class="hint">Ctrl + Enter 로 바로 보내기 · 쓰던 내용은 자동 저장됩니다</p>
${log.length ? `<h2>최근 보낸 메일</h2><ul class="log card">${log.map(item).join('')}</ul>` : ''}</main>
<script>(function(){var q=function(s){return document.querySelector(s)},F=q('form'),id=F.id,t=F.text,fi=q('[type=file]'),l=q('#files'),d=q('#drop'),K='mail-draft',S=['id','name','to','reply','subject','text'];
function pv(){var x=F.domain.value||F.domain[0].value;q('#pv').textContent=(id.value||'아이디')+'@'+x;q('#av').textContent=(id.value||'?').charAt(0).toUpperCase();q('#cnt').textContent=t.value?t.value.length+'자':''}
${ok ? "try{localStorage.removeItem(K)}catch(e){}" : `try{var o=JSON.parse(localStorage.getItem(K)||'{}');S.forEach(function(n){if(o[n]&&!F[n].value)F[n].value=o[n]});if(o.domain&&${v.domain ? 'false' : 'true'})[].forEach.call(F.domain,function(r){r.checked=r.value==o.domain})}catch(e){}`}
F.addEventListener('input',function(){pv();try{var o={domain:F.domain.value};S.forEach(function(n){o[n]=F[n].value});localStorage.setItem(K,JSON.stringify(o))}catch(e){}});
var dt=new DataTransfer();
function show(){l.innerHTML='';[].forEach.call(dt.files,function(x,i){var c=document.createElement('span');c.textContent=x.name+' · '+(x.size<1e5?Math.ceil(x.size/1024)+'KB':(x.size/1048576).toFixed(1)+'MB')+' ✕';c.style.cursor='pointer';c.title='빼기';c.onclick=function(){var n=new DataTransfer();[].forEach.call(dt.files,function(y,j){if(j!=i)n.items.add(y)});dt=n;fi.files=dt.files;show()};l.appendChild(c)})}
function add(fs){[].forEach.call(fs,function(x){var dup=[].some.call(dt.files,function(y){return y.name==x.name&&y.size==x.size});if(!dup&&dt.files.length<${MAX_FILES})dt.items.add(x)});fi.files=dt.files;show()}
fi.onchange=function(){add(fi.files)};
d.ondragover=function(e){e.preventDefault();d.classList.add('on')};d.ondragleave=function(){d.classList.remove('on')};
d.ondrop=function(e){e.preventDefault();d.classList.remove('on');add(e.dataTransfer.files)};
F.onsubmit=function(){q('button').disabled=true};
document.onkeydown=function(e){if((e.ctrlKey||e.metaKey)&&e.key=='Enter'){e.preventDefault();F.requestSubmit()}};pv()})()</script></html>`,
    { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
  );
}

async function recent(env) {
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS mails(id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER, from_addr TEXT, to_addr TEXT, subject TEXT, files INTEGER, ok INTEGER, err TEXT)').run();
    return (await env.DB.prepare('SELECT * FROM mails ORDER BY id DESC LIMIT 20').all()).results ?? [];
  } catch { return []; }
}

export async function mailRoute(request, url, env) {
  if (request.method !== 'POST') return view({}, url.searchParams.has('sent') ? '보냈습니다' : '', 200, await recent(env));
  // 다른 사이트나 하위 도메인에서 쿠키를 타고 보내는 요청은 막는다
  if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 });
  const form = await request.formData();
  const files = form.getAll('files').filter((f) => typeof f !== 'string' && f.size > 0);
  const v = Object.fromEntries([...form].filter(([, x]) => typeof x === 'string').map(([k, x]) => [k, x.trim()]));
  const fail = async (msg, status) => view(v, msg, status, await recent(env));
  if (files.length > MAX_FILES) return fail(`첨부는 ${MAX_FILES}개까지입니다`, 400);
  if (files.reduce((n, f) => n + f.size, 0) > MAX_MB * 1048576) return fail(`첨부 합계는 ${MAX_MB}MB까지입니다`, 400);
  if (!env.EMAIL) return fail('EMAIL 바인딩이 없습니다', 500);
  if (!/^[\p{L}\p{N}._+-]{1,64}$/u.test(v.id ?? '') || !DOMAINS.includes(v.domain)) return fail('아이디는 글자(한글 포함)와 숫자와 . _ + - 만 되고 도메인은 목록에서 고릅니다', 400);
  const from = `${v.id}@${v.domain}`;
  const name = (v.name ?? '').replace(/["<>\\\r\n]/g, '');
  let err = '';
  try {
    await env.EMAIL.send({
      from: name ? { email: from, name } : from, to: v.to, subject: v.subject, [v.html ? 'html' : 'text']: v.text,
      ...(v.reply && { replyTo: v.reply }),
      attachments: await Promise.all(files.map(async (f) => ({ filename: f.name, type: f.type || 'application/octet-stream', disposition: 'attachment', content: await f.arrayBuffer() }))),
    });
  } catch (e) {
    err = `${e.code ?? ''} ${e.message}`.slice(0, 200);
  }
  await recent(env); // 표가 없으면 만든다
  await env.DB.prepare('INSERT INTO mails(t,from_addr,to_addr,subject,files,ok,err) VALUES(?,?,?,?,?,?,?)').bind(Date.now(), from, v.to, v.subject, files.length, err ? 0 : 1, err).run().catch(() => {});
  if (err) return fail(`발송 실패 ${err}`, 502);
  return new Response(null, { status: 303, headers: { location: '/0/mail?sent=1' } });
}
