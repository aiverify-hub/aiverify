/* V5154 (Cary, Dec 26, 2026): the waiting cartoon for every wait that is not the main check (which has its own).
   The words show and pulse at once. The picture comes after 1.5 seconds, so a quick answer never flashes a cartoon,
   and then the page moves to it unless the visitor is already looking around. Replacing what is in the box ends it. */
(function(){
  'use strict';
  const PICTURES=['AIV_SCAN_V7_01_ANALYZING','AIV_SCAN_V7_02_GATHERING','AIV_SCAN_V7_03_ANALYZING_DATA','AIV_SCAN_V7_04_CONFLICTING','AIV_SCAN_V7_05_RECOVERING'];
  const START=1500,HOLD=3000;
  function addStyle(){
    if(document.getElementById('aivWaitStyle'))return;
    const s=document.createElement('style');s.id='aivWaitStyle';
    s.textContent='.aivWait{max-width:600px;margin:0 auto;padding:12px;text-align:center;background:#f3f6f9;color:#17324b;border-radius:12px}.aivWaitPicture{aspect-ratio:1672/941;margin:0 0 12px}.aivWait img{display:block;width:100%;height:100%;object-fit:contain}.aivWait p{margin:0;font-size:21px;line-height:1.3;font-weight:900;color:#17324b;animation:aivWaitPulse 1.8s ease-in-out infinite}@keyframes aivWaitPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.97)}}';
    document.head.append(s);
  }
  window.AivWaiting=function(host,words){
    addStyle();
    const box=document.createElement('div'),caption=document.createElement('p');let moved=false;
    box.className='aivWait';caption.textContent=words;box.append(caption);host.replaceChildren(box);
    const looking=()=>{moved=true;};
    for(const kind of ['touchmove','wheel'])window.addEventListener(kind,looking,{passive:true,once:true});
    setTimeout(function(){
      for(const kind of ['touchmove','wheel'])window.removeEventListener(kind,looking);
      if(!box.isConnected)return;
      const frame=document.createElement('div'),picture=document.createElement('img');let n=0;
      frame.className='aivWaitPicture';picture.alt=''; // the frame holds the space, so the page moves to the right place before the picture arrives
      picture.onerror=()=>frame.remove(); // the pulsing words stay
      picture.src='/'+PICTURES[0]+'.webp';frame.append(picture);box.prepend(frame);
      if(!moved&&box.offsetParent)box.scrollIntoView({block:'center',behavior:'auto'});
      const turn=setInterval(function(){
        if(!frame.isConnected||!box.isConnected||n>=PICTURES.length-1){clearInterval(turn);return;}
        picture.src='/'+PICTURES[++n]+'.webp';
      },HOLD);
    },START);
    return function(){box.remove();};
  };
})();
