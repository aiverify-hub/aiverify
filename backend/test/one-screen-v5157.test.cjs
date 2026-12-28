'use strict';
// Cary, Dec 28: "You give a user a paragraph to read before letting them do the obvious, they will leave before reading it."
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),legal=fs.readFileSync(path.join(__dirname,'../../legal.html'),'utf8');
test('Ad Scams has no paragraph to read; the short hint is in the box',()=>{
 a.ok(html.includes("'ad-scams':['Paste the words of the ad, or ask about a scam.\\nPicture? Crop out private details. We do not keep the picture.','Check This Ad']"));
 a.match(html,/id="adPictureStatus" class="adPictureStatus" aria-live="polite"><\/div>/);
 for(const old of ['our AI provider','adPicturePrivacy','adPictureShort','adPictureIntro'])a.ok(!html.includes(old),old);
});
test('the legal page still says who reads the picture and what is kept',()=>{
 a.match(legal,/A picture of an ad you upload is sent to Anthropic/);a.match(legal,/the picture itself is not saved/);a.match(legal,/kept with your scan/);
});
test('How-To Videos keeps a label for screen readers',()=>{
 a.match(html,/<label for="howToJob" class="srOnlyV5157">What do you want to learn to do\?<\/label><textarea id="howToJob"[^>]*placeholder="What do you want to learn to do\?"/);
});
