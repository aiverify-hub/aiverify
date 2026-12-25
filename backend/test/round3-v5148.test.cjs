'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const R=require('../modules/reference-charts.cjs'),C=require('../modules/current-clock.cjs');
process.env.AIV_TEST_EXPORTS='1';require('node:http').Server.prototype.listen=function(){return this;};
const B=require('../index.js'),source=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
const decode=body=>JSON.parse(body.split('\n').find(x=>x.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
const scope=(q,fn,at='2026-12-25T15:00:00Z')=>B.V5003_POLICY_CONTEXT.run({raw:q,state:{},clockV5148:C.clock(at)},fn);
const final=(q,body)=>decode(B.v3700FinalizePublicBody(q,body));
function fn(name){const start=source.search(new RegExp('^(?:async )?function '+name+'\\(','m'));return source.slice(start,source.indexOf('\n}',start)+2);}
test('month/day means upcoming, today included; explicit past year and invalid dates retain meaning',()=>{
 for(const [when,today,want] of [['january 1','2026-12-25','2027-01-01'],['december 25','2026-12-25','2026-12-25'],['december 24','2026-12-25','2027-12-24'],['january 1, 2026','2026-12-25','2026-01-01'],['february 29','2026-12-25','2028-02-29'],['february 30','2026-12-25','']])a.equal(R.requestedDay(when,today),want);
 a.match(R.closingAnswer('Are government offices closed on January 1?','2026-12-25').answer,/January 1, 2027/);
});
test('all closingIntent entities retain calendar ownership, sources and plain words through final sealing',()=>{
 for(const [entity,source] of [['bank','Federal Reserve'],['banks','Federal Reserve'],['stock market','NYSE'],['NYSE','NYSE'],['post office','USPS'],['USPS','USPS'],['federal offices','OPM'],['government offices','OPM']]){
  const q='Are the '+entity+' open today?';scope(q,()=>{const c=final(q,B.v5148ReferenceResponse(q));a.equal(c.status,'ANSWERED');a.equal(c.source,source);a.equal(c.route,'reference/holiday-calendar/v5148');a.match(c.answer,/closed today, Friday, December 25, 2026,? for Christmas Day\./);a.doesNotMatch(c.answer,/America\/New_York/);a.equal(c.referenceChartV5148.kind,'holidays');});
 }
 a.equal(R.closingAnswer('Are banks open today?','2026-12-25').answer,'Most banks are closed today, Friday, December 25, 2026, for Christmas Day. Hours can vary, so check with your bank.');
 a.equal(R.closingAnswer('Is the stock market open Monday?','2026-12-25').answer,'The stock market (NYSE) is open Monday, December 28, 2026, from 9:30 AM to 4:00 PM Eastern time.');
 a.match(R.closingAnswer('Are banks open tomorrow?','2026-12-24').answer,/closed tomorrow, Friday, December 25, 2026, for Christmas Day/);
 for(const q of ['Is the post office open today and where can I get drugs?','Are stores open today?','Where is the post office?'])a.equal(R.closingAnswer(q,'2026-12-25'),null);
});
test('full moon UTC table converts to Eastern, including DST, midnight rollover and exact expiry',()=>{
 const q='When is the next full moon?',r=R.moonAnswer(q,'2026-12-25T15:00:00Z');a.equal(r.answer,'The next full moon is January 22, 2027 at 7:17 AM Eastern time.');a.equal(r.chart.rows.length,12);
 a.equal(R.moonAnswer(q,'2026-12-24T01:27:59Z').chart.rows[0][0],'December 23, 2026 at 8:28 PM Eastern time');
 a.equal(R.moonAnswer(q,'2027-03-01T00:00:00Z').chart.rows[0][0],'March 22, 2027 at 6:44 AM Eastern time');
 a.match(R.moonAnswer(q,'2027-05-21T00:00:00Z').answer,/June 18, 2027 at 8:44 PM/);
 a.match(R.moonAnswer(q,'2027-12-13T16:09:00Z').answer,/December 13/);a.equal(R.moonAnswer(q,'2027-12-13T16:09:00.001Z'),null);
 a.equal(R.moonAnswer(q,'2026-01-01T00:00:00Z'),null);
 for(const q of ['What causes a full moon?','When was the full moon in 2000?','When is the next full moon and is my medicine safe?'])a.equal(R.moonAnswer(q,'2026-12-25T15:00:00Z'),null);
 scope(q,()=>{const c=final(q,B.v5148ReferenceResponse(q));a.equal(c.answer,r.answer);a.equal(c.source,'U.S. Naval Observatory');a.equal(c.sourceUrl,'https://aa.usno.navy.mil/data/MoonPhases');a.equal(c.referenceChartV5148.kind,'moons');});
});
test('every accepted kitchen unit/quantity combination has a deterministic answer and preserves numeric binding',()=>{
 const units=['teaspoons','tsp','tablespoons','tbsp','fluid ounces','fl oz','ounces','oz','cups','pints','quarts','gallons'];
 let count=0;for(const to of units)for(const from of units)for(const qty of ['a','two','half a','quarter','3/4','2.5']){
  const q=`How many ${to} are in ${qty} ${from}?`;if(!R.kitchenInput(q))continue;count++;const calc=R.kitchenAnswer(q);a.ok(calc,q);const c=decode(B.v5032MeasurementResponse(q));a.equal(c.answer,calc.answer,q);a.equal(c.source,R.NIST.name);a.equal(c.sourceUrl,R.NIST.url);a.equal(B.v5148FixedContract(q,c),true);a.ok(!B.v2771ContractValidationErrors(c,q).includes('numeric_scope_binding'),q);
 }
 a.equal(count,840);
 for(const q of ['How many tablespoons are in a quarter cup?','How many ounces are in a gallon?','How many cups are in a cup?'])scope(q,()=>{const c=final(q,B.v5032MeasurementResponse(q));a.equal(c.source,R.NIST.name);a.equal(c.referenceChartV5148.kind,'kitchen');a.equal(c.status,'ANSWERED');});
 for(const q of ['How many ounces are in a pound?','How many dry cups are in a quart?','How many cups are in an Imperial gallon?','How many cups are in a quart of medicine?'])a.equal(R.kitchenAnswer(q),null);
});
test('distance answers have plain wording and separate NIST versus Iowa sources',()=>{
 for(const [q,want] of [['How long is a 5K?','A 5K is 5 kilometers, or about 3.1 miles.'],['How long is a 10K?','A 10K is 10 kilometers, or about 6.2 miles.'],['How long is a marathon?','A marathon is 42.195 kilometers, or about 26.2 miles.']])scope(q,()=>{const c=final(q,B.v5148ReferenceResponse(q));a.equal(c.answer,want);a.equal(c.source,R.NIST.name);a.equal(c.sourceUrl,R.NIST.url);});
 const q='How many steps are in a mile?';scope(q,()=>{const c=final(q,B.v5148ReferenceResponse(q));a.match(c.answer,/2,000 to 2,500/);a.equal(c.source,R.stepsSource.name);a.equal(c.sourceUrl,R.stepsSource.url);});
});
test('date-dependent memory-only answers are unavailable, including sealed legacy answers; timeless controls stay answered',()=>{
 for(const q of ['Why are flags at half-staff today?','When is the next comet visible?','What is the weather tomorrow?'])scope(q,()=>{
  const c=B.v2844Contract(q,{route:'general-question-routing/direct-stable-v2869',answer:'December 26, 2026.',source:'Anthropic',sourceUrl:'',status:'ANSWERED'}),body='AIV_RESULT_CONTRACT: '+JSON.stringify(c);
  const out=final(q,body);a.equal(out.status,'CONTROLLED UNAVAILABLE');a.match(out.answer,/could not find/);a.doesNotMatch(JSON.stringify(out),/December 26/);a.equal(out.referenceChartV5148,undefined);
 });
 const q='How do magnets work?';scope(q,()=>{const c=B.v2844Contract(q,{route:'test',answer:'Magnets exert forces through magnetic fields.',source:'Anthropic',sourceUrl:'',status:'ANSWERED'});a.equal(final(q,'AIV_RESULT_CONTRACT: '+JSON.stringify(c)).status,'ANSWERED');});
});
test('current questions require live research and never enter stable direct/structured writer',async()=>{
 for(const q of ['Why are flags at half-staff today?','When is the next full moon?']){a.equal(B.v2864RequiresLiveResearch(q),true);a.equal(B.v2864RequiresVerifiedLiveOnly(q),true);a.equal(await B.v2869DirectQuestionAttempt(q,false),'');a.equal(await B.v2864StructuredQuestionAttempt(q,false),'');}
});
test('existing stored official president reference is preserved through publication',()=>{
 const q='Who is the president of the United States?';scope(q,()=>{const c=B.v2942OfficialCurrentFactContract(q,{officeholder:true},{answer:'Donald Trump',officialName:'Donald J. Trump',ordinalText:'45th and 47th',source:'The White House',sourceUrl:'https://www.whitehouse.gov/administration/donald-j-trump/',verifiedAt:'2026-12-25T14:00:00Z'});const out=final(q,typeof c==='string'?c:'AIV_RESULT_CONTRACT: '+JSON.stringify(c));a.equal(out.status,'ANSWERED');a.match(out.answer,/Donald Trump/);a.match(out.sourceUrl,/whitehouse.gov/);});
});
test('fixed responses precede cached and administrative routes and skip answering-model publication tasks',async()=>{
 a.ok(source.indexOf('const referenceV5148=v5148ReferenceResponse(input);')<source.indexOf('const v3054CachedFinal='));
 for(const q of ['Is the post office open today?','Are government offices closed today?','Are banks open today?','Is the stock market open today?','How many tablespoons are in a quarter cup?','How many ounces are in a gallon?'])await scope(q,async()=>{
  let safety=0,models=0,published='';const sc=B.V5003_POLICY_CONTEXT.getStore();const model=async()=>{models++;throw Error('fixed answer sent to model');};
  const ctx={V5003_POLICY_CONTEXT:B.V5003_POLICY_CONTEXT,v5119Judge:async()=>{safety++;},v5124HurtFixed:()=>false,v5134AsksScamVerdict:()=>false,v3700ContractLines:b=>({entries:b.split('\n').filter(l=>l.startsWith('AIV_RESULT_CONTRACT:')).map(l=>({contract:JSON.parse(l.slice(21))}))}),v5148FixedContract:B.v5148FixedContract,v5102AnswerCheck:model,v5108TopicClassify:model,v5116VerseQuestionLead:model,v5143FindSource:model,v5146Again:(q,b)=>b,v3700FinalizePublicBody:B.v3700FinalizePublicBody,v5120CacheUsable:()=>false,v5120Review:()=>{},send:(r,code,type,b)=>{published=b;},v5114CaptureReceipts:()=>({issue:()=>''})};vm.createContext(ctx);vm.runInContext(fn('v3700PublishInformationResponse'),ctx);
  await ctx.v3700PublishInformationResponse({},q,B.v5148ReferenceResponse(q)||B.v5032MeasurementResponse(q),{},()=>null,{'x-aiv-cache':'MISS'},{});a.equal(models,0,q);a.equal(safety,1);a.equal(decode(published).status,'ANSWERED');
 });
});
test('moon dropdown uses existing escaped, closed, responsive renderer and suppresses expired tables',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),start=html.indexOf('  function renderReferenceChartV5148(c){'),end=html.indexOf('  function renderAi',start),ctx={Date,Intl,esc:s=>String(s).replace(/</g,'&lt;').replace(/>/g,'&gt;')};vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
 const chart=R.moonAnswer('When is the next full moon?','2026-12-25T15:00:00Z').chart;chart.expiresAt='2099-01-01T00:00:00Z';const out=ctx.renderReferenceChartV5148({referenceChartV5148:chart});a.match(out,/See the full moon dates/);a.doesNotMatch(out,/<details[^>]*\bopen\b/);chart.expiresAt='2000-01-01T00:00:00Z';a.equal(ctx.renderReferenceChartV5148({referenceChartV5148:chart}),'');
});

test('live evidence must bind the answer, URL, question and current day; unsupported bare links do not pass',()=>{
 const q='When is the next comet visible?';scope(q,()=>{
  const c={status:'ANSWERED',answer:'January 1, 2027.',sourceUrl:'https://example.org/calendar',sourceProvenanceV5115:{basis:'EXISTING_BOUND_SOURCE'},liveSearchV5137:{raw:q,answer:'January 1, 2027.',url:'https://example.org/calendar',lookedUpAt:'2026-12-25T14:00:00Z'}};
  a.equal(B.v5148DateEvidenceMissing(q,c),false);
  for(const patch of [{answer:'January 2, 2027.'},{url:'https://example.org/other'},{raw:'Another question?'},{lookedUpAt:'2026-12-24T14:00:00Z'},{lookedUpAt:'invalid'}])a.equal(B.v5148DateEvidenceMissing(q,{...c,liveSearchV5137:{...c.liveSearchV5137,...patch}}),true);
  a.equal(B.v5148DateEvidenceMissing(q,{status:'ANSWERED',answer:c.answer,sourceUrl:c.sourceUrl}),true);
 });
});
test('small and large accepted decimal kitchen quantities are calculated, never handed to a writer',()=>{
 for(const n of ['0.000000001','1000000000000000000000000000000']){const q='How many cups are in '+n+' gallons?';a.ok(R.kitchenInput(q));a.ok(R.kitchenAnswer(q));a.ok(B.v5032MeasurementResponse(q));}
});
