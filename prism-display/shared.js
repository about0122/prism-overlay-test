"use strict";
const API="https://nuclearrod-prism-relay-candidate.streamgate-7x4m2.workers.dev";const eventPath="/view-cc2228f91759651e5d8d86a2d10bc134/events";const get=(p,t,s)=>fetch(API+p,{method:"GET",cache:"no-store",signal:s,credentials:"omit"});const delay=t=>new Promise(r=>setTimeout(r,t));
async function connect(receive,status){
 if(!API){status(false);return}
 let backoff=500,stopped=false,current=null;addEventListener("pagehide",()=>{stopped=true;current?.abort();},{once:true});addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
 while(!stopped){
  let controller=new AbortController();current=controller;let heartbeat;
  try{
   const response=await get(eventPath,null,controller.signal);if(response.status===401||response.status===403){status(false);return;}if(!response.ok)throw Error(response.status);
   status(true);backoff=500;const reader=response.body.getReader(),dec=new TextDecoder();let buf="";
   const touch=()=>{clearTimeout(heartbeat);heartbeat=setTimeout(()=>controller.abort(),30000)};touch();
   for(;;){
    const {done,value}=await reader.read();if(done)throw Error("closed");touch();buf+=dec.decode(value,{stream:true});
    if(buf.length>131072)throw Error("overflow");
    const frames=buf.split("\n\n");buf=frames.pop();
    for(const frame of frames){if(frame.startsWith("data: ")){const e=JSON.parse(frame.slice(6));receive(e)}}
   }
  }catch{status(false);clearTimeout(heartbeat);controller.abort();if(stopped)return;await delay(backoff);backoff=Math.min(10000,backoff*2);}
 }
}
class Cursor{
 constructor(){this.session=null;this.seq=-1}
 reset(){this.session=null;this.seq=-1}
 accept(e,now=Date.now()){
  if(!e||!Number.isInteger(e.seq)||typeof e.session!=="string")return false;
  if(e.session!==this.session){if(e.kind!=="snapshot")return false;this.session=e.session;this.seq=-1;}
  if(e.seq<=this.seq)return false;this.seq=e.seq;
  return e.expiresAt==null||e.expiresAt>now;
 }
}
