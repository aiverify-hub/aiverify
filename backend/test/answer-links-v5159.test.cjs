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
 a.equal(p.B('Use the \u201cBenefit\u201d tool at ssa.gov/other.',s).label,'Open ssa.gov','a page nobody opened is not named');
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
 for(const t of ['Do not pay. This is a scam. It claims irs.gov/refunds is the payment page.','Never click it; go to irs.gov.','Call 911 first, then see cdc.gov.','That is fraud. Report it at usps.com.'])a.equal(page().S(Q('How do I pay this invoice?',t),IRS),null,t);
});
test('a checked page with more in its address than is shown is not swapped in',()=>{
 const p=page(),s=p.S(Q('Where can I check my refund?'),'https://www.irs.gov/refunds?year=2026');a.ok(p.L('See irs.gov/Refunds.',s).includes('href="https://www.irs.gov/Refunds"'));
});
test('markup in an answer is never changed',()=>{const p=page(),s=p.S(Q('Where can I check my refund?'),IRS);a.equal(p.L('<span title="irs.gov">x</span>',s),'<span title="irs.gov">x</span>');a.equal(p.L('x irs.gov',null),'x irs.gov');});
