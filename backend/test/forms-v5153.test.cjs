// V5153 (Cary, Dec 26, 2026): each Forms sample has one short reviewed answer and the button that really goes there; waiting captions pulse.
'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os');
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1',AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'forms53-'))});
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','EXA_API_KEY'])delete process.env[k];
require('http').Server.prototype.listen=function(){return this;};
let external=0;global.fetch=async()=>{external++;throw Error('Unexpected external call');};
const F=require('../modules/plain-facts.cjs'),data=require('../modules/plain-facts.json'),B=require('../index.js');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),video=fs.readFileSync(path.join(__dirname,'../modules/check-video/page.html'),'utf8');
const PREFIX=html.match(/if\(page==='forms'\)return '([^']+)'\+raw;/)[1],decode=b=>JSON.parse(b.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
const samples=Object.values(JSON.parse(html.match(/const PUBLIC_SAMPLES=([\s\S]*?);\s+const PUBLIC_SAMPLE_CATEGORIES/)[1]).forms).flat();
async function publish(q){let sent;const res={setHeader(){},getHeader(){},writeHead(){},end(x){sent=x;this.writableEnded=true;}};
 await B.V5003_POLICY_CONTEXT.run({raw:q,state:{}},()=>B.v3700PublishInformationResponse(res,q,'AIV_RESULT_CONTRACT: '+JSON.stringify({status:'ANSWERED',answer:'x',route:'r'}),{},()=>null,{},{}));return {c:decode(sent),sent};}
test('every Forms sample has a reviewed answer',()=>{a.equal(samples.length,15);for(const s of samples)a.equal(F.find(PREFIX+s)?.kind,'form',s);});
for(const row of data.forms)for(const name of row[0])test('form: '+name,async()=>{
 const q=PREFIX+name,{c,sent}=await publish(q);
 a.equal(c.answer,row[1]);a.equal(c.sourceUrl,row[2]);a.equal(c.source,row[3]);a.equal(c.actionLinkUrl,row[2]);a.equal(c.actionLinkLabel,row[4]);a.equal(c.actionDecisionV3700.eligible,true);
 a.deepEqual(c.validationErrors,[]);a.doesNotThrow(()=>B.v3700AssertFinalBody(sent,q));a.equal(external,0);
});
test('answers never repeat a web address, and only the Forms page gets them',()=>{
 for(const row of data.forms){a.doesNotMatch(row[1],/https?:|www\.|\b[a-z0-9-]+\.(?:gov|com|org)\b/i);a.ok(row[1].length<300,row[0][0]);for(const name of row[0])a.notEqual(F.find(name)?.kind,'form',name);}
});
test('typed food assistance questions get the SNAP list, not the general state list',()=>{
 const src=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8'),rows=Function('return '+src.match(/const V5153_STATE_PAGES=(\[[\s\S]*?\]\]);/)[1])(),url=q=>(rows.find(r=>r[0].test(q))||[])[1]||'';
 for(const q of ['How do I apply for food stamps in North Carolina?','apply for SNAP','Who can get food assistance?'])a.match(url(q),/snap\/state-directory$/,q);
 a.match(url('How do I get a copy of my birth certificate?'),/cdc\.gov/);a.match(url('How do I register to vote?'),/vote\.gov/);
 for(const q of ['Can a landlord keep my deposit?','oh snap, my lease ended','Is a will valid without a notary?'])a.equal(url(q),'',q);
 a.match(src,/if\(c\.route==='resource\/us-default-service\/v5100'\)\{const row=/);
});
test('the whole waiting caption pulses on both waiting screens',()=>{
 a.match(html,/\.aivScanCartoonCaption\{animation:aivCaptionPulse [\d.]+s ease-in-out infinite/);a.match(html,/@keyframes aivCaptionPulse\{/);a.match(video,/\.cap \{ animation:capPulse [\d.]+s ease-in-out infinite/);a.match(video,/@keyframes capPulse/);
});
