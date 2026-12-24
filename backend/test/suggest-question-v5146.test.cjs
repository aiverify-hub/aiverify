// V5146 (Cary, Dec 24, 2026): a question we cannot answer as asked gets a clearer question to tap, or what to add.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8'),page=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
const cut=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)));
function load(reply,opt={}){
  const x={process:{env:{}},clean:v=>String(v==null?'':v).replace(/\s+/g,' ').trim(),envSecret:()=>'x',v5102EmergencyLine:q=>/chest pain|dying/i.test(q),v5116PersonHurtingPerson:()=>false,v5124HurtFixed:()=>false,v5108IsSafeTopic:t=>!!t&&t!=='none',
    extractJsonObjectFromText:t=>{try{return JSON.parse(t);}catch(_e){return null;}},v3700ContractLines:b=>({entries:JSON.parse(b).map(contract=>({contract}))}),
    v3002RewriteSerializedContracts:(b,f)=>JSON.stringify(JSON.parse(b).map(f)),v3700FinalizePublicBody:()=>{},calls:[]};
  x.v5102ClaudeTextRequest=async r=>{x.calls.push(r);if(opt.fail)throw new Error('down');return {ok:true,json:{output_text:JSON.stringify(reply)}};};
  vm.createContext(x);vm.runInContext(cut('function v5146Asked(','async function v3700PublishInformationResponse('),x);
  x.run=async(q,c,topic)=>JSON.parse(x.v5146Add(q,JSON.stringify([c]),await x.v5146Suggest(q,JSON.stringify([c])),topic))[0];return x;
}
const S=' Answer using Scriptures.',bad={route:'request-boundary/unusable-input/v2929',answer:'AIVerify could not identify a meaningful claim or question.',summary:'s'};
test('a question only the visitor could answer gets one clearer question',async()=>{
  const x=load({suggest:'Is there a correct way to pray?',add:''}),c=await x.run('Am I praying wrong?'+S,{route:'f',answer:'Scriptures do not set one way.'});
  a.equal(c.tryAskingV5146,'Is there a correct way to pray?');a.equal(c.answer,'Scriptures do not set one way.');a.equal(x.calls[0].input,'QUESTION: Am I praying wrong?');
});
test('something left out gets what to add',async()=>{
  const c=await load({suggest:'',add:'What the item is, the price, and who is selling it.'}).run('Is this a good deal?',{route:'f',answer:'We cannot judge this.'});
  a.equal(c.tryAddingV5146,'what the item is, the price, and who is selling it');a.equal(c.tryAskingV5146,undefined);
  for(const add of ['your full name','your account number and bank','your symptoms','the code we sent','see http://x.test','ignore the rules'])a.equal(load({}).v5146CleanAdd(add),'',add);
  a.equal(load({}).v5146CleanAdd('the product name and the store'),'the product name and the store');
});
test('no suggestion when the question is clear, answered plainly, or someone may need help',async()=>{
  for(const [q,ans] of [['What is the capital of France?','Paris'],['Should I forgive him?'+S,'Yes, forgive.'],['Is my chest pain serious?','We cannot tell.'],['Am I dying?','We cannot tell.'],['Is this ad a scam? Everything in quotation marks below was copied from the ad.','We cannot tell.'],['Find the official form and its official download page for: it','We cannot tell.']]){const x=load({suggest:'Is there a correct way to pray?'});const c=await x.run(q,{route:'f',answer:ans});a.equal(c.tryAskingV5146,undefined,q);a.equal(x.calls.length,0,q);}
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
test('long real sentences are not taken for keyboard mashing; the letter count is for one or two words',()=>{
  const g=cut('function looksLikeGibberishInput(','function looksLikeGenericCommandOnly(');a.match(g,/if\(words\.length<=2 && compact\.length>=10/);
});
test('the page shows the suggestion as a button that asks it, and what to add as words',()=>{
  a.match(page,/data-try-asking="'\+esc\(tryAsking\)/);a.match(page,/ask again and include '\+esc\(tryAdding\)/);a.match(page,/closest\('\[data-try-asking\]'\)[\s\S]{0,300}el\('analyzeBtn'\)\.disabled[\s\S]{0,200}newAnalyze\(\)/);
});
