'use strict';
// Cary, Dec 28: "You give a user a paragraph to read before letting them do the obvious, they will leave before reading it."
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),legal=fs.readFileSync(path.join(__dirname,'../../legal.html'),'utf8');
test('Ad Scams has no paragraph to read; the short hint is in the box',()=>{
 a.ok(html.includes("'ad-scams':['We look for the signs of a scam.\\nTake a screenshot of the ad, then paste it here.\\nWe do not keep your picture.','Check This Ad']"));
 a.match(html,/id="adPictureStatus" class="adPictureStatus" aria-live="polite"><\/div>/);
 for(const old of ['our AI provider','adPicturePrivacy','adPictureShort','adPictureIntro'])a.ok(!html.includes(old),old);
});
test('the legal page still says who reads the picture and what is kept',()=>{
 a.match(legal,/A picture of an ad you upload is sent to Anthropic/);a.match(legal,/the picture itself is not saved/);a.match(legal,/kept with your scan/);
});
test('How-To Videos keeps a label for screen readers',()=>{
 a.match(html,/<label for="howToJob" class="srOnlyV5157">What do you want to learn to do\?<\/label><textarea id="howToJob"[^>]*placeholder="What do you want to learn to do\?"/);
});
// Cary, Dec 28: "Shouldn't we give them an input window to paste ss" and "How about we give an option button to view ss instructions."
const cut=(x,y)=>{const i=html.indexOf(x);a.ok(i>=0,x);return html.slice(i,html.indexOf(y,i));};
test('a copied picture is found, words are left as words, and old browsers still paste words',async()=>{
 const vm=require('node:vm'),ctx={Array,Error,navigator:{}};vm.createContext(ctx);vm.runInContext(cut('  function aivPictureIn(','  function aivTakePasted(')+';this.pic=aivPictureIn;this.clip=aivReadClip;',ctx);
 const png={type:'image/png'};a.equal(ctx.pic({files:[{type:'application/pdf'},png]}),png);a.equal(ctx.pic({files:[]}),null);a.equal(ctx.pic(null),null);
 const item=o=>({types:Object.keys(o),getType:async t=>o[t]});
 ctx.navigator.clipboard={read:async()=>[item({'text/plain':{text:async()=>'alt'},'image/png':png})]};a.equal((await ctx.clip()).file,png);
 ctx.navigator.clipboard={read:async()=>[item({'text/plain':{text:async()=>'You won'}})]};let r=await ctx.clip();a.equal(r.file,null);a.equal(r.text,'You won');
 ctx.navigator.clipboard={readText:async()=>'old'};r=await ctx.clip();a.equal(r.file,null);a.equal(r.text,'old');
 ctx.navigator={};await a.rejects(ctx.clip());
});
test('Check an Image has a paste box, and a pasted picture stands in for the file until it is replaced',()=>{
 a.match(html,/<button type="button" id="aiPasteBox"/);a.match(html,/if\(aivSampleTruth\)return aivSampleTruth\.file;\s*if\(aivPasted\)return aivPasted;/);
 a.match(html,/function aivClearSamplePicture\(\)\{aivSampleTruth=null;aivSetPasted\(null\);/);
});
test('screenshot steps show only when asked for, on both pages, and always offer Choose the picture',()=>{
 a.equal(html.match(/class="shotHelpBtn">How do I take a screenshot\?/g).length,2);
 const code=cut('  const SHOT_STEPS=[','  function homeBoxControls(){');for(const x of ['iPhone','Android phone','Computer','Power and Volume Down','side button and Volume Up',"'Choose the picture'"])a.ok(code.includes(x),x);
});
test('Check a Video: no paragraph above the box, and the version is under the page',()=>{
 const v=fs.readFileSync(path.join(__dirname,'../modules/check-video/page.html'),'utf8');a.doesNotMatch(v,/introMain/);a.ok(v.indexOf('id="verLine"')>v.indexOf('class="legalFoot"'));
});
test('a paste that arrives late is dropped after typing, Clear, a new page, a new file or a new sign-in',()=>{
 const vm=require('node:vm'),make=()=>{const ctx={window:{},homePage:'ad-scams',activeTesterSession:{id:1}};vm.createContext(ctx);vm.runInContext(cut('  function aivPasteTicket(','  function homeBoxControls(){')+';this.ticket=aivPasteTicket;',ctx);return ctx;};
 let c=make(),box={value:''},ok=c.ticket(box);a.equal(ok(),true);box.value='typed';a.equal(ok(),false);
 c=make();ok=c.ticket(null);c.homePage='questions';a.equal(ok(),false);
 c=make();ok=c.ticket(null);c.activeTesterSession={id:2};a.equal(ok(),false);
 c=make();c.activeTesterSession=null;ok=c.ticket(null);c.activeTesterSession={id:1};a.equal(ok(),true,'first guest sign-in is not a change');
 c=make();ok=c.ticket(null);const second=c.ticket(null);a.equal(ok(),false);a.equal(second(),true);
 for(const f of ['aivEndPictureRead','aivInvalidateMediaRequest'])a.match(html,new RegExp('function '+f+'\\(\\)\\{\\s*window\\.aivPasteTurn='));
 a.match(html,/document\.addEventListener\('input',function\(\)\{window\.aivPasteTurn=/);
 a.match(cut('  function homeRoute(){','homeLoadScan(homePage)'),/aivEndPictureRead\(\);/);a.match(html,/stillCurrent=function\(\)\{return homePage==='ad-scams'&&/);
});
