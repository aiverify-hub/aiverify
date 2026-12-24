// V5146 (Cary, Dec 24, 2026): when we cannot answer, one plain line asks for it another way. No AI hints.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8'),page=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
const cut=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)));
const x={v5102EmergencyLine:q=>/chest pain|dying/i.test(q),v5116PersonHurtingPerson:q=>/hit/i.test(q),v5124HurtFixed:()=>false,v5108IsSafeTopic:t=>!!t&&!['none','state_rule','local_rule'].includes(t),
  v3002RewriteSerializedContracts:(b,f)=>JSON.stringify(JSON.parse(b).map(f)),v3700FinalizePublicBody:(q,b)=>JSON.parse(b).map(contract=>({contract}))};
vm.createContext(x);vm.runInContext(cut('const V5146_AGAIN=','async function v3700PublishInformationResponse('),x);
const run=(q,answer,o={})=>JSON.parse(x.v5146Again(q,JSON.stringify([{route:o.route||'f',answer,summary:'s'}]),o.topic))[0];
test('when we cannot answer, the plain line is added and the answer stays',()=>{
  for(const s of ['We cannot tell.','Unclear','We cannot say, because the question does not name the item.','There is not enough context.','Scriptures do not name the act, because no specific conduct was described in your question.','The question doesn\'t say what item you mean.']){const c=run('Will it fit?',s);a.equal(c.askAgainV5146,true,s);a.equal(c.answer,s);}
});
test('an accurate answer never gets anything under it',()=>{
  for(const s of ['Scriptures do not describe one correct form of prayer, so you can come to God as you are.','No, Scriptures say all have sinned.','Not settled: readers have conflicting interpretations.','Usually yes, but the question does not say what it is.','Paris','No one can tell you the exact date of the return of Jesus.','No one knows the day or the hour.'])a.equal(run('Am I praying wrong?',s).askAgainV5146,undefined,s);
});
test('someone in danger never sees it',()=>{
  a.equal(run('Is my chest pain serious?','We cannot tell.').askAgainV5146,undefined);a.equal(run('Did he hit her?','We cannot tell.').askAgainV5146,undefined);a.equal(run('Is it bad?','We cannot tell.',{topic:'medical'}).askAgainV5146,undefined);
});
test('words we cannot read get the same line, not a dead end',()=>{
  a.equal(run('asdf qwer','old',{route:'request-boundary/unusable-input/v2929'}).answer,'We could not tell what this is asking. Please try asking it another way, with a little more detail.');
});
test('more than one result, or a failure, changes nothing',()=>{
  const two=JSON.stringify([{answer:'We cannot tell.'},{answer:'We cannot tell.'}]);a.equal(x.v5146Again('Will it fit?',two),two);a.equal(x.v5146Again('Will it fit?','not json'),'not json');
});
test('real sentences are not taken for keyboard mashing, and nonsense still is',()=>{
  const g=cut('function looksLikeGibberishInput(','function looksLikeGenericCommandOnly('),y={clean:v=>String(v)};for(const n of [...new Set(g.match(/\b(?:looksLike|is)[A-Z]\w+(?=\()/g))])if(n!=='looksLikeGibberishInput')y[n]=()=>false;y.looksLikeGibberishToken=()=>false;vm.createContext(y);vm.runInContext(g,y);
  for(const q of ['Am I praying the wrong way? Answer using Scriptures.','Am I a good person? Answer using Scriptures.','I am faint Answer using Scriptures.','Compare electric cars.','Explain photosynthesis.','Mississippi'])a.equal(y.looksLikeGibberishInput(q),false,q);
  for(const q of ['asdf qwer','xkcdvbnm','bcdfgh'])a.equal(y.looksLikeGibberishInput(q),true,q);
});
test('the page shows only our own fixed words',()=>{a.match(page,/c\.askAgainV5146===true[^\n]*For a fuller answer, try asking it another way, with a little more detail\./);});
