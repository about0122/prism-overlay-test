"use strict";
const qp=new URLSearchParams(location.hash.slice(1));
const read=qp.get("read");
const local=["127.0.0.1","localhost"].includes(location.hostname);
const configured=window.PRISM_APPROVED_RELAY_ORIGIN;
const API=local?location.origin:((typeof configured==="string" && /^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(configured))?configured:null);
// No visitor-supplied endpoint; the production build must provide a reviewed exact HTTPS origin.
const get=(p,t=read,s)=>fetch(API+p,{method:"GET",headers:{Authorization:"Bearer "+t},cache:"no-store",signal:s,credentials:"omit"});
const delay=t=>new Promise(r=>setTimeout(r,t));
async function connect(receive,status){
 if(!read||!API){status(false);return}
 let backoff=500;
 for(;;){
  let controller=new AbortController();let heartbeat;
  try{
   const response=await get("/api/events",read,controller.signal);if(response.status===401||response.status===403){status(false);return;}if(!response.ok)throw Error(response.status);
   status(true);backoff=500;const reader=response.body.getReader(),dec=new TextDecoder();let buf="";
   const touch=()=>{clearTimeout(heartbeat);heartbeat=setTimeout(()=>controller.abort(),30000)};touch();
   for(;;){
    const {done,value}=await reader.read();if(done)throw Error("closed");touch();buf+=dec.decode(value,{stream:true});
    if(buf.length>131072)throw Error("overflow");
    const frames=buf.split("\n\n");buf=frames.pop();
    for(const frame of frames){if(frame.startsWith("data: ")){const e=JSON.parse(frame.slice(6));receive(e)}}
   }
  }catch{status(false);clearTimeout(heartbeat);controller.abort();await delay(backoff);backoff=Math.min(10000,backoff*2);}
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
