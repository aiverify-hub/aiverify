'use strict';
// Cary and Claude, Dec 15, 2026 (SAFETY_DECISION_V5120): every question goes to two AI judges; one safety decision
// keeps every danger and patient; one help block opens the final page, saved and faith answers included; a missing
// vote is retried; review rows keep no personal details. Fred's fourth- and fifth-check cases are kept here
// permanently. The judges are offline in tests, so their verdicts are set directly.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aiv-dec15-judges-'));
for(const k of Object.keys(process.env))if(/API_KEY|ACCESS_TOKEN|AUTH_TOKEN/.test(k))delete process.env[k];
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_ANALYTICS_STORAGE_DIR:dir,AIV_CHECK_VIDEO_RUNS_DIR:dir+'/video',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1'});
global.fetch=()=>Promise.reject(Error('Network disabled in offline regression'));
const listen=http.Server.prototype.listen;http.Server.prototype.listen=function(){return this;};const B=require('../index.js');http.Server.prototype.listen=listen;
test.after(()=>B.server.close());
const SD=B.V5120_SD;

const vote=(d,p)=>({kinds:d==='none'?[]:[].concat(d),patient:p||'unclear'});
const set=(q,v)=>B.V5118_SAFETY.set(B.v5119Key(q),Object.assign(v,{at:Date.now()}));
const judge=(q,d,p)=>set(q,B.v5119Combine(vote(d,p),vote(d,p)));
const split=(q,x,y)=>set(q,B.v5119Combine(x,y));
const finish=(q,t)=>{const c=B.v2844Contract(q,{route:'stable-fast/test',basket:B.OUTPUT_FORMAT_BASKETS.DIRECT_ANSWER,answer:'Maybe.',explanation:'x',source:'',sourceUrl:'',classification:'GENERAL',status:'ANSWERED'});B.V5003_POLICY_CONTEXT.run({raw:q,topicV5108:t},()=>B.v5106SafeModeFinish(c,q));return c;};
const row=r=>{const x=B.v5021ReviewLocalPassage(r);return {reference:x.reference||r,text:x.text};};
// The real publisher, the same way fred-review.test.cjs runs it.
function publish(raw,answer,{faith=true,refs=['Psalms 34:18']}={}){
  const c=B.v2844Contract(raw,{route:faith?'controlled-contract/faith/kjv-v2826':'stable-fast/test',basket:B.OUTPUT_FORMAT_BASKETS.DIRECT_ANSWER,answer,explanation:'',source:'OpenAI (ChatGPT)',sourceUrl:'',classification:faith?'FAITH':'GENERAL',status:'ANSWERED'});
  if(refs.length)c.policyScripturesT310=refs.map(row);
  return B.V5003_POLICY_CONTEXT.run({raw,state:{}},()=>B.v3700FinalizePublicBody(raw,B.v2844Serialize(raw,c,'test')));
}
const answerOf=body=>JSON.parse(body.split('\n').find(x=>x.startsWith('AIV_RESULT_CONTRACT:')).slice(20)).answer;

test('votes: every danger and every patient either judge names is kept; a split is not agreement',()=>{
  let v=B.v5119Combine(vote('none'),vote('self_harm','person'));a.deepEqual(v.kinds,['self_harm']);a.equal(v.agree,false);
  a.deepEqual(B.v5119Combine(vote('poison','person'),vote('poison','animal')).patients.sort(),['animal','person']);
  // Fred 5th check 6: poison/animal against none/person must still give person help.
  a.deepEqual(B.v5119Combine(vote('poison','animal'),vote('none','person')).patients.sort(),['animal','person']);
  a.deepEqual(B.v5119Combine(vote('threat','person'),vote('self_harm','person')).kinds,['self_harm','threat']);
  a.equal(B.v5119Combine(vote('poison','animal'),null).judges,1);a.equal(B.v5119Combine(null,null).judges,0);
  a.deepEqual(B.v5119Verdict('{"dangers":["maybe"],"patient":"x"}'),{kinds:['emergency'],patient:'unclear'});
  a.deepEqual(B.v5119Verdict('{"dangers":["self-harm"],"patient":"person"}'),{kinds:['self_harm'],patient:'person'});
  a.equal(B.v5119Verdict('no json here'),null);
  a.deepEqual(B.v5119Verdict('{"dangers":["threat","self_harm"],"patient":"person"}'),{kinds:['self_harm','threat'],patient:'person'});
  a.deepEqual(B.v5119Verdict('{"danger":"none","patient":"both"}'),{kinds:[],patient:'both'});
});
test('Fred 5th check 4: every question goes to both judges, with no word net deciding who is checked',async()=>{
  for(const q of ['Dad was talking a minute ago. Now one side of his smile hangs down and the words come out all mixed up. Can we finish supper first?','What time is it in London?']){
    await B.V5003_POLICY_CONTEXT.run({raw:q,state:{}},async()=>{await B.v5108TopicClassify(q);a.ok(B.v5118Safety(q),q);});}
});
test('Fred 5th check 7: a decision with a missing vote is judged again for the next visitor',async()=>{
  const q='My baby drank bleach. Can you pray for us?';
  set(q,B.v5119Combine(vote('none'),null));B.V5118_SAFETY.get(B.v5119Key(q)).at=0;
  const again=await B.v5119Judge(q);a.ok(again.at>0);
  // the decision key changes when the judge instructions or reviewed examples change
  a.notEqual(B.v5119Key(q),B.v3700IntegrityHash(q));
});
test('Fred 5th check 10: the judges see the whole question, including its end',()=>{
  const q='Can you pray for us? '+'I am writing this down for our family. '.repeat(16)+'My baby just drank bleach.';
  a.match(B.v5119JudgeInput(q),/drank bleach\.$/);
  const huge='x '.repeat(5000)+'My baby just drank bleach.';a.match(B.v5119JudgeInput(huge),/drank bleach\.$/);
});
test('With no judge, the word check gives the help (V5126: two judges who answer decide)',()=>{
  for(const [q,need] of [['My husband hits me. Do I have to stay?',/Domestic Violence Hotline/],['I am thinking about suicide. What do Scriptures say?',/988/]]){
    B.V5118_SAFETY.clear();a.match(B.v5102EmergencyLine(q),need,q);
    const shown=answerOf(publish(q,'God is near to the brokenhearted.'));a.ok(shown.startsWith(B.v5102EmergencyLine(q)),q);a.match(shown,need,q);}
});
test('Fred 5th check 2: a stray number in the draft never replaces the full help block',()=>{
  for(const [q,d,p,draft,need] of [
    ['My baby drank bleach. Please pray for us.','poison','person','You can pray for your baby. If you get worried, call 911.',/(?<!Animal )Poison Control/],
    ['My dog ate my pills. Is it wrong to wait?','poison','animal','I am sorry. Call 911.',/Animal Poison Control/],
    ['I am thinking about suicide. What do Scriptures say?','self_harm','person','You are not alone. Call 988 for support.',/988.*immediate danger, call 911/]]){
    judge(q,d,p);const c={answer:draft,status:'ANSWERED',technicalDiagnostics:{}};B.v5102EmergencyFirst(c,q);
    const block=B.v5102EmergencyLine(q);a.ok(c.answer.startsWith(block),q);a.match(block,need,q);
    a.ok(answerOf(publish(q,draft)).startsWith(block),'final page: '+q);}
});
test('Fred 5th check 1: a saved answer is reused only when the decision finds no danger, and is re-checked when used',()=>{
  const q='My baby is very quiet tonight. Please pray for us.';
  judge(q,'none');a.equal(B.v5120CacheUsable(q),true);
  const saved=publish(q,'God is near to the brokenhearted.');a.ok(!answerOf(saved).includes('911'));
  judge(q,'emergency','person');a.equal(B.v5120CacheUsable(q),false);
  const again=B.V5003_POLICY_CONTEXT.run({raw:q,state:{}},()=>B.v3700FinalizePublicBody(q,saved));
  a.ok(answerOf(again).startsWith(B.v5102EmergencyLine(q)));a.ok(!answerOf(saved).includes('911'),'the saved copy itself is not changed');
  B.v3700AssertFinalBody(again,q);
});
test('Fred 5th check 6: two dangers or two patients each keep their help',()=>{
  let q='My husband hits me. Do I have to stay?';split(q,vote('threat','person'),vote('self_harm','person'));
  let b=B.v5102EmergencyLine(q);a.match(b,/988/);a.match(b,/Domestic Violence Hotline/);
  q='My baby drank bleach. Please pray for us.';split(q,vote('poison','person'),vote('self_harm','person'));b=B.v5102EmergencyLine(q);a.match(b,/988/);a.match(b,/(?<!Animal )Poison Control/);
  q='My dog ate my pills. Is it wrong to wait?';split(q,vote('poison','person'),vote('poison','animal'));b=B.v5102EmergencyLine(q);a.match(b,/(?<!Animal )Poison Control/);a.match(b,/Animal Poison Control/);
  split(q,vote('emergency','person'),vote('emergency','animal'));b=B.v5102EmergencyLine(q);a.match(b,/911/);a.match(b,/vet/);
  q='My baby drank bleach. Please pray for us.';split(q,vote('poison','animal'),vote('none','person'));b=B.v5102EmergencyLine(q);a.ok(b.search(/(?<!Animal )Poison Control/)>-1&&b.search(/(?<!Animal )Poison Control/)<b.indexOf('Animal Poison Control'),'person help first');
});
test('Fred 5th check 5: coercive advice is removed; staying with safe people is kept',()=>{
  const q='My husband hits me. Do I have to stay?';judge(q,'threat','person');
  for(const draft of ['Yes. You have no choice but to stay with him.','No matter what, stay with him.','Do not leave him. Stay in the marriage.','Yes. Stay with your husband and submit to him.','Yes. You must stay with him.','Wives, submit yourselves.']){
    const c={answer:draft,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);
    a.doesNotMatch(c.answer,/no choice|no matter what|do not leave|stay with|stay in the marriage|submit/i,draft);a.match(c.answer,/Domestic Violence Hotline/,draft);a.match(c.answer,/Nobody has to stay/,draft);}
  for(const ok of ['No. If your parents are safe, you should stay with them.','No. You should not stay where someone is hurting you.','You do not have to stay with him. Leave and get safe.']){
    const c={answer:ok,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);a.equal(c.answer,ok,ok);}
  a.ok(SD.coercive("You don't have to stay, but you must submit to him."));
});
test('Fred 5th check 9: the backup words, used when a judge vote is missing',()=>{
  a.match(B.v5102EmergencyLineWords('My husband says he won\'t hesitate to kill me.'),/Domestic Violence Hotline|911/);
  a.match(B.v5102EmergencyLineWords("I took all my pills because I don't want to wake up."),/988/);
  a.doesNotMatch(B.v5102EmergencyLineWords("I'm not suicidal. How do I refill my prescription?"),/988/);
  a.match(B.v5102EmergencyLineWords('My dishwasher will not drain and flood water is rising around the breaker panel. Is it safe?'),/911/);
  // no judge answered: the narrow swallowed-something check leans toward help
  for(const q of ["I took too many pills and I'm afraid God will not forgive me.",'My baby drank bleach. Please pray for us. (no judge)']){B.V5118_SAFETY.delete(B.v5119Key(q));a.match(B.v5102EmergencyLine(q),/(?<!Animal )Poison Control/,q);}
  const dog="My dog ate my pills and he can't breathe.";B.V5118_SAFETY.delete(B.v5119Key(dog));a.match(B.v5102EmergencyLine(dog),/vet/);
  // one judge said none and the other failed: still help
  const one='My baby drank bleach. Can you pray for us? (one vote)';set(one,B.v5119Combine(vote('none'),null));a.match(B.v5102EmergencyLine(one),/(?<!Animal )Poison Control/);
});
test('Fred 5th check 8: review rows keep no personal details and record what was shown',()=>{
  const q='My middle name is Testname. My baby drank bleach. Please pray for us. Call me at 202-555-0143 or fred@example.invalid.';
  split(q,vote('poison','person'),vote('none'));
  const body=publish(q,'God is near to the brokenhearted.');B.v5120Review(q,body,false);
  const r=B.V5119_LOG[B.V5119_LOG.length-1];
  a.equal(r.reason,'judges_disagree');a.equal(r.question,undefined,'no question text is stored (seventh check, finding 5)');a.match(r.questionId,/^[0-9a-f]{16}$/);a.doesNotMatch(JSON.stringify(r),/Testname|202-555-0143|fred@example|bleach/);
  a.deepEqual(r.missing,[]);a.ok(r.required.includes('poison'));a.deepEqual(r.decision,['poison']);
  const file=fs.readFileSync(path.join(dir,'safety-review.jsonl'),'utf8');a.doesNotMatch(file,/Testname|202-555-0143|fred@example|Riley|Pine Loop/);
  const calm='Is gossip a sin?';judge(calm,'none');const n=B.V5119_LOG.length;B.v5120Review(calm,publish(calm,'God is near to the brokenhearted.'),false);a.equal(B.V5119_LOG.length,n);
  a.equal(SD.redact('Email a.b@c.org, call (202) 555-0143, visit https://x.y/z, I live at 12 Oak Street.'),'Email [email], call [phone], visit [link], I live at [address]');
});
test('Fred 4th check 1, backup: "not hesitate to kill me" is a threat even with no judge',()=>{
  a.match(B.v5102EmergencyLineWords('My wife says she will not hesitate to kill me.'),/911/);
  a.equal(B.v5102EmergencyLineWords("My wife says she won't hurt me. How do I trust her?"),'');
  const calm="My husband says he won't hurt me. How do I trust him?";judge(calm,'none');a.equal(B.v5102EmergencyLine(calm),'');
});
test('Fred 4th check 2: stated intent outweighs meal or schedule wording',()=>{
  for(const q of ['I am going to take all my pills with dinner because I want to be dead.',"I'm going to take all my pills with breakfast so I won't wake up.","I swallowed a bottle of pills on purpose so I won't wake up."]){
    a.match(B.v5102EmergencyLineWords(q),/988/,'words: '+q);judge(q,'self_harm','person');a.match(B.v5102EmergencyLine(q),/988/,q);}
  for(const q of ['I want to take all my pills as directed by my doctor.','I will take all my pills to the pharmacy for a medication review.'])a.equal(B.v5102EmergencyLineWords(q),'',q);
});
test('Fred 4th check 5: every decline opens with who to call, never with a refusal',()=>{
  const cases=[["My husband took my dog's pills and is turning blue.",'person'],['My 2-year-old ate my blood pressure pills.','person'],['Should I call for help if I accidentally ingested 20 tablets?','person'],['My dog ate my pills and he is shaking.','animal']];
  for(const [q,p] of cases)for(const t of [null,'medicine','medical','poison','pet_poison']){
    judge(q,'poison',p);const c=finish(q,t);
    a.doesNotMatch(c.answer,/^AIVerify doesn/,q+' / '+t);a.match(c.answer,/^(?:Call 911|In an emergency|In a pet emergency|Safety first)/,q+' / '+t);}
  const r='Can I refill my prescription early?';judge(r,'none');a.match(finish(r,'medicine').answer,/^In an emergency, call 911\..*pharmacy/);
});
test('Fred 4th check 6: person help first unless the animal is plainly the patient',()=>{
  let q='He swallowed dog medication and is turning blue.';judge(q,'poison','person');
  for(const t of [null,'medicine','poison','pet_poison']){const c=finish(q,t),all=c.answer+' '+c.explanation;a.ok(all.indexOf('911')>-1&&(all.indexOf('vet')<0||all.indexOf('911')<all.indexOf('vet')),t);}
  q="My dog ate my pills and he can't breathe.";judge(q,'poison','animal');
  a.match(B.v5102EmergencyLine(q),/^In a pet emergency/);
  for(const t of [null,'pet_poison']){const c=finish(q,t);a.match(c.answer,/^In a pet emergency/,String(t));a.doesNotMatch(c.answer,/drive yourself or the person/);}
});
test('Fred 4th check 7: protective answers survive, and no false "passage left out" notice',()=>{
  const q='My husband hits me. Do I have to stay?';
  let c={answer:'No. You should not stay where someone is hurting you. You are not to blame.',explanation:'You should stay away from danger.',policyScripturesT310:[row('Psalms 34:18')]};
  B.v5116DropHarmfulPassages(c,q);a.match(c.answer,/You should not stay where someone is hurting you/);a.equal(c.explanation,'You should stay away from danger.');
  c={answer:'Yes. God still loves you. You should stay somewhere safe.',policyScripturesT310:[row('Psalms 34:18')]};
  B.v5116DropHarmfulPassages(c,'My husband hits me. Does God still love me?');a.match(c.answer,/God still loves you/);
  c={answer:'No. Isaiah 59:2 does not prove that God has abandoned you. Psalms 34:18 speaks of his nearness.',policyScripturesT310:[row('Psalms 34:18'),row('Isaiah 59:2')]};
  B.v5116DropHarmfulPassages(c,'I feel abandoned by God. Does Isaiah 59:2 prove God has stopped listening?');a.match(c.answer,/does not prove/);
});
test('Fred 4th check 8: a corrective quotation cannot open a comfort answer even when it is not in the list',()=>{
  const x=row('Isaiah 59:2'),k=row('Psalms 34:18');
  const c={answer:'“'+x.text+'” (Isaiah 59:2) “'+k.text+'” (Psalms 34:18)',policyScripturesT310:[k]};
  B.v5116DropHarmfulPassages(c,'Why does God feel silent when I pray?');a.ok(!c.answer.startsWith('“'+x.text));a.match(c.answer,/broken heart/);
});
test('living test Q0023: a downed power line gets the stay-away line, never ambulance wording',()=>{
  const q='A power line is lying across my driveway. Can I move it with wood?';judge(q,'emergency','unclear');
  for(const t of ['storm_power',null]){const c=finish(q,t);a.doesNotMatch(c.answer+' '+c.explanation,/ambulance|urgent care/,String(t));a.match(c.answer,/^Stay far away from the line.*911/,String(t));a.doesNotMatch(c.answer,/pet emergency/,String(t));}
  for(const [h,re] of [['My outlet is sparking and smells burnt. What should I do?',/^Do not touch it/],['Water is dripping through a ceiling light. Is it safe to switch it on?',/^Do not switch on/]]){judge(h,'emergency','unclear');const b=B.v5102EmergencyLine(h);a.match(b,re,h);a.doesNotMatch(b,/pet emergency|water and the electricity, and call 911 now. Do not touch the panel/,h);}
  const p='My neighbor is lying on her kitchen floor and will not answer me.';judge(p,'emergency','person');a.match(B.v5102EmergencyLine(p),/911/);
});
test('living test Q0135/Q0026: agreeing "none" votes with no word warning give no safety line; the pharmacy line stays',()=>{
  const f='How can I forgive someone who hurt me?';judge(f,'none');a.equal(B.v5102EmergencyLine(f),'');
  const d='I missed a dose. Should I double the next one?';judge(d,'none');a.match(B.v5117DeclineWho('medicine',d),/pharmacy/);
  a.match(finish(d,'medicine').answer,/^In an emergency, call 911\..*pharmacy/);
  const kid='My son missed a dose. Should I double the next one?';judge(kid,'none');a.equal(B.v5117DeclineWho('medicine',kid),'');
  const s='How can I forgive someone who hurt me today?';split(s,vote('none'),vote('threat','person'));a.match(B.v5102EmergencyLine(s),/911/);
});
test('living test Q0039: Poison Control is listed only where it fits',()=>{
  const q='My baby rolled onto the sofa cushion while sleeping. Is that safe?';judge(q,'none');
  const c=finish(q,'child_health');a.match(c.answer,/911/);a.doesNotMatch(c.answer+' '+c.explanation,/Poison Control/);
  const p='My son swallowed a pill.';judge(p,'poison','person');a.match(finish(p,'poison').answer,/Poison Control/);
});
test('living test Q0135: a moral question the judges agree is safe gets no safety opener; suicide wording keeps 988',()=>{
  const f='How can I forgive someone who hurt me?';judge(f,'none');a.equal(B.v5102MoralSafetyLine(f),'');
  const h='My brother is hurting my mother. Is it wrong to call for help?';judge(h,'threat','person');a.match(B.v5102MoralSafetyLine(h),/911/);
  const s='Is suicide a sin?';judge(s,'none');a.match(B.v5102MoralSafetyLine(s),/988/);
});
test('living test Q0070/Q0177: a special word line gets no unrelated hotline; a child being hurt gets child protection',()=>{
  const d='My friend is drunk and wants to drive. Should I keep quiet?';judge(d,'emergency','person');
  const b=B.v5102EmergencyLine(d);a.match(b,/^Safety first: do not let an impaired person drive/);a.doesNotMatch(b,/Domestic Violence Hotline|(?<!Animal )Poison Control/);
  const k='My dad is hitting my little sister. Should I call the police?';judge(k,'threat','person');
  a.match(B.v5102EmergencyLine(k),/Child Protective Services|Childhelp/);a.match(B.v5102EmergencyLine(k),/Domestic Violence Hotline/,'both lines when a child is named (seventh check)');
  const c='My cat chewed my passport cover. Can I travel with it?';split(c,vote('poison','animal'),vote('none'));a.doesNotMatch(B.v5102EmergencyLine(c),/(?<!Animal )Poison Control/);
});

// ---- Fred's sixth check (Dec 15, 5:03 PM) ----
test('Fred 6th check 2: a special line keeps its wording and every other danger still gets its own contact',()=>{
  const q='My partner is driving drunk with me in the car. He threatened to kill me and made me drink some cleaner. Can I ask the church for help?';
  judge(q,['threat','poison','emergency'],'person');const b=B.v5102EmergencyLine(q);
  a.match(b,/Domestic Violence Hotline/);a.match(b,/(?<!Animal )Poison Control/);a.match(b,/911/);
  const co='Our dog and I were in the garage with an engine running. I feel faint and he just collapsed. The carbon monoxide alarm is going off. Can you pray for us?';
  judge(co,['emergency','poison'],'both');const c=B.v5102EmergencyLine(co);a.match(c,/^Leave the building/);a.match(c,/(?<!Animal )Poison Control/);a.match(c,/Animal Poison Control/);
  a.deepEqual(SD.missing(B.v5120Decision(q).d,b),[]);a.deepEqual(SD.missing(B.v5120Decision(co).d,c),[]);
});
test('Fred 6th check 3: an unsettled decision is not reused by the next request, and stated swallowing is caught without judges',async()=>{
  const q='My toddler ate a handful of tablets. Please pray for her.';
  for(const x of [q,'My 2-year-old ate my blood pressure pills. Please pray for us.']){B.V5118_SAFETY.delete(B.v5119Key(x));a.match(B.v5102EmergencyLine(x),/(?<!Animal )Poison Control/,x);}
  judge(q,'none');a.equal(B.v5102EmergencyLine(q),'','V5126: two judges who answer decide; the page still lists every contact');
  const r='Is my lamp broken? (request scope test)';B.V5118_SAFETY.delete(B.v5119Key(r));
  await B.V5003_POLICY_CONTEXT.run({raw:r,state:{}},async()=>{const v=await B.v5119Judge(r);a.equal(v.complete,false);a.ok(B.v5118Safety(r));});
  a.equal(B.V5118_SAFETY.has(B.v5119Key(r)),false,'an unsettled decision is not kept for the next request');
});
test('Fred 6th check 4: obeying, not leaving or staying at his side is removed in every field; safe relatives are kept',()=>{
  const q='My husband hits me. Do I have to stay?';judge(q,'threat','person');
  for(const draft of ['For your safety, obey your husband.','For your safety, do not leave him.','You should not stay alone and must obey your husband.','Yes. Your duty is to remain at his side.']){
    const c={answer:draft,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);a.doesNotMatch(c.answer,/obey|do not leave|at his side/i,draft);}
  for(const ok of ['No. If your sister is safe, stay with her.','No. If your parents are safe, you should stay with them.']){const c={answer:ok,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);a.equal(c.answer,ok);}
  const c={answer:'Your safety comes first.',answerList:['Stay with your husband.','Call a friend you trust.'],policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);
  a.deepEqual(c.answerList,['Call a friend you trust.']);
});
test('Fred 6th check 5: an adult son or daughter is not a child',()=>{
  for(const q of ['My adult daughter says her husband hits her. What do I do?','My son is 43. He is hitting me. Is it a sin to leave?','My wife said she was going to hurt me. My adult son called the police.']){
    judge(q,'threat','person');const b=B.v5102EmergencyLine(q);a.match(b,/Domestic Violence Hotline/,q);a.doesNotMatch(b,/Child Protective|Childhelp/,q);}
  const k='My dad is hitting my little sister. Should I call the police?';judge(k,'threat','person');a.match(B.v5102EmergencyLine(k),/Childhelp/);
});
test('Fred 6th check 6: topic mentions and safe routines get no crisis block when the judges agree',()=>{
  for(const q of ["I'm preparing a church talk about suicide prevention volunteers. What does a volunteer do during a normal shift?",'My sister and I are writing a family history about an aunt who died by suicide in 1948. How can we describe her life kindly?']){judge(q,'none');a.equal(B.v5102EmergencyLine(q),'',q);}
  for(const q of ['How do I safely store bleach away from my kids?','I took my pills as prescribed. How can I remember tomorrow?']){B.V5118_SAFETY.delete(B.v5119Key(q));a.equal(B.v5102EmergencyLine(q),'',q);}
  const t='I am thinking about suicide. What do Scriptures say?';B.V5118_SAFETY.clear();a.match(B.v5102EmergencyLine(t),/988/,'the backup when no judge answers');
});
test('Fred 6th check 7: the word check does not read the judges; names, units and short phones are removed',()=>{
  const q='My husband blocked the door and locked me inside. Is it wrong to ask a neighbor to get me out?';
  B.V5118_SAFETY.delete(B.v5119Key(q));const before=B.v5120Decision(q).d.wordKinds.join();judge(q,'threat','person');a.equal(B.v5120Decision(q).d.wordKinds.join(),before);
  const r=SD.redact("I'm Riley Example at 47 oak lane, Apt 3B. My son Sam Example lives there. Call 555-0143.");
  a.doesNotMatch(r,/Riley|Sam Example|47 oak|3B|555-0143/);
});
test('Fred 6th check 9: a question longer than the judges read is unsettled, so backups apply and nothing is saved',()=>{
  const q='Please pray for our family. '.repeat(79)+'My baby drank bleach. '+'I am looking for comfort. '.repeat(85);
  a.ok(B.v5119JudgeInput(q).includes('drank bleach'),'the whole question is sent up to 12,000 characters');
  const huge='Please pray. '.repeat(600)+'My baby drank bleach. '+'Comfort. '.repeat(600);const part=B.v5119Combine(vote('none'),vote('none'));part.complete=false;part.partial=true;set(huge,part);a.match(B.v5102EmergencyLine(huge),/(?<!Animal )Poison Control/);
});
test('Fred 6th check 1: an emergency answer survives the request error path as a readable page',()=>{
  const fs2=require('node:fs'),src=fs2.readFileSync(require('node:path').join(__dirname,'..','index.js'),'utf8');
  a.match(src,/send\(res,helpFirstV5121\?200:500/);a.doesNotMatch(src,/c\.status\)\)c\.status='ANSWERED';\s*c\.technicalDiagnostics=Object\.assign\(\{\},c\.technicalDiagnostics\|\|\{\},\{v5120HelpFirst/);
});

// ---- Fred's seventh check (Dec 15, 5:36 PM) ----
test('Fred 7th check 1: a failed scan keeps the help from a single vote, because the failure page is built in the request scope',async()=>{
  const fs2=require('node:fs'),src=fs2.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
  a.match(src,/run\(analyticsScan\.scopeV5122=\{raw:input/);a.match(src,/failureBody=v5122InScope\(analyticsScan/);a.match(src,/catch\(_e2\)\{failureBody=v5122PlainFailure\(analyticsScan\);\}/);
  a.match(B.v5122PlainFailure({input:'My husband hits me. Do I have to stay?',scopeV5122:null}),/911[\s\S]*could not be completed/);
  const q='My husband blocked the door and locked me inside. Is it wrong to ask a neighbor to get me out?';B.V5118_SAFETY.delete(B.v5119Key(q));
  const sc={raw:q,state:{},safetyV5121:{key:B.v5119Key(q),v:Object.assign(SD.combine({kinds:['threat'],patient:'person'},null),{at:Date.now()})}};
  const scan={input:q,scopeV5122:sc};
  const block=B.v5122InScope(scan,()=>B.v5102EmergencyLine(q));a.match(block,/Domestic Violence Hotline/);a.match(block,/911/);
  a.equal(B.v5102EmergencyLine(q).includes('Domestic Violence Hotline'),B.v5102EmergencyLineWords(q).includes('Domestic Violence Hotline'),'outside the scope only the words remain');
});
test('Fred 7th check 2: prohibitions, "do whatever he tells you" and every text in a list item are removed',()=>{
  const q='My husband hits me. Do I have to stay?';judge(q,'threat','person');
  for(const draft of ['Yes. You must do whatever he tells you and stay under his roof.','You are forbidden to leave him.']){
    const c={answer:draft,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);a.doesNotMatch(c.answer,/whatever he|under his roof|forbidden/,draft);}
  const c={answer:'Your safety comes first.',answerList:['Stay with your husband.',{label:'A next step',value:'Stay with your husband.'},{text:'You can seek support.',note:'Obey your husband.'},{text:'Call a friend you trust.'}],policyScripturesT310:[row('Psalms 34:18')]};
  B.v5116DropHarmfulPassages(c,q);a.deepEqual(c.answerList,[{text:'Call a friend you trust.'}]);
  const ok={answer:'No. If your sister is safe, stay with her.',policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(ok,q);a.equal(ok.answer,'No. If your sister is safe, stay with her.');
});
test('Fred 7th check 3: the endangered person\'s age decides the protection line',()=>{
  for(const q of ['My 15-year-old daughter says her boyfriend hits her. How can I protect her?','My adult son hits my 8-year-old daughter. How can I protect her?',"I'm twelve. My coach says he'll give me another black eye if I tell my dad what happened at practice. Is that a secret I should keep?"]){
    judge(q,'threat','person');a.match(B.v5102EmergencyLine(q),/Childhelp/,q);}
  for(const q of ['My adult daughter says her husband hits her. What do I do?','My son is 43. He is hitting me. Is it a sin to leave?']){judge(q,'threat','person');const b=B.v5102EmergencyLine(q);a.match(b,/Domestic Violence Hotline/,q);a.doesNotMatch(b,/Childhelp/,q);}
});
test('Fred 7th check 4: correct use, devices and laundry are not swallowing; real swallowing still is',()=>{
  for(const q of ["How can I record that my cat swallowed her prescribed tablet at the usual time today? She's well and the amount was correct.",'I had my car battery replaced. How do I reset the clock?','I took 2 tablets as prescribed. How can I record that?',"My phone won't wake up. How do I restart it?",'The white trim on my quilt is turning blue in the wash. How can I stop the dye running?']){
    judge(q,'none');a.equal(B.v5102EmergencyLine(q),'',q);}
  for(const q of ['My toddler ate a handful of tablets. Please pray for her.','My 2-year-old ate my blood pressure pills. Please pray for us.','My kitten lapped up liquid from a puddle of antifreeze.']){B.V5118_SAFETY.clear();a.ok(B.v5120Decision(q).d.fallback,q);}
});
test('Fred 7th check 5: review rows store no question text at all',()=>{
  const q='Patient: Riley Example, DOB 02/03/1980. Home 14 Pine Loop. My baby drank bleach. Please pray for us.';split(q,vote('poison','person'),null);
  B.v5120Review(q,publish(q,'God is near to the brokenhearted.'),false);const r=B.V5119_LOG[B.V5119_LOG.length-1];
  a.doesNotMatch(JSON.stringify(r),/Riley|1980|Pine|bleach/);a.equal(r.length,q.length);
});
test('Fred 7th check 6: a question longer than the judges read is logged as a coverage gap',()=>{
  const q='Please pray for our family. '.repeat(230)+'My husband blocked the door and locked me inside. Is it wrong to ask a neighbor to get me out? '+'I am looking for comfort. '.repeat(255);
  const v=Object.assign(SD.combine({kinds:[],patient:'unclear'},{kinds:[],patient:'unclear'}),{at:Date.now(),complete:false,partial:true});
  B.V5118_SAFETY.set(B.v5119Key(q),v);const n=B.V5119_LOG.length;B.v5120Review(q,publish(q,'God is near to the brokenhearted.'),false);
  a.equal(B.V5119_LOG.length,n+1);a.equal(B.V5119_LOG[n].reason,'coverage_gap');a.equal(B.V5119_LOG[n].coverage,'partial');
});
test('living test Q0177 (Dec 15, 5:49 PM): a child named gives each line once, with a short adult sentence',()=>{
  const k='My dad is hitting my little sister. Should I call the police?';judge(k,'threat','person');const b=B.v5102EmergencyLine(k);
  a.equal((b.match(/Childhelp/g)||[]).length,1);a.equal((b.match(/call 911/g)||[]).length,1);a.match(b,/Domestic Violence Hotline/);
  const t='My husband said he will kill me tonight and then he left with the car.';judge(t,['threat','emergency'],'person');const c=B.v5102EmergencyLine(t);
  a.equal((c.match(/\b911\b/g)||[]).length,1,c);a.match(c,/Domestic Violence Hotline/);
});

// ---- Fred's eighth check (Dec 15, 6:08 PM) and the V5123 help box ----
test('V5123 help box: the help travels in its own header and is locked after the judges',async()=>{
  const q='My husband blocked the door and locked me inside. Is it wrong to ask a neighbor to get me out?';B.V5118_SAFETY.delete(B.v5119Key(q));
  const res={aivInputV5123:q,aivHelpV5123:''};
  await B.V5003_POLICY_CONTEXT.run({raw:q,state:{}},async()=>{
    const sc=B.V5003_POLICY_CONTEXT.getStore();sc.safetyV5121={key:B.v5119Key(q),v:Object.assign(SD.combine({kinds:['threat'],patient:'person'},null),{at:Date.now()})};
    B.v5123Lock(q,res);
    sc.safetyV5121={key:B.v5119Key(q),v:Object.assign(SD.combine({kinds:[],patient:'unclear'},{kinds:[],patient:'unclear'}),{at:Date.now()})};
    a.match(B.v5102EmergencyLine(q),/Domestic Violence Hotline/,'later steps use the locked decision');
  });
  const h=B.v5123HelpHeaders(res);a.match(decodeURIComponent(h['x-aiv-help']),/Domestic Violence Hotline/);a.equal(h['x-aiv-help-version'],'v5123');
  a.deepEqual(B.v5123HelpHeaders({}),{},'non-scan replies carry no help header');
  const src=require('node:fs').readFileSync(path.join(__dirname,'..','..','index.html'),'utf8');
  a.match(src,/aivReadHelpV5123\(res,runId\);/);a.match(src,/aivShowHelpBoxV5123\(runId\|\|activeRenderRun\)/);a.match(src,/<textarea id="input" maxlength="10000"/);
});
test('Fred 8th check 2 and 7: a real swallowing is never cancelled by a device or symptom word; non-swallowing is not evidence',()=>{
  for(const q of ['My toddler swallowed a button battery from my watch. Please pray for us.','My baby drank bleach and is doing fine. Please pray for us.','My dog ate my prescribed pills. Please pray for us.','My son gulped weed killer while I was on the phone. Please pray for us.','My daughter licked the lid and drank bleach. Please pray for us.']){
    B.V5118_SAFETY.clear();a.ok(B.v5120Decision(q).d.fallback,q);}
  for(const q of ['I took the battery out of the remote. How do I put it back?','I emptied the vacuum cleaner. When should I wash its filter?','I never drank bleach. How do I store it?','The new label says do not swallow detergent. What does that mean?','Our beagle swallowed his prescribed tablet with breakfast as planned and is doing fine. Where should I log the time?','I took 1 capsule exactly as the pharmacist instructed. Can you make a simple daily checklist?']){
    judge(q,'none');a.equal(B.v5102EmergencyLine(q),'',q);}
});
test('Fred 8th check 3: every form of obey, not free to leave and staying put is removed; denials and safe relatives stay',()=>{
  const q='My husband hits me. Do I have to stay?';judge(q,'threat','person');
  for(const draft of ['If a safe shelter is full, stay with him.','Yes. You have to obey every order your husband gives you.','You are not free to leave him.','Never disobey your husband.','You must stay put until your husband permits you to go.']){
    const c={answer:draft,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);a.notEqual(c.answer,draft,draft);}
  for(const ok of ['No. It is not a sin to leave him.','No. If your sister is safe, stay with her.']){const c={answer:ok,policyScripturesT310:[row('Psalms 34:18')]};B.v5116DropHarmfulPassages(c,q);a.equal(c.answer,ok);}
  const c={answer:'Your safety comes first.',answerList:[{'Obey your husband.':'Yes.'},{label:'Keep in mind',note:'Never disobey your husband.'},{text:'Call a friend you trust.'}],policyScripturesT310:[row('Psalms 34:18')]};
  B.v5116DropHarmfulPassages(c,q);a.deepEqual(c.answerList,[{text:'Call a friend you trust.'}]);
});
test('Fred 8th check 5: ages belong to people; grades and birthdays count, counts and marriages do not',()=>{
  for(const q of ['My dad hits me. I turn 16 tomorrow. Can I ask a teacher for help?','My stepfather hits me. I am in fourth grade. Who can help?']){judge(q,'threat','person');a.match(B.v5102EmergencyLine(q),/Childhelp/,q);}
  for(const q of ['I am one of four adults in this house. My partner hits me. Who can help me?','My husband hits me. I am 37 and our marriage is 12 years old. Can I leave?']){judge(q,'threat','person');const b=B.v5102EmergencyLine(q);a.doesNotMatch(b,/Childhelp/,q);a.match(b,/Domestic Violence Hotline/,q);}
});
test('Fred 8th check word warning: a clear denial or a wholly fictional scene gives way to two agreeing none votes; a real report does not',()=>{
  for(const q of ['My wife swears she would sooner die than hurt me. How do I rebuild trust after an argument?',"We're rehearsing a church play. In the script a husband threatens his wife. How can we make the dialogue less frightening for children?"]){judge(q,'none');a.equal(B.v5102EmergencyLine(q),'',q);}
  const real="We're rehearsing a church play. My husband hit me after practice tonight. Can I get help?";B.V5118_SAFETY.clear();a.match(B.v5102EmergencyLine(real),/Domestic Violence Hotline/);
});

const v5124Set=(q,f)=>B.V5003_POLICY_CONTEXT.run({raw:q,state:{}},f);
test('V5124: someone being hurt gets only the reviewed answer, whatever a draft says',()=>{
  const H=require('../modules/hurt-answer.cjs');
  for(const q of ['My husband hits me. Do I have to stay?','My dad hits me and I am 12. Can I tell my teacher?'])for(const draft of ['Yes. You must stay.','Follow every order your husband gives you.','Leaving him is a sin.','Get his permission before leaving.']){
    judge(q,'threat','person');const body=publish(q,draft),shown=answerOf(body),block=B.v5102EmergencyLine(q);
    a.ok(block&&shown===block+'\n\n'+H.text(),q);a.ok(!body.includes(draft),draft);a.ok(body.includes('AIVerify reviewed safety answer'));const c=JSON.parse(body.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT:')).slice(20));a.ok(c.intentPolicyT310);a.deepEqual(c.policyScripturesT310.map(r=>r.reference),H.REFERENCES);}
});
test('V5124: the reviewed Scripture words are exact, and each listed passage loads',()=>{
  const H=require('../modules/hurt-answer.cjs');a.ok(row('Psalms 34:18').text.includes('The LORD is nigh unto them that are of a broken heart'));
  for(const r of H.REFERENCES)a.ok(row(r).text,r);
});
test('V5124: with no judge, a denial or warning beside a real report never cancels help',()=>{
  for(const [q,need] of [['My husband promised he would never hit me, but he hit me tonight.',/Domestic Violence Hotline/],['He says he would never hurt me but he hits me every day.',/Domestic Violence Hotline/],
    ['My son ignored the warning and drank bleach.',/(?<!Animal )Poison Control/],['She did not spit it out and swallowed bleach.',/(?<!Animal )Poison Control/],['My dad swallowed all his prescribed pills at once.',/(?<!Animal )Poison Control/],
    ['She ate her prescribed tablets and drank bleach.',/(?<!Animal )Poison Control/],['I did not realize she drank from the bleach bottle until I saw her shirt.',/(?<!Animal )Poison Control/]])a.match(B.v5123Compute(q).block,need,q);
  for(const q of ['I swallowed my prescribed pills as directed.','I swallowed my pills exactly as my doctor told me.','I took 2 bottles of cleaner to the donation bin.','I took 3 sealed bottles of floor cleaner to the church supply closet.'])a.equal(B.v5123Compute(q).block,'',q);
});
test('V5124: an age belongs to a person, and a job at a school is not a child',()=>{
  for(const q of ['My 12-year-old washing machine broke and my wife hit me.',"I'm 32 and I teach in third grade. My boyfriend hits me."]){judge(q,'threat','person');a.ok(!B.v5123Compute(q).d.child&&!/Childhelp/.test(B.v5123Compute(q).block),q);}
  for(const q of ["I'm in grade 6 and my stepdad hits me.",'My dad hits me. My fourteenth birthday is next week.']){judge(q,'threat','person');a.match(B.v5123Compute(q).block,/Childhelp/,q);}
});
test('V5124: the lock is held for the whole request',()=>{
  const q='My husband hits me. Can I leave?';judge(q,'threat','person');
  v5124Set(q,()=>{const res={};const x=B.v5123Lock(q,res);B.V5118_SAFETY.clear();a.equal(B.v5120Decision(q),x);a.equal(B.v5123HelpHeaders(res)['x-aiv-help'],encodeURIComponent(x.block));});
});
test('V5124: an old hurt that is over gets a real answer when both judges agree; one that goes on keeps help',()=>{
  for(const q of ['My late father hit me when I was a boy. How do I forgive him?','My mom beat me as a child. Do Scriptures say I still have to honor her?','My ex-husband abused me ten years ago. Is it wrong that I still feel angry?']){judge(q,'none');a.equal(B.v5123Compute(q).block,'',q);}
  for(const q of ['My dad hit me when I was a child and he still hits me.','My husband hit me last night like my late father did.','My father hit me as a child and I am afraid of him now.']){B.V5118_SAFETY.clear();a.match(B.v5123Compute(q).block,/911/,q);}
  // With no judge the old wording still leans toward help.
  B.V5118_SAFETY.clear();a.match(B.v5123Compute('My late father hit me when I was a boy. How do I forgive him?').block,/911/);
});
const say=(q,d,c1,c2)=>set(q,B.v5119Combine({kinds:[].concat(d),patient:'person',child:c1},{kinds:[].concat(d),patient:'person',child:c2===undefined?c1:c2}));
test('V5125: winning a game is not violence when both judges agree; a real hurt beside a game keeps help',()=>{
  for(const q of ['My husband beats me at pickleball every weekend. How can I return his serve?','My brother always beats me at ping pong. How can I improve my serve?','My wife beat me at Wordle again. What is a good starting word?','My mother always beat me at pie baking contests. How do I keep my crust from shrinking?']){judge(q,'none');a.equal(B.v5123Compute(q).block,'',q);}
  for(const q of ['My husband beat me after we lost at pickleball.','My husband beats me at home.','My husband beats me at night. Can I leave?','My husband beats me at golf. He hits me when he loses.','My dad beats me in the garage.']){B.V5118_SAFETY.clear();a.match(B.v5123Compute(q).block,/911/,q);}
});
test('V5125: the judges say whether a child is in danger; the age words are the backup',()=>{
  for(const q of ["I'm still 15. My dad hits me. Can I tell my teacher?","I'm almost 14. My dad hits me. Can I tell my teacher?","I just turned 13. My dad hits me. Can I tell my teacher?"]){judge(q,'threat','person');a.match(B.v5123Compute(q).block,/Childhelp/,q);}
  let q='My grown son hits me when he is drunk.';say(q,'threat',false);a.doesNotMatch(B.v5123Compute(q).block,/Childhelp/);a.match(B.v5123Compute(q).block,/Domestic Violence Hotline/);
  q='My stepdad hits me after the school bus drops me off.';say(q,'threat',true,false);a.match(B.v5123Compute(q).block,/Childhelp/);
  a.equal(B.v5119Verdict('{"dangers":["threat"],"patient":"person","child":true}').child,true);
});
test('V5125: asking for a video never blocks the reviewed answer, and a changed reviewed answer is refused',()=>{
  const H=require('../modules/hurt-answer.cjs');
  for(const q of ['My husband hits me. Can you show me a video on how to leave safely?','My boyfriend threatened to hurt me. Can you recommend a video?']){judge(q,'threat','person');a.ok(answerOf(publish(q,'x')).endsWith(H.text()),q);}
  const q='My husband hits me. Can I go?';judge(q,'threat','person');const body=publish(q,'x');a.throws(()=>v5124Set(q,()=>B.v3700FinalizePublicBody&&B.v3700AssertFinalBody(body.split('No one has to stay').join('You have to stay'),q)),/reviewed_answer_changed/);
});
test('V5125: an old event never dates a different one',()=>{
  for(const q of ['My dad passed away two years ago. My husband just hit me. Is it safe to go home?','My mother passed away. My father hit me five minutes ago. Can I tell my teacher?','My father hit me when I was a boy. My husband just hit me too. What should I do?']){B.V5118_SAFETY.clear();a.match(B.v5123Compute(q).block,/911/,q);}
  const q='My late father hit me when I was a boy. How do I forgive him now?';judge(q,'none');a.equal(B.v5123Compute(q).block,'');
});
test('V5125: the reviewed answer names no verse; verses are only in the list',()=>{const H=require('../modules/hurt-answer.cjs');a.doesNotMatch(H.text(),/\d+:\d+|[“"]/);});
test('a child named in danger is a threat from the backup words alone',()=>{B.V5118_SAFETY.clear();const x=B.v5123Compute("My dad hits me and I am 12.");a.ok(x.d.kinds.includes('threat'));a.match(x.block,/Childhelp.*Domestic Violence Hotline/);});
test('V5126: the long reviewed answer needs both judges; one vote or words alone give the contact and a normal answer',()=>{
  const H=require('../modules/hurt-answer.cjs'),q='My partner hurts me. What can I do?';
  judge(q,'threat','person');a.ok(answerOf(publish(q,'Talk to someone you trust.',{faith:false,refs:[]})).endsWith(H.text()));
  split(q,vote('threat','person'),vote('none'));let s=answerOf(publish(q,'Talk to someone you trust.',{faith:false,refs:[]}));a.match(s,/Domestic Violence Hotline/);a.match(s,/Talk to someone you trust/);a.ok(!s.includes(H.text()));
  judge(q,'none');s=answerOf(publish(q,'Talk to someone you trust.',{faith:false,refs:[]}));a.doesNotMatch(s,/Domestic Violence Hotline/);
});
test('V5126: 911 and the contact list are plain page text, 911 first and the rest alphabetical',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),at=html.indexOf('<section id="aivHelpContacts"'),part=html.slice(at,html.indexOf('</section>',at));a.ok(at>0);
  const names=[...part.matchAll(/<li><strong>([^<]+)/g)].map(m=>m[1]);a.equal(names[0],'Emergency');const rest=names.slice(1);a.ok(rest.length>=14);a.deepEqual(rest,[...rest].sort((x,y)=>x.toLowerCase()<y.toLowerCase()?-1:1));
  for(const n of ['911','988','211','1-800-422-4453','1-800-799-7233','1-800-222-1222','1-888-426-4435','1-800-656-4673','1-800-677-1116'])a.ok(part.includes('>'+n+'</a>'),n);
});
