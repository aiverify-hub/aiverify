"use strict";
// Raw scan data is not saved unless AIV_SCAN_RAW_DATA=1 (Cary, Dec 15, 2026).
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const M=require('../modules/analytics-review-codex-v3700C.js');
const good={schema:'AIV_RESULT_CONTRACT_V1',status:'ANSWERED',route:'r/test',source:'Anthropic',answer:'Four.',contractValidated:true,validationErrors:[],pad:'x'.repeat(9000)};
const c={schema:'AIV_RESULT_CONTRACT_V1',status:'ANSWERED',route:'r/test',source:'Anthropic',answer:'Four.',contractValidated:false,validationErrors:['source_missing'],pad:'x'.repeat(9000)};
function scan(env,k,extra){const body='Backend: t\nAIV_RESULT_CONTRACT: '+JSON.stringify(k||good);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rd-')),m=M.createAnalyticsReviewFoundation({backendVersion:'t',backendDir:dir,env:Object.assign({AIV_ANALYTICS_STORAGE_DIR:dir},env)});
  const e=m.recordScanEvent(Object.assign({input:'What is 2+2?',body,durationMs:5},extra));a.ok(e);const u=m.updateVisibleResult({eventId:e.eventId,captureAuthorized:true,visibleResult:'Answer: Four.'});a.ok(u.ok);
  return {m,e,raw:fs.readFileSync(path.join(dir,'scan-days',e.timestamp.slice(0,10)+'.jsonl'),'utf8')};}
test('off: the question, the answer shown, the outcome and the reason are saved; the raw data is not',()=>{const x=scan({}),r=JSON.parse(x.raw);
  a.ok(!x.raw.includes('xxxxxxxxxx'));a.ok(x.raw.length<6000,String(x.raw.length));a.equal(r.inputExact,'What is 2+2?');a.equal(r.frontendVisibleResultExact,'Answer: Four.');a.match(r.userVisibleResultExact,/Four/);
  a.equal(r.outcome,'ANSWERED');a.equal(r.resultSummary[0].route,'r/test');a.equal(r.rawDataSaved,false);});
test('on: everything is saved for a rerun',()=>{const x=scan({AIV_SCAN_RAW_DATA:'1'});a.ok(x.raw.includes('xxxxxxxxxx'));a.equal(JSON.parse(x.raw).rawDataSaved,true);});
test('a scan that failed keeps its full details, even when raw data is off',()=>{let x=scan({},c),r=JSON.parse(x.raw);a.equal(r.outcome,'VALIDATION_FAILURE');a.ok(r.resultTextExact.includes('xxxxxxxxxx'));a.equal(r.rawDataSaved,true);a.deepEqual(r.resultSummary[0].validationErrors,['source_missing']);
  x=scan({},good,{errorType:'PROVIDER_TIMEOUT'});r=JSON.parse(x.raw);a.equal(r.failureCategory,'PROVIDER_TIMEOUT');a.ok(r.resultTextExact.includes('xxxxxxxxxx'));});
