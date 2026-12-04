/* 배경음악: 사이트 어디서나 잔잔하게 틀고, 단추로 켜고 끈다. 고른 것은 기억한다(localStorage 'fk_bgm').
   브라우저가 소리 자동 재생을 막으므로, 켜진 상태면 화면을 처음 누를 때 시작한다. 영상 뽑기(#rec)에서는 안 튼다 */
(function(){
  if(location.hash.indexOf('#rec')===0||/[?&]embed/.test(location.search))return;
  var on=true;try{on=localStorage.getItem('fk_bgm')!=='off'}catch(e){}
  var a=new Audio('bgm.mp3');a.loop=true;a.volume=0.32;a.preload='none';
  var b=document.createElement('button');b.type='button';b.id='bgmBtn';
  var zoom=document.getElementById('zoom');
  if(zoom)zoom.insertBefore(b,zoom.firstChild);
  else{b.style.cssText='position:fixed;right:14px;bottom:14px;z-index:9;width:48px;height:48px;border:0;border-radius:14px;background:#0e1a3a;color:#ffcd46;font-size:20px;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.35)';document.body.appendChild(b)}
  function show(){b.textContent=on?'🔊':'🔇';b.setAttribute('aria-label',on?'배경음악 끄기':'배경음악 켜기');b.title=on?'배경음악 끄기':'배경음악 켜기'}
  function play(){if(on&&!document.hidden)a.play().catch(function(){})}
  function first(){play();if(!a.paused||!on){removeEventListener('pointerdown',first,true);removeEventListener('keydown',first,true)}}
  b.addEventListener('click',function(e){e.stopPropagation();on=!on;try{localStorage.setItem('fk_bgm',on?'on':'off')}catch(x){}show();if(on)play();else a.pause()});
  addEventListener('pointerdown',first,true);addEventListener('keydown',first,true);
  document.addEventListener('visibilitychange',function(){if(document.hidden)a.pause();else play()});
  show();play();window.fkBgm={audio:a,isOn:function(){return on}};
})();
