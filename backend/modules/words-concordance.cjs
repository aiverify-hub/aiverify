'use strict';
const S=require('./scriptures/scriptures.cjs'),{spelling,NAME_FORMS}=require('./words-spellings.cjs');
let vocabulary;
function entries(){
 if(vocabulary)return vocabulary;
 const data=S.load(),out=new Map(),counts={main:0,apocrypha:0,enoch:0,jubilees:0};
 for(const key of data.order){
  const [code,cv]=key.split(' '),book=S.BOOKS.find(b=>b[0]===code),collection=code==='ENO'?'enoch':code==='JUB'?'jubilees':book[2]===1?'main':'apocrypha';counts[collection]++;
  const text=data.verses.get(key),freq=new Map();
  for(const m of text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)){const w=m[0].replace(/['’]/g,'').toLowerCase();freq.set(w,(freq.get(w)||0)+1);}
  for(const [word,count]of freq){if(!out.has(word))out.set(word,[]);out.get(word).push({code,collection,reference:(code==='PSA'?'Psalm':book[1])+' '+cv,text,count});}
 }
 for(const [k,n]of Object.entries({main:31102,apocrypha:5720,enoch:1011,jubilees:1758}))if(counts[k]!==n)throw Error('Incomplete local Scripture collection: '+k);
 vocabulary=out;return out;
}
function groups(word,book){
 const rows=entries().get(word)||[];
 return ['main','apocrypha','enoch','jubilees'].map(key=>{
  const all=rows.filter(r=>r.collection===key),books=S.BOOKS.map(b=>({code:b[0],name:b[1],count:all.filter(r=>r.code===b[0]).reduce((n,r)=>n+r.count,0)})).filter(b=>b.count);
  return {key,label:{main:'66 books',apocrypha:'Apocrypha',enoch:'1 Enoch',jubilees:'Jubilees'}[key],count:all.reduce((n,r)=>n+r.count,0),verseCount:all.length,books,places:all.length<=12?all:book?all.filter(r=>r.code===book):[]};
 });
}
function concordance(words,word,book){
 if(book!==undefined&&(typeof book!=='string'||!S.BOOKS.some(b=>b[0]===book)))throw new RangeError('Choose a book from the list.');
 const ix=entries(),searchedWord=spelling(word,w=>ix.has(w)),collections=groups(searchedWord,book),main=collections[0];
 const names=NAME_FORMS.find(a=>a.includes(word))||[];
 const otherForms=names.filter(w=>w!==word).map(w=>({word:w,collections:groups(w,book)}));
 const spellingNote=searchedWord!==word?words[0].toUpperCase()+words.slice(1)+' is spelled '+(words[0]===words[0].toUpperCase()?searchedWord[0].toUpperCase()+searchedWord.slice(1):searchedWord)+' in this text. ':'';
 const found=collections.some(c=>c.count);
 return {ok:true,mode:'word',words,searchedWord,status:found?'EXACT':'NONE',part:false,count:main.count,places:main.places,collections,otherForms,book:book||'',answer:spellingNote+(found?'Found '+main.count.toLocaleString('en-US')+' times in the 66 books.':'This word was not found. Please check the spelling.'),scope:'Whole-word occurrences in the local text. Apocrypha, 1 Enoch and Jubilees are counted separately.',invitation:'Read it and decide for yourself.'};
}
module.exports={concordance};
