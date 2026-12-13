// 내 국민 연결: 보기(GET), 신청(POST {nation, sns, img}). 설명은 lib/link.js
import { json, currentUser, sameOrigin, roomOf } from '../../lib/auth.js';
import { NATIONS, WAIT_MAX, withLink, cleanSns, inCitizens, validImg, sweepOld } from '../../lib/link.js';

export async function onRequestGet({ request, env }) {
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  await sweepOld(env.DB);
  const r = await withLink(env.DB, () => env.DB.prepare('SELECT nation, sns, status FROM member_link WHERE uid = ?').bind(u.id).first());
  return json({ ok: true, link: r || null });
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  if (!u.nick_set) return json({ ok: false, error: 'nick' }, 400);
  if (Number(request.headers.get('content-length') || 0) > 600000) return json({ ok: false, error: 'img' }, 413);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const nation = NATIONS.includes(body.nation) ? body.nation : null, sns = cleanSns(body.sns);
  if (!nation || !sns) return json({ ok: false, error: 'sns' }, 400);
  if (!validImg(body.img)) return json({ ok: false, error: 'img' }, 400);
  const found = await inCitizens(request, env, nation, sns);
  if (found === null) return json({ ok: false, error: 'busy' }, 503);
  if (!found) return json({ ok: false, error: 'notfound' }, 404);
  const db = env.DB, room = roomOf(request), now = Date.now();
  await sweepOld(db);
  return withLink(db, async () => {
    const mine = await db.prepare('SELECT status FROM member_link WHERE uid = ?').bind(u.id).first();
    if (mine && mine.status === 'ok') return json({ ok: false, error: 'linked' }, 409);
    const taken = await db.prepare("SELECT 1 AS x FROM member_link WHERE room = ? AND nation = ? AND sns = ? AND status = 'ok' AND uid <> ?").bind(room, nation, sns, u.id).first();
    if (taken) return json({ ok: false, error: 'taken' }, 409);
    if (!mine) {
      const w = await db.prepare("SELECT COUNT(*) AS n FROM member_link WHERE room = ? AND status = 'wait'").bind(room).first();
      if (w && w.n >= WAIT_MAX) return json({ ok: false, error: 'busy' }, 503);
    }
    await db.prepare("INSERT INTO member_link (uid, room, nation, sns, status, img, created, decided) VALUES (?, ?, ?, ?, 'wait', ?, ?, NULL) ON CONFLICT(uid) DO UPDATE SET nation = excluded.nation, sns = excluded.sns, status = 'wait', img = excluded.img, created = excluded.created, decided = NULL")
      .bind(u.id, room, nation, sns, body.img, now).run();
    return json({ ok: true, link: { nation, sns, status: 'wait' } });
  });
}
