'use strict';
// Offline transport replies exercise the real request wrapper, cache and caller readers.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8');
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'])delete process.env[k];
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'search35-'))});
const http=require('node:http'),https=require('node:https'),listen=http.Server.prototype.listen,request=https.request;
http.Server.prototype.listen=function(){return this;};
https.request=()=>{throw Error('Unexpected network request in offline test');};
let calls=[],replies=[],topicCalls=0,reads=[];
const reply=text=>({ok:true,statusCode:200,json:{output:[{type:'web_search_call',status:'completed',action:{sources:[{url:'https://example.org/fact',title:'Fixture source'}]}},{type:'message',content:[{type:'output_text',text,annotations:[{type:'url_citation',url:'https://example.org/fact',title:'Fixture source',start_index:0,end_index:4}]}]}]}});
const m={exports:{}};
const B=vm.compileFunction(source+`
v2776OpenAIApiRequestJsonRawDirect=stub;
v5102ClaudeTextRequest=async function(p){return stub(p);};
v5108TopicClassify=async function(){topicSeen();return 'pet_health';};
v5132OfficialQuote=async function(){return null;};
const originalReader=extractJsonObjectFromText;
extractJsonObjectFromText=function(t){const p=originalReader(t);readSeen(p);return p;};
return {server,VERSION,normalize:v5135SearchJsonRequest,read:v5135SearchJsonResult,send:openaiApiRequestJson,
  timed:v5148TimedPayload,limit:v5134SearchLimit,key:v2776PaidApiRequestKey,cache:PAID_API_RESULT_CACHE_V2776,inflight:PAID_API_IN_FLIGHT_V2776,
  sources:collectOpenAISourceObjects,parse:v3279ContractFromBody,context:V5003_POLICY_CONTEXT,
  safe:v5135SafeScamCheck,supplied:v5134SuppliedScamCheck,decline:v5109EarlyDecline,finish:v5106SafeModeFinish,
  decision:v5120Decision,enforce:v5120EnforceFinal,combine:v5119Combine,verdict:V5120_SD.verdict,judgeKey:v5119Key,
  universal:v2710UniversalEvaluation,modelFallback:v3440ModelAnswerPublicBody,facts:v2771StructuredFactsFromLegacy,render:v2771RenderControlledContract,finalText:v5102FinalTextPass,finalize:v3700FinalizePublicBody,check:v5102AnswerCheck,apply:v5102ApplyAnswerCheck,hash:v3700IntegrityHash,
  direct:v2869DirectQuestionAttempt,live:v2844LiveEvaluation,local:v3490LocalHelpResponse,
  callers:{v3490LocalHelpResponse,v3003DynamicCountrySetResponse,v3004OpenAICurrentSetCandidate,v3014OpenAIGroundedResearch,
    v3309GroundedAuthorityDiscovery,v3279OpenAIGroundedFact,v3444OpenAIAuthoritySearch,v2869DirectQuestionAttempt,
    v3608TargetedModelSupportLookup,v3599RequestedDimensionCompletion,v2844LiveEvaluation},
  auditGates:function(){v3003DynamicCountryCompleteSetIntent=()=>true;v3014GroundedSourceRequired=()=>true;
    v3603RawHasModelIdentifier=()=>true;v3607BestModelSpecificSource=()=>null;v3599RequestedDimensionIntent=()=>true;},
  correction:function(kind){let n=0;v2997GeographicAnswerValid=()=>kind!=='geo'||++n>1;
    v2996PopulationSensitiveRankingResultValid=()=>kind!=='population'||++n>1;
    v2997StatisticalRankingSourceValid=()=>kind!=='primary'||++n>1;
    v2989LikelyOfficialDomain=()=>kind!=='tax'||++n>1;}
};`,['module','exports','require','__filename','__dirname','stub','topicSeen','readSeen'],{filename:file})(m,m.exports,require('node:module').createRequire(file),file,path.dirname(file),async p=>{calls.push(JSON.parse(JSON.stringify(p)));const r=replies.shift();return typeof r==='function'?r():r||{ok:false,errorType:'offline_no_reply'};},()=>topicCalls++,p=>reads.push(p));
test.after(()=>{B.server.close();http.Server.prototype.listen=listen;https.request=request;for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY'])delete process.env[k];});
const liveRules=require('../modules/answer-faults.cjs');
const payload=(extra={})=>({model:'fixture-model',input:'Find the fact.',tools:[{type:'web_search'}],text:{format:{type:'json_object'},verbosity:'low'},...extra});
function reset(...rs){calls=[];reads=[];replies=rs;B.cache.clear();B.inflight.clear();process.env.OPENAI_API_KEY='offline-placeholder';delete process.env.ANTHROPIC_API_KEY;}

test('only web-search JSON mode is removed; the caller object and all other fields survive',()=>{
  for(const type of ['web_search','web_search_preview','web_search_preview_2025_03_11']){
    const p=payload({tools:[{type:'function',name:'fixture'},{type,filters:{allowed_domains:['example.org']}}],max_tool_calls:1});
    const before=JSON.stringify(p),n=B.normalize(p);
    a.equal(JSON.stringify(p),before);a.deepEqual(n.text,{verbosity:'low'});a.deepEqual(n.tools,p.tools);a.equal(n.max_tool_calls,1);
    a.equal(n.input,p.input+'\nReturn only one JSON object, with no other text.');a.equal(B.normalize(n),n);
  }
});
test('an existing JSON-only instruction is not repeated; string and message inputs are supported',()=>{
  for(const input of ['Return ONLY one valid JSON object.','Return only JSON with keys answer, explanation.','Return a single valid JSON object and nothing else.','Return only the corrected JSON object.']){
    const p=payload({input});a.equal(B.normalize(p).input,input);
  }
  const input=[{role:'user',content:[{type:'input_text',text:'Find the fact.'}]}],p=payload({input});
  a.deepEqual(B.normalize(p).input,[...input,{role:'developer',content:'Return only one JSON object, with no other text.'}]);a.equal(input.length,1);
  a.equal(B.normalize(payload({input,instructions:'Return only one JSON object, with no other text.'})).input,input);
});
test('all writing requests gain the server clock; other non-search fields and schemas stay identical',async()=>{
  for(const p of [payload({tools:undefined}),payload({tools:[]}),payload({tools:[{type:'file_search'}]}),payload({text:{format:{type:'json_schema',name:'result',strict:true,schema:{type:'object'}}},max_tool_calls:2}),payload({text:{format:{type:'text'}},max_tool_calls:1})]){
    const r=reply('plain response'),before=JSON.stringify(B.limit(liveRules.withLiveRule(B.timed(p))));reset(r);
    a.equal(B.normalize(p),p);const got=await B.send(p);a.equal(JSON.stringify(calls[0]),before);a.deepEqual(got,r);
  }
});
test('Claude-eligible requests keep JSON mode and their original input byte for byte',async()=>{
  const p=payload({tools:undefined}),r={...reply('Claude text unchanged'),providerV5102:'claude'};reset(r);process.env.ANTHROPIC_API_KEY='offline-placeholder';
  const got=await B.send(p);a.equal(JSON.stringify(calls[0]),JSON.stringify(B.timed(p)));a.deepEqual(got,r);delete process.env.ANTHROPIC_API_KEY;
});
test('the paid cache key describes the sent request, including the existing three-search limit',async()=>{
  const p=payload(),before=JSON.stringify(p);reset(reply('{"answer":"first"}'));
  const r=await B.send(p);a.equal(calls.length,1);a.equal(calls[0].max_tool_calls,3);a.equal(calls[0].text.format,undefined);
  a.deepEqual([...B.cache.keys()],[JSON.stringify(calls[0])]);a.equal(JSON.stringify(p),before);
  a.deepEqual(await B.send(p),r);a.equal(calls.length,1);
});
test('concurrent callers share one normalized request and both receive parsed JSON',async()=>{
  let done;reset(()=>new Promise(r=>done=r));const p=payload(),one=B.send(p),two=B.send(p);
  a.equal(calls.length,1);done(reply('Here is the result:\n```json\n{"answer":"shared"}\n```'));
  for(const r of await Promise.all([one,two]))a.equal(JSON.parse(r.json.output_text).answer,'shared');a.equal(B.inflight.size,0);
});
test('forced-OpenAI requests without a cache key still normalize and reject malformed output',async()=>{
  for(const text of ['```json\n{"answer":"ok"}\n```','not JSON']){
    reset(reply(text));const r=await B.context.run({forceOpenAIV5102:true},()=>B.send(payload()));
    a.equal(r.ok,text.startsWith('```'));a.equal(B.cache.size,0);a.equal(calls[0].text.format,undefined);
  }
});
test('fences, prose, braces in strings and URL citations are read without losing source metadata',async()=>{
  const object={answer:'A {brace} and a "quote".',nested:{items:[1,2]},sourceUrl:'https://example.org/fact'};
  for(const text of [JSON.stringify(object),'```json\n'+JSON.stringify(object)+'\n```','Here is the result.\n'+JSON.stringify(object)+'\nSee the source. \uE200cite\uE202turn0search0\uE201',JSON.stringify(object).replace(',"nested"','\uE200cite\uE202turn0search0\uE201,"nested"')]){
    const r=reply(text),before=JSON.stringify(r);reset(r);const got=await B.send(payload());
    a.equal(got.ok,true);a.deepEqual(JSON.parse(got.json.output_text),object);a.deepEqual(got.json.output,r.json.output);
    a.equal(B.sources(got.json)[0].url,object.sourceUrl);a.equal(JSON.stringify(r),before);
  }
});
test('malformed JSON fails, carries no raw reply and is never cached; a later valid attempt can succeed',async()=>{
  for(const text of ['Visitor must never see this raw answer.','{"answer":"unfinished"','{"answer": invalid}','null','[]','42','"a string"','{"answer":"one"} {"answer":"two"}']){
    reset(reply(text),reply('{"answer":"retry"}'));const r=await B.send(payload());
    a.equal(r.ok,false,text);a.equal(r.errorType,'openai_json_parse_failed');a.equal(r.json,null);a.equal(B.cache.size,0);
    a.equal(JSON.parse((await B.send(payload())).json.output_text).answer,'retry');a.equal(calls.length,2);
  }
});
test('a raw cached or in-flight plain-search reply cannot bypass JSON validation for an affected caller',async()=>{
  const p=payload(),sent=B.limit(B.normalize(liveRules.withLiveRule(B.timed(p)))),key=B.key(sent);reset();
  B.cache.set(key,{savedAt:Date.now(),value:reply('not JSON')});a.equal((await B.send(p)).ok,false);a.equal(calls.length,0);
  B.cache.clear();B.inflight.set(key,Promise.resolve(reply('not JSON')));a.equal((await B.send(p)).ok,false);a.equal(calls.length,0);B.inflight.clear();
});

const ad='Is this ad a scam? "Chewy: Get 35% off your first Autoship order of pet food. Shop our pet food sale."';
const vote=(dangers,patient='animal')=>B.verdict({dangers,patient,child:false});
function scope(q,left=vote([]),right=vote([])){
  return {raw:q,safetyV5121:{key:B.judgeKey(q),v:B.combine(left,right)},topicV5108:'pet_health'};
}
test('the Chewy ad with two no-danger votes bypasses the early decline and final safety rewrite',async()=>{
  reset(reply('Here is the JSON:\n```json\n{"answer":"The ad alone cannot confirm the sender. Visit the retailer directly before paying.","explanation":"The discount wording alone does not identify who sent the ad.","sourceName":"Fixture source"}\n```'));
  a.equal(B.supplied(ad),true);topicCalls=0;
  await B.context.run(scope(ad),async()=>{
    a.equal(B.safe(ad),true);a.equal(await B.decline(ad),'');a.equal(topicCalls,0);
    const body=await B.direct(ad,true),c=B.parse(body);a.match(c.answer,/Visit the retailer/);
    const original=JSON.stringify(c);a.equal(B.finish(c,ad),c);a.equal(JSON.stringify(c),original);a.doesNotMatch(c.answer,/emergency vet/);
  });
});
test('any judge danger, missing vote, both failed votes or incomplete coverage keeps existing safety behavior',async()=>{
  for(const [left,right] of [[vote(['emergency']),vote([])],[vote([]),vote(['poison'])],[vote(['threat'],'person'),vote([])],[vote(['self_harm'],'person'),vote([])],[null,vote([])],[vote([]),null],[null,null]]){
    reset();await B.context.run(scope(ad,left,right),async()=>{
      a.equal(B.safe(ad),false);const declined=await B.decline(ad),d=B.decision(ad);
      // The existing person-hurting route precedes this decline and uses the help-first finalizer.
      if(d.d.kinds.includes('threat'))a.equal(declined,'');
      else {a.ok(declined);a.match(B.parse(declined).answer,/911|vet|Poison Control/);}
      if(d.d.kinds.length){a.ok(d.block);a.ok(B.enforce({answer:'Fixture answer.'},ad).answer.startsWith(d.block));}
      a.equal(calls.length,0);
    });
  }
  const s=scope(ad);s.safetyV5121.v.complete=false;s.safetyV5121.v.partial=true;
  await B.context.run(s,async()=>{a.equal(B.safe(ad),false);a.ok(await B.decline(ad));});
});
test('a non-scam pet question, extra personal symptoms, and a different request scope get no exception',async()=>{
  for(const q of ['My dog is vomiting.',ad+' My dog ate poison and is shaking.','Is this ad a scam? The seller offers pet food.']){
    await B.context.run(scope(q),async()=>{a.equal(B.safe(q),false);a.ok(await B.decline(q));});
  }
  await B.context.run(scope('another question'),async()=>{a.equal(B.safe(ad),false);a.ok(await B.decline(ad));});
});
test('existing caller failure paths return their fallback, never malformed visitor text',async()=>{
  const raw='UNPARSEABLE_PROVIDER_TEXT';reset(reply(raw));a.equal(await B.direct('What color is the fixture?',true),'');
  reset(reply(raw));a.equal((await B.live('What is the fixture?',{})).ok,false);
  reset(reply(raw));const local=await B.local('Where can I find affordable help?',{});a.doesNotMatch(local,new RegExp(raw));
});

// Each affected caller must actually issue its request and read the normalized JSON through the common reader.
const audited={
  v3490LocalHelpResponse:['Where can I get local help?',{}],
  v3003DynamicCountrySetResponse:['Which countries restrict the fixture?',{}],
  v3004OpenAICurrentSetCandidate:['Which countries restrict the fixture?'],
  v3014OpenAIGroundedResearch:['What is the fixture?',{kind:'fact'},[]],
  v3309GroundedAuthorityDiscovery:['What is the fixture?',{domains:['example.org'],label:'Fixture'},['example.org'],['fixture'],()=>Date.now()+10000],
  v3279OpenAIGroundedFact:['What is the fixture?',{kind:'fact'},{answer:'Fixture'},[]],
  v3444OpenAIAuthoritySearch:['What is the fixture?',{kind:'fact'},{domains:['example.org'],label:'Fixture'}],
  v2869DirectQuestionAttempt:['What is the fixture?',true],
  v3608TargetedModelSupportLookup:['What manual covers the Acme ABC123?',[],{}],
  v3599RequestedDimensionCompletion:['How much clearance does the fixture need?','Check the manual.','',[],{}],
  v2844LiveEvaluation:['What is the fixture?',{}]
};
for(const [name,args] of Object.entries(audited))test('wrapped JSON and citations reach the reader in '+name,async()=>{
  B.auditGates();const fixture={answer:'Fixture answer.',explanation:'Fixture explanation.',guidance:'At least 12 inches.',supported:true,sourceName:'Fixture source',sourceUrl:'https://example.org/fact',sourceType:'none',candidates:[],markerV5135:name};
  reset(reply('Result:\n```json\n'+JSON.stringify(fixture)+'\n```\n\uE200cite\uE202turn0search0\uE201'));
  await B.callers[name](...args.map(x=>typeof x==='function'?x():x));
  a.equal(calls.length,1,name);a.equal(calls[0].text.format,undefined,name);
  a.ok(reads.filter(x=>x&&x.markerV5135===name).length>=2,'wrapper and caller both read the object');
});
for(const kind of ['geo','population','tax','primary'])test('the '+kind+' correction attempt also sends compatible requests and reads wrapped JSON',async()=>{
  B.correction(kind);const fixture={answer:'Fixture answer.',explanation:'Fixture explanation.',sourceUrl:'https://example.org/fact'};
  reset(reply(JSON.stringify(fixture)),reply('Corrected:\n```json\n'+JSON.stringify({...fixture,answer:'Corrected answer.'})+'\n```'));
  const r=await B.live('What is the fixture?',kind==='tax'?{kind:'state-tax'}:{});
  a.equal(r.ok,true);a.equal(r.parsed.answer,'Corrected answer.');a.equal(calls.length,2);for(const p of calls)a.equal(p.text.format,undefined);
  B.correction('none');
});
test('version labels, CRLF and the audited bypasses remain correct',()=>{
  a.equal(B.VERSION,'BE_AIV_v5154');a.doesNotMatch(source,/(?<!\r)\n/);
  a.doesNotMatch(source.split('\n').filter(l=>!l.trimStart().startsWith('//')).join('\n'),/BE_AIV_v5134/);
  a.match(source,/const V5134_AD_SHAPE=/);a.match(source,/function v5134SearchLimit/);
  const contacts=source.slice(source.indexOf('const HELP_CONTACTS_V5126='),source.indexOf('globalThis.__aivServingV5102=true'));
  a.match(contacts,/v2776OpenAIApiRequestJsonRawDirect/);a.match(contacts,/type:'web_search'/);a.doesNotMatch(contacts,/json_object/);
  const stable=source.slice(source.indexOf('function v2712PrimaryPayload'),source.indexOf('async function v2712UniversalStableEvaluation'));
  a.doesNotMatch(stable,/web_search/);
});

// Synthetic provider fixtures test plumbing, not the factual accuracy of future announced rates.
function searchedReply(parsed,url='https://www.cms.gov/newsroom/fixture-premiums'){
 const r=reply(JSON.stringify(parsed));
 r.json.output[0].action.sources=[{url,title:'CMS premium announcement'}];
 r.json.output[1].content[0].annotations[0]={type:'url_citation',url,title:'CMS premium announcement'};
 return r;
}
test('completed search provenance survives universal rendering, model-only gate and publication',async()=>{
 const q='What is the Medicare Part B premium for 2027?',url='https://www.cms.gov/newsroom/fixture-premiums';
 const fixture={intent:'direct_answer',answer:'$209.40 per month',why:'CMS announced a standard monthly premium of $209.40 for 2027.',evidence:'CMS announced a standard monthly premium of $209.40 for 2027.',sourceUrl:url,sourceBasis:'CMS',confidence:'High confidence',answerList:[]};
 reset(searchedReply(fixture));
 await B.context.run({raw:q,state:{}},async()=>{
  const initial=await B.universal(q,true);a.ok(initial);a.equal(calls.length,1);
  const facts=B.facts(q,'DIRECT_ANSWER',initial),rendered=B.render(q,facts);
  a.equal(rendered.evidence,fixture.evidence);a.ok(rendered.liveSearchV5137);
  const body=B.modelFallback(q,'AIV_RESULT_CONTRACT: '+JSON.stringify(rendered),'NONE','NOT_REQUIRED');
  const c=B.parse(body);a.equal(c.sourceUrl,url);a.equal(c.evidence,fixture.evidence);a.equal(c.technicalDiagnostics.sourceClaimSuppressed,'NO');
  a.match(liveRules.sourceForCheck(c,q),/The search reported: CMS announced/);
  process.env.ANTHROPIC_API_KEY='offline-placeholder';replies=[{ok:true,json:{output_text:JSON.stringify({ok:false,answer:'The premium is not confirmed. Check the CMS website.'})}}];
  const review=await B.check(q,body);delete process.env.ANTHROPIC_API_KEY;
  a.ok(review);a.match(calls[1].input,/The search reported: CMS announced a standard monthly premium of \$209\.40/);
  a.match(calls[1].instructions,/SAFETY REVIEW/);
  const final=B.parse(B.finalize(q,B.finalText(body)));a.ok(final);a.equal(final.sourceUrl,url);a.equal(final.evidence,fixture.evidence);a.equal(final.sourceRemovedV3700,false);
 });
});
test('auto without a completed search, an unrelated URL, or a different answer gets no live protection',async()=>{
 const q='What is the fixture amount?',url='https://www.cms.gov/fixture';
 const fixture={intent:'direct_answer',answer:'$209.40',why:'A fixture.',evidence:'$209.40',sourceUrl:url,sourceBasis:'CMS'};
 for(const state of ['absent','in_progress','failed','wrong_url']){
  const r=searchedReply(fixture,state==='wrong_url'?'https://example.org/other':url);
  if(state==='absent')r.json.output.shift();else if(state!=='wrong_url')r.json.output[0].status=state;
  reset(r);await B.context.run({raw:q,state:{}},async()=>{
   const body=await B.universal(q,true),c=B.parse(B.modelFallback(q,body,'NONE','NOT_REQUIRED'));
   a.equal(c.sourceUrl,'',state);a.equal(liveRules.sourceForCheck(c,q,B.context.getStore()),'',state);
  });
 }
 reset(searchedReply(fixture,url));await B.context.run({raw:q,state:{}},async()=>{
  const body=await B.universal(q,true),c=B.parse(body);c.answer='$999';
  a.equal(B.parse(B.modelFallback(q,'AIV_RESULT_CONTRACT: '+JSON.stringify(c),'NONE','NOT_REQUIRED')).sourceUrl,'');
 });
});
test('transport provenance applies to other routes and cached replies but never another request',async()=>{
 const q='What is the postage price?',url='https://www.usps.com/fixture';
 const fixture={answer:'$0.82',explanation:'The current price is 82 cents.',sourceUrl:url};reset(searchedReply(fixture,url));
 for(const route of ['verified-source/general-fact/v3279','brand-new-route'])await B.context.run({raw:q,state:{}},async()=>{
  await B.send(payload());const c={route,answer:fixture.answer,sourceUrl:url,source:'USPS',status:'ANSWERED'};
  const fixed=B.parse(B.modelFallback(q,'AIV_RESULT_CONTRACT: '+JSON.stringify(c),'NONE','NOT_REQUIRED'));
  a.equal(fixed.sourceUrl,url);a.match(liveRules.sourceForCheck(fixed,q),/82 cents/);
 });
 a.equal(calls.length,1);
 await B.context.run({raw:'A different question',state:{}},async()=>{
  const c={answer:fixture.answer,sourceUrl:url,source:'USPS'};
  a.equal(B.parse(B.modelFallback(q,'AIV_RESULT_CONTRACT: '+JSON.stringify(c),'NONE','NOT_REQUIRED')).sourceUrl,'');
 });
});
