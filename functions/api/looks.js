// 지도가 읽는 꾸미기 모음: "내 국민 연결"이 확인된 사람이 저장한 모습만. { "ig:아이디": {col, leg, …} }
// 누구나 읽을 수 있고, 들어 있는 것은 이미 지도에 보이는 공개 아이디와 옷 고른 것뿐이다. 1분 동안 같은 답을 돌려쓴다.
import { roomOf } from '../../lib/auth.js';
import { cleanLook, setJob } from '../../lib/look.js';

export async function onRequestGet({ request, env }) {
  const out = {};
  try {
    if (env.DB) {
      const { results } = await env.DB.prepare("SELECT l.nation, l.sns, k.look FROM member_link l JOIN member_look k ON k.uid = l.uid WHERE l.room = ? AND l.status = 'ok' LIMIT 5000").bind(roomOf(request)).all();
      for (const r of results || []) { try { const v = cleanLook(JSON.parse(r.look)); if (v) { if (v.set) v.setJob = setJob(v.set); out[r.nation + ':' + r.sns] = v; } } catch (e) {} }
    }
  } catch (e) {} // 표가 아직 없으면 빈 모음
  return new Response(JSON.stringify({ ok: true, looks: out }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' } });
}
