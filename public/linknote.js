/* 내 국민 연결 결과 알림 띠(2026-12-15 사용자: 연동 신청한 사람에게도 결과가 가게).
   로그인한 사람이 첫 화면이나 지도를 열면 /api/link 로 결과를 보고, 지난번에 본 것과 달라졌을 때(연결됨·다시 올려 주세요) 위에 한 번 띄운다.
   본 것은 이 기기의 localStorage 'fk_linkseen' 에만 둔다. 영상 녹화(#rec), 끼워 넣은 화면(embed, iframe)에서는 띄우지 않는다. */
(function () {
  try {
    if (location.hash.indexOf('#rec') === 0 || new URLSearchParams(location.search).has('embed') || window.top !== window) return;
  } catch (e) { return; }
  var NAT = { ig: '인스타국', tt: '틱톡국', yt: '유튜브국' };
  function seen(v) { try { if (v === undefined) return localStorage.getItem('fk_linkseen') || ''; localStorage.setItem('fk_linkseen', v); } catch (e) { return ''; } }
  function show(l) {
    var ok = l.status === 'ok', who = (NAT[l.nation] || '') + ' @' + l.sns;
    var bar = document.createElement('div');
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000;width:min(92vw,440px);box-sizing:border-box;padding:14px 16px;border-radius:16px;font:500 15px/1.45 "Noto Sans KR",sans-serif;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.35);background:' + (ok ? '#1f6f4a' : '#8a3b2e');
    var t = document.createElement('div');
    var b = document.createElement('b'); b.textContent = ok ? '🎉 내 국민이 연결됐어요' : '🔁 연결 확인을 하지 못했어요';
    var p = document.createElement('div'); p.style.marginTop = '4px';
    p.textContent = ok ? who + ' 이(가) 내 계정과 이어졌어요. 이제 내 캐릭터를 꾸밀 수 있어요.' : who + ' 캡처로는 확인하지 못했어요. 아이디와 "' + (l.nation === 'yt' ? '채널 수정' : '프로필 편집') + '" 단추가 같이 보이게 다시 올려 주세요.';
    t.appendChild(b); t.appendChild(p); bar.appendChild(t);
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:10px;justify-content:flex-end';
    var go = document.createElement('a'); go.href = 'account.html'; go.textContent = ok ? '내 캐릭터 꾸미기' : '다시 올리기';
    go.style.cssText = 'padding:7px 12px;border-radius:10px;background:#fff;color:#14213d;font-weight:700;text-decoration:none';
    var x = document.createElement('button'); x.type = 'button'; x.textContent = '닫기';
    x.style.cssText = 'padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;font:inherit;cursor:pointer';
    x.onclick = function () { bar.remove(); };
    row.appendChild(go); row.appendChild(x); bar.appendChild(row);
    document.body.appendChild(bar);
    setTimeout(function () { if (bar.isConnected) bar.remove(); }, 15000);
  }
  function run() {
    fetch('/api/link', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var l = d && d.link; if (!l || !l.status) return;
      var key = l.status + ':' + l.nation + ':' + l.sns;
      if (key === seen()) return;
      seen(key);
      if (l.status === 'ok' || l.status === 'no') setTimeout(function () { show(l); }, 1200);
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
