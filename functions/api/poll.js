// 두 가지 가운데 하나를 고르는 투표(2026-12-07 사용자: "영상이 그전이 낫다와 지금이 낫다 두 가지로").
// D1(바인딩 DB)이 없으면 { ok:false } 만 돌려준다. 한 사람이 투표 하나에 한 번, 고친 뒤에는 못 바꾼다.
// 개인정보: IP 는 저장하지 않는다. IP+투표 이름+브라우저 종류를 한 방향으로 섞은 값만 두고, 투표를 닫을 때 지운다.
const POLLS = { style5: 1, 't:style5': 1 };
const PICKS = ['a', 'b'];
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS poll_vote (poll TEXT NOT NULL, who TEXT NOT NULL, pick TEXT NOT NULL, PRIMARY KEY (poll, who))'),
    db.prepare('CREATE TABLE IF NOT EXISTS poll_total (poll TEXT NOT NULL, pick TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (poll, pick))'),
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
const whoOf = (request, poll) => hashOf((request.headers.get('cf-connecting-ip') || '') + '|poll|' + poll + '|' + (request.headers.get('user-agent') || '').slice(0, 120));
async function state(db, poll, who) {
  const { results } = await db.prepare('SELECT pick, n FROM poll_total WHERE poll = ?').bind(poll).all();
  const totals = { a: 0, b: 0 };
  for (const r of results || []) if (PICKS.includes(r.pick)) totals[r.pick] = r.n;
  const mine = await db.prepare('SELECT pick FROM poll_vote WHERE poll = ? AND who = ?').bind(poll, who).first();
  return { ok: true, totals, mine: mine ? mine.pick : null };
}
export async function onRequestGet({ request, env }) {
  const poll = new URL(request.url).searchParams.get('p') || '';
  if (!env.DB || !POLLS[poll]) return json({ ok: false, totals: { a: 0, b: 0 }, mine: null });
  const who = await whoOf(request, poll);
  return json(await withTables(env.DB, () => state(env.DB, poll, who)));
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const poll = String(body.p || ''), pick = String(body.pick || '');
  if (!POLLS[poll] || !PICKS.includes(pick)) return json({ ok: false, error: 'bad' }, 400);
  const who = await whoOf(request, poll), db = env.DB;
  return withTables(db, async () => {
    const r = await db.prepare('INSERT OR IGNORE INTO poll_vote (poll, who, pick) VALUES (?, ?, ?)').bind(poll, who, pick).run();
    if (r.meta && r.meta.changes) await db.prepare('INSERT INTO poll_total (poll, pick, n) VALUES (?, ?, 1) ON CONFLICT(poll, pick) DO UPDATE SET n = n + 1').bind(poll, pick).run();
    return json({ ...(await state(db, poll, who)), added: !!(r.meta && r.meta.changes) });
  });
}
