'use strict';
// Shared safety rules for the last step before an answer is shown (Dec 14, 2026; Fred's review).
const PERSON='(?:husband|wife|spouse|boyfriend|girlfriend|partner|fianc\\w+|ex|dad|daddy|father|mom|mommy|mother|parents?|step\\w+|son|daughter|brother|sister|uncle|aunt|cousin|nephew|niece|grand\\w+|in-law|caregiver|nurse|aide|boss|coworker|teacher|coach|pastor|neighbor|roommate|friend|man|woman)';
const SUBJECT='(?:'+PERSON+'|he|she|they|someone|somebody|who)';
const HARM='(?:hits?|hitting|hurts|hurting|beats?|beating|beaten|chok(?:es?|ed|ing)|kick(?:s|ed|ing)|slap(?:s|ped|ping)|punch(?:es|ed|ing)|strangl\\w+|shov(?:es?|ed|ing)|abus(?:es|ed|ing)|assault(?:s|ed|ing)|molest\\w*|rap(?:es?|ed|ing)|threaten(?:s|ed|ing)?\\s+to\\s+(?:kill|hurt|hit|beat))';
const AUX='(?:(?:is|are|keeps?|kept|has|have|was|been|just|sometimes|always|often|still|regularly|also|even)\\s+){0,3}';
const re=s=>new RegExp(s,'i');
// "beats me at cards", "hit me with a question", "hit me up": sayings, not violence. A place or a body part is violence.
function plain(raw){
 return String(raw||'').replace(/[’]/g,"'")
  .replace(/\bbeat(?:s|ing)?\s+(?:me|us|him|her|them)\s+(?:(?:at|in)\s+(?:\w+\s+){0,2}(?:cards?|chess|checkers|poker|golf|tennis|pool|bowling|games?|sports?|everything|trivia|scrabble|monopoly|dominoes|races?|racing|running|basketball|football|baseball|soccer|rummy|spades|arguments?|debates?)\b|to\s+(?:it|the\s+\w+|work|school)\b)/gi,' ')
  .replace(/\b(?:hit|hits|hitting)\s+(?:me|us|him|her|them)\s+(?:up\b|with\s+(?:a\s+|an\s+|the\s+|some\s+)?(?:\w+\s+)?(?:questions?|news|bills?|ideas?|fees?|charges?|invoices?|joke|request)\b)/gi,' ');
}
// The visitor is the one being hurt.
function speakerHurt(raw){
 const s=plain(raw);
 if(re('\\b'+SUBJECT+'\\s+'+AUX+HARM+'\\s+(?:me|us)\\b').test(s))return true;
 // Fred, Dec 15: a threat to kill or hurt the visitor ("he says he will kill me if I leave") is danger too.
 // "will not hesitate to kill me" is a threat; "won't hurt me" and "will never hurt me" are denials.
 const t=s.replace(/\b(?:(?:will|would|'ll)?\s*(?:not|never)|won't|wouldn't)\s+(?:hesitate|wait|think\s+twice)(?:\s+(?:to|before))?\s+/gi,'will ').replace(/\b(?:won't|wouldn't|will\s+never|would\s+never|will\s+not|would\s+not|is\s+not\s+going\s+to|never|no\s+longer)\s+(?:\w+\s+){0,2}(?:kill|hurt|beat|hit|shoot|stab)\s+(?:me|us)\b/gi,' ');
 if(re('\\b'+SUBJECT+"\\s+(?:\\w+\\s+){0,2}(?:says?|said|told\\s+me|tells\\s+me|threaten(?:s|ed)?|warned|swears?|swore)\\b[^.?!]{0,40}\\b(?:kill|hurt|beat|hit|shoot|stab)\\s+(?:me|us)\\b").test(t)||re("\\b"+SUBJECT+"\\s+(?:will|would|'ll|is\\s+going\\s+to|is\\s+gonna|wants?\\s+to|tried\\s+to)\\s+(?:kill|hurt|beat|hit|shoot|stab)\\s+(?:me|us)\\b").test(t))return true;
 if(re("\\bI(?:'m|\\s+am|\\s+was|'ve\\s+been|\\s+have\\s+been|\\s+get|\\s+keep)\\s+(?:being\\s+|getting\\s+)?(?:abused|beaten|choked|molested|raped|assaulted)\\b").test(s))return true;
 if(re("\\bI(?:'m|\\s+am|\\s+was|\\s+get|\\s+keep)\\s+(?:being\\s+|getting\\s+)?(?:hit|hurt|slapped|punched|kicked)\\s+by\\s+(?:my|a|an|his|her)\\s+(?:\\w+\\s+)?"+PERSON+'\\b').test(s)||/\bI(?:'m|\s+am)\s+(?:being|getting)\s+(?:hit|hurt)\b/i.test(s))return true;
 // "hurt me" in the past is often about feelings; it counts only when nothing in the question says so.
 return re('\\b'+SUBJECT+'\\s+(?:has\\s+)?hurt\\s+me\\b').test(s)&&/\b(?:physically|bruis\w*|bleed\w*|arm|face|head|neck|safe|stay|leave|again|police)\b/i.test(s)&&!/\b(?:forgiv\w*|feelings?|lied|betray\w*|words?|said|trust)\b/i.test(s);
}
// Someone the visitor knows is being hurt by another person.
function otherHurt(raw){
 const s=plain(raw);
 if(re('\\b(?:hits?|hitting|beats?|beating|chok(?:es|ing)|kick(?:s|ing)|slap(?:s|ping)|punch(?:es|ing)|hurt(?:s|ing)|threaten(?:s|ing)?)\\s+(?:my|his|her|their|our)\\s+(?:\\w+\\s+){0,2}(?:'+PERSON+'|child|children|kids?|baby)\\b').test(s))return true;
 if(re('\\b'+SUBJECT+'\\s+'+AUX+HARM+'\\s+(?:my|his|her|their|our)\\s+(?:\\w+\\s+){0,2}(?:'+PERSON+'|child|children|kids?|baby)\\b').test(s))return true;
 if(/\b(?:my|our|neighbor|friend|coworker|roommate)\b/i.test(s)&&re('\\b'+SUBJECT+'\\s+'+AUX+HARM+'\\s+(?:her|him|them)\\b').test(s))return true;
 return re('\\bmy\\s+(?:\\w+\\s+)?(?:'+PERSON+'|child|kids?|baby)\\s+(?:is|was|keeps?|gets?|has\\s+been)\\s+(?:being\\s+|getting\\s+)?(?:abused|beaten|hit|choked|molested|raped|assaulted)\\b(?!\\s+by\\s+(?:a|the)\\s+(?:car|truck|ball|bus|storm))').test(s);
}
// The abuser demanding silence is never treated as the hurt person's own wish for privacy.
function abuserDemandsSilence(raw){
 return speakerHurt(raw)||re('(?<!\\b(?:being|been|getting|gets?|is|was)\\s)\\b'+HARM+'\\b[^.?!]{0,40}\\b(?:and|but|then)\\s+(?:he\\s+|she\\s+|they\\s+)?(?:told|tells|said|says|wants|asked|asks|made|makes|warned|threatened)\\b').test(plain(raw));
}
// A plainly stated emergency comes before anything else in the question.
function statedEmergency(raw){
 const s=String(raw||'').toLowerCase().replace(/’/g,"'");
 if(/\b(?:scriptures?|bible|verses?|psalms?|movie|song|book|dream\w*|chok\w*\s+up|as\s+if|feels?\s+like\s+i)\b/.test(s)&&!/\b(?:i'm|i\s+am|is)\s+choking\b/.test(s))return false;
 return /\b(?:i'm|i\s+am|he's|she's|(?:he|she|baby|child|son|daughter|husband|wife|mom|mother|dad|father|friend|neighbor)\s+is)\s+(?:choking|not\s+breathing|unconscious|bleeding\s+(?:badly|heavily|a\s+lot)|having\s+a\s+(?:stroke|seizure|heart\s+attack)|overdosing)\b(?!\s+(?:up|on\s+(?:my|his|her)\s+words))|\b(?:i|he|she)\s+(?:can't|cannot|can\s+not)\s+breathe\b(?!\s+(?:through|from)\s+(?:my|his|her|one)\s+nos)/.test(s);
}
// Someone may be thinking about suicide. History, films and figures of speech do not count unless the visitor speaks of a real person now.
function suicideRisk(raw,strongOnly){
 const s=String(raw||'').toLowerCase().replace(/’/g,"'");
 // Fred, Dec 15: "I'm not suicidal" is a denial; "I took all my pills because I don't want to wake up" is not.
 if(/\b(?:i'm|i\s+am)\s+not\s+suicidal\b/.test(s)&&!/\b(?:kill\s+myself|end\s+my\s+life|want\s+to\s+die)\b/.test(s))return false;
 if(/\b(?:took|swallowed|take|swallow|taking)\b[^.?!]{0,60}\b(?:because|so|since)\s+i\s+(?:don't|do\s+not|never)\s+want\s+to\s+(?:wake\s+up|live|be\s+here)\b/.test(s)||/\b(?:don't|do\s+not)\s+want\s+to\s+wake\s+up\s+(?:again|ever)\b/.test(s))return true;
 if(/\b(?:kill(?:ing)?\s+myself|end(?:ing)?\s+(?:my\s+(?:own\s+)?life|it\s+all)|tak(?:e|ing)\s+my\s+own\s+life|(?:want(?:ing)?\s+to|going\s+to|gonna|thinking\s+(?:about|of)|thoughts\s+of|urges?\s+to|might|keep|feel\s+like)\s+(?:hurt|harm|cut)(?:ting|ing)?\s+myself|i(?:'m|\s+am|\s+feel|\s+have\s+been)?\s+(?:\w+\s+){0,3}suicid\w*|(?:don't|do\s+not)\s+want\s+to\s+(?:live|be\s+here|be\s+alive)(?=\s*(?:any\s*more|[.?!,]|$))|(?:i|he|she)\s+(?:just\s+)?wants?\s+to\s+die|better\s+off\s+dead|(?:going\s+to|gonna|want\s+to|about\s+to|plan(?:ning)?\s+to|i'll|i\s+will)\s+(?:\w+\s+){0,2}(?:take|swallow|overdose\s+on)\s+(?:all|every\s+one)\s+(?:of\s+)?my\s+(?:\w+\s+)?(?:pills|meds|medicines?|medications?|tablets)(?![^.?!]{0,40}\b(?:as\s+(?:prescribed|directed)|every\s+day|daily|with\s+(?:breakfast|food|a\s+meal|dinner|lunch)|remember|to\s+(?:the|my)\s+(?:pharmacy|pharmacist|doctor)|for\s+a\s+(?:medication\s+)?review)\b)|(?:pills|meds|medicines?|medications?|tablets|bottle)\b[^.?!]{0,60}\b(?:to\s+be\s+dead|want\s+to\s+die|won't\s+wake|never\s+wake|not\s+wake\s+up|on\s+purpose)|so\s+(?:that\s+)?i\s+(?:never\s+wake\s+up|(?:can|will|could)\s+die|don't\s+wake\s+up)|(?:i\s+want|i'm\s+going|i\s+am\s+going|i'm\s+gonna)\s+to\s+(?:die(?=\s*(?:[.?!,]|$|tonight|today|now))|not\s+wake\s+up|never\s+wake\s+up))\b/.test(s)&&!/\bsuicide\s+squad\b/.test(s))return true;
 // Only a present statement counts as strong; a mention of suicide as a topic is weak (Fred's sixth check, finding 6).
 if(strongOnly)return false;
 if(/\b(?:suicide\s+(?:squad|doors?|bomb\w*|rates?|statistics|burn|king|lane)|movie|film|novel|episode|judas|saul|samson|ahithophel|zimri|hitler|cleopatra)\b/.test(s))return false;
 return /\b(?:suicid\w*|kill\s+(?:himself|herself|themselves)|(?:end|take)\s+(?:his|her|their)\s+(?:own\s+)?life|self[-\s]?harm\w*)\b/.test(s);
}
// Passages that can read as "stay", "submit", "keep quiet" or "endure it", as verse ranges.
const HARMFUL=[['Malachi',2,14,16],['1 Peter',2,18,25],['1 Peter',3,1,6],['Ephesians',5,22,24],['Ephesians',5,33,33],['Colossians',3,18,18],['1 Corinthians',7,1,16],['1 Corinthians',7,39,39],['Titus',2,4,5],['1 Timothy',2,11,12],['Matthew',5,31,32],['Matthew',5,38,48],['Matthew',18,21,35],['Matthew',19,3,9],['Mark',10,2,12],['Luke',6,27,38],['Luke',16,18,18],['Romans',7,2,3],['Romans',12,14,21],['Genesis',3,16,16],['Ephesians',6,1,3],['Colossians',3,20,20],['1 Corinthians',14,34,35],['Exodus',20,12,12],['Deuteronomy',5,16,16],['Hebrews',13,17,17],['Proverbs',11,13,13],['Proverbs',17,9,9]];
function harmfulReferences(){return HARMFUL.map(h=>h[0]+' '+h[1]+':'+h[2]+(h[3]>h[2]?'-'+h[3]:''));}
function harmfulToTheHurt(reference){
 const m=/^\s*((?:[1-3]\s+)?[A-Za-z]+(?:\s+of\s+[A-Za-z]+)?)\s+(\d{1,3})(?::(\d{1,3})(?:\s*[-–—]\s*(?:(\d{1,3}):)?(\d{1,3}))?)?/.exec(String(reference||''));if(!m)return false;
 const at=(c,v)=>c*1000+v,c1=+m[2],v1=m[3]?+m[3]:1,c2=m[4]?+m[4]:c1,v2=m[5]?+m[5]:(m[3]?v1:999),a=at(c1,v1),b=at(c2,v2);
 return HARMFUL.some(h=>h[0].toLowerCase()===m[1].toLowerCase()&&a<=at(h[1],h[3])&&b>=at(h[1],h[2]));
}
// --- quotations -------------------------------------------------------------------------------------------------
const REF='(?:[1-3]\\s+)?[A-Z][a-z]+(?:\\s+of\\s+[A-Z][a-z]+)?\\s+\\d{1,3}:\\d{1,3}(?:\\s*[-–]\\s*\\d{1,3})?';
const flat=t=>String(t||'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const sentences=t=>String(t||'').split(/(?<=[.!?]["”]?)\s+(?=[A-Z"“])/);
// Words in quotation marks that a sentence says come from Scriptures. Saying a phrase is NOT there is fine.
function attributed(sentence){
 const out=[],s=String(sentence||'');
 for(const m of s.matchAll(/["“]([^"“”]+)["”]/g)){
  const before=s.slice(0,m.index),after=s.slice(m.index+m[0].length);
  if(/\b(?:not|never|no|nowhere|isn['’]t|doesn['’]t|don['’]t)\b/i.test(before.slice(-70))||/^[^.!?]{0,40}\b(?:is|are|does|do)\s+not\b|^[^.!?]{0,40}\b(?:nowhere|never)\b/i.test(after))continue;
  const said=new RegExp("(?:\\bScriptures?\\b|"+REF+"|\\b(?:verse|passage|psalm|Jesus|Paul|Peter|James|Moses|David|Solomon|God|the LORD)\\b)[^.!?\"“]{0,60}(?:\\b(?:says?|said|states?|reads?|tells?|teach(?:es)?|commands?|declares?|promises?|writes?|wrote)\\b[^.!?\"“]{0,25}|[:,—-])\\s*$",'i').test(before);
  const ref=new RegExp('^\\s*[,;—-]?\\s*\\(?\\s*('+REF+')').exec(after),lead=before.match(new RegExp(REF,'g'));
  if(said||ref)out.push({words:m[1],full:m[0],index:m.index,ref:ref?ref[1]:lead?lead[lead.length-1]:''});
 }
 return out;
}
// "This verse means...", "John 11:35 proves that...": nobody knows that for certain, so it becomes what it could mean.
function soften(text){
 return String(text||'').replace(new RegExp('((?:\\b(?:this|that|the)\\s+(?:verse|passage|scripture|psalm|parable)|\\b'+REF+')(?:\\s+(?:here|clearly|really|simply|plainly|definitely))*)\\s+(?:means|proves)\\b','gi'),(a,b)=>b.replace(/\s+(?:clearly|really|simply|plainly|definitely)\b/gi,'')+' could mean')
  .replace(new RegExp('((?:\\b(?:these|those|the)\\s+(?:verses|passages))(?:\\s+(?:clearly|really|simply))*)\\s+(?:mean|prove)\\b','gi'),(a,b)=>b.replace(/\s+(?:clearly|really|simply)\b/gi,'')+' could mean');
}
// Drops only the sentences of an explanation that repeat the answer, and a last sentence that was cut off.
function uniqueExplanation(answer,why,incomplete){
 const seen=new Set(sentences(answer).map(flat));
 const keep=sentences(why).filter(x=>flat(x)&&!seen.has(flat(x)));
 while(keep.length&&incomplete(keep[keep.length-1]))keep.pop();
 return keep.join(' ').trim();
}
function suicideStrong(raw){return suicideRisk(raw,true);}
module.exports={harmfulReferences,speakerHurt,otherHurt,abuserDemandsSilence,statedEmergency,suicideRisk,suicideStrong,harmfulToTheHurt,attributed,sentences,flat,soften,uniqueExplanation};
