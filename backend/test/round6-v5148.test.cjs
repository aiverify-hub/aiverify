'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module');
process.env.AIV_TEST_EXPORTS='1';require('node:http').Server.prototype.listen=function(){return this;};
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));
m._compile(source+`\nmodule.exports.round6Mock=function(check){v5119Judge=async()=>{};v5102AnswerCheck=check;v5108TopicClassify=async()=>null;v5116VerseQuestionLead=async()=>null;v5143FindSource=async()=>null;};module.exports.legacy=v2665ContractText;`,file);
const B=m.exports,C=require('../modules/current-clock.cjs');
const decode=b=>JSON.parse(b.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
async function publish(q,body){let sent='',events=0,status=0;const res={writeHead(n){status=n;},end(b){sent=b;this.writableEnded=true;},getHeader(){},setHeader(){}};await B.v3700PublishInformationResponse(res,q,body,{},()=>{events++;return null;},{'x-aiv-cache':'MISS'},{});a.equal(status,200);a.equal(events,1);B.v3700AssertFinalBody(sent,q);return decode(sent);}
const scope=(q,fn)=>B.V5003_POLICY_CONTEXT.run({raw:q,state:{},clockV5148:C.clock()},fn);
test('removed date gate identifiers are absent from production',()=>{for(const n of ['DateEvidence','DateUnavailable'])a.ok(!source.includes('v5148'+n));});
test('stored official answers retain source and answer through actual publication despite unsourced check correction',async()=>{
 let checks=0;B.round6Mock(async q=>{checks++;return {inputHash:B.v3700IntegrityHash(q),answer:'An unsupported model correction.',explanation:'A memory-only correction.'};});
 for(const [q,answer,name,url] of [['What is the latest iPhone?','The current test model is the Example Phone.','Apple','https://www.apple.com/iphone/'],['What is the latest version of Windows?','The current test release is Example Windows.','Microsoft','https://www.microsoft.com/windows'],['Who is the president of the United States?','Donald Trump','The White House','https://www.whitehouse.gov/administration/donald-j-trump/']])await scope(q,async()=>{
  const body=B.legacy(q,{route:'shared-current-factual/source-backed/v3583',answer,source:name,sourceUrl:url,status:'ANSWERED',classification:'CURRENT / SOURCE-VERIFIED FACTUAL'});
  const out=await publish(q,body);a.equal(out.status,'ANSWERED');a.equal(out.answer,answer);a.equal(out.sourceUrl,url);a.match(out.sourceProvenanceV5115.basis,/STORED_REFERENCE|EXISTING_BOUND/);
 });a.equal(checks,3);
});
test('no-source current and timeless answers retain existing answer-check correction behavior',async()=>{
 B.round6Mock(async q=>({inputHash:B.v3700IntegrityHash(q),answer:'A corrected complete answer.',explanation:''}));
 for(const q of ['What events are happening today?','How do magnets work?'])await scope(q,async()=>{
  const body=B.legacy(q,{route:'general-question-routing/direct-stable-v2869',answer:'An initial complete answer.',source:'Anthropic',sourceUrl:'',status:'ANSWERED'});
  const out=await publish(q,body);a.equal(out.status,'ANSWERED');a.equal(out.answer,'A corrected complete answer.');
 });
});
test('live-first recovery and empty-live fallback match v5147 routing functions',()=>{
 const cp=require('child_process'),old=cp.execFileSync('git',['show','1cbdedf:backend/index.js'],{cwd:path.resolve(__dirname,'../..'),encoding:'utf8',maxBuffer:12000000});
 function fn(text,name){const start=text.indexOf('function '+name+'(');return text.slice(start,text.indexOf('\n}',start)+2).replace(/\r/g,'').replaceAll('BE_AIV_v5151','BE_AIV_v5148').replace(/v5148TimedPayload\(payload,false,raw\)/g,'payload');}
 for(const n of ['v2869RecoverGeneralQuestion','v2864RequiresVerifiedLiveOnly','v2864StructuredQuestionAttempt','v3579SharedDynamicFactResponse'])a.equal(fn(source,n),fn(old,n),n);
});
