// 퀘스트 보상 받기: POST {id}. 조건(닉네임 확정, 연결 확인)은 서버가 다시 확인하고, 한 번짜리는 한 번, 출석은 하루(한국 날짜) 한 번만 준다.
import { json, currentUser, sameOrigin, roomOf } from '../../lib/auth.js';
import { QUESTS, dayKST, withCoin, changed, wallet } from '../../lib/coin.js';
import { withLink } from '../../lib/link.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const q = QUESTS.find((x) => x.id === body.id);
  if (!q) return json({ ok: false, error: 'quest' }, 400);
  const db = env.DB, room = roomOf(request);
  const link = await withLink(db, () => db.prepare("SELECT 1 x FROM member_link WHERE uid = ? AND status = 'ok'").bind(u.id).first());
  if ((q.id === 'nick' && !u.nick_set) || ((q.id === 'link' || q.id === 'card') && !link)) return json({ ok: false, error: 'notyet' }, 400);
  const got = await withCoin(db, async () => {
    await db.prepare('INSERT OR IGNORE INTO member_coin (uid, room, coins) VALUES (?, ?, 0)').bind(u.id, room).run();
    if (q.daily) return changed(await db.prepare('UPDATE member_coin SET coins = coins + ?, day = ? WHERE uid = ? AND (day IS NULL OR day <> ?)').bind(q.reward, dayKST(), u.id, dayKST()).run());
    if (!changed(await db.prepare('INSERT OR IGNORE INTO member_quest (uid, quest) VALUES (?, ?)').bind(u.id, q.id).run())) return false;
    await db.prepare('UPDATE member_coin SET coins = coins + ? WHERE uid = ?').bind(q.reward, u.id).run(); return true;
  });
  if (!got) return json({ ok: false, error: 'done' }, 409);
  return json({ ok: true, reward: q.reward, ...(await wallet(db, u, !!link)) });
}
