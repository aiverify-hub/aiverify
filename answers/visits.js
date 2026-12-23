'use strict';
// Answer Pages: count that a page was opened, and that the visitor went on to ask a question. Totals only, like the rest of the site.
(function(){
 const stored=key=>{try{return localStorage.getItem(key)||'';}catch(_){return '';}};
 if(typeof AivVisits!=='function')return;
 const api=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'http://127.0.0.1:3000':'https://aiverify-backend.onrender.com';
 const visits=AivVisits({url:api+'/visit-count',page:'answers',excluded:()=>stored('aiv_ours_device')==='1'||!!stored('aiv_beta_admin_session_v1')});
 for(const a of document.querySelectorAll('a.ask'))a.addEventListener('click',()=>visits.tap('answer-ask'));
})();
