'use strict';
// Fred's six findings on v5134 (Dec 21): late replies, visitor mode, refused saves, worse second drafts, word questions, waiting picture reads.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8'),html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8').replace(/\r/g,'');
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1',AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'fred34-'))});
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'])delete process.env[k];
const http=require('node:http'),listen=http.Server.prototype.listen;http.Server.prototype.listen=function(){return this;};
let webFails=false,replies=[],calls=[],reader=null;const m={exports:{}};
const B=vm.compileFunction(source+'\nopenaiApiRequestJson=stubAi;v5133ReadAdPicture=stubRead;return {server,picture:v5133AdQuestion,last:v5134ScamSentence,dynamic:v3579SharedDynamicFactResponse,live:openAILiveSourceEvaluation,show:renderOpenAILiveSourceResult,make:v2665ContractText,shared:openAIStableQuestionEvaluation,plain:v2864PlainQuestionAttempt,recover:v2864RecoverOrdinaryQuestion,parse:v3279ContractFromBody,asks:v5134AsksScamVerdict,depends:v5102DependsNotVerdict,empty:v5134EmptyScamAnswer,supplied:v5134SuppliedScamCheck,speak:v5134SpeakScamAnswer,number:v2861NumericQuestion,prep:v3700FinalizePublicBody,review:ANALYTICS_REVIEW_V2889};',['module','exports','require','__filename','__dirname','stubAi','stubRead'],{filename:file})(m,m.exports,require('node:module').createRequire(file),file,path.dirname(file),
  async p=>{calls.push(p);if(webFails&&p.tools)return {ok:false};if(webFails&&!/Return plain text in exactly this form/.test(p.input))return {ok:false};const t=replies.shift();if(t&&t.text)return {ok:true,json:{output_text:t.text,output:[{type:'message',content:[{type:'output_text',text:t.text,annotations:[{type:'url_citation',url:'https://example.org/alert',title:'Breeder fraud alert'}]}]}]}};if(t&&t.answer)return {ok:true,json:{output_text:JSON.stringify(t),output:[]}};return t?{ok:true,json:{output_text:'ANSWER: '+t+'\nEXPLANATION: The ad asks for a gift card before the item can be seen.\nSOURCE: x',output:[]}}:{ok:false};},(...x)=>reader(...x));
const {request}=require('./route-harness.cjs');
test.after(()=>{B.server.close();http.Server.prototype.listen=listen;});
// ---- the page's own code, with a store and a reply we can hold back
function page(ours='1'){
  const store={},session={},box=v=>({getItem:k=>k in v?v[k]:null,setItem:(k,x)=>{v[k]=String(x);},removeItem:k=>{delete v[k];}});store.aiv_ours_device=ours;
  const nodes={betaReviewToken:{value:'typed-token'},aivOursStatus:{textContent:''}},held=[];let sess='s1';
  const c={localStorage:box(store),sessionStorage:box(session),el:id=>nodes[id]||(nodes[id]={}),document:{getElementById:id=>nodes[id]||null},Date,JSON,String,Promise,BACKEND_BASE_URL:'',T494_VIEW:'scans',T494_LOAD:0,T494_EXPORT:{},AIV_REVIEW_WAIT:null,
    aivReviewStopWaiting(){},aivSessionHeaders:()=>({}),aivStoredSessionToken:()=>sess,aivClearStoredSession(){sess='';},aivPrivateAdminPage:()=>true,aivShowSignIn(){},aivAuthNode:id=>nodes[id]||null,aivLoadBetaReview:async()=>{},confirm:()=>true,
    fetch:(u,o)=>new Promise(r=>held.push({u,o,go:(status,d)=>r({ok:status===200,status,json:async()=>d})}))};
  const take=(from,to)=>{const i=html.indexOf(from),j=html.indexOf(to,i);a.ok(i>0&&j>i,from);return html.slice(i,j);};
  vm.createContext(c);vm.runInContext([take("  const AIV_OURS_KEY=",'  function aivShowOursDevice'),take('  function aivCloseReview(){','  function aivHandleUnauthorized'),take('  function aivReviewAdminToken(){','  function aivReviewSetMessage'),take('  async function aivSaveSimpleReviewed(','  // V5128: marks only')].join('\n'),c);
  return {c,store,session,nodes,held,pass:()=>store.aiv_scan_review_pass};
}
const good={ok:true,pass:'new-pass',expiresAt:new Date(Date.now()+864e5).toISOString()},save=p=>{p.store.aiv_scan_review_pass=JSON.stringify(good);};
test('a normal reply is remembered',async()=>{const p=page(),w=p.c.aivRememberThisComputer();p.held[0].go(200,good);await w;a.ok(p.pass());});
test('a late reply cannot bring the pass back after the mark is taken off, even if it is put on again',async()=>{
  for(const back of [false,true]){const p=page(),w=p.c.aivRememberThisComputer();p.c.aivSetOursDevice(false);if(back)p.c.aivSetOursDevice(true);p.held[0].go(200,good);await w;a.equal(p.pass(),undefined);}
});
test('a late reply cannot bring the pass back after Sign Out, and the typed token is gone',async()=>{
  const p=page();save(p);p.nodes.betaReviewToken.value='';a.equal(p.c.aivReviewPass(),'new-pass');delete p.store.aiv_scan_review_pass;p.nodes.betaReviewToken.value='typed-token';p.session.aiv_beta_review_token='typed-token';
  const w=p.c.aivRememberThisComputer(),loads=p.c.T494_LOAD,out=p.c.aivSignOut();
  a.equal(p.nodes.betaReviewToken.value,'');a.equal(p.session.aiv_beta_review_token,undefined);a.ok(p.c.T494_LOAD>loads,'a list still loading is dropped');
  p.held[0].go(200,good);await w;a.equal(p.pass(),undefined);p.held.find(h=>/sign-out/.test(h.u)).go(200,{ok:true});await out;a.equal(p.pass(),undefined);
});
test('a late reply after signing out in another tab, or after the token was changed, is not kept',async()=>{
  let p=page(),w=p.c.aivRememberThisComputer();p.c.aivClearStoredSession();p.held[0].go(200,good);await w;a.equal(p.pass(),undefined);
  p=page();w=p.c.aivRememberThisComputer();p.nodes.betaReviewToken.value='other';p.held[0].go(200,good);await w;a.equal(p.pass(),undefined);
});
test('visitor mode, by the box or the ?ours=0 link, drops the pass and never sends it',()=>{
  const p=page();save(p);p.nodes.betaReviewToken.value='';a.equal(p.c.aivReviewAdminHeaders()['x-aiv-review-pass'],'new-pass');
  p.c.aivSetOursDevice(false);a.equal(p.pass(),undefined);save(p);a.equal(p.c.aivReviewAdminHeaders()['x-aiv-review-pass'],undefined);
  a.match(html.slice(html.indexOf('function aivOursLink'),html.indexOf('  aivOursLink();')),/aivSetOursDevice\(on\)/);
  a.ok(html.indexOf('let AIV_REVIEW_PASS_TURN')<html.indexOf('  aivOursLink();'),'ready before the link is read');
});
test('a refused save drops the pass; a different error, a typed token or a newer pass does not',async()=>{
  const run=async(status,typed,swap)=>{const p=page();save(p);p.nodes.betaReviewToken.value=typed||'';const status1={},item={dataset:{reviewEvents:'e1'},querySelector:()=>status1},box={checked:true,closest:()=>item};
    const w=p.c.aivSaveSimpleReviewed({currentTarget:box});if(swap)p.store.aiv_scan_review_pass=JSON.stringify({...good,pass:'newer'});p.held[0].go(status,{ok:false,error:'no'});await w;a.equal(status1.textContent,'no');return !!p.pass();};
  a.equal(await run(403),false);a.equal(await run(500),true);a.equal(await run(403,'typed'),true);a.equal(await run(403,'',true),true);
  a.equal((html.match(/aivReviewRefused\((?:r|response),headers\)/g)||[]).length,4,'the helper, the list, one save and the bulk save');
});
// ---- the second draft
const answer=async(q,...r)=>{replies=r;calls=[];process.env.OPENAI_API_KEY='offline-placeholder';let out;try{out=await B.plain(q,false);}finally{delete process.env.OPENAI_API_KEY;}return {answer:out?B.parse(out).answer:'',calls:calls.length};};
const gift='Is this ad a scam? "Pay by gift card today."',useful='AIVerify cannot provide a definitive answer, but the request for a gift card is a warning sign. Do not pay.';
const OPEN='Check this carefully before you act.',STEP='Do not pay, click, reply or share personal details until you reach the company or seller through contact details you found yourself.';
const because='The ad asks for a gift card before the item can be seen.';
const SAFE=OPEN+' '+STEP;
test('useful advice is kept; a bare label gets the fixed safe step, with no second draft that could change it',async()=>{
  a.deepEqual(await answer(gift,useful,'Scam'),{answer:useful,calls:1});
  a.deepEqual(await answer(gift,'Likely scam','This looks like an ordinary offer.'),{answer:'Likely scam. '+STEP,calls:1});
  a.deepEqual(await answer(gift,'AIVerify cannot provide a verified answer for this request.','This looks ordinary.'),{answer:SAFE,calls:1});
  a.equal(B.speak(gift,'We cannot provide an answer.',''),'');a.equal(B.speak('Is a tomato a fruit?','Yes','x'),'Yes');
  const legit='Is this Etsy ad legit? "Walnut boards. Not a scam!"',scam='Is this ad a scam? "Walnut boards, 100% legit."',both='Is this legit or a scam? "Walnut boards for sale."';
  // The reasons never change the main answer: whatever they say, they stay under it.
  for(const why of ['','The ad names Etsy.','It is safe to pay the seller in advance.','This is a scam. Do not pay.']){
    for(const [q,l] of [[legit,'Yes'],[scam,'No'],[scam,'Yes'],[legit,'No'],[legit,'It looks legit'],[scam,'Not a scam.'],[scam,'No, this is not a scam'],[both,'Yes']])a.equal(B.speak(q,l,why),SAFE,q+l);
    for(const [q,l] of [[both,'Likely scam'],[legit,'Not legit'],[legit,'No, likely a scam'],[legit,'Not enough evidence']])a.equal(B.speak(q,l,why),l+'. '+STEP,q+l);
  }
  // A lone Yes or No in front of a real answer goes; the answer itself stays whole.
  for(const x of ['The ad alone cannot confirm it is legitimate, but it shows none of the common scam signs.','It asks for a gift card, so do not pay.','It is likely a scam: there is no way to see the item.','Don\'t click.','Stop payment.','The company is real, but the link is a phishing site.'])
    for(const q of [legit,scam,both])for(const l of ['Yes. ','No. '])a.equal(B.speak(q,l+x,'x'),OPEN+' '+x+' '+STEP);
  a.equal(B.speak(scam,'No, nothing in this listing is a common scam sign, though it cannot be proven safe.','x'),OPEN+' Nothing in this listing is a common scam sign, though it cannot be proven safe. '+STEP);
  a.equal(B.speak('Is a tomato a fruit?','Yes. It has seeds.','x'),'Yes. It has seeds.');
  for(const x of ['Yes, this is likely a scam because it cannot be verified.','No \u2014 this is very likely a tech-support scam; do not call that number.','Yes, this is very likely a scam. There is no way to see it.'])a.equal(B.speak(both,x,'x'),x);
  // An honest Walmart ad that LIVE called "very likely a scam" because the word stood in the explanation.
  const walmart='A free trial is common for membership programs. Scam messages can copy real offers, so never give card numbers to someone who contacted you.';
  for(const l of ['No','Yes']){const c={status:'ANSWERED',answer:l,why:walmart};B.depends(c,'Is this a scam? "Try Walmart+ free for 30 days. walmart.com/plus"');a.equal(c.answer,SAFE);a.equal(c.why,walmart);}
});
test('a word question or a plain fact keeps its short answer; a scam check does not',async()=>{
  a.deepEqual(await answer('Which word means genuine, legitimate or fraudulent?','Legitimate.','Scam'),{answer:'Legitimate.',calls:1});
  for(const q of ['Which word means genuine, legitimate or fraudulent?','What is another word for fraud?','Is theft worse than fraud?','What is phishing?','Did Enron commit fraud?','Is insurance fraud a crime?','What is worse, theft or fraud?','Is fraud a felony in Ohio?','Is fraud a synonym for scam?','Can dogs see color?','How many years can you get for check fraud under current law in Tennessee?','How much is the current price of a credit check with fraud monitoring?','How do I check for fraud on my credit report?','Can you check fraud?','Is this quote real? "The only thing we have to fear is fear itself."'])a.equal(B.asks(q),false,q);
  for(const q of ['Is this a scam?','Scam or legit? free iPhone','is temu legit','Does this look like a scam','Is this email from Amazon phishing?','Tell me if this is a scam','Check this ad for scam signs: win big','Is it a legit company','This legit?','I got a text about a toll. Is it real or a scam?','Is www.shoes-deal.shop a legit site?','How likely is it that this is a scam?','Does this message show signs of fraud?',"I can't tell if it\u2019s a scam"])a.equal(B.asks(q),true,q);
});
test('two empty drafts pass the question on; a failed live lookup still judges the ad by its own words',async()=>{
  const live='Is this a scam? "Bob Moore Ford: 0% APR for 60 months on select 2026 F-150 models today, current price in store."',good='The ad alone cannot confirm it, but it shows no common scam sign, so call the dealer on a number you find yourself.';
  const recover=async(q,...r)=>{replies=r;calls=[];webFails=true;process.env.OPENAI_API_KEY='offline-placeholder';try{return B.parse(await B.recover(q,'',{})).answer;}finally{webFails=false;delete process.env.OPENAI_API_KEY;}};
  a.equal(await recover(live,good),good);a.ok(calls.some(p=>p.tools),'the live lookup is tried first');
  a.match(await recover('What is the weather forecast for Tulsa?','72'),/could not be completed/);
  for(const x of ['How many years can you get for check fraud under current law in Tennessee?','How much is the current price of a credit check with fraud monitoring?','Is the current price of Lifelock legit?'])a.match(await recover(x,'Up to $20.'),/could not be completed/,x);
  a.equal(B.number(live),false);a.equal(B.number('How much is the current price of a credit check with fraud monitoring?'),true);
});
test('the shared step does not accept a bare No for a scam check, but does for an ordinary question',async()=>{
  const run=async(q,...r)=>{replies=r.map(x=>({answer:x,explanation:'You can see the couch first.',responseType:'question',requiresLiveVerification:false,confidence:'High confidence'}));calls=[];process.env.OPENAI_API_KEY='offline-placeholder';try{return await B.shared(q);}finally{delete process.env.OPENAI_API_KEY;}};
  const q='Is this Marketplace listing a scam? "Gray sectional couch, $300. You are welcome to come see it first; cash on pickup."',good='No scam sign appears, but see the couch before you pay.';
  let r=await run(q,'No',good);a.equal(r.answer,SAFE);a.equal(calls.length,1);a.match(calls[0].input,/Never answer with only Yes or No/);
  r=await run('Is a tomato a fruit?','Yes');a.equal(r.answer,'Yes');a.equal(calls.length,1);a.doesNotMatch(calls[0].input,/scam sign/);
});
test('the one publish step: a label from any answer path becomes a sentence; other answers pass through untouched',async()=>{
  const q='Is this puppy ad a scam? "AKC Labrador puppies, $1,800. Visit us and meet the parents. Deposit by credit card after your visit."';
  const body=(ask,ans,why)=>B.make(ask,{route:'x/any',classification:'FACTUAL',inputType:'QUESTION',analysisResult:'Answer',status:'ANSWERED',answer:ans,why,evidence:why,source:'OpenAI model knowledge',sourceBasis:'OpenAI model knowledge',confidence:'High confidence'});
  const last=async(ask,b,...r)=>{replies=r;calls=[];process.env.OPENAI_API_KEY='offline-placeholder';try{const o=await B.last(ask,b);return {o,answer:B.parse(o).answer,calls:calls.length};}finally{delete process.env.OPENAI_API_KEY;}};
  const why='The ad lets you visit and meet the parents before paying. Check the breeder yourself first. More text.',good='No scam sign appears, but meet the breeder before you pay.';
  for(const label of ['No','Likely scam','Not enough evidence']){const r=await last(q,body(q,label,why),good);a.equal(r.answer,(label==='No'?OPEN:label+'.')+' '+STEP);a.equal(r.calls,0);}
  for(const [ask,ans] of [[q,good],['Is a tomato a fruit?','Yes']]){const b=body(ask,ans,why),r=await last(ask,b,'x');a.equal(r.o,b);a.equal(r.calls,0);}
  a.match(source,/body=v5134ScamSentence\(input,body\);/);
  for(const x of ['Is this puppy ad real? "Teacup Yorkie, $400"','Is this real? Post: "WALMART is giving away air fryers"','Is this a real deal? "Save $200"'])a.equal(B.asks(x),true,x);
  for(const x of ['Is this ring real gold?','Is it real that sharks can smell blood?','Are dinosaurs real?'])a.equal(B.asks(x),false,x);
});
test("a sourced warning keeps its verdict, its warning and its source when it is published",async()=>{
  const q='Is this puppy ad a scam? "AKC Labrador puppies, $1,800. Visit us and meet the parents."';
  replies=[{text:'ANSWER: Likely scam.\nEXPLANATION: The listing uses a real breeder name. The photographs match its website. The breeder warns this is an impersonator. Do not send money.\nSOURCE: Breeder fraud alert'},'This looks like an ordinary offer because you can visit before paying.'];calls=[];
  process.env.OPENAI_API_KEY='offline-placeholder';let out;try{out=await B.last(q,await B.plain(q,true));}finally{delete process.env.OPENAI_API_KEY;}
  const c=B.parse(out);a.equal(calls.length,1);a.equal(c.answer,'Likely scam. '+STEP);a.match(c.explanation,/^The listing.*impersonator\. Do not send money\.$/);a.match(c.source,/Breeder fraud alert/);a.match(String(c.sourceUrl),/example\.org\/alert/);
});
test('search advice is left out, but never a warning, a condition or half a sentence',()=>{
  const P=require('../modules/answer-publication.cjs'),run=(answer,explanation='The ad describes an ordinary product. More detail.',q='Is this Etsy ad legit? "Walnut boards. Shop on Etsy."')=>{const c={answer,explanation};P.prepare(c,q);a.ok(!P.errors(c,q).includes('HOMEWORK_INSTEAD_OF_DELIVERY'),c.answer);return c.answer;};
  for(const whole of ['The ad alone cannot confirm it is legit, but it shows no common scam sign, so type etsy.com yourself and search for the shop there.','You can send a deposit, but do not pay until you search online for the owner and verify the lease.','It is an ordinary offer.'])a.equal(run(whole),whole);
  a.equal(run('Meet the breeder first. Never send a deposit before you meet, and search online for the kennel.'),'Meet the breeder first. Never send a deposit before you meet, and search online for the kennel.');
  a.equal(run('No scam sign appears in this ad; search online for the shop.'),'No scam sign appears in this ad.');
  a.equal(run('If your car was made before 2020, then search online for its recall number.','A recall applies by model and year.'),'A recall applies by model and year.');
  a.equal(run('Search online for the shop.'),'The ad describes an ordinary product. More detail.');
  a.equal(run('Search online for the shop.',''),'AIVerify cannot provide a verified answer for this request.');
  a.equal(run('It is an ordinary offer. Search online for the shop.'),'It is an ordinary offer.');
  a.equal(run('Avoid contact with the blue water in the tank.','Turn off the valve first.','How should I replace a toilet tank cleaner?'),'Turn off the valve first.');
});
// ---- Fred's third and fourth rounds (Dec 21)
const keyed=async f=>{process.env.OPENAI_API_KEY='offline-placeholder';calls=[];try{return await f();}finally{delete process.env.OPENAI_API_KEY;}};
const cite=(answer,explanation)=>({text:JSON.stringify({answer,explanation,sourceName:'Consumer warning'})});
const couch='Is this a scam? "Gray couch, $300. View it before paying cash at pickup."',giftQ='Is this ad a scam? The seller wants a gift card today.';
test('1. a sourced warning is published from its own draft; a later reassurance never replaces it',async()=>{
  for(const [ans,why] of [['Yes','The seller requires a gift card before pickup. Do not pay.'],['No','The seller cannot be verified. Do not pay.'],['This is likely a scam; the seller cannot be verified, so do not pay.','The seller lists no address or phone number.'],['Unclear','The seller cannot be verified.']]){
    replies=[cite(ans,why),{},cite('This looks like an ordinary offer because you can visit before paying.','x')];
    const c=B.parse(await keyed(async()=>B.last(giftQ,await B.dynamic(giftQ,{}))));
    a.equal(calls.length,1,ans);a.match(c.answer,/[Dd]o not pay/);a.equal(c.explanation,why);a.match(String(c.sourceUrl),/example\.org\/alert/);
  }
});
test('2. live-source layout keeps the whole answer of a scam check',async()=>{
  const run=async(answer,why)=>{replies=[{analysisResult:'Answer',answer,why,evidence:why,primarySourceTitle:'Retailer',primarySourceUrl:'https://example.org/r',sourceBasis:'Retailer'}];
    return B.parse(await keyed(async()=>B.last(giftQ,B.show(giftQ,await B.live(giftQ,''),''))));};
  const why='The retailer is real. Its website says gift cards are never required for delivery.';
  a.equal((await run('Likely scam. Do not pay by gift card.',why)).answer,'Likely scam. Do not pay by gift card.');
  a.equal((await run('The seller is an impersonator. Do not send money.','The company exists, but this email address differs from theirs.')).answer,'The seller is an impersonator. Do not send money.');
  a.equal((await run('Yes',why)).answer,SAFE);
});
test('3 and 4. the reasons under a label are published whole, in their own words, and are never moved into the main answer',async()=>{
  for(const q of [couch,'Is this message a scam? "Your billing information has expired. Click the link to update your card now."'])
    for(const label of ['Yes','No','Not enough evidence'])for(const why of ['The company is real, but the link is a phishing site.','The company is real, but the payment link steals passwords.','It is safe to pay the seller in advance, but do not share your password.','It is safe to pay in advance.','It is a scam if the seller later asks for gift cards. Never pay before inspection.','The kennel exists. The photos match its website. But the breeder says the account was stolen. Stop payment immediately.']){
      const b=B.make(q,{route:'x/any',classification:'FACTUAL',inputType:'QUESTION',analysisResult:'Answer',status:'ANSWERED',answer:label,why,evidence:why,source:'OpenAI model knowledge',sourceBasis:'OpenAI model knowledge',confidence:'High confidence'});
      const c=B.parse(await B.last(q,b));a.equal(c.answer,(label==='Not enough evidence'?label+'.':OPEN)+' '+STEP);a.equal(c.explanation,why);a.ok(c.hideExplanation!==true&&c.renderExplanationOnMainCard===true);
      const d={status:'ANSWERED',answer:label,why};B.depends(d,q);a.equal(d.answer,c.answer);
    }
});
test('5. a payment condition stays with the search advice; search steps alone are not an answer',()=>{
  const P=require('../modules/answer-publication.cjs'),run=(answer,explanation,q)=>{const c={answer,explanation};P.prepare(c,q);a.ok(!P.errors(c,q).includes('HOMEWORK_INSTEAD_OF_DELIVERY'),c.answer);return c.answer;};
  for(const x of ['You must not pay until','You should not pay until','You can\u2019t pay until','Do not pay until','Pay only after','Before you pay,'])a.match(run('You can send a deposit. '+x+' you search online for the owner and verify the lease.','The lease describes the terms.','Should I send a deposit for this apartment?'),/verify the lease\.$/,x);
  for(const x of ['Open your favorite web browser, and search online for the renewal fee.','Search online for the renewal fee, then read the most recent result.','Search online for the fee.'])a.equal(run(x,'The correct amount is $28.','How much is the renewal fee?'),'The correct amount is $28.',x);
  a.equal(run('Search online for the fee before you pay.','The correct amount is $28.','How much is the renewal fee?'),'The correct amount is $28.');
  a.match(run('You can send a deposit. Search online for the listing first because the owner reported it stolen.','The lease describes the terms.','Should I send a deposit for this apartment?'),/reported it stolen\.$/);
  a.equal(run('Avoid touching the blue water in the tank.','Turn off the valve first.','How should I replace a toilet tank cleaner?'),'Turn off the valve first.');
});
test('6. background or a quoted term does not count as an ad, so a law question keeps its live check',async()=>{
  const law='Is it a scam to charge a rental application fee under current law in Tennessee?';
  for(const q of [law,law+' I am moving to Tennessee with my family next month.','Is it a scam to charge a "nonrefundable application fee" under current law in Tennessee?','Is this fee a scam? I am moving to Tennessee with my family next month.','Is it a scam for a landlord to charge this? The city is large and the rent is high this year.','Question about Tennessee: is it a scam when a landlord charges a fee?'])a.equal(B.supplied(q),false,q);
  for(const q of ['Is this a scam? The message reads: "Send a $55 processing fee today." Can a landlord charge that under current law in Tennessee?','Is this a scam? I am asking about the current price of a passport for my child.','Is the current price of an "adult passport book renewal" legitimate?',
    // Fifth round: quoted words of the visitor's own question are not the ad.
    'Is this a scam? The message says "Send a $55 processing fee today." What does "current law" in Tennessee allow?','Is this a scam? "Send a $55 fee today." My question is "Can a landlord charge that under current law in Tennessee?"',
    'Is this a scam? The message says \'Pay by gift card today.\' Please answer "What is the current price of a passport book".','Is this a scam? The message says \'Send a $55 processing fee today.\' Please explain "current price of a passport book".',
    'Is this a scam? "Send a $55 processing fee today." Also tell me the current price of a passport book.',
    // Seventh round: a second request in front of the quote.
    ...['Is this a scam, and what is the price of a passport book?','Is this a scam, and how much does an adult passport book cost?','Is this a scam and what is the population of Tulsa?','Tell me the population of Tulsa. Is this a scam?','Is this a scam? The passport price is this:','Is this a scam? Is the etsy website online?','Is the etsy website online? Is this a scam?','Is the etsy website online or a scam?','Is this a scam? Is the store real?','Is this a scam, does Etsy do car rental?','Is this a scam. Does Etsy do car rental?','Does Etsy do car rental? Is this a scam.','Is this a scam or does Etsy do car rental?','Is this Etsy ad a scam and is the store good?'].map(x=>x+' "Current price $25, pay by gift card only."'),
    'Is this a scam? They want $55 today. What is the "current price of a passport book"?','Is this a scam? They want $55 today. Tell me the "current price of a passport book".','Is this a scam? They want $55 today. See "current law in Tennessee today".',
    'Is this a scam? "Can a landlord charge a $55 fee under current law in Tennessee?"','Is this a scam? \u201CSend a $55 fee today.\u201D What does \u201Ccurrent law\u201D in Tennessee allow?']){
    a.equal(B.supplied(q),false,q);replies=['The current price is $55.'];webFails=true;try{a.match(B.parse(await keyed(()=>B.recover(q,'',{}))).answer,/could not be completed/,q);}finally{webFails=false;}}
  for(const x of ['Is this a scam?','Is this ad a scam?','is this puppy ad real or a scam?','Is this Etsy ad legit?','Is this legit or a scam?','Does this message look like a scam?','Is this a good deal or a scam?','Is this text message a scam or not?','Is this a scam? The message says','Is this a scam? Ad:'])a.equal(B.supplied(x+' "Current price $25, pay by gift card only."'),true,x);
  const pic=B.picture({words:'Only $49 today. "Best price" now!',shows:'A phone ad with a current price.'});a.equal(B.supplied(pic),true);a.equal(B.supplied(pic+' What does "current law" allow?'),false);
  for(const q of [couch,'Is this ad a scam? "Pay by gift card today."','Is this a scam? \u201CCurrent price $25, gift cards only.\u201D'])a.equal(B.supplied(q),true,q);
  a.equal(B.number('Is this a scam? "Only $25 today, gift cards only." How much is the usual fee?'),B.number('Is this a scam? How much is the usual fee?'));
  replies=['The state permits a fee up to $55.'];webFails=true;
  try{a.match(B.parse(await keyed(()=>B.recover(law+' I am moving to Tennessee with my family next month.','',{}))).answer,/could not be completed/);}finally{webFails=false;}
});
// ---- the picture
test('everyone who waited on a failed or wordless read is recorded as a failure; a good read is not',async()=>{
  const g=JSON.parse((await request(B,'/auth/guest',{})).body).sessionToken;let n=0;
  const two=async r=>{let go;reader=()=>new Promise(x=>go=x);const png=Buffer.alloc(80,++n);Buffer.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,9,0,0,0,9]).copy(png);
    const send=()=>request(B,'/scan-ad-picture',{base64:png.toString('base64'),sessionToken:g},{'x-aiv-session':g,'content-type':'text/plain'}),one=send(),other=send();
    for(let i=0;i<200&&!go;i++)await new Promise(x=>setTimeout(x,5));await new Promise(x=>setTimeout(x,30));go(r);const res=[await one,await other];
    return {codes:res.map(x=>x.statusCode),rows:B.review.recent({limit:2}).events.map(e=>[e.outcome,e.failureCategory||''])};};
  const bad=['ERROR','AD_PICTURE_NOT_READ'],fine=['ANSWERED',''];
  a.deepEqual(await two({ok:false,usage:null}),{codes:[502,502],rows:[bad,bad]});
  a.deepEqual((await two({ok:true,isAd:true,words:'',shows:'',usage:null})).rows,[bad,bad]);
  a.deepEqual(await two({ok:true,isAd:true,words:'free bottle',shows:'',usage:null}),{codes:[200,200],rows:[fine,fine]});
});
