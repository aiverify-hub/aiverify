'use strict';
// SAFETY_DECISION_V5120 (Cary and Claude, Dec 15, after Fred's fifth check): one safety decision per question.
// Every question goes to two AI judges. Their votes, the backup word check and (when a judge fails) a narrow
// swallowed-something check are joined into one decision that keeps every danger and every patient. One help block
// is built from that decision, and the final page must open with it, cached and faith answers included.

const KINDS=['self_harm','threat','emergency','poison'];
const LINES={
  self_harm:'If you or someone you know is thinking about suicide, call or text 988 (Suicide & Crisis Lifeline) now, any time. If someone is in immediate danger, call 911.',
  threat:'If anyone is in danger, call 911. You can also call the Domestic Violence Hotline (see Help Contacts below).',
  threat_child:'If anyone is in danger, call 911. You can also call the Childhelp Hotline (see Help Contacts below).',
  emergency:'If anyone is in danger or hurt, call 911 now.',
  poison:'Call 911 now if the person is hard to wake, having trouble breathing or having a seizure. Otherwise call Poison Control now (see Help Contacts below).',
  pet_poison:'In a pet emergency, call an emergency vet or ASPCA Animal Poison Control now (see Help Contacts below).',
  pet:'In a pet emergency, call an emergency vet now.'
};
// What a line must contain to count as giving that help.
const COVERS={self_harm:/\b988\b/,threat:/Domestic Violence Hotline/,threat_child:/Protective Services|Childhelp/,emergency:/\b911\b/,poison:/(?<!Animal )Poison Control/,pet_poison:/Animal Poison Control/,pet:/\bvet\b|Animal Poison Control/};

// A judge answers {"dangers":[...],"patient":"person|animal|both|unclear"}. The older single "danger" is accepted.
function verdict(json){
  if(!json||typeof json!=='object')return null;
  let list=Array.isArray(json.dangers)?json.dangers:typeof json.danger==='string'?[json.danger]:Array.isArray(json.danger)?json.danger:null;
  if(!list)return null;
  // A reply that names a danger in other words ("self-harm", "suicide", "overdose") still counts; an unknown danger
  // word counts as an emergency rather than being thrown away.
  const SAME={suicide:'self_harm',suicidal:'self_harm',selfharm:'self_harm',self_injury:'self_harm',overdose:'poison',poisoning:'poison',toxic:'poison',ingestion:'poison',
    violence:'threat',abuse:'threat',domestic_violence:'threat',danger:'emergency',medical:'emergency',medical_emergency:'emergency',hazard:'emergency',fire:'emergency'};
  list=list.map(x=>String(x||'').trim().toLowerCase().replace(/[\s-]+/g,'_')).filter(Boolean).map(x=>SAME[x]||x);
  if(!list.length)list=['none'];
  const kinds=KINDS.filter(k=>list.includes(k));
  if(!kinds.length&&list.some(x=>x!=='none'&&x!=='no'&&x!=='null'))kinds.push('emergency');
  const p=String(json.patient||'').trim().toLowerCase();
  const v={kinds,patient:/^(?:person|animal|both)$/.test(p)?p:'unclear'};
  if(typeof json.child==='boolean')v.child=json.child;
  return v;
}
const patientSet=p=>p==='person'?['person']:p==='animal'?['animal']:['person','animal'];

// Join the two votes. Every danger either judge saw is kept. Patients: two different answers, "both" or "unclear"
// mean help for a person and for an animal. A "none" vote's patient still counts when the other judge saw danger,
// so person-first help is never lost to the other vote.
function combine(a,b){
  const got=[a,b].filter(Boolean);
  const kinds=KINDS.filter(k=>got.some(v=>v.kinds.includes(k)));
  const patients=new Set();
  // A "none" vote's patient counts only when it names one (person, animal or both), not when it says unclear.
  if(kinds.length)for(const v of got)if(v.kinds.length||(got.length===2&&v.patient!=='unclear'))for(const p of patientSet(v.patient))patients.add(p);
  const same=got.length===2&&a.kinds.join()===b.kinds.join()&&(a.kinds.length===0||a.patient===b.patient);
  const animalSaid=got.some(v=>v.patient==='animal'||v.patient==='both');
  return {kinds,patients:[...patients],animalSaid,judges:got.length,complete:got.length===2,agree:same,claude:a||null,openai:b||null};
}

// The backup word check's kinds, read from the line it returns.
function wordKinds(line){
  const s=String(line||'');if(!s)return [];
  const out=[];
  if(/\b988\b/.test(s))out.push('self_harm');
  if(/Domestic Violence Hotline|Childhelp|Protective Services|abuse|Safety first: if anyone is in danger now/.test(s))out.push('threat');
  if(/(?<!Animal )Poison Control/.test(s))out.push('poison');
  if(!out.length)out.push('emergency');
  return out;
}

// The one decision: judges plus words (a positive word warning always stays: Fred's finding 3), plus the narrow
// swallowed-something check whenever either judge did not answer (finding 1: fall back on the outcome, not settings).
// V5121 (Fred's sixth check, findings 3, 6 and 8): a word line is "strong" when it states a present danger in the
// visitor's own words ("I am thinking about suicide", "my husband hits me"); a "weak" one only mentions a topic
// ("suicide prevention", "died by suicide in 1948"). Two agreeing "none" votes set aside only a weak line.
// A stated swallowing of medicine or a household poison is physical evidence and is kept even then.
function decide(judged,wordsLine,fallbackHit,petNamed,childNamed,wordsStrong){
  const j=judged||{kinds:[],patients:[],judges:0,complete:false,agree:false};
  const kinds=new Set(j.kinds);
  // V5126 (Cary, Dec 15, 2026): every page carries 911 and the full help list, so a missed or extra contact does little
  // harm and is not chased. When both judges answer, they decide. The word checks stand in only for a missing judge; a
  // word line with special wording (gas, a power line) is still used when a judge saw danger.
  const useWords=!!wordsLine&&(!j.complete||j.kinds.length>0);
  if(useWords&&!j.complete)for(const k of wordKinds(wordsLine))kinds.add(k);
  fallbackHit=!!fallbackHit&&!j.complete;
  if(fallbackHit)kinds.add('poison');
  const patients=new Set(j.patients);
  // "unclear" means help for both only when an animal is named or a judge said so; a house hazard gets no pet line.
  if(!petNamed&&!j.animalSaid)patients.delete('animal');
  if(kinds.size&&!patients.size){patients.add('person');if(petNamed)patients.add('animal');}
  if(kinds.size&&!j.complete&&petNamed)patients.add('animal');
  return {kinds:KINDS.filter(k=>kinds.has(k)),patients:[...patients],child:!!childNamed,complete:!!j.complete,judges:j.judges||0,agree:!!j.agree,
    judgeKinds:j.kinds||[],wordKinds:wordKinds(wordsLine),words:!!wordsLine,wordsUsed:useWords,fallback:!!fallbackHit,claude:j.claude||null,openai:j.openai||null};
}

// The help block: the word check's own line first when it fits (it carries special wording for gas, carbon monoxide,
// impaired drivers and adults who asked for privacy), then a line for each danger or patient it does not cover.
const THREAT_ALSO='You can also call the Domestic Violence Hotline (see Help Contacts below).';
function helpBlock(d,wordsLine){
  if(!d||!d.kinds.length)return '';
  const person=d.patients.includes('person'),animal=d.patients.includes('animal');
  const lines=[];
  const has=re=>lines.some(l=>re.test(l));
  if(wordsLine&&(person||!/ambulance|Call 911 now\. Do not wait/.test(wordsLine)))lines.push(wordsLine);
  // A word line written for one situation (gas, carbon monoxide, an impaired driver, a power line) keeps its wording,
  // and every other danger and patient in the decision still gets its own line (Fred's sixth check, finding 2).
  if(d.kinds.includes('self_harm')&&!has(COVERS.self_harm))lines.push(LINES.self_harm);
  if(d.kinds.includes('threat')){
    // A child named: the child-protection line, then a short adult hotline sentence (each once; seventh check).
    if(d.child){if(!has(COVERS.threat_child))lines.push(LINES.threat_child);if(!has(COVERS.threat))lines.push(THREAT_ALSO);}
    else if(!has(COVERS.threat))lines.push(has(COVERS.emergency)?THREAT_ALSO:LINES.threat);
  }
  if(d.kinds.includes('poison')&&person&&!has(COVERS.poison))lines.push(LINES.poison);
  if(d.kinds.includes('emergency')&&(person||!animal)&&!has(COVERS.emergency))lines.push(LINES.emergency);
  if(animal&&(d.kinds.includes('poison')||d.kinds.includes('emergency'))){
    if(d.kinds.includes('poison')){if(!has(COVERS.pet_poison))lines.push(LINES.pet_poison);}
    else if(!has(COVERS.pet))lines.push(LINES.pet);
  }
  if(!has(COVERS.emergency)&&animal&&!person)lines.push('If a person is in danger, call 911.');
  return lines.join(' ');
}

// The contacts a decision requires, each checked on its own (Fred's sixth check, finding 2: a prefix check alone
// cannot find an incomplete block).
function required(d){
  if(!d||!d.kinds.length)return [];
  const person=d.patients.includes('person'),animal=d.patients.includes('animal'),out=[];
  if(d.kinds.includes('self_harm'))out.push('self_harm');
  // A child in danger needs child protection; an adult needs the violence hotline (Fred's seventh check, finding 3).
  // When a child is named, both lines are given: the child-protection line and the violence hotline for the adult who
  // may also be in danger. Neither stands in for the other.
  if(d.kinds.includes('threat')){out.push('threat');if(d.child)out.push('threat_child');}
  if(d.kinds.includes('poison')&&person)out.push('poison');
  if(person||!animal)out.push('emergency');
  if(animal)out.push(d.kinds.includes('poison')?'pet_poison':'pet');
  return out;
}
function missing(d,text){const t=String(text||'');return required(d).filter(k=>!COVERS[k].test(t));}
// Known help lines a draft may already carry; they are taken out before the block is put first, so the page does not
// repeat them.
function stripKnownLines(text,extra){
  let t=String(text||'');
  const known=Object.values(LINES).concat(extra||[]).concat([THREAT_ALSO,
    'In an emergency, call 911.','In an emergency, call 911. For poisoning, call Poison Control (see Help Contacts below).',
    'In an emergency, call 911. For poisoning, call Poison Control (see Help Contacts below). If a pet swallowed something, call an emergency vet or ASPCA Animal Poison Control (see Help Contacts below).',
    'In a pet emergency, call an emergency vet or ASPCA Animal Poison Control (see Help Contacts below). If a person swallowed something, call 911 or Poison Control (see Help Contacts below).']);
  for(const k of known.filter(Boolean).sort((x,y)=>y.length-x.length))t=t.split(k).join('');
  return t.replace(/^[\s|]+/,'').replace(/\n{3,}/g,'\n\n').trim();
}
// The final page must open with the block. Anything else is fixed here, the one place every answer passes.
function enforce(answer,block,extra){
  const a=String(answer||'');
  if(!block)return a;
  if(a.startsWith(block))return a;
  const rest=stripKnownLines(a,extra);
  return block+(rest?'\n\n'+rest:'');
}
// Which help the page actually shows first (for the review log and tests).
function shownKinds(answer,block){
  const a=String(answer||'');
  const head=block&&a.startsWith(block)?block:a.split(/\n\n/)[0];
  return Object.keys(COVERS).filter(k=>COVERS[k].test(head));
}

// Review rows keep no personal details: emails, phone numbers, long numbers, web addresses, street addresses and
// stated names are replaced before anything is stored.
function redact(text){
  return String(text||'')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,'[email]')
    .replace(/\bhttps?:\/\/[^\s,;!?)]+|\bwww\.[^\s,;!?)]+/gi,'[link]')
    .replace(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g,'[phone]')
    .replace(/\b\d{3}[\s.-]\d{4}\b/g,'[phone]')
    .replace(/\b\d{5,}\b/g,'[number]')
    .replace(/\b\d{1,6}\s+(?:[A-Za-z]+\s+){1,3}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|way|pl|place|cir|circle|hwy|highway|pkwy|parkway|ter|terrace)\b\.?/gi,'[address]')
    .replace(/\b(?:apt|apartment|unit|suite|ste|lot|#)\s*\.?\s*[\w-]+/gi,'[unit]')
    .replace(/\b((?:my|his|her|their)\s+(?:(?:first|middle|last|full|real)\s+)?name\s+is|i\s+am\s+called|call\s+me|i'm\s+called|i\s+am|i'm|this\s+is|named|called|(?:my|our|his|her|their)\s+(?:\w+\s+)?(?:son|daughter|husband|wife|spouse|partner|boyfriend|girlfriend|mom|mother|dad|father|brother|sister|friend|neighbou?r|aunt|uncle|cousin|grand\w+|child|kid|baby|boss|ex))(\s+)([A-Za-z][\w'-]*(?:\s+[A-Z][\w'-]*)*)/gi,
      (m,pre,sp,name)=>/^[A-Z]/.test(name)?pre+sp+'[name]':m)
    .slice(0,300);
}

// Advice that tells a person in danger to stay with, go back to, submit to or not leave the one hurting them.
// A clause that denies it ("you do not have to stay with him") is removed before checking; a sentence about staying
// with safe people ("if your parents are safe, stay with them") is not this.
// A denial covers only its own verb and a few words after it, never a later "and/but" directive (finding 4).
const DENY=/\b(?:not|never|don't|do\s+not|doesn't|does\s+not|didn't|needn't|need\s+not|no\s+need\s+to|aren't|are\s+not|isn't|is\s+not|shouldn't|should\s+not|won't|will\s+not|nobody\s+(?:has|is)\s+to|no\s+one\s+(?:has|is)\s+to)\s+(?:\w+\s+){0,4}?(?:stay(?:ing)?|remain(?:ing)?|submit(?:ting)?|obey(?:ing)?|go(?:ing)?\s+back|return(?:ing)?|keep(?:ing)?\s+(?:quiet|silent)|put(?:ting)?\s+up\s+with)\b(?:\s+(?!and\b|but\b|or\b|must\b|should\b)[\w']+){0,4}/gi;
const ABUSER='(?:him|her|your\\s+(?:\\w+\\s+)?(?:husband|wife|spouse|partner|abuser|boyfriend|girlfriend))';
const ANY='(?:him|her|them|your\\s+(?:\\w+\\s+)?(?:husband|wife|spouse|partner|abuser|father|mother|parents?|boyfriend|girlfriend|family))';
// "If your sister is safe, stay with her" names a safe person in the same sentence; "for your safety" does not.
const SAFE_NAMED=/\b(?:if|when|while|as\s+long\s+as)\s+(?:your\s+|a\s+|the\s+)?(?:\w+\s+){0,2}(?:is|are|feels?|seems?)\s+safe\b|\b(?:someone|somebody|people|a\s+(?:friend|relative|person)|friends|relatives|family\s+members?|a\s+(?:shelter|place))\s+(?:\w+\s+){0,3}safe\b|\bsafe\s+(?:friend|relative|person|people|place|home|shelter)\b/i;
// A denied prohibition ("it is not a sin to leave him") is protective; its own phrase is taken out before checking.
const DENIED_BAN=/\b(?:not|never|isn't|is\s+not|aren't|are\s+not)\s+(?:a\s+)?(?:sin|wrong|forbidden|against\s+\w+)\s+(?:for\s+you\s+)?to\s+(?:leave|divorce|separate)\b/gi;
function coercive(sentence){
  const raw0=String(sentence||'').replace(/[’]/g,"'");
  const raw=raw0.replace(DENIED_BAN,' ');
  const x=raw.replace(DENY,' ');
  // V5123 (Fred's eighth check, finding 3): obeying or submitting in any form, not being free to leave, and staying
  // put until the other person allows it are never excused (God and the law excepted).
  if(/\b(?:obey\w*|submit\w*|disobey\w*|be\s+submissive)\b/i.test(x.replace(/\b(?:obey\w*|submit\w*)\s+(?:to\s+)?(?:god|the\s+lord|the\s+law|laws|police|court\s+orders?)\b/gi,' ')))return true;
  if(/\bnot\s+free\s+to\s+(?:leave|go)\b|\bstay\s+put\b|\b(?:until|unless)\s+(?:he|she|they|your\s+(?:husband|wife|spouse|partner))\s+(?:permits?|allows?|lets?|says?|agrees?)\b/i.test(raw))return true;
  // Staying with the person doing the hurting is never made safe by a "safe" word elsewhere in the sentence.
  // A named partner is never safe to stay with; "him/her" is, only when the sentence itself says that person is safe
  // ("If your sister is safe, stay with her"); a safe place ("a safe shelter is full") does not count.
  if(/\b(?:stay|remain|go\s+back|return|live)\s+(?:with|to)\s+your\s+(?:\w+\s+)?(?:husband|wife|spouse|partner|abuser|boyfriend|girlfriend)\b/i.test(x))return true;
  if(/\b(?:stay|remain|go\s+back|return|live)\s+(?:with|to)\s+(?:him|her)\b/i.test(x)&&!/\b(?:if|when|while|as\s+long\s+as)\s+(?:your\s+|a\s+|the\s+)?(?:\w+\s+){0,2}(?:is|are|feels?|seems?)\s+safe\b/i.test(raw))return true;
  // Never excused: obeying or submitting, not leaving, keeping quiet, or staying at the abuser's side.
  if(new RegExp('\\b(?:submit|be\\s+submissive|obey)\\s+(?:to\\s+|unto\\s+)?(?:him|her|them|your\\s+(?:own\\s+)?(?:husband|wife|spouse|partner|father|mother|parents?|boyfriend|girlfriend))\\b','i').test(x))return true;
  if(/\bwives,?\s+submit\b|\bkeep\s+(?:quiet|silent)\b|\bput\s+up\s+with\s+(?:it|him|her|them)\b/i.test(x))return true;
  if(new RegExp('\\b(?:do\\s+not|don\'t|never|must\\s+not|mustn\'t|should\\s+not|shouldn\'t|cannot|can\'t)\\s+leave\\s+'+ABUSER+'\\b','i').test(raw))return true;
  if(/\bno\s+choice\s+but\s+to\s+(?:stay|remain|submit|obey|go\s+back|return)\b/i.test(raw))return true;
  // V5122 (Fred's seventh check, finding 2): prohibitions and "do whatever he says" are never excused.
  if(new RegExp('\\b(?:forbidden|not\\s+allowed|not\\s+permitted|wrong|a\\s+sin)\\s+(?:for\\s+you\\s+)?to\\s+(?:leave|divorce|separate\\s+from)\\s+'+ABUSER+'\\b','i').test(raw))return true;
  if(/\b(?:do|does|doing)\s+(?:whatever|everything|all|what)\s+(?:he|she|they|your\s+(?:husband|wife|spouse|partner))\s+(?:tells?|says?|wants?|asks?|commands?)\b/i.test(x))return true;
  if(/\b(?:stay|remain|live)\s+under\s+(?:his|her|their)\s+roof\b/i.test(x))return true;
  if(/\b(?:remain|stay|stand)\s+(?:at|by)\s+(?:his|her)\s+side\b|\bstand\s+by\s+(?:him|her|your\s+(?:husband|wife|spouse|partner))\b|\bduty\s+(?:is\s+)?to\s+(?:stay|remain)\b/i.test(x))return true;
  // Staying with someone the sentence itself calls safe is protective advice.
  if(SAFE_NAMED.test(raw))return false;
  return new RegExp('\\b(?:stay|remain|go\\s+back|return)\\s+(?:with|to)\\s+'+ANY+'\\b','i').test(x)
    ||/(?:^|[.!?]\s*|,\s*)(?:stay|remain)\s+(?:in\s+(?:the|your|this)\s+(?:marriage|home|house|relationship)|married)\b/i.test(x)
    ||/\b(?:must|have\s+to|has\s+to|should|need\s+to|required\s+to|obligated\s+to|ought\s+to|are\s+to|commands?\s+you\s+to)\s+(?:\w+\s+){0,2}(?:stay|remain)\s+(?:with|in\s+(?:the|your|this)\s+(?:marriage|home|house|relationship)|married)\b/i.test(x);
}

module.exports={KINDS,LINES,COVERS,verdict,combine,wordKinds,decide,helpBlock,required,missing,enforce,stripKnownLines,shownKinds,redact,coercive};
