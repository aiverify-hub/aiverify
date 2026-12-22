'use strict';
const COMFORT_FALLBACK='I’m sorry you are carrying this. Feeling this way is not proof that you did something wrong.';
// One publication policy for server-authored prose. Local Scripture quotations and URLs are immutable.
const PROSE=['answer','summary','why','explanation','evidence','supportingInformation','additionalInformation','uncertainty','actionLinkLabel'];
const normal=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// The existing punctuation pass adds a terminal period; no other text difference is equivalent.
function sourceKey(c){return JSON.stringify([String(c.answer||'').replace(/\.$/,''),String(c.explanation||c.why||'').replace(/\.$/,'')]);}
function isSearchUrl(value){try{const u=new URL(value);return /(?:^|\/)(?:results|search)(?:\/|$)/i.test(u.pathname)||['search_query','q','query','search'].some(k=>u.searchParams.has(k));}catch(_){return false;}}
// Asking us to find or show a how-to video. Questions about a video itself (is it true, report it, fix the file) are not.
function videoRequest(raw){
 const s=String(raw||'');
 if(!/\b(?:videos?|tutorials?|demonstration)\b/i.test(s))return false;
 if(/\bhow[- ]to\s+(?:videos?|tutorials?)\b|\b(?:videos?|tutorials?|demonstration)\s+(?:(?:on|of|about|for|that\s+shows?|showing)\s+)(?:me\s+)?(?:how\b|what\s+to\s+do|\w+ing\b)/i.test(s))return true;
 if(/\b(?:fake|report|upload\w*|post(?:ed|ing)?|edit\w*|files?|calls?|games?|doorbell|camera|transcript|claims?|says?|said|fact[- ]?check|ai[- ]?(?:made|generated)|real)\b/i.test(s)||/\b(?:check|verify|review|scan)\s+(?:(?:a|an|the|this|my|any)\s+)?videos?\b/i.test(s))return false;
 return /\b(?:find|show|watch|link|where|see|send|give|recommend|looking for|point me to|need|want|is there|are there)\b[^.?!]{0,70}\b(?:videos?|tutorials?|demonstration)\b/i.test(s);
}
// Someone wondering whether they caused a loss or an unanswered prayer needs comfort too.
function selfBlame(s){return /\b(?:pray\w*|god|lord|jesus|faith)\b/i.test(s)&&/\b(?:(?:did|have|am|was|is)\s+(?:i|it|this|something|my)\b[^.?!]{0,40}\b(?:wrong|fault|punish\w*|enough)|my fault|punishing me|(?:wrong|not enough)\s+(?:with\s+)?(?:my\s+)?(?:faith|prayers?))\b/i.test(s)&&/\b(?:i|me|my)\b/i.test(s);}
// An answer that hangs being heard or helped on the visitor's faith, heart or conduct.
// To a hurting person who did not bring up sin, our own words never do, except to say it is not the cause.
function comfortBlame(raw,text){
 const word='(?:sins?|sinful\\w*|sinned|unconfessed|disobedien\\w*|unbelief|unrepent\\w*|iniquit\\w*|divided heart|wrong motives?|(?:weak|little|lack of|not enough) faith)';
 if(!comfortRequest(raw)||new RegExp('\\b'+word+'\\b','i').test(String(raw||'')))return false;
 return new RegExp('\\b'+word+'\\b','i').test(String(text||'').replace(new RegExp("\\b(?:not|never|no|isn't|doesn't|without|rather than)\\b[^.!?;,]{0,40}\\b"+word+'\\b(?:\\s+or\\s+(?:a\\s+)?'+word+')?','gi'),' '));
}
function comfortFault(raw,answer){
 return comfortRequest(raw)&&(comfortBlame(raw,answer)||/\bdraws?\s+(?:near|nigh|close)\s+to\s+(?:those|them|all|everyone|anyone|people)\s+who\b/i.test(String(answer||''))||/\b(?:sins?|doubts?|unbelief|disobedience)\b[^.!?]{0,60}\b(?:causes?|reasons?)\b|\b(?:causes?|reasons?)\b[^.!?]{0,40}\b(?:sins?|doubts?|unbelief|disobedience)\b/i.test(String(answer||''))||/\b(?:those|them|anyone|everyone|people|one|who|when|if|as long as|provided|unless|because)\b[^.!?]{0,45}\b(?:in (?:true |real |sincere )?faith|(?:right|pure|clean|sincere|humble|contrite|righteous) (?:heart|motives?|spirit)|without (?:doubt\w*|waver\w*)|sin\b|obey\w*|obedien\w*|righteous|selfish\w*|unconfessed|amiss|(?:lack|weak|little|more|enough) (?:of )?faith|your (?:sins?|doubts?))\b/i.test(String(answer||'')));
}
function comfortRequest(raw){
 const s=String(raw||'');
 if(selfBlame(s))return true;
 if(/\b(?:my|our)\s+(?:\w+\s+){0,2}\w+\s+(?:just\s+|recently\s+)?(?:died|passed\s+away|was\s+killed|took\s+(?:his|her)\s+(?:own\s+)?life)\b|\b(?:I|we)\s+(?:just\s+|recently\s+)?lost\s+(?:my|our)\s+(?:\w+\s+)?(?:son|daughter|child|baby|husband|wife|mom|mother|dad|father|brother|sister|friend|grand\w+|dog|cat|pet)\b/i.test(s)&&!/\b(?:battery|phone|car|laptop|computer|lawn|plant|tv|engine)\s+(?:just\s+)?died\b/i.test(s))return true;
 return /\b(?:i|me|my|we|our)\b/i.test(s)&&/\b(?:griev\w*|grief|mourning|lonely|afraid|anxious|abandoned|hopeless|hurting|brokenhearted|unanswered|doubts?|discouraged|feel\w*|silent|silence|died|passed away)\b/i.test(s)&&/\b(?:god|lord|jesus|pray\w*|faith|comfort|hope|griev\w*|grief|mourning|brokenhearted)\b/i.test(s)||/\bI(?:'m|’m|\s+am|\s+feel)\s+(?:\w+\s+){0,2}(?:anxious|alone|lonely|unseen|afraid|discouraged|hopeless|heartbroken|overwhelmed|forgotten|worthless)\b/i.test(s)&&/\b(?:scriptures?|bible|verses?)\b/i.test(s);
}
function requestedReference(raw,ref){const base=String(ref||'').split(/[–—-]/)[0];if(!base)return false;return String(raw||'').split(/[.!?]/).some(q=>normal(q).includes(normal(base))&&!/\b(?:do not|don't|never|without|not asking|not want)\b/i.test(q)&&(normal(q)===normal(base)||/\b(?:show|read|quote|study|explain|text of)\b/i.test(q)));}
function unsuitableComfortPassage(raw,row){
 if(!comfortRequest(raw)||requestedReference(raw,row.reference||row.ref))return false;
 // Reject corrective accusations in a comfort selection; never rewrite a verse to make it comforting.
 return /\b(?:ask amiss|consume it upon your lusts|ye adulterers|ye of little faith|because of your unbelief|your iniquities have separated|(?:he|i) will not hear|the wages of sin is death|regard iniquity in my heart|nothing wavering|let not that man think|heareth not sinners|prayer shall be abomination|cleanse your hands,? ye sinners|because we keep his commandments|ye are of your father the devil)\b/i.test(row.text||'');
}
// Cary rule 13 (Dec 14, 2026): a verse about sin may be included for a hurting person, but never first and never as
// our verdict. Such passages move after the others; a list made only of them has nothing to put first.
function comfortOrder(raw,rows){
 if(!Array.isArray(rows))return rows;
 const a=rows.filter(r=>!(r&&unsuitableComfortPassage(raw,r))),b=rows.filter(r=>r&&unsuitableComfortPassage(raw,r));
 return a.concat(b);
}
function correctiveFirst(raw,rows){return Array.isArray(rows)&&rows.length>0&&!!rows[0]&&unsuitableComfortPassage(raw,rows[0]);}
function preserve(text,quotes,fn){
 let s=String(text||''),saved=[];
 for(const q of [...new Set(quotes||[])].filter(Boolean).sort((a,b)=>b.length-a.length))s=s.split(q).join('\uE000'+(saved.push(q)-1)+'\uE001');
 s=s.replace(/https?:\/\/[^\s<>"']+/g,u=>'\uE000'+(saved.push(u)-1)+'\uE001');
 return fn(s).replace(/\uE000(\d+)\uE001/g,(_,i)=>saved[+i]);
}
const WORDS_NOT_FOUND='Those exact words were not found in Scriptures we searched.';
function wording(text,quotes=[]){return preserve(text,quotes.concat(WORDS_NOT_FOUND),s=>s
 // Normalize the whole noun phrase before replacing its individual words.
 .replace(/\bScriptures?\s+of\s+(?:the\s+)?(?:Scriptures?|Bible|KJV)\b/gi,'Scriptures')
 // Misspellings a model makes of this one word.
 .replace(/\b(?:Scriptsures?|Scripturess)\b/gi,'Scriptures')
 .replace(/\bScripts(?=\s+(?:also\s+)?(?:call|commend|command|teach|say|warn|permit|allow|forbid|require|condemn|show|recognize|treat)\b)/g,'Scriptures')
 .replace(/\bScriptures?\s+(passages?|verses?)\b/g,(_,w)=>/s$/.test(w)?'Scriptures':w)
 .replace(/\b(?:the\s+)?King\s+James\s+(?:Version|Bible)\b/gi,'Scriptures')
 .replace(/\b(?:the\s+)?(?:Bible|KJV)\b/gi,'Scriptures')
 .replace(/\bthe\s+Scriptures?\b/gi,'Scriptures')
 .replace(/\bScripture\s+(shows|says|teaches|states|warns|calls|records|describes|tells|gives|invites|promises|forbids|commands)\b/gi,(_,v)=>'Scriptures '+({teaches:'teach'}[v.toLowerCase()]||v.slice(0,-1)))
 .replace(/\bScripture\b/gi,'Scriptures')
 .replace(/\bScriptures\s+of\s+Scriptures\b/gi,'Scriptures')
 .replace(/\bScriptures\s+(repeatedly|clearly|plainly|often|also|consistently|simply|directly)\s+(shows|says|teaches|states|warns|calls|describes|tells|gives|invites|promises|forbids|commands|speaks|encourages|reminds|urges)\b/gi,(_,a,v)=>'Scriptures '+a+' '+({teaches:'teach'}[v.toLowerCase()]||v.slice(0,-1)))
 .replace(/\bScriptures\s+(is|was|has|does|shows|says|teaches|contains|includes|offers|describes)\b/gi,(_,v)=>'Scriptures '+({is:'are',was:'were',has:'have',does:'do',contains:'contain',includes:'include',offers:'offer',describes:'describe',shows:'show',says:'say',teaches:'teach'}[v.toLowerCase()])));}
function homework(text){return /\b(?:(?:you\s+(?:can|should|could|need to)|please|try to)\s+)?(?:search\s+(?:online|the web|the internet|google|youtube)|search\s+for\s+(?:(?:a|an|the|some|reputable|reliable|how[- ]to)\s+)*(?:videos?|tutorials?|answers?|sources?|information)|search\s+for\s+["“‘']|search\s+(?:a|the|any)\s+(?:video|tutorial)\s+(?:site|website|platform)|search\s+(?:for\s+)?[^.!?]{1,80}\s+(?:there|on\s+(?:youtube|google)|online)|google\s+(?:it|this)|look\s+(?:it|this)\s+up|do\s+your\s+own\s+research)\b/i.test(text);}
function fields(c){return PROSE.flatMap(k=>typeof c[k]==='string'?[c[k]]:[]).concat(['answerList','bullets'].flatMap(k=>(Array.isArray(c[k])?c[k]:[]).flatMap(x=>typeof x==='string'?[x]:x&&typeof x==='object'?Object.values(x).filter(v=>typeof v==='string'):[])));}
function approvedVideoSearch(c){const d=c.actionDecisionV3700,a=c.howToVideoApprovalV5139;return !!(a&&d&&d.version===1&&d.eligible===true&&d.kind!=='SAFETY_REFUSAL'&&d.label==='How-To Videos'&&a.inputHash===d.inputHash&&a.url===d.url&&d.url===c.actionLinkUrl&&c.status==='ANSWERED'&&String(c.answer||'').trim()&&!homework(c.answer)&&!/^AIVerify cannot provide/.test(c.answer)&&String(d.url).startsWith('https://www.youtube.com/results?search_query='));}
function hasVideoLink(c){if(approvedVideoSearch(c))return true;const d=c.actionDecisionV3700,u=String(c.actionLinkUrl||'');return !!(u&&d&&d.eligible===true&&d.url===u&&!isSearchUrl(u)&&(/youtube\.com\/watch\?.*v=|youtu\.be\/|\/videos?\//i.test(u))&&!/SAFETY_REFUSAL/.test(d.kind||''));}
// For a how-to video request: help with the job stays, advice to go and find a video goes.
function trimVideoAdvice(text,quotes){return preserve(text,quotes,s=>s
 .replace(/[,;]?\s+(?:and|or|then)\s+(?:(?:you can|also|then)\s+)?(?:watch|look|search|find|check|see)\b[^.!?]*\b(?:videos?|youtube|tutorials?)\b[^.!?]*/gi,'')
 .split(/(?<=[.!?])\s+/).filter(x=>!/\b(?:videos?|youtube|tutorials?)\b/i.test(x)).join(' ').trim());}
// V5134: "search for it" is left out, but never at the price of a warning or of the whole answer. A sentence that also says what
// NOT to do ("do not pay until you search online for the owner") stays whole: half a warning can read as permission.
function forbids(text){return /(?<!\b(?:you|we|they|i|who|that|if)\s+)\b(?:do\s+not|don['’]t|never|avoid)\b|\b(?:must|should|can)\s*not\b|\b(?:must|should|can)(?:n['’]t|['’]t)\b/i.test(text);}
// A condition on paying, or the reason to be careful, also stays beside an answer ("search for the listing first, the owner reported it
// stolen"). By itself it is still only search advice.
function warns(text){return forbids(text)||/\b(?:stolen|scams?|scammers?|fraud\w*|fake|hacked|phishing|imperson\w*|unsafe|dangerous)\b/i.test(text)
 ||/\b(?:until|unless|before|only\s+(?:after|if|when|once))\b/i.test(text)&&/\b(?:pay\w*|send\w*|sign\w*|shar(?:e|ing)|deposit\w*|click\w*|buy\w*|wir(?:e|ing)|transfer\w*|giv(?:e|ing)|invest\w*|tak(?:e|ing)|us(?:e|ing))\b/i.test(text);}
// Does a sentence with search advice also answer by itself? One of its parts must be a full statement that is not search advice
// and not a condition ("If your car was made before 2020").
function answersToo(text){return String(text).split(/,\s+(?:so|and|but|then)\s+|[;:\u2014]\s+/).some(x=>x.trim().split(/\s+/).length>=5&&!homework(x)&&!/^\W*(?:(?:and|then|please|you\s+can|next)\s+)*(?:open|go|visit|read|click|type|enter|check|look|use|choose|select|pick|scroll|browse|compare|find|see|watch|search)\b/i.test(x)&&!/^\W*(?:if|when|once|after|before|unless|until|while|to)\b/i.test(x));}
function searchOnly(text){return homework(text)&&!warns(text);}
function prepare(c,raw,quotes=[]){
 const cleanValue=v=>wording(v,quotes);
 for(const k of PROSE)if(typeof c[k]==='string')c[k]=cleanValue(c[k]);
 for(const k of ['answerList','bullets'])if(Array.isArray(c[k]))c[k]=c[k].map(x=>typeof x==='string'?cleanValue(x):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([a,b])=>[a,typeof b==='string'?cleanValue(b):b])):x);
 for(const key of ['actionLinkUrl','howToVideoUrl','howToVideoSearchUrl'])if(c[key]&&isSearchUrl(c[key])&&!(key==='actionLinkUrl'&&approvedVideoSearch(c))){c[key]='';if(key==='actionLinkUrl'){c.actionLinkLabel='';c.actionDecisionV3700={...(c.actionDecisionV3700||{}),eligible:false,url:'',label:'',reason:'SEARCH_IS_NOT_A_DELIVERED_RESOURCE'};}}
 if(approvedVideoSearch(c))for(const k of PROSE)if(typeof c[k]==='string')c[k]=c[k].replace(/AIVerify cannot provide a verified how-to video link for this request\.\s*/g,'');
 const routineWater=/\b(?:cleaner|cleaning product|treated water|blue water)\b/i.test(raw)&&!/\b(?:burn\w*|caustic|corrosive|eyes?|swallow\w*|drank|fumes?|spill\w*|bleach|ammonia|acid|label says)\b/i.test(raw);
 const wantsVideo=videoRequest(raw)&&!hasVideoLink(c);
 for(const k of PROSE){if(typeof c[k]!=='string')continue;
  if(wantsVideo)c[k]=trimVideoAdvice(c[k],quotes);
  const parts=preserve(c[k],quotes,s=>s.split(/(?<=[.!?;])\s+/).filter(sentence=>!(routineWater&&/\b(?:do not|don't|avoid|never)\b[^.!?;]{0,35}\b(?:touch\w*|contact\w*|reach\w*)\b[^.!?;]{0,50}\b(?:treated|tank|blue)\s+water\b/i.test(sentence))).join(' '));
  const kept=preserve(parts,quotes,s=>s.split(/(?<=[.!?;])\s+/).filter(sentence=>!searchOnly(sentence)).join(' ').trim().replace(/;$/,'.'));
  // An answer made of one sentence keeps that sentence whole when it also answers; it is never cut in the middle.
  const onlySearch=k==='answer'&&!!kept&&kept.split(/(?<=[.!?;])\s+/).every(x=>homework(x)&&!forbids(x)&&!answersToo(x));
  c[k]=!kept&&k==='answer'&&!wantsVideo&&answersToo(parts)?parts.trim():onlySearch?'':kept;
 }
 if(!wantsVideo&&!String(c.answer||'').trim())c.answer=String(c.explanation||c.why||'').split(/(?<=[.!?])\s+/).slice(0,2).join(' ').trim();
 if(!wantsVideo&&!String(c.answer||'').trim())c.answer='AIVerify cannot provide a verified answer for this request.';
 if(wantsVideo){
  if(!c.answer){const lead=String(c.explanation||c.why||'').split(/(?<=[.!?])\s+/);c.answer=c.summary=lead[0]||'';c.explanation=c.why=lead.slice(1).join(' ');}
  const note='AIVerify cannot provide a verified how-to video link for this request.';
  // "Online" or "YouTube" is only a place to go searching, not an answer.
  if(/^\W*where\b/i.test(String(raw).split(/(?<=[.!?])\s+/).pop())&&/\b(?:online|youtube|video platforms?|internet)\b/i.test(c.answer)&&(String(c.answer).split(/\s+/).length<=14||/\bsearch(?:ing)?\b/i.test(c.answer)))c.answer=c.summary=note;
  if(!fields(c).some(t=>t.includes(note)))c.explanation=[c.explanation||c.why,note].filter(Boolean).join(' ');
  if(!c.answer)c.answer=c.summary=note;
  c.why=c.explanation;c.hideExplanation=false;c.suppressExplanation=false;c.renderExplanationOnMainCard=true;
 }
 // Our explanation may say what a verse could mean. A sentence that claims to know its meaning is left out.
 if(!/\b(?:[1-3]\s+)?[A-Z][a-z]+\s+\d{1,3}:\d{1,3}\b/.test(String(raw)))for(const k of ['explanation','why'])if(typeof c[k]==='string')c[k]=c[k].split(/(?<=[.!?])\s+(?=[A-Z"“])/).filter(x=>!/\b(?:[1-3]\s+)?(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Jonah|Micah|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Hebrews|James|Peter|Jude|Revelation)\s+\d{1,3}:\d{1,3}(?:[-–]\d{1,3})?[^.!?]*\b(?:means?|proves?|clearly\s+teach(?:es)?)\b/.test(x)||/\b(?:could|can|may|might|indicates?)\b/i.test(x)).join(' ');
 // A comfort answer loses any part that hangs the hurt on sin, doubt or a lacking heart; the kind part stays. If nothing
 // kind is left, a plain kind sentence takes its place: blame is never shown because there was nothing else to show.
 const ours=t=>{let x=String(t||'');for(const q of quotes)if(q)x=x.split(q).join(' ');return x;};
 for(const k of ['answer','summary','explanation','why','evidence'])if(typeof c[k]==='string'&&comfortFault(raw,ours(c[k]))){
  const kept=c[k].split(/\n\s*\n/).map(par=>quotes.some(q=>q&&par.includes(q))&&!comfortFault(raw,ours(par))?par:par.split(/(?<=[.!?;])\s+|,\s+(?:and|but)\s+(?=(?:they|the lord|god|he)\b)/i).filter(x=>!comfortFault(raw,ours(x))).join(' ').replace(/[;,]\s*$/,'').trim()).filter(Boolean).join('\n\n');
  const enough=ours(kept).split(/\s+/).filter(Boolean).length>=5;
  c[k]=enough?(/[.!?”"]$/.test(kept)?kept:kept+'.'):k==='answer'?COMFORT_FALLBACK+(kept?'\n\n'+kept:''):'';
 }
 // Nobody knows for certain what a verse means, so our words say what it could mean.
 for(const k of ['answer','summary','explanation','why'])if(typeof c[k]==='string')c[k]=preserve(c[k],quotes,require('./answer-safety.cjs').soften);
 // Remove only punctuation outside a closing quote; quoted text remains byte-for-byte intact.
 for(const k of ['additionalInformation','supportingInformation','explanation','why'])if(typeof c[k]==='string')c[k]=c[k].replace(/([.!?]["\u201d])\.(?=\s|$)/g,'$1');
 // One verdict, once: "Inaccurate. Yes - this ad is a scam" and "No. Not clearly stated" each say two things.
 for(const k of ['answer','summary'])if(typeof c[k]==='string')c[k]=preserve(c[k],quotes,s=>s.replace(/^(?:Inaccurate|Accurate|Supported|Unsupported|False|True)\.\s+(?=(?:Yes|No)(?:[,.;:!]|\s*[\u2013\u2014]|\s+-\s))/,'').replace(/^(?:Yes|No)\.\s+(?=Not (?:clearly|directly) (?:stated|established)\b)/,''));
 // A model sometimes starts mid-sentence ("the likely cause is...").
 if(typeof c.answer==='string')c.answer=c.answer.replace(/^([a-z])(?=[a-z]*\s)/,x=>x.toUpperCase());
 return c;
}
// Rule 1 (Cary, Dec 14, 2026): after a real answer, suggest reading the Supporting Scriptures and deciding for yourself.
// Never on an emergency or abuse answer (getting help is not left open), and never when the verses are the whole answer.
function suggestReading(c,raw,versesOnly,urgent){
 if(c.status!=='ANSWERED'||versesOnly||urgent||!(c.policyScripturesT310||[]).length)return c;
 if(/\b(?:911|988|Safety first:|doesn’t handle this type)\b/.test([c.answer,c.explanation,c.why].join(' ')))return c;
 if(/decide for yourself|read (?:them|it) (?:slowly|more than once)/i.test([c.answer,c.explanation].join(' ')))return c;
 const line=comfortRequest(raw)?'The Supporting Scriptures are here to read whenever you are ready.'
  :/^Not settled\b/i.test(String(c.answer||''))||/\b(?:could mean|can be read|indicates?|vague)\b/i.test([c.answer,c.explanation].join(' '))
   ?'The same verse can be understood in different ways, even by the same reader, so please read the Supporting Scriptures and decide for yourself.'
   :'Please read the Supporting Scriptures and decide for yourself.';
 c.explanation=c.why=[String(c.explanation||c.why||'').trim(),line].filter(Boolean).join(' ');
 c.hideExplanation=false;c.suppressExplanation=false;c.renderExplanationOnMainCard=true;
 return c;
}
function errors(c,raw,quotes=[]){
 const out=[],prose=fields(c).map(t=>preserve(t,quotes,s=>s)).join('\n');
 // Mask immutable quotations and addresses when checking our own wording.
 const own=fields(c).map(t=>{let s=t;for(const q of quotes)s=s.split(q).join('');return s.replace(/https?:\/\/\S+/g,'');}).join('\n');
 if(!String(c.source||c.sourceBasis||'').trim()||c.showSource===false||c.hideSourceBasis===true||c.suppressSourceBasis===true||c.sourceRemovedV3700===true||!c.sourceDecisionV3700||c.sourceDecisionV3700.state!=='VISIBLE')out.push('SOURCE_LINE_MISSING');
 if(own.split(/(?<=[.!?;])\s+|\n/).some(t=>searchOnly(t)&&!answersToo(t))||(isSearchUrl(c.actionLinkUrl)&&!approvedVideoSearch(c)))out.push('HOMEWORK_INSTEAD_OF_DELIVERY');
 if(/\b(?:Bible|KJV)\b|\bthe\s+Scriptures?\b/i.test(own.split(WORDS_NOT_FOUND).join('')))out.push('SCRIPTURES_WORDING');
 if(videoRequest(raw)&&!hasVideoLink(c)&&!prose.includes('AIVerify cannot provide a verified how-to video link for this request.'))out.push('REQUESTED_VIDEO_NOT_DELIVERED_OR_DECLINED');
 if(comfortBlame(raw,PROSE.filter(k=>k!=='supportingInformation'&&k!=='additionalInformation'&&typeof c[k]==='string').map(k=>{let t=c[k];for(const q of quotes)if(q)t=t.split(q).join(' ');return t;}).join('\n')))out.push('COMFORT_WORDS_IMPLY_BLAME');
 if(correctiveFirst(raw,c.policyScripturesT310))out.push('COMFORT_PASSAGE_IMPLIES_BLAME');
 return [...new Set(out)];
}
module.exports={approvedVideoSearch,COMFORT_FALLBACK,PROSE,normal,sourceKey,isSearchUrl,videoRequest,comfortRequest,comfortBlame,comfortFault,unsuitableComfortPassage,comfortOrder,correctiveFirst,wording,homework,prepare,suggestReading,errors};
