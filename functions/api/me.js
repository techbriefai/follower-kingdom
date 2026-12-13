// 내 계정: 보기(GET), 닉네임 정하기(POST, 한 번만), 탈퇴(DELETE).
// 2026-12-12 사용자: 닉네임은 한 번 확정하면 못 바꾼다. 바꾸기는 나중에 코인으로 사는 기능으로 따로 만든다. 탈퇴하면 계정과 로그인 상태를 바로 지운다.
import { deleteCoin } from '../../lib/coin.js';
import { json, currentUser, sameOrigin, cleanNick, nickBlocked, clearSession, unlinkProvider, keysOf, roomOf, PROVIDERS } from '../../lib/auth.js';

export async function onRequestGet({ request, env }) {
  const on = PROVIDERS.filter((p) => env.DB && keysOf(env, p));
  const u = await currentUser(request, env);
  return json({ ok: true, providers: on, user: u ? { nick: u.nick, nickSet: !!u.nick_set, provider: u.provider, created: u.created } : null });
}
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const nick = cleanNick(body.nick);
  if (!nick) return json({ ok: false, error: 'nick' }, 400);
  if (nickBlocked(nick)) return json({ ok: false, error: 'bad' }, 400); // 욕설·사칭 이름은 받지 않는다
  if (u.nick_set) return json({ ok: false, error: 'locked' }, 409);
  // 2026-12-12 사용자: 닉네임은 겹치면 안 된다. 확정한 닉네임끼리만 비교하고, 영문은 대소문자를 같게 본다.
  // 같은 순간에 두 사람이 같은 이름을 눌러도 하나만 들어가도록 데이터베이스에 "겹침 금지" 표시를 걸어 둔다.
  const room = roomOf(request), db = env.DB;
  try { await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS member_nick_u ON member (room, lower(nick)) WHERE nick_set = 1').run(); } catch (e) {}
  const dup = await db.prepare('SELECT 1 AS x FROM member WHERE room = ? AND lower(nick) = lower(?) AND nick_set = 1 AND id <> ?').bind(room, nick, u.id).first();
  if (dup) return json({ ok: false, error: 'taken' }, 409);
  // 두 창에서 동시에 눌러도 먼저 온 하나만 들어간다
  try { await db.prepare('UPDATE member SET nick = ?, nick_set = 1 WHERE id = ? AND nick_set = 0').bind(nick, u.id).run(); }
  catch (e) { if (/unique/i.test(String(e && e.message))) return json({ ok: false, error: 'taken' }, 409); throw e; }
  const now = await env.DB.prepare('SELECT nick FROM member WHERE id = ?').bind(u.id).first();
  if (!now || now.nick !== nick) return json({ ok: false, error: 'locked' }, 409);
  return json({ ok: true, user: { nick, nickSet: true, provider: u.provider, created: u.created } });
}
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  // 연결 신청과 올린 캡처도 같이 지운다(표가 아직 없으면 넘어간다)
  try { await env.DB.prepare('DELETE FROM member_link WHERE uid = ?').bind(u.id).run(); } catch (e) {}
  try { await env.DB.prepare('DELETE FROM member_look WHERE uid = ?').bind(u.id).run(); } catch (e) {}
  await deleteCoin(env.DB, u.id);
  let pid = null; try { pid = (await env.DB.prepare('SELECT pid FROM member WHERE id = ?').bind(u.id).first() || {}).pid; } catch (e) {}
  await env.DB.batch([
    env.DB.prepare('DELETE FROM member_session WHERE uid = ?').bind(u.id),
    env.DB.prepare('DELETE FROM member WHERE id = ?').bind(u.id),
  ]);
  await unlinkProvider(env, u.provider, pid); // 우리 쪽을 다 지운 뒤 카카오 연결도 끊는다
  return json({ ok: true }, 200, [['set-cookie', clearSession()]]);
}
