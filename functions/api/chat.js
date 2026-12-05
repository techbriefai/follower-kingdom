// 나라별 채팅방(유튜브국·틱톡국·인스타국). 2026-12-05 사용자: "각 국별로 채팅방을 만들고싶어", 사이트 안에 직접.
// D1 바인딩 DB(방문 기여와 같은 데이터베이스). 로그인이 없으므로 사칭·욕설·도배를 여기서 막는다.
//  - 별명 옆에 접속 정보를 섞은 짧은 꼬리표(#a3f2)를 붙여서 같은 별명을 써도 다른 사람인 게 보인다.
//  - 욕설·광고 주소·전화번호가 들어간 글은 받지 않는다. 한 사람은 4초에 한 번만 쓴다.
//  - 서로 다른 세 사람이 신고하면 가려진다. 운영자 열쇠(환경 변수 CHAT_ADMIN)가 있으면 바로 가릴 수 있다.
//  - 글은 7일 뒤 지운다. IP 는 저장하지 않는다.
// 시험용 주소(test.…)에서 쓴 글은 실제 주소 방과 섞이지 않게 방 이름 앞에 't:' 를 붙인다.
const NATIONS = ['yt', 'tt', 'ig'];
const LIVE_HOSTS = ['followerkingdom.com', 'www.followerkingdom.com', 'follower-kingdom.pages.dev'];
const KEEP_MS = 7 * 86400000, GAP_MS = 4000, MAX_TEXT = 100, MAX_NAME = 12, REPORT_HIDE = 3;
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// 욕설(띄어쓰기·기호·숫자를 뺀 뒤 찾는다). 너무 흔한 말은 넣지 않는다
const BAD = ['시발', '씨발', '씨빨', '시빨', '씨바', 'ㅅㅂ', 'ㅆㅂ', 'ㅅ발', '씹', '병신', 'ㅂㅅ', '븅신', '빙신', '병싄', '개새', '개색', '개세끼', '개쉐', '새끼', 'ㅅㄲ', '좆', 'ㅈㄴ', '존나', '졸라', '지랄', 'ㅈㄹ', '염병', '엠창', '니애미', '느금', '니미', '애미', '애비', '에미',
  '미친놈', '미친년', '미친새', '닥쳐', '썅', '쌍년', '쌍놈', '창녀', '걸레', '보지', '자지', '섹스', '야동', '한남', '김치녀', '된장녀', '틀딱', '급식충', '장애인새', '찐따', '애자',
  'sex', 'fuck', 'shit', 'bitch', 'porn', 'tlqkf', 'qudtls', 'ㅗ'];
const LINK = /(https?:\/\/|www\.|\.(com|kr|net|org|gg|io|me|ly|co)\b|open\.kakao|kakao\.com|discord|t\.me|텔레그램|카톡\s*아이디|오픈\s*채팅)/i;
const PHONE = /(01[016789][\s.\-]?\d{3,4}[\s.\-]?\d{4}|\d{7,})/;
const ADMINISH = /(운영자|관리자|팔로워\s*왕국|followerkingdom|follower\.?kingdom|admin|공식)/i;
const norm = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '').replace(/[0-9]/g, '');
const isBad = (s) => { const n = norm(s); return BAD.some((w) => n.includes(w)); };
const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS chat_msg (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, t INTEGER NOT NULL, name TEXT NOT NULL, tag TEXT NOT NULL, text TEXT NOT NULL, who TEXT NOT NULL, rep INTEGER NOT NULL DEFAULT 0, hid INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS chat_room ON chat_msg (room, id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS chat_who ON chat_msg (who, id)'),
    db.prepare('CREATE TABLE IF NOT EXISTS chat_rep (mid INTEGER NOT NULL, who TEXT NOT NULL, PRIMARY KEY (mid, who))'),
  ]);
}
async function withTables(db, fn) {
  try { return await fn(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await setup(db); return await fn();
  }
}
async function hashOf(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
const roomOf = (request, n) => (LIVE_HOSTS.includes(new URL(request.url).hostname) ? '' : 't:') + n;
const whoOf = (request, env) => hashOf((request.headers.get('cf-connecting-ip') || '') + '|' + (request.headers.get('user-agent') || '').slice(0, 120) + '|' + (env.CHAT_SALT || 'fk-chat-1'));

// GET /api/chat?n=ig&after=123 → 그 뒤 글(처음엔 최근 40개)과 그사이 가려진 글 번호
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, msgs: [] });
  const u = new URL(request.url), n = u.searchParams.get('n') || '';
  if (!NATIONS.includes(n)) return json({ ok: false, error: 'nation' }, 400);
  const after = Math.max(0, parseInt(u.searchParams.get('after'), 10) || 0), room = roomOf(request, n), db = env.DB;
  return withTables(db, async () => {
    let msgs;
    if (after) msgs = (await db.prepare('SELECT id, t, name, tag, text FROM chat_msg WHERE room = ? AND id > ? AND hid = 0 ORDER BY id LIMIT 50').bind(room, after).all()).results || [];
    else msgs = ((await db.prepare('SELECT id, t, name, tag, text FROM chat_msg WHERE room = ? AND hid = 0 ORDER BY id DESC LIMIT 40').bind(room).all()).results || []).reverse();
    const gone = after ? ((await db.prepare('SELECT id FROM chat_msg WHERE room = ? AND hid = 1 AND id > ?').bind(room, Math.max(0, after - 200)).all()).results || []).map((r) => r.id) : [];
    return json({ ok: true, msgs, gone });
  });
}

// POST {n, name, text} 글쓰기 / {report: id} 신고 / {admin, hide: id} 운영자가 가리기
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'db' });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const db = env.DB, who = await whoOf(request, env), now = Date.now();
  return withTables(db, async () => {
    if (body.hide) {
      if (!env.CHAT_ADMIN || body.admin !== env.CHAT_ADMIN) return json({ ok: false, error: 'admin' }, 403);
      await db.prepare('UPDATE chat_msg SET hid = 1 WHERE id = ?').bind(+body.hide || 0).run();
      return json({ ok: true });
    }
    if (body.report) {
      const id = +body.report || 0;
      const r = await db.prepare('INSERT OR IGNORE INTO chat_rep (mid, who) VALUES (?, ?)').bind(id, who).run();
      if (r.meta && r.meta.changes) await db.prepare('UPDATE chat_msg SET rep = rep + 1, hid = CASE WHEN rep + 1 >= ? THEN 1 ELSE hid END WHERE id = ?').bind(REPORT_HIDE, id).run();
      return json({ ok: true });
    }
    const n = String(body.n || '');
    if (!NATIONS.includes(n)) return json({ ok: false, error: 'nation' }, 400);
    const name = clean(body.name, MAX_NAME), text = clean(body.text, MAX_TEXT);
    if (!name) return json({ ok: false, error: 'name' });
    if (!text) return json({ ok: false, error: 'empty' });
    if (ADMINISH.test(name)) return json({ ok: false, error: 'adminname' });
    if (isBad(name) || isBad(text)) return json({ ok: false, error: 'bad' });
    if (LINK.test(text) || PHONE.test(text) || PHONE.test(name)) return json({ ok: false, error: 'link' });
    const last = await db.prepare('SELECT t, text FROM chat_msg WHERE who = ? ORDER BY id DESC LIMIT 1').bind(who).first();
    if (last && now - last.t < GAP_MS) return json({ ok: false, error: 'slow' });
    if (last && last.text === text && now - last.t < 60000) return json({ ok: false, error: 'same' });
    const tag = who.slice(0, 4), room = roomOf(request, n);
    const r = await db.prepare('INSERT INTO chat_msg (room, t, name, tag, text, who) VALUES (?, ?, ?, ?, ?, ?)').bind(room, now, name, tag, text, who).run();
    if (Math.random() < 0.05) await db.batch([
      db.prepare('DELETE FROM chat_msg WHERE t < ?').bind(now - KEEP_MS),
      db.prepare('DELETE FROM chat_rep WHERE mid < (SELECT IFNULL(MIN(id), 0) FROM chat_msg)'),
    ]);
    return json({ ok: true, id: r.meta && r.meta.last_row_id, tag });
  });
}
