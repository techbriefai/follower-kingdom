// 실시간 접속자(2026-12-06 사용자: "실시간 접속자 적용해줘"). 열려 있는 지도·첫 화면이 30초마다 "아직 있어요"를 보내고,
// 최근 75초 안에 신호를 보낸 창 수를 센다. 같은 D1 데이터베이스(바인딩 DB)를 쓰고, 표 online 은 처음 쓸 때 만든다.
// 개인정보: IP 는 쓰지 않는다. 창마다 브라우저가 만든 무작위 값(sessionStorage, 탭을 닫으면 사라짐)과 지금 보는 나라만 2분 동안 두고 지운다.
// 시험용 주소(test.)와 내 PC(localhost)에서 연 창은 room 't' 로 따로 세어 실제 숫자에 섞이지 않는다.
const NATIONS = ['yt', 'tt', 'ig'];
const LIVE = 75 * 1000, KEEP = 120 * 1000;
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const roomOf = (request) => { const h = new URL(request.url).hostname; return /^test\.|^localhost$|^127\./.test(h) ? 't' : 'm'; };

async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS online (sid TEXT PRIMARY KEY, room TEXT NOT NULL, nation TEXT NOT NULL, ts INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS online_room_ts ON online (room, ts)'),
  ]);
}
async function withTable(db, fn) {
  try { return await fn(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await setup(db); return await fn();
  }
}
async function counts(db, room, now) {
  const { results } = await db.prepare('SELECT nation, COUNT(*) AS k FROM online WHERE room = ? AND ts > ? GROUP BY nation').bind(room, now - LIVE).all();
  const by = { yt: 0, tt: 0, ig: 0 }; let n = 0;
  for (const r of results || []) { n += r.k; if (NATIONS.includes(r.nation)) by[r.nation] = r.k; }
  return { n, by };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false });
  const now = Date.now();
  return json({ ok: true, ...(await withTable(env.DB, () => counts(env.DB, roomOf(request), now))) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const sid = String(body.s || '');
  if (!/^[a-z0-9]{12,40}$/.test(sid)) return json({ ok: false, error: 'sid' }, 400);
  const nation = NATIONS.includes(body.n) ? body.n : '';
  const room = roomOf(request), now = Date.now(), db = env.DB;
  return withTable(db, async () => {
    if (body.bye) { await db.prepare('DELETE FROM online WHERE sid = ?').bind(sid).run(); return json({ ok: true }); }
    await db.batch([
      db.prepare('INSERT INTO online (sid, room, nation, ts) VALUES (?, ?, ?, ?) ON CONFLICT(sid) DO UPDATE SET room = excluded.room, nation = excluded.nation, ts = excluded.ts').bind(sid, room, nation, now),
      db.prepare('DELETE FROM online WHERE ts < ?').bind(now - KEEP),
    ]);
    return json({ ok: true, ...(await counts(db, room, now)) });
  });
}
