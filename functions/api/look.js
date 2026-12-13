// 내 꾸미기: 보기(GET, 고를 수 있는 목록도 같이), 저장(POST {look}).
// 저장은 닉네임을 정한 사람이면 되고, 지도에는 "내 국민 연결"이 확인된 사람 것만 보인다(/api/looks).
import { json, currentUser, sameOrigin, roomOf } from '../../lib/auth.js';
import { CATALOG, cleanLook, withLook, lockedIn } from '../../lib/look.js';
import { wallet } from '../../lib/coin.js';
import { withLink } from '../../lib/link.js';

export async function onRequestGet({ request, env }) {
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  const db = env.DB;
  const r = await withLook(db, () => db.prepare('SELECT look FROM member_look WHERE uid = ?').bind(u.id).first());
  const link = await withLink(db, () => db.prepare('SELECT nation, sns, status FROM member_link WHERE uid = ?').bind(u.id).first());
  let look = null; try { look = r ? cleanLook(JSON.parse(r.look)) : null; } catch (e) {}
  const w = await wallet(db, u, link);
  return json({ ok: true, catalog: CATALOG, look, link: link || null, nick: u.nick, nickSet: !!u.nick_set, coins: w.coins, owned: w.owned, quests: w.quests });
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  if (!u.nick_set) return json({ ok: false, error: 'nick' }, 400);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const look = cleanLook(body.look);
  if (!look) return json({ ok: false, error: 'look' }, 400);
  const db = env.DB;
  const link = await withLink(db, () => db.prepare('SELECT nation, sns, status FROM member_link WHERE uid = ?').bind(u.id).first());
  const locked = lockedIn(look, (await wallet(db, u, link)).owned); // 아직 열지 않은 물건은 저장하지 못한다
  if (locked.length) return json({ ok: false, error: 'locked', items: locked }, 403);
  await withLook(db, () => db.prepare('INSERT INTO member_look (uid, room, look, updated) VALUES (?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET look = excluded.look, updated = excluded.updated')
    .bind(u.id, roomOf(request), JSON.stringify(look), Date.now()).run());
  return json({ ok: true, look });
}
