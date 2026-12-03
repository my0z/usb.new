// ---------- 메일 발송 /0/mail (Cloudflare Email Service) — 작업: 2026-12-03 21:22 ----------
// 작성 일시: 2026-12-03 18:57 — Cloudflare 에 올린 도메인이면 어느 주소로든 보낸다. send_email 바인딩 EMAIL 과 시크릿 ADMIN_KEY 가 있어야 한다.
import { escapeHtml, htmlResponse } from './html.js';

// 보낼 수 있는 도메인. Cloudflare Email Service 에 올린 것만 실제로 나간다. 도메인을 더하면 여기에 적는다
const DOMAINS = ['usb.kr', 'bodcar.com', 'vuty.kr', 'seareal.kr', 'zakgong.com', 'scsi.kr'];
const MAX_FILES = 10;
const MAX_MB = 24; // Cloudflare 한도는 본문 포함 합계 25MiB

function view(v, msg, status = 200, log = []) {
  const input = (name, label, extra = '') => `<label>${label}<input name="${name}" value="${escapeHtml(v[name] ?? '')}" ${extra}></label>`;
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메일 보내기</title>
<style>
:root{color-scheme:light dark;--bg:#f4f5f7;--card:#fff;--line:#d9dce1;--ink:#16181d;--sub:#6b7280;--acc:#2563eb}
@media(prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--line:#2b303a;--ink:#eceef2;--sub:#9aa1ad;--acc:#60a5fa}}
*{box-sizing:border-box}
body{margin:0;padding:24px 16px;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:560px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:24px}
a{color:var(--sub);text-decoration:none;font-size:14px}h1{margin:8px 0 20px;font-size:22px}
label{display:block;margin:0 0 14px;font-size:13px;color:var(--sub)}
input,textarea{display:block;width:100%;margin-top:6px;padding:11px 12px;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:10px}
input:focus,textarea:focus{outline:2px solid var(--acc);border-color:transparent}
textarea{resize:vertical;min-height:180px}
.row{display:grid;grid-template-columns:1fr 150px;gap:10px}select{display:block;width:100%;margin-top:6px;padding:11px 12px;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:10px}
.chk{display:flex;gap:8px;align-items:center}.chk input{width:auto;margin:0}
h2{margin:28px 0 8px;font-size:16px}.log{list-style:none;margin:0;padding:0}.log li{padding:8px 0;border-top:1px solid var(--line)}.log small{display:block;color:var(--sub)}.log .bad b{color:#dc2626}
button{width:100%;padding:13px;font:inherit;font-weight:600;color:#fff;background:var(--acc);border:0;border-radius:10px;cursor:pointer}
.msg{margin:0 0 16px;padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--line);font-weight:600}
</style>
<main><a href="/0">‹ 관리자</a><h1>메일 보내기</h1>${msg ? `<p class="msg">${escapeHtml(msg)}</p>` : ''}
<form method="post" action="/0/mail" enctype="multipart/form-data">
<div class="row">${input('id', '보내는 아이디', 'required autocapitalize="off" maxlength="64"')}<label>도메인<select name="domain">${DOMAINS.map((d) => `<option${v.domain === d ? ' selected' : ''}>${d}</option>`).join('')}</select></label></div>
${input('name', '보내는 이름 (선택)', 'maxlength="60"')}
${input('to', '받는 사람', 'type="email" required')}
${input('reply', '답장 받을 주소 (선택)', 'type="email"')}
${input('subject', '제목', 'required maxlength="200"')}
<label>본문<textarea name="text" rows="10" required>${escapeHtml(v.text ?? '')}</textarea></label>
<label class="chk"><input type="checkbox" name="html" value="1"${v.html ? ' checked' : ''}> 본문을 HTML 로 보내기</label>
<label>파일 첨부 (최대 ${MAX_FILES}개 · 합계 ${MAX_MB}MB)<input type="file" name="files" multiple></label>
<button>보내기</button></form>${log.length ? `<h2>최근 보낸 메일</h2><ul class="log">${log.map((r) => `<li class="${r.ok ? '' : 'bad'}"><b>${escapeHtml(r.subject)}</b><small>${escapeHtml(r.from_addr)} → ${escapeHtml(r.to_addr)} · ${new Date(r.t + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')}${r.files ? ` · 첨부 ${r.files}` : ''}${r.ok ? '' : ` · 실패 ${escapeHtml(r.err)}`}</small></li>`).join('')}</ul>` : ''}</main></html>`,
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
  if (!/^[a-z0-9._+-]{1,64}$/i.test(v.id ?? '') || !DOMAINS.includes(v.domain)) return fail('아이디는 영문과 숫자와 . _ + - 만 되고 도메인은 목록에서 고릅니다', 400);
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
