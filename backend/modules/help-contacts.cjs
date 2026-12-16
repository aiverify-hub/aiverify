'use strict';
// Emergency and Help Contacts that keep themselves current (Cary, Dec 15, 2026: no person is responsible for this list).
// Once a week the server compares each number with the agency's own website; where a site refuses automatic visits, a web
// search limited to that agency's site is used. Nobody has to read a report or change the page:
//  - confirmed: nothing changes;
//  - the number is no longer on the agency's page and the search does not confirm it, on two checks: the number is taken
//    down and the official website link stays. A new number is never put up automatically: an agency runs several services,
//    and its other hotline could be mistaken for this one (Fred, Dec 15, 2026);
//  - no evidence either way (site down, search down): nothing changes.
// 911, 211 and 988 are fixed nationwide short codes, so they are not checked.
const fs=require('fs'),path=require('path');
const WEEK=7*86400000,AGAIN=20*3600000;
const LIST=[
 ['Child abuse','Childhelp National Child Abuse Hotline','1-800-422-4453','https://childhelp.org/contact/','childhelp.org'],
 ['Disaster distress','SAMHSA Disaster Distress Helpline','1-800-985-5990','https://www.samhsa.gov/find-help/helplines/disaster-distress-helpline','samhsa.gov'],
 ['Domestic violence','National Domestic Violence Hotline','1-800-799-7233','https://www.thehotline.org/','thehotline.org'],
 ['Drug, alcohol or mental health treatment','SAMHSA National Helpline','1-800-662-4357','https://www.samhsa.gov/find-help/helplines/national-helpline','samhsa.gov'],
 ['Elder care and elder abuse','Eldercare Locator','1-800-677-1116','https://eldercare.acl.gov/home','acl.gov'],
 ['Human trafficking','National Human Trafficking Hotline','1-888-373-7888','https://humantraffickinghotline.org/en','humantraffickinghotline.org'],
 ['Missing children','National Center for Missing & Exploited Children','1-800-843-5678','https://www.missingkids.org/','missingkids.org'],
 ['Pet poisoning','ASPCA Poison Control','1-888-426-4435','https://www.aspca.org/pet-care/aspca-poison-control','aspca.org'],
 ['Poisoning','Poison Help','1-800-222-1222','https://poisonhelp.hrsa.gov/','hrsa.gov'],
 ['Sexual assault','RAINN National Sexual Assault Hotline','1-800-656-4673','https://rainn.org/','rainn.org']
].map(r=>({name:r[0],org:r[1],number:r[2],url:r[3],domain:r[4]}));
const KEYS={A:2,B:2,C:2,D:3,E:3,F:3,G:4,H:4,I:4,J:5,K:5,L:5,M:6,N:6,O:6,P:7,Q:7,R:7,S:7,T:8,U:8,V:8,W:9,X:9,Y:9,Z:9};
// Every toll-free number in a text, written one way. Words such as 800.799.SAFE and 1-800-4-A-CHILD are read as digits.
function numbers(text){
 const out=new Set(),s=String(text||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/[‐-―]/g,'-');
 for(const m of s.matchAll(/(?<![\w])(?:\+?1[\s.\-]{0,3})?\(?(8(?:00|33|44|55|66|77|88))\)?[\s.\-]{0,3}((?:[0-9A-Z][\s.\-]{0,2}){7})(?![0-9A-Z])/g)){
  const d=m[2].replace(/[\s.\-]/g,'').split('').map(c=>KEYS[c]||c).join('');
  if(/^\d{7}$/.test(d))out.add('1-'+m[1]+'-'+d.slice(0,3)+'-'+d.slice(3));}
 return out;}
function create(o){
 const file=path.join(o.dir,'help-contacts.json'),now=o.now||Date.now;let state={checkedAt:0,items:{}},running=null;
 try{const j=JSON.parse(fs.readFileSync(file,'utf8'));if(j&&j.items&&typeof j.items==='object')state=j;}catch(_e){}
 const save=()=>{try{fs.mkdirSync(o.dir,{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(state));fs.renameSync(file+'.tmp',file);}catch(_e){}};
 async function one(c){
  const shown=c.number;let page=null,found=null;
  try{page=await o.page(c.url);}catch(_e){}
  const onPage=page===null?null:numbers(page);
  if(onPage&&onPage.has(shown))return {result:'ok'};
  try{found=await o.search(c);}catch(_e){}            // {number:'1-800-...'} or {number:null}; null = the search failed
  if(!found)return {result:'unknown'};
  const said=found.number?[...numbers(found.number)][0]||null:null;
  if(said===shown)return {result:'ok'};
  // The page could not be read and the search named nothing: that is no evidence, so nothing changes.
  if(!said&&!onPage)return {result:'unknown'};
  return {result:'gone'};}
 async function check(){
  for(const c of LIST){
   const r=await one(c),it=state.items[c.name]||(state.items[c.name]={}),key=r.result;
   if(r.result==='unknown')continue;
   if(r.result==='ok'){it.suspect=null;it.hidden=false;it.okAt=now();continue;}
   if(it.suspect===key){it.hidden=true;}
   else it.suspect=key;
  }
  state.checkedAt=now();save();return state;}
 const waiting=()=>LIST.some(c=>{const i=state.items[c.name];return i&&i.suspect&&!i.hidden;});
 const due=()=>now()-Number(state.checkedAt||0)>=(waiting()?AGAIN:WEEK);
 const tick=()=>{if(running||!due())return running||Promise.resolve(null);running=check().catch(()=>null).finally(()=>{running=null;});return running;};
 return {tick,check,due,
  start(){const a=setTimeout(tick,60000),b=setInterval(tick,6*3600000);a.unref();b.unref();},
  // Only what differs from the numbers already written in the page.
  view(){const changes={};for(const c of LIST){const i=state.items[c.name]||{};if(i.hidden)changes[c.name]={was:c.number,number:'',url:c.url};}return {ok:true,checkedAt:state.checkedAt||null,changes};}};
}
module.exports={create,numbers,LIST,WEEK,AGAIN};
