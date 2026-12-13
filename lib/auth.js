// 회원(로그인) 공통 코드. 2026-12-12 사용자: 카카오·구글·이메일 로그인, 저장은 최소한으로.
// 저장하는 것: 로그인 업체 이름, 업체가 사람마다 주는 번호, 닉네임, 가입 시각. 이름·이메일·프로필 사진은 요청도 저장도 하지 않는다.
// 로그인 상태: 무작위 값을 쿠키(fk_s, 자바스크립트로 못 읽음)에 두고, 데이터베이스에는 그 값을 한 방향으로 바꾼 것만 둔다.
// 시험용 주소(test.)와 내 PC(localhost)에서 만든 계정은 room 't' 로 따로 둬서 실제 계정과 섞이지 않는다.
export const json = (o, st = 200, headers) => {
  const h = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  for (const [k, v] of headers || []) h.append(k, v);
  return new Response(JSON.stringify(o), { status: st, headers: h });
};
export const roomOf = (request) => { const h = new URL(request.url).hostname; return /^test\.|^localhost$|^127\./.test(h) ? 't' : 'm'; };
export const PROVIDERS = ['kakao', 'google'];
const DAY = 86400 * 1000;
export const SESSION_DAYS = 60;

export function rand(bytes = 32) {
  const a = new Uint8Array(bytes); crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function cookiesOf(request) {
  const o = {};
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    o[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return o;
}
export const cookie = (name, value, maxAge, path = '/') => `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
export const sessionCookie = (token) => cookie('fk_s', token, SESSION_DAYS * 86400);
export const clearSession = () => cookie('fk_s', '', 0);

async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS member (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, provider TEXT NOT NULL, pid TEXT NOT NULL, nick TEXT NOT NULL, created INTEGER NOT NULL, nick_set INTEGER NOT NULL DEFAULT 0, UNIQUE (room, provider, pid))'),
    db.prepare('CREATE TABLE IF NOT EXISTS member_session (th TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS member_session_uid ON member_session (uid)'),
  ]);
}
// 닉네임 확정 표시(nick_set)는 2026-12-12 에 뒤늦게 더한 칸이라, 먼저 만들어진 표에는 한 번 덧붙인다.
export async function withTables(db, fn) {
  try { return await fn(); } catch (e) {
    const m = String(e && e.message);
    if (/no such table/i.test(m)) await setup(db);
    else if (/no such column|no column named/i.test(m)) { try { await db.prepare('ALTER TABLE member ADD COLUMN nick_set INTEGER NOT NULL DEFAULT 0').run(); } catch (e2) {} }
    else throw e;
    return await fn();
  }
}

// 쿠키로 지금 로그인한 사람을 찾는다. 없으면 null.
export async function currentUser(request, env) {
  if (!env.DB) return null;
  const token = cookiesOf(request).fk_s;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const th = await sha256hex(token), room = roomOf(request);
  return withTables(env.DB, async () => {
    const r = await env.DB.prepare('SELECT m.id, m.provider, m.nick, m.created, m.nick_set FROM member_session s JOIN member m ON m.id = s.uid WHERE s.th = ? AND s.exp > ? AND m.room = ?').bind(th, Date.now(), room).first();
    return r ? { ...r, th } : null;
  });
}

// 업체 번호로 회원을 찾고, 없으면 새로 만든 뒤 로그인 상태를 만든다. 쿠키에 넣을 값을 돌려준다.
export async function signIn(request, env, provider, pid) {
  const db = env.DB, room = roomOf(request), now = Date.now();
  return withTables(db, async () => {
    let m = await db.prepare('SELECT id FROM member WHERE room = ? AND provider = ? AND pid = ?').bind(room, provider, pid).first();
    let isNew = false;
    if (!m) {
      const nick = '국민' + String(Math.floor(1000 + Math.random() * 9000));
      await db.prepare('INSERT INTO member (room, provider, pid, nick, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT(room, provider, pid) DO NOTHING').bind(room, provider, pid, nick, now).run();
      m = await db.prepare('SELECT id FROM member WHERE room = ? AND provider = ? AND pid = ?').bind(room, provider, pid).first();
      isNew = true;
    }
    const token = rand(32);
    await db.batch([
      db.prepare('INSERT INTO member_session (th, uid, exp) VALUES (?, ?, ?)').bind(await sha256hex(token), m.id, now + SESSION_DAYS * DAY),
      db.prepare('DELETE FROM member_session WHERE exp < ?').bind(now),
    ]);
    return { token, isNew };
  });
}

// 닉네임: 2~12자, 한글·영문·숫자·밑줄만. 지도에 보일 수 있는 글자라 좁게 받는다.
export function cleanNick(s) {
  const v = String(s || '').trim();
  return /^[가-힣a-zA-Z0-9_]{2,12}$/.test(v) ? v : null;
}
// 닉네임은 지도 이름표로 모두에게 보이고 한 번 정하면 못 바꾼다(2026-12-13). 그래서 욕설·성적인 말·혐오 표현과
// 운영자인 척하는 이름은 받지 않는다. 사이에 밑줄·숫자를 끼워 넣어도 걸리도록 그것들을 빼고 본다.
const BAD_WORDS = ['씨발', '시발', '씨바', '쓰발', '씹', '좆', '좃', '병신', '븅신', '지랄', '개새끼', '개새', '새끼', '미친놈', '미친년', '닥쳐', '꺼져', '엿먹',
  '느금', '니애미', '니미', '애미', '애비', '엄창', '섹스', '야동', '자지', '보지', '성기', '강간', '성폭', '창녀', '걸레', '변태', '음란',
  '한남', '김치녀', '된장녀', '틀딱', '급식충', '맘충', '짱깨', '쪽바리', '깜둥', '일베', '메갈', '자살', '죽어', '죽여', '살인', '히틀러', '나치',
  'fuck', 'fuk', 'shit', 'bitch', 'sex', 'porn', 'nigg', 'dick', 'pussy', 'asshole', 'cunt', 'rape', 'nazi', 'hitler', 'sibal', 'ssibal'];
const FAKE_STAFF = ['운영자', '운영진', '관리자', '팔로워왕국', '공식', 'admin', 'official', 'followerkingdom', 'staff'];
// 우두머리처럼 보이는 이름(2026-12-13 사용자 "그런 닉네임 막아줘"): 왕은 국민이 뽑는 자리라 닉네임으로 가질 수 없다.
// '왕'은 끝에 올 때만 막는다(인스타국왕, 해적왕). 왕자·왕눈이·왕국처럼 다른 낱말은 된다.
const RULERS = ['국왕', '여왕', '황제', '여제', '대통령', '총리', '국가원수', '수령', '폐하', '임금', '군주', '천황', '술탄', 'president', 'emperor', 'empress', 'queen', 'primeminister'];
function rulerNick(v) {
  if (RULERS.some((w) => v.includes(w)) || /왕$/.test(v)) return true;
  return /^king(?!dom)|king$/.test(v) && !/viking$/.test(v);
}
export function nickBlocked(nick) {
  const v = String(nick || '').toLowerCase().replace(/[_0-9]/g, '');
  return BAD_WORDS.some((w) => v.includes(w)) || FAKE_STAFF.some((w) => v.includes(w)) || rulerNick(v);
}

// 다른 사이트가 몰래 보내는 요청을 막는다: 요청을 보낸 곳이 이 사이트여야 한다.
export function sameOrigin(request) {
  const o = request.headers.get('origin');
  return !!o && o === new URL(request.url).origin;
}

// ── 업체별 로그인 ─────────────────────────────────────────────
export function keysOf(env, provider) {
  if (provider === 'kakao') return env.KAKAO_REST_KEY && env.KAKAO_CLIENT_SECRET ? { id: env.KAKAO_REST_KEY, secret: env.KAKAO_CLIENT_SECRET } : null;
  if (provider === 'google') return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET } : null;
  return null;
}
export const redirectUri = (request, provider) => `${new URL(request.url).origin}/auth/${provider}/callback`;

export function authorizeUrl(request, provider, keys, state) {
  const q = new URLSearchParams({ client_id: keys.id, redirect_uri: redirectUri(request, provider), response_type: 'code', state });
  if (provider === 'kakao') return 'https://kauth.kakao.com/oauth/authorize?' + q;
  q.set('scope', 'openid'); // 구글에는 "누구인지 번호만" 요청한다. 이메일·이름(email, profile)은 요청하지 않는다
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}

const form = (o) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams(o).toString() });
function b64urlJson(s) {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

// 로그인 뒤 받은 code 를 업체에 보내 "이 사람의 번호"만 받아 온다. 실패하면 null.
export async function providerId(request, provider, keys, code) {
  const base = { grant_type: 'authorization_code', client_id: keys.id, client_secret: keys.secret, redirect_uri: redirectUri(request, provider), code };
  if (provider === 'kakao') {
    const t = await fetch('https://kauth.kakao.com/oauth/token', form(base));
    if (!t.ok) return null;
    const tok = (await t.json()).access_token;
    if (!tok) return null;
    const r = await fetch('https://kapi.kakao.com/v1/user/access_token_info', { headers: { authorization: 'Bearer ' + tok } });
    if (!r.ok) return null;
    const id = (await r.json()).id;
    return id ? String(id) : null;
  }
  if (provider === 'google') {
    const t = await fetch('https://oauth2.googleapis.com/token', form(base));
    if (!t.ok) return null;
    const idt = (await t.json()).id_token;
    if (!idt || idt.split('.').length !== 3) return null;
    // 구글 서버에서 방금 직접 받은 것이라 서명 검사 대신 받는 곳(aud)과 보낸 곳(iss), 기한만 본다
    let p; try { p = b64urlJson(idt.split('.')[1]); } catch (e) { return null; }
    if (p.aud !== keys.id || !/^(https:\/\/)?accounts\.google\.com$/.test(p.iss || '') || !(p.exp * 1000 > Date.now())) return null;
    return p.sub ? String(p.sub) : null;
  }
  return null;
}

// 탈퇴할 때 카카오 쪽 "연결된 서비스"에서도 끊는다(2026-12-13). 카카오 앱의 어드민 키(KAKAO_ADMIN_KEY)가 Cloudflare 설정에 있을 때만 돈다.
// 로그인 토큰을 저장하지 않기 때문에 어드민 키로 그 사람 번호를 지정해 끊는다. 실패해도 우리 쪽 탈퇴는 그대로 끝낸다.
// 구글은 번호(openid)만 받고 토큰을 남기지 않아 여기서 끊을 방법이 없다(본인이 구글 계정 설정에서 지울 수 있다).
export async function unlinkProvider(env, provider, pid) {
  if (provider !== 'kakao' || !env.KAKAO_ADMIN_KEY || !pid) return false;
  try {
    const r = await fetch('https://kapi.kakao.com/v1/user/unlink', { method: 'POST', headers: { authorization: 'KakaoAK ' + env.KAKAO_ADMIN_KEY, 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams({ target_id_type: 'user_id', target_id: String(pid) }).toString() });
    return r.ok;
  } catch (e) { return false; }
}
