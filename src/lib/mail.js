// ---------- 메일 발송 /0/mail (Cloudflare Email Service) — 작업: 2026-12-04 11:55 ----------
// 작성 일시: 2026-12-03 18:57 — Cloudflare 에 올린 도메인이면 어느 주소로든 보낸다. send_email 바인딩 EMAIL 과 시크릿 ADMIN_KEY 가 있어야 한다.
import { escapeHtml, htmlResponse } from './html.js';

// 보낼 수 있는 도메인. Cloudflare Email Service 에 올린 것만 실제로 나간다. 도메인을 더하면 여기에 적는다
const BASE = ['usb.kr', 'scsi.kr'];
// 그룹 사이트 도메인은 vuty.kr 이 알려 주는 목록에서 자동으로 가져온다 (새 도메인을 등록하면 따라 들어온다 · 가져오지 못하면 아래 기본 목록)
const FALLBACK = ['bodcar.com', 'vuty.kr', 'seareal.kr', 'zakgong.com', 'pemily.kr'];
let DOMAINS = [...BASE, ...FALLBACK], domAt = 0;
async function loadDomains() {
  if (Date.now() - domAt < 600000) return;
  domAt = Date.now();
  try {
    const r = await fetch('https://vuty.kr/api/mail-domains', { cf: { cacheTtl: 600 } });
    const l = r.ok ? await r.json() : [];
    if (Array.isArray(l) && l.length) DOMAINS = [...new Set([...BASE, ...l.filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))])];
  } catch { /* 기본 목록을 쓴다 */ }
}
const TIPS = `<details class="tips"><summary>받았는지 확인하는 방법</summary><ol>
<li><b>반송 메일 보기:</b> 보낸 주소가 없거나 막히면 몇 초 안에 반송 안내가 <b>보낸 주소</b>로 돌아옵니다. 받기 전달을 켜 두었으니 네이버 받은편지함에 "메일 발송이 실패하였습니다"가 오는지 보세요. 안 오면 대부분 전달된 것입니다.</li>
<li><b>Cloudflare 기록:</b> 대시보드 이메일 전송, 로그에서 아래 메시지 번호로 찾으면 delivered 또는 bounced 상태가 나옵니다.</li>
<li><b>받는 사람에게 스팸함 확인 부탁:</b> 처음 보내는 도메인은 스팸함으로 가는 일이 많습니다. 한 번 "스팸 아님"으로 옮기면 이후엔 잘 갑니다.</li>
<li><b>내게 먼저 시험 발송:</b> 중요한 메일은 먼저 자기 네이버로 보내 제목과 첨부가 정상인지 봅니다.</li></ol></details>`;
const MAX_FILES = 10;
const MAX_MB = 24; // Cloudflare 한도는 본문 포함 합계 25MiB

function view(v, msg, status = 200, log = []) {
  const val = (n) => escapeHtml(v[n] ?? '');
  const ok = /^보냈/.test(msg);
  const dom = v.domain || DOMAINS[0];
  const item = (r) => { const [lp, dm] = String(r.from_addr).split('@'); return `<li class="${r.ok ? '' : 'bad'}" tabindex="0" title="눌러서 보낸 내용 보기" data-n="${r.id}" data-id="${escapeHtml(lp)}" data-dom="${escapeHtml(dm ?? '')}" data-to="${escapeHtml(r.to_addr)}" data-sub="${escapeHtml(r.subject)}"><div><b>${escapeHtml(r.subject)}</b><small>${escapeHtml(r.to_addr)}${r.files ? ` · 첨부 ${r.files}` : ''}${r.ok ? '' : ` · 실패 ${escapeHtml(r.err)}`}</small></div><time>${new Date(r.t + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')}</time></li>`; };
  const rcpt = [...new Set(log.map((r) => r.to_addr))].map((x) => `<option value="${escapeHtml(x)}">`).join('');
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메일 보내기</title>
<style>
:root{color-scheme:light dark;--bg:#eef1f8;--card:#fff;--line:#e3e7f0;--ink:#171a24;--sub:#6a7286;--acc:#5b5bf0;--acc2:#8b5cf6;--soft:#f5f7fc;--ok:#059669;--bad:#dc2626;--sh:0 20px 40px -24px rgba(60,70,140,.35)}
@media(prefers-color-scheme:dark){:root{--bg:#0d0f17;--card:#161a25;--line:#262c3b;--ink:#eef0f7;--sub:#97a0b5;--acc:#7c83ff;--acc2:#a78bfa;--soft:#1c2130;--ok:#34d399;--bad:#f87171;--sh:0 20px 40px -24px rgba(0,0,0,.7)}}
*{box-sizing:border-box}
body{margin:0;padding:28px 16px 72px;min-height:100vh;color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI","Noto Sans KR",sans-serif;background:radial-gradient(620px 300px at 12% -60px,color-mix(in srgb,var(--acc) 22%,transparent),transparent),radial-gradient(520px 280px at 95% -40px,color-mix(in srgb,var(--acc2) 20%,transparent),transparent),var(--bg)}
main{max-width:620px;margin:0 auto}
header{display:flex;justify-content:space-between;align-items:center;margin:0 4px 18px}
h1{margin:0;font-size:26px;letter-spacing:-.5px}h1 span{background:linear-gradient(135deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
header a{padding:6px 12px;border-radius:999px;color:var(--sub);font-size:13px;text-decoration:none;background:color-mix(in srgb,var(--card) 70%,transparent);border:1px solid var(--line)}header a:hover{color:var(--ink)}
.toast{display:flex;gap:10px;margin:0 0 16px;padding:14px 18px;border-radius:16px;font-weight:600;color:var(--bad);background:color-mix(in srgb,var(--bad) 9%,var(--card));border:1px solid color-mix(in srgb,var(--bad) 45%,transparent);animation:in .4s ease}
.toast.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 9%,var(--card));border-color:color-mix(in srgb,var(--ok) 45%,transparent)}
.pop{position:fixed;inset:0;z-index:9;display:grid;place-items:center;background:color-mix(in srgb,var(--bg) 70%,transparent);backdrop-filter:blur(8px);cursor:pointer;animation:fade .25s ease}
.pop>div{display:grid;justify-items:center;gap:10px;padding:44px 64px;border-radius:32px;background:var(--card);border:1px solid var(--line);box-shadow:0 40px 80px -30px rgba(40,50,120,.5);animation:pp .4s cubic-bezier(.2,1.4,.4,1)}
.pop i{display:grid;place-items:center;width:84px;height:84px;border-radius:50%;color:#fff;font:700 44px system-ui;font-style:normal;background:linear-gradient(135deg,#10b981,#059669);box-shadow:0 18px 36px -14px #059669}
.pop b{font-size:34px;letter-spacing:-.5px}.pop small{color:var(--sub);font-size:14px}
.pop.off{opacity:0;pointer-events:none;transition:opacity .3s}
@keyframes fade{from{opacity:0}}@keyframes pp{from{opacity:0;transform:scale(.7)}}
@keyframes in{from{opacity:0;transform:translateY(-8px)}}
form{display:grid;gap:14px}
section,details,.go,.log{background:var(--card);border:1px solid var(--line);border-radius:22px;box-shadow:var(--sh)}
section{padding:20px 22px 18px;transition:box-shadow .2s,border-color .2s}
section:focus-within{border-color:color-mix(in srgb,var(--acc) 55%,var(--line));box-shadow:0 0 0 4px color-mix(in srgb,var(--acc) 14%,transparent),var(--sh)}
h2{display:flex;align-items:center;gap:10px;margin:0 0 12px;font-size:16px}
h2 i{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;color:#fff;font:700 13px system-ui;font-style:normal;background:linear-gradient(135deg,#5b5bf0,#8b5cf6);box-shadow:0 6px 14px -6px #5b5bf0}
h2 small{font-weight:400;color:var(--sub);font-size:13px}
.hint{margin:10px 2px 0;font-size:13px;color:var(--sub)}.hint b{color:var(--acc)}
.row{display:flex;gap:8px;align-items:center}
input,select,textarea{width:100%;padding:13px 14px;font:inherit;color:var(--ink);background:var(--soft);border:1.5px solid transparent;border-radius:14px;transition:.15s}
input:hover,select:hover,textarea:hover{border-color:var(--line)}
input:focus,select:focus,textarea:focus{outline:0;background:var(--card);border-color:var(--acc)}
input::placeholder,textarea::placeholder{color:color-mix(in srgb,var(--sub) 70%,transparent)}
input[type=checkbox],input[type=file]{width:auto}
select{flex:none;width:auto;max-width:48%;cursor:pointer;font-weight:600}.at{flex:none;color:var(--sub);font-weight:700}
.row+input,input+input,input+textarea,label+label,.row+.hint+input{margin-top:10px}
textarea{min-height:210px;resize:vertical;line-height:1.7}
details{padding:4px 22px}summary{padding:14px 0;cursor:pointer;font-size:14px;color:var(--sub);list-style:none}summary::-webkit-details-marker{display:none}summary:before{content:"＋ ";color:var(--acc);font-weight:700}details[open] summary:before{content:"－ "}
details label{display:block;margin:0 0 14px;font-size:14px;color:var(--sub)}details label input:not([type=checkbox]){margin-top:6px}
.chk{display:flex;gap:8px;align-items:center}.chk input{accent-color:var(--acc);width:18px;height:18px}
.drop{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border:1.5px dashed color-mix(in srgb,var(--acc) 55%,var(--line));border-radius:14px;color:var(--acc);font-size:14px;font-weight:600;cursor:pointer;transition:.15s}
.drop:before{content:"＋";font-size:18px;line-height:1}.drop:hover,.drop.on{background:color-mix(in srgb,var(--acc) 10%,transparent);border-style:solid}.drop input{display:none}
#files{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}#files span{padding:6px 13px;border-radius:999px;font-size:13px;background:var(--soft);border:1px solid var(--line);cursor:pointer;transition:.15s}#files span:hover{color:var(--bad);border-color:var(--bad)}
.cnt{margin-top:10px;font-size:13px;color:var(--sub)}.cnt.over{color:var(--bad);font-weight:700}
.go{display:flex;align-items:center;gap:12px;padding:16px 22px}
.from{font-size:13px;color:var(--sub)}
button{position:relative;overflow:hidden;margin-left:auto;padding:14px 38px;font:inherit;font-weight:700;color:#fff;background:linear-gradient(135deg,#5b5bf0,#8b5cf6);border:0;border-radius:999px;cursor:pointer;box-shadow:0 14px 26px -12px #5b5bf0;transition:transform .15s,box-shadow .15s}
button:hover{transform:translateY(-2px);box-shadow:0 18px 30px -12px var(--acc)}button:active{transform:none}button:disabled{opacity:.65;cursor:wait;transform:none}
h3{margin:34px 6px 10px;font-size:14px;color:var(--sub);font-weight:600}
.log{list-style:none;margin:0;padding:6px 0;overflow:hidden}.log li{display:flex;gap:12px;align-items:center;padding:13px 22px;cursor:pointer;transition:background .15s}.log li:hover,.log li:focus{background:var(--soft);outline:0}
.log li:before{content:"";flex:none;width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px color-mix(in srgb,var(--ok) 18%,transparent)}.log .bad:before{background:var(--bad);box-shadow:0 0 0 4px color-mix(in srgb,var(--bad) 18%,transparent)}
.log div{flex:1;min-width:0}.log b,.log small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.log small,.log time{font-size:13px;color:var(--sub)}.log time{flex:none}.log .bad b{color:var(--bad)}
@media(max-width:480px){section{padding:18px 16px 16px}details{padding:2px 16px}.go{padding:14px 16px}select{max-width:44%}}

body{padding:14px 12px 36px;font-size:14px}
main{max-width:560px}
header{margin:0 2px 10px}h1{font-size:20px}header a{padding:4px 10px;font-size:12px}
form{gap:8px}
section,details,.go,.log{border-radius:14px;box-shadow:none}
section{padding:12px 14px 10px}
h2{gap:8px;margin:0 0 8px;font-size:14px}h2 i{width:20px;height:20px;font-size:11px}
.hint{margin:6px 1px 0;font-size:12px;line-height:1.45}
input,select,textarea{padding:9px 11px;border-radius:10px}
.row+input,input+input,input+textarea,label+label,.row+.hint+input{margin-top:6px}
textarea{min-height:96px}
details{padding:0 14px}summary{padding:10px 0;font-size:13px}details label{margin:0 0 10px;font-size:13px}
.drop{padding:8px 14px;border-radius:10px;font-size:13px}
#files{margin-top:8px;gap:6px}#files span{padding:4px 10px;font-size:12px}.cnt{margin-top:6px;font-size:12px}
.go{padding:10px 14px}.from{font-size:12px}
button{padding:10px 28px;box-shadow:none}
h3{margin:18px 4px 6px;font-size:12px}
.log{padding:2px 0}.log li{padding:8px 14px;gap:10px}.log small,.log time{font-size:12px}
.toast{margin:0 0 10px;padding:10px 14px;border-radius:12px;font-size:13px}
.pop>div{padding:32px 44px}.pop i{width:64px;height:64px;font-size:34px}.pop b{font-size:26px}
@media(max-width:480px){section{padding:12px 12px 10px}}
.tips{margin-top:10px;font-size:13px}.tips summary{cursor:pointer;color:var(--sub);padding:8px 4px}.tips ol{margin:4px 0 0;padding:12px 14px 12px 30px;background:var(--card);border:1px solid var(--line);border-radius:12px;color:var(--sub)}.tips li{margin:0 0 8px}.tips b{color:var(--ink)}
</style>
<main><header><h1>메일 <span>보내기</span></h1><span><a href="/0/domains">🌐 내 도메인</a> · <a href="/0">‹ 관리자</a></span></header>
${msg && !ok ? `<p class="toast">${escapeHtml(msg)}</p>` : ''}
${ok ? `<div class="pop" id="pop" role="status"><div><i>✓</i><b>${escapeHtml(msg)}</b><small>화면을 누르면 닫힙니다</small></div></div>` : ''}
<form method="post" action="/0/mail" enctype="multipart/form-data">
<section><h2><i>1</i>누구 이름으로 보낼까요</h2>
<div class="row"><input name="id" value="${val('id')}" placeholder="영문 아이디 (예: hello)" required autocapitalize="off" autocomplete="off" maxlength="64"><span class="at">@</span><select name="domain">${DOMAINS.map((d) => `<option${d === dom ? ' selected' : ''}>${d}</option>`).join('')}</select></div>
<input name="name" value="${val('name')}" placeholder="보내는 이름 (한글 가능 · 선택)" maxlength="60">
<p class="hint">받는 사람에게 <b id="pv">아이디@${escapeHtml(dom)}</b> 로 보입니다 · 아이디는 영문만 · 한글은 이름 칸에</p></section>
<section><h2><i>2</i>누구에게 보낼까요</h2>
<input name="to" type="email" list="rc" inputmode="email" autocomplete="off" value="${val('to')}" placeholder="받는 사람 메일 주소" required><datalist id="rc">${rcpt}</datalist>
<p class="hint">한 명만 · 전에 보낸 주소는 목록으로 나옵니다</p></section>
<section><h2><i>3</i>무슨 내용인가요</h2>
<input name="subject" value="${val('subject')}" placeholder="제목" required maxlength="200">
<textarea name="text" placeholder="내용을 쓰세요" required>${val('text')}</textarea>
<p class="hint">쓰던 내용은 이 브라우저에 저장됩니다</p></section>
<section><h2><i>4</i>파일을 붙일까요 <small style="font-weight:400;color:var(--sub)">(선택)</small></h2>
<div class="row"><label class="drop" id="drop">파일 고르기 또는 끌어놓기<input type="file" name="files" multiple></label><span class="hint" style="margin:0">${MAX_FILES}개 · 합계 ${MAX_MB}MB · 눌러서 빼기</span></div>
<div id="files"></div><div class="cnt" id="cnt"></div></section>
<details${v.reply || v.html ? ' open' : ''}><summary>더 설정하기 (답장 주소 · HTML)</summary>
<label>답장 받을 주소<input name="reply" type="email" inputmode="email" value="${val('reply')}" placeholder="받는 사람이 답장하면 갈 곳 (비우면 보낸 주소)"></label>
<label class="chk"><input type="checkbox" name="html" value="1"${v.html ? ' checked' : ''}> 본문을 HTML 로 보내기 (태그를 서식으로 씁니다)</label></details>
<div class="go"><span class="from">Ctrl + Enter 로도 보냅니다</span><button>보내기</button></div>
</form>
${log.length ? `<h3>보낸 메일함 · 누르면 내용 보기</h3><ul class="log">${log.map(item).join('')}</ul>${TIPS}` : ''}</main>
<script>(function(){var q=function(s){return document.querySelector(s)},F=q('form'),id=F.id,t=F.text,fi=q('[type=file]'),l=q('#files'),d=q('#drop'),cnt=q('#cnt'),LIM=${MAX_MB}*1048576,KEEP=['id','name','reply'],DR=['to','subject','text'];
function ld(k){try{return JSON.parse(localStorage.getItem(k)||'{}')}catch(e){return{}}}
function sv(k,o){try{localStorage.setItem(k,JSON.stringify(o))}catch(e){}}
function tot(){var n=0;[].forEach.call(fi.files,function(x){n+=x.size});return n}
function pv(){id.setCustomValidity(/^[a-z0-9._+-]*$/i.test(id.value)?'':'영문 아이디만 됩니다. 한글은 보내는 이름 칸에 쓰세요');q('#pv').textContent=(id.value||'아이디')+'@'+F.domain.value;var n=tot();cnt.textContent=fi.files.length?'첨부 '+fi.files.length+'개 · '+(n/1048576).toFixed(1)+'MB / ${MAX_MB}MB':'';cnt.className='cnt'+(n>LIM?' over':'')}
var k=ld('mail-keep'),dr=ld('mail-draft');
${ok ? "try{localStorage.removeItem('mail-draft');dr={}}catch(e){}" : ""}
KEEP.concat(DR).forEach(function(n){var o=KEEP.indexOf(n)>=0?k:dr;if(o[n]&&!F[n].value)F[n].value=o[n]});
if(!${v.domain ? 'true' : 'false'}&&k.domain)F.domain.value=k.domain;
if(F.reply.value)q('details').open=true;
F.addEventListener('input',function(){pv();var a={domain:F.domain.value},b={};KEEP.forEach(function(n){a[n]=F[n].value});DR.forEach(function(n){b[n]=F[n].value});sv('mail-keep',a);sv('mail-draft',b)});
var dt=new DataTransfer();
function show(){l.innerHTML='';[].forEach.call(dt.files,function(x,i){var c=document.createElement('span');c.textContent=x.name+' · '+(x.size<1e5?Math.ceil(x.size/1024)+'KB':(x.size/1048576).toFixed(1)+'MB')+' ✕';c.title='빼기';c.onclick=function(){var n=new DataTransfer();[].forEach.call(dt.files,function(y,j){if(j!=i)n.items.add(y)});dt=n;fi.files=dt.files;show()};l.appendChild(c)});pv()}
function add(fs){[].forEach.call(fs,function(x){var dup=[].some.call(dt.files,function(y){return y.name==x.name&&y.size==x.size});if(!dup&&dt.files.length<${MAX_FILES})dt.items.add(x)});fi.files=dt.files;show()}
fi.onchange=function(){add(fi.files)};
d.ondragover=function(e){e.preventDefault();d.classList.add('on')};d.ondragleave=function(){d.classList.remove('on')};
d.ondrop=function(e){e.preventDefault();d.classList.remove('on');add(e.dataTransfer.files)};
F.onsubmit=function(e){if(tot()>LIM){e.preventDefault();alert('첨부 합계가 ${MAX_MB}MB 를 넘습니다. 파일을 빼 주세요.');return}var b=q('button');b.disabled=true;b.textContent='보내는 중'};
var po=q('#pop');if(po){var cl=function(){po.classList.add('off')};po.onclick=cl;setTimeout(cl,2800)}
document.onkeydown=function(e){if(e.key=='Escape'&&po)po.classList.add('off');if((e.ctrlKey||e.metaKey)&&e.key=='Enter'){e.preventDefault();F.requestSubmit()}};
[].forEach.call(document.querySelectorAll('.log li'),function(li){li.onclick=function(){location.href='?id='+li.dataset.n};li.onkeydown=function(e){if(e.key=='Enter')li.onclick()}});
F.domain.onchange=pv;pv();var e=[id,F.to,F.subject,t].filter(function(x){return!x.value})[0];if(e&&!${msg && !ok ? 'true' : 'false'})e.focus()})()</script></html>`,
    { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
  );
}

function detail(r) {
  const when = new Date(r.t + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>보낸 메일</title>
<style>
:root{color-scheme:light dark;--bg:#eef1f8;--card:#fff;--line:#e3e7f0;--ink:#171a24;--sub:#6a7286;--acc:#5b5bf0;--ok:#059669;--bad:#dc2626}
@media(prefers-color-scheme:dark){:root{--bg:#0d0f17;--card:#161a25;--line:#262c3b;--ink:#eef0f7;--sub:#97a0b5;--acc:#7c83ff;--ok:#34d399;--bad:#f87171}}
*{box-sizing:border-box}body{margin:0;padding:14px 12px 40px;background:var(--bg);color:var(--ink);font:14px/1.6 system-ui,-apple-system,"Segoe UI","Noto Sans KR",sans-serif}
main{max-width:560px;margin:0 auto}header{display:flex;justify-content:space-between;align-items:center;margin:0 2px 10px}h1{margin:0;font-size:20px}a{color:var(--sub);text-decoration:none}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 16px;margin-bottom:10px}
dl{margin:0}dl div{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}dl div:last-child{border:0}dt{flex:none;width:64px;color:var(--sub);font-size:12px;padding-top:2px}dd{margin:0;min-width:0;word-break:break-all}
.st{font-weight:700;color:var(--ok)}.st.bad{color:var(--bad)}pre{margin:0;white-space:pre-wrap;word-break:break-word;font:inherit;padding:10px 0}
.go{display:flex;gap:8px}.go a{flex:1;text-align:center;padding:11px;border-radius:10px;background:linear-gradient(135deg,#5b5bf0,#8b5cf6);color:#fff;font-weight:700}.go a+a{background:var(--card);color:var(--ink);border:1px solid var(--line)}
.tips{margin-top:10px;font-size:13px}.tips summary{cursor:pointer;color:var(--sub);padding:8px 4px}.tips ol{margin:4px 0 0;padding:12px 14px 12px 30px;background:var(--card);border:1px solid var(--line);border-radius:12px;color:var(--sub)}.tips li{margin:0 0 8px}.tips b{color:var(--ink)}
</style>
<main><header><h1>보낸 메일</h1><a href="/0/mail">‹ 메일 보내기</a></header>
<div class="card"><dl>
<div><dt>상태</dt><dd class="st${r.ok ? '' : ' bad'}">${r.ok ? '✓ 발송됨 (Cloudflare 가 받아 전달 중)' : '✕ 실패 ' + escapeHtml(r.err)}</dd></div>
<div><dt>시간</dt><dd>${when}</dd></div>
<div><dt>보낸 주소</dt><dd>${escapeHtml(r.from_addr)}</dd></div>
<div><dt>받는 사람</dt><dd>${escapeHtml(r.to_addr)}</dd></div>
<div><dt>제목</dt><dd>${escapeHtml(r.subject)}</dd></div>
<div><dt>첨부</dt><dd>${r.files ? r.files + '개 (파일 자체는 보관하지 않습니다)' : '없음'}</dd></div>
<div><dt>메시지 번호</dt><dd>${r.msgid ? escapeHtml(r.msgid) : '없음 (Cloudflare 기록에서 이 번호로 찾습니다)'}</dd></div>
<div><dt>내용</dt><dd><pre>${r.body ? escapeHtml(r.body) : '(보관된 본문이 없습니다)'}</pre></dd></div></dl></div>
<div class="go"><a href="/0/mail?re=${r.id}">이 내용으로 다시 쓰기</a><a href="/0/mail">닫기</a></div>
${TIPS}</main></html>`,
    { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
  );
}

async function recent(env) {
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS mails(id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER, from_addr TEXT, to_addr TEXT, subject TEXT, files INTEGER, ok INTEGER, err TEXT)').run();
    for (const c of ['body TEXT', 'msgid TEXT']) await env.DB.prepare(`ALTER TABLE mails ADD COLUMN ${c}`).run().catch(() => {}); // 이미 있으면 오류라 무시
    return (await env.DB.prepare('SELECT id,t,from_addr,to_addr,subject,files,ok,err FROM mails ORDER BY id DESC LIMIT 20').all()).results ?? [];
  } catch { return []; }
}

export async function mailRoute(request, url, env) {
  await loadDomains();
  if (request.method !== 'POST') {
    const n = Number(url.searchParams.get('id') || url.searchParams.get('re'));
    if (n) {
      await recent(env); // 표와 열이 없으면 만든다
      const r = await env.DB.prepare('SELECT * FROM mails WHERE id=?').bind(n).first().catch(() => null);
      if (r && url.searchParams.has('re')) { const [id, domain] = r.from_addr.split('@'); return view({ id, domain, to: r.to_addr, subject: r.subject, text: r.body ?? '' }, '', 200, await recent(env)); }
      if (r) return detail(r);
    }
    const d = url.searchParams.get('d');
    return view(DOMAINS.includes(d) ? { domain: d } : {}, url.searchParams.has('sent') ? '보냈습니다' : '', 200, await recent(env));
  }
  // 다른 사이트나 하위 도메인에서 쿠키를 타고 보내는 요청은 막는다
  if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 });
  const form = await request.formData();
  const files = form.getAll('files').filter((f) => typeof f !== 'string' && f.size > 0);
  const v = Object.fromEntries([...form].filter(([, x]) => typeof x === 'string').map(([k, x]) => [k, x.trim()]));
  const fail = async (msg, status) => view(v, files.length ? `${msg} · 첨부 파일은 다시 선택해 주세요` : msg, status, await recent(env));
  if (files.length > MAX_FILES) return fail(`첨부는 ${MAX_FILES}개까지입니다`, 400);
  if (files.reduce((n, f) => n + f.size, 0) > MAX_MB * 1048576) return fail(`첨부 합계는 ${MAX_MB}MB까지입니다`, 400);
  if (!env.EMAIL) return fail('EMAIL 바인딩이 없습니다', 500);
  if (!/^[a-z0-9._+-]{1,64}$/i.test(v.id ?? '') || !DOMAINS.includes(v.domain)) return fail('아이디는 영문과 숫자와 . _ + - 만 됩니다 (한글은 보내는 이름에 쓰세요). 도메인은 목록에서 고릅니다', 400);
  const from = `${v.id}@${v.domain}`;
  const name = (v.name ?? '').replace(/["<>\\\r\n]/g, '');
  let err = '', msgid = '';
  try {
    const out = await env.EMAIL.send({
      from: name ? { email: from, name } : from, to: v.to, subject: v.subject, [v.html ? 'html' : 'text']: v.text,
      ...(v.reply && { replyTo: v.reply }),
      attachments: await Promise.all(files.map(async (f) => ({ filename: f.name, type: f.type || 'application/octet-stream', disposition: 'attachment', content: await f.arrayBuffer() }))),
    });
    msgid = out?.messageId ?? '';
  } catch (e) {
    err = `${e.code ?? ''} ${e.message}`.slice(0, 200);
  }
  await recent(env); // 표가 없으면 만든다
  await env.DB.prepare('INSERT INTO mails(t,from_addr,to_addr,subject,files,ok,err,body,msgid) VALUES(?,?,?,?,?,?,?,?,?)').bind(Date.now(), from, v.to, v.subject, files.length, err ? 0 : 1, err, (v.text ?? '').slice(0, 100000), msgid).run().catch(() => {});
  if (err) return fail(`발송 실패 ${err}`, 502);
  return new Response(null, { status: 303, headers: { location: '/0/mail?sent=1' } });
}

// 작성 일시: 2026-12-06 16:05 — 관리자: 내 도메인 목록 /0/domains. vuty.kr 에 사이트를 더하면 여기에도 자동으로 들어온다
export async function domainsPage() {
  await loadDomains();
  const list = [...DOMAINS].sort();
  const rows = list.map((d) => `<li><a href="https://${escapeHtml(d)}" target="_blank" rel="noopener">${escapeHtml(d)}</a><a class="m" href="/0/mail?d=${encodeURIComponent(d)}">메일</a></li>`).join('');
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>내 도메인</title>
<style>
:root{color-scheme:light dark;--bg:#eef1f8;--card:#fff;--line:#e3e7f0;--ink:#171a24;--sub:#6a7286}
@media(prefers-color-scheme:dark){:root{--bg:#0d0f17;--card:#161a25;--line:#262c3b;--ink:#eef0f7;--sub:#97a0b5}}
*{box-sizing:border-box}body{margin:0;padding:14px 12px 40px;background:var(--bg);color:var(--ink);font:14px/1.6 system-ui,-apple-system,"Segoe UI","Noto Sans KR",sans-serif}
main{max-width:560px;margin:0 auto}header{display:flex;justify-content:space-between;align-items:center;margin:0 2px 10px}h1{margin:0;font-size:20px}a{color:var(--sub);text-decoration:none}
ul{list-style:none;margin:0;padding:4px 16px;background:var(--card);border:1px solid var(--line);border-radius:14px}li{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line)}li:last-child{border:0}li a:first-child{color:var(--ink);font-weight:600}.m{font-size:12px}
p{color:var(--sub);font-size:12px;margin:10px 4px}
</style>
<main><header><h1>내 도메인 ${list.length}개</h1><a href="/0">‹ 관리자</a></header>
<ul>${rows}</ul>
<p>vuty.kr 에 새 사이트를 등록하면 10분 안에 여기에 자동으로 나타납니다. usb.kr 과 scsi.kr 은 고정입니다.</p></main></html>`,
    { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
  );
}
