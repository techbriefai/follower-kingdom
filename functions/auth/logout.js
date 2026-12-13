// 로그아웃: 이 브라우저의 로그인 상태만 지운다.
import { json, currentUser, sameOrigin, clearSession } from '../../lib/auth.js';
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  const u = await currentUser(request, env);
  if (u) await env.DB.prepare('DELETE FROM member_session WHERE th = ?').bind(u.th).run();
  return json({ ok: true }, 200, [['set-cookie', clearSession()]]);
}
