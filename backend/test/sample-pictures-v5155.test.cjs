// V5155 (Cary, Dec 26, 2026): picture samples to tap, plain result words, and no "Know another source?" under Scriptures answers.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/\r\n/g,'\n');
const cut=(from,to)=>{const i=html.indexOf(from),j=html.indexOf(to,i);a.ok(i>0&&j>i,from);return html.slice(i,j);};
const list=vm.runInNewContext('('+cut('const AIV_SAMPLE_PICTURES=','];').slice('const AIV_SAMPLE_PICTURES='.length)+'])');
const facts=(data,truth)=>vm.runInNewContext('let aivSampleTruth=T;'+cut('function aivMediaFacts(','  function renderSampleExamples(')+';aivMediaFacts(D,"f")',{T:truth||null,D:data});
test('every sample picture is there, small, and has its origin written down',()=>{
  const sources=fs.readFileSync(path.join(root,'samples/SOURCES.txt'),'utf8');a.equal(list.length,6);
  for(const [name,label,truth] of list){const b=fs.readFileSync(path.join(root,'samples',name+'.jpg'));a.equal(b.readUInt16BE(0),0xffd8,name);a.ok(b.length<400000,name+' '+b.length);a.ok(sources.includes(name+'.jpg'),name);a.doesNotMatch(label,/\b(AI|real)\b/i);a.match(truth,/real photo|made this picture with AI/);}
  a.equal(list.filter(x=>/real photo/.test(x[2])).length,3);
});
test('the old text box and its Back button are gone',()=>{a.doesNotMatch(html,/Open AI Creation Check|Supported content/);a.match(cut('function renderAiSampleIdeas(){','async function aivCheckSamplePicture'),/back\.hidden=true/);});
test('result words are plain, with nothing left over from the old line',()=>{
  const clear=facts({status:'NO_CLEAR_AI_EVIDENCE',publicSummary:{confidenceBand:'Mixed',independentChecksCompleted:1,provenanceVerificationSupported:false,provenanceStatus:'NOT_FOUND'},evidence:{markers:[]}});
  a.deepEqual([...clear],['We looked at the file itself. We could not check where it came from.']);
  const ai=facts({status:'AI_GENERATED',publicSummary:{confidenceBand:'High',possibleGenerator:'Gptimage2',independentChecksCompleted:1,provenanceVerificationSupported:false}});
  a.equal(ai[0],'How sure we are: High.');a.equal(ai[1],'Likely made with: GPT Image 2.');
  a.equal(facts({status:'AI_GENERATED',publicSummary:{possibleGenerator:'Gemini3'}})[0],'Likely made with: Gemini 3.');
  a.equal([...facts({status:'ANALYSIS_UNAVAILABLE',publicSummary:{confidenceBand:'Undetermined'}})].length,0);
  a.match(facts({status:'UNCLEAR',publicSummary:{provenanceStatus:'UNVERIFIED_MARKERS'},evidence:{markers:['x'],conflictingEvidence:true}}).join(' '),/could not confirm them: x\. The signs we found do not agree/);
  a.doesNotMatch(html,/Independent checks completed: '|Provenance verification: Not available/);
});
test('what a sample really is shows only for that sample',()=>{
  a.equal(facts({status:'UNCLEAR'},{text:'T',file:'f'})[0],'T');a.equal(facts({status:'UNCLEAR'},{text:'T',file:'other'}).length,0);
  a.match(html,/function aivResetAiMediaCheck\(\)\{\n\s*aivClearSamplePicture\(\);/);a.match(html,/addEventListener\('change',function\(\)\{\n\s*aivClearSamplePicture\(\);/);
});
test('"Know another source?" is left off Scriptures answers and kept on the rest',()=>{
  const run=(page,text,card)=>vm.runInNewContext(cut('function aivScriptureAnswer(','  function aivRenderReviewPanel(')+';aivScriptureAnswer(N)',{document:{body:{dataset:{homePage:page}}},N:{textContent:text,querySelector:()=>card||null}});
  a.equal(run('scriptures','x'),true);a.equal(run('questions','Answer OPEN Supporting Scriptures'),true);a.equal(run('questions','John 3:16 For God so loved',{}),true);a.equal(run('questions','212 degrees'),false);a.equal(run('forms',''),false);
});
test('a sample is checked without File or DataTransfer, and lets go when a file is chosen',()=>{
  const code=cut('async function aivCheckSamplePicture(','  function aivMediaFacts(');a.doesNotMatch(code,/new File\(|DataTransfer/);
  const run=(truth,files,pasted)=>vm.runInNewContext('let aivSampleTruth=T,aivPasted=G;'+cut('function aivPickedMedia(','  function aivMediaRequestCurrent(')+';aivPickedMedia()',{T:truth,G:pasted||null,aivAiNode:()=>({files})});
  a.equal(run({file:'s'},['own']),'s');a.equal(run({file:null},['own']),null);a.equal(run(null,['own']),'own');a.equal(run(null,[]),null);a.equal(run(null,['own'],'pasted'),'pasted');a.equal(run({file:'s'},[],'pasted'),'s');
});
