/* Candidate renderer scheduler, no network unless caller supplies already
   validated loader. The existing public page will keep its own URL. */
const ID=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const safeLabel=x=>typeof x==='string'&&x.length>0&&x.length<=24&&/^[\p{L}\p{N} ._-·]+$/u.test(x)&&!/[.]{2}/.test(x)&&!/^\s|\s$/.test(x);
const valid=e=>e?.kind==='vip'&&e.body?.durationMs===15000&&[e.body.eventId,e.body.visualId,e.body.audioId].every(ID)&&safeLabel(e.body.displayLabel)&&Number.isSafeInteger(e.body.startAt)&&e.expiresAt===e.body.startAt+15000;
export class VipScheduler {
 constructor({now,clock,setTimer,clearTimer,load,show,hide,drop,seenStore=null,late=250}){
  Object.assign(this,{now,clock,setTimer,clearTimer,load,show,hide,drop,seenStore,late});this.seen=new Map;this.generation=0;this.active=null;
 }
 mark(id,expiresAt){this.seen.set(id,this.now()+30000);if(this.seen.size>64)this.seen.delete(this.seen.keys().next().value);
   try{let cache=JSON.parse(this.seenStore?.getItem('prism-vip-seen-v1')||'{}');for(const [k,t] of Object.entries(cache))if(!ID(k)||!Number.isFinite(t)||t<=this.clock())delete cache[k];cache[id]=expiresAt+30000;const ordered=Object.entries(cache).sort((a,b)=>b[1]-a[1]).slice(0,64);this.seenStore?.setItem('prism-vip-seen-v1',JSON.stringify(Object.fromEntries(ordered)))}catch{}
 }
 used(id){for(const [k,t] of this.seen)if(t<=this.now())this.seen.delete(k);if(this.seen.has(id))return true;
   try{const data=JSON.parse(this.seenStore?.getItem('prism-vip-seen-v1')||'{}');return Number.isFinite(data[id])&&data[id]>this.clock()}catch{return false}
 }
 clear(){this.generation++;const a=this.active;this.active=null;if(a){if(a.timer!=null)this.clearTimer(a.timer);a.abort?.abort();if(a.media)this.drop(a.media);}this.hide();}
 async update(owner,e,serverAt){
   if(owner!=='mobile'){this.clear();return 'idle';}
   if(!e)return 'no-event'; // do not clear active just for missing repeated marker
   if(!valid(e)||!Number.isSafeInteger(serverAt))return 'invalid';
   const b=e.body;if(this.used(b.eventId))return 'duplicate';
   const delta=b.startAt-serverAt,expires=e.expiresAt-serverAt;
   if(delta < -this.late||expires<=0||delta>8000){this.mark(b.eventId,this.clock()+Math.max(0,expires));return 'late';}
   // Encountered events never replay on reconnect even if preload fails.
   this.mark(b.eventId,this.clock()+expires);
   if(this.active)return 'busy';
   const target=this.now()+delta,deadline=target+this.late,finish=target+15000,gen=++this.generation,abort=new AbortController();
   const a={abort,media:null,timer:null};this.active=a;
   // Prevent slow fetch/decode from blocking later events beyond the allowed start window.
   const stopLoad=this.setTimer(()=>{if(gen===this.generation&&!a.media){this.clear()}},Math.max(1,deadline-this.now()));
   let media;
   try{media=await this.load(b.visualId,b.audioId,abort.signal);}catch{
     this.clearTimer(stopLoad);if(gen===this.generation)this.clear();return 'load-failed';
   }
   this.clearTimer(stopLoad);
   if(gen!==this.generation||this.now()>deadline){if(media)this.drop(media);if(gen===this.generation)this.clear();return 'late-load'}
   a.media=media;
   function start(self){
     if(gen!==self.generation)return;
     if(self.now()>deadline||self.now()>=finish){self.clear();return}
     // WebP cannot seek. Start both once at scheduled start (reject missed window);
     // never reconstruct the image on each snapshot. Start same mixed M4A once.
     try{self.show(media,b.displayLabel);}catch{self.clear();return}
     a.timer=self.setTimer(()=>{if(gen===self.generation)self.clear()},Math.max(1,finish-self.now()));
   }
   a.timer=this.setTimer(()=>start(this),Math.max(0,target-this.now()));return 'scheduled';
 }
}
// Production adapter would use existing exact HTTPS alias origin and path,
// fetch credentials omit + no-store; reject mismatched MIME/length, Blob URL
// revoked by drop. No arbitrary or viewer supplied URL. Never load real data
// from this candidate during offline testing.
export function makeAssetLoader(base,fetcher=fetch){
 if(typeof base!=='string'||!/^https:\/\/[a-z0-9.-]+\/view-[a-f0-9]{32}$/i.test(base))throw Error('bad relay');
 async function fetchOne(id,mime,max,signal){
  if(!ID(id))throw Error('bad id');
  const r=await fetcher(base+'/asset/'+id,{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal});
  if(!r.ok||r.headers.get('Content-Type')!==mime)throw Error('bad asset');
  const len=Number(r.headers.get('Content-Length'));if(len>max)throw Error('oversize');
  const stream=r.body?.getReader();if(!stream)throw Error('no stream');
  let size=0,parts=[];try{for(;;){let {done,value}=await stream.read();if(done)break;size+=value.byteLength;if(size>max){await stream.cancel();throw Error('oversize')}parts.push(value)}}finally{stream.releaseLock()}
  if(size===0)throw Error('empty');
  return new Blob(parts,{type:mime});
 }
 return async(visualId,audioId,signal)=>{const [visual,audio]=await Promise.all([fetchOne(visualId,'image/webp',12*1024*1024,signal),fetchOne(audioId,'audio/mp4',1024*1024,signal)]);return {visual:URL.createObjectURL(visual),audio:URL.createObjectURL(audio)}}
}

export function makeXhrAssetLoader(base,XHR=XMLHttpRequest,create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL)){
 if(typeof base!=='string'||!/^https:\/\/[a-z0-9.-]+\/view-[a-f0-9]{32}$/i.test(base))throw Error('bad relay');
 function one(id,mime,max,signal){
   return new Promise((resolve,reject)=>{
     if(!ID(id)||signal.aborted){reject(Error('bad id or abort'));return}
     const r=new XHR();let ended=false;
     const finish=(err,value)=>{if(ended)return;ended=true;signal.removeEventListener('abort',abort);if(err)reject(err);else resolve(value)};
     const abort=()=>{r.abort();finish(Error('aborted'))};
     r.open('GET',base+'/asset/'+id,true);r.responseType='arraybuffer';r.timeout=8000;r.withCredentials=false;
     r.onprogress=e=>{if(e.loaded>max){r.abort();finish(Error('oversize'))}};
     r.onerror=r.ontimeout=r.onabort=()=>finish(Error('network'));
     r.onload=()=>{const bytes=r.response;if(r.status!==200||r.getResponseHeader('Content-Type')!==mime||!(bytes instanceof ArrayBuffer)||bytes.byteLength===0||bytes.byteLength>max){finish(Error('bad asset'));return}finish(null,new Blob([bytes],{type:mime}))};
     signal.addEventListener('abort',abort,{once:true});r.send();
   });
 }
 return async(visualId,audioId,signal)=>{const [visual,audio]=await Promise.all([one(visualId,'image/webp',12*1024*1024,signal),one(audioId,'audio/mp4',1024*1024,signal)]);const v=create(visual);try{return {visual:v,audio:create(audio)}}catch(e){revoke(v);throw e}};
}
