// 실시간 접속자(2026-12-06 사용자: "실시간 접속자 적용해줘"). 열려 있는 지도·첫 화면이 30초마다 "아직 있어요"를 보내고,
// 최근 75초 안에 신호를 보낸 창 수를 센다. 같은 D1 데이터베이스(바인딩 DB)를 쓰고, 표 online 은 처음 쓸 때 만든다.
// 개인정보: IP 는 쓰지 않는다. 창마다 브라우저가 만든 무작위 값(sessionStorage, 탭을 닫으면 사라짐)과 지금 보는 나라만 2분 동안 두고 지운다.
// 시험용 주소(test.)와 내 PC(localhost)에서 연 창은 room 't' 로 따로 세어 실제 숫자에 섞이지 않는다.
// 접속 중인 회원 이름표(2026-12-12 사용자: "로그인해서 들어와있는사람만 이름이 뜨게"). 3D 지도에서 온 신호(m:1)에 로그인 쿠키가 있으면
// 창 값과 회원 번호를 표 online_who 에 같은 시간(2분)만 둔다. 내보내는 것은 연결이 확인된 국민(나라:아이디)과 본인이 정한 닉네임뿐이다.
import { currentUser } from '../../lib/auth.js';
const NATIONS = ['yt', 'tt', 'ig'];
const WHO_MAX = 200;
const LIVE = 75 * 1000, KEEP = 120 * 1000;
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const roomOf = (request) => { const h = new URL(request.url).hostname; return /^test\.|^localhost$|^127\./.test(h) ? 't' : 'm'; };

async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS online (sid TEXT PRIMARY KEY, room TEXT NOT NULL, nation TEXT NOT NULL, ts INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS online_room_ts ON online (room, ts)'),
    db.prepare('CREATE TABLE IF NOT EXISTS online_who (sid TEXT PRIMARY KEY, room TEXT NOT NULL, uid INTEGER NOT NULL, ts INTEGER NOT NULL)'),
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

// 지금 지도에 들어와 있는 회원. 닉네임을 정했고 국민 연결이 확인된 사람만. 회원 표가 아직 없으면 빈 목록
async function whoNow(db, room, now) {
  try {
    const { results } = await db.prepare("SELECT DISTINCT l.nation AS n, l.sns AS s, m.nick AS k FROM online_who w JOIN member m ON m.id = w.uid AND m.nick_set = 1 AND m.room = w.room JOIN member_link l ON l.uid = w.uid AND l.status = 'ok' AND l.room = w.room WHERE w.room = ? AND w.ts > ? LIMIT ?").bind(room, now - LIVE, WHO_MAX).all();
    return (results || []).map((r) => ({ c: r.n + ':' + r.s, nick: r.k }));
  } catch (e) { return []; }
}
async function setWho(db, request, env, sid, room, now, on) {
  try {
    const u = on ? await currentUser(request, env) : null;
    if (u) await db.prepare('INSERT INTO online_who (sid, room, uid, ts) VALUES (?, ?, ?, ?) ON CONFLICT(sid) DO UPDATE SET room = excluded.room, uid = excluded.uid, ts = excluded.ts').bind(sid, room, u.id, now).run();
    else await db.prepare('DELETE FROM online_who WHERE sid = ?').bind(sid).run();
    await db.prepare('DELETE FROM online_who WHERE ts < ?').bind(now - KEEP).run();
  } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) return;
    try { await setup(db); } catch (x) {}
  }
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
    if (body.bye) { await db.prepare('DELETE FROM online WHERE sid = ?').bind(sid).run(); try { await db.prepare('DELETE FROM online_who WHERE sid = ?').bind(sid).run(); } catch (e) {} return json({ ok: true }); }
    await db.batch([
      db.prepare('INSERT INTO online (sid, room, nation, ts) VALUES (?, ?, ?, ?) ON CONFLICT(sid) DO UPDATE SET room = excluded.room, nation = excluded.nation, ts = excluded.ts').bind(sid, room, nation, now),
      db.prepare('DELETE FROM online WHERE ts < ?').bind(now - KEEP),
    ]);
    const map = body.m === 1, hasCookie = /(?:^|;\s*)fk_s=/.test(request.headers.get('cookie') || '');
    if (map) await setWho(db, request, env, sid, room, now, hasCookie);
    return json({ ok: true, ...(await counts(db, room, now)), ...(map ? { who: await whoNow(db, room, now) } : {}) });
  });
}
