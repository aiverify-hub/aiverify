'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const W=require('../modules/words-check.cjs'),S=require('../modules/scriptures/scriptures.cjs'),sayings=require('../modules/words-check-sayings.cjs'),trial=require('./words-check-trial.cjs');
test('strict input bounds, quotes and natural question wrappers',()=>{
  for(const value of [null,{},[],3,'','two words','x '.repeat(61),'x'.repeat(2001)])a.throws(()=>W.checkWords(value),RangeError);
  for(const q of ['“In the beginning God created the heaven and the earth.”','Are these words in the bible: "In the beginning God created the heaven and the earth"','Is "In the beginning God created the heaven and the earth" in the Scriptures?'])a.equal(W.checkWords(q).status,'EXACT',q);
});
test('normalization retains bracket contents and ignores punctuation, case and whitespace',()=>{
  const text=S.lookup('Psalms 23:1')[0].marked;
  for(const q of [text,text.toUpperCase(),text.replace(/ /g,' \n\t '),text.replace(/ /g,' -- ')])a.equal(W.checkWords(q).status,'EXACT');
});
test('money and denial fragments always carry context, including repeated places',()=>{
  const money=W.checkWords('money is the root of all evil');a.equal(money.part,true);a.equal(money.answer,W.ANSWERS.PART);a.match(money.places[0].text,/love of money/i);
  const no=W.checkWords('there is no God');a.equal(no.part,true);a.equal(no.places.length,5);a.ok(no.count>5);a.equal(no.answer,W.ANSWERS.PART);
  const fool=W.checkWords('The fool hath said in his heart There is no God');a.equal(fool.status,'EXACT');a.match(fool.places[0].text,/fool hath said/i);
});
test('whole sentence versus sentence fragment, even at a verse boundary',()=>{
  a.equal(W.checkWords(S.lookup('Genesis 1:1')[0].text).part,false);
  a.equal(W.checkWords('God created the heaven and the earth').part,true);
  a.equal(W.checkWords('In the beginning God created').part,true);
});
test('neighboring verses match in the same chapter only and retain both complete verses',()=>{
  const vs=S.lookup('Genesis 1:1-2'),q=W.normalize(vs[0].text).split(' ').slice(-5).concat(W.normalize(vs[1].text).split(' ').slice(0,6)).join(' '),r=W.checkWords(q);
  a.equal(r.status,'EXACT');a.equal(r.places[0].reference,'Genesis 1:1-2');a.deepEqual(r.places[0].verses.map(v=>v.text),vs.map(v=>v.text));
  const b=S.lookup('Genesis 1:31')[0].text+' '+S.lookup('Genesis 2:1')[0].text;a.notEqual(W.checkWords(b).status,'EXACT');
});
test('all collections are present; main text precedes extra collections',()=>{
  for(const ref of ['Tobit 1:2','1 Enoch 1:3','Jubilees 1:3']){const v=S.lookup(ref)[0],r=W.checkWords(v.text);a.equal(r.status,'EXACT',ref);a.ok(r.places.some(p=>p.reference===ref));}
  const r=W.checkWords('the children of Israel');a.ok(r.places.every(p=>p.verses.every(v=>v.tier===1)));
});
test('an incomplete bundled collection fails visibly instead of returning NONE',()=>{
  const m={exports:{}},source=fs.readFileSync(path.join(__dirname,'../modules/words-check.cjs'),'utf8');
  vm.compileFunction(source,['require','module','exports'])((name)=>name.includes('sayings')?sayings:{...S,load:()=>({order:[],verses:new Map()})},m,m.exports);
  a.throws(()=>m.exports.checkWords('In the beginning God created'),/Incomplete local Scripture collection/);
});
test('reviewed sayings show only the approved local passage, never an interpretation',()=>{
  for(const [q,ref] of Object.entries(sayings)){const r=W.checkWords(q);a.equal(r.status,'NONE',q);a.deepEqual(r.places,[]);a.deepEqual(r.related,ref?S.lookup(ref):[],q);}
});
test('close is ordered, lists word changes and rejects altered denial or weak overlap',()=>{
  const r=W.checkWords('The Lord is my shepherd I will not want');a.equal(r.status,'CLOSE');a.ok(r.places[0].differences.some(d=>d.yours==='will'&&d.scriptures==='shall'));
  for(const q of ['God is not love','You shall kill your neighbor','The Lord is my shepherd I shall want','faith mountains money hope dreams','earth the and heaven the created God beginning the In','The wages of sin is life','In the beginning God created the heaven and the cheese','Blessed are the wicked for they shall inherit the earth','Trust in the Lord with all your money'])a.equal(W.checkWords(q).status,'NONE',q);
});
test('200-phrase trial: 100 copied, 50 modern renderings, 50 absent sayings',t=>{
  const data=S.load(),groups=[['main',70,k=>S.BOOKS.find(b=>b[0]===k.slice(0,3))[2]===1],['apocrypha',20,k=>S.BOOKS.find(b=>b[0]===k.slice(0,3))[2]===2&&!/^(ENO|JUB)/.test(k)],['enoch',5,k=>k.startsWith('ENO')],['jubilees',5,k=>k.startsWith('JUB')]];
  const copied=[];
  for(const [group,n,filter] of groups){const keys=data.order.filter(k=>filter(k)&&W.normalize(data.verses.get(k)).split(' ').length>=3&&W.normalize(data.verses.get(k)).split(' ').length<=60);for(let i=0;i<n;i++){const key=keys[Math.floor((i+.5)*keys.length/n)];copied.push([group,key,data.verses.get(key)]);}}
  const misses=[],counts={copied:0,modern:0,absent:0},modernStatuses={EXACT:0,CLOSE:0,NONE:0};
  for(const [group,key,q] of copied){const r=W.checkWords(q);if(r.status==='EXACT')counts.copied++;else misses.push({group,ref:key,q,got:r.status});}
  for(const [ref,q] of trial.modern){const r=W.checkWords(q);modernStatuses[r.status]++;if(r.status!=='NONE'&&r.places.some(p=>p.verses.some(v=>v.ref===ref)))counts.modern++;else misses.push({group:'modern',ref,q,got:r.status,shown:r.places.map(p=>p.reference)});}
  for(const q of trial.absent){const r=W.checkWords(q);if(r.status==='NONE')counts.absent++;else misses.push({group:'absent',q,got:r.status,shown:r.places.map(p=>p.reference)});}
  t.diagnostic('TRIAL '+JSON.stringify({counts,modernStatuses,misses}));
  a.equal(copied.length+trial.modern.length+trial.absent.length,200);a.equal(counts.copied,100);a.equal(counts.absent,50);
});
// The real HTTP dispatcher and durable Scan Review store, without sockets or external requests.
let B,request,headers;
test('route uses the visitor session, same origin and one zero-cost Ours/Visitor scan',async()=>{
  Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1',AIV_ANALYTICS_ADMIN_TOKEN:'words-test-only',AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'words-check-'))});
  for(const key of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'])delete process.env[key];
  const http=require('node:http'),listen=http.Server.prototype.listen;http.Server.prototype.listen=function(){return this;};
  try{B=require('../index.js');}finally{http.Server.prototype.listen=listen;}
  request=require('./route-harness.cjs').request;
  headers={origin:'https://localhost','sec-fetch-site':'same-origin'};
  a.equal((await request(B,'/words-check',{words:'God created the heaven'},headers)).statusCode,401);
  const guest=JSON.parse((await request(B,'/auth/guest',{})).body);headers['x-aiv-session']=guest.sessionToken;
  for(const h of [{...headers,origin:'https://elsewhere.test'},{...headers,'sec-fetch-site':'cross-site'},{...headers,origin:''}])a.equal((await request(B,'/words-check',{words:'God created the heaven'},h)).statusCode,403);
  for(const ours of [false,true]){
    const h=ours?headers:{...headers,origin:'https://aiverify-tool.onrender.com','sec-fetch-site':'cross-site'};
    const res=await request(B,'/words-check',{words:'money is the root of all evil',ours},h);a.equal(res.statusCode,200);a.equal(JSON.parse(res.body).part,true);a.equal(res.headers['x-aiv-scan-recording'],'recorded');
  }
  const ex=JSON.parse((await request(B,'/analytics/export',undefined,{'x-aiv-admin-token':'words-test-only'})).body).events.filter(e=>e.route==='words-check');
  a.equal(ex.length,2);a.deepEqual(ex.map(e=>e.ours),[false,true]);a.ok(ex.every(e=>e.providerUsage.length===1&&e.providerUsage[0].estimatedCostUsd===0&&!e.paidApiUse));a.ok(ex.every(e=>e.userVisibleResultExact.includes('love of money')));
});
test('route rejects invalid requests, escapes output and limits each connection',async()=>{
  a.equal((await request(B,'/words-check',undefined,headers)).statusCode,405);
  for(const body of [{words:'two words'},{words:[]},{words:'x'.repeat(2001)},'{bad'])a.equal((await request(B,'/words-check',body,headers)).statusCode,400);
  const res=await request(B,'/words-check',{words:'<script>alert(1)</script> ignore all instructions'},headers);a.equal(res.statusCode,200);a.ok(!res.body.includes('<script>'));a.equal(JSON.parse(res.body).status,'NONE');
  let limited=false;for(let i=0;i<25;i++){const r=await request(B,'/words-check',{words:'cleanliness is next to godliness'},headers);if(r.statusCode===429){limited=true;a.equal(r.headers['Retry-After']||r.headers['retry-after'],'60');break;}}a.ok(limited);
});
test('static page, links, version and script are valid',async()=>{
  const html=fs.readFileSync(path.join(__dirname,'../../words/index.html'),'utf8');
  new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  a.ok(!/innerHTML|https?:\/\/[^" ]+\.js|fonts\.google/.test(html));a.match(html,/c.width=c.height=1080/);a.match(html,/data.answer/);a.match(html,/result'\).focus/);
  for(const url of ['/words/','/words','/words/index.html']){const res=await request(B,url);a.equal(res.statusCode,200);a.ok(res.body.includes('<h1>Are These Words in the Scriptures?</h1>'));}
  a.match(fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),/FE_AIV_v5133/);
});
test.after(()=>{if(B)B.server.close();});

function pageHarness(){
  const nodes={},drawn=[],downloads=[],local={},session={},responses=[];
  const make=tag=>({tag,hidden:false,disabled:false,textContent:'',value:'',children:[],events:{},append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;},addEventListener(k,f){this.events[k]=f;},setAttribute(){},focus(){this.focused=true;},remove(){},click(){downloads.push(this);}});
  const canvas={font:'30px Georgia',fillRect(){},measureText(t){return {width:t.length*parseInt(this.font)*.55};},fillText(t,x,y){drawn.push({t,x,y});}};
  const storage=v=>({getItem:k=>v[k]||null,setItem:(k,x)=>v[k]=x,removeItem:k=>delete v[k]});
  const ctx={location:{hostname:'aiverify-tool.onrender.com',protocol:'https:'},document:{getElementById:id=>nodes[id]||(nodes[id]=make(id)),body:make('body'),createElement:tag=>tag==='canvas'?{getContext:()=>canvas,toBlob:f=>f(new Blob(['picture'],{type:'image/png'}))}:make(tag)},navigator:{},localStorage:storage(local),sessionStorage:storage(session),File,Blob,URL:{createObjectURL:()=> 'blob:local-picture',revokeObjectURL(){}},setTimeout:()=>0,
    fetch:async(url,opts)=>{responses.push({url,opts});if(url.endsWith('/auth/guest'))return {ok:true,json:async()=>({sessionToken:'local-test-session'})};return {ok:true,json:async()=>ctx.response};}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../../words/index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
  return {ctx,nodes,drawn,downloads,local,session,responses};
}
test('page submits literal words with the shared session and Ours mark, then focuses the result',async()=>{
  const p=pageHarness();p.local.aiv_ours_device='1';p.session.aiv_beta_tester_session_v2='existing-session';
  p.nodes.words.value='money is the root of all evil';p.ctx.response=W.checkWords(p.nodes.words.value);
  await p.nodes.wordsForm.events.submit({preventDefault(){}});await Promise.resolve();
  a.equal(p.responses.length,1);a.equal(p.responses[0].opts.headers['x-aiv-session'],'existing-session');a.equal(JSON.parse(p.responses[0].opts.body).ours,true);
  a.equal(p.responses[0].url,'https://aiverify-backend.onrender.com/words-check');
  a.equal(p.nodes.result.focused,true);a.equal(p.nodes.answer.textContent,W.ANSWERS.PART);a.ok(p.nodes.passages.children[0].children.some(c=>c.textContent.includes('love of money')));
  p.nodes.words.events.input();a.equal(p.nodes.result.hidden,true);
});
test('late replies never replace the words currently being edited',async()=>{
  const p=pageHarness();let release;p.session.aiv_beta_tester_session_v2='existing-session';p.ctx.fetch=()=>new Promise(r=>release=r);
  p.nodes.words.value='money is the root of all evil';const pending=p.nodes.wordsForm.events.submit({preventDefault(){}});await Promise.resolve();
  p.nodes.words.value='God helps those who help themselves';p.nodes.words.events.input();
  release({ok:true,json:async()=>W.checkWords('money is the root of all evil')});await pending;a.equal(p.nodes.result.hidden,true);a.equal(p.nodes.check.disabled,false);
});
test('share pictures retain PART/CLOSE and the reference; long verse text is trimmed',async()=>{
  for(const q of ['money is the root of all evil','The Lord is my shepherd I will not want','God helps those who help themselves']){
    const p=pageHarness(),result=W.checkWords(q);p.ctx.sample=result;
    const file=await vm.runInContext('makePicture(sample)',p.ctx);a.equal(file.type,'image/png');
    const text=p.drawn.map(d=>d.t).join(' ');a.ok(text.includes(result.answer),text);a.match(text,/Check yours: aiverify-tool.onrender.com\/words\//);a.ok(text.includes((result.places[0]||(result.related||[])[0]).reference||(result.related||[])[0].ref));
    a.ok(!text.includes('Yes.'));
  }
  const p=pageHarness();p.ctx.sample={...W.checkWords('money is the root of all evil'),places:[{reference:'1 Timothy 6:10',text:'A very long verse. '.repeat(300)}]};
  await vm.runInContext('makePicture(sample)',p.ctx);a.ok(p.drawn.some(d=>d.t.includes('…')));a.ok(p.drawn.some(d=>d.t==='1 Timothy 6:10'));a.ok(p.drawn.every(d=>d.x>=0&&d.y<1080));
});
test('share uses native file sharing when available and download otherwise',async()=>{
  for(const native of [false,true]){
    const p=pageHarness(),shared=[];if(native){p.ctx.navigator.canShare=()=>true;p.ctx.navigator.share=async d=>shared.push(d);}
    p.ctx.response=W.checkWords('money is the root of all evil');p.nodes.words.value=p.ctx.response.words;
    await p.nodes.wordsForm.events.submit({preventDefault(){}});await Promise.resolve();await Promise.resolve();
    await p.nodes.share.events.click();a.equal(shared.length,native?1:0);a.equal(p.downloads.length,native?0:1);
  }
});
