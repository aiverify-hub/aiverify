'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module'),cp=require('child_process');
process.env.AIV_TEST_EXPORTS='1';require('node:http').Server.prototype.listen=function(){return this;};
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));
m._compile(source+`\nmodule.exports.r7={intent:v3579SharedDynamicFactIntent,verify:v3279VerifyFactualBody,grade:v3440VerificationWorthiness,fallback:v3445StableStrongFallbackIntent,live:v3579SharedDynamicFactResponse,body:v2665ContractText,setLight:fn=>{v3449LightVerification=fn;},setLive:fn=>{envSecret=()=>true;v2869DirectQuestionAttempt=()=>fn(0);v2864StructuredQuestionAttempt=()=>fn(1);v2864PlainQuestionAttempt=()=>fn(2);},stopRequired:fn=>{v3441ConsumeParallelVerification=fn;}};`,file);
const B=m.exports.r7;
const body=q=>B.body(q,{route:'general-question-routing/direct-stable-v2869',answer:'A complete handler answer.',source:'Anthropic',status:'ANSWERED'});
const baseline=cp.execFileSync('git',['show','d39a50e:backend/index.js'],{cwd:path.resolve(__dirname,'../..'),encoding:'utf8',maxBuffer:12000000});
function fn(text,name){const p=text.indexOf('function '+name+'(');return text.slice(p,text.indexOf('\n}',p)+2).replace(/\r/g,'').replace(/BE_AIV_v515[01]/g,'BE_AIV_v5148');}
test('last/latest/most recent factual events enter existing shared intent; timeless near cases stay out',()=>{
 for(const q of ['Who won the last World Series?','Who won the last championship?','What was the last spacecraft launch?','Who won the latest election?','Who won the most recent championship?'])a.equal(B.intent(q),true,q);
 for(const q of ['What is the last book of the Bible?','What is the last book of the trilogy?','What were the last words of Lincoln?','Who won the World Series in 2025?','How long does paint last?','What does last mean?','Write a prayer about the last day.'])a.equal(B.intent(q),false,q);
});
test('priority owners and empty-live recovery remain byte equivalent to Round 6; attempt changes covered in Round 8',()=>{
 for(const n of ['v3579SharedDynamicFactResponse','v2869RecoverGeneralQuestion','v2864StructuredQuestionAttempt','v3440VerificationWorthiness','v3445StableStrongFallbackIntent'])a.equal(fn(source,n),fn(baseline,n),n);
 const owner=s=>s.split('\n').find(l=>l.includes('const v3579SharedDynamicFactPreflight='));a.ok(owner(source).trim()===owner(baseline).trim());
 for(const n of ['requestBoundaryPreflight','explicitResourcePreflight','v3042PriorityMoralPreflight','v3283KjvLookupOwnedBody'])a.ok(owner(source).includes(n));
});
test('new last-event input uses all three existing live attempts and falls back empty when none succeeds',async()=>{
 const calls=[];B.setLive(i=>{calls.push(i);return '';});
 a.equal(await B.live('Who won the last World Series?',{}),'');a.deepEqual(calls,[0,1,2]);
 calls.length=0;a.equal(await B.live('Who won the last World Series?',{aborted:true}),'');a.deepEqual(calls,[]);
});
test('optional source check skips strictly after 30 seconds and preserves exact handler bytes',async()=>{
 const q='How many feet are in a mile?',b=body(q);a.equal(B.grade(q,b),'LIGHT');let calls=0;B.setLight(async()=>{calls++;return {corroborated:false,provider:'fixture',rows:0,ms:0};});
 const now=Date.now;Date.now=()=>100000;
 try{
  a.equal(await B.verify(q,b,{},69999),b);a.equal(calls,0);
  await B.verify(q,b,{},70000);a.equal(calls,1);
  await B.verify(q,b,{},70001);a.equal(calls,2);
  await B.verify(q,b,{});a.equal(calls,3);
  await B.verify(q,b,{},NaN);a.equal(calls,4);
 }finally{Date.now=now;}
});
test('aged flags, safety, health and explicit authority retain required verification',async()=>{
 let calls=0;const marker=new Error('required verification reached');B.stopRequired(async()=>{calls++;throw marker;});
 for(const q of ['Why are flags at half-staff today?','What dose of medicine is safe?','What are vaccine side effects?','According to NASA, how many planets are there?']){
  const b=body(q);a.equal(B.grade(q,b),'STRONG',q);await a.rejects(B.verify(q,b,{},Date.now()-60000),e=>e===marker);
 }
 a.equal(calls,4);a.equal(B.fallback('Why are flags at half-staff today?','STRONG'),false);
});
test('HTTP caller supplies full request start and preserves normalization, integrity and publication path',()=>{
 a.ok(source.includes('await v3279VerifyFactualBody(input,body,requestState,v3208HttpRequestStart)'));
 // v5151 adds only test exports after this historical boundary; ignore those names and the release label.
 const tail=s=>s.slice(s.indexOf("v3208Perf('verified-source-fact-gate'")).replace('v5151PlainFact,v5102ToxicYesPolarity,v5151PlainResponse,v5151AssertPlain,','').trimEnd();
 // v5158 changes two named spots after this boundary (a scam check keeps its real answer); set aside exactly those, and nothing else.
 const v5158=s=>{const cut=(t,re)=>{a.equal((t.match(re)||[]).length,1);return t.replace(re,'');};s=s.replace(/\r/g,'');s=cut(s,/    v5158ScamCheck\(raw\)\?'This is a scam check\.[^\n]*':\n/g);s=cut(s,/    V5159_PLAIN_WORDS,\n/g);s=cut(s,/\/\/ V5159 \(Dec 30\): "What should I wear to a job interview[\s\S]*?\nfunction v5159EverydayWords\(raw\)\{[\s\S]*?\n\}\n/g);a.equal(s.split('  raw=v5159EverydayWords(raw);\n').length,3);s=s.split('  raw=v5159EverydayWords(raw);\n').join('');s=cut(s,/  \/\/ V5158: that sentence is for disputed claims[^\n]*\n/g);a.ok(s.includes("if((state==='credible_disputed'||state==='weak_disputed')&&!(answer&&v5158ScamCheck(raw))){"));return s.replace("if((state==='credible_disputed'||state==='weak_disputed')&&!(answer&&v5158ScamCheck(raw))){","if(state==='credible_disputed'||state==='weak_disputed'){");};
 // v5159 rewrites one function here (the Scripture explanation keeps its words when it names a verse; tested in answer-links-v5159); set aside that function and its helper.
 const lead=s=>{const cut=s.replace(/\r/g,'').replace(/\/\/ "In John 10:10, Jesus says[^\n]*\nfunction v5159ThisPassage\(text\)\{[\s\S]*?\n\}\n/,''),out=cut.replace(/async function v5116VerseQuestionLead\(raw,body\)\{\n[\s\S]*?\n\}\n/,'');a.notEqual(out,cut);return out;};
 a.ok(lead(v5158(tail(source))).replaceAll('BE_AIV_v5159','BE_AIV_v5148')===lead(tail(baseline)).replaceAll('BE_AIV_v5159','BE_AIV_v5148'));
});
