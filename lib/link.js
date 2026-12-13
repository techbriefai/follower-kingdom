// 내 국민 연결하기(2026-12-12 사용자: "본인 아이디를 캡쳐해서 등록해서 확인해서 해주는거지").
// 로그인한 사람이 나라와 SNS 아이디를 적고 자기 프로필 화면 캡처를 올린다 → 관리자가 보고 맞음/아님을 정한다.
// 캡처에는 프로필 사진 같은 것이 들어 있어서, 정하는 순간 바로 지운다(img = NULL). 한 계정은 국민 한 명, 한 아이디는 한 계정만.
export const NATIONS = ['ig', 'tt', 'yt'];
export const IMG_MAX = 400000; // 글자 수(약 300KB 사진). 화면에서 줄여서 보낸다
export const KEEP_DAYS = 14;   // 확인을 못 한 채 이만큼 지난 신청은 캡처를 지우고 '확인 못 함'으로 돌린다(2026-12-13: 사진을 기한 없이 두지 않는다)
export const WAIT_MAX = 500;   // 확인을 기다리는 줄이 이보다 많으면 잠시 받지 않는다

const SQL = [
  "CREATE TABLE IF NOT EXISTS member_link (uid INTEGER PRIMARY KEY, room TEXT NOT NULL, nation TEXT NOT NULL, sns TEXT NOT NULL, status TEXT NOT NULL, img TEXT, created INTEGER NOT NULL, decided INTEGER)",
  "CREATE UNIQUE INDEX IF NOT EXISTS member_link_ok ON member_link (room, nation, sns) WHERE status = 'ok'",
  "CREATE INDEX IF NOT EXISTS member_link_wait ON member_link (room, status, created)",
];
export async function withLink(db, fn) {
  try { return await fn(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await db.batch(SQL.map((q) => db.prepare(q))); return await fn();
  }
}
// 아이디 모양 맞추기: 앞의 @ 를 떼고 소문자로. 유튜브 핸들에는 한글도 있어서 글자 종류는 막지 않고, 명단에 있는지로 거른다
export function cleanSns(s) {
  const v = String(s || '').normalize('NFC').trim().replace(/^@+/, '').toLowerCase();
  return v.length >= 1 && v.length <= 40 && !/[\s<>"'&\\\/]/.test(v) ? v : null;
}
// 명단(citizens.json)에 있는 아이디인지. 사이트에 올라가 있는 파일을 그대로 읽는다
export async function inCitizens(request, env, nation, sns) {
  try {
    const u = new URL('/citizens.json', request.url);
    const r = env.ASSETS ? await env.ASSETS.fetch(new Request(u)) : await fetch(u);
    if (!r.ok) return null;
    const list = (await r.json())[nation] || [];
    return list.some((x) => String(x.id || '').normalize('NFC').toLowerCase() === sns);
  } catch (e) { return null; }
}
export const validImg = (s) => typeof s === 'string' && s.length <= IMG_MAX && s.length > 2000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s);

// 오래 기다린 신청 정리: 캡처를 지우고 다시 올릴 수 있게 한다. 신청 화면과 관리자 목록을 열 때마다 조용히 돈다.
export async function sweepOld(db) {
  const now = Date.now();
  try { await db.prepare("UPDATE member_link SET status = 'no', img = NULL, decided = ? WHERE status = 'wait' AND created < ?").bind(now, now - KEEP_DAYS * 86400000).run(); } catch (e) {}
}
