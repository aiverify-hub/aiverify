'use strict';
const test=require('node:test'),a=require('node:assert/strict'),S=require('../modules/site-age.cjs');
const now=Date.parse('2026-12-23T15:00:00Z');
const web=(status,name,date,type,body)=>async u=>/iana\.org/.test(u)?{ok:true,status:200,json:async()=>({services:[[['com','uk'],['http://no/','https://reg.test/rdap']]]})}
  :{ok:status===200,status,headers:new Headers({'content-type':type||'application/rdap+json'}),text:async()=>body||'',json:async()=>({ldhName:name,events:[{eventAction:'registration',eventDate:date}]})};
const ask=async(d,f,gone=true)=>{const q='Is '+d+' legit?';await S.lookup(q,{now,fetch:f,unknown:async()=>gone});return S.line(q,now);};
test('finds the one web address a person asks about',()=>{
  a.equal(S.domainOf('Is https://www.shop.great-deals.com/sale?x=1 legit?'),'great-deals.com');
  a.equal(S.domainOf('Is bbc.co.uk a real site?'),'bbc.co.uk');a.equal(S.domainOf('Is www.spiegel.de legit?'),'spiegel.de');
  for(const q of ['Is school.k12.ca.us legit?','Is shop.uk.com legit?','Is my-store.myshopify.com legit?','Is a.com or b.com safer to buy from?','Is the email joe@bank.com a scam?','What is 3.5 times 2?','Is report.pdf safe?','What year did amazon.com start?'])a.equal(S.domainOf(q),'',q);
});
test('new and missing addresses are warnings, old ones are no proof',async()=>{
  S.forget();
  a.equal(await ask('new-shop.com',web(200,'NEW-SHOP.COM','2026-12-02T00:00:00Z')),'Public record: new-shop.com was registered on December 2, 2026, only 21 days ago. A site this new is a warning sign.');
  a.equal(await ask('old-shop.com',web(200,'old-shop.com','1998-05-01T00:00:00Z')),'Public record: old-shop.com was registered on May 1, 1998. Age alone does not prove a site is honest.');
  a.match(await ask('gone-shop.com',web(404)),/no current registration was found for gone-shop\.com/);
  a.match(await ask('gone2.uk',web(404,'','','application/json','{"errorCode":404}')),/no current registration/);
  a.equal(await ask('blank.uk',web(404)),'','only .com and .net send a blank official reply');
  a.equal(await ask('live-shop.com',web(404),false),'','the address still works, so nothing is said');
  a.match(S.withFact({input:'Q'},'Is unasked.com legit?').input,/^Q$/);
});
test('a failed or odd lookup says nothing and changes nothing',async()=>{
  S.forget();const p={input:'Q'};
  for(const [d,f] of [['x1.com',async()=>{throw Error('down')}],['x2.com',web(500)],['x3.com',web(200,'other.com','2020-01-01')],['x4.com',web(200,'x4.com','not a date')],['x5.com',web(200,'x5.com','2030-01-01')],['x6.zz',web(404)],['x7.com',web(429)],['x8.com',web(403)],['x9.com',web(404,'','','text/html','<html>Not found</html>')],['y1.com',web(404,'','','application/json','')],['y2.com',web(404,'','','application/json','{"error":"blocked"}')],['y3.com',web(200,'y3.com','2026-12-24T00:00:00Z')]]){
    a.equal(await ask(d,f),'',d);a.equal(S.withFact(p,'Is '+d+' legit?'),p);}
});
