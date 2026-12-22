'use strict';
const {result:findVideos}=require('./how-to-videos.cjs');
// Dependencies are the existing public-session, origin, limit, and Scan Review services.
module.exports=function createHowToRoute(deps){
  const connections=new Map();
  function reply(res,status,value,headers={}){
    // JSON escapes prevent markup/script delimiters in transport; the page uses textContent.
    const json=JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    return deps.send(res,status,'application/json; charset=utf-8',json,{'cache-control':'no-store','x-content-type-options':'nosniff',...headers});
  }
  return async function howToRoute(req,res){
    if(req.method!=='POST')return reply(res,405,{ok:false,error:'Method not allowed.'},{Allow:'POST'});
    // The static main site and API are separate Render services. Permit the
    // existing public frontend as well as the API's own same-origin page.
    const publicFrontend=String(req.headers.origin||'').toLowerCase()==='https://aiverify-tool.onrender.com'&&/^application\/json\b/i.test(String(req.headers['content-type']||''));
    if(!deps.sameOrigin(req)&&!publicFrontend)return reply(res,403,{ok:false,error:'Open How-To Videos on this site and try again.'});
    const tester=deps.requireTester(req,res);if(!tester)return;
    const now=Date.now(),key=String(deps.requestIp(req)||'unknown');
    for(const [k,v] of connections)if(now-v.start>=60000)connections.delete(k);
    let row=connections.get(key);
    if(!row){if(connections.size>=10000)return reply(res,429,{ok:false,error:'Please try again in a minute.'});row={start:now,count:0};connections.set(key,row);}
    if(++row.count>20)return reply(res,429,{ok:false,error:'Please wait a minute before finding more videos.'},{'Retry-After':'60'});
    if(tester.anonymous&&!deps.guestLimit(req,res,'scan'))return;
    let body,result;
    try{body=await deps.readBody(req,4096);}
    catch(_){return reply(res,400,{ok:false,error:'Enter a job as a small JSON request.'});}
    try{result=findVideos(body&&body.job,deps);}
    catch(e){return reply(res,e instanceof RangeError?400:503,{ok:false,error:e instanceof RangeError?e.message:'Videos could not be found. Please try again later.'});}
    const visible=[result.answer,result.url?'How-To Videos: '+result.url:''].filter(Boolean).join('\n');
    const event=deps.record({req,input:body.job,body:'',stepDone:true,answer:result.answer,userVisibleResultExact:visible,durationMs:Date.now()-now,testerId:tester.id,testerName:tester.name,frontendVersion:deps.frontendVersion(req),route:'how-to-videos',requestKind:'how-to-videos',analysisResult:result.url?'LINK':'USE_QUESTIONS',providerUsage:[{provider:'local',operation:'input-bound video search address',actualRequest:false,estimatedCostUsd:0,costKnown:true,costConfirmed:true,pricingSource:'local files, no paid service'}]});
    return reply(res,200,result,{'x-aiv-scan-recording':event&&event.eventId?'recorded':'unavailable'});
  };
};
