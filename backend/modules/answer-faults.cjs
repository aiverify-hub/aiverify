'use strict';
// Shared answer-shape rules. No question/answer catalogue or provider calls.
const FAITH_RULES='Answer the question form: What, Where, How, When, Who and Why never start with Yes or No. For a sin or wrongness question, Yes is right when a selected passage plainly speaks to that act, also under another plain name (adultery, stealing, lying, talebearing for gossip). No is right when Scriptures show the act without condemning it. Only when the text urges something and does not call leaving it a sin (such as missing church), start with what Scriptures say. When a passage has a condition, the answer keeps it, including a condition such as in connection with the dead; never broaden a conditional statement into a general prohibition. When the only passage on the act carries such a condition, or is a law given to Israel that the other selected passages do not repeat for all believers, do not begin with Yes: begin with what Scriptures say, to whom and in what connection. This never replaces the Not settled form: a question on which believers are widely known to be divided (such as eating pork, tithing a tenth, or divorce and remarriage) keeps it. If Scriptures do not name the act, say so and add one plain sentence explaining a principle that a selected passage could speak to; could is welcome but not required, and never imply certainty. If no selected passage fits, add nothing. Keep that second sentence. Write the answer and explanation entirely in plain words of your own. Never quote Scripture, including a whole verse or a fragment embedded inside a sentence, quoted speech, or a quoted name for God. Do not introduce verse words with they say, he said, called God, or similar wording. If a draft needs a quotation to complete its grammar, rewrite the entire sentence as a complete plain paraphrase before returning it; never leave an unfinished sentence. Put no verse text or verse list in the answer; passages belong in Supporting Scriptures. When the visitor asks for passages themselves, local retrieval may supply those passages as the answer. For a Where do Scriptures say question, the local words checker supplies the places; add one helpful sentence explaining the meaning without claiming an unverified location.';
const SHOPPING_RULES='For online buying safety, put the real checks first: look up the seller name with scam or complaint, check the web address letter by letter, and pay by credit card or another method with buyer protection. HTTPS alone does not show that a site is honest; scam sites also use HTTPS. Never describe HTTPS, a padlock or a secure checkout as proof of seller trustworthiness.';
const NUM='-?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
const UNIT='(?:°\\s*[FC]|degrees?(?:\\s+(?:Fahrenheit|Celsius))?|%|percent|mph|km/?h|miles? per hour|kilometers? per hour|fluid ounces?|fl oz|milligrams?|micrograms?|kilograms?|grams?|pounds?|ounces?|lbs?|kg|mg|mcg|liters?|litres?|milliliters?|gallons?|quarts?|pints?|cups?|tablespoons?|teaspoons?|feet|foot|meters?|metres?|miles?|kilometers?|inches?|centimeters?|millimeters?|ft|cm|mm|seconds?|minutes?|hours?|days?|weeks?|months?|years?|volts?|watts?|psi|dollars?|euros?)';
// "3 to 4 days" was read as "4 days". Only a clean number right before the measurement joins it: never half of a fraction, a date or a decimal.
function withRangeStart(text,found){
 if(!found)return '';
 const at=text.toLowerCase().indexOf(found.toLowerCase());if(at<0||!/^\d/.test(found))return found;
 const m=text.slice(0,at).match(/(?:^|[\s(])((?:about\s+|approximately\s+)?)(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s+(to|or)\s+$/i);
 if(!m||/\d\s*$/.test(text.slice(0,m.index))||Number(m[2].replace(/,/g,''))>=parseFloat(found.replace(/,/g,'')))return found;
 return m[1].replace(/^a/,'A')+m[2]+' '+m[3].toLowerCase()+' '+found;
}
// An answer that already states a range is kept whole: its other amounts and conditions may be the point.
// Nothing is guessed from the evidence: any rule for that joined numbers that did not belong together.
function statesRange(raw,answer){
 const asked=(String(raw).match(/^\s*how\s+many\s+([a-z]+)/i)||[])[1],unit=asked?'(?:'+asked+'|'+UNIT+')':UNIT;
 return /^\s*(?:how\s+(?:many|much|long|far|high|wide|deep|tall|heavy|fast|hot|cold|old|thick)|what\b[^?]*(?:temperature|distance|height|width|depth|weight|duration|length|size|speed|pressure|volume|amount|cost|range))\b/i.test(raw)
  &&new RegExp(NUM+'\\s*(?:[-–—]|to|or)\\s*'+NUM+'\\s*'+unit+'(?![a-z])','i').test(String(answer||''));
}
const REF='\\b(?:[1-3]\\s+)?[A-Z][a-z]+(?:\\s+of\\s+[A-Z][a-z]+)?\\s+\\d{1,3}:\\d{1,3}(?:\\s*[-–—]\\s*\\d{1,3}(?::\\d{1,3})?)?';
const escape=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function withoutVerses(text,rows,blocksOnly){
 let s=String(text||'');
 // Remove a verse block as a unit, including its reference and separator.
 for(const row of rows){if(!row.text)continue;
  s=s.replace(new RegExp(escape(row.reference)+'\\s*[:—–-]\\s*["“]?'+escape(row.text)+'["”]?','g'),'');
  s=s.split(/\n\s*\n/).filter(part=>part.trim().replace(/^["“]|["”]$/g,'')!==row.text).join('\n\n');
 }
 // ", and “verse”" at the end of a sentence goes with its connector, and the sentence stays.
 s=s.replace(/\s*,?\s+(?:and|or)\s+["“]([^"“”]+)["”]\s*(?=[.!?]|$)/g,(m,q)=>rows.some(r=>r.text&&r.text.toLowerCase().includes(q.toLowerCase().replace(/[.,;:!?]+$/,'')))?'':m);
 if(blocksOnly)return s.replace(/\n{3,}/g,'\n\n').trim();
 // A reference that is the subject of its sentence becomes "a passage". Anywhere else it stays as written: swapping it broke sentences.
 const list=REF+'(?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+)'+REF+')*',verb='(?=\\s+(?:also\\s+)?(?:says?|gives?|lists?|records?|warns?|forbids?|commands?|describes?|teach(?:es)?|speaks?|tells?|calls?|shows?|urges?)\\b)';
 s=s.replace(new RegExp(list+verb,'g'),m=>m.match(new RegExp(REF,'g')).length>1?'passages':'a passage').replace(/(^|[.!?]\s+)(a )?passage/g,(_,b,x)=>b+(x?'A passage':'Passage'));
 return s.replace(/\s+([.,;!?])/g,'$1').replace(/\n{3,}/g,'\n\n').trim();
}
// A What/Where/How answer does not open with a stray "Yes,". "No" is never touched: "No one needs your password" must not lose its No.
function withoutYes(s){const m=String(s).match(/^\s*yes\s*(?:[,.:;!\u2014\u2013]|\s-\s)\s*(?=.*\p{L})/iu);return m?s.slice(m[0].length).replace(/^[a-z]/,x=>x.toUpperCase()):s;}
function informationOpening(c,raw){
 if(/^\s*(?:what|where|how|when|who|why)\b/i.test(raw))for(const k of ['answer','summary'])if(typeof c[k]==='string')c[k]=withoutYes(c[k]);
 return c;
}
// Verses with no words of our own around them, or only a line introducing them, are the answer and stay in it.
function versesAreTheAnswer(c,rows){
 const left=withoutVerses(c.answer,rows,true);return !/\p{L}{3}/u.test(left)||/:\s*$/.test(left)||/^\s*These passages speak to your question\b/.test(left);
}
// "What Scriptures offer comfort?" asks for the passages, so their names stay.
const asksForPassages=raw=>/\b(?:what|which|any|some|give|show|share|list|find|need)\b[^?.!]{0,40}\b(?:scriptures?|verses?|passages?)\b(?!\s+(?:says?|teach(?:es)?|means?|describes?|calls?)\b)/i.test(raw);
function shapeFaith(c,raw,rows){
 if(versesAreTheAnswer(c,rows))return c;
 const wh=/^\s*(?:what|where|how|when|who|why)\b/i.test(raw);
 // The answer only. The explanation may name its verses, as before.
 for(const key of ['answer','summary'])if(typeof c[key]==='string'){
  let s=withoutVerses(c[key],rows,asksForPassages(raw)).replace(/^\s*And\s+(yes|no)\s*:\s*/i,(_,p)=>p[0].toUpperCase()+p.slice(1).toLowerCase()+', ');
  if(wh)s=withoutYes(s).replace(/^\s*No,\s+(?=Scriptures\s+(?:say|call|teach|describe|speak|indicate|show|urge|warn)\b)/,''); // a whole statement remains
  c[key]=s;
 }
 if(rows.length){
  for(const key of ['answerList','bullets'])if(Array.isArray(c[key]))c[key]=c[key].filter(x=>!new RegExp(REF).test(typeof x==='string'?x:JSON.stringify(x))&&!rows.some(r=>r.text&&JSON.stringify(x).includes(r.text)));
  c.scripturePresentationV5013='collapsed';c.scriptureLedV5102=false;
 }
 return c;
}
// Wording-location questions only; an event location is not a phrase lookup.
function whereWords(raw){
 const m=String(raw||'').match(/^\s*where\s+(?:(?:do|does)\s+(?:the\s+)?(?:scriptures?|bible)\s+say|in\s+(?:the\s+)?(?:scriptures?|bible)\s+(?:does\s+it\s+say|(?:do|does)\s+(?:the\s+)?(?:scriptures?|bible)\s+say))\s+(.+?)\s*\?*\s*$/i);
 return m?m[1].replace(/^["\u201c\u201d'\u2018\u2019\s]+|["\u201c\u201d'\u2018\u2019?.\s]+$/g,''):'';
}
function relatedLine(refs){const two=[...new Set(refs.filter(Boolean))].slice(0,2);return !two.length?'':two.length===1?' A passage that could be related is '+two[0]+'.':' Passages that could be related are '+two.join(' and ')+'.';}
function shapeWhere(c,raw,check=require('./words-check.cjs').checkWords){
 const words=whereWords(raw);if(!words)return c;
 let found;try{found=check(words);
  // The same saying is often written without a/an (eye for eye), so exact places of that form count too.
  const bare=words.replace(/\b(?:a|an)\s+/gi,'');
  if(found.status==='EXACT'&&bare!==words&&bare.split(/\s+/).length>1){const more=check(bare);if(more.status==='EXACT'&&more.places.length<=5)found={...found,places:found.places.concat(more.places)};}
 }catch(e){if(!(e instanceof RangeError))throw e;return c;}
 const attached=[...(c.policyScripturesT310||[]),...(c.additionalScripturesV5113||[])];
 if(['EXACT','PART','CLOSE'].includes(found.status)&&found.places?.length){
  const places=[...new Set(found.places.map(p=>p.reference).filter(Boolean))].slice(0,5);
  // Keep a helpful model sentence, excluding its old location claim or verse list.
  const helpful=withoutVerses(c.answer,attached).split(/(?<=[.!?])\s+/).find(t=>t.trim()&&!/\b(?:[1-3]\s+)?[A-Z][a-z]+\s+\d|\ba passage\b|\b(?:found|written|located|passages are|words are|words appear|says this|say this)\b|Those exact words|Supporting Scriptures could be related/i.test(t));
  c.answer=(found.status==='CLOSE'?'Similar wording is in ':'These words are in ')+places.join(', ')+'.'+(helpful?' '+helpful:'');
 }else c.answer='Those exact words were not found in Scriptures we searched.'+relatedLine((found.related||[]).map(r=>r.ref).concat(attached.map(r=>r.reference)));
 c.summary=c.answer;c.answerList=[];c.bullets=[];
 return c;
}
// Only a completed, cited transport response establishes live provenance, irrespective of route.
const provenance=require('./live-provenance.cjs');
function figureTokens(text){
 const s=String(text||'').replace(/\u00c2\u00a2/g,'\u00a2');
 const re=/(?<![\w.])([$\u20ac\u00a3])?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(\u00a2|cents?\b|dollars?\b|euros?\b)?/gi;
 return [...s.matchAll(re)].map(m=>{const n=Number(m[2].replace(/,/g,'')),unit=(m[3]||'').toLowerCase(),currency=m[1]||(/^(?:\u00a2|cents?|dollars?)$/.test(unit)?'$':/^euros?$/.test(unit)?'\u20ac':'');return {value:/^(?:\u00a2|cents?)$/.test(unit)?n/100:n,currency,text:m[0].trim(),end:m.index+m[0].length};});
}
// The checking AI is told what today's search reported; it still decides, and nothing here overrules it. Only for plain questions about a public
// price, rate or fee. Anything about health, faith,
// what is right, whether something is genuine, or paying someone gets no such note.
const PRICE=/\b(?:how much (?:is|are|was|were)|costs?|prices?|premiums?|rates?|fees?|fares?|wages?|postage|deductibles?|tax(?:es)?)\b/i;
const NOT_PRICE=/["\u201c\u201d]|\b(?:how many|weigh\w*|limits?|dos(?:e|es|age|ing)|pills?|tablets?|medicin\w*|medicat\w*|drugs?|treat\w*|symptoms?|pain|heart|blood|scam\w*|fraud\w*|legit\w*|real|genuine|fake|safe|trust\w*|caller|call(?:s|ed|ing)?|text(?:s|ed|ing)?|emails?|emailed|ask(?:s|ed|ing)?|told|tells?|says?|demand\w*|wire\w*|gift cards?|zelle|venmo|cash ?app|crypto\w*|bitcoin|deposits?|pay(?:s|ing|ment|ments)?|owe[sd]?|should|give|giving|tith\w*|offerings?|church|god|jesus|lord|bible|biblical|scriptur\w*|sins?|moral\w*|right|wrong|fair)\b/i;
function priceQuestion(raw){const q=String(raw||'').trim().replace(/\bright now\b/gi,'now');return q.length<=160&&PRICE.test(q)&&!NOT_PRICE.test(q);}
const amounts=text=>figureTokens(text).filter(t=>t.currency);
const has=(list,t)=>list.some(x=>x.value===t.value&&x.currency===t.currency);
// Looked up again on every use, from this request and this question, against the answer as it reads now.
function searchRecord(c,raw,scope){
 if(!c||!priceQuestion(raw))return null;
 const said=amounts(c.answer);if(!said.length)return null;
 if(provenance.live(c)&&said.every(t=>has(amounts(c.liveSearchV5137.evidence+' '+c.liveSearchV5137.answer),t)&&figureTokens(c.liveSearchV5137.answer).some(x=>x.value===t.value||x.value===t.value*100)))return {name:c.source,url:c.sourceUrl,text:c.liveSearchV5137.evidence,lookedUpAt:c.liveSearchV5137.lookedUpAt};
 return provenance.searchRows(raw,scope).findLast(r=>said.every(t=>has(amounts(r.text),t)&&figureTokens(r.answer).some(x=>x.value===t.value||x.value===t.value*100)))||null;
}
function sourceForCheck(c,raw,scope,now=new Date()){
 const day=d=>new Date(d||now).toLocaleDateString('en-US',{timeZone:'America/New_York',year:'numeric',month:'long',day:'numeric'}),r=searchRecord(c,raw,scope);
 if(r)return '\nWEB SEARCH: this price came from a web search finished on '+day(r.lookedUpAt)+(r.name?', naming '+String(r.name).slice(0,120):'')+(r.url?' '+String(r.url).slice(0,300):'')+'. The search reported: '+String(r.text||'').slice(0,1200)+'\nPrices change, so an amount newer than the one you remember is expected and is not a fault by itself. Change it if the search text itself does not fit the question or shows another amount in effect.';
 if(provenance.live(c))return '\nSOURCE: looked up on '+day(c.liveSearchV5137.lookedUpAt)+', at '+String(c.source||'').slice(0,120)+' '+String(c.sourceUrl).slice(0,300)+'\nIt can be newer than your memory. Still check whether it fits the question and is safe to follow.';
 return '';
}
// An amount that changes over time needs a live search. "Price" and "cost" were known; postage, fees, fares, premiums and claims about money were not.
function changingAmount(raw,quantifiedClaim,now=new Date()){
 const q=String(raw||'').trim();if(!q||q.length>160||NOT_PRICE.test(q))return false;
 const year=(q.match(/(?<![$\u00a3\u20ac]\s*|[\d.,])\b(?:1[6-9]\d\d|20\d\d)\b(?!\d|[.,]\d|\s*(?:(?:US|U\.S\.|American|Canadian|Australian)\s+)?(?:dollars?|cents?|percent|%|euros?|pounds?))/g)||[]).map(Number);if(year.some(y=>y<now.getFullYear()))return false;
 // A claim about money: an amount of money, or a percent change in a price, rate, wage or benefit. Nothing personal ("my rent").
 if(quantifiedClaim)return !/\b(?:Us|us)\b/.test(q)&&!/\b(?:i|me|my|mine|myself|our|ours|we|your|yours|you|his|him|her|hers|their|theirs|they|them|he|she)\b/i.test(q)&&(/[$\u00a3\u20ac\u00a2]|\b(?:cents?|dollars?|pounds sterling|euros?)\b/i.test(q)||/%|\bpercent\b/i.test(q)&&/\b(?:prices?|costs?|(?:interest|mortgage|tax|exchange|inflation|unemployment|postage|postal|shipping|electric|electricity|utility|insurance|loan|savings|federal funds) rates?|fees?|fares?|wages?|salar(?:y|ies)|pay|benefits?|premiums?|postage|rent|inflation|tax(?:es)?|tolls?|tuition|deductibles?)\b/i.test(q));
 return /^(?:about |roughly )?(?:how much|what(?:'s|\u2019s| is| are) the)\b/i.test(q)&&/\b(?:postage|premiums?|fees?|fares?|tolls?|deductibles?|minimum wage|(?:interest|mortgage|mileage|exchange|unemployment|inflation|postage|postal|mailing|tax) rates?)\b/i.test(q);
}
// Price questions and money claims only: on a scam check the extra searching doubled the time and the cost.
const asksPrice=(raw,now)=>priceQuestion(raw)||changingAmount(raw,false,now)||!/\?/.test(String(raw||''))&&changingAmount(raw,true,now);
const PRICE_FRESHNESS_RULE="For every price, rate or fee, open the official current schedule and look for the latest official change notice before answering. Compare the effective dates for the exact product, service, location and customer category requested, not search rank, crawl date or page publication date. Choose the amount with the newest effective date on or before the requested date (today if none is specified); ignore superseded pages and proposed changes that have not taken effect. For a future date, use an officially announced amount for that period and label it as announced. For a historical date, use the amount in effect then. State the amount plainly and cite the page that shows it. Give the date it took effect only when a notice says this exact amount began then; the date or edition of a price list is not the date the price began, so leave it out. If the applicable amount cannot be verified, say so instead of treating an old page as current.";
function liveRule(now=new Date()){return ' Today is '+now.toLocaleDateString('en-US',{timeZone:'America/New_York',year:'numeric',month:'long',day:'numeric'})+'. For a question about today, give what is in effect today. For an explicitly requested future year or date, give the latest officially announced amount for that period and say when it takes effect; do not substitute the amount in effect today. When pages show different prices, rates, fees, rules or office holders, use the newest one that has already taken effect, and never an amount that a newer notice replaced; for a price or rate, look for the latest change notice before answering.';}
// Added once, to every request that carries a web search tool, whatever the route.
function withLiveRule(payload,now,raw){
 if(!payload||!Array.isArray(payload.tools)||!payload.tools.some(t=>t&&/^web_search(?:_|$)/.test(String(t.type||''))))return payload;
 const line='LIVE SEARCH RULE:'+liveRule(now)+(raw===undefined||asksPrice(raw,now)?' '+PRICE_FRESHNESS_RULE:''); // question unknown: keep the price rule
 if(String(payload.instructions||'').includes(line)||(Array.isArray(payload.input)?payload.input.some(m=>m.role==='developer'&&m.content===line):String(payload.input||'').endsWith('\n'+line)))return payload;
 return {...payload,input:Array.isArray(payload.input)?payload.input.concat([{role:'developer',content:line}]):String(payload.input||'')+'\n'+line};
}
// Tax credits that ended after the AI models learned about them (IRS table FS-2025-05 and the IRS page of each credit, read Dec 23, 2026).
// The AI gets these dates whenever a question is about such a purchase, on every route and in the final check.
const ENERGY_BUY=/\b(?:solar|photovoltaic|heat pumps?|electric (?:cars?|vehicles?|trucks?|suvs?)|evs?|plug-?in hybrids?|hybrid cars?|teslas?|clean vehicles?|(?:ev|car|home|electric) chargers?|charging stations?|home batter(?:y|ies)|battery storage|powerwall|geothermal|wind turbines?|insulation|furnaces?|air conditioners?|hvac|boilers?|water heaters?|replacement windows|new windows|storm windows|exterior doors?|energy audits?|energy[- ](?:efficien\w*|saving|tax|credits?)|25[cde]|30[cd])\b/i;
const ENDED_CREDITS='ENDED FEDERAL TAX CREDITS (from the IRS; newer than what you may remember). The homeowner credit for solar, batteries, geothermal and wind (25D) and the home improvement credit for heat pumps, windows, doors, insulation, furnaces, air conditioners and water heaters (25C) are not allowed for anything put in service after December 31, 2025. The credits for buying a new or used clean vehicle (30D, 25E) are not allowed for a vehicle acquired after September 30, 2025. The home charger credit (30C) is not allowed for property placed in service after June 30, 2026. So a person buying now does not get these federal credits. Asked about one for a purchase now, start with No and give the end date; someone who met the deadline may still be able to claim it, for the year the item was put in service (for a vehicle, the year it was delivered). State no other eligibility rule (which home, income, price or amount) unless an irs.gov page in front of you gives it. Not asked, do not bring up a federal tax credit as a saving or a reason to buy. This says nothing about state, local or utility programs, which vary, or about a credit a leasing company may claim for itself. If an irs.gov page opened now says otherwise, follow that page.';
function withEndedCredits(payload,raw){
 payload=require('./site-age.cjs').withFact(payload,raw);
 if(!payload||typeof payload!=='object'||!ENERGY_BUY.test(String(raw||''))||JSON.stringify([payload.instructions,payload.input]).includes('ENDED FEDERAL TAX CREDITS'))return payload;
 return {...payload,input:Array.isArray(payload.input)?payload.input.concat([{role:'developer',content:ENDED_CREDITS}]):String(payload.input||'')+'\n'+ENDED_CREDITS};
}
// The IRS's own words for an ended credit, read on irs.gov Dec 23, 2026. Used only when the final answer says No and gives that same end date.
const ENDED_CREDIT_PAGES=[
  {ask:/\bsolar\b|\bgeothermal\b|\b(?:home|house|wall|battery)\s+(?:batter(?:y|ies)|storage)\b|\bpowerwall\b|\bwind turbine\b/i,url:'https://www.irs.gov/credits-deductions/residential-clean-energy-credit'} /* the page: "The credit is not available for any property placed in service after December 31, 2025." */,
  {ask:/\bheat pumps?\b|\bwindows?\b|\bdoors?\b|\binsulation\b|\bfurnaces?\b|\bair condition(?:er|ers|ing)\b|\bwater heaters?\b/i,url:'https://www.irs.gov/credits-deductions/energy-efficient-home-improvement-credit'} /* the page: "You can claim the credit for improvements made through December 31, 2025." */
];
function endedCreditPage(raw,answer){
  const q=String(raw||''),s=String(answer||'');
  if(!/\btax credits?\b/i.test(q)||/\bstate\b|\blocal\b|\butility\b|\bleas(?:e|ed|ing)\b|\bbusiness\b/i.test(q)||!/^No\b/i.test(s.trim()))return null;
  const fits=ENDED_CREDIT_PAGES.filter(x=>x.ask.test(q));
  if(fits.length!==1||ENDED_CREDIT_PAGES.some(x=>x!==fits[0]&&x.ask.test(s))||/\b(?:before|prior to)\s+(?:Jan|Dec)/i.test(s)||!/\b(?:after|through|until|ended(?:\s+on)?|expired(?:\s+on)?)\s+Dec(?:ember|\.)?\s+31,\s+2025\b/i.test(s))return null;
  const items=t=>new Set([...String(t).matchAll(new RegExp(fits[0].ask.source,'gi'))].map(m=>m[0].toLowerCase().replace(/ies$/,'y').replace(/(?:er|ers|ing|s)$/,'')));
  const asked=items(q),said=items(s);
  return asked.size&&said.size===asked.size&&[...asked].every(x=>said.has(x))?{name:'IRS',url:fits[0].url,stored:true}:null;
}
module.exports={ENDED_CREDITS,endedCreditPage,withEndedCredits,changingAmount,asksPrice,PRICE_FRESHNESS_RULE,versesAreTheAnswer,priceQuestion,searchRecord,figureTokens,withLiveRule,liveRule,sourceForCheck,FAITH_RULES,SHOPPING_RULES,NUM,UNIT,withRangeStart,statesRange,withoutVerses,whereWords,shapeWhere,shapeFaith,informationOpening};
