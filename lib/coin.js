// 코인과 퀘스트(2026-12-12 사용자: 꾸미기 물건을 퀘스트로 잠금 해제).
// 코인은 퀘스트로만 번다. 한 번짜리(닉네임, 내 국민 연결)와 하루 한 번(출석)이 있다. 돈으로 사는 길은 아직 없다.
// 2026-12-13 사용자: "퀘스트를 일일출석 등등으로" → 처음 한 번짜리 둘 + 매일 하는 셋(하루 최대 30코인, 세트 옷 150코인 = 닷새쯤).
// 매일 퀘스트는 member_quest 에 '퀘스트@날짜' 로 남겨 하루 한 번만 준다(한국 날짜).
export const QUESTS = [
  { id: 'daily', name: '오늘 출석하기', reward: 10, daily: true },
  { id: 'walk', name: '오늘 내 캐릭터로 돌아다니기', reward: 10, daily: true }, // 지도에서 '내 캐릭터로 돌아다니기'를 누르면 지도가 받는다
  { id: 'card', name: '오늘 내 주민증 저장하기', reward: 10, daily: true }, // 지도에서 내 국민 카드의 '주민증 저장'을 누르면 지도가 받는다
  { id: 'nick', name: '닉네임 정하기 (처음 한 번)', reward: 30 },
  { id: 'link', name: '내 국민 연결 확인받기 (처음 한 번)', reward: 50 },
];
export const questKey = (q) => (q.daily ? q.id + '@' + dayKST() : q.id);
import { GRANT } from './sets.js';
export const dayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const SQL = [
  'CREATE TABLE IF NOT EXISTS member_coin (uid INTEGER PRIMARY KEY, room TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 0, day TEXT)',
  'CREATE TABLE IF NOT EXISTS member_quest (uid INTEGER NOT NULL, quest TEXT NOT NULL, PRIMARY KEY (uid, quest))',
  'CREATE TABLE IF NOT EXISTS member_item (uid INTEGER NOT NULL, item TEXT NOT NULL, PRIMARY KEY (uid, item))',
];
export async function withCoin(db, fn) {
  try { return await fn(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await db.batch(SQL.map((q) => db.prepare(q))); return await fn();
  }
}
export const changed = (r) => !!(r && r.meta && r.meta.changes > 0);
// 내 지갑: 코인, 연 물건, 퀘스트마다 받았는지(done)와 지금 받을 수 있는지(can)
// link: member_link 줄({nation, sns, status}) 또는 참거짓. 연결이 확인된 국민이 2026-12-13 까지 직업 옷을 받았으면 그 세트를 옷장에 넣어 준다
export async function wallet(db, u, link) {
  const linkOk = !!link && (link === true || link.status === 'ok' || link.x === 1);
  return withCoin(db, async () => {
    const gid = link && link.status === 'ok' && link.nation ? GRANT[link.nation + ':' + link.sns] : null;
    if (gid) await db.prepare('INSERT OR IGNORE INTO member_item (uid, item) VALUES (?, ?)').bind(u.id, gid).run();
    const c = await db.prepare('SELECT coins, day FROM member_coin WHERE uid = ?').bind(u.id).first();
    const q = (await db.prepare('SELECT quest FROM member_quest WHERE uid = ?').bind(u.id).all()).results.map((x) => x.quest);
    const owned = (await db.prepare('SELECT item FROM member_item WHERE uid = ?').bind(u.id).all()).results.map((x) => x.item);
    const met = { nick: !!u.nick_set, link: !!linkOk, card: false, walk: false, daily: true }; // card·walk 는 지도에서 하면 바로 받는다
    const quests = QUESTS.map((x) => { const done = q.includes(questKey(x)); return { id: x.id, name: x.name, reward: x.reward, daily: !!x.daily, done, can: !done && met[x.id], need: x.id === 'card' || x.id === 'walk' ? (linkOk ? 'map' : 'link') : '' }; });
    return { coins: c ? c.coins : 0, owned, quests };
  });
}
export async function deleteCoin(db, uid) {
  for (const t of ['member_coin', 'member_quest', 'member_item']) { try { await db.prepare(`DELETE FROM ${t} WHERE uid = ?`).bind(uid).run(); } catch (e) {} }
}
