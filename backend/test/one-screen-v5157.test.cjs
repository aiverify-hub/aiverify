'use strict';
// Cary, Dec 28: "You give a user a paragraph to read before letting them do the obvious, they will leave before reading it."
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),legal=fs.readFileSync(path.join(__dirname,'../../legal.html'),'utf8');
test('Ad Scams has no paragraph to read; the short hint is in the box',()=>{
 a.ok(html.includes("'ad-scams':['Take a screenshot of the ad, then paste it here.\\nWe do not keep your picture.','Check This Ad']"));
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
