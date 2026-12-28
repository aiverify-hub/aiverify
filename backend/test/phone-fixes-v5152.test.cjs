// V5152 (Cary, Dec 26, 2026): How-To Videos opens YouTube with no blank page, samples leave the phone keypad closed, no computer wording.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),words=fs.readFileSync(path.join(__dirname,'../../words/index.html'),'utf8');
const plain=html.match(/function aivPlainError\(.*\}/)[0];
function howTo(reply,open){
 const make=()=>({children:[],style:{},append(...x){this.children.push(...x);},replaceChildren(){this.children=[];this.textContent='';},focus(){},scrollIntoView(){}});
 const nodes={howToJob:{value:'Add oil to a car'},howToResult:make(),howToForm:make()},button={disabled:false},opened=[];
 const ctx={URL,Error,el:id=>nodes[id],homeVisits:null,homePage:'how-to-videos',homeLocalRequest:async()=>reply(),document:{createElement:make},window:{open:(...x)=>{opened.push(x);return open?open():null;}}};
 vm.createContext(ctx);const s=html.indexOf("    el('howToForm').onsubmit=async"),e=html.indexOf('\n    };',s)+7;vm.runInContext(plain+'\n'+html.match(/function aivWait\(host,words\)\{.*\}/)[0]+'\n'+html.slice(s,e),ctx);
 const event={preventDefault(){},currentTarget:{querySelector:()=>button}};return {root:nodes.howToResult,button,opened,go:()=>nodes.howToForm.onsubmit(event)};
}
const url='https://www.youtube.com/results?search_query=Add+oil+to+a+car';
test('YouTube opens directly, never through a blank page, and the button stays',async()=>{
 const p=howTo(()=>({url})),run=p.go();a.equal(p.opened.length,0,'nothing opens while waiting');a.equal(p.root.textContent,'Finding videos…');await run;
 a.deepEqual(p.opened.map(x=>x[0]),[url]);a.match(p.opened[0][2],/noopener/);a.equal(p.root.children[0].href,url);a.equal(p.root.children[0].textContent,'Show the Videos');a.equal(p.button.disabled,false);
 a.doesNotMatch(html,/about:blank/);
});
test('a browser that refuses to open YouTube still leaves the button and no error words',async()=>{
 const p=howTo(()=>({url}),()=>{throw new DOMException("Failed to execute 'replace' on 'Location'",'SecurityError');});await p.go();a.equal(p.root.children[0].href,url);a.ok(!p.root.textContent);
});
test('a safety message stays on our page and nothing opens by itself',async()=>{
 const p=howTo(()=>({url,answer:'Turn off the breaker first.'}));await p.go();a.equal(p.opened.length,0);a.equal(p.root.children[0].textContent,'Turn off the breaker first.');a.equal(p.root.children[1].textContent,'Show the Videos');
});
test('computer wording never shows; our own messages do',async()=>{
 let p=howTo(()=>{throw new TypeError('Failed to fetch');});await p.go();a.equal(p.root.textContent,'The videos could not be found. Please try again.');
 p=howTo(()=>{throw new Error('Please try again in a minute.');});await p.go();a.equal(p.root.textContent,'Please try again in a minute.');
 for(const old of ['Feedback could not be saved','Rating could not be removed'])a.match(html,new RegExp("aivPlainError\\(error,'"+old));a.match(words,/err&&err\.name==='Error'&&err\.message\?err\.message:'The check could not finish/);
});
test('picking a sample goes to the run button, not the box, so the phone keypad stays closed',()=>{
 const pick=html.match(/b\.className='sampleExampleBtn';b\.textContent=text;b\.onclick=\(\)=>\{.*?\};list\.append/)[0];a.match(pick,/el\('analyzeBtn'\)/);a.match(pick,/button\[type="submit"\]/);a.match(pick,/run\.focus\(/);a.doesNotMatch(pick,/box\.focus\(/);
});
test('visitors are not asked which source is better',()=>{
 a.match(html,/Paste its web address and we will take a look\./);a.doesNotMatch(html,/which source is better|Know a better source/);
});
test('Clear, Paste and samples leave the phone keypad closed on every page; a laptop still gets the cursor',()=>{
 const video=fs.readFileSync(path.join(__dirname,'../modules/check-video/page.html'),'utf8');
 for(const page of [html,video,words]){
  const rule=page.match(/function aivBoxFocus\(box\)\{.*\}/)[0];assertRule(rule.slice(0,rule.indexOf('box.focus();}')+13));
 }
 function assertRule(rule){for(const touch of [true,false]){let asked='',focused=false;const ctx={window:{matchMedia:q=>{asked=q;return {matches:touch};}},box:{focus(){focused=true;}}};vm.runInNewContext(rule+';aivBoxFocus(box);',ctx);a.equal(asked,'(pointer:coarse)');a.equal(focused,!touch);}}
 a.match(html,/homeCounts\(\);aivBoxFocus\(box\);return;/);a.match(html,/aivBoxFocus\(box\);\}\)\.catch/);a.match(html.match(/function clearInput\(\).*/)[0],/aivBoxFocus\(i\)/);
 a.match(video,/\$\('clearBtn'\)\.addEventListener\('click', function \(\) \{[^\n]*aivBoxFocus/);a.match(video,/\.trim\(\); aivBoxFocus/);
 a.match(words,/\$\('wordClear'\)\.onclick=.*aivBoxFocus/);a.match(words,/wordSampleDialog'\)\.close\(\);\$\('check'\)\.focus/);
});
test('the backup Copy, used when a phone blocks the normal one, also keeps the keypad closed',()=>{
 for(const page of [html,words]){const back=page.match(/writeText\([^\n]*?\)\.catch\(\(\)=>\{([^\n]*?document\.execCommand\('copy'\);[^\n]*?)\}\)/)[1],log=[];
  const box={focus(){log.push('focus, read only '+(this.readOnly===true));},select(){log.push('select');},blur(){log.push('blur, read only '+this.readOnly);}};
  vm.runInNewContext('(function(box){'+back.replace("const box=$('words');",'')+'})(box)',{box,document:{execCommand:x=>log.push(x)}});
  a.deepEqual(log,['focus, read only true','select','copy','blur, read only true']);a.equal(box.readOnly,false);}
 a.match(html,/ta\.readOnly=true;/);
});
