"use strict";
const API="https://nuclearrod-prism-relay-candidate.streamgate-7x4m2.workers.dev/view-cc2228f91759651e5d8d86a2d10bc134/snapshot";
function requestSnapshot(){return new Promise((resolve,reject)=>{const sent=performance.now();const r=new XMLHttpRequest();r.open("GET",API,true);r.setRequestHeader("Accept","application/json; prism-clock-weight=1");r.timeout=6000;r.withCredentials=false;r.onload=()=>{if(r.status!==200){reject(Error(String(r.status)));return;}try{const data=JSON.parse(r.responseText);data._clientRtt=Math.max(0,performance.now()-sent);resolve(data);}catch{reject(Error("json"));}};r.onerror=r.ontimeout=()=>reject(Error("network"));r.onabort=()=>reject(Error("abort"));r.send();});}
function delay(ms){return new Promise(r=>setTimeout(r,ms));}
async function connect(receive,status){
 let stopped=false,backoff=1000,lastActive=Date.now();
 addEventListener("pagehide",()=>{stopped=true;},{once:true});addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
 for(;!stopped;){
  try{
   const data=await requestSnapshot();if(stopped)return;
   if(!data||!data.snapshot||typeof data.serverAt!=="number")throw Error("shape");
   status(true);backoff=1000;const s=data.snapshot,active=s.body?.source?.owner==="mobile";
   receive(s);try{window.PRISM_EXTRA_SNAPSHOT?.(data)}catch{}if(active){lastActive=Date.now();const e=data.effect;if(e?.kind==="effect"&&e.expiresAt>data.serverAt){receive({...e,expiresAt:Date.now()+Math.min(5000,e.expiresAt-data.serverAt)});}}
   await delay(active?1500:Date.now()-lastActive<180000?2500:5000);
  }catch{status(false);try{window.PRISM_EXTRA_OFFLINE?.()}catch{}await delay(backoff);backoff=Math.min(10000,backoff*2);}
 }
}
class Cursor{
 constructor(){this.session=null;this.snap=-1;this.fx=-1;this.retired=[];}
 reset(){this.snap=-1;}
 accept(e,now=Date.now()){
  if(!e||!Number.isInteger(e.seq)||typeof e.session!=="string")return false;
  if(e.session!==this.session){if(e.kind!=="snapshot"||this.retired.includes(e.session))return false;if(this.session)this.retired.push(this.session);this.retired=this.retired.slice(-16);this.session=e.session;this.snap=-1;this.fx=-1;}
  if(e.kind==="snapshot"){if(e.seq<=this.snap)return false;this.snap=e.seq;return true;}
  if(e.kind==="effect"){if(e.seq<=this.fx||e.expiresAt<=now)return false;this.fx=e.seq;return true;}
  return false;
 }
}