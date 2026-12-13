// 카카오·구글 로그인. /auth/kakao/start → 업체 로그인 화면 → /auth/kakao/callback → /account
// 열쇠(KAKAO_REST_KEY, KAKAO_CLIENT_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)는 Cloudflare 설정에만 둔다. 없으면 로그인만 꺼지고 사이트는 그대로 돈다.
import { PROVIDERS, keysOf, authorizeUrl, providerId, signIn, rand, cookie, cookiesOf, sessionCookie } from '../../../lib/auth.js';

const back = (request, q, cookies = []) => {
  const h = new Headers({ location: new URL('/account' + (q ? '?' + q : ''), request.url).toString(), 'cache-control': 'no-store' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(null, { status: 302, headers: h });
};
const STATE = (v, age) => cookie('fk_o', v, age, '/auth');

export async function onRequestGet({ request, env, params }) {
  const provider = String(params.provider || ''), step = String(params.step || '');
  if (!PROVIDERS.includes(provider) || !['start', 'callback'].includes(step)) return new Response('Not found', { status: 404 });
  const keys = keysOf(env, provider);
  if (!env.DB || !keys) return back(request, 'e=setup');

  if (step === 'start') {
    const state = rand(16);
    return new Response(null, { status: 302, headers: { location: authorizeUrl(request, provider, keys, state), 'set-cookie': STATE(state, 600), 'cache-control': 'no-store' } });
  }

  const u = new URL(request.url), clear = STATE('', 0);
  const state = u.searchParams.get('state') || '', code = u.searchParams.get('code') || '';
  if (u.searchParams.get('error') || !code) return back(request, 'e=cancel', [clear]);
  // 로그인을 시작한 그 브라우저가 맞는지 확인한다
  if (!state || state !== cookiesOf(request).fk_o) return back(request, 'e=state', [clear]);
  let pid = null;
  try { pid = await providerId(request, provider, keys, code); } catch (e) {}
  if (!pid) return back(request, 'e=fail', [clear]);
  try {
    const { token, isNew } = await signIn(request, env, provider, pid);
    return back(request, isNew ? 'new=1' : '', [clear, sessionCookie(token)]);
  } catch (e) { return back(request, 'e=fail', [clear]); }
}
