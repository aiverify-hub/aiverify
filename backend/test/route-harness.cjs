'use strict';
const {Readable}=require('stream'),{EventEmitter}=require('events');
// Exercise the real HTTP handler without sockets; sandbox loopback connections are denied.
exports.request=async function(B,url,body,headers={},method=body===undefined?'GET':'POST'){
 const req=Readable.from(body===undefined?[]:[Buffer.from(typeof body==='string'?body:JSON.stringify(body))]);
 Object.assign(req,{url,method,headers:{host:'localhost','content-type':'application/json',...headers},socket:{remoteAddress:'127.0.0.1'},connection:{remoteAddress:'127.0.0.1'}});
 const res=new EventEmitter();Object.assign(res,{statusCode:200,headersSent:false,writableEnded:false,destroyed:false,headers:{},body:'',setHeader(k,v){this.headers[k.toLowerCase()]=v;},getHeader(k){return this.headers[k.toLowerCase()];},writeHead(s,h){this.statusCode=s;Object.assign(this.headers,h);this.headersSent=true;},write(b){this.body+=b;},end(b=''){this.body+=b;this.headersSent=true;this.writableEnded=true;this.emit('finish');},destroy(){this.destroyed=true;this.emit('close');}});
 await B.server.listeners('request')[0](req,res);return res;
};
