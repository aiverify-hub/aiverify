'use strict';
// V5159: the official page behind an answer gets a button, and its address in the answer is a link; nothing else is ever linked.
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8').replace(/\r\n/g,'\n');
const i=html.indexOf('  function aivOfficialSource(c,url){'),j=html.indexOf('  function renderAnswerValue(answer,c){',i);
function page(home){const x={URL,homePage:home||'questions',isFaithAnswerContract:()=>false,esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')};vm.createContext(x);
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
test('look-alikes, other sites and unopened pages stay plain text',()=>{
 const p=page(),s=p.S(Q('Where can I check my refund?'),IRS);
 for(const t of ['See irs.gov.refund-help.com now','See irs-gov.com now','See ssa.gov now','See irs.gov/made-up-page now','Write help@irs.gov now','See http://irs.gov.evil.com/x'])a.equal(p.L(t,s),t,t);
});
test('scam checks, Scriptures, statements and unofficial sources get nothing',()=>{
 for(const q of ['Is this text from irs.gov real?','Where do I report a scam?','Is the earth round?','How do I know this is legit?','Where can I pay? "pay at irs.gov"'])a.equal(page().S(Q(q),IRS),null,q);
 for(const h of ['ad-scams','scriptures'])a.equal(page(h).S(Q('Where can I check my refund?'),IRS),null,h);
 for(const u of ['http://www.irs.gov/refunds','https://irs.gov.evil.com/','https://example.com/','https://user@irs.gov/','https://irs.gov:8443/','javascript:alert(1)',''])a.equal(page().S(Q('Where can I check my refund?'),u),null,u);
 a.equal(page().S(Object.assign(Q('How do I do it?'),{actionDecisionV3700:{kind:'SAFETY_REFUSAL'}}),IRS),null);
});
test('a source the answer does not name gets no button',()=>{
 const u='https://clerk.ulstercountyny.gov/countyclerk/passports/lost-stolen';
 a.equal(page().S(Q('Where can I report a lost passport?','Report it at travel.state.gov.'),u),null);
 for(const t of ['See fake-irs.gov.','See irs.gov.evil.com.','Write to help@irs.gov.','See my.irs.gov.'])a.equal(page().S(Q('Where can I check my refund?',t),IRS),null,t);
});
test('markup in an answer is never changed',()=>{const p=page(),s=p.S(Q('Where can I check my refund?'),IRS);a.equal(p.L('<span title="irs.gov">x</span>',s),'<span title="irs.gov">x</span>');a.equal(p.L('x irs.gov',null),'x irs.gov');});
