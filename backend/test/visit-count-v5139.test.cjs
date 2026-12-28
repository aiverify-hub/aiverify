'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),create=require('../modules/visit-count.cjs');
function setup(){let now=Date.parse('2026-12-22T04:30:00Z'),body;const dir=fs.mkdtempSync(path.join(os.tmpdir(),'visits39-')),deps={dir,now:()=>now,sameOrigin:r=>r.headers.origin==='https://site.test',readBody:async(r,max)=>{a.equal(max,512);return body;},send:(res,status,type,text)=>Object.assign(res,{status,body:JSON.parse(text)})},counter=create(deps);return {dir,deps,counter,setNow:n=>now=n,async send(events,extra={}){body=events;const res={};await counter.route({method:'POST',headers:{origin:'https://site.test','user-agent':'Ordinary Browser',...extra}},res);return res;}};}
test('only fixed event names, bounded body, method, origin and global rate limit',async()=>{
 const x=setup();for(const body of [{events:['question text']},{events:['opened'],ip:'address'},{events:[]},{events:['opened','opened']},{events:['opened'],ours:true},null])a.equal((await x.send(body)).status,400);
 a.equal((await x.send({events:['opened']},{origin:'https://other.test'})).status,403);
 const res={};await x.counter.route({method:'GET',headers:{}},res);a.equal(res.status,405);
 let last;for(let i=0;i<601;i++)last=await x.send({events:['opened','opened:home']});a.equal(last.status,429);
});
test('Eastern dates, durable restart, aggregate-only file, bot exclusion, nonnegative left',async()=>{
 const x=setup();await x.send({events:['opened','opened:home']});await x.send({events:['engaged','tapped','tapped:questions','used','used:questions']});
 const saved=JSON.parse(fs.readFileSync(path.join(x.dir,'visit-counts.json'),'utf8'));a.deepEqual(Object.keys(saved),['2026-12-21']);a.deepEqual(saved['2026-12-21'],{opened:1,'opened:home':1,engaged:1,tapped:1,'tapped:questions':1,used:1,'used:questions':1});
 a.equal(create(x.deps).summary()[0].opened,1);a.equal(x.counter.summary()[0].left,0);
 for(const ua of ['Googlebot','HeadlessChrome','python-requests','Playwright'])await x.send({events:['opened']},{'user-agent':ua});a.equal(x.counter.summary()[0].opened,1);
 x.setNow(Date.parse('2026-12-22T05:30:00Z'));await x.send({events:['engaged']});a.equal(x.counter.summary()[0].day,'2026-12-22');a.equal(x.counter.summary()[0].left,0);a.equal(x.counter.summary().length,14);
});
test('corrupt durable data is not overwritten',async()=>{const x=setup(),file=path.join(x.dir,'visit-counts.json');fs.writeFileSync(file,'bad');a.equal((await x.send({events:['opened','opened:home']})).status,503);a.equal(fs.readFileSync(file,'utf8'),'bad');});
function client({ours=false,webdriver=false,ua='Browser',visibility='visible',prerender=false}={}){const sent=[],listeners={},doc={visibilityState:visibility,prerendering:prerender,addEventListener:(k,v)=>listeners[k]=v},context={window:{},navigator:{webdriver,userAgent:ua},document:doc,Set,JSON,fetch:async(u,o)=>{sent.push(JSON.parse(o.body));return {};}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../visit-count.js'),'utf8'),context);const c=context.window.AivVisits({url:'/visit-count',page:'home',excluded:()=>ours});return {sent,doc,listeners,c};}
test('one opened/aggregate tap/use per load, per-tool flags, no identifiers or browser storage',()=>{const x=client();x.c.tap('questions');x.c.tap('questions');x.c.tap('forms');x.c.use('forms');x.c.use('forms');x.c.use('questions');const flat=x.sent.flatMap(b=>b.events);for(const e of ['opened','opened:home','engaged','tapped','used','tapped:questions','tapped:forms','used:forms','used:questions'])a.equal(flat.filter(v=>v===e).length,1,e);a.ok(x.sent.every(b=>Object.keys(b).join()==='events'));});
test('ours/admin callback, automation, hidden and prerendered pages are excluded until shown',()=>{
 for(const options of [{ours:true},{webdriver:true},{ua:'HeadlessChrome'},{ua:'Googlebot'}]){const x=client(options);x.c.tap('questions');x.c.use('questions');a.equal(x.sent.length,0);}
 const x=client({visibility:'hidden',prerender:true});a.equal(x.sent.length,0);x.doc.visibilityState='visible';x.listeners.visibilitychange();a.equal(x.sent.length,0);x.doc.prerendering=false;x.listeners.prerenderingchange();a.equal(x.sent.length,1);
});
test('admin-only integration and legal disclosure remain explicit',()=>{const source=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');a.match(source,/pathname==='\/analytics\/visits'\)\{if\(!v2872AnalyticsAccess\(req,res,u\)\)return/);a.match(fs.readFileSync(path.join(__dirname,'../../legal.html'),'utf8'),/These are totals only; they do not say who you are/);});
test('the home page starts the count, counts each button and each use, and skips our own computers',()=>{const page=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
 a.match(page,/homeVisits=AivVisits\(\{url:BACKEND_BASE_URL\+'\/visit-count',page:homePage,excluded:\(\)=>aivOursDevice\(\)\|\|!!localStorage\.getItem\('aiv_beta_admin_session_v1'\)\}\)/);
 a.match(page,/#homeNavigation a,[^\n]*?'\)\)a\.addEventListener\('click',\(\)=>\{if\(homeVisits\)homeVisits\.tap/);
 for(const tool of ['how-to-videos','scriptures-find','image','ad-picture'])a.ok(page.includes("homeVisits.use('"+tool+"')"),tool);
 a.doesNotMatch(page,/in the Scriptures/);
});
test('one connection cannot use up everyone\u2019s share, and its address is never written',async()=>{const x=setup();let who='203.0.113.7';x.deps.requestIp=()=>who;let last;a.equal((await x.send({events:['opened']})).status,400,'opened needs its page');
 for(let i=0;i<41;i++)last=await x.send({events:['opened','opened:home']});a.equal(last.status,429);who='203.0.113.8';a.equal((await x.send({events:['opened','opened:home']})).status,200);
 a.doesNotMatch(fs.readdirSync(x.dir).map(f=>fs.readFileSync(path.join(x.dir,f),'utf8')).join(''),/203\.0/);
});
test('Answer Pages are counted apart from the site, and every one carries the count',async()=>{const x=setup();
 await x.send({events:['opened','opened:answers']});await x.send({events:['opened','opened:answers']});await x.send({events:['engaged','tapped','tapped:answer-ask']});
 await x.send({events:['opened','opened:home']});await x.send({events:['opened','opened:home']});await x.send({events:['engaged','tapped','tapped:questions']});
 a.deepEqual(x.counter.summary()[0],{day:'2026-12-21',opened:2,tapped:1,used:0,left:1,answers:2,asked:1,buttons:{questions:1,'how-to-videos':0,forms:0,'images-videos':0,'ad-scams':0,scriptures:0,answers:0}});
 const dir=path.join(__dirname,'../../answers');for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.html')))a.ok(fs.readFileSync(path.join(dir,f),'utf8').includes('<script src="/visit-count.js" defer></script><script src="/answers/visits.js" defer></script>'),f);
});
test('the Answer Page script skips our own devices, and counts one open and one ask',()=>{const code=['../../visit-count.js','../../answers/visits.js'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8'));
 const run=ours=>{const sent=[];let click;const c={window:{},navigator:{userAgent:'Browser'},location:{hostname:'aiverify-tool.onrender.com'},localStorage:{getItem:k=>ours&&k==='aiv_ours_device'?'1':null},document:{visibilityState:'visible',addEventListener(){},querySelectorAll:()=>[{addEventListener:(_,f)=>click=f}]},Set,JSON,fetch:(u,o)=>{sent.push([u,...JSON.parse(o.body).events]);return Promise.resolve();}};
  vm.createContext(c);vm.runInContext(code[0],c);c.AivVisits=c.window.AivVisits;vm.runInContext(code[1],c);click();click();return sent;};
 a.equal(JSON.stringify(run(false)),JSON.stringify([['https://aiverify-backend.onrender.com/visit-count','opened','opened:answers'],['https://aiverify-backend.onrender.com/visit-count','engaged','tapped','tapped:answer-ask']]));a.equal(run(true).length,0);
});
test('every home page button and link is counted by name and shown in Scan Review',async()=>{const page=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),nav=page.match(/<nav id="homeNavigation"[\s\S]*?<\/nav>/)[0];
 const names=[...nav.matchAll(/<a href="([^"]*)"/g)].map(m=>m[1].slice(1)).concat('answers');a.equal(names.length,7);a.match(page,/#homeNavigation a,#aboutScriptures a\[href="\/answers\/"\]/);assertTap(page);
 const x=setup();for(const n of names)a.equal((await x.send({events:['engaged','tapped','tapped:'+n]})).status,200,n);
 const buttons=x.counter.summary()[0].buttons;a.deepEqual(Object.keys(buttons).sort(),[...names].sort());a.ok(Object.values(buttons).every(n=>n===1));
 const src=page.slice(page.indexOf('async function aivLoadVisits'),page.indexOf('\n',page.indexOf('async function aivLoadVisits')));
 const make=tag=>({tag,kids:[],textContent:'',append(...k){this.kids.push(...k);},replaceChildren(...k){this.kids=k;}}),root=make('root');
 const load=vm.runInNewContext('('+src.trim()+')',{fetch:async()=>({ok:true,json:async()=>({days:x.counter.summary()})}),BACKEND_BASE_URL:'',aivReviewAdminHeaders:()=>({}),el:()=>root,document:{createElement:make}});await load();
 a.deepEqual(root.kids.map(k=>k.tag),['h2','table','h2','table']);const rows=root.kids[3].kids;a.equal(rows.length,15);a.deepEqual(rows[0].kids.map(k=>k.textContent),['Day (Eastern)','Questions','How-To Videos','Forms','Images & Videos','Ad Scams','Scriptures','Popular answers']);a.deepEqual(rows[1].kids.map(k=>k.textContent).slice(1),Array(7).fill('1'));a.equal(root.kids[1].kids[1].kids[2].textContent,'7');
});
function assertTap(page){a.match(page,/homeVisits\.tap\(a\.hash\.slice\(1\)\|\|'answers'\)/);}
