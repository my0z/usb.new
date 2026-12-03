// ---------- 메일 발송 /0/mail (Resend) — 작업: 2026-12-03 21:06 ----------
// 작성 일시: 2026-12-03 18:57 — 아무아이디@usb.kr 로 보낸다. 시크릿 RESEND_API_KEY 와 ADMIN_KEY 가 있어야 한다.
import { escapeHtml, htmlResponse } from './html.js';

const DOMAIN = 'usb.kr';
const MAX_FILES = 10;
const MAX_MB = 25; // shortcut: Resend 한도 40MB 중 base64 부풀림과 워커 메모리를 감안한 값, 더 크게 하려면 R2 링크로 바꾼다

function view(v, msg, status = 200) {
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
button{width:100%;padding:13px;font:inherit;font-weight:600;color:#fff;background:var(--acc);border:0;border-radius:10px;cursor:pointer}
.msg{margin:0 0 16px;padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--line);font-weight:600}
</style>
<main><a href="/0">‹ 관리자</a><h1>메일 보내기</h1>${msg ? `<p class="msg">${escapeHtml(msg)}</p>` : ''}
<form method="post" action="/0/mail" enctype="multipart/form-data">
${input('from', `보내는 아이디 (@${DOMAIN})`, 'required autocapitalize="off" maxlength="64"')}
${input('name', '보내는 이름 (선택)', 'maxlength="60"')}
${input('to', '받는 사람', 'type="email" required')}
${input('subject', '제목', 'required maxlength="200"')}
<label>본문<textarea name="text" rows="10" required>${escapeHtml(v.text ?? '')}</textarea></label>
<label>파일 첨부 (최대 ${MAX_FILES}개 · 합계 ${MAX_MB}MB)<input type="file" name="files" multiple></label>
<button>보내기</button></form></main></html>`,
    { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
  );
}

export async function mailRoute(request, url, env) {
  if (request.method !== 'POST') return view({}, url.searchParams.has('sent') ? '보냈습니다' : '');
  // 다른 사이트나 하위 도메인에서 쿠키를 타고 보내는 요청은 막는다
  if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 });
  const form = await request.formData();
  const files = form.getAll('files').filter((f) => typeof f !== 'string' && f.size > 0);
  const v = Object.fromEntries([...form].filter(([, x]) => typeof x === 'string').map(([k, x]) => [k, x.trim()]));
  if (files.length > MAX_FILES) return view(v, `첨부는 ${MAX_FILES}개까지입니다`, 400);
  if (files.reduce((n, f) => n + f.size, 0) > MAX_MB * 1048576) return view(v, `첨부 합계는 ${MAX_MB}MB까지입니다`, 400);
  if (!env.RESEND_API_KEY) return view(v, 'RESEND_API_KEY 시크릿이 없습니다', 500);
  if (!/^[a-z0-9._+-]{1,64}$/i.test(v.from ?? '')) return view(v, '아이디는 영문과 숫자와 . _ + - 만 됩니다', 400);
  const name = (v.name ?? '').replace(/["<>\\\r\n]/g, '');
  const address = `${v.from}@${DOMAIN}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: name ? `"${name}" <${address}>` : address, to: [v.to], subject: v.subject, text: v.text,
      attachments: await Promise.all(files.map(async (f) => ({ filename: f.name, content: toBase64(await f.arrayBuffer()) }))) }),
  });
  if (!res.ok) return view(v, `발송 실패 ${res.status}: ${(await res.text()).slice(0, 200)}`, 502);
  return new Response(null, { status: 303, headers: { location: '/0/mail?sent=1' } });
}

function toBase64(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
