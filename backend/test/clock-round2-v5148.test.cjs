'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const C=require('../modules/current-clock.cjs');
const source=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
function fn(src,name){const start=src.search(new RegExp('^(?:async )?function '+name+'\\(','m'));a.ok(start>=0,name);const end=src.indexOf('\n}',start)+2;return src.slice(start,end).replace(/\r\n/g,'\n');}
test('v5147 safety, faith, video and Claude serialization functions remain byte-identical',()=>{
 const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'../../../round2-v5147-functions.json'),'utf8'));
 for(const [name,body] of Object.entries(baseline))a.equal(fn(source,name),body,name);
 const ctx={require:require('module').createRequire(path.join(__dirname,'../index.js')),process,clean:x=>String(x||'').trim()};vm.createContext(ctx);vm.runInContext(baseline.v5102ClaudeTextBody,ctx);
 const current={...ctx};vm.createContext(current);vm.runInContext(fn(source,'v5102ClaudeTextBody'),current);
 for(const input of ['Safety judge: I was hurt today.','Write Scriptures about forgiveness today.','Read this picture.','Check this video.','How do magnets work?','What is the next number in 2, 4, 6?']){
  const p={input,instructions:'Return the requested answer.'};a.equal(JSON.stringify(ctx.v5102ClaudeTextBody(p)),JSON.stringify(current.v5102ClaudeTextBody(p)),input);
 }
});
test('actual paid-cache implementation: minute-apart calls share one mocked provider request; next day misses',async()=>{
 let now=Date.parse('2026-12-25T15:00:00Z'),calls=0;const ctx={
  Date:{now:()=>now},Map,Promise,JSON,Math,
  require:()=>({withEndedCredits:p=>p,withLiveRule:p=>p}),v5137Scope:()=>({}),v5135SearchJsonRequest:p=>p,v5134SearchLimit:p=>p,v5156SearchRoom:p=>p,
  V5003_POLICY_CONTEXT:{getStore:()=>({})},v2776PaidApiRequestKey:p=>JSON.stringify(p),v2776TrimPaidApiCache:()=>{},
  PAID_API_RESULT_CACHE_V2776:new Map(),PAID_API_IN_FLIGHT_V2776:new Map(),V2776_PAID_API_CACHE_TTL_MS:3600000,
  SCRIPTURE_DIAGNOSTICS_V5052:{transport:()=>({}),bind:()=>{}},ANALYTICS_REVIEW_V2889:{recordOpenAICache:()=>{}},
  V2776_SOURCE_STRATEGY_STATS:{paidApiCacheHits:0,paidApiInFlightShares:0},v2776CloneApiResponse:x=>JSON.parse(JSON.stringify(x)),
  v2776OpenAIApiRequestJsonRaw:async p=>{calls++;return {ok:true,json:{output_text:'mocked answer'}};}
 };vm.createContext(ctx);vm.runInContext(fn(source,'openaiApiRequestJson'),ctx);
 const send=()=>ctx.openaiApiRequestJson(C.payload({input:'When is the next full moon?'},C.clock(new Date(now))));
 await send();now+=60000;await send();a.equal(calls,1);a.equal(ctx.V2776_SOURCE_STRATEGY_STATS.paidApiCacheHits,1);
 // Keep cache TTL valid across Eastern midnight, isolating the date-key change from expiry.
 now=Date.parse('2026-12-26T05:00:00Z');for(const row of ctx.PAID_API_RESULT_CACHE_V2776.values())row.savedAt=now;
 await send();a.equal(calls,2);a.equal(ctx.PAID_API_RESULT_CACHE_V2776.size,2);
});
