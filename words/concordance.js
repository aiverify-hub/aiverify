'use strict';
// Both entry points use text nodes, including visitor input and verse highlighting.
window.AivConcordance={render:function(root,data,selectBook){
 const add=(parent,tag,text)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};
 function verses(parent,rows,word){for(const p of rows){const card=add(parent,'article','');card.className='verse';add(card,'h3',p.reference);const line=add(card,'p','');let last=0;for(const m of p.text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)){if(m[0].replace(/['’]/g,'').toLowerCase()!==word)continue;line.append(document.createTextNode(p.text.slice(last,m.index)));add(line,'strong',m[0]);last=m.index+m[0].length;}line.append(document.createTextNode(p.text.slice(last)));}}
 function collection(c,word){const section=add(root,'section','');add(section,'h3',c.label+': '+c.count.toLocaleString('en-US')+' '+(c.count===1?'occurrence':'occurrences'));
  if(c.verseCount>12){if(data.book&&c.places.length){const back=add(section,'button','Back to the list');back.type='button';back.onclick=()=>selectBook(data.words);}
   else for(const b of c.books){const button=add(section,'button',b.name+' — '+b.count.toLocaleString('en-US'));button.type='button';button.className='wordBook';button.onclick=()=>selectBook(data.words,b.code);}}
  verses(section,c.places,word);
 }
 root.replaceChildren();for(const c of data.collections)collection(c,data.searchedWord);
 for(const f of data.otherForms){add(root,'h2','Other form of the name: '+f.word);for(const c of f.collections)collection(c,f.word);}
}};
