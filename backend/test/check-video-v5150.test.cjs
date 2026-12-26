'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'../modules/check-video/page.html'),'utf8');
function harness({reduced=false,search='',saved=false}={}){
 const ids={},listeners={},scrolls=[],requests=[],images=[];let pending,interval,top=400;
 class N {constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.dataset={};this.hidden=false;this.value='';this.events={};this._text='';}set textContent(v){this._text=v;this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}set innerHTML(v){this.textContent=v;}setAttribute(k,v){this[k]=v;}getAttribute(k){return this[k];}appendChild(n){this.children.push(n);n.parentNode=this;return n;}removeChild(n){this.children=this.children.filter(x=>x!==n);n.parentNode=null;}addEventListener(k,f){this.events[k]=f;}focus(){doc.activeElement=this;}blur(){doc.activeElement=null;}scrollIntoView(opts){scrolls.push({node:this,opts});}getBoundingClientRect(){return {top};}querySelectorAll(){return [];}querySelector(){return null;}set src(v){this._src=v;images.push(v);}get src(){return this._src;}}
 const doc={getElementById:id=>ids[id]||(ids[id]=new N('div')),createElement:t=>new N(t),createTextNode:t=>{const n=new N('text');n.textContent=t;return n;},documentElement:{getAttribute:k=>k==='data-mode'?'public':k==='data-backend'?'BE_AIV_v5156':null},addEventListener(){},querySelectorAll:()=>[],body:{classList:{add(){},remove(){}}}};
 for(const id of ['url','tx'])doc.getElementById(id).tagName='TEXTAREA';
 const ctx={document:doc,location:{hostname:'localhost',search,hash:''},URLSearchParams,AbortController,navigator:{},Date,console,setTimeout,clearTimeout,setInterval:f=>(interval=f,1),clearInterval:()=>interval=null,requestAnimationFrame:f=>f(),window:{scrollY:0,matchMedia:()=>({matches:reduced}),addEventListener:(k,f)=>listeners[k]=f,removeEventListener:k=>delete listeners[k]},fetch:(url,opts)=>{requests.push({url,body:opts?.body&&JSON.parse(opts.body)});if(url==='/help-contacts')return Promise.resolve({json:async()=>({})});if(url==='/check-video/run'){if(opts&&JSON.parse(opts.body).savedOnly)return Promise.resolve({json:async()=>saved?{ok:true,summary:'Saved answer'}:{ok:false}});return new Promise((resolve,reject)=>pending={resolve:r=>resolve({json:async()=>r}),reject});}return Promise.resolve({ok:true,json:async()=>({ok:true})});}};
 vm.runInNewContext([...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n').replace('})();','window.sampleForTest=openSample;})();'),ctx);
 return {ids,doc,scrolls,requests,images,listeners,sample:()=>ctx.window.sampleForTest({id:"abcdefghijk"}),start(){ids.url.value='https://youtu.be/abcdefghijk';ids.url.focus();ids.go.events.click({});},done:r=>pending.resolve(r),fail:()=>pending.reject(Error('offline')),tick:()=>interval(),shift:()=>top+=80,flush:()=>new Promise(r=>setImmediate(r))};
}
test('v5150 header, versions, fixed URL and one pulse scene use real page code',()=>{
 a.doesNotMatch(html,/What would you like|modeRow|modeBtn|goInfo|goAi|scene-[2-5]|30 to 90|START_MS/);a.equal((html.match(/<h[12][^>]*>Check a Video<\/h[12]>/g)||[]).length,1);
 a.match(html,/Searching for Truth &middot; Free beta/);a.match(html,/CV_AIV_v5156/);a.match(html,/height:140px; min-height:140px; max-height:140px; overflow:auto/);a.match(html,/aspect-ratio:1672\/941/);a.match(html,/watchPulse 3s/);a.match(html,/opacity:\.55/);a.match(html,/prefers-reduced-motion:reduce.*animation:none/);
 const fe=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');a.match(fe,/FE_AIV_v5156/);a.doesNotMatch(fe,/resize:vertical/);a.match(fe,/textarea\{resize:none/);a.match(fs.readFileSync(path.join(__dirname,'../index.js'),'utf8'),/BE_AIV_v5156/);
 const h=harness();a.equal(h.ids.viewBack.href,'http://localhost:8080/#images-videos');
});
test('immediate progress, blur, timer, only one request image, successful result scroll',async()=>{
 const h=harness();h.start();a.equal(h.doc.activeElement,null);a.match(h.ids.result.textContent,/Watching the video.*This might take a minute.*0 seconds/s);a.equal(h.images.length,1);a.equal(h.images[0],'/check-video/img/scene-1.webp');a.equal(h.scrolls.length,1);h.tick();
 h.done({ok:true,summary:'Finished'});await h.flush();a.match(h.ids.result.textContent,/Finished/);a.equal(h.scrolls.length,2);a.equal(h.scrolls[1].opts.behavior,'smooth');a.equal(Object.keys(h.listeners).length,0);
});
test('image layout correction only before user scrolling; listeners cleaned',()=>{
 for(const moved of [false,true]){const h=harness();h.start();const img=h.ids.result.children[0].children[0].children[0];h.shift();if(moved)h.listeners.touchmove({type:'touchmove'});img.onload();a.equal(h.scrolls.length,moved?1:2);}
});
test('network and server errors scroll; reduced motion uses instant',async()=>{
 for(const network of [false,true]){const h=harness({reduced:true});h.start();network?h.fail():h.done({ok:false,error:'Unavailable'});await h.flush();a.equal(h.scrolls.length,2);a.ok(h.scrolls.every(s=>s.opts.behavior==='instant'));a.match(network?h.ids.status.textContent:h.ids.result.textContent,network?/failed/:/Unavailable/);}
});
test('address saved result scrolls, unsaved address retains explicit check gate',async()=>{
 for(const saved of [false,true]){const h=harness({search:'?url=https://youtu.be/abcdefghijk',saved});await h.flush();a.equal(h.requests.filter(x=>x.url==='/check-video/run').length,1);a.equal(h.requests.find(x=>x.body?.savedOnly).body.savedOnly,true);if(saved){a.equal(h.scrolls.length,1);a.match(h.ids.result.textContent,/Saved answer/);}else {a.match(h.ids.status.textContent,/Press Check Video/);h.start();a.equal(h.images.length,1);}}
});
test('Samples share runCheck and keep existing close behavior; no URL autogrowth script',()=>{a.match(html,/function openSample\(it\) \{ closeSamples\(\); \$\('url'\).value = ''; runCheck\(ytUrl\(it.id\)\); \}/);a.doesNotMatch(html,/scrollHeight|\.style\.height/);});

test('actual Samples handler starts progress and reveals completion',async()=>{const h=harness();h.sample();a.equal(h.images.length,1);a.equal(h.scrolls.length,1);a.equal(h.requests.find(x=>x.url==='/check-video/run').body.url,'https://www.youtube.com/watch?v=abcdefghijk');h.done({ok:true,summary:'Sample answer'});await h.flush();a.equal(h.scrolls.length,2);a.match(h.ids.result.textContent,/Sample answer/);});
