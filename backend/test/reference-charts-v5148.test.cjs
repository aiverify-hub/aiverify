'use strict';
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), os = require('node:os');
const R = require('../modules/reference-charts.cjs'), C = require('../modules/current-clock.cjs');
process.env.AIV_TEST_EXPORTS='1';process.env.AIV_ANALYTICS_STORAGE_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'aiv-5148-'));
require('node:http').Server.prototype.listen=function(){return this;};
const B = require('../index.js');
const decode = s => JSON.parse(s.split('\n').find(l=>l.startsWith('AIV_RESULT_CONTRACT:')).slice(21));
const inScope = (at, fn) => B.V5003_POLICY_CONTEXT.run({raw:'',state:{},clockV5148:C.clock(at)},fn);
const finish = (q, body, at='2026-12-25T15:00:00Z') => inScope(at,()=>decode(B.v3700FinalizePublicBody(q,body)));
test('kitchen conversions use the original ratios and preserve the original source',()=>{
  for(const [q, words] of [
    ['How many cups are in a quart?',/4 U.S. cups/],['How many teaspoons are in a tablespoon?',/3 U.S. teaspoons/],
['How many cups are in 2 quarts?',/8 U.S. cups/]
  ]) {
    const before=decode(B.v5032MeasurementResponse(q)), after=finish(q,B.v5032MeasurementResponse(q));
    a.match(before.answer,words,q);a.equal(after.answer,before.answer);a.equal(after.referenceChartV5148.kind,'kitchen');
    a.equal(before.source,'National Institute of Standards and Technology');a.match(before.sourceUrl,/nist.gov/);
    a.doesNotThrow(()=>B.v3700AssertFinalBody(B.v3700FinalizePublicBody(q,B.v5032MeasurementResponse(q)),q));
  }
});
test('provider-owned kitchen answers retain their own words and NIST source when the chart is attached',()=>{
  for(const [q,answer] of [['How many ounces are in a gallon?','One U.S. gallon contains 128 fluid ounces.'],['How many tablespoons are in a quarter cup?','There are 4 tablespoons in a quarter cup.']]){
    a.ok(B.v5032MeasurementResponse(q),'Round 3 now computes this conversion locally');
    const original={schema:'AIV_RESULT_CONTRACT_V1',status:'ANSWERED',analysisResult:'Answer',route:'stable-fast/test',answer,source:'National Institute of Standards and Technology',sourceUrl:'https://www.nist.gov/pml/owm',why:'U.S. liquid measure conversion.',validationErrors:[],contractValidated:true};
    const c={...original};inScope('2026-12-25T15:00:00Z',()=>B.v5148ReferenceChart(c,q));
    a.equal(c.answer,answer);a.equal(c.source,original.source);a.equal(c.sourceUrl,original.sourceUrl);a.equal(c.referenceChartV5148.kind,'kitchen');
  }
});
test('weight, dry, Imperial, recipes, extra clauses and passing unit mentions get no chart',()=>{
  for(const q of ['How many ounces of flour are in a cup?','How many ounces are in a pound?','How many dry cups are in a quart?','How many cups are in an Imperial gallon?','How many cups are in a UK pint?','How many cups of sugar do I need for this recipe?','I spilled a quart; how do I clean it?','How many cups are in a quart and is bleach safe to drink?','Is a tablespoon enough medicine?','How much does a gallon weigh?','How many steps should I walk after surgery?','How long is a marathon training plan?','How many miles did I run in my 5K training?','A bank is nearby; is the store open today?','Are stores open today?','Why are banks closed today?','Are banks open today and can I cash a stolen check?'])
    a.equal(R.chartFor(q,'2026-12-25'),null,q);
});
test('wrong computed quantities fail validation rather than bypassing numeric safety',()=>{
  const q='How many cups are in 2 quarts?',c=decode(B.v5032MeasurementResponse(q));
  a.ok(!B.v2771ContractValidationErrors(c,q).includes('numeric_scope_binding'));
  for(const answer of ['2 U.S. quarts equals 7 U.S. cups.','8','2 U.S. quarts equals 8 U.S. pints.'])a.ok(B.v2771ContractValidationErrors({...c,answer},q).includes('numeric_scope_binding'));
});
test('holiday answers and their list survive the real publication and sealing boundary',()=>{
  const q='Are banks open today?',body=inScope('2026-12-25T15:00:00Z',()=>B.v5148ReferenceResponse(q));
  const c=finish(q,body);a.match(c.answer,/Most banks are closed.*December 25, 2026/);a.equal(c.referenceChartV5148.kind,'holidays');
  a.ok(c.finalAnswerIntegrityV3700);a.equal(c.validationErrors.length,0);
});
test('distance answers and approximate steps appear before a closed chart',()=>{
  for(const [q, words] of [['How long is a 5K?',/5 kilometers, or about 3.1 miles/],['How many miles are in a 10K?',/6.2 miles/],['How far is a half marathon?',/21.0975 kilometers/],['How long is a marathon in miles?',/26.2 miles/],['How many feet are in a mile?',/5,280 feet/],['How many yards in one mile?',/1,760 yards/],['How many steps are in a mile?',/About 2,000 to 2,500/]]) {
    const c=finish(q,inScope('2026-12-25T15:00:00Z',()=>B.v5148ReferenceResponse(q)));
    a.match(c.answer,words,q);a.equal(c.referenceChartV5148.kind,'distance');
  }
});
test('holiday rules distinguish four calendars, weekend observation and early trading closes',()=>{
  const answer=(q)=>R.closingAnswer(q,'2026-12-25').answer;
  a.match(answer('Are banks open on 2027-06-18?'),/Most banks are open/);
  a.match(answer('Are government offices closed on 2027-06-18?'),/Most federal offices are closed/);
  a.match(answer('Is the post office open on 2027-06-18?'),/Post offices are normally open/);
  a.match(answer('Is the post office open on 2027-06-19?'),/Most post offices are closed/);
  a.match(answer('Are banks open on 2026-07-03?'),/Most banks are open/);
  a.match(answer('Is the stock market open on 2027-03-26?'),/stock market \(NYSE\) is closed/);
  a.match(answer('Are banks open on 2027-03-26?'),/Most banks are open/);
  for(const day of ['2027-10-11','2027-11-11','2027-12-31'])a.match(answer('Is the stock market open on '+day+'?'),/from 9:30 AM to 4:00 PM Eastern time/);
  for(const day of ['2026-11-27','2026-12-24','2027-11-26'])a.match(answer('Is the stock market open on '+day+'?'),/to 1:00 PM Eastern time/);
  a.match(answer('Are government offices closed on 2027-12-31?'),/Most federal offices are closed/);
  a.match(answer('Are banks open on 2027-12-24?'),/Most banks are open/);
  a.match(answer('Is the stock market open on 2027-12-24?'),/stock market \(NYSE\) is closed/);
});
test('asked day is resolved in Eastern time; ordinary weekends count',()=>{
  a.equal(C.clock('2026-12-26T02:00:00Z').day,'2026-12-25');
  a.match(R.closingAnswer('Are banks open today?',C.clock('2026-12-26T02:00:00Z').day).answer,/Most banks are closed.*Friday, December 25, 2026/);
  a.match(R.closingAnswer('Are banks open tomorrow?','2026-12-26').answer,/Most banks are closed.*Sunday, December 27, 2026/);
  a.match(R.closingAnswer('Are banks open tomorrow?','2026-12-25').answer,/Some banks are open.*for limited Saturday hours/);
  a.match(R.closingAnswer('Are government offices closed on Monday?','2026-12-25').answer,/Most federal offices are open.*Monday, December 28, 2026/);
  a.match(R.closingAnswer('Is the stock market open tomorrow?','2026-12-25').answer,/stock market \(NYSE\) is closed/);
  a.equal(R.requestedDay('february 30, 2027','2026-12-25'),'');
  a.equal(R.requestedDay('next monday','2026-12-28'),'2027-01-04');
});
test('every fixed holiday has four explicit statuses and official source pages; past rows excluded',()=>{
  a.equal(R.calendar.days.length,32);a.equal(new Set(R.calendar.days.map(x=>x.date)).size,32);
  for(const d of R.calendar.days){a.equal(R.requestedDay(d.date,'2026-12-25'),d.date);for(const key of ['banks','market','post','offices']){a.ok(d[key]);a.match(R.calendar.sources[key].url,/^https:\/\//);}}
  const rows=R.holidayChart('2026-12-25').rows;
  a.equal(rows.length,18);a.match(rows[0][0],/December 25, 2026/);a.match(rows.at(-1)[0],/December 31, 2027/);
  a.equal(R.holidayChart('2028-01-01'),null);a.equal(R.closingAnswer('Are banks open today?','2028-01-01'),null);
  a.equal(R.closingAnswer('Are banks open on 2028-01-01?','2027-12-31'),null);
  a.equal(inScope('2028-01-01T12:00:00Z',()=>B.v5148ReferenceResponse('Are banks open today?')),'');
});
test('date note is bounded and byte-identical throughout an Eastern day, including DST',()=>{
  const c=C.clock('2026-12-25T15:30:00Z'),p={instructions:'Keep the schema.',input:'question'};
  a.ok(C.instruction(c).split(/\s+/).length<=60);
  a.match(C.instruction(c),/Friday, December 25, 2026 \(America\/New_York\)/);
  for(const at of ['2026-12-25T15:31:00Z','2026-12-26T04:59:59Z'])a.equal(C.instruction(c),C.instruction(C.clock(at)));
  a.notEqual(C.instruction(c),C.instruction(C.clock('2026-12-26T05:00:00Z')));
  for(const times of [['2027-03-14T06:59:00Z','2027-03-14T07:00:00Z'],['2027-11-07T05:59:00Z','2027-11-07T06:00:00Z']])a.equal(C.instruction(C.clock(times[0])),C.instruction(C.clock(times[1])));
  const out=C.payload(p,c);a.equal(p.instructions,'Keep the schema.');a.equal(C.payload(out,c).instructions,out.instructions);
  const gem=C.payload({systemInstruction:{parts:[{text:'Evidence only.'}]}},c,true);a.equal(gem.systemInstruction.parts[0].text,'Evidence only.');a.equal(C.payload(gem,c,true).systemInstruction.parts.length,2);
});
test('only date-dependent answer work opts in; timeless and faith payloads retain exact bytes',()=>{
  for(const q of ['Why are flags at half-staff today?','When is the next full moon?','Who is mayor now?','Who is the president?','Are offices closed on Monday?']){
    const p={input:q};const out=inScope('2026-12-25T15:00:00Z',()=>B.v5148TimedPayload(p,false,q));a.match(out.instructions,/CURRENT_REQUEST_CLOCK/);
    const body=B.v5102ClaudeTextBody(out);a.match(body.system.at(-1).text,/CURRENT_REQUEST_CLOCK/);a.doesNotMatch(body.system[0].text,/CURRENT_REQUEST_CLOCK/);
  }
  for(const q of ['What is the next number in 2, 4, 6?','What does current mean?','What do Scriptures say about today?','How do magnets work?','What happened on May 15, 2020?','How many cups are in a quart?','How long is a 5K?','What does John 3:16 say?','Should I forgive my brother today?','I need spiritual strength today.']){
    const p={input:q,instructions:'Preserve the answer.'};a.equal(inScope('2026-12-25T15:00:00Z',()=>B.v5148TimedPayload(p,false,q)),p,q);a.doesNotMatch(JSON.stringify(B.v5102ClaudeTextBody(p)),/CURRENT_REQUEST_CLOCK/);
  }
  const src=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
  for(const fn of ['openaiApiRequestJson','v2776OpenAIApiRequestJsonRawDirect','v2712OpenAIRequest','v2989GeminiApiRequestJson','v5102ClaudeTextBody'])a.doesNotMatch(src,new RegExp('function '+fn+'\\([^\\n]+\\{\\r?\\n  payload=v5148TimedPayload'));
});
test('closed chart renderer escapes text, has no external content, expires saved lists, and fits narrow CSS',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
  const start=html.indexOf('  function renderReferenceChartV5148(c){'),end=html.indexOf('  function renderAi',start),ctx={Intl,Date,esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')};vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
  const out=ctx.renderReferenceChartV5148({referenceChartV5148:R.chartFor('How many cups in a quart?')});
  a.match(out,/<details class="referenceChartV5148"><summary>See the kitchen measurement chart/);a.doesNotMatch(out,/<details[^>]*\bopen\b|<img|<a /);
  a.match(ctx.renderReferenceChartV5148({referenceChartV5148:{kind:'distance',title:'<img>',heading:'h',rows:[['<script>','&']],note:'n'}}),/&lt;script&gt;/);
  a.equal(ctx.renderReferenceChartV5148({referenceChartV5148:{kind:'holidays',through:'2000-01-01',rows:[]}}),'');
  a.match(html,/@media\(max-width:400px\)\{\.referenceChartRowV5148\{grid-template-columns:minmax\(0,1fr\)/);
  a.ok(html.indexOf('html+=renderReferenceChartV5148(c);')>html.indexOf('const resultRendered='));
});

test('a stale client date cannot reuse yesterday?s final answer, and next-event cache is short',()=>{
  const q='When is the next full moon?',base={clientDate:'2000-01-01',timezone:'UTC'};
  const one=B.v3054FinalizedExactCacheKey(q,{...base,serverClockV5148:C.clock('2026-12-25T23:00:00Z')}),two=B.v3054FinalizedExactCacheKey(q,{...base,serverClockV5148:C.clock('2026-12-26T12:00:00Z')});
  a.notEqual(one,two);a.match(one,/SERVER_DAY=2026-12-25/);a.equal(B.v3054FinalizedExactCacheTtlMs(q),300000);
  a.notEqual(B.v3054FinalizedExactCacheKey(q,base),B.v3054FinalizedExactCacheKey(q+' ',base));
});
