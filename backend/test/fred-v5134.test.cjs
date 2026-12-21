'use strict';
// Fred's six findings on v5134 (Dec 21): late replies, visitor mode, refused saves, worse second drafts, word questions, waiting picture reads.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const file=path.resolve(__dirname,'../index.js'),source=fs.readFileSync(file,'utf8'),html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8').replace(/\r/g,'');
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1',AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'fred34-'))});
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY'])delete process.env[k];
const http=require('node:http'),listen=http.Server.prototype.listen;http.Server.prototype.listen=function(){return this;};
let webFails=false,replies=[],calls=[],reader=null;const m={exports:{}};
const B=vm.compileFunction(source+'\nopenaiApiRequestJson=stubAi;v5133ReadAdPicture=stubRead;return {server,last:v5134ScamSentence,dynamic:v3579SharedDynamicFactResponse,live:openAILiveSourceEvaluation,show:renderOpenAILiveSourceResult,make:v2665ContractText,shared:openAIStableQuestionEvaluation,plain:v2864PlainQuestionAttempt,recover:v2864RecoverOrdinaryQuestion,parse:v3279ContractFromBody,asks:v5134AsksScamVerdict,depends:v5102DependsNotVerdict,empty:v5134EmptyScamAnswer,supplied:v5134SuppliedScamCheck,speak:v5134SpeakScamAnswer,number:v2861NumericQuestion,prep:v3700FinalizePublicBody,review:ANALYTICS_REVIEW_V2889};',['module','exports','require','__filename','__dirname','stubAi','stubRead'],{filename:file})(m,m.exports,require('node:module').createRequire(file),file,path.dirname(file),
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
const OPEN='Check this carefully before you act.',STEP='Do not pay or share personal details until you reach the company or seller through contact details you found yourself.';
const because='The ad asks for a gift card before the item can be seen.';
test('useful advice is kept; a label is spoken from its own reasons, with no second draft that could change it',async()=>{
  a.deepEqual(await answer(gift,useful,'Scam'),{answer:useful,calls:1});
  a.deepEqual(await answer(gift,'Likely scam','This looks like an ordinary offer.'),{answer:'Likely scam. '+because,calls:1});
  a.deepEqual(await answer(gift,'AIVerify cannot provide a verified answer for this request.','This looks ordinary.'),{answer:because,calls:1});
  a.equal(B.speak(gift,'Not enough evidence','One. Two is here. Three is here. Do not send money.'),'Not enough evidence. One. Two is here. Three is here. Do not send money.');
  a.match(B.speak(gift,'Likely scam',''),/^Likely scam\. Do not pay or share/);a.equal(B.speak(gift,'We cannot provide an answer.',''),'');
  a.equal(B.speak('Is a tomato a fruit?','Yes','x'),'Yes');
  const legit='Is this Etsy ad legit? "Walnut boards. Not a scam!"',scam='Is this ad a scam? "Walnut boards, 100% legit."',both='Is this legit or a scam? "Walnut boards for sale."',why='The ad names Etsy.',first=(q,l)=>B.speak(q,l,why).replace(' '+why,'');
  for(const [q,l] of [[legit,'Yes'],[scam,'No'],[scam,'Yes'],[legit,'No'],[legit,'It looks legit'],[scam,'Not a scam.'],[scam,'No, this is not a scam'],[both,'Yes']])a.equal(first(q,l),OPEN,q+l);
  for(const [q,l] of [[both,'Likely scam'],[legit,'Not legit'],[legit,'No, likely a scam'],[legit,'Not enough evidence']])a.equal(first(q,l),l+'.',q+l);
  a.equal(B.speak(legit,'Yes','The ad alone cannot confirm it is legit.'),OPEN+' The ad alone cannot confirm it is legit.');
  const plain='The ad alone cannot confirm it is legitimate, but it shows none of the common scam signs.';
  for(const q of [legit,scam,both])for(const l of ['Yes. ','No. ','Yes \u2014 '])a.equal(B.speak(q,l+plain,why),l==='Yes \u2014 '||/^(?:Yes|No)/.test(l)?OPEN+' '+plain:plain);
  for(const x of ['Yes. It asks for a gift card, so do not pay.','No. It is likely a scam: there is no way to see the item.'])a.equal(B.speak(scam,x,why),OPEN+x.replace(/^(?:Yes|No)\./,''));
  a.equal(B.speak(scam,'Yes, this is likely a scam because it cannot be verified.',why),'Yes, this is likely a scam because it cannot be verified.');
  a.equal(B.speak('Is a tomato a fruit?','Yes. '+plain,why),'Yes. '+plain);
  // Real answers from the Dec 21 ad runs: honest Walmart and Chewy ads that were called a scam, and two real scams.
  const walmart='A free trial and cancel-anytime terms are common for membership programs, and the web address named is Walmart\'s own. Scam messages can copy real offers and use look-alike links, so never give card numbers to someone who contacted you.',chewy='The ad shows no gift card, wire, crypto or payment-app request, no price far below normal and no pressure or deadline. A first-order discount is a common retail promotion.';
  for(const l of ['No','Yes']){const c={status:'ANSWERED',answer:l,why:walmart};B.depends(c,'Is this a scam? "Try Walmart+ free for 30 days. walmart.com/plus"');a.match(c.answer,/^Check this carefully before you act\. A free trial/);}
  a.equal(B.speak(scam,'Yes. '+chewy,chewy),OPEN+' '+chewy);
  a.equal(B.speak(scam,'No, nothing in this listing is a common scam sign, though it cannot be proven safe.',why),OPEN+' Nothing in this listing is a common scam sign, though it cannot be proven safe.');
  const boots='The ad has multiple FTC-identified scam warning signs: an unfamiliar seller and an unusually steep discount. Do not click or purchase through this link.',prize='The FTC says legitimate sweepstakes do not require you to pay a fee. Scammers may impersonate Publishers Clearing House; requesting payment by a prepaid card is a clear scam warning sign. Do not pay.';
  for(const t of [boots,prize])for(const l of ['No','Yes'])a.equal(B.speak(scam,l,t),OPEN+' '+t);
  for(const x of ['No \u2014 this is very likely a tech-support scam; do not call that number.','Yes, this is very likely a scam. There is no way to see it.'])a.equal(B.speak(both,x,why),x);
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
  let r=await run(q,'No',good);a.equal(r.answer,OPEN+' You can see the couch first.');a.equal(calls.length,1);a.match(calls[0].input,/Never answer with only Yes or No/);
  r=await run('Is a tomato a fruit?','Yes');a.equal(r.answer,'Yes');a.equal(calls.length,1);a.doesNotMatch(calls[0].input,/scam sign/);
});
test('the one publish step: a label from any answer path becomes a sentence; other answers pass through untouched',async()=>{
  const q='Is this puppy ad a scam? "AKC Labrador puppies, $1,800. Visit us and meet the parents. Deposit by credit card after your visit."';
  const body=(ask,ans,why)=>B.make(ask,{route:'x/any',classification:'FACTUAL',inputType:'QUESTION',analysisResult:'Answer',status:'ANSWERED',answer:ans,why,evidence:why,source:'OpenAI model knowledge',sourceBasis:'OpenAI model knowledge',confidence:'High confidence'});
  const last=async(ask,b,...r)=>{replies=r;calls=[];process.env.OPENAI_API_KEY='offline-placeholder';try{const o=await B.last(ask,b);return {o,answer:B.parse(o).answer,calls:calls.length};}finally{delete process.env.OPENAI_API_KEY;}};
  const why='The ad lets you visit and meet the parents before paying. Check the breeder yourself first. More text.',good='No scam sign appears, but meet the breeder before you pay.';
  for(const label of ['No','Likely scam','Not enough evidence']){const r=await last(q,body(q,label,why),good);a.equal(r.answer,(label==='No'?OPEN:label+'.')+' '+why);a.equal(r.calls,0);}
  for(const [ask,ans] of [[q,good],['Is a tomato a fruit?','Yes']]){const b=body(ask,ans,why),r=await last(ask,b,'x');a.equal(r.o,b);a.equal(r.calls,0);}
  a.match(source,/body=v5134ScamSentence\(input,body\);/);
  for(const x of ['Is this puppy ad real? "Teacup Yorkie, $400"','Is this real? Post: "WALMART is giving away air fryers"','Is this a real deal? "Save $200"'])a.equal(B.asks(x),true,x);
  for(const x of ['Is this ring real gold?','Is it real that sharks can smell blood?','Are dinosaurs real?'])a.equal(B.asks(x),false,x);
});
test("a sourced warning keeps its verdict, its warning and its source when it is published",async()=>{
  const q='Is this puppy ad a scam? "AKC Labrador puppies, $1,800. Visit us and meet the parents."';
  replies=[{text:'ANSWER: Likely scam.\nEXPLANATION: The listing uses a real breeder name. The photographs match its website. The breeder warns this is an impersonator. Do not send money.\nSOURCE: Breeder fraud alert'},'This looks like an ordinary offer because you can visit before paying.'];calls=[];
  process.env.OPENAI_API_KEY='offline-placeholder';let out;try{out=await B.last(q,await B.plain(q,true));}finally{delete process.env.OPENAI_API_KEY;}
  const c=B.parse(out);a.equal(calls.length,1);a.match(c.answer,/^Likely scam\. The listing.*impersonator\. Do not send money\.$/);a.match(c.source,/Breeder fraud alert/);a.match(String(c.sourceUrl),/example\.org\/alert/);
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
// ---- Fred's third round (Dec 21)
const keyed=async f=>{process.env.OPENAI_API_KEY='offline-placeholder';calls=[];try{return await f();}finally{delete process.env.OPENAI_API_KEY;}};
const cite=(answer,explanation)=>({text:JSON.stringify({answer,explanation,sourceName:'Consumer warning'})});
const couch='Is this a scam? "Gray couch, $300. View it before paying cash at pickup."';
test('1. a sourced warning is published from its own draft; a later reassurance never replaces it',async()=>{
  const q='Is this ad a scam? The seller wants a gift card today.';
  for(const [ans,why] of [['Yes','The seller requires a gift card before pickup. Do not pay.'],['No','The seller cannot be verified. Do not pay.'],['This is likely a scam; the seller cannot be verified, so do not pay.','More.'],['Unclear','The seller cannot be verified.']]){
    replies=[cite(ans,why),{},cite('This looks like an ordinary offer because you can visit before paying.','x')];
    const c=B.parse(await keyed(async()=>B.last(q,await B.dynamic(q,{}))));
    a.equal(calls.length,1,ans);a.match(c.answer,/Do not pay|do not pay|cannot be verified/);a.match(String(c.sourceUrl),/example\.org\/alert/);
  }
});
test('2. live-source formatting keeps the warning that is in the answer',async()=>{
  const q='Is this ad a scam? The seller wants a gift card today.',why='The retailer is real. Its website says gift cards are never required for delivery.';
  const run=async answer=>{replies=[{analysisResult:'Answer',answer,why,evidence:why,primarySourceTitle:'Retailer',primarySourceUrl:'https://example.org/r',sourceBasis:'Retailer'}];
    return B.parse(await keyed(async()=>B.last(q,B.show(q,await B.live(q,''),''))));};
  a.equal((await run('Likely scam. Do not pay by gift card.')).answer,'Likely scam. Do not pay by gift card.');
  a.match((await run('Yes')).answer,/^Check this carefully before you act\. .*never required for delivery\./);
});
test('3. a condition or a general example never makes AIVerify call the offer a scam',()=>{
  for(const why of ['It is a scam if the seller later asks for gift cards. Never pay before inspection.','A request for a gift card is a classic scam sign, but this ad asks for cash at pickup. Never pay in advance.','There are no scam signs. Never pay before inspection.'])
    for(const l of ['No','Yes']){a.equal(B.speak(couch,l,why),OPEN+' '+why);const c={status:'ANSWERED',answer:l,why};B.depends(c,couch);a.equal(c.answer,OPEN+' '+why);}
});
test('4. every warning reaches the main answer, and an all-clear never does',async()=>{
  const q='Is this puppy ad a scam? "AKC Labrador puppies, $1,800. Visit us and meet the parents."';
  for(const why of ['The kennel exists. The photos match its website. But the breeder says the account was stolen. Stop payment immediately.','The shop exists. The photos match. But this is a phishing link. Block the sender immediately.'])a.equal(B.speak(q,'Yes',why),OPEN+' '+why);
  const clear='This is not a scam. It is safe to pay the seller in advance.';
  a.equal(B.speak(couch,'No',clear),OPEN+' '+STEP);a.equal(B.speak(couch,'No. '+clear,'x'),OPEN+' '+STEP);
  a.equal(B.speak(couch,'No',clear+' You can see the couch first.'),OPEN+' You can see the couch first. '+STEP);
  for(const x of ['You can safely pay now.','The seller is trustworthy.','There is no risk.','This looks completely legitimate.'])a.equal(B.speak(couch,'No',x),OPEN+' '+STEP,x);
  for(const x of ['The seller is not trustworthy.','It is not safe to pay in advance.','Check that the seller is real first.','The ad claims it is safe to pay.','This is not a scam sign by itself.','This is not proven to be a scam, but do not pay yet.','Never assume it is safe to pay.','The retailer is known.','Pay only on the company\'s real site or in the club, never through a link in a message.','A friend\'s hacked account is often used to make it look trustworthy.','The seller looks legitimate, but the photos are stolen.'])a.equal(B.speak(couch,'No',x),OPEN+' '+x+(x==='The seller is not trustworthy.'?' '+STEP:''),x);
  for(const l of ['No','Yes','Likely scam'])a.match(B.speak(couch,l,'This is a scam.'),/This is a scam\. Do not pay/);
  a.equal(B.speak(couch,'We cannot provide an answer.','It is not a scam.'),'');
  const b=B.make(couch,{route:'x/any',classification:'FACTUAL',inputType:'QUESTION',analysisResult:'Answer',status:'ANSWERED',answer:'No',why:clear,evidence:clear,source:'OpenAI model knowledge',sourceBasis:'OpenAI model knowledge',confidence:'High confidence'}),c=B.parse(await B.last(couch,b));
  a.equal(c.answer,OPEN+' '+STEP);a.doesNotMatch([c.explanation,c.why,c.evidence].join(' '),/safe to pay|not a scam/);
});
test('5. a payment condition stays with the search advice; search steps alone are not an answer',()=>{
  const P=require('../modules/answer-publication.cjs'),run=(answer,explanation,q)=>{const c={answer,explanation};P.prepare(c,q);a.ok(!P.errors(c,q).includes('HOMEWORK_INSTEAD_OF_DELIVERY'),c.answer);return c.answer;};
  for(const x of ['You must not pay until','You should not pay until','You can\u2019t pay until','Do not pay until','Pay only after','Before you pay,'])a.match(run('You can send a deposit. '+x+' you search online for the owner and verify the lease.','The lease describes the terms.','Should I send a deposit for this apartment?'),/verify the lease\.$/,x);
  for(const x of ['Open your favorite web browser, and search online for the renewal fee.','Search online for the renewal fee, then read the most recent result.','Search online for the fee.'])a.equal(run(x,'The correct amount is $28.','How much is the renewal fee?'),'The correct amount is $28.',x);
  a.equal(run('Avoid touching the blue water in the tank.','Turn off the valve first.','How should I replace a toilet tank cleaner?'),'Turn off the valve first.');
});
test('6. background or a quoted term does not count as an ad, so a law question keeps its live check',async()=>{
  const law='Is it a scam to charge a rental application fee under current law in Tennessee?';
  for(const q of [law,law+' I am moving to Tennessee with my family next month.','Is it a scam to charge a "nonrefundable application fee" under current law in Tennessee?','Is this fee a scam? I am moving to Tennessee with my family next month.','Is it a scam for a landlord to charge this? The city is large and the rent is high this year.','Question about Tennessee: is it a scam when a landlord charges a fee?'])a.equal(B.supplied(q),false,q);
  for(const q of [couch,'Is this ad a scam? "Pay by gift card today."','I got a text that says my toll is unpaid and I must pay today. Is it a scam?','Is this a scam: win a free iPhone today, just pay five dollars shipping'])a.equal(B.supplied(q),true,q);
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
