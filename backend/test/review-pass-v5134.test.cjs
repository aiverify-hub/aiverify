'use strict';
// V5134: the Scan Review pass, the web-search limit, the scam label check and the ad-picture label. No network, no keys.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
process.env.AIV_TEST_EXPORTS='1';process.env.PORT='0';process.env.AIV_ANALYTICS_STORAGE_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'pass-'));
const TOKEN='test-admin-token-not-real';process.env.AIV_ANALYTICS_ADMIN_TOKEN=TOKEN;
const http=require('node:http'),listen=http.Server.prototype.listen;http.Server.prototype.listen=function(){return this;};
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8');
// One server per process, so a server with another token, or none, answers in a process of its own.
const elsewhere=(admin,headers,body)=>{const code="const B=require("+JSON.stringify(file)+"),{request}=require("+JSON.stringify(path.join(__dirname,'route-harness.cjs'))+");const [url,h,b]=JSON.parse(process.argv[1]);request(B,url,b===null?undefined:b,h).then(r=>{process.stdout.write('STATUS:'+r.statusCode);process.exit(0);});";
  const out=(url,h,b)=>{const r=require('node:child_process').spawnSync(process.execPath,['-e',"require('http').Server.prototype.listen=function(){return this;};"+code,JSON.stringify([url,h,b===undefined?null:b])],{encoding:'utf8',env:{...process.env,AIV_ANALYTICS_ADMIN_TOKEN:admin,AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'pass2-'))}});return Number((r.stdout.match(/STATUS:(\d+)/)||[])[1]);};return out(headers.url,headers.h,body);};
const load=(admin)=>{const m={exports:{}};const env={...process.env,AIV_ANALYTICS_ADMIN_TOKEN:admin};
  return vm.compileFunction(source+'\nreturn {server,limit:v5134SearchLimit,bare:v5134EmptyScamAnswer,empty:v5134EmptyScamAnswer,record:v5133Record,review:ANALYTICS_REVIEW_V2889,sign:v5134PassSign};',['module','exports','require','__filename','__dirname','process'],{filename:file})(m,m.exports,require('node:module').createRequire(file),file,path.dirname(file),Object.create(process,{env:{value:env}}));};
const B=load(TOKEN),{request}=require('./route-harness.cjs');
test.after(()=>{B.server.close();http.Server.prototype.listen=listen;});
const json=r=>JSON.parse(r.body);
const get=(url,headers,body,b=B)=>request(b,url,body,headers);
const issue=async()=>json(await get('/analytics/review/pass',{'x-aiv-admin-token':TOKEN},{}));
test('only the admin token gets a pass; a guest, a wrong token or a pass does not',async()=>{
  a.equal((await get('/analytics/review/pass',{},{})).statusCode,403);
  a.equal((await get('/analytics/review/pass',{'x-aiv-admin-token':'wrong'},{})).statusCode,403);
  a.equal((await get('/analytics/review/pass',{'x-aiv-admin-token':TOKEN})).statusCode,405);
  const d=await issue();a.equal(d.ok,true);a.ok(!JSON.stringify(d).includes(TOKEN));
  const days=(Date.parse(d.expiresAt)-Date.now())/86400000;a.ok(days>179&&days<=180);
  a.equal((await get('/analytics/review/pass',{'x-aiv-review-pass':d.pass},{})).statusCode,403);
});
test('a pass opens the list and marks scans, and nothing else',async()=>{
  const h={'x-aiv-review-pass':(await issue()).pass};
  a.equal((await get('/analytics/review/update',h,{eventIds:[],review:{reviewed:true}})).statusCode!==403,true);
  a.equal((await get('/analytics/review/update',{},{eventIds:[],review:{reviewed:true}})).statusCode,403);
  for(const [url,body] of [['/analytics/tester/block',{testerId:'x',blocked:true}],['/analytics/review/start-round',{}],['/developer-cache-reset',{}],['/developer-cache-status'],['/analytics/summary'],['/analytics/recent'],['/analytics/review-queue'],['/analytics/safety-review'],['/health/details']])
    a.equal((await get(url,h,body)).statusCode,403,url);
});
test('the list itself opens with a pass and stays shut without one',async()=>{
  a.equal((await get('/analytics/export',{})).statusCode,403);
  const r=await get('/analytics/export',{'x-aiv-review-pass':(await issue()).pass});a.equal(r.statusCode,200);
  a.equal((await get('/analytics/visits',{})).statusCode,403);const v=await get('/analytics/visits',{'x-aiv-review-pass':(await issue()).pass});a.equal(v.statusCode,200);a.deepEqual(Object.keys(json(v).days[0]),['day','opened','tapped','used','left','answers','asked','buttons']);
});
test('a changed, expired, future, over-long or wrongly used pass is refused, and a new admin token cancels old passes',async()=>{
  const {pass}=await issue(),[p,sig]=pass.split('.');
  const make=o=>{const e=Buffer.from(JSON.stringify(o)).toString('base64url');return e+'.'+B.sign(e);},now=Math.floor(Date.now()/1000);
  const good={v:1,use:'scan-review',iat:now,exp:now+86400,nonce:'a'};
  const ok=async(v,b)=>(await get('/analytics/export',{'x-aiv-review-pass':v},undefined,b)).statusCode;
  a.equal(await ok(make(good)),200);
  for(const bad of [p+'.'+sig.replace(/^./,c=>c==='0'?'1':'0'),Buffer.from(JSON.stringify({...good,exp:now+9e6})).toString('base64url')+'.'+sig,p,p+'.','.'+sig,'x'.repeat(700),make({...good,exp:now-1}),make({...good,iat:now+4000}),make({...good,exp:now+400*86400}),make({...good,use:'other'}),make({...good,v:2}),make({...good,exp:'9'}),make(null)])
    a.equal(await ok(bad),403,bad.slice(0,40));
  a.equal(elsewhere('another-token',{url:'/analytics/export',h:{'x-aiv-review-pass':pass}}),403);a.equal(elsewhere(TOKEN,{url:'/analytics/export',h:{'x-aiv-review-pass':pass}}),200);
});
test('with no admin token set, no pass is made or accepted',async()=>{
  const away={'x-forwarded-for':'8.8.8.8'},{pass}=await issue();
  a.equal(elsewhere('',{url:'/analytics/review/pass',h:away},{}),503);
  a.equal(elsewhere('',{url:'/analytics/export',h:{...away,'x-aiv-review-pass':pass}}),503);
});
test('a web search call with no limit gets 3; its own limit and other calls are left alone',()=>{
  const web=[{type:'web_search',search_context_size:'low'}];
  const p={model:'m',tools:web};a.equal(B.limit(p).max_tool_calls,3);a.equal(p.max_tool_calls,undefined);
  a.equal(B.limit({tools:web,max_tool_calls:1}).max_tool_calls,1);
  for(const x of [{model:'m'},{tools:[]},{tools:[{type:'function'}]},{tools:[...web,{type:'function'}]},null])a.equal(B.limit(x),x);
});
test('a scam answer that is only a label is caught in any wording; a real answer is not',()=>{
  const q='Is this ad a scam? "free bottle"';
  for(const s of ['Yes \u2014 it\u2019s a likely scam.','Scam','Yes.','No.','Likely scam','This ad is almost certainly a scam','Yes, very likely a scam!','It looks legit.','This looks like phishing.','Not enough evidence','Unclear.','Not proven'])a.equal(B.bare(q,s),true,s);
  for(const s of ['Likely a scam: it asks for a gift card, so do not pay.','No scam sign appears, but type chewy.com yourself.','Yes, this is a scam: do not pay the fee.',''])a.equal(B.bare(q,s),false,s);
  a.equal(B.bare('Can dogs see color?','Yes.'),false);
  a.equal(B.empty(q,'AIVerify cannot provide a verified answer for this request.'),true);
  a.equal(B.empty(q,'We cannot confirm from the ad text alone that it is legitimate, but it shows no scam sign.'),false);
  a.equal(B.empty('Who won?','AIVerify cannot provide a verified answer for this request.'),false);
});
test('a finished ad-picture read is recorded as done; a failed one still shows as a failure',()=>{
  const req={headers:{},socket:{}},t={id:'t',name:'Guest'};
  const read=(...x)=>{B.record(req,t,'FE',Date.now(),...x);const e=B.review.recent({limit:1}).events[0];return [e.outcome,e.failureCategory||'',e.reviewRequired===true];};
  a.deepEqual(read('Ad picture read; its words were sent to the scam check.',null),['ANSWERED','',false]);
  const bad=read('Ad picture could not be read.',null,true);a.equal(bad[0],'ERROR');a.equal(bad[1],'AD_PICTURE_NOT_READ');a.equal(bad[2],true);
});
