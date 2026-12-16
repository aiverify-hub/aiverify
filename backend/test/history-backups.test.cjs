"use strict";
// Old copies of the scan history filled the live disk (Dec 15, 2026). Only the newest copies are kept.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const M=require('../modules/analytics-review-codex-v3700C.js');
function setup(copies){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hb-')),b=path.join(dir,'verified-history-backups');fs.mkdirSync(b);
  const history=[1,2,3].map(i=>JSON.stringify({eventId:'e'+i,timestamp:new Date().toISOString(),inputPreview:'q'+i})).join('\n')+'\n';
  fs.writeFileSync(path.join(dir,'scan-events.jsonl'),history);
  const names=[];for(let i=0;i<copies;i++){const n='scan-events.jsonl.'+crypto.createHash('sha256').update('copy '+i).digest('hex')+'.bak';fs.writeFileSync(path.join(b,n),'copy '+i);const t=new Date(Date.now()-(copies-i)*60000);fs.utimesSync(path.join(b,n),t,t);names.push(n);}
  fs.writeFileSync(path.join(b,'something-else.txt'),'keep');
  return {dir,b,history,names};}
const start=dir=>M.createAnalyticsReviewFoundation({backendVersion:'BE_AIV_v5126',backendDir:dir,env:{AIV_ANALYTICS_STORAGE_DIR:dir}});
// v5127: scans are saved in daily files; scan-events.jsonl is the copy v5126 would read, refreshed by close().
const saved=dir=>fs.readdirSync(path.join(dir,'scan-days')).filter(n=>/^\d{4}.*jsonl$/.test(n)).sort().flatMap(n=>fs.readFileSync(path.join(dir,'scan-days',n),'utf8').trim().split('\n').map(JSON.parse));
const baks=b=>fs.readdirSync(b).filter(n=>n.endsWith('.bak')).sort();
test('starting up keeps the newest five copies, the history itself and any other file',()=>{const x=setup(40);start(x.dir);a.deepEqual(baks(x.b),x.names.slice(-5).sort());a.ok(fs.existsSync(path.join(x.b,'something-else.txt')));a.equal(fs.readFileSync(path.join(x.dir,'scan-events.jsonl'),'utf8'),x.history);});
test('a few copies are left alone',()=>{const x=setup(3);start(x.dir);a.deepEqual(baks(x.b),x.names.slice().sort());});
test('many changes in one day make one copy, and every change is still saved',()=>{const x=setup(0),m=start(x.dir);
  for(let i=0;i<12;i++){const r=m.updateVisibleResult({eventId:'e'+(i%3+1),captureAuthorized:true,visibleResult:'shown '+i});a.equal(r.ok,true,JSON.stringify(r));}
  for(let i=0;i<3;i++){a.equal(m.close(),true);m.updateVisibleResult({eventId:'e1',captureAuthorized:true,visibleResult:'shown 9'});}a.equal(m.close(),true);a.equal(baks(x.b).length,1);for(const rows of [saved(x.dir),fs.readFileSync(path.join(x.dir,'scan-events.jsonl'),'utf8').trim().split('\n').map(JSON.parse)])a.deepEqual(rows.map(r=>r.frontendVisibleResultExact),['shown 9','shown 10','shown 11']);
  const f=path.join(x.b,baks(x.b)[0]),old=new Date(Date.now()-25*3600000);fs.utimesSync(f,old,old);m.updateVisibleResult({eventId:'e1',captureAuthorized:true,visibleResult:'next day'});m.close();a.equal(baks(x.b).length,2);});
const put=(b,n,text,minAgo)=>{const f=path.join(b,n);fs.writeFileSync(f,text);const t=new Date(Date.now()-minAgo*60000);fs.utimesSync(f,t,t);return n;};
test('files that only look like copies are kept, and a copy cut short is not counted as a backup',()=>{const x=setup(8),manual=put(x.b,'scan-events.jsonl.manual.'+'a'.repeat(64)+'.bak','mine',9999),short=put(x.b,'scan-events.jsonl.'+'b'.repeat(64)+'.bak','cut',0);
  const m=start(x.dir);a.ok(fs.existsSync(path.join(x.b,manual)));a.ok(!fs.existsSync(path.join(x.b,short)));a.ok(x.names.slice(-5).every(n=>fs.existsSync(path.join(x.b,n))));
  const y=setup(0);put(y.b,'scan-events.jsonl.manual.bak','mine',0);const ym=start(y.dir);ym.updateVisibleResult({eventId:'e1',captureAuthorized:true,visibleResult:'v'});ym.close();a.equal(baks(y.b).length,2);});
test('a damaged history file stops the cleanup',()=>{const x=setup(9);fs.appendFileSync(path.join(x.dir,'scan-events.jsonl'),'{broken');start(x.dir);a.equal(baks(x.b).length,9);});
for(const [name,hit] of [['a change',f=>/scan-days.*\.jsonl\.tmp$/.test(f)],['a new scan',f=>/scan-days.*\.jsonl$/.test(f)]])test('a full disk while saving '+name+': recording resumes by itself and nothing saved is lost',()=>{
  const x=setup(0),m=start(x.dir),open=fs.openSync;let full=true;
  fs.openSync=function(f,flag,...r){if(full&&hit(String(f))&&/[wa]/.test(String(flag)))throw Object.assign(new Error('full'),{code:'ENOSPC'});return open.call(fs,f,flag,...r);};
  try{if(name==='a new scan')a.ok(m.recordScanEvent({input:'made while it was full',body:'x',durationMs:1}));else a.equal(m.updateVisibleResult({eventId:'e1',captureAuthorized:true,visibleResult:'v'}).ok,false);
    full=false;const e=m.recordScanEvent({input:'after the disk had room',body:'x',durationMs:1});a.ok(e);a.ok(m.updateVisibleResult({eventId:e.eventId,captureAuthorized:true,visibleResult:'seen'}).ok);}finally{fs.openSync=open;}
  const rows=saved(x.dir);a.deepEqual(rows.map(r=>r.inputExact||r.inputPreview),['q1','q2','q3'].concat(name==='a new scan'?['made while it was full']:[],['after the disk had room']));a.equal(rows.at(-1).frontendVisibleResultExact,'seen');a.equal(m.health().storage.waitingScans,0);a.ok(!fs.readdirSync(x.dir).some(n=>/\.tmp$|write-check|\.lock$/.test(n)));});
test('a lock left by a stopped server is cleared; with a fresh one a new scan waits and a change is refused',()=>{const x=setup(0),m=start(x.dir),l=path.join(x.dir,'.scan-history.lock');put(x.dir,'.scan-history.lock','',5);a.ok(m.recordScanEvent({input:'q',body:'x',durationMs:1}));fs.writeFileSync(l,'');const e=m.recordScanEvent({input:'q2',body:'x',durationMs:1});a.ok(e);a.equal(saved(x.dir).length,4);a.ok(fs.existsSync(l));a.equal(m.health().storage.waitingScans,1);
  a.deepEqual([m.updateVisibleResult({eventId:'e1',captureAuthorized:true,visibleResult:'v'})].map(r=>[r.ok,r.status]),[[false,503]]);fs.unlinkSync(l);
  a.ok(m.recordScanEvent({input:'q3',body:'x',durationMs:1}));a.deepEqual(saved(x.dir).slice(3).map(r=>r.inputExact),['q','q2','q3']);a.equal(m.health().storage.waitingScans,0);});
test('no room at startup: old copies go first, then the missing secret is written',()=>{const x=setup(20),w=fs.writeFileSync;fs.writeFileSync=function(f,...r){if(/analytics-secret/.test(String(f))&&baks(x.b).length>5)throw Object.assign(new Error('full'),{code:'ENOSPC'});return w.call(fs,f,...r);};
  try{const m=start(x.dir);a.ok(m.recordScanEvent({input:'q',body:'x',durationMs:1}));}finally{fs.writeFileSync=w;}});
test('a copy that cannot be read is never deleted',()=>{const x=setup(8),r=fs.openSync;fs.openSync=function(f,...z){if(/\.bak$/.test(String(f)))throw Object.assign(new Error('io'),{code:'EIO'});return r.call(fs,f,...z);};try{start(x.dir);}finally{fs.openSync=r;}a.ok(x.names.every(n=>fs.existsSync(path.join(x.b,n))));});
test('no room for a whole new history: new scans wait on the disk, the history stays whole, and they go in when there is room',()=>{const x=setup(0),m=start(x.dir);m.close();const before=fs.readFileSync(path.join(x.dir,'scan-events.jsonl'),'utf8'),open=fs.openSync;
  fs.openSync=function(f,flag,...r){if(/scan-events\.jsonl\.tmp$/.test(String(f)))throw Object.assign(new Error('full'),{code:'ENOSPC'});return open.call(fs,f,flag,...r);};
  try{a.ok(m.recordScanEvent({input:'one',body:'x',durationMs:1}));a.equal(m.close(),false);a.ok(m.recordScanEvent({input:'two',body:'x',durationMs:1}));const h=m.health().storage;a.equal(h.wayBackCurrent,false);a.equal(h.waitingScans,2);}finally{fs.openSync=open;}
  a.equal(fs.readFileSync(path.join(x.dir,'scan-events.jsonl'),'utf8'),before);a.equal(m.close(),true);a.equal(fs.readFileSync(path.join(x.dir,'scan-events.jsonl'),'utf8').trim().split('\n').length,5);});
test('a damaged day file while running: the scan waits, the day is made again from the history, nothing is lost',()=>{const x=setup(0),m=start(x.dir),f=path.join(x.dir,'scan-days',fs.readdirSync(path.join(x.dir,'scan-days')).find(n=>/^\d{4}.*jsonl$/.test(n)));
  fs.appendFileSync(f,'{"eventId":"half');a.ok(m.recordScanEvent({input:'q4',body:'x',durationMs:1}));a.ok(m.recordScanEvent({input:'q5',body:'x',durationMs:1}));a.deepEqual(saved(x.dir).map(r=>r.inputExact||r.inputPreview),['q1','q2','q3','q4','q5']);
  a.equal(fs.readdirSync(path.join(x.dir,'scan-days')).filter(n=>/^damaged-/.test(n)).length,1);a.equal(m.close(),true);});
