"use strict";
// The Emergency and Help Contacts list keeps itself current with no person involved (Cary, Dec 15, 2026).
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const H=require('../modules/help-contacts.cjs'),DV='Domestic violence',OLD='1-800-799-7233',NEW='1-800-555-0199';
const all=H.LIST.map(c=>c.number).join(' ');
function make({page,search}){let t=1e12;const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hc-'));const o={dir,now:()=>t,page,search};return {h:H.create(o),later:ms=>{t+=ms;},again:()=>H.create(o)};}
test('every number still on its own site: nothing changes and no search is spent',async()=>{let n=0;const {h}=make({page:async()=>all,search:async()=>{n++;return null;}});await h.tick();a.deepEqual(h.view().changes,{});a.equal(n,0);});
test("another of the agency's hotlines never replaces the number; a missing number is taken down",async()=>{
  const DD='Disaster distress',OTHER='1-800-662-4357';const m=make({page:async u=>/disaster/.test(u)?'Other services: SAMHSA National Helpline '+OTHER:all,search:async c=>({number:c.name===DD?OTHER:c.number})});
  for(let i=0;i<5;i++){await m.h.tick();m.later(H.WEEK);}a.deepEqual(m.h.view().changes[DD],{was:'1-800-985-5990',number:'',url:'https://www.samhsa.gov/find-help/helplines/disaster-distress-helpline'});a.ok(!JSON.stringify(m.h.view()).includes(OTHER));a.equal(m.again().view().changes[DD].number,'');});
test('a number that cannot be found twice is taken down, and comes back when the site shows it again',async()=>{
  let gone=true;const m=make({page:async u=>/thehotline/.test(u)&&gone?'Welcome':all,search:async()=>({number:null})});
  await m.h.tick();a.deepEqual(m.h.view().changes,{});m.later(H.AGAIN);await m.h.tick();a.equal(m.h.view().changes[DV].number,'');gone=false;m.later(H.WEEK);await m.h.tick();a.deepEqual(m.h.view().changes,{});});
test('sites or searches that are down change nothing',async()=>{const m=make({page:async()=>null,search:async()=>null});for(let i=0;i<4;i++){await m.h.tick();m.later(H.WEEK);}a.deepEqual(m.h.view().changes,{});
  const k=make({page:async()=>{throw Error('x');},search:async()=>({number:null})});for(let i=0;i<4;i++){await k.h.tick();k.later(H.WEEK);}a.deepEqual(k.h.view().changes,{});});
test('a search alone never puts a new number on the page',async()=>{const m=make({page:async()=>null,search:async()=>({number:NEW})});for(let i=0;i<3;i++){await m.h.tick();m.later(H.WEEK);}a.equal(m.h.view().changes[DV].number,'');});
test('it runs weekly, not on every restart',async()=>{let n=0;const m=make({page:async()=>{n++;return all;},search:async()=>null});await m.h.tick();const first=n;await m.again().tick();a.equal(n,first);m.later(H.WEEK);await m.again().tick();a.equal(n,first*2);});
test('the page and the checker hold the same numbers',()=>{const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');for(const c of H.LIST){const m=html.match(new RegExp('<li><strong>'+c.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'</strong>.*'));a.ok(m&&m[0].includes('>'+c.number+'</a>')&&m[0].includes(c.url),c.name);}});
test('Check a Video shows the same 911 line and help list as the main page, and the legal link',()=>{
  const rd=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/\r\n/g,'\n'),part=h=>{const m=h.match(/<section id="aivHelpContacts"[\s\S]*?<\/section>/);a.ok(m);return m[0].replace(/ class="(overallTesterFeedback|panel|aivFeedbackDetails)"/g,'');};
  const v=rd('../modules/check-video/page.html');a.equal(part(v),part(rd('../../index.html')));a.ok(v.includes('href="tel:911"')&&v.includes('/legal.html')&&v.includes("fetch('/help-contacts'"));});
