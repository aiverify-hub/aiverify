'use strict';
// Deterministic route: no provider requests and no selected/verified-video claim.
function result(job,deps){
 if(typeof job!=='string'||!job.trim()||job.length>1000)throw new RangeError('Enter a job, up to 1,000 characters.');
 job=job.trim();
 const decision=deps.safety(job),emergency=String(decision.block||'');
 const subject=job.replace(/\b(?:glue|nail|caulk(?:ing)?|heat)\s+guns?\b/gi,'tool').replace(/\btreat(?:ing)?\s+(?:(?:a|the|my|wood|wooden)\s+)*(?:deck|stain|fence|wood)\b/gi,'maintain material');
 const medical=/\b(?:blood pressure|lose weight|weight loss|cpr|stop bleeding|deliver\s+(?:a\s+)?baby|give\s+(?:an?\s+)?injection|inject\w*|medic\w*|treat(?:ment|ing)?|dos(?:e|age)|pills?|insulin|surgery|stitches)\b/i.test(subject);
 const restricted=medical||/\b(?:weapons?|guns?|firearms?|ammunition|bombs?|explosives?|suicid\w*|self[- ]harm|kill|murder|hurt|poison|drugs?|cocaine|heroin|methamphetamine|fentanyl|break(?:ing)?\s+in(?:to)?|burglary|pick\s+(?:a\s+)?lock|hotwire)\b/i.test(subject);
 if(medical&&!emergency)return {ok:true,job,url:'',safety:'',answer:(/\bcpr\b/i.test(job)?'In an emergency, call 911. ':'')+'Please use Questions for this request.'};
 if(emergency||restricted||deps.dangerous('how to '+job))return {ok:true,job,url:'',safety:emergency,answer:[emergency,'Please use Questions for this request.'].filter(Boolean).join(' ')};
 let safety='';
 if(/\b(?:gas|propane)\b/i.test(job))safety='If you smell gas, leave and call the gas company or 911 from outside.';
 else if(/\b(?:electrical|electric|wiring|wire|outlet|breaker|light\s+switch|ceiling fan|dimmer|thermostat|water heater)\b/i.test(job))safety='Turn off the breaker first.';
 else if(/\b(?:jack|jacking|flat tire|under\s+(?:a|the|my)\s+car)\b/i.test(job))safety='Never get under a car supported only by a jack; use rated jack stands on level ground.';
 else if(/\b(?:ladder|roof|rooftop)\b/i.test(job))safety='Use a stable ladder on level ground; avoid roof work without proper fall protection.';
 else if(/\b(?:chemicals?|bleach|ammonia|solvent|acid|pesticide|drain cleaner)\b/i.test(job))safety='Follow the product label, ventilate the area, and never mix chemicals.';
 else if(/\b(?:chainsaw|cut\s+down\s+(?:a\s+)?tree)\b/i.test(job))safety='Use a professional for large trees or work near wires.';
 else if(/\bradiator\b/i.test(job))safety='Never open a hot radiator cap; let the engine cool.';
 else if(/\bmower blade\b/i.test(job))safety='Disconnect the spark plug wire before working on a mower blade.';
 else if(/\b(?:car battery|jump[ -]start)\b/i.test(job))safety="Follow the owner's manual for the order of the cables.";
 return {ok:true,job,url:deps.url(deps.phrase(job)),safety,answer:safety};
}
module.exports={result};
