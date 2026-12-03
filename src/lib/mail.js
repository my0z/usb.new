// ---------- 메일 발송 /0/mail (Resend) — 작업: 2026-12-03 18:57 ----------
// 작성 일시: 2026-12-03 18:57 — 아무아이디@usb.kr 로 보낸다. 시크릿 RESEND_API_KEY 와 ADMIN_KEY 가 있어야 한다.
import { escapeHtml, htmlResponse } from './html.js';

const DOMAIN = 'usb.kr';

function view(v, msg, status = 200) {
  const input = (name, label, extra = '') => `<label>${label}<input name="${name}" value="${escapeHtml(v[name] ?? '')}" ${extra}></label>`;
  return htmlResponse(
    `<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메일 보내기</title>
<style>body{font:16px system-ui;max-width:560px;margin:0 auto;padding:16px}label{display:block;margin:0 0 12px}input,textarea,button{display:block;box-sizing:border-box;width:100%;font:inherit;padding:10px;margin-top:4px}</style>
<p><a href="/0">‹ 관리자</a></p><h1>메일 보내기</h1>${msg ? `<p><b>${escapeHtml(msg)}</b></p>` : ''}
<form method="post" action="/0/mail">
${input('from', `보내는 아이디 (@${DOMAIN})`, 'required autocapitalize="off" maxlength="64"')}
${input('name', '보내는 이름 (선택)', 'maxlength="60"')}
${input('to', '받는 사람', 'type="email" required')}
${input('subject', '제목', 'required maxlength="200"')}
<label>본문<textarea name="text" rows="10" required>${escapeHtml(v.text ?? '')}</textarea></label>
<button>보내기</button></form></html>`,
    { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } },
  );
}

export async function mailRoute(request, url, env) {
  if (request.method !== 'POST') return view({}, url.searchParams.has('sent') ? '보냈습니다' : '');
  // 다른 사이트나 하위 도메인에서 쿠키를 타고 보내는 요청은 막는다
  if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 });
  const v = Object.fromEntries([...(await request.formData())].map(([k, x]) => [k, String(x).trim()]));
  if (!env.RESEND_API_KEY) return view(v, 'RESEND_API_KEY 시크릿이 없습니다', 500);
  if (!/^[a-z0-9._+-]{1,64}$/i.test(v.from ?? '')) return view(v, '아이디는 영문과 숫자와 . _ + - 만 됩니다', 400);
  const name = (v.name ?? '').replace(/["<>\\\r\n]/g, '');
  const address = `${v.from}@${DOMAIN}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: name ? `"${name}" <${address}>` : address, to: [v.to], subject: v.subject, text: v.text }),
  });
  if (!res.ok) return view(v, `발송 실패 ${res.status}: ${(await res.text()).slice(0, 200)}`, 502);
  return new Response(null, { status: 303, headers: { location: '/0/mail?sent=1' } });
}
