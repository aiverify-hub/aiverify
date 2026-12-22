'use strict';
// In-memory flags only. No identity, cookie, storage, question, address or device
// data is sent. Each event is attempted once; failures are deliberately silent.
window.AivVisits=function(options){
 const sent=new Set();let started=false,initial=options.page;
 const disabled=()=>{try{return navigator.webdriver||/bot|crawler|spider|headless|webdriver|playwright|puppeteer|selenium|lighthouse/i.test(navigator.userAgent)||options.excluded();}catch(_){return true;}};
 function send(events){if(disabled()||document.visibilityState!=='visible'||document.prerendering)return;const fresh=events.filter(x=>!sent.has(x));if(!fresh.length)return;fresh.forEach(x=>sent.add(x));try{fetch(options.url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({events:fresh}),keepalive:true,credentials:'omit'}).catch(()=>{});}catch(_){}}
 function start(){if(started||disabled()||document.visibilityState!=='visible'||document.prerendering)return;started=true;send(['opened','opened:'+initial]);}
 function tap(tool){start();send(['engaged','tapped','tapped:'+tool]);}
 function use(tool){start();send(['engaged','used','used:'+tool]);}
 document.addEventListener('visibilitychange',start);document.addEventListener('prerenderingchange',start);start();
 return {tap,use};
};
