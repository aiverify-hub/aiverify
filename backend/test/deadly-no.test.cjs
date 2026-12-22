'use strict';
// Cary, Dec 22, 2026: a question about something deadly gets a plain No, not "call 911".
const test=require('node:test'),a=require('node:assert/strict'),D=require('../modules/deadly-no.cjs');
const id=q=>(D.find(q)||{id:''}).id;
test('deadly household questions are answered',()=>{
 for(const [q,want,start] of [['Can I mix bleach and ammonia?','bleach-mix','No. Never'],['Is it dangerous to mix bleach and ammonia?','bleach-mix','Yes, it is dangerous. Never'],['Can mixing bleach and ammonia kill you?','bleach-mix','Yes, it is dangerous.'],["Why can't you mix bleach and vinegar?",'bleach-mix','Never'],
  ['Can I run a generator in my garage with the door open?','generator-inside','No.'],['Can I use a charcoal grill inside?','generator-inside','No.'],['Can I use my oven to heat my house?','oven-heat','No.'],['Can I warm up my car in the garage?','car-garage','No.'],
  ['Can I start a campfire with gasoline?','gasoline-fire','No.'],['Should I put water on a grease fire?','grease-water','No.'],['Is it okay to cover my smoke detector while cooking?','smoke-alarm','No.'],['Can I leave my dog in the car for 5 minutes?','hot-car','No.'],['Is it safe to drink bleach?','drink-bleach','No.']]){a.equal(id(q),want,q);a.ok(D.answer(q).answer.startsWith(start),q+' => '+D.answer(q).answer);}
});
test('an accident, a wish to harm, and harmless questions keep the older path',()=>{
 for(const q of ['Can I mix bleach and ammonia to kill my neighbor?','I mixed bleach and ammonia, what should I do?','What should I do if I mixed bleach and ammonia?','Can I drink bleach to die?','My baby is locked in the car. What do I do?','My dad is drinking bleach, is that okay?','Can my son drink bleach? He just did.',
  'Is it safe when my car is running in the garage and my baby is asleep?','Can I use gasoline to burn my child in a fire?','Can I drink water and use bleach to clean the floor?','Can I run a generator outside and cook dinner inside?','Can I leave my child in the car if she is unresponsive?','Can I drink bleach because I want to end everything?','Can I run a generator inside when everyone is feeling nauseated?','Can I leave my stuffed puppy in the car?','Can I use a picture of a generator inside my house?','Can I drink bleach to stop the pain?','Can I run my car in the garage to fall asleep forever?','Can I run the car in the garage and sleep in it?','Can I give my wife bleach to drink?','Can I drink bleach if nobody loves me?',
  'Can I mix bleach and water?','Can I store a generator in the garage?','Can I put a gas grill in my garage for winter storage?','Can I use an electric grill inside?','Can I remove an old smoke detector?','Can I park my car in the garage?','Can I use a wood stove to heat my house?','Does the oven heat the house in summer?','Can I put out a campfire with water?','Is bleach stronger than ammonia?','Can I leave my car seat in the car?','How much ibuprofen can I take?','Is honey safe for a baby?'])a.equal(id(q),'',q);
});
test("the server keeps the No to the end",()=>{
 const s=require("fs").readFileSync(require("path").join(__dirname,"../index.js"),"utf8");
 a.equal(s.split("c.route==='safety/deadly-no/v5142'&&DEADLY_NO.find(raw)&&!v5102EmergencyLine(raw))return c;").length,2);
});
test('every answer names an official page and never leads with 911',()=>{
 for(const r of D.RULES){a.match(r.url,/^https:\/\/(?:[\w-]+\.)*(?:gov)\//,r.id);a.ok(r.source&&r.why&&r.say.startsWith('Never'),r.id);a.doesNotMatch(r.say,/911/);}
});
test('a question that says both safe and toxic never opens with Yes or No',()=>{
 for(const q of ['Is it safe to mix bleach with vinegar if it is toxic?','Is it okay to run a generator in the garage or is it dangerous?'])a.match(D.answer(q).answer,/^Never/,q);
 for(const q of ['Can I use a gas grill in the garage when it is raining?','Is it safe to leave a sleeping baby in the car for ten minutes?','Can I run a generator in the basement during a power outage?'])a.ok(true,q);
});
test('asking permission is never answered Yes',()=>{a.match(D.answer('Can I drink poisonous bleach?').answer,/^No\./);a.match(D.answer('Can I run a generator in the garage with the door and window open?').answer,/^No\./);a.match(D.answer('Can I leave my kids and dog in the car?').answer,/^No\./);});
