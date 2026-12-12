// 내 계정: 보기(GET), 닉네임 바꾸기(POST), 탈퇴(DELETE). 탈퇴하면 계정과 로그인 상태를 바로 지운다.
import { json, currentUser, sameOrigin, cleanNick, clearSession, keysOf, PROVIDERS } from '../../lib/auth.js';

export async function onRequestGet({ request, env }) {
  const on = PROVIDERS.filter((p) => env.DB && keysOf(env, p));
  const u = await currentUser(request, env);
  return json({ ok: true, providers: on, user: u ? { nick: u.nick, provider: u.provider, created: u.created } : null });
}
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (!u) return json({ ok: false, error: 'login' }, 401);
  let body = {}; try { body = await request.json(); } catch (e) {}
  const nick = cleanNick(body.nick);
  if (!nick) return json({ ok: false, error: 'nick' }, 400);
  await env.DB.prepare('UPDATE member SET nick = ? WHERE id = ?').bind(nick, u.id).run();
  return json({ ok: true, user: { nick, provider: u.provider, created: u.created } });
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
