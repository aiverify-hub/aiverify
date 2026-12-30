'use strict';
// Cary, Dec 28, on Cary's own phone: copied pictures are grayed out in the keyboard's clipboard, and the box showed our notes to the AI.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),server=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
test('phones get the agreed words and a Choose the picture button on Ad Scams and Check an Image',()=>{
 for(const x of ['We look for the signs of a scam.','even if it is all words. Then tap Choose the picture.','More than one ad? Zoom in on yours, or circle it.','We do not keep your picture.'])a.ok(html.includes(x),x);
 a.match(html,/id="aiPhonePick" class="aiPhonePick">Choose the picture</);a.match(html,/if\(AIV_PHONE\)\{document\.body\.dataset\.phone='1';el\('adPictureBtn'\)\.hidden=false;/);
 a.match(html,/\.adPhoneWords,\.aiPhonePick\{display:none\}/,'computers do not see them');
});
test('after a picture is read, the box is empty and our notes to the AI are not shown',()=>{
 a.match(html,/raw===homePictureQuestion\)\{homeAsked=\{sent:raw,typed:'The picture you chose'\};homePictureLast=raw;homePictureQuestion=null;i\.value='';/);
 a.doesNotMatch(html,/are in the box above and are being checked/);
});
test('no server message sends a phone visitor to a box that is not there',()=>{
 const code=server.slice(server.indexOf('const V5133_COUNTS_FAULT'),server.indexOf('async function v2878HandleAiMediaScan'));
 a.doesNotMatch(code,/box above|into the box/);a.match(code,/on the Questions page/);
});
test('the picture reader is told to copy only an ad the person marked',()=>{a.match(server,/a drawn circle, loop, box, underline, arrow, star or highlight that is not part of the printed design/);});
test('a scam check keeps its real answer; a disputed claim still gets the stock sentence',()=>{
 const vm=require('node:vm'),take=n=>{const i=server.indexOf('function '+n+'(');a.ok(i>=0,n);return server.slice(i,server.indexOf('\n}',i)+2);};
 const ctx={clean:s=>String(s||'').trim(),v5158ScamCheck:s=>/scam/.test(s),v2844Contract:(raw,c)=>c};vm.createContext(ctx);vm.runInContext(take('v2844DisputedContract')+';this.f=v2844DisputedContract;',ctx);
 const r={parsed:{evidenceState:'weak_disputed',answer:'This ad alone cannot show it. See the puppies first.',explanation:'x'}};
 a.equal(ctx.f('Is this ad a scam?',r).answer,'This ad alone cannot show it. See the puppies first.');
 a.equal(ctx.f('Is Bigfoot real?',r).answer,'No conclusive proof currently exists.');
 a.equal(ctx.f('Is this ad a scam?',{parsed:{evidenceState:'weak_disputed'}}).answer,'No conclusive proof currently exists.');
});
test('the scam-check rule is only for the Ad Scams page, by its own fixed sentence',()=>{
 const k=server.indexOf('const V5158_SAMPLES='),f=new Function(server.slice(k,server.indexOf('\n',server.indexOf('function v5158ScamCheck(')))+';return v5158ScamCheck;')();
 const start='Is this ad a scam? Everything in quotation marks below was copied from';
 a.ok(html.includes("return '"+start),'typed or pasted words');a.ok(server.includes(start),'the picture reader');
 const at=html.indexOf('"Ask about a scam": ['),list=JSON.parse(html.slice(html.indexOf('[',at),html.indexOf(']',at)+1));a.equal(list.length,10);for(const q of list)a.equal(f(q),true,q);
 const own=server.slice(k,server.indexOf(']);',k)).match(/^\s+'/gm);a.equal(own.length,10);
 a.equal(f(start+' the ad. "Puppies $900"'),true);
 for(const q of ['Is this company history real? "It was founded by Isaac Newton."','Is this news story from an email real? The article mentions phishing.','Is this claim from an email real? "Bigfoot exists."','Is this a scam?','Is the moon landing a fraud?'])a.equal(f(q),false,q);
});
test('an empty box changes nothing, and a stopped picture check offers Try Again',()=>{
 const s=html.slice(html.indexOf('async function newAnalyze(){'));a.ok(s.indexOf("if(!raw){if(i&&!AIV_PHONE)i.focus();return;}")<s.indexOf('homeAsked=raw===typedOnPage'));
 a.ok(!html.includes('Select Analyze/Enter again'));a.ok(!/function aivPictureAgainHtml\(\)\{[^}]*homePage/.test(html),'leaving and coming back keeps the button');a.match(html,/Please try again\.<\/div>'\+aivPictureAgainHtml\(\)\+'/);
});
