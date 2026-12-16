"use strict";
// The whole server starts on a full disk with no saved sign-in key (Fred, Dec 15, 2026), and accounts come back by themselves.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fd-'));
Object.assign(process.env,{PORT:'0',AIV_TEST_EXPORTS:'1',AIV_ANALYTICS_STORAGE_DIR:dir,AIV_CHECK_VIDEO_RUNS_DIR:dir+'/video',AIV_LOCAL_TEST_NO_GUEST_LIMIT:'1'});
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','AIV_TESTER_SESSION_SECRET'])delete process.env[k];
const salt='ab'.repeat(16),account={id:'c'.repeat(24),name:'Test Person',nameKey:'test person',pinSalt:salt,pinHash:crypto.scryptSync('1234',salt,64).toString('hex'),createdAt:'2026-12-01T00:00:00.000Z',lastLoginAt:'2026-12-01T00:00:00.000Z'};
const schema=Number((fs.readFileSync(path.join(__dirname,'../index.js'),'utf8').match(/V2875_TESTER_SCHEMA_VERSION\s*=\s*(\d+)/)||[])[1]);
const saved=JSON.stringify({schemaVersion:schema,updatedAt:account.createdAt,accounts:[account]})+'\n',file=path.join(dir,'tester-accounts.json');
fs.writeFileSync(file,saved);fs.writeFileSync(path.join(dir,'.analytics-secret'),'d'.repeat(64));
let full=true;const open=fs.openSync,write=fs.writeFileSync,inside=f=>typeof f==='string'&&path.resolve(f).startsWith(dir);
const no=()=>{throw Object.assign(new Error('no space'),{code:'ENOSPC'});};
fs.openSync=function(f,flag,...r){if(full&&inside(f)&&/[wa]/.test(String(flag)))no();return open.call(fs,f,flag,...r);};
fs.writeFileSync=function(f,...r){if(full&&inside(f))no();return write.call(fs,f,...r);};
const B=require('../index.js'),{request}=require('./route-harness.cjs');
const signIn=()=>request(B,'/auth/sign-in',{name:'Test Person',pin:'1234'});
test('full disk: the server starts, scans still work, sign-in says try later, and no account is touched',async()=>{
  a.equal((await request(B,'/health')).statusCode,200);const r=await signIn();a.equal(r.statusCode,503,r.body);a.equal(fs.readFileSync(file,'utf8'),saved);
  const g=JSON.parse((await request(B,'/auth/guest',{})).body);a.ok(g.sessionToken);const s=await request(B,'/scan',{input:'What does John 3:16 say?',sessionToken:g.sessionToken});a.equal(s.statusCode,200,s.body);});
test('space returns: the same person signs in with the same account, without a restart',async()=>{
  full=false;const now=Date.now;Date.now=()=>now()+6000;let r;try{r=await signIn();}finally{Date.now=now;}
  a.equal(r.statusCode,200,r.body);const j=JSON.parse(r.body);a.equal(j.registered,false);a.equal(j.tester.id,account.id);
  a.ok(fs.readFileSync(path.join(dir,'.tester-session-secret'),'utf8').length>=32);const s=JSON.parse((await request(B,'/auth/session',undefined,{'x-aiv-session':j.sessionToken})).body);a.equal(s.tester.id,account.id);});
test.after(()=>{try{B.server.close();}catch(_e){}setTimeout(()=>process.exit(),200).unref();});
