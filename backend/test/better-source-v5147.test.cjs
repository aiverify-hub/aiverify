// V5147 (Cary, Dec 25, 2026): "Know another source?" is kept for review only, and the phone page fits its buttons.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const M=require('../modules/analytics-review-codex-v3700C.js'),html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),src=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
const body='Backend: t\nAIV_RESULT_CONTRACT: '+JSON.stringify({schema:'AIV_RESULT_CONTRACT_V1',status:'ANSWERED',route:'r/test',source:'Anthropic',answer:'Four.',contractValidated:true,validationErrors:[]});
function start(dir){return M.createAnalyticsReviewFoundation({backendVersion:'t',backendDir:dir,env:{AIV_ANALYTICS_STORAGE_DIR:dir}});}
function scan(){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bs-')),m=start(dir),e=m.recordScanEvent({input:'What is 2+2?',body,durationMs:5,testerId:'t1',testerName:'Guest'});a.ok(e);const file=path.join(dir,'scan-days',e.timestamp.slice(0,10)+'.jsonl');return {m,e,saved:()=>JSON.parse(fs.readFileSync(file,'utf8').trim().split('\n').pop())};}
test('a web address is saved with that scan, and the answer is untouched',()=>{
  const x=scan(),before=x.saved();a.deepEqual(x.m.betterSourceEvent({eventId:x.e.eventId,testerId:x.e.testerId,url:' nist.gov/pml '}),{ok:true,eventId:x.e.eventId});
  const r=x.saved();a.equal(r.betterSource.url,'https://nist.gov/pml');a.ok(r.betterSource.at);a.equal(r.userVisibleResultExact,before.userVisibleResultExact);a.deepEqual(r.testerFeedback,before.testerFeedback);
});
test('only the visitor who made the scan can send one, and only a web address is taken',()=>{
  const x=scan(),send=(url,testerId=x.e.testerId)=>x.m.betterSourceEvent({eventId:x.e.eventId,testerId,url});
  a.equal(send('nist.gov','someone-else').status,403);a.equal(send('nist.gov','').status,403);
  for(const bad of ['','hello','two words.com','javascript:alert(1)','data:text/html,x','ftp://nist.gov','http://127.0.0.1/x','http://localhost:3000','https://'+'a'.repeat(500)+'.com'])a.equal(send(bad).status,400,bad);
  a.equal(x.saved().betterSource,undefined);a.ok(send('https://me:secret@nist.gov/a').ok);a.equal(x.saved().betterSource.url,'https://nist.gov/a');
});
test('the server takes it from visitors',()=>{a.match(src,/V3850_GUEST_ROUTES=new Set\(\[[^\]]*'\/analytics\/better-source'/);a.match(src,/u\.pathname==='\/analytics\/better-source'\)return await v5147HandleBetterSource/);});
test('Scan Review shows it as plain words and lists it with the flagged scans',()=>{
  const ctx={};ctx.window=ctx;vm.createContext(ctx);for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].includes('root.AIVReviewT494=api'))vm.runInContext(m[1],ctx);
  const e={eventId:'1',timestamp:'2026-12-25T12:00:00Z',inputExact:'q',betterSource:{url:'https://x.org/<b>'}},out=ctx.AIVReviewT494.runHtml(e);
  a.match(out,/Visitor says a better source is:<\/b> https:\/\/x\.org\/&lt;b&gt;/);a.doesNotMatch(out,/href="https:\/\/x\.org/);
  const seen=f=>ctx.AIVReviewT494.project({events:[e,{eventId:'2',timestamp:'2026-12-25T12:00:00Z',inputExact:'z'}]},{round:'all',filter:f}).events.length;a.equal(seen('user-flagged'),1);a.equal(seen('all'),2);
});
test('the line is under regular answers, apart from the ratings',()=>{
  a.match(html,/if\(containerId==='responseReviewPanel'&&!aivScriptureAnswer\(visibleNode\)\)node\.appendChild\(aivBetterSource\(ids\[0\]\)\);\r?\n\s*const rateDetails/);a.match(html,/title\.textContent='Know another source\?'/);
});
test('phones: Back is top right, and the picture note still names Anthropic before the upload button',()=>{
  a.match(html,/@media\(max-width:480px\)\{[\s\S]{0,200}#viewBack\{position:absolute;top:10px;right:14px/);a.match(html,/short\.textContent='Pictures go to Anthropic, our AI provider, to be read\. The words are saved with your scan\. Crop out private details first\.';ad\.prepend\(short,notice\)/);
});
