'use strict';
// v5128 (Dec 16, 2026): our own scans are marked so visitors' can be found, and Mark All marks only the scans on the list at the click.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'d16b-'));
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_ANALYTICS_STORAGE_DIR:dir,AIV_CHECK_VIDEO_RUNS_DIR:dir+'/video',AIV_ANALYTICS_ADMIN_TOKEN:'test-only',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1'});
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'])delete process.env[k];
const B=require('../index.js'),{request}=require('./route-harness.cjs'),html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),video=fs.readFileSync(path.join(__dirname,'../modules/check-video/page.html'),'utf8');
const M=B.ANALYTICS_REVIEW_V2889,admin={'x-aiv-admin-token':'test-only'};
async function scan(extra){const g=JSON.parse((await request(B,'/auth/guest',{})).body).sessionToken,input='What is two plus two, test '+Math.random()+'?';await request(B,'/scan?compact=1',Object.assign({input,sessionToken:g,frontendVersion:'t'},extra));
  const rows=JSON.parse((await request(B,'/analytics/export',undefined,admin)).body).events.filter(e=>e.inputExact===input);a.equal(rows.length,1);return rows[0];}
test('only a scan that says it is ours is marked; the answer does not change; the mark is in the saved history',async()=>{
  const ours=await scan({ours:true});a.equal(ours.ours,true);
  for(const x of [{},{ours:false},{ours:'true'},{ours:1},{ours:null}])a.equal((await scan(x)).ours,false,JSON.stringify(x));
  const line=fs.readFileSync(path.join(dir,'scan-events.jsonl'),'utf8').split('\n').find(l=>l.includes(ours.eventId));a.equal(JSON.parse(line).ours,true);
  const un=x=>String(x).replace(/test [\d.e-]+/g,'');a.equal(un((await scan({})).userVisibleResultExact),un(ours.userVisibleResultExact));});
test('marking a scan Reviewed keeps the mark',async()=>{const e=await scan({ours:true});const r=await request(B,'/analytics/review/update',{eventIds:[e.eventId],review:{reviewed:true}},admin);a.equal(r.statusCode,200);
  const x=JSON.parse((await request(B,'/analytics/export',undefined,admin)).body).events.find(y=>y.eventId===e.eventId);a.equal(x.review.reviewed,true);a.equal(x.ours,true);});
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(x=>x[1]),ctx={};ctx.window=ctx;vm.createContext(ctx);for(const s of scripts.filter(x=>x.includes('root.AIVReviewT494=api')||x.includes('root.AIVReviewT508=api')))vm.runInContext(s,ctx);const R=ctx.AIVReviewT508;
const E=[{eventId:'1',ours:true},{eventId:'2',ours:false},{eventId:'3'},{eventId:'4',ours:false,frontendVersion:'check-video-internal'},{eventId:'5',ours:false,testerId:'t1',testerName:'Rachel',review:{reviewed:true}}].map((e,i)=>({timestamp:'2026-12-16T12:00:0'+i+'.000Z',inputExact:'same words?',testerId:'guest_x',testerName:'Anonymous visitor',...e}));
const ids=(group,filter='all')=>[...R.project({events:E},{round:'all',filter,group}).runs].map(e=>e.eventId).sort().join();
test('Visitors only leaves out ours, the site itself and older unmarked scans; nothing is hidden from Everyone',()=>{
  a.equal(ids('visitors'),'2,5');a.equal(ids('ours'),'1');a.equal(ids('everyone'),'1,2,3,4,5');a.equal(ids(undefined),'1,2,3,4,5');a.equal(ids('visitors','unreviewed'),'2');
  a.deepEqual(E.map(e=>R.whoLabel(e)),['Ours','Visitor','Not marked','AIVerify itself, while checking a video','Visitor (signed in: Rachel)']);});
test('Mark All touches only the scans on the list being shown',()=>{const o=g=>[...R.eligible(R.project({events:E},{round:'all',filter:'unreviewed',group:g}),'2027-01-01')].sort().join();a.equal(o('visitors'),'2');a.equal(o('ours'),'1');a.equal(o('everyone'),'1,2,3,4');});
// The real button code, with a list that can change while it is being loaded again.
function bulk({start,later,group='visitors',during,answer=true,search=''}){
  const nodes={},node=id=>nodes[id]||(nodes[id]={textContent:'',value:id==='t508Search'?search:'',disabled:false}),asked=[],sent=[];let loads=0;
  const c={el:node,JSON,Set,Error,AIVReviewT508:R,BACKEND_BASE_URL:'',AIV_BETA_REVIEW_FILTER:'unreviewed',AIV_REVIEW_GROUP:group,T494_EXPORT:start&&{events:start},aivReviewAdminHeaders:()=>({}),aivReviewRefused(){},window:{confirm:m=>{asked.push(m);return answer;}},
    t494Projection:()=>R.project(c.T494_EXPORT,{round:'all',filter:c.AIV_BETA_REVIEW_FILTER,group:c.AIV_REVIEW_GROUP,query:node('t508Search').value}),
    async aivLoadBetaReview(){if(++loads===1){await null;if(during)during(c,node);c.T494_EXPORT=later===null?null:{events:later||start};}},
    async fetch(_u,o){const b=JSON.parse(o.body);sent.push(b.eventIds.slice().sort().join());return {ok:true,json:async()=>({ok:true,eventIds:b.eventIds})};}};
  vm.createContext(c);vm.runInContext(html.slice(html.indexOf('  async function aivBulkReviewBeforeCutoff'),html.indexOf('  function t508Init()')),c);
  return c.aivBulkReviewBeforeCutoff().then(()=>({asked,sent,says:node('betaReviewBulkStatus').textContent,off:node('betaReviewBulkReviewed').disabled}));}
const N=(id,ours,extra)=>({eventId:id,ours,timestamp:'2026-12-16T13:00:00.000Z',inputExact:'q '+id,testerId:'guest_x',testerName:'Anonymous visitor',...extra}),L=[N('v1',false),N('v2',false),N('o1',true),N('old')];
test('Mark All: exactly the scans on the list at the click, with a whole question naming them',async()=>{
  let r=await bulk({start:L});a.deepEqual(r.sent,['v1,v2']);a.deepEqual(r.asked,['Mark all 2 new visitor scans as Reviewed? They will move to the Reviewed list.']);a.equal(r.says,'Marked 2 scans Reviewed.');a.equal(r.off,false);
  r=await bulk({start:L,group:'ours'});a.deepEqual(r.sent,['o1']);a.match(r.asked[0],/^Mark 1 new scan of our own as Reviewed\?/);
  r=await bulk({start:L,group:'everyone'});a.deepEqual(r.sent,['o1,old,v1,v2']);a.match(r.asked[0],/^Mark all 4 new scans as Reviewed\?/);
  r=await bulk({start:L,group:'everyone',search:'q v1'});a.deepEqual(r.sent,['v1']);a.match(r.asked[0],/with the words "q v1"/);
  const many=Array.from({length:60},(_,i)=>N('m'+i,false));r=await bulk({start:many});a.equal(r.sent[0].split(',').length,60);});
test('Mark All: a scan that comes in meanwhile is left; one already marked is skipped; a changed list, a No or a failed load marks nothing',async()=>{
  let r=await bulk({start:L,later:[...L,N('v3',false)]});a.deepEqual(r.sent,['v1,v2']);a.match(r.asked[0],/1 that just came in will stay under New Scans/);
  r=await bulk({start:L,later:L.map(e=>e.eventId==='v1'?{...e,review:{reviewed:true}}:e)});a.deepEqual(r.sent,['v2']);
  for(const during of [c=>{c.AIV_REVIEW_GROUP='everyone';},c=>{c.AIV_BETA_REVIEW_FILTER='all';},(_c,n)=>{n('t508Search').value='x';}]){r=await bulk({start:L,during});a.deepEqual([r.sent,r.asked],[[],[]]);a.match(r.says,/nothing was marked/);}
  r=await bulk({start:L,answer:false});a.deepEqual(r.sent,[]);r=await bulk({start:L,later:null});a.deepEqual(r.sent,[]);a.match(r.says,/no records changed/);r=await bulk({start:null});a.deepEqual(r.sent,[]);a.match(r.says,/Click Refresh/);});
function device(href,stored,broken){const u=new URL(href),shown=[],st={...stored};const mk=()=>({className:'',textContent:'',setAttribute(){},append(...k){this.kids=k;},remove(){}});
  const c={URL,location:{href},history:{replaceState(_a,_b,x){c.now=x;}},document:{getElementById:()=>null,createElement:mk,body:{append:n=>shown.push(n)}},localStorage:{getItem:k=>{if(broken)throw Error('no');return k in st?st[k]:null;},setItem:(k,v)=>{if(broken)throw Error('no');st[k]=String(v);}}};
  vm.createContext(c);vm.runInContext(html.slice(html.indexOf("  const AIV_OURS_KEY="),html.indexOf('  aivOursLink();\n'.trim(),html.indexOf('const AIV_OURS_KEY='))).replace('const AIV_OURS_KEY','var AIV_OURS_KEY')+'\naivOursLink();',c);return {c,st,on:c.aivOursDevice(),says:shown.map(n=>n.kids[0].textContent).join(''),now:c.now};}
test('the link marks or unmarks a device, says so, and leaves the rest of the address alone',()=>{
  let d=device('https://x.test/?a=1&ours=1#k',{});a.equal(d.on,true);a.match(d.says,/will be marked Ours/);a.equal(d.now,'https://x.test/?a=1#k');
  d=device('https://x.test/?ours=0',{aiv_ours_device:'1'});a.equal(d.on,false);a.match(d.says,/count as a visitor/);
  for(const h of ['https://x.test/','https://x.test/?ours=yes']){d=device(h,{});a.equal(d.on,false);a.equal(d.says,'');a.equal(d.now,undefined);}
  d=device('https://x.test/?ours=1',{},true);a.equal(d.on,false);a.match(d.says,/would not save/);});
// Dec 19: three ways now (question, AI-creation check, ad picture).
test('every way to scan carries the mark',()=>{a.equal(html.split('ours:aivOursDevice()').length-1,4);a.equal(html.split('(aivOursDevice()?').length-1,3);a.equal(video.split('ours: OURS').length-1,2);a.match(video,/var OURS = \/\[\?&\]ours=1/);});
test.after(()=>{try{B.server.close();}catch(_e){}setTimeout(()=>process.exit(),200).unref();});
