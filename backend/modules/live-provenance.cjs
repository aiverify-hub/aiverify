'use strict';
// Records come from transport output, never from a model's claim to have searched.
const norm=s=>String(s||'').trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ').toLowerCase();
function urlKey(s){try{const u=new URL(s);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return '';for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k);u.hash='';return u.href;}catch(_){return '';}}
// Two records. The strict one (below) names a source to the visitor, so its URL must be the cited one. The other only remembers what a
// finished search in this request reported. It proves nothing by itself: answer-faults.cjs reads it for plain price questions only.
function searchRows(raw,scope){return scope&&norm(scope.raw)===norm(raw)?(scope.searchReportsV5137||[]).filter(r=>norm(r.raw)===norm(raw)):[];}
function capture(result,parsed,scope,now=new Date()){
 if(!scope||!scope.raw||!result?.ok||!parsed)return;
 const said=norm(parsed.answer);if(!said&&!norm(parsed.analysisResult))return; // A checked claim has a verdict and an empty answer.
 const output=result.json?.output||[];
 if(!output.some(x=>x.type==='web_search_call'&&x.status==='completed'))return;
 const kept=scope.searchReportsV5137||(scope.searchReportsV5137=[]);if(said)kept.push({raw:scope.raw,answer:String(parsed.answer),text:[parsed.answer,parsed.evidence,parsed.explanation,parsed.why].filter(Boolean).join(' ').slice(0,3000),name:String(parsed.sourceName||parsed.sourceBasis||'').slice(0,120),lookedUpAt:now.toISOString()});if(kept.length>32)kept.shift();
 const cited=output.flatMap(x=>(x.content||[]).flatMap(c=>c.annotations||[])).filter(a=>a.type==='url_citation'&&urlKey(a.url));
 const searched=output.filter(x=>x.type==='web_search_call'&&x.status==='completed').flatMap(x=>x.action?.sources||[]).filter(s=>urlKey(s.url));
 const requested=urlKey(parsed.sourceUrl),source=requested?[...cited,...searched].find(s=>urlKey(s.url)===requested):cited[0];
 if(!source)return; // A returned URL must belong to this search; don't pick an unrelated search hit.
 const evidence=String(parsed.evidence||parsed.explanation||parsed.why||source.snippet||'').trim();
 const row={raw:scope.raw,answer:String(parsed.answer||''),url:urlKey(source.url),name:String(source.title||source.name||new URL(source.url).hostname),evidence,lookedUpAt:now.toISOString()};
 const rows=scope.liveSourcesV5137||(scope.liveSourcesV5137=[]);
 if(!rows.some(r=>JSON.stringify(r)===JSON.stringify(row)))rows.push(row);
 if(rows.length>32)rows.shift();
}
function matches(c,r){return !!(r&&urlKey(c.sourceUrl||c.primarySourceUrl)===r.url&&norm(c.answer)===norm(r.answer));}
function live(c){return !!(c&&matches(c,c.liveSearchV5137));}
function attach(raw,c,scope){
 if(!c||!scope||norm(scope.raw)!==norm(raw))return false;
 const r=(scope.liveSourcesV5137||[]).findLast(r=>norm(r.raw)===norm(raw)&&matches(c,r));
 if(!r)return false;
 c.liveSearchV5137={...r};c.evidence=r.evidence;
 c.technicalDiagnostics=Object.assign({},c.technicalDiagnostics,{sourceRetrievalPerformed:'YES',sourceProvenance:'COMPLETED_WEB_SEARCH',sourceClaimSuppressed:'NO'});
 return true;
}
module.exports={searchRows,capture,attach,live,urlKey,norm};
