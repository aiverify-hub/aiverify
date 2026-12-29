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
 a.match(html,/raw===homePictureQuestion\)\{homeAsked=\{sent:raw,typed:'The picture you chose'\};homePictureQuestion=null;i\.value='';/);
 a.doesNotMatch(html,/are in the box above and are being checked/);
});
test('no server message sends a phone visitor to a box that is not there',()=>{
 const code=server.slice(server.indexOf('const V5133_COUNTS_FAULT'),server.indexOf('async function v2878HandleAiMediaScan'));
 a.doesNotMatch(code,/box above|into the box/);a.match(code,/on the Questions page/);
});
test('the picture reader is told to copy only an ad the person marked',()=>{a.match(server,/a drawn circle, loop, box, underline, arrow, star or highlight that is not part of the printed design/);});
