'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const R=require('../modules/reference-charts.cjs'),C=require('../modules/current-clock.cjs');
process.env.AIV_TEST_EXPORTS='1';require('node:http').Server.prototype.listen=function(){return this;};
const B=require('../index.js');
const scope=(q,fn)=>B.V5003_POLICY_CONTEXT.run({raw:q,state:{},clockV5148:C.clock('2026-12-25T15:00:00Z')},fn);
const decode=body=>JSON.parse(body.split('\n').find(x=>x.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
test('visitor quantities, singular/plural and exact results survive final publication',()=>{
 const cases=[['tablespoons','a quarter cup','A quarter cup equals 4 tablespoons.'],['tablespoons','half a cup','Half a cup equals 8 tablespoons.'],['cups','half a gallon','Half a gallon equals 8 cups.'],['cups','2 quarts','2 quarts equal 8 cups.'],['cups','two quarts','Two quarts equal 8 cups.'],['cups','a quart','A quart equals 4 cups.'],['cups','4 tablespoons','4 tablespoons equal 0.25 cups.'],['cups','16 tablespoons','16 tablespoons equal 1 cup.'],['tsp','one tbsp','One tablespoon equals 3 teaspoons.'],['cups','0.5 gallons','0.5 gallons equal 8 cups.']];
 for(const [to,from,want] of cases){const q=`How many ${to} are in ${from}?`;scope(q,()=>{a.equal(R.kitchenAnswer(q).answer,want);const c=decode(B.v3700FinalizePublicBody(q,B.v5032MeasurementResponse(q)));a.equal(c.answer,want);a.equal(c.status,'ANSWERED');a.equal(c.sourceUrl,R.NIST.url);});}
});
test('compact holiday rows preserve every exact date and closure set without conflating observed dates',()=>{
 const rows=R.holidayChart('2026-01-01').rows;a.equal(rows.length,32);
 for(const d of R.calendar.days){const r=rows.find(r=>r[2]===d.date);a.ok(r);a.equal(r.length,3);a.ok(!r[0].includes('\n'));a.ok(!r[1].includes('\n'));const actual=d.market.startsWith('closes')?[]:r[1]==='All four closed'?['banks','market','post','offices']:r[1]==='All except stock market closed'?['banks','post','offices']:Object.entries({banks:'most banks',market:'stock market',post:'post offices',offices:'federal offices'}).filter(([,n])=>r[1].includes(n)).map(([k])=>k);a.deepEqual(actual,Object.keys({banks:1,market:1,post:1,offices:1}).filter(k=>d[k]==='closed'));if(d.market.startsWith('closes'))a.equal(r[1],'Stock market closes at 1:00 PM');}
 a.deepEqual(R.holidayChart('2027-03-26').rows[0],['Fri, Mar 26, 2027: Good Friday','Closed: stock market','2027-03-26']);
 a.ok(!R.holidayChart('2027-03-27').rows.some(r=>r[2]==='2027-03-26'));a.equal(R.holidayChart('2028-01-01'),null);
 a.equal(R.holidayChart('2026-12-25').note.split(/\.\s|\.$/).filter(Boolean).length,2);
});
test('saved compact holiday list drops past days in renderer without exposing unescaped text',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),start=html.indexOf('  function renderReferenceChartV5148(c){'),end=html.indexOf('  function renderAi',start);
 class FixedDate extends Date{constructor(...args){super(...(args.length?args:['2027-03-27T15:00:00Z']));}}
 const ctx={Intl,Date:FixedDate,esc:s=>String(s).replace(/</g,'&lt;').replace(/>/g,'&gt;')};vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
 const out=ctx.renderReferenceChartV5148({referenceChartV5148:R.holidayChart('2026-12-25')});a.doesNotMatch(out,/Good Friday|Christmas Day.*2026|<details[^>]*\bopen\b/);a.match(out,/Memorial Day/);
});
test('last/latest/most recent questions share evidence gating and day-scoped cache across domains',async()=>{
 for(const q of ['Who won the last Super Bowl?','Who won the last election?','What was the last software release?','Who won the most recent film festival?','Who won the latest season?','What happened at the last summit?'])await scope(q,async()=>{
  a.equal(C.needsDate(q),true,q);a.equal(B.v2864RequiresLiveResearch(q),true);a.equal(B.v2864RequiresVerifiedLiveOnly(q),true);a.equal(await B.v2869DirectQuestionAttempt(q,false),'');a.equal(await B.v2864StructuredQuestionAttempt(q,false),'');
  const c=B.v2844Contract(q,{route:'general-question-routing/direct-stable-v2869',answer:'An old remembered result.',source:'Anthropic',sourceUrl:'',status:'ANSWERED'});const out=decode(B.v3700FinalizePublicBody(q,'AIV_RESULT_CONTRACT: '+JSON.stringify(c)));a.equal(out.status,'CONTROLLED UNAVAILABLE');a.doesNotMatch(out.answer,/old remembered/);
  const one=B.v3054FinalizedExactCacheKey(q,{serverClockV5148:C.clock('2026-12-25T15:00:00Z')}),two=B.v3054FinalizedExactCacheKey(q,{serverClockV5148:C.clock('2026-12-26T15:00:00Z')});a.notEqual(one,two);
  const live={status:'ANSWERED',answer:'A verified result.',sourceUrl:'https://example.org/event',sourceProvenanceV5115:{basis:'EXISTING_BOUND_SOURCE'},liveSearchV5137:{raw:q,answer:'A verified result.',url:'https://example.org/event',lookedUpAt:'2026-12-25T14:00:00Z'}};a.equal(B.v5148DateEvidenceMissing(q,live),false);live.liveSearchV5137.lookedUpAt='2026-12-24T14:00:00Z';a.equal(B.v5148DateEvidenceMissing(q,live),true);
 });
});
test('positional, biographical and explicitly dated history stay timeless',()=>{
 for(const q of ['What is the last book of the Bible?','What were the last words of Julius Caesar?','What is the last name of Ada Lovelace?','Who was the last president to serve two nonconsecutive terms?','Who won the last election in 2020?','Who won the latest season in 1998?','Who won the most recent Super Bowl in 2025?','Who won the Super Bowl in 2025?','How long does bread last?','Does milk last longer in the freezer?','How long does milk last in the fridge?'])a.equal(C.needsDate(q),false,q);
 a.equal(C.needsDate('Who is president today compared with 2020?'),true);
});
test('steps use the supplied University of Iowa article through sealed output',()=>{
 const q='How many steps are in a mile?';scope(q,()=>{const c=decode(B.v3700FinalizePublicBody(q,B.v5148ReferenceResponse(q)));a.equal(c.source,'University of Iowa');a.equal(c.sourceUrl,'https://hwc.public-health.uiowa.edu/moving-more-in-the-workplace/ideas-for-moving-more/how-many-steps/');a.match(c.answer,/2,000 to 2,500/);});
});
