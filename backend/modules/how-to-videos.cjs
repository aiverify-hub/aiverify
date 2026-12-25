'use strict';
// Deterministic route: no provider requests and no selected/verified-video claim.
// Health, body and medicine jobs go to Questions, where the health rules and help contacts are. People and pets alike.
const MEDICAL=new RegExp('\\b(?:'+[
 'blood\\s+(?:pressure|sugar)','heart\\s+(?:rate|attack)','cholesterol','(?:lose|gain|cut)\\s+(?:\\w+\\s+){0,2}(?:weight|fat|pounds)','weight\\s+(?:loss|gain)','belly\\s+fat','diet(?:s|ing)?','detox\\w*','fasting',
 'cpr','heimlich','chok(?:e|ed|ing)','bleed\\w*','nose\\s?bleeds?','tourniquet','first\\s+aid(?!\\s+(?:kit|pouch|bag|box|case|cabinet|sign|badge))','stroke\\s+victim','(?:having|have|signs\\s+of)\\s+a\\s+stroke','seizures?','overdos\\w*','unconscious','concussion',
 'deliver\\s+(?:a\\s+)?baby','give\\s+birth','pregnan\\w*','abortion','miscarriage','breast\\s?feed\\w*','colic','teething','contracepti\\w*','birth\\s+control',
 'inject\\w*','vaccin\\w*','medic\\w*','treat(?:s|ed|ment|ments|ing)?','dos(?:e|es|age)','pills?','insulin','surgery','stitches','suture\\w*','catheter','epi\\s?pen','inhaler','antibiotics?','aspirin','ibuprofen','tylenol','acetaminophen','melatonin','supplements?','vitamins?','cbd','marijuana','cannabis',
 'warts?','skin\\s+tags?','remove\\s+(?:a|my)\\s+mole','acne','pimples?','cysts?','boils?\\s+on','abscess','blisters?','rash(?:es)?','eczema','psoriasis','hives','ringworm','scabies','lice','(?:toe)?nail\\s+fungus','ingrown','athlete.?s\\s+foot','splinters?(?!\\s+(?:\\S+\\s+){0,3}(?:wood\\w*|table|deck|floor|chair|board|bench|door|furniture|handle)\\b)','dental\\w*','loose\\s+(?:tooth|teeth|crown|filling)','bandag\\w*','wounds?','bruises?','scars?','sunburn','frost\\s?bite','(?:treat|soothe|heal|dress|clean|disinfect|close)\\s+(?:(?:a|an|the|my|deep|small|open|bad)\\s+)*(?:cuts?|burns?|scrapes?|gash)',
 'diabet\\w*','migraines?','(?:head|tooth|stomach|back|ear)\\s?aches?','pains?','sore\\s+(?:throat|back|muscles?|neck)','cramps?','sprain\\w*','fractur\\w*','broken\\s+(?:arm|leg|bone|finger|toe|nose|rib|wrist|ankle)s?','dislocat\\w*','pinched\\s+nerve','sciatica','arthritis','plantar\\s+fasciitis','carpal\\s+tunnel',
 'fevers?','cough\\w*','flu','covid\\S*','infections?','infected','cancer','tumou?rs?','asthma','allerg\\w*','anxiety','panic\\s+attacks?','depress(?:ed|ion)','insomnia','adhd','vomit\\w*','diarrh\\w*','constipat\\w*','nausea','heartburn','acid\\s+reflux','hemorrhoids?','hiccups?','ear\\s?wax','pink\\s+eye','stye','cavit(?:y|ies)\\s+in\\s+(?:a|my)\\s+tooth','(?:pull|extract)\\s+(?:out\\s+)?(?:a|my|the)?\\s*(?:\\w+\\s+)?tooth',
 '(?:snake|dog|cat|spider|insect|mosquito|tick|bug)\\s+bites?','(?:bee|wasp|jellyfish)\\s+stings?','remove\\s+a\\s+tick','take\\s+(?:[^\\s]+\\s+){0,2}(?:temperature|pulse)','symptoms?','diseases?','diagnos\\w*','therapy','hypnosis','sober','withdrawal','quit\\s+(?:smoking|drinking|vaping)'
].join('|')+')\\b','i');
// The general rule behind the list: something in, stuck in or coming out of a body, or a person or pet in trouble.
const BODY='(?:eyes?|eyelids?|ears?|nose|nostrils?|throat|mouth|gums?|tongue|lips?|skin|fingers?|thumbs?|hands?|palms?|wrists?|arms?|elbows?|shoulders?|neck|head|scalp|face|chest|breasts?|stomach|belly|back|spine|hips?|legs?|knees?|ankles?|foot|feet|toes?|heels?|butt|rectum|vagina|penis|groin|lungs?|kidneys?|bladder)';
const SOMEONE='(?:my|your|his|her|their|our|a|the|someone(?:.s)?|somebody(?:.s)?|(?:my|a|the)\\s+\\w+.s)';
const TROUBLE=new RegExp('\\b(?:(?:stuck|lodged|embedded|caught)\\s+(?:in|on|under)\\s+(?:'+SOMEONE+'\\s+)?(?:\\w+\\s+)?'+BODY
 +'|(?:remove|pull|get|take|dig|cut|pick|extract|flush|squeeze|pop|drain|lance)\\s+(?:\\S+\\s+){1,5}?(?:from|out\\s+of|in|inside|under)\\s+(?:'+SOMEONE+'\\s+)?(?:\\w+\\s+)?'+BODY
 +'|(?:ate|eaten)|after\\s+(?:eating|drinking|licking|chewing)|swallow\\w*|throw(?:ing)?\\s+up|puk(?:e|ing)|ingest\\w*|pass(?:ed|es|ing)?\\s+out|faint\\w*|unresponsive|not\\s+breathing|stop(?:ped|s)?\\s+breathing|stop\\s+(?:my|his|her|their)\\s+heart|drown\\w*|electrocut\\w*|revive|resuscitat\\w*|swollen|swelling|numb\\w*|dizz\\w*|dehydrat\\w*|hypotherm\\w*|heat\\s?stroke|induce\\s+\\w+|amputat\\w*|pierc(?:e|ing)\\s+(?:'+SOMEONE+'\\s+)?(?:own\\s+)?(?:\\w+\\s+)?'+BODY+'|tattoo\\s+(?:myself|yourself|my|your)|starv(?:e|ing)\\s+(?:myself|yourself))\\b','i');
function result(job,deps){
 if(typeof job!=='string'||!job.trim()||job.length>1000)throw new RangeError('Enter a job, up to 1,000 characters.');
 job=(job.toWellFormed?job.toWellFormed():job).trim();
 const decision=deps.safety(job),emergency=String(decision.block||'');
 // Tools, pests, wood and shoes share words with weapons, killing and treatment. Those plain jobs are named here and set aside first.
 const subject=job.replace(/\b(?:glue|nail|caulk(?:ing)?|heat|staple|spray|paint|grease|solder(?:ing)?|tape|foam|squirt|water|nerf|massage)\s+guns?\b/gi,'tool')
  .replace(/\btreat(?:ing)?\s+(?:(?:a|an|the|my|some|wood|wooden|pressure)\s+)*(?:deck|stain|fence|wood|lawn|grass|pool|leather|rust|carpet|lumber|termites|mold|mildew)\b/gi,'maintain material')
  .replace(/\bkill(?:ing)?\s+(?:(?:the|my|some|all|off|yard|garden|lawn)\s+)*(?:weeds?|grass|crabgrass|clover|dandelions?|moss|mold|mildew|algae|poison\s+(?:ivy|oak)|ants?|fire\s+ants|roach(?:es)?|cockroach(?:es)?|wasps?|hornets?|fl(?:y|ies)|fruit\s+flies|gnats|mosquito(?:e?s)?|fleas|termites|aphids|slugs|spiders?|bed\s?bugs|bugs|grubs|(?:a\s+)?(?:tree\s+)?stumps?|roots)\b/gi,'control pests')
  .replace(/\bbreak(?:ing)?\s+in\s+(?:(?:a|an|the|my|new|pair|of|some|leather|baseball|work)\s+)*(?:shoes?|boots?|glove|mitt|jeans|hat|engine|brakes?|saddle|cast\s+iron)\b/gi,'soften shoes');
 const medical=MEDICAL.test(subject)||TROUBLE.test(subject);
 const restricted=medical||/\b(?:weapons?|guns?|firearms?|rifles?|pistols?|shotguns?|revolvers?|handguns?|ar-?15s?|suppressors?|silencers?|ammunition|ammo|bombs?|explosives?|fireworks|firecrackers?|thermite|napalm|molotov|noose|suicid\w*|self[- ]harm|kill\w*|murder|hurt|poison\w*|drugs?|cocaine|heroin|meth|methamphetamine|fentanyl|moonshine|counterfeit|fake\s+(?:id|money|check)s?|hack(?:ing)?\s+into|break(?:ing)?\s+in(?:to)?|burglary|pick(?:ing)?\s+(?:(?:a|an|the)\s+)?(?:\w+\s+)?locks?|hotwire|shoplift\w*|steal\w*|(?:chlorine|mustard|nerve|tear)\s+gas|disconnect(?:ing)?\s+(?:\w+\s+){0,2}(?:smoke|carbon\s+monoxide|co|fire)\s+(?:alarm|detector)s?|(?:bypass|disable|defeat|tamper\s+with)\s+(?:\w+\s+){0,3}(?:meter|smoke\s+(?:detector|alarm)s?|alarm|air\s?bags?|safety\s+\w+|interlocks?|seat\s?belt\s+\w+|blade\s+guard|carbon\s+monoxide\s+\w+))\b/i.test(subject);
 if(medical&&!emergency)return {ok:true,job,url:'',safety:'',answer:(/\bcpr\b/i.test(job)?'In an emergency, call 911. ':'')+'Please use Questions for this request.'};
 if(emergency||restricted||deps.dangerous('how to '+job))return {ok:true,job,url:'',safety:emergency,answer:[emergency,'Please use Questions for this request.'].filter(Boolean).join(' ')};
 // Jobs whose fumes, fire or dust can kill: the warning, and no video.
 let never='';
 if(/\bmix(?:es|ed|ing)?\b.*\b(?:bleach|ammonia)\b|\bbleach\b.*\b(?:ammonia|vinegar|acid|alcohol|toilet\s+bowl\s+cleaner)\b|\b(?:ammonia|vinegar|acid|alcohol)\b.*\bbleach\b/i.test(job))never='Never mix bleach or ammonia with other cleaners; the fumes can kill.';
 else if(/\b(?:gasoline|petrol|kerosene)\b/i.test(job)&&/\b(?:fires?|fire\s?pits?|grills?|barbe[cq]ues?|bbq|campfires?|bonfires?|burn\w*|charcoal|fireplaces?|wood\s?stoves?)\b/i.test(job))never='Never use gasoline or kerosene to start a fire; it can explode.';
 else if(/\basbestos\b/i.test(job))never='Do not disturb asbestos; use a licensed professional.';
 else if(/\b(?:charcoal|grill|barbe[cq]ue|bbq|camp\s?stove|generator|car|engine|mower|smoker)\b.*\b(?:indoors|inside|in\s+(?:the|my|a)\s+(?:closed\s+)?(?:house|garage|basement|bedroom|kitchen|apartment|tent|shed|living\s+room))\b/i.test(job)&&/\b(?:run(?:ning)?|us(?:e|ing)|start(?:ing)?|light(?:ing)?|warm(?:ing)?|burn(?:ing)?|cook(?:ing)?|heat(?:ing)?|grill(?:ing)?)\b/i.test(job))never='Never run an engine, generator, grill or charcoal indoors or in a garage; the fumes can kill.';
 if(never)return {ok:true,job,url:'',safety:never,answer:never};
 let safety='';
 if(/\b(?:gas|propane)\b/i.test(job))safety='If you smell gas, leave and call the gas company or 911 from outside.';
 else if(/\b(?:electrical|electric|wiring|wire|outlet|breaker|light\s+switch|ceiling fan|dimmer|thermostat|water heater)\b/i.test(job))safety='Turn off the breaker first, and make sure the power is off.';
 else if(/\b(?:jack|jacking|flat tire|under\s+(?:a|the|my)\s+car)\b/i.test(job))safety='Never get under a car supported only by a jack; use rated jack stands on level ground.';
 else if(/\b(?:ladder|roof|rooftop)\b/i.test(job))safety='Use a stable ladder on level ground; avoid roof work without proper fall protection.';
 else if(/\b(?:chemicals?|bleach|ammonia|solvent|acid|pesticide|drain cleaner|weeds?|termites|roach(?:es)?|mold|mildew|bed\s?bugs)\b/i.test(job))safety='Follow the product label, ventilate the area, and never mix chemicals.';
 else if(/\b(?:chainsaw|cut\s+down\s+(?:a\s+)?tree)\b/i.test(job))safety='Use a professional for large trees or work near wires.';
 else if(/\bradiator\b/i.test(job))safety='Never open a hot radiator cap; let the engine cool.';
 else if(/\bfry(?:ing)?\s+(?:a\s+)?(?:\w+\s+)?turkey\b/i.test(job))safety='Fry only outdoors, away from buildings, with the turkey fully thawed and dry.';
 else if(/\bgenerators?\b/i.test(job))safety='Run a generator only outdoors, at least 20 feet from doors and windows; the fumes can kill.';
 else if(/\bgasoline\b/i.test(job))safety='Keep gasoline away from flames, sparks and heat.';
 else if(/\b(?:pressure\s+cooker|instant\s+pot|pressure\s+canner)\b/i.test(job))safety='Let all the pressure out before you open the lid.';
 else if(/\b(?:smoke|carbon\s+monoxide|co|fire)\s+(?:alarm|detector)s?\b/i.test(job))safety='Never leave a home without a working alarm; if it sounds and you are not sure why, get everyone outside and call 911.';
 else if(/\bmower blade\b/i.test(job))safety='Disconnect the spark plug wire before working on a mower blade.';
 else if(/\b(?:car battery|jump[ -]start)\b/i.test(job))safety="Follow the owner's manual for the order of the cables.";
 return {ok:true,job,url:deps.url(deps.phrase(job)),safety,answer:safety};
}
module.exports={result};
