'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PAGES=['home','questions','how-to-videos','forms','images-videos','image','ad-scams','scriptures','words','check-video','help','about','feedback','answers'];
const BUTTONS=['questions','how-to-videos','forms','images-videos','ad-scams','scriptures','answers','answer-ask'];
const TOOLS=['questions','how-to-videos','forms','image','ad-picture','ad-scams','scriptures-ask','scriptures-find','words','check-video'];
const EVENTS=new Set(['opened','tapped','used','engaged',...PAGES.map(x=>'opened:'+x),...BUTTONS.map(x=>'tapped:'+x),...TOOLS.map(x=>'used:'+x)]);
const automated=ua=>/bot|crawler|spider|headless|webdriver|playwright|puppeteer|selenium|lighthouse|curl|wget|python|node-fetch/i.test(String(ua||''));
const day=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
module.exports=function createVisits(deps){
 const file=path.join(deps.dir,'visit-counts.json');let windowAt=0,requests=0,salt='',seen=new Map();
 function read(){if(!fs.existsSync(file))return {};const data=JSON.parse(fs.readFileSync(file,'utf8'));if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Invalid visit totals');for(const [d,events]of Object.entries(data)){if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!events||typeof events!=='object'||Array.isArray(events))throw Error('Invalid visit day');for(const [e,n]of Object.entries(events))if(!EVENTS.has(e)||!Number.isSafeInteger(n)||n<0)throw Error('Invalid visit count');}return data;}
 function summary(){const data=read(),now=new Date(day(new Date(deps.now?deps.now():Date.now()))+'T12:00:00Z');return Array.from({length:14},(_,i)=>{const d=new Date(now.getTime()-i*86400000).toISOString().slice(0,10),r=data[d]||{};const answers=r['opened:answers']||0,asked=r['tapped:answer-ask']||0,opened=Math.max(0,(r.opened||0)-answers);return {day:d,opened,tapped:Math.max(0,(r.tapped||0)-asked),used:r.used||0,left:Math.max(0,opened-Math.max(0,(r.engaged||0)-asked)),answers,asked,buttons:Object.fromEntries(BUTTONS.filter(x=>x!=='answer-ask').map(x=>[x,r['tapped:'+x]||0]))};});}
 async function route(req,res){
  const reply=(status,value)=>deps.send(res,status,'application/json; charset=utf-8',JSON.stringify(value),{'cache-control':'no-store'});
  if(req.method!=='POST')return reply(405,{ok:false});
  if(!deps.sameOrigin(req))return reply(403,{ok:false});
  const now=deps.now?deps.now():Date.now();if(now-windowAt>=60000){windowAt=now;requests=0;salt=crypto.randomBytes(16).toString('hex');seen=new Map();}
  // One connection may send 40 a minute, so it cannot use up everyone's share. The address itself is never kept: only a
  // scrambled mark, in memory, thrown away with its scrambling key every minute. Nothing of it reaches the file or a log.
  if(deps.requestIp){const mark=crypto.createHash('sha256').update(salt+String(deps.requestIp(req)||'')).digest('hex'),n=(seen.get(mark)||0)+1;if(n===1&&seen.size>=600)return reply(429,{ok:false});seen.set(mark,n);if(n>40)return reply(429,{ok:false});}
  if(++requests>600)return reply(429,{ok:false});
  let body;try{body=await deps.readBody(req,512);}catch(_){return reply(400,{ok:false});}
  if(!body||Object.keys(body).length!==1||!Array.isArray(body.events)||!body.events.length||body.events.length>8||new Set(body.events).size!==body.events.length||body.events.some(e=>typeof e!=='string'||!EVENTS.has(e))||body.events.filter(e=>e.startsWith('opened:')).length!==(body.events.includes('opened')?1:0))return reply(400,{ok:false});
  if(automated(req.headers['user-agent']))return reply(200,{ok:true});
  try{const data=read(),d=day(new Date(now)),row=data[d]||(data[d]={});for(const e of body.events)row[e]=(row[e]||0)+1;fs.mkdirSync(deps.dir,{recursive:true});const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(data));fs.renameSync(tmp,file);return reply(200,{ok:true});}catch(_){return reply(503,{ok:false});}
 }
 return {route,summary};
};
module.exports.EVENTS=EVENTS;module.exports.automated=automated;module.exports.day=day;
