'use strict';
// Deterministic local text comparison. No AI, network, evaluation of input, or saved queries.
const scriptures = require('./scriptures/scriptures.cjs');
const sayings = require('./words-check-sayings.cjs');
const modern = require('./words-check-modern.cjs');
const ANSWERS = Object.freeze({
  EXACT: 'Yes. These words are in Scriptures, word for word.',
  PART: 'These words are there, as part of a longer sentence. Read the whole verse.',
  CLOSE: 'Yes, in other words. Here is how Scriptures say it.',
  NOTFOUND: 'Not found word for word. Another translation may say it differently.',
  NONE: 'No. These exact words are not in Scriptures we searched.'
});
const SCOPE = 'Searched word for word in the 1769 English text with the Apocrypha, 1 Enoch and Jubilees. Other translations may use different words.';
const FORMS = Object.freeze({thou:'you',thee:'you',ye:'you',thy:'your',thine:'your',hath:'has',hast:'have',shalt:'will',shall:'will',art:'are',doth:'does',dost:'do',unto:'to',goeth:'goes',cometh:'comes',saith:'says',giveth:'gives',taketh:'takes',maketh:'makes',knoweth:'knows',loveth:'loves',hateth:'hates',keepeth:'keeps',seeketh:'seeks',findeth:'finds',asketh:'asks',believeth:'believes',liveth:'lives',abideth:'abides',walketh:'walks',speaketh:'speaks',heareth:'hears',seeth:'sees',doeth:'does',bringeth:'brings',beareth:'bears',eateth:'eats',drinketh:'drinks',feareth:'fears',worketh:'works',sleepeth:'sleeps',answereth:'answers'});
const MORE_FORMS=Object.freeze({leadeth:'leads',restoreth:'restores',turneth:'turns',stirreth:'stirs',sharpeneth:'sharpens',withereth:'withers',fadeth:'fades',receiveth:'receives',knocketh:'knocks',soweth:'sows',strengtheneth:'strengthens',careth:'cares',neighbour:'neighbor',neighbours:'neighbors',labour:'labor',labours:'labors',honour:'honor',honours:'honors',whosoever:'whoever',whatsoever:'whatever',hid:'hidden',nigh:'near'});
const COMPOUNDS=new Set(['today','forever','everyone','everything']);
const canonical = w => FORMS[w] || MORE_FORMS[w] || w;
// Only grammatical words may vary freely; nouns, verbs, denials and numbers stay anchored.
const SMALL = new Set('a an the and of to in on at for from with as by is are was were be been being i me my we us our you your he him his she her it its they them their this that these those who whom which so then there here has have had do does did'.split(' '));
const STOP = new Set('a an the and or but of to in on at for from with as by is are was were be been being i me my we us our you your he him his she her it its they them their this that these those who whom which what when where how so then there here all any some will has have had do does did said says god lord man men'.split(' '));
const SENSITIVE = new Set('no not never neither nor without only except unless nothing none nobody always every'.split(' '));
// Apostrophes join a word; other punctuation and brackets separate words, never remove their contents.
function tokens(text) {
  return [...String(text).replace(/['’‘]/g, '').matchAll(/[\p{L}\p{N}]+/gu)].map(m => ({word:m[0].toLowerCase(), start:m.index, end:m.index+m[0].length}));
}
function normalize(text) { return tokens(text).map(t => t.word).join(' '); }
function prepare(raw) {
  if (typeof raw !== 'string' || raw.length > 2000) throw new RangeError('Enter 1 to 60 words (up to 2,000 characters).');
  // Only one quoted span with a Scripture-related wrapper is unambiguous.
  const quoted=[...raw.matchAll(/"([^"]*)"|“([^”]*)”|‘([\s\S]*?)’(?!\p{L})|(?<!\p{L})'([\s\S]*?)'(?!\p{L})/gu)];
  if(quoted.length===1){const q=quoted[0],rest=raw.slice(0,q.index)+raw.slice(q.index+q[0].length);if(/\b(?:bible|scriptures?|verses?)\b/i.test(rest))raw=q.slice(1).find(x=>x!==undefined);}
  let words = raw.trim().replace(/^["“”'‘’\s]+|["“”'‘’\s]+$/g, '');
  words = words.replace(/^(?:(?:is|are)\s+(?:(?:this|these|the following)\s+)?(?:words?|phrase|saying)\s+in\s+(?:the\s+)?(?:bible|scriptures)\s*[?:,–—-]*\s*)/i, '');
  words = words.replace(/^(?:is|are)\s+(.+?)\s+in\s+(?:the\s+)?(?:bible|scriptures)\s*\?*$/i, '$1');
  words = words.replace(/^(?:where\s+in\s+(?:the\s+)?(?:bible|scriptures?)\s+does\s+it\s+say|does\s+(?:the\s+)?(?:bible|scriptures?)\s+say|what\s+verse\s+says|is\s+it\s+true\s+(?:the\s+)?(?:bible|scriptures?)\s+says)\s+(.+?)\s*\?*$/i,'$1');
  words = words.replace(/^who\s+said\s+(.+?)\s+in\s+(?:the\s+)?(?:bible|scriptures?)\s*\?*$/i,'$1');
  words = words.replace(/^["“”'‘’\s]+|["“”'‘’\s]+$/g, '').trim();
  const ws = tokens(words).map(t => t.word);
  if (ws.length < 1 || ws.length > 60) throw new RangeError('Enter 1 to 60 words (up to 2,000 characters).');
  return {words, ws};
}
// The words of one chapter in packed number lists. One small object per word (about a million of them) used
// over 100 MB of the live server's memory; at() and slice() make the same objects only when they are needed.
const LIST=[],CANON=[],IDS=new Map();
function wordId(w){let id=IDS.get(w);if(id===undefined){id=LIST.length;if(id>=65536)throw Error('Local text has too many different words.');IDS.set(w,id);LIST.push(w);CANON.push('');CANON[id]=LIST[wordId(canonical(w))];}return id;}
class Words{
  constructor(ts){this.length=ts.length;this.id=Uint16Array.from(ts,t=>wordId(t.word));this.start=Uint32Array.from(ts,t=>t.start);this.end=Uint32Array.from(ts,t=>t.end);this.vi=Uint16Array.from(ts,t=>t.vi);}
  at(i){const id=this.id[i];return {word:LIST[id],start:this.start[i],end:this.end[i],vi:this.vi[i],c:CANON[id]};}
  slice(a,b){const out=[];for(let i=a;i<Math.min(b,this.length);i++)out.push(this.at(i));return out;}
}
let INDEX;
function index() {
  if (INDEX) return INDEX;
  const data=scriptures.load(), chapters=[], posts=new Map(), frequencies=new Map();
  const pack=ch=>{if(ch&&Array.isArray(ch.ts))ch.ts=new Words(ch.ts);};
  const collectionCounts={main:0,apocrypha:0,enoch:0,jubilees:0};
  for (const key of data.order) {
    const [code, cv]=key.split(' '), [chapter, verse]=cv.split(':').map(Number);
    const tier=scriptures.BOOKS.find(b=>b[0]===code)[2];
    collectionCounts[code==='ENO'?'enoch':code==='JUB'?'jubilees':tier===1?'main':'apocrypha']++;
    let ch=chapters.at(-1);
    if (!ch || ch.code!==code || ch.chapter!==chapter) {
      pack(ch);ch={code,chapter,tier,verses:[],text:'',ts:[]};chapters.push(ch);
    }
    const text=data.verses.get(key).replace(/[\[\]]/g,''), vi=ch.verses.length;
    const offset=ch.text.length;
    ch.verses.push({ref:scriptures.bookName(code)+' '+cv,code,tier:ch.tier,text,verse});
    // Offsets refer to the apostrophe-free text used by the tokenizer.
    const plain=text.replace(/['’‘]/g,'');
    for(const t of tokens(plain)) ch.ts.push({word:t.word,start:t.start+offset,end:t.end+offset,vi});
    ch.text+=plain+' ';
  }
  pack(chapters.at(-1));
  // Fail visibly if a bundled collection is incomplete instead of returning false NONEs.
  for(const [name,n] of Object.entries({main:31102,apocrypha:5720,enoch:1011,jubilees:1758}))if(collectionCounts[name]!==n)throw Error('Incomplete local Scripture collection: '+name);
  chapters.sort((a,b)=>a.tier-b.tier);
  chapters.forEach((ch,ci)=>{
    if(ch.ts.length>=65536)throw Error('Local chapter exceeds position index.');
    const ts=ch.ts.slice(0,ch.ts.length);
    ch.normal=' '+ts.map(t=>t.word).join(' ')+' ';
    ch.canonical=' '+ts.map(t=>t.c).join(' ')+' ';
    let offset=1,canonicalOffset=1;
    ch.starts=Uint32Array.from(ts,t=>{const at=offset;offset+=t.word.length+1;return at;});
    ch.canonicalStarts=Uint32Array.from(ts,t=>{const at=canonicalOffset;canonicalOffset+=t.c.length+1;return at;});
    ts.forEach((t,ti)=>{if(STOP.has(t.c))return;let p=posts.get(t.c);if(!p)posts.set(t.c,p=[]);p.push(ci*65536+ti);});
    for(const w of new Set(ts.map(t=>t.c)))frequencies.set(w,(frequencies.get(w)||0)+1);
  });
  for(const [w,p] of posts)posts.set(w,Uint32Array.from(p));
  return INDEX={chapters,posts,frequencies};
}
function passage(ch,start,end) {
  const first=ch.ts.at(start),last=ch.ts.at(end-1),verses=ch.verses.slice(first.vi,last.vi+1);
  const before=ch.text.slice(start?ch.ts.end[start-1]:0,first.start);
  const after=ch.text.slice(last.end,end<ch.ts.length?ch.ts.start[end]:ch.text.length);
  const wholeVerse=(start===0||ch.ts.vi[start-1]!==first.vi)&&(end===ch.ts.length||ch.ts.vi[end]!==last.vi);
  const part=!wholeVerse&&(!(start===0 || /[.!?]/.test(before)) || !/[.!?]/.test(after));
  return {reference:verses[0].ref+(verses.length>1?'-'+verses.at(-1).verse:''),text:verses.map(v=>v.text).join(' '),verses,part};
}
// Levenshtein alignment also supplies every changed/added/omitted word for display.
function align(q, ts) {
  const d=Array.from({length:q.length+1},()=>new Uint8Array(ts.length+1));
  const split=(i,j)=>i>0&&j>1&&COMPOUNDS.has(q[i-1])&&q[i-1]===ts[j-2].word+ts[j-1].word;
  const joined=(i,j)=>i>1&&j>0&&COMPOUNDS.has(ts[j-1].word)&&ts[j-1].word===q[i-2]+q[i-1];
  for(let i=0;i<=q.length;i++)d[i][0]=i;
  for(let j=0;j<=ts.length;j++)d[0][j]=j;
  for(let i=1;i<=q.length;i++)for(let j=1;j<=ts.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(canonical(q[i-1])===ts[j-1].c?0:1),split(i,j)?d[i-1][j-2]:255,joined(i,j)?d[i-2][j-1]:255);
  let i=q.length,j=ts.length;const changes=[],matched=[];
  while(i||j){
    if(split(i,j)&&d[i][j]===d[i-1][j-2]){matched.push(canonical(q[i-1]));changes.push({yours:q[i-1],scriptures:ts[j-2].word+' '+ts[j-1].word});i--;j-=2;continue;}
    if(joined(i,j)&&d[i][j]===d[i-2][j-1]){matched.push(canonical(q[i-2]),canonical(q[i-1]));changes.push({yours:q[i-2]+' '+q[i-1],scriptures:ts[j-1].word});i-=2;j--;continue;}
    if(i&&j&&d[i][j]===d[i-1][j-1]+(canonical(q[i-1])===ts[j-1].c?0:1)){
      if(canonical(q[i-1])===ts[j-1].c)matched.push(canonical(q[i-1]));
      if(q[i-1]!==ts[j-1].word)changes.push({yours:q[i-1],scriptures:ts[j-1].word});i--;j--;
    }else if(i&&d[i][j]===d[i-1][j]+1){changes.push({yours:q[--i],scriptures:''});}
    else changes.push({yours:'',scriptures:ts[--j].word});
  }
  return {distance:d[q.length][ts.length],changes:changes.reverse(),matched:new Set(matched)};
}
function smallChange(d){
  const q=canonical(d.yours),s=canonical(d.scriptures);
  if(q===s)return true;
  if(COMPOUNDS.has(q.replace(/ /g,''))&&q.replace(/ /g,'')===s.replace(/ /g,''))return true;
  if((!q||SMALL.has(q))&&(!s||SMALL.has(s)))return true;
  // Regular singular/plural spelling is a small lexical change. Unreviewed
  // content substitutions (life -> death, earth -> cheese) are not evidence.
  return q.length>4&&s.length>4&&(q+'s'===s||s+'s'===q);
}
function reviewedMatch(ws, list) {
  const key=ws.join(' ');
  const entries=Object.entries(list);
  const exact=entries.find(([phrase])=>normalize(phrase)===key);
  if(exact)return exact;
  const matches=entries.filter(([phrase])=>{
    const ts=tokens(phrase).map(t=>({...t,c:canonical(t.word)}));
    if(Math.abs(ws.length-ts.length)>2)return false;
    const a=align(ws,ts);
    return a.distance<=2&&a.changes.every(d=>{
      const q=canonical(d.yours),s=canonical(d.scriptures);
      if(q===s)return true;
      // These two reviewed saying variants do not change their meaning.
      if((q==='goes'&&s==='comes')||(q==='comes'&&s==='goes'))return true;
      if((q==='close'&&s==='next')||(q==='next'&&s==='close'))return true;
      return (!q||SMALL.has(q))&&(!s||SMALL.has(s));
    });
  });
  // Never choose between different reviewed references on a fuzzy tie.
  return matches.length&&new Set(matches.map(m=>m[1])).size===1?matches[0]:null;
}
function closeMatch(ws, ix) {
  // Known grammatical forms alone may match short commands. Require either a
  // complete verse/sentence or two distinctive words, never just common glue words.
  const phrase=' '+ws.map(canonical).join(' ')+' ';
  const distinctive=[...new Set(ws.map(canonical))].filter(w=>!STOP.has(w));
  for(const ch of ix.chapters){
    let pos=ch.canonical.indexOf(phrase);
    while(pos>=0){
      const start=ch.canonicalStarts.indexOf(pos+1),end=start+ws.length,p=passage(ch,start,end);
      const wholeVerse=start===ch.ts.vi.indexOf(ch.ts.vi[start])&&(end===ch.ts.length||ch.ts.vi[end]!==ch.ts.vi[end-1]);
      if(distinctive.length>=2||(distinctive.length>=1&&(!p.part||wholeVerse)))return {...p,differences:align(ws,ch.ts.slice(start,end)).changes};
      pos=ch.canonical.indexOf(phrase,pos+1);
    }
  }
  const uncommon=[...new Set(ws.map(canonical))].filter(w=>!STOP.has(w)&&(ix.frequencies.get(w)||0)<ix.chapters.length*.35);
  if(uncommon.length<2)return null;
  const anchors=uncommon.filter(w=>ix.posts.has(w)).sort((a,b)=>ix.posts.get(a).length-ix.posts.get(b).length).slice(0,2);
  if(anchors.length<2)return null;
  const maxChanges=Math.min(2,Math.floor(ws.length*.2)), candidates=new Map();
  const splitWords=ws.filter(w=>COMPOUNDS.has(w)).length;
  const spanAllowance=maxChanges+splitWords;
  const queryCounts=new Map();for(const w of ws.map(canonical))queryCounts.set(w,(queryCounts.get(w)||0)+1);
  for(const anchor of anchors)for(let qi=0;qi<ws.length;qi++)if(canonical(ws[qi])===anchor){
    for(const position of ix.posts.get(anchor)){
      const ci=Math.floor(position/65536),ti=position%65536;
      for(let delta=-spanAllowance;delta<=spanAllowance;delta++){
        const start=ti-qi+delta;if(start>=0)candidates.set(ci+':'+start,[ci,start]);
      }
    }
  }
  const good=[];
  for(const [ci,start] of candidates.values()){
    const ch=ix.chapters[ci];
    for(let length=Math.max(1,ws.length-maxChanges);length<=ws.length+spanAllowance;length++){
      if(start+length>ch.ts.length)continue;
      const ts=ch.ts.slice(start,start+length),counts=new Map();
      for(const t of ts)counts.set(t.c,(counts.get(t.c)||0)+1);
      let missing=0;for(const [w,n] of queryCounts)missing+=Math.max(0,n-(counts.get(w)||0));
      if(missing>maxChanges+splitWords)continue; // Cheap lower bound before the ordered alignment.
      const a=align(ws,ts);
      if(a.distance>maxChanges)continue;
      const weight=w=>Math.log(1+ix.chapters.length/(ix.frequencies.get(w)||1));
      if(uncommon.filter(w=>a.matched.has(w)).length<2 || uncommon.reduce((n,w)=>n+(a.matched.has(w)?weight(w):0),0)/uncommon.reduce((n,w)=>n+weight(w),0)<.65)continue;
      // A changed denial, quantifier or number is not merely modern wording.
      if(a.changes.some(c=>[c.yours,c.scriptures].some(w=>SENSITIVE.has(w)||/^\d+$/.test(w))))continue;
      if(!a.changes.every(smallChange))continue;
      good.push({ci,start,length,...a,signature:ts.map(t=>t.c).join(' ')});
    }
  }
  good.sort((a,b)=>a.distance-b.distance||a.ci-b.ci||a.start-b.start);
  if(!good.length)return null;
  const best=good[0];
  // Tied overlapping windows are one passage; tied different passages with different wording are uncertain.
  if(good.some(g=>g.distance===best.distance&&g.signature!==best.signature&&(g.ci!==best.ci||g.start+g.length<=best.start||best.start+best.length<=g.start)))return null;
  return {...passage(ix.chapters[best.ci],best.start,best.start+best.length),differences:best.changes};
}
function checkWords(raw, book) {
  const prepared=prepare(raw);
  if(prepared.ws.length===1)return require('./words-concordance.cjs').concordance(prepared.words,prepared.ws[0],book);
  const {words,ws}=prepare(raw),ix=index(),places=[],needle=' '+ws.join(' ')+' ';
  let count=0;
  for(const ch of ix.chapters){
    const seen=new Map();let pos=ch.normal.indexOf(needle);
    while(pos>=0){
      const start=ch.starts.indexOf(pos+1),end=start+ws.length;
      const p=passage(ch,start,end),key=p.reference;
      if(!seen.has(key)){seen.set(key,p);count++;places.push(p);}
      else if(!p.part)seen.get(key).part=false;
      pos=ch.normal.indexOf(needle,pos+1);
    }
  }
  const base={ok:true,words,status:'NOTFOUND',part:false,count:0,places:[],answer:ANSWERS.NOTFOUND,scope:SCOPE,invitation:'Read it and decide for yourself.'};
  if(count){places.sort((a,b)=>Number(a.part)-Number(b.part));const part=places.every(p=>p.part);return {...base,status:'EXACT',part,count,places:places.slice(0,5),answer:ANSWERS[part?'PART':'EXACT']};}
  const saying=reviewedMatch(ws,sayings);
  if(saying)return {...base,status:'NONE',answer:ANSWERS.NONE,related:saying[1]?scriptures.lookup(saying[1]):[]};
  const known=reviewedMatch(ws,modern);
  if(known){const verses=scriptures.lookup(known[1]);if(!verses.length)throw Error('Missing reviewed Scripture reference: '+known[1]);return {...base,status:'CLOSE',count:1,places:[{reference:known[1],text:verses.map(v=>v.text).join(' '),verses,part:false}],answer:ANSWERS.CLOSE};}
  const close=closeMatch(ws,ix);
  if(close)return {...base,status:'CLOSE',part:close.part,count:1,places:[close],answer:ANSWERS.CLOSE};
  return base;
}
// Every verse holding one word, in the order of the text: [verse, times].
function versesWith(word){
  const ix=index(),id=IDS.get(word),out=[];if(id===undefined)return out;
  for(const ch of ix.chapters){let vi=-1;for(let i=ch.ts.id.indexOf(id);i>=0;i=ch.ts.id.indexOf(id,i+1)){if(ch.ts.vi[i]!==vi){vi=ch.ts.vi[i];out.push([ch.verses[vi],0,ch.chapter]);}out.at(-1)[1]++;}}
  return out;
}
module.exports={versesWith,checkWords,prepare,normalize,ANSWERS,SCOPE,warmIndex:index};
