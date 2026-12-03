// ---------- 메일 발송 /0/mail (Cloudflare Email Service) — 작업: 2026-12-03 21:41 ----------
// 작성 일시: 2026-12-03 18:57 — Cloudflare 에 올린 도메인이면 어느 주소로든 보낸다. send_email 바인딩 EMAIL 과 시크릿 ADMIN_KEY 가 있어야 한다.
import { escapeHtml, htmlResponse } from './html.js';

// 보낼 수 있는 도메인. Cloudflare Email Service 에 올린 것만 실제로 나간다. 도메인을 더하면 여기에 적는다
const DOMAINS = ['usb.kr', 'bodcar.com', 'vuty.kr', 'seareal.kr', 'zakgong.com', 'scsi.kr'];
const MAX_FILES = 10;
const MAX_MB = 24; // Cloudflare 한도는 본문 포함 합계 25MiB

function view(v, msg, status = 200, log = []) {
  const val = (n) => escapeHtml(v[n] ?? '');
  const ok = /^보냈/.test(msg);
  const item = (r) => `<li class="${r.ok ? '' : 'bad'}"><i></i><div><b>${escapeHtml(r.subject)}</b><small>${escapeHtml(r.from_addr)} → ${escapeHtml(r.to_addr)}${r.files ? ` · 첨부 ${r.files}` : ''}${r.ok ? '' : ` · ${escapeHtml(r.err)}`}</small></div><time>${new Date(r.t + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')}</time></li>`;
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메일 보내기</title>
<style>
:root{color-scheme:light dark;--bg:#eef0f4;--card:#fff;--line:#e3e6ec;--ink:#14171f;--sub:#6b7280;--acc:#4f46e5;--acc2:#7c3aed;--ok:#059669;--bad:#dc2626;--soft:#f6f7fa}
@media(prefers-color-scheme:dark){:root{--bg:#0b0d12;--card:#151821;--line:#262b38;--ink:#eef0f5;--sub:#8e96a6;--acc:#818cf8;--acc2:#a78bfa;--ok:#34d399;--bad:#f87171;--soft:#1b1f2a}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:28px 16px 48px;background:radial-gradient(900px 400px at 50% -120px,color-mix(in srgb,var(--acc) 18%,transparent),transparent),var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:640px;margin:0 auto}
header{display:flex;align-items:center;justify-content:space-between;margin:0 4px 14px}
header a{color:var(--sub);text-decoration:none;font-size:14px}header a:hover{color:var(--ink)}
h1{margin:0;font-size:20px;letter-spacing:-.3px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;box-shadow:0 10px 30px -12px rgba(20,23,31,.18);overflow:hidden}
.toast{margin:0 0 14px;padding:12px 14px;border-radius:12px;font-weight:600;border:1px solid var(--bad);color:var(--bad);background:color-mix(in srgb,var(--bad) 10%,var(--card))}
.toast.ok{border-color:var(--ok);color:var(--ok);background:color-mix(in srgb,var(--ok) 10%,var(--card))}
.f{display:flex;align-items:center;gap:12px;padding:0 18px;border-bottom:1px solid var(--line)}
.f>span{flex:none;width:58px;font-size:13px;color:var(--sub)}
.f input,.f select{flex:1;min-width:0;padding:15px 0;font:inherit;color:var(--ink);background:none;border:0;outline:0}
.f:focus-within{background:var(--soft)}
.f .at{flex:none;color:var(--sub)}
.f select{flex:none;max-width:170px;padding:7px 10px;margin-left:2px;border:1px solid var(--line);border-radius:999px;background:var(--soft);cursor:pointer}
textarea{display:block;width:100%;min-height:220px;padding:16px 18px;font:inherit;color:var(--ink);background:none;border:0;outline:0;resize:vertical}
textarea:focus{background:var(--soft)}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid var(--line);background:var(--soft)}
.drop{display:flex;align-items:center;gap:8px;padding:8px 14px;border:1.5px dashed var(--line);border-radius:999px;color:var(--sub);font-size:13px;cursor:pointer}
.drop:hover,.drop.on{border-color:var(--acc);color:var(--acc)}.drop input{display:none}
.chk{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--sub);cursor:pointer}.chk input{accent-color:var(--acc)}
#files{display:flex;flex-wrap:wrap;gap:6px;padding:0 18px}
#files span{padding:4px 10px;border-radius:999px;font-size:12px;background:var(--soft);border:1px solid var(--line)}
#files:not(:empty){padding:12px 18px 0}
button{margin-left:auto;padding:11px 26px;font:inherit;font-weight:700;color:#fff;background:linear-gradient(135deg,var(--acc),var(--acc2));border:0;border-radius:999px;cursor:pointer;box-shadow:0 6px 16px -6px var(--acc);transition:transform .1s}
button:hover{transform:translateY(-1px)}button:active{transform:none}button:disabled{opacity:.6}
h2{margin:30px 4px 10px;font-size:14px;color:var(--sub);font-weight:600}
.log{list-style:none;margin:0;padding:0}
.log li{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line)}.log li:last-child{border:0}
.log i{flex:none;width:9px;height:9px;border-radius:50%;background:var(--ok)}.log .bad i{background:var(--bad)}
.log div{flex:1;min-width:0}.log b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.log small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--sub)}.log time{flex:none;font-size:12px;color:var(--sub)}
@media(max-width:480px){.f>span{width:46px}.f select{max-width:120px}}
</style>
<main><header><h1>✉️ 메일 보내기</h1><a href="/0">‹ 관리자</a></header>
${msg ? `<p class="toast${ok ? ' ok' : ''}">${escapeHtml(msg)}</p>` : ''}
<form class="card" method="post" action="/0/mail" enctype="multipart/form-data">
<label class="f"><span>보내는</span><input name="id" value="${val('id')}" placeholder="아이디" required autocapitalize="off" maxlength="64"><b class="at">@</b><select name="domain">${DOMAINS.map((d) => `<option${v.domain === d ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
<label class="f"><span>이름</span><input name="name" value="${val('name')}" placeholder="보내는 이름 (선택)" maxlength="60"></label>
<label class="f"><span>받는 사람</span><input name="to" type="email" value="${val('to')}" placeholder="name@example.com" required></label>
<label class="f"><span>답장</span><input name="reply" type="email" value="${val('reply')}" placeholder="답장 받을 주소 (선택)"></label>
<label class="f"><span>제목</span><input name="subject" value="${val('subject')}" placeholder="제목" required maxlength="200"></label>
<textarea name="text" placeholder="내용을 쓰세요" required>${val('text')}</textarea>
<div id="files"></div>
<div class="bar"><label class="drop" id="drop">📎 파일 첨부 (${MAX_FILES}개 · ${MAX_MB}MB)<input type="file" name="files" multiple></label>
<label class="chk"><input type="checkbox" name="html" value="1"${v.html ? ' checked' : ''}> HTML</label><button>보내기</button></div>
</form>
${log.length ? `<h2>최근 보낸 메일</h2><ul class="log card">${log.map(item).join('')}</ul>` : ''}</main>
<script>var f=document.querySelector('[type=file]'),l=document.getElementById('files'),d=document.getElementById('drop');
f.onchange=function(){l.innerHTML='';[].forEach.call(f.files,function(x){var s=document.createElement('span');s.textContent=x.name+' · '+(x.size/1048576<.1?Math.ceil(x.size/1024)+'KB':(x.size/1048576).toFixed(1)+'MB');l.appendChild(s)})};
d.ondragover=function(e){e.preventDefault();d.classList.add('on')};d.ondragleave=function(){d.classList.remove('on')};
d.ondrop=function(e){e.preventDefault();d.classList.remove('on');f.files=e.dataTransfer.files;f.onchange()};
document.querySelector('form').onsubmit=function(){this.querySelector('button').disabled=true}</script></html>`,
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
