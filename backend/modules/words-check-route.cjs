'use strict';
const {checkWords}=require('./words-check.cjs');
// Dependencies are the existing public-session, origin, limit, and Scan Review services.
module.exports=function createWordsRoute(deps){
  const connections=new Map();
  function reply(res,status,value,headers={}){
    // JSON escapes prevent markup/script delimiters in transport; the page uses textContent.
    const json=JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    return deps.send(res,status,'application/json; charset=utf-8',json,{'cache-control':'no-store','x-content-type-options':'nosniff',...headers});
  }
  return async function wordsRoute(req,res){
    if(req.method!=='POST')return reply(res,405,{ok:false,error:'Method not allowed.'},{Allow:'POST'});
    // The static main site and API are separate Render services. Permit the
    // existing public frontend as well as the API's own same-origin page.
    const publicFrontend=String(req.headers.origin||'').toLowerCase()==='https://aiverify-tool.onrender.com'&&/^application\/json\b/i.test(String(req.headers['content-type']||''));
    if(!deps.sameOrigin(req)&&!publicFrontend)return reply(res,403,{ok:false,error:'Open the words checker on this site and try again.'});
    const tester=deps.requireTester(req,res);if(!tester)return;
    const now=Date.now(),key=String(deps.requestIp(req)||'unknown');
    for(const [k,v] of connections)if(now-v.start>=60000)connections.delete(k);
    let row=connections.get(key);
    if(!row){if(connections.size>=10000)return reply(res,429,{ok:false,error:'Please try again in a minute.'});row={start:now,count:0};connections.set(key,row);}
    if(++row.count>20)return reply(res,429,{ok:false,error:'Please wait a minute before checking more words.'},{'Retry-After':'60'});
    let body,result;
    try{body=await deps.readBody(req,4096);}
    catch(_){return reply(res,400,{ok:false,error:'Enter 1 to 60 words as a small JSON request.'});}
    // look: the one Scriptures box only wants to know if the words are there. When they are not, nothing is
    // counted or recorded here, because the visitor's question goes on to be answered.
    const look=!!body&&body.look===true;
    try{result=checkWords(body&&body.words,body&&body.book);}
    catch(e){if(look&&e instanceof RangeError)return reply(res,200,{ok:true,found:false});return reply(res,e instanceof RangeError?400:503,{ok:false,error:e instanceof RangeError?e.message:'The local text could not be searched. Please try again later.'});}
    if(look&&(result.mode==='word'?result.status!=='EXACT':result.status==='NOTFOUND'))return reply(res,200,{ok:true,found:false});
    if(tester.anonymous&&!deps.guestLimit(req,res,'scan'))return;
    const concordanceLines=result.mode==='word'?result.collections.flatMap(c=>[c.label+': '+c.count,...c.books.map(b=>b.name+': '+b.count),...c.places.flatMap(p=>[p.reference,p.text])]).concat(result.otherForms.flatMap(f=>f.collections.map(c=>f.word+' - '+c.label+': '+c.count))):[];
    const visible=[result.answer,...concordanceLines,...result.places.flatMap(p=>[p.reference,p.part?'These words are there, as part of a longer sentence. Read the whole verse.':'',p.text,...(p.differences||[]).map(d=>'Your words: '+(d.yours||'(none)')+'; Scriptures: '+(d.scriptures||'(none)'))]),...(result.related&&result.related.length?['A related passage',...result.related.map(v=>v.ref+' '+v.text)]:[]),result.invitation,result.scope].filter(Boolean).join('\n');
    const event=deps.record({req,input:body.words,body:'',stepDone:true,answer:result.answer,userVisibleResultExact:visible,durationMs:Date.now()-now,testerId:tester.id,testerName:tester.name,frontendVersion:deps.frontendVersion(req),route:'words-check',requestKind:'words-check',analysisResult:result.part&&result.status==='EXACT'?'PART':result.status,providerUsage:[{provider:'local-scriptures',operation:'word-for-word text comparison',actualRequest:false,estimatedCostUsd:0,costKnown:true,costConfirmed:true,pricingSource:'local files, no paid service'}]});
    return reply(res,200,result,{'x-aiv-scan-recording':event&&event.eventId?'recorded':'unavailable'});
  };
};
