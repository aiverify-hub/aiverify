'use strict';
// Scan history (v5127). scan-events.jsonl is the history: the same single file version 5126 uses, so Render's Rollback works at any moment.
// scan-days/YYYY-MM-DD.jsonl holds the same scans, one file per day, so this version never has to load the whole history to work with it.
// Every save writes the changed days and a complete new scan-events.jsonl beside the old ones, checks them, and then puts them in place,
// scan-events.jsonl last. THAT LAST STEP IS THE SAVE: before it nothing has changed, after it everything has, for both versions.
// At every start the days are made to match scan-events.jsonl again, so whatever 5126 did in between is simply there.
// The days are only a working copy and are never trusted: the fingerprint and number of scans of each one are known, every byte that goes
// into the history is checked against them, and at any difference nothing is saved until the days are made again from the history.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const dayOf=ts=>new Date(ts).toISOString().slice(0,10);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// The system may write only part of what it is given without calling it an error, so write until every byte is in the file.
function writeAll(fd,data){
  const b=Buffer.isBuffer(data)?data:Buffer.from(String(data),'utf8');
  for(let at=0;at<b.length;){const n=fs.writeSync(fd,b,at,b.length-at);if(!(n>0))throw Object.assign(new Error('The disk accepted no data'),{code:'EIO'});at+=n;}
  return b;
}
// Writes the new version beside the old one and reads it back. Nothing is replaced until commit().
function prepareFile(file,write){
  let sha='';const temporary=file+'.tmp',drop=()=>{try{fs.rmSync(temporary,{force:true});}catch(_e){}};
  try{
    const fd=fs.openSync(temporary,'w',0o600),h=crypto.createHash('sha256');
    try{write(data=>h.update(writeAll(fd,data)));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    sha=h.digest('hex');if(shaFile(temporary)!==sha)throw Object.assign(new Error('The file on disk is not what was written'),{code:'EIO'});
  }catch(error){drop();throw error;}
  return {temporary,sha,drop,commit(){fs.renameSync(temporary,file);}};
}
function writeFileSafely(file,write){const p=prepareFile(file,write);try{p.commit();}catch(error){p.drop();throw error;}}
// "It is not there" is only believed when the system says exactly that. Any other problem is an error: what cannot be seen is unknown, and
// nothing is ever replaced from something unknown.
const missing=error=>!!error&&error.code==='ENOENT';
function namesIn(folder){try{return fs.readdirSync(folder);}catch(error){if(missing(error))return [];throw error;}}
function statOf(file){
  try{return fs.statSync(file);}catch(error){if(!missing(error))throw error;}
  if(namesIn(path.dirname(file)).includes(path.basename(file)))throw Object.assign(new Error(path.basename(file)+' is there but cannot be looked at'),{code:'EIO'});
  return null;
}
// Reads a file in pieces, so a large history never has to fit in memory.
function eachChunk(file,fn){
  const fd=fs.openSync(file,'r');
  try{
    const size=fs.fstatSync(fd).size,b=Buffer.allocUnsafe(Math.min(1<<18,Math.max(1,size)));let n,got=0;
    while((n=fs.readSync(fd,b,0,b.length,null))>0){got+=n;fn(b.subarray(0,n));}
    if(got<size)throw Object.assign(new Error(path.basename(file)+' could not be read to its end'),{code:'EIO'});
  }finally{fs.closeSync(fd);}
}
function shaFile(file){const h=crypto.createHash('sha256');eachChunk(file,c=>h.update(c));return h.digest('hex');}
function eachLine(file,fn){
  let rest=[];
  eachChunk(file,c=>{let from=0,at;while((at=c.indexOf(10,from))>=0){let line;if(rest.length){rest.push(Buffer.from(c.subarray(from,at)));line=Buffer.concat(rest).toString('utf8');rest=[];}else line=c.toString('utf8',from,at);from=at+1;if(line.trim())fn(line);}
    if(from<c.length)rest.push(Buffer.from(c.subarray(from)));});
  const line=Buffer.concat(rest).toString('utf8');if(line.trim())fn(line);
}
function parseRow(line){
  const row=JSON.parse(line);
  if(!row||typeof row!=='object'||!row.eventId||!Number.isFinite(Date.parse(row.timestamp)))throw new Error('Invalid history record; refusing rewrite');
  return row;
}

function createHistoryDays({storageDir,historyFile,backup,warn=()=>{}}){
  const dir=path.join(storageDir,'scan-days'),waitingDir=path.join(dir,'waiting');
  const index=new Map(),known=new Map();let behind=false,total=0,historyMark='',matched=false,before=new Map();
  const fileOf=day=>path.join(dir,day+'.jsonl');
  const days=()=>[...known.keys()].sort();
  const daysOnDisk=()=>namesIn(dir).filter(n=>/^\d{4}-\d\d-\d\d\.jsonl$/.test(n)).map(n=>n.slice(0,10)).sort();
  const stale=day=>Object.assign(new Error('Day '+day+' is not what was saved; it is made again from the history'),{code:'STALE_DAY',stale:true});
  // The scans of a day, only when the file is exactly what this version knows it to be.
  function readDay(day){
    if(!known.has(day))return [];
    let b;try{b=fs.readFileSync(fileOf(day));}catch(error){if(missing(error))throw stale(day);throw error;}
    if(crypto.createHash('sha256').update(b).digest('hex')!==known.get(day).sha)throw stale(day);
    return b.toString('utf8').split('\n').filter(line=>line.trim()).map(parseRow);
  }
  const inTime=rows=>rows.map((r,i)=>[Date.parse(r.timestamp),i,r]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);
  const markOf=file=>{const st=statOf(file);return st?st.size+' '+st.mtimeMs+' '+st.ino:'';};
  // After a save is done a failed look must not turn it into a failure: an unknown mark is never equal, so the days are matched again.
  const markOrUnknown=file=>{try{return markOf(file);}catch(_e){return null;}};
  const learn=(day,sha,count)=>known.set(day,{sha,count,mark:markOrUnknown(fileOf(day))});
  // A quick look, without reading: are the files still the ones this version left?
  const trusted=()=>{try{return matched&&markOf(historyFile)===historyMark&&same(daysOnDisk(),days())&&days().every(day=>markOf(fileOf(day))===known.get(day).mark);}catch(_e){return false;}};
  const prepareDay=(day,rows)=>prepareFile(fileOf(day),put=>{for(const row of rows)put(JSON.stringify(row)+'\n');});

  // The one way anything is saved. changes: day -> all rows of that day. It either happens completely or throws with nothing saved.
  function save(changes){
    if(!matched)throw Object.assign(new Error('The history has not been read completely; nothing is replaced'),{code:'STALE_HISTORY',stale:true});
    try{backup(historyFile);}catch(error){warn(error);} // a missing spare copy must not stop a save
    const ready=new Map();let whole,placing=false;
    try{
      if(markOf(historyFile)!==historyMark)throw Object.assign(new Error('The history was changed by another server'),{code:'STALE_HISTORY',stale:true});
      for(const [day,rows] of changes){
        if(known.has(day)&&rows.length<known.get(day).count)throw stale(day); // a save never has fewer scans than before
        ready.set(day,prepareDay(day,rows));
      }
      const list=[...new Set([...days(),...changes.keys()])].sort();
      whole=prepareFile(historyFile,put=>{for(const day of list){
        const h=crypto.createHash('sha256');let from=fileOf(day),sha=known.has(day)&&known.get(day).sha;if(ready.has(day)){from=ready.get(day).temporary;sha=ready.get(day).sha;}
        try{eachChunk(from,c=>{h.update(c);put(c);});}catch(error){if(missing(error))throw stale(day);throw error;}
        if(h.digest('hex')!==sha)throw stale(day);
      }});
      placing=true;
      for(const p of ready.values())p.commit();
      whole.commit();
    }catch(error){
      for(const p of [...ready.values(),whole])if(p)p.drop();
      if(placing)error.undo=true; // some days may be ahead of the history: match() puts them back
      throw error;
    }
    behind=false;historyMark=markOrUnknown(historyFile);for(const [day,p] of ready)learn(day,p.sha,changes.get(day).length);
  }
  // Adds new scans. One that is already there is left as it is.
  function add(rows){
    const changes=new Map(),fresh=rows.filter(r=>!dayFor(r.eventId));
    for(const row of fresh){const day=dayOf(row.timestamp);if(!changes.has(day))changes.set(day,readDay(day));changes.get(day).push(row);}
    if(!fresh.length)return;
    save(changes);
    for(const row of fresh){index.set(row.eventId,dayOf(row.timestamp));total++;}
  }
  // The day a scan is in. The index covers every scan seen; a new scan from another process is found by the time in its id.
  function dayFor(id){
    if(index.has(id))return index.get(id);
    const at=parseInt(String(id).split('-')[0],36);if(!(at>1e12&&at<1e13))return '';
    for(const day of [...new Set([dayOf(at),dayOf(at+60000)])])if(known.has(day)&&readDay(day).some(r=>r.eventId===id)){index.set(id,day);return day;}
    return '';
  }

  // A new scan that cannot be saved right now (the history is locked, the disk has no room, the history needs repair) waits on the disk:
  // one finished file per scan, never changed afterwards. Only a holder of the lock brings them in, and a file is removed only after its
  // scan is in the history.
  const waitingFiles=()=>namesIn(waitingDir).filter(n=>n.endsWith('.json')).sort();
  function wait(row){fs.mkdirSync(waitingDir,{recursive:true});writeFileSafely(path.join(waitingDir,String(Date.parse(row.timestamp)).padStart(15,'0')+'-'+crypto.createHash('sha256').update(row.eventId).digest('hex').slice(0,32)+'.json'),put=>put(JSON.stringify(row)+'\n'));}
  function bringWaiting(){
    const rows=[],files=[];
    for(const n of waitingFiles()){
      // One that cannot be read now stays for later and does not hold up the others.
      const file=path.join(waitingDir,n);let text;try{text=fs.readFileSync(file,'utf8');}catch(error){warn(error);continue;}
      try{rows.push(parseRow(text));files.push(file);}catch(error){warn(error);try{fs.renameSync(file,file+'.damaged');}catch(problem){warn(problem);}}
    }
    add(rows);for(const file of files)try{fs.unlinkSync(file);}catch(error){warn(error);} // it is in the history; next time it is only removed
  }

  // A stop in the middle of a save by version 5126 leaves half a line at the very end. That save was never finished or confirmed, so the
  // piece is set aside in its own file and the whole scans before it stay. Damage anywhere else stops everything.
  function setCutOffAside(file){
    const st=statOf(file),size=st?st.size:0;if(!size)return;
    const last=Buffer.alloc(1),r=fs.openSync(file,'r');try{fs.readSync(r,last,0,1,size-1);}finally{fs.closeSync(r);}
    if(last[0]===10)return;
    let at=0,keep=0;eachChunk(file,c=>{const n=c.lastIndexOf(10);if(n>=0)keep=at+n+1;at+=c.length;});
    const piece=Buffer.alloc(size-keep),fd=fs.openSync(file,'r+');
    try{
      for(let got=0;got<piece.length;){const n=fs.readSync(fd,piece,got,piece.length-got,keep+got);if(!n)throw new Error('The end of '+path.basename(file)+' cannot be read');got+=n;}
      try{parseRow(piece.toString('utf8'));return;}catch(_e){} // a whole scan only missing its line end is fine
      writeFileSafely(path.join(dir,'cut-off-'+path.basename(file)+'-'+crypto.createHash('sha256').update(piece).digest('hex').slice(0,12)+'.txt'),put=>put(piece));
      fs.ftruncateSync(fd,keep);fs.fsyncSync(fd);
    }finally{fs.closeSync(fd);}
    warn(new Error('An unfinished save at the end of '+path.basename(file)+' was set aside'));
  }
  // What a day file has, for matching. A damaged one is kept under another name and made again from the history.
  function readForMatch(day){
    if(!statOf(fileOf(day)))return {rows:[],whole:false};
    try{const rows=[];eachLine(fileOf(day),line=>rows.push(parseRow(line)));return {rows,whole:true};}catch(error){
      if(error&&error.code)throw error; // it could not be read, which does not mean that it is damaged
      warn(error);const rows=[];eachLine(fileOf(day),line=>{try{rows.push(parseRow(line));}catch(_e){}});
      fs.copyFileSync(fileOf(day),path.join(dir,'damaged-'+day+'-'+shaFile(fileOf(day)).slice(0,12)+'.txt'));return {rows,whole:false};
    }
  }
  // Makes the days match the history. Safe to run again at any point; the history itself is only read.
  // A scan that only a day has is put back into the history, unless this version knows that the day is not what it saved (damage, or a save
  // that was refused), or the day also misses scans that the history has: then it is set aside in its own file.
  function match(){
    if(matched)before=new Map(known);
    matched=false;const was=before; // until the last line of this function nothing can be saved
    known.clear();index.clear();total=0;behind=false;historyMark='';const mark=markOf(historyFile);
    const held=new Map();let last='',inOrder=true;
    // First pass: every line is checked before anything is written.
    if(mark)eachLine(historyFile,line=>{const d=dayOf(parseRow(line).timestamp);if(d!==last&&held.has(d))inOrder=false;held.set(d,(held.get(d)||0)+1);last=d;});
    // Repeated ids are kept as separate scans.
    const keyed=rows=>{const seen=new Map();return rows.map(r=>{const n=(seen.get(r.eventId)||0)+1;seen.set(r.eventId,n);return r.eventId+'#'+n;});};
    const put=(day,rows)=>{
      const {rows:have,whole}=readForMatch(day),named=new Set(keyed(rows)),keys=keyed(have),extra=have.filter((_r,i)=>!named.has(keys[i]));
      const ids=new Set(rows.map(r=>r.eventId)),good=extra.length&&(was.size?was.has(day)&&shaFile(fileOf(day))===was.get(day).sha:!extra.some(r=>ids.has(r.eventId))&&have.length===rows.length+extra.length);
      if(good)behind=true;
      if(extra.length&&!good){const text=extra.map(r=>JSON.stringify(r)+'\n').join('');writeFileSafely(path.join(dir,'not-in-history-'+day+'-'+crypto.createHash('sha256').update(text).digest('hex').slice(0,12)+'.txt'),w=>w(text));extra.length=0;}
      const want=inTime(rows.concat(extra));
      if(!whole||!same(want,have))writeFileSafely(fileOf(day),w=>{for(const row of want)w(JSON.stringify(row)+'\n');});
      // Proof: what is on the disk now is exactly these scans. A day file with other bytes for the same scans is written again.
      const h=crypto.createHash('sha256');for(const row of want)h.update(JSON.stringify(row)+'\n');const sha=h.digest('hex');
      if(shaFile(fileOf(day))!==sha)writeFileSafely(fileOf(day),w=>{for(const row of want)w(JSON.stringify(row)+'\n');});
      learn(day,sha,want.length);for(const row of want)index.set(row.eventId,day);total+=want.length;
    };
    // Second pass: one day in memory at a time. A file whose days are mixed up is read once per day instead.
    if(inOrder){let day='',rows=[];if(held.size)eachLine(historyFile,line=>{const r=parseRow(line),d=dayOf(r.timestamp);if(d!==day){if(day)put(day,rows);day=d;rows=[];}rows.push(r);});if(day)put(day,rows);}
    else for(const day of held.keys()){const rows=[];eachLine(historyFile,line=>{const r=parseRow(line);if(dayOf(r.timestamp)===day)rows.push(r);});put(day,rows);}
    for(const day of daysOnDisk())if(!held.has(day)){put(day,[]);if(known.get(day).count)behind=true;else{fs.unlinkSync(fileOf(day));known.delete(day);}}
    for(const [day,count] of held)if(known.get(day).count<count)throw new Error('History check failed for '+day);
    // Version 5126 adds its next scan right behind the last byte, so a history that does not end with a line end is written again first.
    if(mark){const size=fs.statSync(historyFile).size;if(size){const last=Buffer.alloc(1),fd=fs.openSync(historyFile,'r');try{fs.readSync(fd,last,0,1,size-1);}finally{fs.closeSync(fd);}if(last[0]!==10)behind=true;}}
    historyMark=mark;matched=true;
  }
  // Start (the caller holds the lock): make the days match the history and learn where every scan is. fn sees each scan once, oldest day first.
  function open(fn){
    const started=daysOnDisk().length>0;fs.mkdirSync(dir,{recursive:true});
    for(const n of fs.readdirSync(dir))if(n.endsWith('.tmp'))fs.rmSync(path.join(dir,n),{force:true});
    if(started)setCutOffAside(historyFile); // before the first start has finished the old file is never touched
    match();for(const day of days())for(const row of readDay(day))fn(row);
  }
  return {dir,fileOf,days,readDay,save,add,wait,bringWaiting,waiting:()=>waitingFiles().length,dayFor,open,match,trusted,count:()=>total,isBehind:()=>behind};
}
module.exports={createHistoryDays,statOf,shaFile,writeAll,writeFileSafely,eachLine,dayOf};
