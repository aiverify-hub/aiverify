'use strict';
const S=require('./scriptures/scriptures.cjs'),{spelling,NAME_FORMS}=require('./words-spellings.cjs');
// Uses the packed word lists of words-check.cjs and keeps nothing of its own: a saved list of every word
// used about 100 MB and stopped the live server (Dec 22, 2026).
function collectionOf(code){return code==='ENO'?'enoch':code==='JUB'?'jubilees':S.BOOKS.find(b=>b[0]===code)[2]===1?'main':'apocrypha';}
function find(word){
 const data=S.load(),names=new Map(S.BOOKS.map(b=>[b[0],{collection:collectionOf(b[0]),name:b[0]==='PSA'?'Psalm':b[1]}]));
 return require('./words-check.cjs').versesWith(word).map(([v,count,chapter])=>{const cv=chapter+':'+v.verse,b=names.get(v.code);return {code:v.code,collection:b.collection,reference:b.name+' '+cv,text:data.verses.get(v.code+' '+cv),count};});
}
function groups(word,book){
 const rows=find(word);
 return ['main','apocrypha','enoch','jubilees'].map(key=>{
  const all=rows.filter(r=>r.collection===key),books=S.BOOKS.map(b=>({code:b[0],name:b[1],count:all.filter(r=>r.code===b[0]).reduce((n,r)=>n+r.count,0)})).filter(b=>b.count);
  return {key,label:{main:'66 books',apocrypha:'Apocrypha',enoch:'1 Enoch',jubilees:'Jubilees'}[key],count:all.reduce((n,r)=>n+r.count,0),verseCount:all.length,books,places:all.length<=12?all:book?all.filter(r=>r.code===book):[]};
 });
}
function concordance(words,word,book){
 if(book!==undefined&&(typeof book!=='string'||!S.BOOKS.some(b=>b[0]===book)))throw new RangeError('Choose a book from the list.');
 const searchedWord=spelling(word,w=>find(w).length>0),collections=groups(searchedWord,book),main=collections[0];
 const names=NAME_FORMS.find(a=>a.includes(word))||[];
 const otherForms=names.filter(w=>w!==word).map(w=>({word:w,collections:groups(w,book)}));
 const spellingNote=searchedWord!==word?words[0].toUpperCase()+words.slice(1)+' is spelled '+(words[0]===words[0].toUpperCase()?searchedWord[0].toUpperCase()+searchedWord.slice(1):searchedWord)+' in this text. ':'';
 const found=collections.some(c=>c.count);
 return {ok:true,mode:'word',words,searchedWord,status:found?'EXACT':'NONE',part:false,count:main.count,places:main.places,collections,otherForms,book:book||'',answer:spellingNote+(found?'Found '+main.count.toLocaleString('en-US')+' times in the 66 books.':'This word was not found. Please check the spelling.'),scope:'Whole-word occurrences in the local text. Apocrypha, 1 Enoch and Jubilees are counted separately.',invitation:'Read it and decide for yourself.'};
}
module.exports={concordance};
