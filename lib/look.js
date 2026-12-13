// 내 캐릭터 꾸미기(2026-12-12 사용자: "캐릭터 꾸미기를 직접 바꾸게 하고싶어").
// 고를 수 있는 것의 목록. 화면(dress.html)은 /api/look 에서 이 목록을 받아 그리고, 서버는 여기에 있는 것만 저장한다.
// 물건 이름(id)은 map3d.html 의 OPART 와 같아야 한다. price 0 = 처음부터 열림.
const SHIRT = ['#ff595e', '#ff924c', '#ffca3a', '#c5ca30', '#8ac926', '#36949d', '#1982c4', '#4267ac', '#6a4c93', '#ff70a6', '#ffffff', '#2b2d42', '#70d6ff', '#f4a261'];
const PANTS = ['#2f3b52', '#3d3d3d', '#5b4636', '#274060', '#4a5a3a', '#f2f2f2', '#7a1f1f', '#1c1c1c'];
const HAIR = ['#111111', '#2b1d14', '#5a3b22', '#8a5a2b', '#d9b36a', '#c0392b', '#ff8fab', '#5b8def', '#e8e8e8', '#7b2cbf', '#ff924c', '#ffd93b', '#3fa34d', '#36c5d8', '#9aa3ad'];
// 앞의 6개는 사람 살색, 뒤는 캐릭터 그림용(2026-12-12 사용자: 캐릭터 이미지를 가져와 맞추려는 사람이 많을 것). dress.html 의 사진 맞추기는 사람 사진이면 앞의 6개 안에서만 고른다
const SKIN = ['#f6d2b1', '#eebf98', '#d9a273', '#b97d54', '#8b5a3c', '#fbe0c6', '#ffd93b', '#ff924c', '#f7a8c4', '#e5524a', '#8fd06a', '#7ec8f2', '#4a78d0', '#b08ae0', '#f5f5f5', '#9aa3ad', '#3a3a3a'];
// 값(코인). 2026-12-12 사용자: "다 열어 두지 말고 퀘스트를 해서 잠금 해제". 처음부터 열린 것은 0, 보통 30, 눈에 띄는 것 60. 코인은 퀘스트로 번다(lib/coin.js)
import { SETS, SET_PRICE } from './sets.js';
const FREE = ['cap', 'headband', 'glasses', 'belt', 'scarf', 'bucket'];
const FANCY = ['wizard', 'starhat', 'tiara', 'knight', 'halo', 'gat', 'pirate', 'shades', 'cape', 'armor', 'robe', 'lute'];
const it = (id, name) => ({ id, name, price: FREE.includes(id) ? 0 : FANCY.includes(id) ? 60 : 30 });
export const CATALOG = {
  colors: [
    { key: 'col', name: '윗옷 색', list: SHIRT },
    { key: 'leg', name: '바지 색', list: PANTS },
    { key: 'pc', name: '장식 색', list: SHIRT },
    { key: 'hair', name: '머리 색', list: HAIR },
    { key: 'skin', name: '피부 색', list: SKIN },
  ],
  parts: [
    { key: 'hat', name: '머리에 쓰는 것', list: [it('cap', '야구 모자'), it('beret', '베레모'), it('straw', '밀짚모자'), it('headband', '머리띠'), it('helmet', '안전모'), it('cowboy', '카우보이 모자'), it('wizard', '마법사 모자'), it('chef', '요리사 모자'), it('gat', '갓'), it('santa', '산타 모자'), it('tiara', '작은 왕관'), it('pirate', '해적 모자'), it('sailor', '선원 모자'), it('police', '경찰 모자'), it('officer', '장교 모자'), it('knight', '기사 투구'), it('mitre', '제사장 모자'), it('hood', '두건'), it('halo', '후광'), it('starhat', '별 모자'), it('minerhat', '광부 모자'), it('headset', '헤드셋')] },
    { key: 'face', name: '얼굴', list: [it('glasses', '안경'), it('shades', '선글라스'), it('goggles', '고글'), it('mask', '복면'), it('eyepatch', '안대')] },
    { key: 'body', name: '몸', list: [it('apron', '앞치마'), it('cape', '망토'), it('robe', '긴 옷'), it('armor', '갑옷'), it('tie', '넥타이'), it('collar', '흰 깃'), it('scarf', '목도리'), it('belt', '허리띠'), it('medal', '훈장'), it('number', '등번호'), it('backpack', '가방'), it('stetho', '청진기'), it('stars', '별 무늬')] },
    { key: 'hand', name: '손에 든 것', list: [it('mic', '마이크'), it('scroll', '두루마리'), it('pick', '곡괭이'), it('lute', '류트'), it('bucket', '양동이')] },
  ],
  // 직업 세트 옷(2026-12-13 사용자: 직업 옷은 더 지급하지 않고 세트 옷으로 150코인). 고르면 위의 색·물건 대신 그 직업 옷을 통째로 입는다
  sets: SETS.map((x) => ({ id: x.id, name: x.name + ' 세트', job: x.job, price: SET_PRICE })),
};
// 받은 값에서 목록에 있는 것만 남긴다. 색이 하나라도 틀리면 null(저장 안 함)
export function cleanLook(v) {
  if (!v || typeof v !== 'object') return null;
  const o = {};
  for (const c of CATALOG.colors) { if (!c.list.includes(v[c.key])) return null; o[c.key] = v[c.key]; }
  for (const p of CATALOG.parts) { const id = v[p.key] || ''; if (id && !p.list.some((x) => x.id === id)) return null; o[p.key] = id; }
  const st = v.set || ''; if (st && !CATALOG.sets.some((x) => x.id === st)) return null; o.set = st;
  return o;
}
export function itemOf(id) { for (const p of CATALOG.parts) { const x = p.list.find((y) => y.id === id); if (x) return x; } return CATALOG.sets.find((y) => y.id === id) || null; }
export const setJob = (id) => { const x = id && CATALOG.sets.find((y) => y.id === id); return x ? x.job : ''; };
// 이 모습에 들어 있는 물건 가운데 아직 열지 않은 것
export function lockedIn(look, owned) { return [...CATALOG.parts.map((p) => look[p.key]), look.set].filter((id) => id && itemOf(id).price > 0 && !owned.includes(id)); }
const SQL = ['CREATE TABLE IF NOT EXISTS member_look (uid INTEGER PRIMARY KEY, room TEXT NOT NULL, look TEXT NOT NULL, updated INTEGER NOT NULL)'];
export async function withLook(db, fn) {
  try { return await fn(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await db.batch(SQL.map((q) => db.prepare(q))); return await fn();
  }
}
