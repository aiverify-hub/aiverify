'use strict';
// V5159: the official page behind an answer gets a button, and its address in the answer is a link; nothing else is ever linked.
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8').replace(/\r\n/g,'\n');
const i=html.indexOf('  function aivOfficialHost(host){'),j=html.indexOf('  function renderAnswerValue(answer,c){',i);
function page(home){const x={URL,lastAnalyzedInput:'',homePage:home||'questions',isFaithAnswerContract:()=>false,esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')};vm.createContext(x);
 vm.runInContext(html.slice(i,j)+';this.S=aivOfficialSource;this.L=aivLinkAnswerAddresses;this.B=aivOfficialButton;',x);return x;}
const Q=(q,ans)=>({originalSubmittedInput:q,answer:ans||'See irs.gov, usps.com or ssa.gov.'}),IRS='https://www.irs.gov/refunds',REFUND='Check your status using the IRS \u201cWhere\u2019s My Refund?\u201d tool at IRS.gov/Refunds, or through the IRS2Go app.';
test('the refund answer gets a named button and a link inside the answer',()=>{
 const p=page(),s=p.S(Q('Where can I check my federal tax refund?'),IRS),b=p.B(REFUND,s);
 a.equal(b.url,IRS);a.equal(b.label,'Open Where\u2019s My Refund?');
 a.match(p.L(REFUND,s),/tool at <a class="aivAnswerLink" href="https:\/\/www\.irs\.gov\/refunds" target="_blank" rel="noopener noreferrer">IRS\.gov\/Refunds<\/a>, or/);
});
test('without a tool name at the checked page the button names the site',()=>{
 const p=page(),s=p.S(Q('How do I replace my Social Security card?'),'https://www.ssa.gov/number-card/replace-card');
 a.equal(p.B('Use your online account at ssa.gov.',s).label,'Open ssa.gov');
 a.equal(p.L('Use your account at ssa.gov.',s),'Use your account at <a class="aivAnswerLink" href="https://www.ssa.gov/" target="_blank" rel="noopener noreferrer">ssa.gov</a>.');
 a.deepEqual({...p.B('Use the \u201cBenefit\u201d tool at ssa.gov/other.',s)},{url:'https://www.ssa.gov/other',label:'Open ssa.gov'},'opened as spelled out, not named');
});
test('official addresses with no checked source are linked to exactly what is shown',()=>{
 const p=page(),s=p.S(Q('Where can I check for vehicle recalls?'),'');
 for(const [t,url] of [['NHTSA.gov/recalls','https://nhtsa.gov/recalls'],['usps.com','https://usps.com/'],['travel.state.gov','https://travel.state.gov/'],['www.ssa.gov/medicare','https://www.ssa.gov/medicare']]){
  a.ok(p.L('Go to '+t+', then enter it.',s).includes('href="'+url+'" target="_blank" rel="noopener noreferrer">'+t+'</a>,'),t);a.equal(p.B('Go to ('+t+') now',s).url,url,t);}
 a.equal(p.B('Go to nhtsa.gov/recalls.',s).label,'Open nhtsa.gov');a.equal(p.B('Ask your doctor.',s),null);
});
test('every link goes to the site that is shown',()=>{
 const p=page();for(const src of ['',IRS,'https://evil.com/irs.gov','https://clerk.ulstercountyny.gov/lost'])for(const t of ['See irs.gov/refunds and usps.com, ssa.gov or www.va.gov/x.']){
  const out=p.L(t,p.S(Q('Where can I check my refund?'),src)),all=[...out.matchAll(/href="([^"]+)"[^>]*>([^<]+)</g)];a.equal(all.length,4);
  for(const m of all)a.equal(new URL(m[1]).hostname.replace(/^www\./,''),m[2].toLowerCase().replace(/^www\./,'').split('/')[0]);}
});
test('look-alikes, other sites and email addresses stay plain text',()=>{
 const p=page();for(const src of ['',IRS]){const s=p.S(Q('Where can I check my refund?'),src);
 for(const t of ['See irs.gov.refund-help.com now','See irs-gov.com now','See irs.gov.evil.net now','See irs.gov.evil.gov.co now','Write help@irs.gov now','See http://irs.gov.evil.com/x','See fake-usps.com now','See usps.com.track.io now','See https://irs.gov@evil.com/ now','See irs.gov:8443/x now','See feedingamerica.org now','See irs.gov\u3002evil.com now','See irs.gov\u00e9.com now','See irs.gov%2eevil.com now','See usps.com/tracking?x=1&y=2 now','See irs.gov/a%2f..now','See \u0456rs.gov now','See irs.gov\\@evil.com now','See irs.gov/a@evil.com now','It says "go to irs.gov now" there','It says \u201cgo to irs.gov now\u201d there','It says \u201cgo to irs.gov now']){a.equal(p.L(t,s),t,t);a.equal(p.B(t,s),null,t);}}
});
test('scam checks and Scriptures get nothing, and an unofficial source is never the button',()=>{
 for(const q of ['Is this text from irs.gov real?','Where do I report a scam?','Is the earth round?','How do I know this is legit?','Where can I pay? "pay at irs.gov"'])a.equal(page().S(Q(q),IRS),null,q);
 for(const h of ['ad-scams','scriptures'])a.equal(page(h).S(Q('Where can I check my refund?'),IRS),null,h);
 a.equal(page().S(Object.assign(Q('How do I do it?'),{actionDecisionV3700:{kind:'SAFETY_REFUSAL'}}),IRS),null);
 const p=page();for(const u of ['http://www.irs.gov/refunds','https://irs.gov.evil.com/','https://example.com/','https://user@irs.gov/','https://irs.gov:8443/','javascript:alert(1)','','https://clerk.ulstercountyny.gov/lost'])a.equal(p.B('Go to irs.gov.',p.S(Q('Where can I check my refund?'),u)).url,'https://irs.gov/',u);
});
test('an answer that arrives without the question uses what the visitor asked',()=>{
 const p=page();p.lastAnalyzedInput='How do I apply for Medicare?';a.equal(p.B('Apply at ssa.gov/medicare (or call).',p.S({claim:'x'},'')).url,'https://ssa.gov/medicare');
 p.lastAnalyzedInput='Is this text a scam? How do I pay?';a.equal(p.S({claim:'How do I pay?'},''),null);
});
test('an answer that warns gets no link',()=>{
 for(const t of ['Do not pay. This is a scam. It claims irs.gov/refunds is the payment page.','Never click it; go to irs.gov.','Call 911 first, then see cdc.gov.','That is fraud. Report it at usps.com.',"The message says 'go to irs.gov/refunds now'.",'The message says "use the \u201cportal\u201d at irs.gov/refunds now".','This is dangerous. Do not use irs.gov/refunds for payment.','Avoid irs.gov/refunds.','They told you to use irs.gov.','Use \u201cirs.gov\u201d now, or irs.gov.',"Go to 'irs.gov' or irs.gov."])a.equal(page().S(Q('How do I pay this invoice?',t),IRS),null,t);
});
test('a checked page with more in its address than is shown is not swapped in',()=>{
 const p=page(),s=p.S(Q('Where can I check my refund?'),'https://www.irs.gov/refunds?year=2026');a.ok(p.L('See irs.gov/Refunds.',s).includes('href="https://www.irs.gov/Refunds"'));a.equal(p.B('See irs.gov/Refunds.',s).url,'https://www.irs.gov/Refunds');
 a.equal(p.B('See irs.gov.',s).url,'https://www.irs.gov/');a.equal(p.B('See irs.gov/Refunds.',p.S(Q('Where can I check my refund?'),'https://www.irs.gov/payments')).url,'https://www.irs.gov/Refunds');
 a.equal(p.B('See irs.gov.',p.S(Q('Where can I check my refund?'),IRS)).url,IRS);a.ok(p.S(Q('Where do I apply?','You do not need an appointment. Use \u201cMy Account\u201d at ssa.gov.'),''));
});
test('markup in an answer is never changed',()=>{const p=page(),s=p.S(Q('Where can I check my refund?'),IRS);a.equal(p.L('<span title="irs.gov">x</span>',s),'<span title="irs.gov">x</span>');a.equal(p.L('x irs.gov',null),'x irs.gov');});
test('Additional Information says a thing once, and only a link shows under Source',()=>{
 const k=html.indexOf('  function aivEvidenceOnlyRepeats('),f=new Function(html.slice(k,html.indexOf('\n  }',k)+4)+';return aivEvidenceOnlyRepeats;')();
 const why='A common year has 365 days, which is 52 weeks plus 1 extra day. That is why it is about 52.14 weeks.';
 a.equal(f('365 days divided by 7 is about 52.14 weeks.',why,{classification:'STABLE FACTUAL'}),true);
 a.equal(f('365 days divided by 7 is about 52.14 weeks.','',{}),false);a.equal(f('Never mix bleach and ammonia.',why,{}),false);
 a.equal(f('Footprints and reports.',why,{classification:'CREDIBLE BUT DISPUTED EVIDENCE'}),false);
 a.equal(f(why,why+' The claim is not established.',{classification:'CREDIBLE BUT DISPUTED EVIDENCE'}),true,'word for word');
 a.equal(f('Joseph Swan demonstrated a working lamp in the late 1870s.','Many inventors worked on electric light before him, and his 1879 bulb made home lighting practical.',{answer:'Thomas Edison'}),false,'a new date stays');
 a.equal(f('The mean distance is about 384,400 km. ([x](https://a.gov/p20260101))','The orbit is an ellipse, so the distance changes over each orbit of the Moon.',{answer:'About 238,855 miles (384,400 kilometers).'}),true);
 a.match(html,/if\(displayEvidence&&!aivEvidenceOnlyRepeats\(displayEvidence,requiredExplanation,c\)\)/);
 a.ok(html.includes('if(c.sourceNote&&!/^\\s*["\\u201c]/.test(c.sourceNote))html+='));
});
test('a scam check from the Ad Scams page never goes to the Scriptures engine; everyday answers use everyday words',()=>{
 const server=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8').replace(/\r\n/g,'\n'),k=server.indexOf('function v3044MoralQuestionIntent(raw){');
 const at=server.indexOf('if(v5158ScamCheck(raw))return false;',k);a.ok(at>k&&at<server.indexOf('v5063LexicalOriginRequest',k),'first thing it looks at');
 a.equal(server.split(/^    V5159_PLAIN_WORDS,?$/m).length-1,6,'six answer writers');
});
test('notes and verses are not repeated on the page',()=>{
 a.ok(html.includes("chart.note&&chart.note!==c.plainFactsDisclaimerV5151?"));a.ok(html.includes("if(p.part&&!/part of a longer sentence/.test(d.answer||''))"));
 a.ok(html.includes("'Saved answer. We did not recheck this page just now.'"));
});
// Dec 30: "What should I wear to a job interview?" was answered "Scriptures do not state what to wear".
test('job, numbers, judges, acts, eve and lot as everyday words are not Scripture questions; the books and people still are',()=>{
 // A process of its own, because the loaded server keeps timers running.
 const p=path.join(__dirname,'../index.js'),load="const M=require('node:module'),p=process.argv[1],m=new M(p);m.filename=p;m.paths=M._nodeModulePaths(require('path').dirname(p));m._compile(require('fs').readFileSync(p,'utf8').replace(/\\r?\\n(?=if\\s*\\(require\\.main===module\\))/,'\\n')+'\\n;module.exports.__faith=v2826BibleIntent;',p);console.log('@@'+JSON.stringify(JSON.parse(process.argv[2]).map(q=>m.exports.__faith(q))));process.exit(0);";
 const all=q=>{const r=require('node:child_process').spawnSync(process.execPath,['-e',load,p,JSON.stringify(q)],{encoding:'utf8',timeout:60000,env:{...process.env,AIV_ANALYTICS_STORAGE_DIR:fs.mkdtempSync(path.join(require('node:os').tmpdir(),'aiv-words-'))}});return JSON.parse(String(r.stdout).split('@@')[1]);};
 const NO=["Why does an online job ask me to deposit money to unlock my earnings?","How do I find a job?","What should I wear to a job interview?","Is this job offer a scam?","Can I lose my job for being sick?","What is a job reference?","Is a second job worth it?","What is the best way to quit a job?","How do numbers work in Excel?","What are the acts of Congress?","Where can I sell my mark watch?","How do judges get picked?","Are stores open on New Year's Eve?","What time do banks close on New Year’s Eve?","Is mail delivered on Christmas Eve?","How much does a parking lot cost to pave?","What is a lot in real estate?","Who is Paul McCartney?","How old is David Letterman?","Did job growth slow in 2026?","What Is The Best Night Job For Students?","Is New Year's Eve a holiday?","what happens in a parking lot at night?","what is the point of a job interview?","what happens in job training?","What happens on Christmas Eve in Mexico?","How old is Mark Cuban?","What does job security mean?","Who are the Kings playing tonight?","Can I park in a lot overnight?","What is a job about to end called?","Was my job application sent?","How do I block phone numbers?","What do kings eat?","How do I mark 3 items in Word?","Are these numbers 5 or 6?","Is the Job Corps free?","Who won the Kings game?","What do the numbers 1, 2 and 3 mean on a gear shift?"],
  YES=["Who was Job in the Bible?","Who wrote Mark?","what happens in judges?","what is the main message of mark?","What Is The Main Message Of Mark?","summary of acts","the story of job","What does Mark teach about forgiveness?","What is Numbers about?","What does Acts say about baptism?","What happened to Eve?","what does acts say about baptism","what is numbers about","What does James say about faith?","What lesson is in Judges?","How did Job respond to his friends?","Where was Lot living?","Why was Eve tempted?","What is the main message of Mark?","Why did Job suffer?","why did job suffer","who was job","What does Job 3:3 say?","job 3","What did job lose?","Who was Job's wife?","what does numbers 6 say","Mark 5:3","Who wrote Acts?","What happens in Judges?","Who was Lot?","What happened to Lot's wife?","Did Eve eat the apple?","Who did Adam and Eve have as children?","Is it wrong to quit a job according to Scriptures?","How did Paul die?","Who was David's father?","How many wives did Solomon have?","Was Peter a fisherman?","Who baptized Jesus?","Mary Magdalene who was she?","2 Kings 5","What does Acts 2:38 mean?","How old was Joseph when he died?"];
 const got=all(NO.concat(YES));NO.concat(YES).forEach((q,n)=>a.equal(got[n],n>=NO.length,q));
});
test('"No single check proves it" is never painted as a red No; a real No still is',()=>{
 const m=html.match(/function aivNoStartsASentence\(v\)\{.*\}/)[0],f=vm.runInNewContext('('+m+')');
 for(const v of ['No single check proves it.','No one knows for sure.','No exact date is set.'])a.equal(f(v),true,v);
 for(const v of ['No','No, dogs cannot.','No. It is a scam.','No, no one can.','No it is not.','Not usually','Yes'])a.equal(f(v),false,v);
});
test('evidence with a name the visitor has not seen stays; the weeks-in-a-year repeat goes',()=>{
 const i=html.indexOf('  function aivEvidenceOnlyRepeats'),f=vm.runInNewContext('('+html.slice(i,html.indexOf('\n  }',i)+4).trim()+')'),long='The distance changes because the orbit is an oval, so the average is the number people usually give.';
 a.equal(f('Laser ranging to reflectors left on the Moon by Apollo missions and Soviet landers measures the distance.',long,{answer:'About 384,400 km from the Moon.'}),false);
 a.equal(f('365 days divided by 7 gives 52 full weeks of the Gregorian calendar.','A common year has 365 days, which is 52 full weeks plus one extra day; a leap year has two extra days.',{answer:'52 weeks'}),true);
});
test('a Scripture explanation that names its verse is kept, with plain words in place of the address',()=>{
 const s=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8').replace(/\r\n/g,'\n'),i=s.indexOf('function v5159ThisPassage'),f=vm.runInNewContext('('+s.slice(i,s.indexOf('\n}\n',i)+2)+')');
 a.equal(f('In John 10:10, Jesus says he came so people may have life.'),'Jesus says he came so people may have life.');
 a.equal(f('John 10:10 contrasts a thief with Jesus.'),'This passage contrasts a thief with Jesus.');
 a.equal(f('Abundant life in John 10:10 could mean a full life (1 John 5:11-12).'),'Abundant life in this passage could mean a full life.');
 a.equal(f('John 10:10 means that Jesus promises a rich life.'),'This passage could mean that Jesus promises a rich life.');
 a.equal(f('In John 10:10 and the surrounding verses, Jesus compares himself to a shepherd.'),'In this passage and the surrounding verses, Jesus compares himself to a shepherd.');
 a.equal(f('Scriptures indicate a full life.'),'Scriptures indicate a full life.');
});
