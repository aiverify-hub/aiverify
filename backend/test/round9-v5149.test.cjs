'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module'),cp=require('child_process');
process.env.AIV_TEST_EXPORTS='1';require('node:http').Server.prototype.listen=function(){return this;};
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8');
function load(src){const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(src+`\nmodule.exports.r8={direct:v2869DirectQuestionAttempt,structured:v2864StructuredQuestionAttempt,plain:v2864PlainQuestionAttempt,body:v2665ContractText,select:v5149LastEventSource,bind:v3700NormalizeSourceContract,fits:v5143SentenceFits,scope:V5003_POLICY_CONTEXT,hash:v3700IntegrityHash,set:fn=>{openaiApiRequestJson=fn;},mockCheck:fn=>{v5119Judge=async()=>{};v5102AnswerCheck=fn;v5108TopicClassify=async()=>null;v5116VerseQuestionLead=async()=>null;v5143FindSource=async()=>null;}};`,file);return m.exports;}
const baseline=cp.execFileSync('git',['show','9402c5e:backend/index.js'],{cwd:path.resolve(__dirname,'../..'),encoding:'utf8',maxBuffer:12000000});
function fn(text,name){const p=text.indexOf('function '+name+'(');const start=text.slice(p-6,p)==='async '?p-6:p;return text.slice(start,text.indexOf('\n}',p)+2);}
const names=['v2869DirectQuestionAttempt','v2864StructuredQuestionAttempt','v2864PlainQuestionAttempt','v2710UniversalEvaluation'];let oldCode=names.map(n=>fn(baseline,n)).join('\n');for(const n of names)oldCode=oldCode.replaceAll(n,'old_'+n);
const B=load(source+'\n'+oldCode+'\nmodule.exports.oldR8={direct:old_v2869DirectQuestionAttempt,structured:old_v2864StructuredQuestionAttempt,plain:old_v2864PlainQuestionAttempt};'),R=B.r8,old={...R,...B.oldR8};
const clock=require('../modules/current-clock.cjs'),q='Who won the last championship?',answer='The Example Club won the 2026 championship.',newUrl='https://example.org/championship/2026',oldUrl='https://example.org/championship/2025';
const decode=b=>JSON.parse(b.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
function response(plain=false,cited=true,yearPage=true){const data={intent:'direct_answer',analysisResult:'Answer',answer,why:'The final was played in 2026.',explanation:'The final was played in 2026.',evidence:'The final was played in 2026.',sourceName:'Old page',sourceUrl:oldUrl,confidence:'High confidence'};return {ok:true,json:{output:[{type:'web_search_call',status:'completed',action:{sources:[{url:oldUrl,title:'Old page'},...(yearPage?[{url:newUrl,title:'2026 final'}]:[])]}},{type:'message',content:[{type:'output_text',text:plain?'ANSWER: '+answer+'\nEXPLANATION: '+data.why+'\nSOURCE: Old page':JSON.stringify(data),annotations:cited?[{type:'url_citation',url:newUrl,title:'Cited final'}]:[]}]}]}};}
const scope=(r,fn,instant='2026-12-25T17:00:00Z')=>r.scope.run({raw:q,state:{},clockV5148:clock.clock(instant)},fn);

const questions={'mlb.com':'Who won the last World Series?','apple.com':'What is the latest iPhone?','npr.org':'Who won the last presidential election?','science.nasa.gov':'When was the last total solar eclipse?'};
for(const method of ['direct','structured','plain'])for(const host of Object.keys(questions))for(const tracked of [true,false])test(method+' '+host+' tracking='+tracked+' survives publication',async()=>{
 process.env.OPENAI_API_KEY='offline-fixture';const raw=questions[host];
 await R.scope.run({raw,state:{},clockV5148:clock.clock('2026-12-25T17:00:00Z')},async()=>{
 const cleanUrl='https://'+host+'/news/2026?edition=us',url=cleanUrl+(tracked?'&utm_source=openai':'');
 R.set(async()=>{const r=response(method==='plain');const c=r.json.output[1].content[0];c.annotations=[{type:'url_citation',url,title:host}];if(method!=='plain'){const parsed=JSON.parse(c.text);parsed.sourceUrl=url;parsed.sourceName=host;c.text=JSON.stringify(parsed);require('../modules/live-provenance.cjs').capture(r,parsed,R.scope.getStore());}return r;});
 const b=await R[method](raw,true);a.ok(b);const initial=decode(b);
 R.mockCheck(async()=>null);let sent;const res={writeHead(){},end(b){sent=b;this.writableEnded=true;},getHeader(){},setHeader(){}};
 await B.v3700PublishInformationResponse(res,raw,b,{},()=>null,{},{});const c=decode(sent);
 a.equal(c.sourceUrl,cleanUrl,'published URL');a.ok(!sent.includes('utm_source='));a.ok(!c.source.includes('no external source verified'));a.ok(c.source);a.equal(c.showSourceUrl,true);a.deepEqual(c.sourceLinks,[{name:c.source,url:cleanUrl}]);
 a.equal(initial.sourceUrl,cleanUrl,'selection URL');a.equal(initial.liveSearchV5137.url,cleanUrl,'clean live record');a.equal(c.liveSearchV5137.url,cleanUrl);a.ok(require('../modules/live-provenance.cjs').live(c));
 a.ok(R.scope.getStore().sourceOriginsV5115.some(r=>r.url===cleanUrl),'clean selection origin');
 });
});
test('fallback selection cleans tracking, retains meaningful query, and does not mutate search inputs',()=>{
 for(const yearPage of [true,false]){const sources=[{url:'https://example.org/old?edition=us&utm_source=openai',title:yearPage?'Old page':'Fallback'},...(yearPage?[{url:'https://example.org/new?utm_source=openai&edition=us&utm_medium=chat',title:'2026 final'}]:[])];const before=JSON.stringify(sources);const selected=R.select(q,{output:[]},answer,sources,'Evidence');a.equal(selected.url,yearPage?'https://example.org/new?edition=us':'https://example.org/old?edition=us');a.equal(JSON.stringify(sources),before);a.equal(selected.liveSearchV5137,undefined,'no completed search means no live record');}
});
test('source binding still rejects a changed URL or answer',()=>{
 for(const key of ['sourceUrl','answer']){const c={source:'example.org',sourceUrl:newUrl,answer,why:'Explanation',evidence:'Evidence'};R.bind(q,c);c[key]=key==='sourceUrl'?'https://example.org/unrelated':'A changed answer.';R.bind(q,c);a.equal(c.sourceDecisionV3700.state,'SUPPRESSED');a.equal(c.sourceDecisionV3700.reason,'SOURCE_OR_ANSWER_CHANGED_AFTER_BINDING');}
});
