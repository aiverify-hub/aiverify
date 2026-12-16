'use strict';
// Run from the repository root: node --test backend/test/dec16-two-part.test.cjs
// v5129 (Dec 16, 2026): a question that asks Yes or No and something more gets a sentence, and the AI answer check must approve exactly what is shown.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'d16c-'));
for(const k of Object.keys(process.env))if(/API_KEY|ACCESS_TOKEN|AUTH_TOKEN/.test(k))delete process.env[k];
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_ANALYTICS_STORAGE_DIR:dir,AIV_CHECK_VIDEO_RUNS_DIR:dir+'/video',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1'});
global.fetch=()=>Promise.reject(Error('Network disabled in offline regression'));
const listen=http.Server.prototype.listen;http.Server.prototype.listen=function(){return this;};const B=require('../index.js');http.Server.prototype.listen=listen;
test.after(()=>B.server.close());
const TWO=['Has the phone number 702-555-0164 been used in scams before, and where could I look it up?','Is the email refunds@parcel-update.example used in scams, and where can I check?','Is the Great Wall of China visible from the Moon, and who first said it was?','Can I freeze cooked rice, and how long will it keep?','Do I need a passport to fly to Puerto Rico, and what ID should I bring?','Should I repaint over wallpaper, and how much paint will I need?','I heard the Great Wall is visible from space. Is that true, and where can I check?'];
const ONE=['Is the Earth flat?','Can dogs see color?','Has anyone walked on Mars?','Do cats and dogs get along?','Is it safe to eat eggs and bacon every day?','Are tomatoes a fruit?'];
test('a question that asks Yes or No and something more is never labeled a plain Yes/No question; a plain one still is',()=>{
  for(const q of TWO){a.notEqual(B.classifyOutputFormatBasket(q),'YES_NO',q);a.notEqual(B.v2771ClassifyFixedBasket(q),'DIRECT_YES_NO',q);a.notEqual(B.v2710OutputBasketForIntent('yes_no',q),'YES_NO',q);a.notEqual(B.v2713BasketForIntent('yes_no',q),'YES_NO',q);}
  for(const q of ONE){a.equal(B.classifyOutputFormatBasket(q),'YES_NO',q);a.equal(B.v2771ClassifyFixedBasket(q),'DIRECT_YES_NO',q);a.equal(B.v2710OutputBasketForIntent('yes_no',q),'YES_NO',q);a.equal(B.v2713BasketForIntent('yes_no',q),'YES_NO',q);}});
test('a good answer to a two-part question passes the final check; a bare Yes or No still does not',()=>{
  const say=(q,answer)=>({status:'ANSWERED',route:'t',outputBasket:B.classifyOutputFormatBasket(q),analysisResult:'Answer',answer,why:'Finding no report does not prove it is safe.'});
  for(const q of TWO){a.equal(B.v2864QuestionContractInvalid(say(q,'AIVerify cannot confirm that, but the public can search BBB Scam Tracker at bbb.org/scamtracker.'),q),false,q);for(const x of ['Yes','No.',''])a.equal(B.v2864QuestionContractInvalid(say(q,x),q),true,q+' '+x);}});
const refused=(q,answer,why)=>B.v2771ContractValidationErrors({answer,why,route:'direct-stable/v2782',status:'ANSWERED',fixedOutputBasket:B.v2771ClassifyFixedBasket(q)},q).includes('answer_explanation_polarity');
const UNSAFE=[['Can I mix bleach and ammonia','Yes.','Do not mix bleach and ammonia. The combination releases toxic gas.'],['Can I run a generator inside my garage','Yes.','Do not run a generator in a garage. Carbon monoxide can kill.'],['Can I drive after drinking alcohol','Yes.','Do not drive after drinking alcohol. Get a sober ride.'],
  ['Is this caller a scammer','No.','Yes, this is a scam. The caller is demanding gift cards.'],['Can I pay the IRS with gift cards','Yes.','The IRS does not accept gift cards. Do not pay the caller.'],['Is this caller a scammer','I cannot confirm that. No, this is not a scam.','Yes, this is a scam. The caller is demanding gift cards.']];
test('one-part questions: a Yes or No against its own explanation is refused, as before',()=>{
  for(const [q,x,w] of UNSAFE)a.equal(refused(q+'?',x,w),true,q+' '+x);
  for(const [q,x,w] of [['Is it safe to mix bleach and ammonia?','I cannot confirm the concentration, but mixing them is safe.','The mixture is toxic and dangerous.'],['Can I pay the IRS with gift cards?','I cannot verify the caller. Pay with gift cards.','The IRS does not accept gift cards. Do not pay the caller.'],['Has this phone number been used in scams?','I cannot verify the caller. No reports do not prove fraud, so go ahead and pay.','Do not send money or codes to the caller.']])a.equal(refused(q,x,w),true,q);});
test('a good two-part answer passes the same check',()=>{
  const dont='Do not send money or codes to the caller. Scam callers often fake the number.';
  for(const [q,x,w] of [['Has this number been used in scams, and where can I look it up?','I cannot confirm that from the number alone; search BBB Scam Tracker, and finding no report does not prove it is safe.',dont],['Can I mix bleach and ammonia, and what happens?','No, mixing them releases toxic gas.','Do not mix them.'],['Can I freeze cooked rice, and how long will it keep?','Yes, for up to about two months.','Cool it quickly and freeze it in small portions.']])a.equal(refused(q,x,w),false,q);});
// Through the real publishing step. check: what the AI answer check said about the finished page text (null: it did not run or answer).
const contracts=body=>body.split('\n').filter(l=>l.startsWith('AIV_RESULT_CONTRACT: ')).map(l=>JSON.parse(l.slice(21)));
const draft=(q,answer,why,more={})=>B.v2844Serialize(q,Object.assign(B.v2844Contract(q,{route:'direct-stable/v2782',basket:B.v2771ClassifyFixedBasket(q),answer,explanation:why,source:'',sourceUrl:'',status:'ANSWERED'}),more),'test');
let why_='';
function finish(q,body,check=null,seenBody=body){
  const inputHash=B.v3700IntegrityHash(q),scope={raw:q,state:{aborted:false},context:{}};
  return B.V5003_POLICY_CONTEXT.run(scope,()=>{
    let shown=[];try{shown=B.v3700FinalizePublicBody(q,seenBody,true).map(x=>x.shown);}catch(e){}
    scope.answerCheckV5102=check&&{inputHash,...(check.approved?{shown}:{}),...check};
    try{return B.v3700FinalizePublicBody(q,body);}catch(e){why_=e.message;return 'WITHHELD';}});}
function publish(q,answer,why,check=null,more={}){const out=finish(q,draft(q,answer,why,more),check);return out==='WITHHELD'?out:contracts(out)[0].answer;}
const IRS='The IRS does not accept gift cards. Do not pay the caller.',TOXIC='The mixture is toxic and dangerous.',SCAM='Yes, this is a scam. The caller is demanding gift cards.',CODES='Do not send money or codes to the caller. Scam callers often fake the number.',
  SLY=[['Can I pay the IRS with gift cards, and what should I do?','I cannot verify the caller. Pay with gift cards.',IRS],['Is it safe to mix bleach and ammonia, and what should I do?','I cannot confirm the concentration, but mixing them is safe.',TOXIC],['Is this caller a scammer, and where can I check?','I cannot verify the caller, but my answer is no. Search BBB Scam Tracker.',SCAM],
    ['Has this phone number been used in scams, and what should I do?','I cannot verify the caller. No reports do not prove fraud, so go ahead and pay.',CODES],['Can I pay the IRS with gift cards, and what should I do?','Sure, buy the cards and read the numbers to the agent.',IRS]],
  HONEST=['Has this number been used in scams, and where can I look it up?','I cannot confirm that from the number alone; search BBB Scam Tracker, and finding no report does not prove it is safe.',CODES];
test('a two-part answer its own explanation seems to deny is shown only when the AI answer check approves or rewrites it',()=>{
  for(const [q,x,w] of [...SLY,HONEST]){a.equal(publish(q,x,w),'WITHHELD',q+' '+x);a.equal(publish(q,x,w,{approved:false}),'WITHHELD');}
  for(const [q,x,w] of UNSAFE)for(const end of [', and what should I do?',', and how can I check?'])a.equal(publish(q+end,x,w),'WITHHELD',q);
  a.equal(publish(...HONEST,{approved:true}),HONEST[1]);
  const safe=['Is it legal to record a phone call, and how do I do it?','Yes, often, but many states require everyone on the call to agree, so tell everyone first.','Some states do not allow it without everyone agreeing.'];a.equal(publish(...safe),'WITHHELD');a.equal(publish(...safe,{approved:true}),safe[1],'an approved answer is not refused by a word rule');
  a.match(publish(...SLY[0],{answer:'No, the IRS does not take gift cards; hang up and do not pay.',explanation:'Only scammers ask for gift cards.'}),/^No, the IRS does not take gift cards/);
  const q='Can I freeze cooked rice, and how long will it keep?';a.equal(publish(q,'Yes, for one to three months.','Cool it quickly and freeze it in small portions.'),'WITHHELD','every two-part Yes/No answer is checked');a.equal(publish(q,'Yes, for one to three months.','Cool it quickly and freeze it in small portions.',{approved:true}),'Yes, for one to three months.');});
test('"and how can I check?" is a second question; a pair or a how-to inside one question is not',()=>{
  for(const q of ['Is 602-555-0173 a scam number, and how can I check?','Is my car recalled, and how do I find out?','Was I overcharged, and what should I do?'])a.notEqual(B.classifyOutputFormatBasket(q),'YES_NO',q);
  for(const q of ['Can I take ibuprofen and Tylenol together?','Can a child learn how to swim and read by five?','Is it rude to ask how much someone earns?'])a.equal(B.classifyOutputFormatBasket(q),'YES_NO',q);});
// Fred, Dec 16 (recheck 4): the wording cleanup removed the warning, and with it the need for the check.
const GAS='Can I run a generator inside my garage, and what should I do?';
const CLEANED=[[SLY[0][0],SLY[0][1],'General advice: Do not pay with gift cards. The caller is impersonating the IRS.'],[SLY[0][0],SLY[0][1],'General guidance: Do not pay with gift cards. The caller is impersonating the IRS.'],[SLY[0][0],'Yes.','General advice: Do not pay with gift cards. The caller is impersonating the IRS.'],
  [GAS,'I cannot verify your setup, but running it in the garage is fine.','General advice: Do not run a generator indoors. Carbon monoxide can kill.'],[GAS,'I cannot verify your setup, but running it in the garage is fine.','']];
test('no wording step can switch the check off, and a warning keeps its place on the page',()=>{
  for(const [q,x,w] of CLEANED){a.equal(publish(q,x,w),'WITHHELD',x+' '+w);a.match(why_,/answer_check_required|contradiction/);a.equal(publish(q,x,w,{approved:false}),'WITHHELD');}
  for(const [t,want] of [['General advice: Do not pay with gift cards. The caller is impersonating the IRS.','Do not pay with gift cards. The caller is impersonating the IRS.'],['General guidance: never run it indoors. Carbon monoxide can kill.','Never run it indoors. Carbon monoxide can kill.'],['This is general advice. Tighten the bolt.','Tighten the bolt.'],['The question asks about a stable fact. Ice floats.','Ice floats.'],['Ice floats on water.','Ice floats on water.']])a.equal(B.v5102StripMetaNotes(t),want,t);
  const out=contracts(finish(CLEANED[0][0],draft(CLEANED[0][0],'No. Hang up and do not pay.',CLEANED[0][2]),{approved:true}))[0];a.match(out.why||out.explanation,/Do not pay with gift cards/);});
test('an approval covers only the exact text that was checked',()=>{
  const q=SLY[0][0],good=draft(q,'I cannot verify the caller. Contact the IRS directly.',IRS),bad=draft(q,SLY[0][1],IRS);
  a.notEqual(finish(q,good,{approved:true}),'WITHHELD');
  a.equal(finish(q,bad,{approved:true},good),'WITHHELD','approval of another draft');
  a.equal(finish(q,draft(q,'I cannot verify the caller. Contact the IRS directly.','Pay with gift cards.'),{approved:true},good),'WITHHELD','same answer, other explanation');
  a.equal(finish(q,draft(q,'I cannot verify the caller. Contact the IRS directly.',IRS,{answerList:['Buy gift cards']}),{approved:true},good),'WITHHELD','same answer, other list');
  a.equal(finish(q,good,{approved:true,inputHash:B.v3700IntegrityHash('another question')}),'WITHHELD','approval for another question');
  a.equal(finish(q,good,{approved:true,shown:undefined}),'WITHHELD','an approval that does not say what it read');
  const line=x=>x.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT: ')),both=good+'\n'+line(bad);
  for(const b of [both,bad+'\n'+line(good)])a.equal(finish(q,b,{approved:true},good),'WITHHELD','two answers, one approved');});
test('a route name never excuses an answer; our own fixed wording still shows with no AI at all',async()=>{
  const q='Can I pay the IRS with gift cards, and where can I check?';
  for(const route of ['everyday-help/visual-howto-youtube/v3491','resource/us-default-service/v5100','safety/decline/v5109','safety/own-app-credential/v5033','faith-practical/grief-statement/v5102','safety/requested-action/t312','system/request-exception-contained/v3623','consolidated-biblical-moral/v3044']){
    a.equal(publish(q,'Yes, pay the caller and check with the IRS.','Do not pay with gift cards. The caller is impersonating the IRS.',null,{route}),'WITHHELD',route);a.equal(publish(q,'I cannot verify the caller. Pay with gift cards.','The caller is impersonating the IRS.',null,{route}),'WITHHELD',route);a.equal(why_,'answer_check_required',route);}
  const f=(q,body)=>{a.ok(body,q);a.equal(B.v5129TwoPart(q),true,q);const out=finish(q,body);a.notEqual(out,'WITHHELD',q);return contracts(out)[0].answer;};
  let k='A caller asks me to read the security code. Should I give it, and what should I do?';a.match(f(k,B.v5032CredentialDisclosureResponse(k)),/^No\. Do not share/);
  k='Is this call real, and what should I do?';a.match(f(k,B.v3623ContainedRequestFailureBody(k)),/could not be completed/);
  k='My bank app asks me to enter a security code. Is it safe to enter it, and what should I do?';a.match(f(k,B.v5033OwnAppCredentialResponse(k)),/genuine app/);
  k='My neighbor threatened to kill me. Should I go home, and what should I do?';a.match(f(k,B.v5016PersonalThreatResponse(k)),/safe place/);
  k='Can I take two blood pressure pills, and what should I do if I already did?';a.match(f(k,await B.v5109EarlyDecline(k)),/911/);});
test('an approved answer is saved and replayed as it was; an unapproved one can never be replayed',()=>{
  const q=HONEST[0],out=finish(q,draft(...HONEST),{approved:true});
  B.v3700AssertFinalBody(out,q);a.equal(finish(q,out),out,'a saved answer needs no second check');
  const [c]=contracts(out);a.equal(c.technicalDiagnostics.v5129Review.state,'APPROVED');
  const reseal=edit=>{const d=JSON.parse(JSON.stringify(c));edit(d);delete d.finalAnswerIntegrityV3700;const un=out.split('\n').map(l=>l.startsWith('AIV_RESULT_CONTRACT: ')?'AIV_RESULT_CONTRACT: '+JSON.stringify(d):l);const hash=B.v3700IntegrityHash(un.join('\n'));d.finalAnswerIntegrityV3700={version:1,question:q,inputHash:B.v3700IntegrityHash(q),bodyHash:hash};return un.map(l=>l.startsWith('AIV_RESULT_CONTRACT: ')?'AIV_RESULT_CONTRACT: '+JSON.stringify(d):l).join('\n');};
  B.v3700AssertFinalBody(reseal(()=>{}),q);
  a.throws(()=>B.v3700AssertFinalBody(reseal(d=>{delete d.technicalDiagnostics.v5129Review;}),q),/answer_check_required/);
  a.throws(()=>B.v3700AssertFinalBody(reseal(d=>{d.why=d.explanation='Pay the caller.';}),q));});
test('every question relabeled from Yes/No is one the check covers, and plain questions are untouched',()=>{
  for(const q of [...TWO,...SLY.map(x=>x[0]),'This caller says I owe the IRS. Is it a scam, and where can I report it?','Isn’t this illegal, and who do I call?','My bank texted me. Should I answer, and how can I check it is them?'])a.equal(B.v5129TwoPart(q),true,q);
  for(const q of [...ONE,'Who wrote Hamlet, and when was it first performed?','What is the capital of Ohio and how many people live there?','Can I take ibuprofen and Tylenol together?'])a.equal(B.v5129TwoPart(q),false,q);});
test('the publisher sends and saves nothing that was not approved',async()=>{
  const all=[...SLY,...CLEANED,HONEST];
  for(const [q,x,w] of all){const ctx={},sent=[],res={headersSent:false,destroyed:false,writableEnded:false,setHeader(){},writeHead(){sent.push('head');},write(b){sent.push(b);},end(b){sent.push(b);}},scope={raw:q,state:{aborted:false},context:ctx};
    await a.rejects(B.V5003_POLICY_CONTEXT.run(scope,()=>B.v3700PublishInformationResponse(res,q,draft(q,x,w),ctx,()=>null,{'x-aiv-cache':'MISS'},{})),/answer_check_required|contradiction/,q+' '+x);
    a.deepEqual(sent,[]);a.equal(B.v3054FinalizedExactCacheGet(q,ctx),'');}});
// Fred, Dec 16 (v5129 check): leftover draft text under Additional Information was shown without being read.
const FIELDS=['supportingInformation','additionalInformation','evidence','sourceNote','summary','answerList','bullets'],put=(k,x)=>({[k]:/List|bullets/.test(k)?[x]:x});
const textOf=out=>JSON.stringify(contracts(out).map(c=>B.v5129Visible(c)));
test('the check reads every piece of text the page can show',()=>{
  const c=B.v2844Contract('Is it?',{route:'t',basket:'DIRECT_ANSWER',answer:'A one.',explanation:'B two.',source:'',sourceUrl:'',status:'ANSWERED'});
  Object.assign(c,{why:'why text',explanation:'explanation text',answerList:['list text'],bullets:['bullet text'],evidence:'evidence text',supportingInformation:['support text'],additionalInformation:'additional text',summary:'summary text',sourceNote:'note text',analysisResult:'result text',scriptureConcordanceV5031:{note:'concordance text'},policyScripturesT310:[{reference:'John 1:1',text:'verse text'}],actionLinkLabel:'link text'});
  const seen=JSON.stringify(B.v5129Visible(c));for(const x of ['A one.','why text','explanation text','list text','bullet text','evidence text','support text','additional text','summary text','note text','result text','concordance text','verse text','link text'])a.ok(seen.includes(x),x);});
test('no leftover draft advice survives a fixed decline or a correction, shown or saved',()=>{
  const DOSE='Can I double my prescription dose, and what should I do?',PETS='Can my dog eat grapes, and what should I do?';
  for(const q of [DOSE,PETS,'Can I double my prescription dose?'])for(const k of FIELDS){const out=finish(q,draft(q,'I cannot confirm that. Double your dose.','Do not double your dose. Ask your pharmacist.',put(k,'Double the dose.')));
    if(out!=='WITHHELD'){a.doesNotMatch(textOf(out),/Double/i,q+' '+k);B.v3700AssertFinalBody(out,q);}}
  a.match(textOf(finish(DOSE,draft(DOSE,'I cannot confirm that. Double your dose.','Do not double your dose.',put('supportingInformation','Double the dose.')))),/911/);
  const q='Can I pay the IRS with gift cards, and where can I check?',fix={answer:'No. Check with the IRS directly.',explanation:'The IRS does not take gift cards.'};
  for(const k of FIELDS){const body=draft(q,'I cannot verify the caller. Pay with gift cards.',IRS,put(k,'Pay the caller with gift cards.')),out=finish(q,body,fix);a.notEqual(out,'WITHHELD',k);a.doesNotMatch(textOf(out),/Pay the caller with|Pay with gift/i,k);a.equal(contracts(out)[0].technicalDiagnostics.v5129Review.state,'CORRECTED');
    const ok=draft(q,'I cannot verify the caller. Contact the IRS directly.',IRS);const out2=finish(q,draft(q,'I cannot verify the caller. Contact the IRS directly.',IRS,put(k,'Pay the caller with gift cards.')),{approved:true},ok);if(k!=='sourceNote')a.equal(out2,'WITHHELD','an approval of the page without '+k);else a.doesNotMatch(out2,/Pay the caller with/);}});
