'use strict';
const crypto=require('crypto');
const MAX_TEXT=1000000;
function createReceipts(secret,now=Date.now){
 const sign=body=>crypto.createHmac('sha256',secret).update(body).digest('base64url');
 return Object.freeze({
  issue(eventId){const body=Buffer.from(JSON.stringify({eventId,expires:now()+86400000,purpose:'screen-capture-v1'})).toString('base64url');return body+'.'+sign(body);},
  verify(token,eventId){
   try{if(typeof token!=='string'||token.length>1024)return false;const parts=token.split('.');if(parts.length!==2)return false;
    const a=Buffer.from(parts[1]),b=Buffer.from(sign(parts[0]));if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return false;
    const p=JSON.parse(Buffer.from(parts[0],'base64url').toString());return p.purpose==='screen-capture-v1'&&p.eventId===eventId&&Number.isFinite(p.expires)&&p.expires>now();
   }catch(_){return false;}
  }
 });
}
function assertValidated(contract){
 if(!contract||contract.contractValidated===false||(Array.isArray(contract.validationErrors)&&contract.validationErrors.length))throw Error('final_contract_validation_failed');
}
function validText(value){return typeof value==='string'&&value.trim().length>0&&value.length<=MAX_TEXT;}
module.exports={createReceipts,assertValidated,validText};
