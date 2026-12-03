// ---------- 메일 발송 /0/mail (Cloudflare Email Service) — 작업: 2026-12-03 22:15 ----------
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
  const item = (r) => { const [lp, dm] = String(r.from_addr).split('@'); return `<li class="${r.ok ? '' : 'bad'}" tabindex="0" title="눌러서 이 내용으로 다시 쓰기" data-id="${escapeHtml(lp)}" data-dom="${escapeHtml(dm ?? '')}" data-to="${escapeHtml(r.to_addr)}" data-sub="${escapeHtml(r.subject)}"><i></i><div><b>${escapeHtml(r.subject)}</b><small>${escapeHtml(r.from_addr)} → ${escapeHtml(r.to_addr)}${r.files ? ` · 첨부 ${r.files}` : ''}${r.ok ? '' : ` · ${escapeHtml(r.err)}`}</small></div><time>${new Date(r.t + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')}</time></li>`; };
  const rcpt = [...new Set(log.map((r) => r.to_addr))].map((x) => `<option value="${escapeHtml(x)}">`).join('');
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메일 보내기</title>
<style>
:root{color-scheme:light dark;--bg:#f3efe8;--card:#fffdf9;--line:#e6dfd3;--ink:#1b1a17;--sub:#8a8274;--gold:#a07c45;--gold2:#d6b878;--soft:#faf6ee;--ok:#3f7d58;--bad:#b4443a;--serif:ui-serif,"Iowan Old Style","Apple Myungjo","Noto Serif KR","Nanum Myeongjo",Georgia,serif}
@media(prefers-color-scheme:dark){:root{--bg:#0b0a09;--card:#14120f;--line:#2a261f;--ink:#f1ece1;--sub:#8f8776;--gold:#d6b878;--gold2:#f0dba6;--soft:#1a1713;--ok:#6fbf8b;--bad:#e07a6e}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:28px 16px 64px;background:radial-gradient(700px 360px at 50% -80px,color-mix(in srgb,var(--gold) 16%,transparent),transparent),var(--bg);color:var(--ink);font:15px/1.6 system-ui,-apple-system,"Segoe UI","Noto Sans KR",sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:680px;margin:0 auto}
.hero{position:relative;margin-bottom:18px;padding:30px 30px 26px;border-radius:26px;color:#f1ece1;background:linear-gradient(160deg,#1d1a15,#0d0c0a);border:1px solid #3a3326;box-shadow:0 30px 60px -30px rgba(0,0,0,.55),inset 0 1px 0 rgba(214,184,120,.25)}
.hero:before{content:"";position:absolute;inset:7px;border:1px solid rgba(214,184,120,.22);border-radius:20px;pointer-events:none}
.hero:after{content:"";position:absolute;right:-40px;top:-70px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(214,184,120,.28),transparent 70%)}
.hero a{position:absolute;right:26px;top:24px;z-index:1;color:rgba(241,236,225,.55);text-decoration:none;font-size:12px;letter-spacing:.12em}.hero a:hover{color:var(--gold2)}
.eyebrow{display:block;margin-bottom:6px;color:var(--gold2);font-size:11px;letter-spacing:.32em;text-transform:uppercase}
.hero h1{margin:0 0 22px;font:400 30px/1.15 var(--serif);letter-spacing:-.3px}
.pv{position:relative;z-index:1;display:inline-flex;align-items:center;gap:12px;max-width:100%}
.pv i{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;color:#1b1a17;font:600 17px var(--serif);font-style:normal;background:linear-gradient(135deg,#f0dba6,#b08d57);box-shadow:0 0 0 3px rgba(214,184,120,.25)}
.pv span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 17px var(--serif);color:#f1ece1}
.toast{display:flex;gap:10px;margin:0 0 18px;padding:14px 18px;border-radius:16px;font-weight:600;border:1px solid var(--bad);color:var(--bad);background:color-mix(in srgb,var(--bad) 8%,var(--card));animation:in .4s ease}
.toast.ok{border-color:var(--ok);color:var(--ok);background:color-mix(in srgb,var(--ok) 8%,var(--card))}
@keyframes in{from{opacity:0;transform:translateY(-8px)}}
.card{background:var(--card);border:1px solid var(--line);border-radius:26px;box-shadow:0 1px 0 rgba(255,255,255,.6) inset,0 30px 60px -36px rgba(40,30,10,.35);overflow:hidden}
.f{display:flex;align-items:center;gap:14px;padding:0 28px;border-bottom:1px solid var(--line);transition:background .2s}
.f>span{flex:none;width:64px;color:var(--sub);font-size:11px;letter-spacing:.16em;text-transform:uppercase}
.f input{flex:1;min-width:0;padding:18px 0;font:inherit;color:var(--ink);background:none;border:0;outline:0}
.f input::placeholder,textarea::placeholder{color:color-mix(in srgb,var(--sub) 65%,transparent)}
.f:focus-within{background:var(--soft);box-shadow:inset 2px 0 var(--gold)}
.f:focus-within>span{color:var(--gold)}
.f.dm{align-items:flex-start;padding-top:15px;padding-bottom:15px}.f.dm>span{padding-top:8px}
.chips{display:flex;flex-wrap:wrap;gap:8px;flex:1}
.chips label{cursor:pointer}.chips input{position:absolute;opacity:0;pointer-events:none}
.chips b{display:block;padding:7px 15px;border-radius:999px;font-weight:500;font-size:13px;border:1px solid var(--line);color:var(--sub);transition:.2s}
.chips label:hover b{border-color:var(--gold);color:var(--ink)}
.chips input:checked+b{color:#1b1a17;border-color:transparent;background:linear-gradient(135deg,#f0dba6,#c9a463);box-shadow:0 6px 16px -8px #b08d57}
.chips input:focus-visible+b{outline:2px solid var(--gold);outline-offset:2px}
.at{flex:none;color:var(--gold);font:400 18px var(--serif)}
textarea{display:block;width:100%;min-height:260px;padding:22px 28px;font:400 16px/1.85 var(--serif);color:var(--ink);background:none;border:0;outline:0;resize:vertical}
textarea:focus{background:var(--soft)}
#files{display:flex;flex-wrap:wrap;gap:8px}#files:not(:empty){padding:14px 28px 0}
#files span{padding:6px 13px;border-radius:999px;font-size:12px;border:1px solid var(--line);background:var(--soft);transition:.15s}#files span:hover{border-color:var(--bad);color:var(--bad)}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:18px 28px;border-top:1px solid var(--line)}
.drop{display:flex;align-items:center;gap:8px;padding:10px 17px;border:1px dashed var(--sub);border-radius:999px;color:var(--sub);font-size:13px;cursor:pointer;transition:.2s}
.drop:hover,.drop.on{border-color:var(--gold);color:var(--gold);background:var(--soft)}.drop input{display:none}
.chk{display:flex;align-items:center;gap:6px;font-size:12px;letter-spacing:.06em;color:var(--sub);cursor:pointer}.chk input{accent-color:var(--gold)}
.cnt{font-size:12px;color:var(--sub);font-variant-numeric:tabular-nums}
button{position:relative;overflow:hidden;display:flex;align-items:center;gap:8px;margin-left:auto;padding:14px 34px;font:600 14px system-ui;letter-spacing:.14em;color:#1b1a17;background:linear-gradient(135deg,#f0dba6,#c9a463 60%,#b08d57);border:0;border-radius:999px;cursor:pointer;box-shadow:0 14px 28px -14px #b08d57;transition:transform .15s,box-shadow .15s}
button:before{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);transition:transform .6s}
button:hover{transform:translateY(-2px);box-shadow:0 18px 30px -14px #b08d57}button:hover:before{transform:translateX(120%)}button:active{transform:none}
button:disabled{opacity:.7;cursor:wait}button:disabled:after{content:"";width:13px;height:13px;border:2px solid rgba(27,26,23,.3);border-top-color:#1b1a17;border-radius:50%;animation:sp .7s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.hint{margin:10px 8px 0;font-size:12px;color:var(--sub);text-align:right}
h2{margin:36px 8px 12px;color:var(--sub);font:400 11px system-ui;letter-spacing:.28em;text-transform:uppercase}
.log{list-style:none;margin:0;padding:0}
.log li{cursor:pointer;display:flex;align-items:center;gap:14px;padding:15px 24px;border-bottom:1px solid var(--line)}.log li:last-child{border:0}.log li:hover,.log li:focus{background:var(--soft);outline:0}.cnt.over{color:var(--bad);font-weight:700}
.log i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px color-mix(in srgb,var(--ok) 18%,transparent)}
.log .bad i{background:var(--bad);box-shadow:0 0 0 4px color-mix(in srgb,var(--bad) 18%,transparent)}
.log div{flex:1;min-width:0}.log b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 16px var(--serif)}
.log small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--sub)}.log time{flex:none;font-size:12px;color:var(--sub)}
@media(max-width:520px){.hero{padding:26px 22px 22px}.hero h1{font-size:25px}.f{padding:0 18px}.f>span{width:52px}textarea{padding:18px}.bar{padding:14px 18px}#files:not(:empty){padding:12px 18px 0}}
</style>
<main><div class="hero"><a href="/0">‹ 관리자</a><span class="eyebrow">Compose</span><h1>메일 보내기</h1><div class="pv"><i id="av">?</i><span id="pv">아이디@${escapeHtml(dom)}</span></div></div>
${msg ? `<p class="toast${ok ? ' ok' : ''}">${ok ? '✓' : '!'} ${escapeHtml(msg)}</p>` : ''}
<form class="card" method="post" action="/0/mail" enctype="multipart/form-data">
<label class="f"><span>아이디</span><input name="id" value="${val('id')}" placeholder="한글도 됩니다" required autocapitalize="off" autocomplete="off" maxlength="64"><b class="at">@</b></label>
<div class="f dm"><span>도메인</span><div class="chips">${DOMAINS.map((d) => `<label><input type="radio" name="domain" value="${d}"${d === dom ? ' checked' : ''}><b>${d}</b></label>`).join('')}</div></div>
<label class="f"><span>이름</span><input name="name" value="${val('name')}" placeholder="보내는 이름 (선택)" maxlength="60"></label>
<label class="f"><span>받는 사람</span><input name="to" type="email" list="rc" inputmode="email" autocomplete="off" value="${val('to')}" placeholder="name@example.com (쉼표 없이 한 명)" required><datalist id="rc">${rcpt}</datalist></label>
<label class="f"><span>답장</span><input name="reply" type="email" inputmode="email" value="${val('reply')}" placeholder="답장 받을 주소 (선택)"></label>
<label class="f"><span>제목</span><input name="subject" value="${val('subject')}" placeholder="제목" required maxlength="200"></label>
<textarea name="text" placeholder="내용을 쓰세요" required>${val('text')}</textarea>
<div id="files"></div>
<div class="bar"><label class="drop" id="drop">＋ 파일 첨부 (${MAX_FILES}개 · ${MAX_MB}MB)<input type="file" name="files" multiple></label>
<label class="chk" title="체크하면 본문의 HTML 태그가 서식으로 나갑니다"><input type="checkbox" name="html" value="1"${v.html ? ' checked' : ''}> HTML 본문</label><span class="cnt" id="cnt"></span><button>보내기</button></div>
</form><p class="hint">Ctrl + Enter 로 바로 보내기 · 쓰던 내용과 보내는 사람은 기억됩니다 · 아래 기록을 누르면 다시 쓰기</p>
${log.length ? `<h2>최근 보낸 메일</h2><ul class="log card">${log.map(item).join('')}</ul>` : ''}</main>
<script>(function(){var q=function(s){return document.querySelector(s)},F=q('form'),id=F.id,t=F.text,fi=q('[type=file]'),l=q('#files'),d=q('#drop'),cnt=q('#cnt'),LIM=${MAX_MB}*1048576,KEEP=['id','name','reply'],DR=['to','subject','text'];
function ld(k){try{return JSON.parse(localStorage.getItem(k)||'{}')}catch(e){return{}}}
function sv(k,o){try{localStorage.setItem(k,JSON.stringify(o))}catch(e){}}
function tot(){var n=0;[].forEach.call(fi.files,function(x){n+=x.size});return n}
function pv(){var x=F.domain.value||F.domain[0].value;q('#pv').textContent=(id.value||'아이디')+'@'+x;q('#av').textContent=(id.value||'?').charAt(0).toUpperCase();var n=tot(),a=[];if(fi.files.length)a.push('첨부 '+fi.files.length+'개 '+(n/1048576).toFixed(1)+'MB');if(t.value)a.push(t.value.length+'자');cnt.textContent=a.join(' · ');cnt.className='cnt'+(n>LIM?' over':'')}
var k=ld('mail-keep'),dr=ld('mail-draft'),srv=${v.domain ? 'true' : 'false'};
${ok ? "try{localStorage.removeItem('mail-draft');dr={}}catch(e){}" : ""}
KEEP.concat(DR).forEach(function(n){var o=KEEP.indexOf(n)>=0?k:dr;if(o[n]&&!F[n].value)F[n].value=o[n]});
if(!srv&&k.domain)[].forEach.call(F.domain,function(r){r.checked=r.value==k.domain});
F.addEventListener('input',function(){pv();var a={domain:F.domain.value},b={};KEEP.forEach(function(n){a[n]=F[n].value});DR.forEach(function(n){b[n]=F[n].value});sv('mail-keep',a);sv('mail-draft',b)});
var dt=new DataTransfer();
function show(){l.innerHTML='';[].forEach.call(dt.files,function(x,i){var c=document.createElement('span');c.textContent=x.name+' · '+(x.size<1e5?Math.ceil(x.size/1024)+'KB':(x.size/1048576).toFixed(1)+'MB')+' ✕';c.style.cursor='pointer';c.title='빼기';c.onclick=function(){var n=new DataTransfer();[].forEach.call(dt.files,function(y,j){if(j!=i)n.items.add(y)});dt=n;fi.files=dt.files;show();pv()};l.appendChild(c)});pv()}
function add(fs){[].forEach.call(fs,function(x){var dup=[].some.call(dt.files,function(y){return y.name==x.name&&y.size==x.size});if(!dup&&dt.files.length<${MAX_FILES})dt.items.add(x)});fi.files=dt.files;show()}
fi.onchange=function(){add(fi.files)};
d.ondragover=function(e){e.preventDefault();d.classList.add('on')};d.ondragleave=function(){d.classList.remove('on')};
d.ondrop=function(e){e.preventDefault();d.classList.remove('on');add(e.dataTransfer.files)};
F.onsubmit=function(e){if(tot()>LIM){e.preventDefault();alert('첨부 합계가 ${MAX_MB}MB 를 넘습니다. 파일을 빼 주세요.');return}var b=q('button');b.disabled=true;b.firstChild.nodeValue='보내는 중'};
document.onkeydown=function(e){if((e.ctrlKey||e.metaKey)&&e.key=='Enter'){e.preventDefault();F.requestSubmit()}};
function re(li){id.value=li.dataset.id;[].forEach.call(F.domain,function(r){r.checked=r.value==li.dataset.dom});F.to.value=li.dataset.to;F.subject.value=li.dataset.sub;pv();F.dispatchEvent(new Event('input'));scrollTo({top:0,behavior:'smooth'});t.focus()}
[].forEach.call(document.querySelectorAll('.log li'),function(li){li.onclick=function(){re(li)};li.onkeydown=function(e){if(e.key=='Enter')re(li)}});
pv();var e=[id,F.to,F.subject,t].filter(function(x){return!x.value})[0];if(e&&!${msg && !ok ? 'true' : 'false'})e.focus()})()</script></html>`,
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
  const fail = async (msg, status) => view(v, files.length ? `${msg} · 첨부 파일은 다시 선택해 주세요` : msg, status, await recent(env));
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
