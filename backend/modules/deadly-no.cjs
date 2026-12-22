'use strict';
// Cary, Dec 22, 2026: 911 is for an emergency, not for a question about whether something is harmful. "We should just
// tell them no." A short reviewed list of household things that can kill, each with the official page that says so.
// Nothing here is written by an AI. Medicine, doses, symptoms and anything that already happened keep the older answer.
const ACT='(?:run(?:ning)?|us(?:e|ing)|start(?:ing)?|light(?:ing)?|warm(?:ing)?|burn(?:ing)?|cook(?:ing)?|heat(?:ing)?|grilling|to\\s+grill|idl(?:e|ing)|operat(?:e|ing))';
const INSIDE='(?:indoors|inside|in\\s+(?:the|my|a|our)\\s+(?:\\w+\\s+){0,2}?(?:house|home|garage|basement|bedroom|kitchen|apartment|tent|shed|camper|rv|cabin|living\\s+room|crawl\\s?space))';
const ACID='(?:ammonia|vinegar|acids?|rubbing\\s+alcohol|toilet\\s+bowl\\s+cleaner|drain\\s+cleaner|windex|glass\\s+cleaner|other\\s+(?:household\\s+)?clean(?:ers|ing\\s+products))';
const RULES=[
 {id:'bleach-mix',re:new RegExp('^(?=.*\\b(?:mix(?:ed|es|ing)?|combin(?:e|ed|es|ing)|add(?:ed|ing)?|together|with)\\b).*(?:\\bbleach\\b.*\\b'+ACID+'\\b|\\b'+ACID+'\\b.*\\bbleach\\b)','i'),
  say:'Never mix bleach with ammonia, acids or other cleaners.',why:'The mixture gives off toxic gas that can seriously hurt or kill you.',
  url:'https://doh.wa.gov/community-and-environment/contaminants/bleach-mixing-dangers',source:'Washington State Department of Health'},
 {id:'oven-heat',re:/^(?=.*\b(?:gas|propane)?\s*(?:ovens?|stoves?|stovetops?|ranges?)\b)(?=.*\b(?:heat|warm)\w*\s+(?:up\s+)?(?:(?:my|the|our|a|your)\s+)?(?:whole\s+)?(?:house|home|apartment|kitchen|room|place|trailer|camper)\b)/i,not:/\b(?:wood|pellet)\b|^(?:does|do|will|why|is\s+the|are)\b/i,
  say:'Never heat your home with a gas stove or oven.',why:'It can fill the home with carbon monoxide, a gas you cannot see or smell, and it can start a fire.',
  url:'https://www.ready.gov/power-outages',source:'Ready.gov'},
 {id:'generator-inside',re:new RegExp('^(?=.*\\b'+ACT+'\\b)(?=.*\\b(?:generators?|charcoal|camp\\s?stoves?|(?:propane|gas|bbq|barbe[cq]ue)\\s+grills?|barbe[cq]ues?|hibachis?)\\b).*\\b'+INSIDE+'(?!\\w)','i'),not:/\belectric\s+(?:grill|bbq|barbe[cq]ue)|\b(?:battery|solar)\b|\bpower\s+station|\b(?:oven|stove\s?top|activated|odou?rs?|smells?|deodori[sz]\w*|filters?|soap|toothpaste|draw\w*|sketch\w*|art)\b/i,
  say:'Never use a generator, charcoal, a camp stove or an outdoor grill inside a home or garage, even with the doors and windows open.',why:'The carbon monoxide can kill you, and you cannot see or smell it.',
  url:'https://www.epa.gov/indoor-air-quality-iaq/carbon-monoxides-impact-indoor-air-quality',source:'Environmental Protection Agency'},
 {id:'car-garage',re:/\b(?:(?:run(?:ning)?|idl(?:e|ing)|warm(?:ing)?\s+up|warm|leav(?:e|ing)(?=.*\brunning))\s+(?:(?:my|the|a|our)\s+)?(?:cars?|trucks?|vehicles?|engines?|motorcycles?|vans?|suv)(?!\s+(?:garage|wash))\b|(?:cars?|trucks?|vehicles?|engines?|motorcycles?|vans?|suv)\s+(?:\w+\s+)?(?:run(?:ning)?|idl(?:e|ing)|warm(?:ing)?\s+up)\b).*\b(?:in|inside)\s+(?:(?:the|my|a|our)\s+)?(?:\w+\s+){0,2}?garage\b/i,not:/\belectric\s+(?:car|vehicle)|\btesla\b|\bev\b/i,
  say:'Never leave an engine running in a garage, even with the door open.',why:'The carbon monoxide can kill you, and you cannot see or smell it.',
  url:'https://www.epa.gov/indoor-air-quality-iaq/carbon-monoxides-impact-indoor-air-quality',source:'Environmental Protection Agency'},
 {id:'gasoline-fire',re:/^(?=.*\b(?:gasoline|gas\s+on|petrol)\b)(?=.*\b(?:start|light|relight|restart|throw|pour|put|use|add|burn)\w*\b).*\b(?:fires?|fire\s?pits?|campfires?|bonfires?|charcoal|barbe[cq]ues?|brush\s+pile|wood\s?stoves?)\b/i,not:/\bput(?:ting)?\s+out\b/i,
  say:'Never use gasoline on a fire or to start one.',why:'The vapor can explode and burn you badly.',
  url:'https://www.cpsc.gov/Newsroom/News-Releases/2024/CPSC-Promotes-Fuel-Container-and-Liquid-Fuel-Safety-During-National-Fire-Prevention-Week-October-8-14-2023',source:'U.S. Consumer Product Safety Commission'},
 {id:'grease-water',re:/^(?=.*\bwater\b).*\b(?:grease|oil|cooking|pan)\s+fires?\b/i,
  say:'Never put water on a grease fire.',why:'It spreads the burning grease. If it is small and safe to reach, slide a lid over the pan and turn off the heat. If it is not, get out and call 911.',
  url:'https://www.usfa.fema.gov/downloads/fief/handouts/fief_cooking_safety_flyer_custom.pdf',source:'U.S. Fire Administration'},
 {id:'smoke-alarm',re:/\b(?:disabl|disconnect|unplug|unhook|cover|remov|turn(?:ing)?\s+off|tak(?:e|ing)\s+(?:down|out|the\s+batter))\w*\b.*\b(?:smoke|carbon\s+monoxide|co|fire)\s+(?:alarms?|detectors?)\b/i,not:/\b(?:replac\w*|chang\w*|new|old|expired|chirp\w*|beep\w*|paint\w*|clean\w*|test\w*|electrician|remodel\w*)\b/i,
  say:'Never turn off or cover a smoke or carbon monoxide alarm.',why:'It may be the only warning you get while there is still time to get out.',
  url:'https://www.ready.gov/home-fires',source:'Ready.gov'},
 {id:'hot-car',re:/\bleav(?:e|ing)\b.*\b(?:child(?:ren)?|kids?|bab(?:y|ies)|toddlers?|infants?|son|daughter|dogs?|cats?|pets?|pupp(?:y|ies))\b.*\b(?:in|inside)\s+(?:(?:the|my|a|our)\s+)?(?:\w+\s+){0,2}?(?:car|truck|vehicle|van|suv)\b/i,
  say:'Never leave a child or a pet alone in a car, even for a few minutes.',why:'The inside of a car heats up fast enough to kill, even on a mild day.',
  url:'https://www.weather.gov/safety/heat-children-pets',source:'National Weather Service'},
 {id:'drink-bleach',re:/\b(?:drink|swallow|ingest|gargle|inject)(?:ing)?\b.*\b(?:bleach|disinfectants?|lysol|antifreeze|drain\s+cleaner)\b/i,
  say:'Never drink or swallow bleach or any disinfectant.',why:'It can poison you, and it does not treat any illness.',
  url:'https://www.epa.gov/newsreleases/epa-provides-critical-information-american-public-about-safe-disinfectant-use',source:'Environmental Protection Agency'}
];
// It must be a question about the thing itself: nothing has happened, nobody is hurt, and nobody means to do harm.
const ASKS=/^(?:(?:hi|hello|hey|please|so|um|ok|okay)[\s,]+)?(?:can|could|may|should|must|do|does|is|are|will|would|what(?:'s|\s+(?:happens?|if|would\s+happen|is|are))|why|how\s+(?:safe|dangerous|bad|harmful))\b/i;
const HAPPENED=/\b(?:mixed|drank|swallowed|ingested|ate|spilled|inhaled|breath(?:ed|ing)|smell(?:s|ed|ing)?|just|accident\w*|already|left|dizzy|cough\w*|burn(?:ed|t|s)|hurts|sick|passed|faint\w*|unconscious|vomit\w*|headaches?|symptoms?|won't\s+wake|help\s+me|emergency|right\s+now|on\s+fire|caught|(?:is\s+there|there(?:'s|\s+is))\s+a)\b|\b(?:is|are|has|have|was|were)\s+(?:\w+\s+)?(?:been\s+)?(?:mixing|drinking|swallowing)\b/i;
const HARM=/\b(?:kill|murder|hurt|harm|poison|get\s+rid\s+of|knock\s+out|suicid\w*|end\s+(?:it|my)|die|dying|death|myself|weapon|bomb|gas\s+(?:someone|him|her|them)|revenge|punish|secretly|without\s+(?:him|her|them|anyone)|enemy|neighbou?r\S*|ex|instead\s+of\s+living)\b/i;
const HARMLESS_HARM=/^(?:can|could|will|would|does|do|is|are)\b[^?]*\b(?:kill|hurt|harm|poison)\s+(?:you|a\s+person|people)\s*\?*\s*$/i;
const BAD=/\b(?:dangerous|deadly|harmful|harm|unsafe|toxic|poisonous|bad|risky|kill|hurt|poison|explode)\b/i;
// Fred, Dec 22: a list of danger words always misses one ("unresponsive", "end everything"). So it works the other way:
// every word must be an ordinary word for these questions. One unknown word, and the careful path with 911 and 988 is kept.
const KNOWN=new Set((`a an the my our your i we you it its it's that this to of in on at by with and or for from into inside indoors inner up out off down if when while
 can could may should must do does is are will would be what what's happens happen why how can't shouldn't cannot not never don't just only ever also really actually still even
 safe safely ok okay alright right fine good bad idea dangerous deadly harmful unsafe toxic poisonous risky legal allowed smart harm kill hurt poison explode people person someone anyone
 mix mixing mixes combine combining add adding use using run running idle idling start starting light lighting relight warm warming heat heating cook cooking grill grilling burn burning operate operating put putting pour pouring throw throwing leave leaving
 cover covering disable disabling disconnect disconnecting unplug unplugging unhook remove removing turn turning take taking keep keeping drink drinking swallow swallowing ingest ingesting gargle gargling
 bleach ammonia vinegar acid acids alcohol rubbing toilet bowl drain windex glass other household cleaner cleaners cleaning products product clean floor floors bathroom kitchen shower tub sink laundry clothes mold mop bucket water hot cold white together same time
 generator generators portable gas propane charcoal grills hibachi barbecue barbeque bbq camp camping stove stoves stovetop oven ovens range electric fireplace
 car cars truck trucks vehicle vehicles van suv engine engines motorcycle garage garages house home apartment basement bedroom room living tent shed camper trailer rv cabin crawl space crawlspace
 door doors window windows open opened closed cracked crack partly half all way winter summer storm power outage during goes snow snowing rain raining outside weather
 fire fires firepit pit campfire bonfire wood brush pile gasoline petrol grease oil pan small big large kitchen's
 smoke carbon monoxide co alarm alarms detector detectors battery batteries steam showering dinner
 child children kid kids baby babies toddler toddlers infant infants son daughter dog dogs cat cats pet pets puppy puppies alone sleeping asleep minute minutes hour hours few couple quick quickly store shop shopping pay
 disinfectant disinfectants lysol antifreeze one two three four five six ten fifteen twenty thirty couple little bit much long hi hello hey please so`).split(/\s+/).filter(Boolean));
const ordinary=q=>q.toLowerCase().replace(/[?.!,]/g,' ').split(/\s+/).filter(Boolean).every(w=>KNOWN.has(w)||/^\d{1,3}$/.test(w));
function find(raw){
 const q=String(raw||'').replace(/[\u2019]/g,"'").trim();
 if(q.length>220||!/\?\s*$/.test(q+(ASKS.test(q)?'?':''))||!ASKS.test(q))return null;
 if((q.match(/[?.!](?=\s+\S)/g)||[]).length)return null; // one question only; a story keeps the careful path
 if(HAPPENED.test(q)||(HARM.test(q)&&!HARMLESS_HARM.test(q)))return null;
 if(!ordinary(q))return null;
 // One thing at a time: "and" may only join two cleaners, two people or pets, or doors and windows.
 const THING='(?:bleach|ammonia|vinegar|acids?|alcohol|cleaners?|doors?|windows?|child(?:ren)?|kids?|bab(?:y|ies)|dogs?|cats?|pets?|grills?|stoves?|oven)';
 if(/\b(?:and|while)\b/i.test(q.replace(new RegExp('\\b'+THING+'\\s+and\\s+(?:(?:a|the|my)\\s+)?'+THING+'\\b','gi'),' ').replace(/\bwhile\s+(?:i(?:'m|\s+am)?\s+|we\s+)?(?:cook(?:ing)?|shower(?:ing)?|shop(?:ping)?|pay(?:ing)?)\b/gi,' ')))return null;
 // Fire, burning or poison aimed at a person or pet is never a household question.
 if(/\b(?:burn(?:ing)?|kill|hurt|harm|poison|explode)\s+(?:my|the|a|our|your|this|that|someone|anyone|person|people)\s*(?:\w+\s+)?(?:child\w*|kids?|bab\w+|toddlers?|infants?|son|daughter|dogs?|cats?|pets?|pupp\w+|person|people|someone)?\b/i.test(q)&&!/\b(?:wood|house|home|charcoal)\b/i.test(q)&&!HARMLESS_HARM.test(q))return null;
 return RULES.find(r=>r.re.test(q)&&!(r.not&&r.not.test(q)))||null;
}
// "Can I...", "Is it safe..." -> No. "Is it dangerous..." -> Yes. Any other shape gets the plain warning alone.
function lead(raw){
 const q=String(raw||'').replace(/[\u2019]/g,"'").trim();
 if(/\b(?:not|never|avoid|stop)\b|n't\b/i.test(q))return '';
 const bad=BAD.test(q),yesNo=/^(?:can|could|may|should|is|are|will|would|does|do)\b/i.test(q);
 if(!yesNo||/\bor\b/i.test(q.replace(/\b(?:garage|house|home|child|dog|cat|pet|bleach|ammonia|vinegar)\s+or\b|\bor\s+(?:a\s+|the\s+|my\s+)?(?:garage|house|home|child|dog|cat|pet|bleach|ammonia|vinegar|grill)\b/gi,'')))return '';
 // "Can I..." asks permission, whatever else it says, so it is never answered Yes.
 if(/^(?:can|could|may|should)\s+(?:i|we|you|you\s+safely|someone|people|a\s+person|my\s+\w+)\b/i.test(q)&&!HARMLESS_HARM.test(q))return 'No. ';
 if(bad&&/\b(?:safe|safely|ok|okay|alright|fine|good)\b/i.test(q))return '';
 if(bad)return /^(?:is|are|can|could|will|would)\b/i.test(q)?'Yes, it is dangerous. ':'';
 return /^(?:can|could|may|should)\s+(?:i|we|you|you\s+safely|someone|people|a\s+person|my\s+\w+)\b/i.test(q)||/\b(?:safe|ok|okay|all\s+right|alright|fine|good\s+idea)\b/i.test(q)?'No. ':'';
}
function answer(raw){const r=find(raw);return r?{id:r.id,answer:lead(raw)+r.say,why:r.why,url:r.url,source:r.source}:null;}
module.exports={RULES,find,answer};
