// 관리자 확인: 사용자만 아는 열쇠(instagram/click_key.env, 상점 클릭 숫자와 같은 것)를 x-fk-key 머리말로 보낸다.
// 여기에는 그 열쇠의 SHA-256 값만 둔다. 틀리면 404 로 답해서 이런 주소가 있는지도 알 수 없게 한다.
const KEY_SHA = '6bd4646fd6f2a2e16f8a22b21cf0651d8904bdc1161582027d3412f6ef31a264';
export async function isAdmin(request) {
  const k = request.headers.get('x-fk-key') || '';
  if (k.length < 8 || k.length > 200) return false;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k));
  const hex = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
  let diff = 0; for (let i = 0; i < 64; i++) diff |= hex.charCodeAt(i) ^ KEY_SHA.charCodeAt(i);
  return diff === 0;
}
