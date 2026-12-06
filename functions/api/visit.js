// 매일 방문 기여: 한 사람이 하루(한국 시간) 한 번, 고른 나라에 발전도를 아주 조금 보탠다.
// D1 데이터베이스(바인딩 이름 DB)가 있어야 한다. 없으면 { ok:false } 만 돌려주고 지도는 그대로 돈다.
// 개인정보: IP 는 저장하지 않는다. IP+날짜+브라우저 종류를 한 방향으로 섞은 값(매일 바뀜)만 이틀 동안 두고 지운다.
const NATIONS = ['yt', 'tt', 'ig'];
const KST = 9 * 3600 * 1000;
const dayOf = (t) => new Date(t + KST).toISOString().slice(0, 10);
// 시간별 방문 수(2026-12-07 주간 사건 "수비대"): 마감 시각 뒤에 들어온 방문을 빼려고 한국 시간 '2026-12-11T21' 같은 시간 칸마다 센다.
const hourOf = (t) => new Date(t + KST).toISOString().slice(0, 13);
const HOUR_SQL = 'CREATE TABLE IF NOT EXISTS visit_hour (h TEXT NOT NULL, nation TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (h, nation))';
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS visit_day (day TEXT NOT NULL, who TEXT NOT NULL, nation TEXT NOT NULL, PRIMARY KEY (day, who))'),
    db.prepare('CREATE TABLE IF NOT EXISTS visit_total (nation TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)'),
  ]);
}
async function totals(db) {
  const { results } = await db.prepare('SELECT nation, n FROM visit_total').all();
  const o = { yt: 0, tt: 0, ig: 0 };
  for (const r of results || []) if (NATIONS.includes(r.nation)) o[r.nation] = r.n;
  return o;
}
// 표가 아직 없으면 만들고 한 번 더 한다. 여기서 실패해도 방문 기여 자체는 그대로 저장된다.
async function bumpHour(db, h, nation) {
  const q = () => db.prepare('INSERT INTO visit_hour (h, nation, n) VALUES (?, ?, 1) ON CONFLICT(h, nation) DO UPDATE SET n = n + 1').bind(h, nation).run();
  try { await q(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) return;
    try { await db.prepare(HOUR_SQL).run(); await q(); } catch (e2) {}
  }
}
// since(한국 시간 'YYYY-MM-DDTHH') 부터 들어온 방문 수. 표가 없으면 0.
async function lateFrom(db, since) {
  const o = { yt: 0, tt: 0, ig: 0 };
  try {
    const { results } = await db.prepare('SELECT nation, SUM(n) AS k FROM visit_hour WHERE h >= ? GROUP BY nation').bind(since).all();
    for (const r of results || []) if (NATIONS.includes(r.nation)) o[r.nation] = r.k || 0;
  } catch (e) {}
  return o;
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

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, totals: { yt: 0, tt: 0, ig: 0 } });
  const out = { ok: true, totals: await withTables(env.DB, () => totals(env.DB)) };
  const since = new URL(request.url).searchParams.get('since') || '';
  if (/^\d{4}-\d\d-\d\dT\d\d$/.test(since)) out.late = await lateFrom(env.DB, since);
  return json(out);
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const nation = String(body.n || '');
  if (!NATIONS.includes(nation)) return json({ ok: false, error: 'nation' }, 400);
  const now = Date.now(), day = dayOf(now), old = dayOf(now - 2 * 86400000);
  const ip = request.headers.get('cf-connecting-ip') || '';
  const who = await hashOf(ip + '|' + day + '|' + (request.headers.get('user-agent') || '').slice(0, 120));
  const db = env.DB;
  return withTables(db, async () => {
    const r = await db.prepare('INSERT OR IGNORE INTO visit_day (day, who, nation) VALUES (?, ?, ?)').bind(day, who, nation).run();
    const added = !!(r.meta && r.meta.changes);
    if (added) {
      await db.batch([
        db.prepare('INSERT INTO visit_total (nation, n) VALUES (?, 1) ON CONFLICT(nation) DO UPDATE SET n = n + 1').bind(nation),
        db.prepare('DELETE FROM visit_day WHERE day < ?').bind(old),
      ]);
      await bumpHour(db, hourOf(now), nation);
    }
    const prev = added ? null : await db.prepare('SELECT nation FROM visit_day WHERE day = ? AND who = ?').bind(day, who).first();
    const out = { ok: true, added, nation: added ? nation : prev && prev.nation, totals: await totals(db) };
    const since = String(body.since || '');
    if (/^\d{4}-\d\d-\d\dT\d\d$/.test(since)) out.late = await lateFrom(db, since);
    return json(out);
  });
}
