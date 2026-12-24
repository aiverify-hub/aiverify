// V5146 (Cary, Dec 24, 2026): a question we cannot answer as asked gets a clearer question to tap, or what to add.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8'),page=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
const cut=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)));
function load(reply,opt={}){
  const x={process:{env:{}},setTimeout,clearTimeout,Promise,clean:v=>String(v==null?'':v).replace(/\s+/g,' ').trim(),envSecret:()=>'x',v5102EmergencyLine:q=>/chest pain|dying/i.test(q),v5116PersonHurtingPerson:()=>false,v5124HurtFixed:()=>false,v5108IsSafeTopic:t=>!!t&&t!=='none',
    extractJsonObjectFromText:t=>{try{return JSON.parse(t);}catch(_e){return null;}},v3700ContractLines:b=>({entries:JSON.parse(b).map(contract=>({contract}))}),
    v3002RewriteSerializedContracts:(b,f)=>JSON.stringify(JSON.parse(b).map(f)),v3700FinalizePublicBody:(q,b)=>JSON.parse(b).map(contract=>({contract})),calls:[]};
  x.v5102ClaudeTextRequest=async r=>{x.calls.push(r);if(opt.fail)throw new Error('down');return {ok:true,json:{output_text:JSON.stringify(reply)}};};
  vm.createContext(x);vm.runInContext(cut('const V5146_ADD=','async function v3700PublishInformationResponse('),x);
  x.run=async(q,c,topic='none')=>{const b=JSON.stringify([c]),seen=x.v5146Final(q,b);return seen?JSON.parse(x.v5146Add(q,b,await x.v5146Suggest(q,seen),topic,seen))[0]:c;};return x;
}
const S=' Answer using Scriptures.',bad={route:'request-boundary/unusable-input/v2929',answer:'AIVerify could not identify a meaningful claim or question.',summary:'s'};
test('a question we cannot answer gets one clearer question',async()=>{
  const x=load({suggest:'What do Scriptures say about sin?',add:[]}),ans='Scriptures do not name the act, because no specific conduct was described in your question.',c=await x.run('Did I sin?'+S,{route:'f',answer:ans});
  a.equal(c.tryAskingV5146,'What do Scriptures say about sin?');a.equal(c.answer,ans);a.equal(x.calls[0].input,'QUESTION: Did I sin?');
});
test('an accurate answer never gets another option under it (Cary, Dec 24)',async()=>{
  for(const [q,ans] of [['Am I praying wrong?'+S,'Scriptures do not describe one correct form of prayer, so you can come to God as you are.'],['Am I a good person?'+S,'No, Scriptures say all have sinned.'],['Is it a sin to eat pork?'+S,'Not settled: readers have conflicting interpretations.'],['Can I return it?','Usually yes, but the question does not say what it is.']]){const x=load({suggest:'Is there a correct way to pray?'}),c=await x.run(q,{route:'f',answer:ans});a.equal(c.tryAskingV5146||c.tryAddingV5146,undefined,q);a.equal(x.calls.length,0,q);}
});
test('something left out gets what to add, only in our own words',async()=>{
  const deal={route:'f',answer:'We cannot judge this.'},c=await load({suggest:'',add:['item','price','seller']}).run('Is this a good deal?',{...deal});
  a.equal(c.tryAddingV5146,'what it is, the price, and what kind of seller or company it is');a.equal(c.tryAskingV5146,undefined);
  for(const add of [['the sellers passport number'],['visit evil dot com'],'visit evil dot com',['__proto__','constructor'],{a:1}])a.equal((await load({suggest:'',add}).run('Is this a good deal?',{...deal})).tryAddingV5146,undefined);
});
test('missing context never stays a dead end, even with no helper',async()=>{
  for(const answer of ['We cannot tell.','Unclear','We cannot say, because the question does not name the item.','There is not enough context.','No one can tell from this question.'])for(const x of [load({},{fail:true}),load({suggest:'',add:[]})])a.equal((await x.run('Will it fit?',{route:'f',answer})).tryAddingV5146,'exactly what you are asking about, with any details that matter',answer);
});
test('private, legal, money and health matters get no suggestion; an unknown subject gets only our own words',async()=>{
  for(const q of ['Should I plead guilty?','Should I buy stocks on margin?','Is my rash serious?','Should I sue him?','Is this lump bad?','Did he hit her?']){const x=load({suggest:'Is there a correct way to pray?'});const c=await x.run(q,{route:'f',answer:'We cannot tell.'});a.equal(c.tryAskingV5146,undefined,q);a.equal(c.tryAddingV5146,undefined,q);a.equal(x.calls.length,0,q);}
  for(const topic of [null,undefined,'state_rule','medical'])a.equal((await load({suggest:'Is there a correct way to pray?'}).run('Did I sin?',{route:'f',answer:'We cannot tell.'},topic===undefined?null:topic)).tryAskingV5146,undefined,String(topic));
  for(const s of ['What are the benefits of pleading guilty?','What are the benefits of buying stocks on margin?','What makes a rash serious?','Should people visit evil dot com?'])a.equal(load({}).v5146Clean(s,'q'),'',s);
});
test('the helper has five seconds in all',()=>{a.match(src,/Promise\.race\(\[ask,late\]\)/);});
test('no suggestion when the question is clear, answered plainly, or someone may need help',async()=>{
  for(const [q,ans] of [['What is the capital of France?','Paris'],['Should I forgive him?'+S,'Yes, forgive.'],['Am I dying?','We cannot tell.'],['Is this ad a scam? Everything in quotation marks below was copied from the ad.','We cannot tell.'],['Find the official form and its official download page for: it','We cannot tell.']]){const x=load({suggest:'Is there a correct way to pray?'});const c=await x.run(q,{route:'f',answer:ans});a.equal(c.tryAskingV5146,undefined,q);a.equal(x.calls.length,0,q);}
  a.equal((await load({suggest:'What makes a rash itch?'}).run('Is it bad?',{route:'f',answer:'We cannot tell.'},'medical')).tryAskingV5146,undefined);
});
test('a dead end never stays a dead end, even when the helper is down',async()=>{
  for(const x of [load({suggest:'',add:''}),load({},{fail:true})]){const c=await x.run('asdf qwer',Object.assign({},bad));a.equal(c.answer,'We could not tell what this is asking. Please try saying it another way.');a.match(c.why,/short, complete question/);}
  const c=await load({suggest:'Is there a correct way to pray?'}).run('praying me wrong',Object.assign({},bad));a.equal(c.answer,'We could not tell what this is asking.');a.equal(c.why,'');
});
test('a suggestion is one plain question, never about a person, health or law',()=>{
  const x=load({});for(const t of ['Am I praying well?','Is he lying?','What dose of medicine works?','Is there a cure for cancer?','No question here','Click http://x.test?','Is it <b>bold</b>?'])a.equal(x.v5146Clean(t,'q'),'',t);
  a.equal(x.v5146Clean('What does Scripture say about forgiveness?','q'),'What do Scriptures say about forgiveness?');a.equal(x.v5146Clean('Is there a correct way to pray?','is there a correct way to pray'),'');
});
test('real sentences are not taken for keyboard mashing, and nonsense still is',()=>{
  const g=cut('function looksLikeGibberishInput(','function looksLikeGenericCommandOnly('),x={clean:v=>String(v)};for(const n of [...new Set(g.match(/\b(?:looksLike|is)[A-Z]\w+(?=\()/g))])if(n!=='looksLikeGibberishInput')x[n]=()=>false;x.looksLikeGibberishToken=()=>false;vm.createContext(x);vm.runInContext(g,x);
  for(const q of ['Am I praying the wrong way? Answer using Scriptures.','Am I a good person? Answer using Scriptures.','I am faint Answer using Scriptures.'])a.equal(x.looksLikeGibberishInput(q),false,q);
  for(const q of ['florb glorb blorg','aaaa eeee iiii','zaza zizi zuzu'])a.equal(x.looksLikeGibberishInput(q),true,q);
});
test('the page shows the suggestion as a button that asks it, and what to add as words',()=>{
  a.match(page,/data-try-asking="'\+esc\(tryAsking\)/);a.match(page,/ask again and include '\+esc\(tryAdding\)/);a.match(page,/closest\('\[data-try-asking\]'\)[\s\S]{0,300}el\('analyzeBtn'\)\.disabled[\s\S]{0,200}newAnalyze\(\)/);
});
