/**
 * 작업: 2026-12-29 05:53 (KST) · 배너와 숏폼의 영상과 그림은 백업에서 뺀다 (크고 다시 만들 수 있고 글자로 저장하면 깨진다)
 * 매일 사이트 데이터를 VM 디스크에 백업한다 (KV 의 글과 상품과 목록 + D1 표 · 방문 기록 hits 는 크기가 커서 최근 30일만).
 * 위치 ~/backups/날짜/ 에 gzip 으로 쌓고 14일이 지난 폴더는 지운다. 읽기만 하고 Cloudflare 에는 아무것도 쓰지 않는다.
 * 사용법: node generator/backup.js [--dry-run]
 */
import { mkdirSync, writeFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEnv } from './lib/env.js';

loadEnv();
const API = 'https://api.cloudflare.com/client/v4';
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID, H = { Authorization: `Bearer ${process.env.BACKUP_CF_TOKEN || process.env.CLOUDFLARE_API_TOKEN}` }; // 백업 전용 읽기 토큰(KV 읽기 · D1 읽기)이 있으면 그것을 쓴다
const ROOT = process.env.BACKUP_DIR || join(homedir(), 'backups');
const dry = process.argv.includes('--dry-run');
const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const dir = join(ROOT, day);
const get = async u => { const r = await fetch(API + u, { headers: H, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${u} ${r.status}`); return r; };
const save = (name, text) => { if (!dry) writeFileSync(join(dir, name + '.gz'), gzipSync(text)); };
const ok = [], bad = [];

const MEDIA = /^(live:(img|vid)|shorts:vid):/; // 배너와 숏폼 파일 (목록인 live:index 와 shorts:index 는 백업한다)
async function kvDump(ns) {
  const keys = []; let cursor = '';
  do { const j = await (await get(`/accounts/${ACC}/storage/kv/namespaces/${ns.id}/keys?limit=1000${cursor ? '&cursor=' + cursor : ''}`)).json(); keys.push(...j.result.map(k => k.name).filter(k => !MEDIA.test(k))); cursor = j.result_info && j.result_info.cursor || ''; } while (cursor);
  const out = {};
  for (let i = 0; i < keys.length; i += 100) { // 100개씩 한 번에 받는다 (글이 많은 저장소도 빠르다)
    const part = keys.slice(i, i + 100);
    try {
      const r = await fetch(`${API}/accounts/${ACC}/storage/kv/namespaces/${ns.id}/bulk/get`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ keys: part }), signal: AbortSignal.timeout(60000) });
      const j = await r.json();
      if (!j.success) throw new Error('bulk');
      Object.assign(out, j.result.values || {});
    } catch (e) { for (const k of part) { try { out[k] = await (await get(`/accounts/${ACC}/storage/kv/namespaces/${ns.id}/values/${encodeURIComponent(k)}`)).text(); } catch (e2) { out[k] = null; } } }
  }
  save(`kv-${ns.title.replace(/[^\w.-]/g, '_')}.json`, JSON.stringify(out));
  return keys.length;
}

async function d1q(id, sql) {
  const r = await fetch(`${API}/accounts/${ACC}/d1/database/${id}/query`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ sql }), signal: AbortSignal.timeout(60000) });
  const j = await r.json(); if (!j.success) throw new Error(JSON.stringify(j.errors).slice(0, 120));
  return j.result[0].results;
}
async function d1Dump(db) {
  const tables = (await d1q(db.uuid, "select name from sqlite_master where type='table' and name not like 'sqlite_%' and name not like '_cf_%'")).map(x => x.name);
  const lines = [];
  for (const t of tables) {
    const cut = t === 'hits' ? ` where t >= ${Date.now() - 30 * 86400e3}` : '';
    for (let off = 0; ; off += 5000) {
      let rows; try { rows = await d1q(db.uuid, `select * from "${t}"${cut} limit 5000 offset ${off}`); } catch (e) { if (cut) { rows = off ? [] : await d1q(db.uuid, `select * from "${t}" order by rowid desc limit 5000`); } else throw e; }
      for (const r of rows) lines.push(JSON.stringify({ t, r }));
      if (rows.length < 5000 || (cut && off >= 5000)) break;
    }
  }
  save(`d1-${db.name}.jsonl`, lines.join('\n'));
  return lines.length;
}

(async () => {
  if (!ACC || !process.env.CLOUDFLARE_API_TOKEN) throw new Error('CLOUDFLARE_ACCOUNT_ID 와 CLOUDFLARE_API_TOKEN 이 필요하다');
  if (!dry) mkdirSync(dir, { recursive: true });
  const nss = (await (await get(`/accounts/${ACC}/storage/kv/namespaces?per_page=100`)).json()).result.filter(n => /^(vutykr|bodcar|seareal|new-usb|usbkr)/.test(n.title) || n.title === 'i-data');
  for (const n of nss) { try { ok.push(`kv ${n.title} ${await kvDump(n)}키`); } catch (e) { bad.push(`kv ${n.title} ${e.message}`); } }
  let dbs = [];
  try { dbs = (await (await get(`/accounts/${ACC}/d1/database?per_page=100`)).json()).result.filter(d => /^(vutykr|bodcar|seareal|new-usb|usb)/.test(d.name)); }
  catch (e) { bad.push(`d1 목록 ${e.message.slice(-40)} — 토큰에 D1 읽기 권한이 없다 (Cloudflare 토큰 화면에서 계정 D1 읽기 권한을 더한다)`); }
  for (const d of dbs) { try { ok.push(`d1 ${d.name} ${await d1Dump(d)}행`); } catch (e) { bad.push(`d1 ${d.name} ${e.message}`); } }
  console.log(day, '백업 완료', ok.length, '건', ok.join(' | '));
  if (bad.length) console.warn('실패', bad.join(' | '));
  if (!dry) for (const f of readdirSync(ROOT)) { const p = join(ROOT, f); if (/^\d{4}-\d\d-\d\d$/.test(f) && Date.now() - statSync(p).mtimeMs > 14 * 86400e3) rmSync(p, { recursive: true, force: true }); }
})();
