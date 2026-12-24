'use strict';
// Faults found by the 100 real questions of Dec 22, 2026.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),i=html.indexOf('function homeQuestion(raw,page){');
const ask=new Function('homePictureQuestion',html.slice(i,html.indexOf('function homeShownInput',i))+';return homeQuestion')('Is this ad a scam?');
test('a passage typed on the Scriptures screen is sent as it is',()=>{
 for(const q of ['Psalm 23','John 3:16','1 John 4:8-10','Song of Solomon 2:1','Matt. 5:3-12','Genesis 1','psalm 91?'])a.equal(ask(q,'scriptures'),q);
 for(const q of ['Is 7 a holy number?','top 10','Chapter 7','Room 12'])a.match(ask(q,'scriptures'),/Answer using Scriptures\.$/,q);
 for(const q of ['Ps. 23','ps 23','Exodus 20:1-17','2 Tim 1:7','Rev 21:4','1 Enoch 1:9','Philemon 1:6'])a.equal(ask(q,'scriptures'),q);
 a.equal(ask('forgiveness','scriptures'),'What do Scriptures say about forgiveness?'); a.equal(ask('How do I pray?','scriptures'),'How do I pray? Answer using Scriptures.');
});
const inside=code=>JSON.parse(execFileSync(process.execPath,['-e',`
 const fs=require('fs'),path=require('path'),M=require('module'),http=require('http');http.Server.prototype.listen=function(){return this;};console.log=()=>{};
 process.env.AIV_ANALYTICS_STORAGE_DIR=fs.mkdtempSync(path.join(require('os').tmpdir(),'t-'));const f=path.resolve('index.js'),m=new M(f);m.filename=f;m.paths=M._nodeModulePaths(process.cwd());
 m._compile(fs.readFileSync(f,'utf8')+'\\n;globalThis.E=x=>eval(x);',f);process.stdout.write('\\n@@'+JSON.stringify((${code})(globalThis.E)));process.exit(0);`],{cwd:path.join(__dirname,'..'),encoding:'utf8',env:{...process.env,OPENAI_API_KEY:'',ANTHROPIC_API_KEY:''}}).split('@@').pop());
test('"right now" is about time, and real questions of right and wrong still count',()=>{
 const r=inside(`E=>['Is a dozen eggs $1 at Walmart right now?','Is the bank open right now?','Is it right to lie?','Is it right to keep a wallet I found?'].map(q=>E('v2829MoralIntent')(q)&&E('v5003GoalPolicy')(q).goal==='moral_decision')`);
 a.deepEqual(r,[false,false,true,true]);
 const g=inside(`E=>['Is a dozen eggs $1 at Walmart right now?','Is it raining in Dallas right now?','Is it right to quit my job right now?','Is it wrong to lie right now?'].map(q=>E('v5003GoalPolicy')(q).goal==='moral_decision')`);
 a.deepEqual(g,[false,false,true,true]);
});
test('a good how-many answer is not thrown away, and a wrong one still is',()=>{
 const r=inside(`E=>[['How many days is leftover pizza safe to eat from the refrigerator?','3 to 4 days.','Cooked leftovers keep 3 to 4 days when refrigerated.','x'],['How many hours should an adult sleep?','In an emergency, call 911.','AIVerify does not give personal health advice.','safety/decline/v5109'],['How many players are on a baseball team?','5','A basketball side has 5 people.','x']].map(([q,answer,why,route])=>E('v2771ContractValidationErrors')({answer,summary:answer,why,explanation:why,source:'x',route,technicalDiagnostics:{}},q).includes('numeric_scope_binding'))`);
 a.deepEqual(r,[false,false,true]);
});
test('an answer gives one verdict',()=>{
 const P=require('../modules/answer-publication.cjs').prepare,go=t=>P({answer:t,summary:t},'Is this ad a scam?').answer;
 a.equal(go('Inaccurate. Yes, this ad is a scam.'),'Yes, this ad is a scam.');a.equal(go('No. Not clearly stated by the selected passages.'),'Not clearly stated by the selected passages.');for(const s of ['No. Do not pay.','Unsupported. No side effects have been reported.','False. No one has reported it.'])a.equal(go(s),s);
 const quote='Inaccurate. Yes, he said it.';a.equal(P({answer:quote,summary:quote},'Who said this?',[quote]).answer,quote);a.equal(go('Inaccurate. The ad is false.'),'Inaccurate. The ad is false.');
});
