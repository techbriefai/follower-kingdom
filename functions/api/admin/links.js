// 연결 신청 확인(관리자만). 열쇠가 틀리면 404.
// GET → 기다리는 신청 목록(캡처 포함). POST {uid, ok: true|false} → 맞음/아님을 정하고 캡처를 바로 지운다.
import { json, roomOf } from '../../../lib/auth.js';
import { isAdmin } from '../../../lib/admin.js';
import { withLink, sweepOld } from '../../../lib/link.js';
const NF = () => new Response('Not found', { status: 404 });

export async function onRequestGet({ request, env }) {
  if (!env.DB || !(await isAdmin(request))) return NF();
  const room = roomOf(request), db = env.DB;
  const lite = new URL(request.url).searchParams.get('lite') === '1';
  await sweepOld(db);
  return withLink(db, async () => {
    const { results } = await db.prepare(`SELECT l.uid, m.nick, m.provider, l.nation, l.sns, l.created${lite ? '' : ', l.img'},
        (SELECT COUNT(*) FROM member_link o WHERE o.room = l.room AND o.nation = l.nation AND o.sns = l.sns AND o.status = 'ok') AS taken
      FROM member_link l JOIN member m ON m.id = l.uid WHERE l.room = ? AND l.status = 'wait' ORDER BY l.created LIMIT ?`).bind(room, lite ? 500 : 20).all();
    const c = await db.prepare("SELECT SUM(status = 'wait') AS wait, SUM(status = 'ok') AS ok, SUM(status = 'no') AS no FROM member_link WHERE room = ?").bind(room).first();
    return json({ ok: true, room, counts: { wait: (c && c.wait) || 0, ok: (c && c.ok) || 0, no: (c && c.no) || 0 }, rows: results || [] });
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !(await isAdmin(request))) return NF();
  let body = {}; try { body = await request.json(); } catch (e) {}
  const uid = Number(body.uid), room = roomOf(request), db = env.DB;
  if (!Number.isInteger(uid) || typeof body.ok !== 'boolean') return json({ ok: false, error: 'input' }, 400);
  return withLink(db, async () => {
    const row = await db.prepare("SELECT nation, sns FROM member_link WHERE uid = ? AND room = ? AND status = 'wait'").bind(uid, room).first();
    if (!row) return json({ ok: false, error: 'gone' }, 404);
    try {
      await db.prepare('UPDATE member_link SET status = ?, img = NULL, decided = ? WHERE uid = ? AND room = ?').bind(body.ok ? 'ok' : 'no', Date.now(), uid, room).run();
    } catch (e) {
      if (/unique/i.test(String(e && e.message))) return json({ ok: false, error: 'taken' }, 409);
      throw e;
    }
    return json({ ok: true, uid, status: body.ok ? 'ok' : 'no' });
  });
}
