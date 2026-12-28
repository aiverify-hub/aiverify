// V5154 (Cary, Dec 26, 2026): the waiting cartoon with pulsing words shows in every wait, and goes away with the answer.
'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=read('index.html'),words=read('words/index.html'),code=read('waiting-cartoon.js');
function page(){
  const timers=[],listeners={};let moves=0;
  const node=tag=>({tag,children:[],isConnected:false,offsetParent:{},style:{},append(...n){for(const x of n){x.parent=this;x.isConnected=true;this.children.push(x);}},prepend(n){n.parent=this;n.isConnected=true;this.children.unshift(n);},
    replaceChildren(...n){for(const c of this.children)c.isConnected=false;this.children=[];this.append(...n);},remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);},scrollIntoView(){moves++;}});
  const c={window:{addEventListener:(k,f)=>listeners[k]=f,removeEventListener:k=>delete listeners[k]},document:{getElementById:()=>null,createElement:node,head:node('head')},setTimeout:(f,ms)=>timers.push({f,ms}),setInterval:(f,ms)=>{timers.push({f,ms,every:true});return timers.length-1;},clearInterval:i=>{timers[i].off=true;}};
  vm.runInNewContext(code,c);return {host:node('div'),timers,listeners,wait:c.window.AivWaiting,moves:()=>moves};
}
test('the words show at once, the picture and the move only after the short delay',()=>{
  const p=page();p.wait(p.host,'Finding videos…');const box=p.host.children[0];
  a.equal(box.children.length,1);a.equal(box.children[0].textContent,'Finding videos…');a.equal(p.moves(),0);a.equal(p.timers[0].ms,1500);
  p.timers[0].f();a.equal(box.children[0].className,'aivWaitPicture');const picture=box.children[0].children[0];a.equal(picture.tag,'img');a.match(picture.src,/^\/AIV_SCAN_V7_01/);a.equal(p.moves(),1);
  for(let i=0;i<9;i++)if(!p.timers[1].off)p.timers[1].f();a.match(picture.src,/V7_05/);
});
test('a quick answer never shows a picture or moves the page',()=>{
  for(const end of [p=>p.host.replaceChildren(),p=>p.stop()]){const p=page();p.stop=p.wait(p.host,'x');const box=p.host.children[0];end(p);p.timers[0].f();a.equal(box.children.length,1);a.equal(p.moves(),0);a.equal(p.timers.length,1);}
});
test('the page does not jump while the visitor is moving it, or when the box is out of sight',()=>{
  let p=page();p.wait(p.host,'x');p.listeners.touchmove();p.timers[0].f();a.equal(p.moves(),0);a.equal(p.host.children[0].children.length,2);
  p=page();p.wait(p.host,'x');p.host.children[0].offsetParent=null;p.timers[0].f();a.equal(p.moves(),0);
});
test('a picture that will not load leaves the pulsing words',()=>{const p=page();p.wait(p.host,'x');p.timers[0].f();const box=p.host.children[0];box.children[0].children[0].onerror();a.equal(box.children.length,1);a.equal(box.children[0].tag,'p');});
test('every picture exists, and the words pulse',()=>{for(const n of code.match(/AIV_SCAN_V7_\w+/g))a.ok(fs.existsSync(path.join(root,n+'.webp')),n);a.match(code,/animation:aivWaitPulse/);});
test('both pages load it, and every wait uses it',()=>{
  a.ok(html.includes('<script src="waiting-cartoon.js"></script>'));a.ok(words.includes('<script src="/waiting-cartoon.js"></script>'));
  for(const call of ["aivWait(root,'Checking the text\\u2026')","aivWait(root,'Finding videos…')","aivWait(wait,'Checking your file…')","aivWait(aivAiNode('adPictureStatus'),'Reading the words in the picture\\u2026')"])a.ok(html.includes(call),call);
  a.ok(words.includes("aivWait($('status'),'Checking the text…')"));
  for(const bare of ["textContent='Finding videos…'","textContent='Checking the text\\u2026'"]){a.ok(!html.includes(bare),bare);a.ok(!words.includes(bare),bare);}
});
test('without the cartoon file the words still show and go away',()=>{for(const h of [html,words]){const f=Function(h.match(/function aivWait\(host,words\)\{.*\}/)[0]+';return aivWait;')(),host={textContent:''};const stop=f(host,'Finding videos…');a.equal(host.textContent,'Finding videos…');stop();a.equal(host.textContent,'');}});
test('the line above the green button pulses only while something is going on',()=>{
  a.match(html,/#lastAction\.isWaiting\{animation:aivCaptionPulse/);
  const rule=new RegExp(html.match(/toggle\('isWaiting',\/(.+?)\/\.test/)[1]);
  for(const t of ['Scanning...','Still analyzing...','Looking…','Starting...'])a.match(t,rule);for(const t of ['Done','','Timed out','Timed out — saved data available for Retry'])a.doesNotMatch(t,rule);
});
test('Clear, typing, or another check ends the wait for an ad picture at once',()=>{
  const c={window:{}};vm.runInNewContext(html.match(/let aivStopPictureWait=null;\s+function aivEndPictureRead\(\)\{.*\}/)[0].replace('let ','var '),c);let stops=0;c.aivStopPictureWait=()=>stops++;
  c.aivEndPictureRead();c.aivEndPictureRead();a.equal(stops,1);a.equal(c.window.aivAdPictureTurn,2);
  for(const use of ["clearNode.addEventListener('click',aivEndPictureRead)","typedNode.addEventListener('input',aivEndPictureRead)","{aivEndPictureRead();homeWordsTurn++;","aivStopPictureWait=aivWait(","    aivEndPictureRead(); // AD_PICTURE_V5133"])a.ok(html.includes(use),use);
  a.match(html,/homeWordsTurn\+\+;if\(el\('lastAction'\)\.textContent==='Looking\\u2026'\)setText\('lastAction',''\);/);
});
test('the main check looks a second time, but not if the visitor moved the page',()=>{const f=html.slice(html.indexOf('function aivCenterScanCartoon'),html.indexOf('function startAivScanCartoonSequence'));a.match(f,/touchmove/);a.match(f,/if\(moved\|\|runId!==activeRenderRun\|\|!caption\)return;/);a.match(f,/behavior:'auto'/);});
