// 상점 클릭 세기(2026-12-10 사용자: "우리 사이트에 클릭 세는 기능 넣자").
// POST {p: 'home'|'map', a: 'open'|'go', k: 가게·물건 이름} → 하루(한국 시간)·주소(main/test)·쪽·동작·물건마다 n(전체 클릭)과 u(그날 처음 누른 사람 수)를 더한다.
//   open = 3D 지도에서 가게를 눌러 간판 카드를 연 것, go = 쿠팡으로 넘어가는 단추·상품 상자를 누른 것.
// GET ?days=14 → 날짜별 줄과 물건별 합계. 숫자만 있고 개인 정보는 없다.
// 개인정보: visit.js 처럼 IP 는 저장하지 않는다. IP+날짜+브라우저 종류를 한 방향으로 섞은 값만 이틀 동안 두고 지운다.
const KST = 9 * 3600 * 1000;
const dayOf = (t) => new Date(t + KST).toISOString().slice(0, 10);
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const PAGES = ['home', 'map'], ACTS = ['open', 'go', 'card']; // card = 지도에서 주민증 저장(2026-12-13 사용자 "응"), k 는 나라(yt·tt·ig)
// 숫자는 사용자만 본다(2026-12-10 "나만 알면 되는거야"). 열쇠는 instagram/click_key.env 에만 있고, 여기에는 그 SHA-256 값만 둔다. 맞는 ?key 가 없으면 404
const KEY_SHA = '6bd4646fd6f2a2e16f8a22b21cf0651d8904bdc1161582027d3412f6ef31a264';

async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS click_day (day TEXT NOT NULL, site TEXT NOT NULL, page TEXT NOT NULL, act TEXT NOT NULL, item TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, u INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, site, page, act, item))'),
    db.prepare('CREATE TABLE IF NOT EXISTS click_seen (day TEXT NOT NULL, who TEXT NOT NULL, key TEXT NOT NULL, PRIMARY KEY (day, who, key))'),
  ]);
}
async function withTables(db, fn) {
  try { return await fn(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await setup(db); return await fn();
  }
}
async function hashOf(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false });
  let body = {};
  try { body = JSON.parse(await request.text()); } catch (e) {} // sendBeacon 은 글자로 보낸다
  const page = String(body.p || ''), act = String(body.a || ''), item = String(body.k || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
  if (!PAGES.includes(page) || !ACTS.includes(act) || !item) return json({ ok: false }, 400);
  const host = new URL(request.url).hostname, site = /^test\.|localhost|127\.0\.0\.1/.test(host) ? 'test' : 'main';
  const now = Date.now(), day = dayOf(now), old = dayOf(now - 2 * 86400000);
  const who = await hashOf((request.headers.get('cf-connecting-ip') || '') + '|' + day + '|' + (request.headers.get('user-agent') || '').slice(0, 120));
  const db = env.DB;
  return withTables(db, async () => {
    const r = await db.prepare('INSERT OR IGNORE INTO click_seen (day, who, key) VALUES (?, ?, ?)').bind(day, who, [site, page, act, item].join('|')).run();
    const first = r.meta && r.meta.changes ? 1 : 0;
    await db.batch([
      db.prepare('INSERT INTO click_day (day, site, page, act, item, n, u) VALUES (?, ?, ?, ?, ?, 1, ?) ON CONFLICT(day, site, page, act, item) DO UPDATE SET n = n + 1, u = u + excluded.u').bind(day, site, page, act, item, first),
      db.prepare('DELETE FROM click_seen WHERE day < ?').bind(old),
    ]);
    return json({ ok: true });
  });
}

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(q.get('key') || ''));
  if ([...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('') !== KEY_SHA) return new Response('not found', { status: 404 });
  if (!env.DB) return json({ ok: false });
  const days = Math.max(1, Math.min(90, +q.get('days') || 14));
  const from = dayOf(Date.now() - (days - 1) * 86400000), site = q.get('site') === 'test' ? 'test' : 'main';
  return withTables(env.DB, async () => {
    const { results } = await env.DB.prepare('SELECT day, page, act, item, n, u FROM click_day WHERE day >= ? AND site = ? ORDER BY day DESC, n DESC').bind(from, site).all();
    const items = {};
    const cards = {};
    for (const r of results || []) {
      if (r.act === 'card') { const o = cards[r.item] || (cards[r.item] = { nation: r.item, n: 0, people: 0 }); o.n += r.n; o.people += r.u; continue; }
      const k = r.item, o = items[k] || (items[k] = { item: k, open: 0, go: 0, people: 0 }); o[r.act] += r.n; if (r.act === 'go') o.people += r.u;
    }
    return json({ ok: true, site, from, rows: results || [], items: Object.values(items).sort((a, b) => b.go - a.go || b.open - a.open), cards: Object.values(cards) });
  });
}
