// 꾸미기 물건 열기: POST {item}. 코인이 모자라면 못 열고, 한 번 연 것은 계속 내 것이다.
import { json, currentUser, sameOrigin, roomOf } from '../../lib/auth.js';
import { withCoin, changed, wallet } from '../../lib/coin.js';
import { itemOf } from '../../lib/look.js';
import { withLink } from '../../lib/link.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const it = typeof body.item === 'string' ? itemOf(body.item) : null;
  if (!it || !(it.price > 0)) return json({ ok: false, error: 'item' }, 400);
  const db = env.DB;
  const link = await withLink(db, () => db.prepare("SELECT nation, sns, status FROM member_link WHERE uid = ? AND status = 'ok'").bind(u.id).first());
  await wallet(db, u, link); // 지금까지 받은 직업 세트가 있으면 먼저 옷장에 넣어 둔다(그 세트에 코인을 쓰지 않게)
  const r = await withCoin(db, async () => {
    if (!changed(await db.prepare('INSERT OR IGNORE INTO member_item (uid, item) VALUES (?, ?)').bind(u.id, it.id).run())) return 'owned';
    if (changed(await db.prepare('UPDATE member_coin SET coins = coins - ? WHERE uid = ? AND coins >= ?').bind(it.price, u.id, it.price).run())) return 'ok';
    await db.prepare('DELETE FROM member_item WHERE uid = ? AND item = ?').bind(u.id, it.id).run(); return 'poor';
  });
  if (r !== 'ok') return json({ ok: false, error: r }, r === 'poor' ? 402 : 409);
  return json({ ok: true, ...(await wallet(db, u, link)) });
}
