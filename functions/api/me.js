// 내 계정: 보기(GET), 닉네임 정하기(POST, 한 번만), 탈퇴(DELETE).
// 2026-12-12 사용자: 닉네임은 한 번 확정하면 못 바꾼다. 바꾸기는 나중에 코인으로 사는 기능으로 따로 만든다. 탈퇴하면 계정과 로그인 상태를 바로 지운다.
import { json, currentUser, sameOrigin, cleanNick, clearSession, keysOf, PROVIDERS } from '../../lib/auth.js';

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
  if (u.nick_set) return json({ ok: false, error: 'locked' }, 409);
  // 두 창에서 동시에 눌러도 먼저 온 하나만 들어간다
  await env.DB.prepare('UPDATE member SET nick = ?, nick_set = 1 WHERE id = ? AND nick_set = 0').bind(nick, u.id).run();
  const now = await env.DB.prepare('SELECT nick FROM member WHERE id = ?').bind(u.id).first();
  if (!now || now.nick !== nick) return json({ ok: false, error: 'locked' }, 409);
  return json({ ok: true, user: { nick, nickSet: true, provider: u.provider, created: u.created } });
}
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM member_session WHERE uid = ?').bind(u.id),
    env.DB.prepare('DELETE FROM member WHERE id = ?').bind(u.id),
  ]);
  return json({ ok: true }, 200, [['set-cookie', clearSession()]]);
}
