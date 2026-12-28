'use strict';
// How long a web address has existed, from the free public registration record (RDAP). A store that opened last week is
// a strong warning; an old address proves nothing by itself. Any failure leaves the answer exactly as it was.
const ASK=/\b(?:legit\w*|scams?|scammers?|fake|real|safe|trust\w*|fraud\w*|genuine|authentic|official|reliable|reputable|suspicious|phishing|rip-?offs?)\b/i;
const TWO=/^(?:co|com|org|net|gov|ac|edu|me|ltd|plc|or|ne|go)$/;
// The name before these belongs to a customer of the service, so the service's own age would mislead.
const SHARED=/(?:^|\.)(?:(?:uk|us|eu|de|br|cn|gb|sa|za|ru|jpn|co)\.com|(?:uk|gb|se|jp|in)\.net|(?:eu|us|ae)\.org|myshopify\.com|wixsite\.com|weebly\.com|blogspot\.com|wordpress\.com|github\.io|netlify\.app|vercel\.app|web\.app|firebaseapp\.com|pages\.dev|workers\.dev|square\.site|godaddysites\.com|sites\.google\.com|etsy\.com|ebay\.com|facebook\.com|instagram\.com|bit\.ly|tinyurl\.com|t\.co)$/;
const FILES=/\.(?:pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|webp|txt|zip|exe|mp[34]|html?|js|py)$/;
const DAY=864e5,kept=new Map();
function hosts(raw){
  const text=String(raw||'').replace(/\S+@\S+/g,' ');
  return [...new Set((text.match(/(?<![\w.-])(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?![\w-])/gi)||[]).map(x=>x.toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'')))].filter(x=>!FILES.test(x));
}
// Only when one address is named and the person asks about it. Two or more: no guess about which one.
function domainOf(raw){
  if(!ASK.test(String(raw||'')))return '';
  const found=[...new Set(hosts(raw).map(h=>{
    if(SHARED.test(h))return '';
    // Under a country ending (k12.ca.us) the part that was registered cannot always be told: then nothing is looked up.
    const p=h.split('.');if(p.length<3||p[p.length-1].length>2)return p.slice(-2).join('.');
    return TWO.test(p[p.length-2])?p.slice(-3).join('.'):'';
  }))];
  return found.length===1?found[0]:'';
}
// The public list of which official registry holds each ending (.com, .shop). Read once, then kept for a week.
let list={at:0,map:null,job:null};
async function registries(get,now,ms){
  if(list.map&&now-list.at<7*DAY)return list.map;
  if(!list.job)list.job=(async()=>{
    try{const r=await get('https://data.iana.org/rdap/dns.json',{signal:AbortSignal.timeout(ms)}),j=r.ok?await r.json():null,map={};
      for(const [ends,urls] of (j&&Array.isArray(j.services)?j.services:[])){const u=(urls||[]).find(x=>/^https:\/\//.test(x));if(u)for(const e of ends)map[String(e).toLowerCase()]=u.replace(/\/?$/,'/');}
      if(Object.keys(map).length)list={at:now,map,job:null};
    }catch(_){}
    list.job=null;return list.map;
  })();
  return list.job;
}
// The .com and .net registry (Verisign) sends that reply with the official type and no text; every other one sends errorCode 404.
async function saysMissing(r,d){
  const type=String(r.headers&&r.headers.get('content-type')||'').toLowerCase();if(!/^application\/(?:rdap\+)?json\b/.test(type))return false;
  const body=(await r.text()).trim();if(!body)return /rdap/.test(type)&&/\.(?:com|net)$/.test(d);
  try{return Number(JSON.parse(body).errorCode)===404;}catch(_){return false;}
}
function unknown(d,ms){
  const ask=new Promise(done=>{const r=new (require('node:dns').promises.Resolver)({timeout:ms,tries:1});r.resolveNs(d).then(()=>done(false),e=>done(!!e&&e.code==='ENOTFOUND'));});
  return Promise.race([ask,new Promise(done=>{const t=setTimeout(()=>done(false),ms);if(t.unref)t.unref();})]);
}
async function lookup(raw,opts={}){
  const d=domainOf(raw),now=opts.now||Date.now(),get=opts.fetch||fetch,ms=opts.ms||2000;if(!d)return null;
  const had=kept.get(d);if(had&&now-had.at<(had.state?DAY:DAY/24))return had;
  let date='',state='';
  try{
    const map=await registries(get,now,ms),base=map&&map[d.split('.').pop()];
    if(base){
      const r=await get(base+'domain/'+d,{headers:{accept:'application/rdap+json'},signal:AbortSignal.timeout(ms)});
      // "Not registered" needs the registry's own official form of that reply, and the address must also be unknown to the
      // internet's name system. A web page, a block or an outage that says 404 is never taken for it.
      if(r.status===404){if(await saysMissing(r,d)&&await (opts.unknown||unknown)(d,ms))state='none';}
      else if(r.status===200){const j=await r.json(),named=String(j.ldhName||'').toLowerCase().replace(/\.$/,'');
        const e=(Array.isArray(j.events)?j.events:[]).find(x=>x&&x.eventAction==='registration'),t=Date.parse(e&&e.eventDate);
        if(named===d&&t>0&&t<=now){date=new Date(t).toISOString().slice(0,10);state='found';}}
    }
  }catch(_){}
  const rec={d,date,state,at:now};if(kept.size>500)kept.clear();kept.set(d,rec);return rec;
}
// The sentence the visitor reads. It is written here from the record itself, never by an AI.
function line(raw,now=Date.now()){
  const r=kept.get(domainOf(raw));if(!r||!r.state||now-r.at>DAY)return '';
  if(r.state==='none')return 'Public record: no current registration was found for '+r.d+'. The address may be misspelled, shut down or made up.';
  const days=Math.max(0,Math.floor((now-Date.parse(r.date))/DAY)),said=new Date(r.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
  const ago=days<1?'today':'only '+(days<60?days+(days===1?' day':' days'):Math.round(days/30.4)+' months')+' ago';
  if(days<365)return 'Public record: '+r.d+' was registered on '+said+', '+ago+'. A site this new is a warning sign.';
  return 'Public record: '+r.d+' was registered on '+said+'. Age alone does not prove a site is honest.';
}
// The same record for the AIs that write and check the answer, so the verdict and the shown line agree.
function withFact(payload,raw){
  const f=payload&&typeof payload==='object'?line(raw):'';
  if(!f||JSON.stringify([payload.instructions,payload.input]).includes('PUBLIC REGISTRATION'))return payload;
  const said='PUBLIC REGISTRATION, looked up today by AIVerify and shown to the visitor above your explanation, so do not repeat it: '+f+' Weigh it, and do not contradict it. A new or missing registration counts against the site; an old one is never by itself a reason to trust it.';
  return {...payload,input:Array.isArray(payload.input)?payload.input.concat([{role:'developer',content:said}]):String(payload.input||'')+'\n'+said};
}
module.exports={domainOf,lookup,line,withFact,kept,forget:()=>{list={at:0,map:null,job:null};kept.clear();}};
