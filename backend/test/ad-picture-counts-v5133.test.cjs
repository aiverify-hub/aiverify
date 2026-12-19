// AD_PICTURE_V5133 (Fred, Dec 19): a damaged day-counts file pauses paid picture reads instead of resetting the limit.
const test=require('node:test'),a=require('node:assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const src=fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
const start=src.indexOf('function v5133CountsValid(saved){'),end=src.indexOf('// Returns null when the saved counts cannot be read',start);
const c={};vm.createContext(c);vm.runInContext(src.slice(start,end),c);
const ok=(day,counts)=>c.v5133CountsValid({day,counts});
test('a file as written is accepted, including a valid earlier day',()=>{
  a.equal(ok('2026-12-19',{'v:abc':3,['ip:'+'a'.repeat(32)]:5}),true);
  a.equal(ok('2026-12-18',{}),true);});
test('an array, text or broken numbers, odd keys or a bad date are refused',()=>{
  a.equal(ok('2026-12-19',[]),false);
  a.equal(ok('2026-12-19',{'v:abc':'4'}),false);
  a.equal(ok('2026-12-19',{'v:abc':-1}),false);
  a.equal(ok('2026-12-19',{'v:abc':1.5}),false);
  a.equal(ok('2026-12-19',{'v:abc':Infinity}),false);
  a.equal(ok('2026-12-19',{'other':1}),false);
  a.equal(ok('2026-12-19',{'ip:xyz':1}),false);
  a.equal(ok('tomorrow',{}),false);
  a.equal(ok('2026-02-31',{}),false);
  a.equal(c.v5133CountsValid([]),false);
  a.equal(c.v5133CountsValid(null),false);
  a.equal(c.v5133CountsValid({day:'2026-12-19'}),false);});
