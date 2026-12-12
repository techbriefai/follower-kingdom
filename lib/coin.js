// 코인과 퀘스트(2026-12-12 사용자: 꾸미기 물건을 퀘스트로 잠금 해제).
// 코인은 퀘스트로만 번다. 한 번짜리(닉네임, 내 국민 연결)와 하루 한 번(출석)이 있다. 돈으로 사는 길은 아직 없다.
export const QUESTS = [
  { id: 'nick', name: '닉네임 정하기', reward: 30 },
  { id: 'link', name: '내 국민 연결 확인받기', reward: 50 },
  { id: 'card', name: '내 주민증 만들기', reward: 20 }, // 2026-12-12 사용자: 주민증을 로그인과 같이 열고 퀘스트로. 지도에서 내 국민 카드의 '주민증 저장'을 누르면 지도가 받는다
  { id: 'daily', name: '오늘 출석하기', reward: 10, daily: true },
];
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
export async function wallet(db, u, linkOk) {
  return withCoin(db, async () => {
    const c = await db.prepare('SELECT coins, day FROM member_coin WHERE uid = ?').bind(u.id).first();
    const q = (await db.prepare('SELECT quest FROM member_quest WHERE uid = ?').bind(u.id).all()).results.map((x) => x.quest);
    const owned = (await db.prepare('SELECT item FROM member_item WHERE uid = ?').bind(u.id).all()).results.map((x) => x.item);
    const today = dayKST(), met = { nick: !!u.nick_set, link: !!linkOk, card: false, daily: true };
    const quests = QUESTS.map((x) => { const done = x.daily ? !!c && c.day === today : q.includes(x.id); return { id: x.id, name: x.name, reward: x.reward, daily: !!x.daily, done, can: !done && met[x.id] }; });
    return { coins: c ? c.coins : 0, owned, quests };
  });
}
export async function deleteCoin(db, uid) {
  for (const t of ['member_coin', 'member_quest', 'member_item']) { try { await db.prepare(`DELETE FROM ${t} WHERE uid = ?`).bind(uid).run(); } catch (e) {} }
}
