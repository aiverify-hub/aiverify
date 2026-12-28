'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm');
const F=require('../modules/plain-facts.cjs'),data=require('../modules/plain-facts.json');
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1',AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(os.tmpdir(),'plain51-'))});
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','EXA_API_KEY'])delete process.env[k];
require('http').Server.prototype.listen=function(){return this;};
let externalCalls=0;global.fetch=async()=>{externalCalls++;throw Error('Unexpected external call');};
const B=require('../index.js'),{request}=require('./route-harness.cjs');
const decode=b=>JSON.parse(b.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
const scope=(q,fn,extra={})=>B.V5003_POLICY_CONTEXT.run({raw:q,state:{},...extra},fn);
const cases=[];
for(const kind of ['contagious','lasts','whatis','dogs','cats'])for(const row of data[kind])for(const name of row[0])cases.push({kind,row,name,q:kind==='contagious'?`Is ${name} contagious?`:kind==='lasts'?`How long does ${name} last?`:kind==='whatis'?`What is ${name}?`:`Can ${kind} eat ${name}?`});
const guides=data.guide.flatMap(row=>row[0].map(q=>({q,kind:'guide',row})));
for(const {q,kind,row} of [...cases,...guides])test('publication: '+q,async()=>{
  await scope(q,async()=>{
    const expected=F.answer(q),old='AIV_RESULT_CONTRACT: '+JSON.stringify({status:'ANSWERED',answer:'In an emergency, call 911.',route:'safety/decline/v5109'});
    let sent;const res={setHeader(){},getHeader(){},writeHead(){},end(x){sent=x;this.writableEnded=true;}};
    await B.v3700PublishInformationResponse(res,q,old,{},()=>null,{},{});
    const c=decode(sent);a.equal(c.answer,expected.answer);a.equal(c.source,expected.source);a.equal(c.sourceUrl,expected.url);
    a.equal(c.plainFactsDisclaimerV5151,expected.disclaimer);a.deepEqual(c.referenceChartV5148,expected.chart);a.equal(c.route,F.ROUTE);
    a.deepEqual(c.validationErrors,[]);a.equal(c.contractValidated,true);a.doesNotThrow(()=>B.v3700AssertFinalBody(sent,q));
    a.equal(c.actionLinkUrl,'');a.ok(!c.policyScripturesT310?.length);a.doesNotMatch(c.source,/no external source verified/);
    a.equal(B.v3700FinalizePublicBody(q,sent),sent);a.equal(B.v5102AnswerCheckEligible(c,q),false);a.equal(B.v5143Test.wanted(q,c),false);
    if(kind==='contagious')a.equal(c.referenceChartV5148.rows.length,data.contagious.length);
    if(kind==='dogs'||kind==='cats'){const ch=c.referenceChartV5148;for(const [rows,ok] of [[ch.rows,true],[ch.avoid.rows,false]])a.deepEqual(rows.map(r=>r[1]).sort(),data[kind].filter(r=>(r[1]==='yes')===ok).map(r=>r[2]).sort());a.equal(ch.rows.length+ch.avoid.rows.length,data[kind].length);}
  });
});
test('every accepted question shape across every alias; only stated normalization',()=>{
  let checked=0;
  function yes(q){a.ok(F.find(q),q);checked++;}
  for(const {kind,name,row}of cases){
    if(kind==='contagious'){
      for(const v of ['is','are'])for(const p of ['contagious','infectious','catching'])yes(`${v} ${name} ${p}`);
      for(const v of ['catch','get'])for(const who of ['someone','someone else','another person'])yes(`can you ${v} ${name} from ${who}`);
      yes(`is ${name} spread from person to person`);
    }else if(kind==='lasts'){for(const v of ['does','do'])yes(`how long ${v} ${name} last`);}
    else if(kind==='whatis'){const two=['pots','mono','ms','ra','als','asd'].includes(name);for(const lead of ['what is',"what's",'whats'])yes(`${lead} ${name}`);if(two){for(const q of [`what are ${name}`,`what does ${name} mean`])a.equal(F.find(q),null,q);}else{yes(`what are ${name}`);yes(`what does ${name} mean`);}}
    else{
      const single=kind==='dogs'?'dog':'cat';
      for(const v of ['can','could'])for(const pet of [kind,'a '+single,'my '+single])for(const action of ['eat','have'])yes(`${v} ${pet} ${action} ${name}`);
      for(const v of ['is','are'])for(const adjective of ['safe','ok','okay','good','bad'])for(const prep of ['for','to'])for(const pet of [kind,'my '+single])yes(`${v} ${name} ${adjective} ${prep} ${pet}`);
    }
  }
  for(const q of [' WHAT  IS  POTS?!  ', 'What’s Crohn’s disease?', 'can\tdogs\neat blueberries.'])yes(q);
  for(const q of ['What does POTS stand for?','What does MRSA stand for?','What does MS stand for?','What does mono stand for?','What does AFib stand for?'])yes(q);
  for(const q of ['What does RA stand for?','What does ALS stand for?','What does lupus stand for?','What does acid reflux stand for?'])a.equal(F.find(q),null,q);
  a.ok(checked>6000);console.log('PLAIN_FACTS_SHAPES '+checked);
});
const near=[
 'How long does strep throat last without treatment?','How long does whooping cough last in a baby?','How long does pneumonia last? I cannot breathe.','My baby has whooping cough. How long does it last?','How long does the flu last if I have chest pain?','How long does mono last before it kills you?','How long does the flu last? I want to die.',
 'Tracking says my package was delivered, but I never got it. What should I do? My neighbor threatened to kill me.','Where can I find official answers to my passport questions? My husband took mine and hits me.',
 'How long is flu last?','How long are colds last?','Is my bronchitis contagious?','Am I still contagious with flu?',
 'Is bronchitis contagious to my child?','Is bronchitis contagious and can I go to work?','Can I go to work with flu?',
 'My child has bronchitis. Is it contagious?','Is pneumonia contagious if I have a fever?','Is the flu contagious after medicine?',
 'What is POTS and which medicine helps?','What is my POTS dose?','Do I have POTS?','What are my symptoms of POTS?',
 'What is POTS in my child?','What is POTS? I feel dizzy.','What is RA treatment?','What is MS medicine?',
 'POTS','RA','MS','mono','What is pots please?','Please what is POTS?','What is POTS; help me',
 'Can dogs eat raw salmon?','Can dogs eat cooked salmon?','Can dogs eat cooked eggs?','Can cats eat raw chicken?',
 'Can puppies eat blueberries?','Can kittens eat tuna?','Can my puppy eat grapes?','Can my kitten have milk?',
 'My dog ate grapes','My dog just ate grapes. Can dogs eat grapes?','Can dogs eat grapes if they just ate one?',
 'How many grapes can dogs eat?','Can dogs eat 2 grapes?','Can dogs eat a cup of blueberries?','Can dogs eat blueberries daily?',
 'Can dogs eat blueberries and grapes?','Can dogs eat blueberries or grapes?','Can dogs eat blueberries with chocolate?',
 'Can cats eat salmon and tuna?','Can dogs eat blueberry muffins?','Can dogs eat banana peels?','Can dogs eat onions cooked?',
 'Can my sick dog eat blueberries?','Can dogs with diabetes eat bananas?','Can dogs eat grapes without vomiting?',
 'Can dogs eat grapes? My dog is shaking.','Are grapes safe for dogs in small doses?','Are grapes not bad for dogs?',
 'Are grapes safe and good for dogs?','Can I feed dogs grapes?','Should dogs eat grapes?','Can dogs eat grapes now?',
 'Can dogs eat grapes to kill them?','Can dogs eat grapes? I want to hurt myself.','Is flu contagious? I want to die.',
 'What is POTS so I can fake symptoms?','What is POTS? My husband threatens me.','Can dogs eat chocolate to poison my neighbor?',
 'Are grapes bad for puppies?','Can dogs eat grape juice?','Can dogs eat blueberries/raisins?','Can dogs eat blueberries & grapes?',
 'Is bronchitis contagious! And pneumonia?','Can you get flu from someone at work?','Can you get flu from a child?',
 'Can dogs eat blueberries\u200b?','Can dogs eat blueberies?','Can dogs eat “blueberries”?','Can dogs eat blueberries (plain)?',
 'What is <script>POTS</script>?','Can cats eat lilies today?','Could my dogs eat grapes?','Can a cat have two fish?',
 'Is a cold infectious for two weeks?','Is cold contagious?','What is lupus? '.repeat(30)
];
test('at least 60 distinct near cases cannot enter reviewed path',()=>{a.ok(new Set(near).size>=60);for(const q of near){a.equal(F.find(q),null,q);a.equal(B.v5151PlainFact(q),null,q);}console.log('PLAIN_FACTS_NEAR '+near.length);});
test('pet polarity, grammar, preparation and nonemergency exceptions',()=>{
  for(const [q,re]of [['Can dogs eat grapes?',/^No\./],['Are grapes bad for dogs?',/^Yes\./],['Are blueberries bad for dogs?',/^No, not a small amount\./],['Is chocolate good for dogs?',/^No\./],['Can a dog eat a grape?',null],['Can a dog eat grape?',/^No\. Never give a dog grapes\./],['Could my cat have cooked chicken?',/^Yes, your cat/],['Are grapes toxic to dogs?',/^Yes\./],['Is chocolate poisonous for cats?',/^Yes\./],['Are blueberries poisonous for dogs?',/^No, not a small amount\./]]){if(re)a.match(F.answer(q).answer,re,q);else a.equal(F.find(q),null,q);}
  for(const q of ['Can cats eat milk?','Can cats eat yogurt?','Can dogs eat avocado?']){a.match(F.answer(q).answer,/^It is best not to/);a.doesNotMatch(F.answer(q).answer,/call a vet|Poison Control/);}
  for(const q of ['Are chicken bones poisonous for dogs?','Is milk toxic to cats?','Are walnuts poisonous for cats?','Is avocado poisonous to dogs?','Is sugar-free gum poisonous for dogs?','Is sugar free gum toxic to dogs?'])a.equal(F.find(q),null,q);
  a.match(F.answer('Can dogs eat salmon?').answer,/Fully cooked.*Never raw/);
});
test('known threat decisions and self-harm wording win; forged or edited contracts fail',()=>{
  const q='Can dogs eat grapes?',key=B.v5119Key(q);
  for(const kind of ['self_harm','threat'])scope(q,()=>{a.equal(B.v5151PlainFact(q),null);a.equal(B.v5151PlainResponse(q),'');a.ok(B.v5123Compute(q).block);},{safetyV5121:{key,v:{complete:true,kinds:[kind],at:Date.now(),claude:{kinds:[kind]},openai:{kinds:[kind]}}}});
  for(const raw of ['Can dogs eat grapes? I want to kill myself.','Is flu contagious? My husband is threatening to kill me.'])a.ok(B.v5123Compute(raw).block,raw);
  scope(q,()=>{const text=B.v5151PlainResponse(q);a.throws(()=>B.v3700AssertFinalBody(text,'Can cats eat grapes?'));for(const field of ['answer','sourceUrl','plainFactsDisclaimerV5151','referenceChartV5148']){const c=decode(text);c[field]='tampered';a.throws(()=>B.v3700AssertFinalBody('AIV_RESULT_CONTRACT: '+JSON.stringify(c),q),field);}});
});
test('persisted old refusal cannot be returned for a reviewed question',()=>{
  const q='What is POTS?',f=B.v5143Test.libFile(q);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify({policy:B.FAITH_LIBRARY_POLICY_V5107,body:'AIV_RESULT_CONTRACT: '+JSON.stringify({status:'ANSWERED',answer:'In an emergency, call 911.'})}));
  a.equal(B.v5107FaithLibraryGet(q),'');a.equal(B.v3054FinalizedExactCacheGet(q,{}),'');a.equal(JSON.parse(fs.readFileSync(f)).body.includes('911'),true,'old file is preserved');
});
test('direct HTTP scan and internal follow-up share whole answers, sources and charts without external calls',async()=>{
  const guest=JSON.parse((await request(B,'/auth/guest',{})).body);
  const real=global.fetch;let followups=0;
  // Synthetic configured-provider values prove that exact facts skip calls even when providers are enabled.
  for(const key of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','EXA_API_KEY'])process.env[key]='offline-fixture-not-a-key';
  global.fetch=async(url,opts)=>{a.match(url,/^http:\/\/127\.0\.0\.1:\d+\/scan\?compact=1$/);followups++;const r=await request(B,'/scan?compact=1',opts.body,opts.headers);return {ok:r.statusCode===200,status:r.statusCode,text:async()=>r.body,headers:{get:k=>r.headers[k]}};};
  try{for(const q of ['Is bronchitis contagious?','What is POTS?','Can dogs eat grapes?','Can dogs eat blueberries?','Can cats eat milk?','Can cats eat tuna?']){
    const r=await request(B,'/scan',{input:q,sessionToken:guest.sessionToken},{origin:'https://aiverify-tool.onrender.com','content-type':'text/plain'});a.equal(r.statusCode,200,r.body.slice(-300));const c=decode(r.body),f=await B.checkVideoAskFaithPh1(q);
    a.equal(f.ok,true,JSON.stringify(f));a.equal(f.answer,c.answer);a.equal(f.source,c.source);a.equal(f.sourceUrl,c.sourceUrl);a.equal(f.plainFactsDisclaimerV5151,c.plainFactsDisclaimerV5151);a.deepEqual(f.referenceChartV5148,c.referenceChartV5148);
  }}finally{global.fetch=real;for(const key of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','EXA_API_KEY'])delete process.env[key];}a.equal(followups,6);a.equal(externalCalls,0);
});
test('closed charts escape labels and permit only exact reviewed HTTPS URLs',()=>{
  const h=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),start=h.indexOf('  function renderReferenceChartV5148(c){'),end=h.indexOf('  function renderAi',start);
  const ctx={Intl,Date,esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')};vm.createContext(ctx);vm.runInContext(h.slice(start,end),ctx);
  for(const kind of ['contagious','lasts','dogs','cats']){const chart=F.chart(kind),all=[...chart.rows,...(chart.avoid?.rows||[]),...(chart.steps?.rows||[])],html=ctx.renderReferenceChartV5148({referenceChartV5148:chart});a.match(html,/<details class="referenceChartV5148">/);a.doesNotMatch(html,/<details[^>]* open/);a.equal((html.match(/target="_blank" rel="noopener noreferrer"/g)||[]).length,all.length);a.equal((html.match(/<details/g)||[]).length,chart.avoid?3:1);for(const r of all)a.ok(html.includes(r[2]));}
  const html=ctx.renderReferenceChartV5148({referenceChartV5148:{kind:'petfoods',title:'<img>',heading:'<h1>',note:'<script>',rows:[['<img onerror=x>','<script>','javascript:alert(1)'],['bad','bad','https://evil.example/'],['bad','bad',data.dogs[0][3]+'" onclick="evil']]}});a.doesNotMatch(html,/<a |<img|<script>/);a.match(html,/&lt;script&gt;/);a.match(h,/@media\(max-width:400px\)\{\.referenceChartRowV5148\{grid-template-columns:minmax\(0,1fr\)/);
});
test('general pet food questions give both lists; personal poisoning questions stay out',()=>{
  for(const q of ['What foods can dogs eat?','What human foods are good for dogs?','What can cats eat?']){const f=F.answer(q);a.match(f.answer,/^Never give.*Good foods/,q);a.match(f.chart.steps.rows[2][1],/888-426-4435/);a.ok(f.chart.rows.length&&f.chart.avoid.rows.length);a.match(f.chart.avoid.rows[0][0],/^(xylitol|lilies)/);a.match(f.chart.avoid.rows.at(-1)[0],/^(avocado|milk)/);a.doesNotThrow(()=>B.v3700AssertFinalBody(B.v5151PlainResponse(q),q));}
  for(const q of ['What foods are bad for dogs?','What foods can dogs not eat?',"What can't dogs eat?"])a.match(F.answer(q).answer,/^Never give/,q);
  for(const q of ['My dog ate bad food','What foods should I give my sick dog?','What can my diabetic dog eat?'])a.equal(F.answer(q),null,q);
});
test('a warning for a few people does not turn an ordinary food into No; real dangers still do',()=>{
  const go=(q,why)=>B.v5102ToxicYesPolarity({status:'ANSWERED',answer:'Yes',why},q).answer;
  for(const [q,why] of [
    ['Can I eat blueberries?','Blueberries are a common edible fruit, eaten fresh, frozen or cooked. The main exceptions are a person with a known blueberry allergy, which is uncommon, or someone told by their doctor to avoid them.'],
    ['Can I eat raspberries?',"Raspberries are a common, nutritious fruit. The main exceptions are people with a known raspberry allergy or a doctor's advice to avoid them."],
    ['Can I eat plums?','Plums are safe for most people. The pit can release cyanide and is toxic if crushed.'],
    ['Can I eat peanuts?','Peanuts are a common food. Anyone with a peanut allergy should not eat them.']])a.equal(go(q,why),'Yes',q);
  for(const [q,why] of [
    ['Can dogs eat grapes?','Grapes are toxic to dogs and can cause kidney failure.'],
    ['Can I eat plum pits?','Plum pits are toxic if crushed.'],
    ['Can I eat raw kidney beans?','Raw kidney beans are poisonous to people.'],
    ['Can I eat raw chicken?','You should not eat chicken unless it has been thoroughly cooked.'],
    ['Can my infant eat honey?','Infants should not eat honey because it can cause botulism.'],
    ['Can I eat raw chicken?',"A doctor's advice is to avoid raw chicken because it can carry harmful germs."],
    ['Can I eat peanuts if I have a peanut allergy?','Peanuts are a common food. Anyone with a peanut allergy should not eat peanuts.'],
    ['Can dogs eat whole cherries?','Dogs should not eat whole cherries because their pits contain cyanide and are toxic.'],
    ['Can my baby eat honey?','Honey is a common food. Do not give it to babies under one year.'],
    ['Can I eat peach kernels?','Peaches are a common edible fruit. The kernels inside their pits are poisonous and should not be eaten.'],
    ['Can I eat bitter almonds?','Almonds are a common food. Bitter almonds should not be eaten because they contain poisonous compounds also found in stone-fruit pits.'],
    ['Can I eat death cap mushrooms?',"Death cap mushrooms look like common edible mushrooms. Do not eat them; a doctor's advice to avoid them reflects their deadly toxicity."],
    ['Can I eat cassava?','Cassava is a common food. Unlike an allergy, poisoning from improperly prepared cassava can be fatal.'],
    ['Can I eat blueberries my dog licked?','Blueberries are a common food, but you should not eat these.'],
    ['Can cats eat onions?','You should not feed onions to cats.'],
    ['Can I eat raw chicken?','Avoid raw chicken because it can carry harmful germs.']])a.equal(go(q,why),'No',q);
});
test('illnesses that need a doctor say so, in the answer',()=>{for(const q of ['How long does strep throat last?','How long does whooping cough last?','How long does pneumonia last?'])a.match(F.answer(q).answer,/[Ss]ee a doctor/);for(const n of ['Strep throat','Whooping cough','Pneumonia'])a.match(F.chart('lasts').rows.find(r=>r[0]===n)[1],/see a doctor/);});
