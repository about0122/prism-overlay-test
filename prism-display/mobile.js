
const $=id=>document.getElementById(id), cursor=new Cursor();
function fit(){$("canvas").style.setProperty("--fit", Math.min(innerWidth/1920,innerHeight/1080))}addEventListener("resize",fit);fit();
let active=false, timer, queue=[], sound=new Audio("https://about0122.github.io/prism-overlay-test/ping.wav"), activeVideo=null, activeAudio=null;
let fxCatalog=[];
const showCatalog=new URLSearchParams(location.search).has("commands");
function clearEffect(){
 clearTimeout(timer);sound.pause();sound.currentTime=0;if(activeAudio){activeAudio.pause();activeAudio.removeAttribute("src");activeAudio.load();activeAudio=null;}
 if(activeVideo){const v=activeVideo;activeVideo=null, activeAudio=null;v.onplaying=null;v.onended=null;v.onerror=null;v.pause();v.removeAttribute("src");v.load()}
 $("mediaStage").replaceChildren();$("mediaStage").hidden=true;
 $("effect").hidden=true;$("mark").replaceChildren();active=false;
}
function done(){clearEffect();next()}
function showApproved(e,asset){
 if(asset.animation){
  if(Date.now()>=e.expiresAt){done();return}
  active=true;
  const img=new Image();
  img.onerror=()=>{img.onerror=null;if(asset.thumbnail)img.src=asset.thumbnail;else done()};
  img.src=asset.animation;
  $("mediaStage").replaceChildren(img);$("mediaStage").hidden=false;
  if(asset.audio){const a=new Audio(asset.audio);activeAudio=a;a.preload="auto";a.play().catch(()=>{})}
  clearTimeout(timer);timer=setTimeout(done,asset.durationMs);
  return;
 }
 active=true;const v=document.createElement("video");activeVideo=v;v.playsInline=true;v.preload="auto";v.autoplay=true;v.muted=false;v.src=asset.url;
 $("mediaStage").replaceChildren(v);$("mediaStage").hidden=false;
 let started=false,mutedRetry=false;
 const separateAudio=()=>{if(!asset.audio||activeAudio||!active)return;const a=new Audio(asset.audio);activeAudio=a;a.preload="auto";a.play().catch(()=>{});};
 const fallback=()=>{if(activeVideo!==v)return;if(Date.now()>=e.expiresAt){done();return}
  v.onplaying=null;v.onended=null;v.onerror=null;v.pause();v.removeAttribute("src");v.load();activeVideo=null;
  const img=new Image();img.onerror=()=>{if(img.src!==asset.thumbnail){img.onerror=null;img.src=asset.thumbnail}};img.src=asset.animation||asset.thumbnail;$("mediaStage").replaceChildren(img);
  separateAudio();clearTimeout(timer);timer=setTimeout(done,asset.animation?asset.durationMs:Math.min(asset.durationMs,2000));};
 const startDeadline=Math.max(1,e.expiresAt-Date.now());
 timer=setTimeout(()=>{if(activeVideo===v&&!started){if(asset.animation&&Date.now()<e.expiresAt)fallback();else done()}},asset.animation?Math.min(1200,startDeadline):startDeadline);
 v.onplaying=()=>{if(activeVideo!==v)return;if(Date.now()>=e.expiresAt){done();return}started=true;if(mutedRetry)separateAudio();
  clearTimeout(timer);timer=setTimeout(done,asset.durationMs+600);};
 v.onended=()=>{if(activeVideo===v)done()};v.onerror=fallback;
 v.play().catch(err=>{if(activeVideo!==v)return;if(err?.name!=="NotAllowedError"){fallback();return}
  mutedRetry=true;v.muted=true;v.defaultMuted=true;v.play().catch(fallback);
 });
}
function next(){
 if(active)return;
 while(queue.length){const e=queue.shift();if(e.expiresAt<=Date.now())continue;
  const approved=Object.prototype.hasOwnProperty.call(APPROVED_ASSETS,e.body.assetId)?APPROVED_ASSETS[e.body.assetId]:null;
  const enabled=fxCatalog.some(x=>(typeof x==="string"?x:x.id)===e.body.assetId);
  if(!enabled)continue;
  if(approved){showApproved(e,approved);break;}
  if(e.body.assetId!=="1234567890abcdef1234567890abcdef")continue; // only synthetic test fixture
  active=true;let fx=fxCatalog.find(x=>(typeof x==="string"?x:x.id)===e.body.assetId);$("name").textContent=typeof fx==="object"?fx.name:(fx||e.body.assetId);
  $("mark").innerHTML='<svg viewBox="0 0 240 240"><defs><radialGradient id="glow"><stop stop-color="#278bce"/><stop offset="1" stop-color="#051b31"/></radialGradient></defs><circle cx="120" cy="120" r="100" fill="url(#glow)" stroke="#77eaff" stroke-width="5"/><circle class="orbit" cx="120" cy="120" r="85" stroke="#fbd58a" stroke-width="10" stroke-dasharray="75 48" fill="none"/><path fill="#bafaff" d="m120 42 18 59 60 19-60 19-18 59-19-59-59-19 59-19z"/><circle fill="#fff5d1" cx="120" cy="120" r="13"/></svg>';
  $("effect").hidden=false;sound.currentTime=0;sound.play().catch(()=>{});timer=setTimeout(()=>{clearEffect();next()},Math.min(e.body.durationMs||2000,e.expiresAt-Date.now()));break;
 }
}
function state(s){
 if(s.source?.owner!=="mobile"){queue=[];clearEffect();$("poll").hidden=true;$("catalog").style.display="none";return;}
 $("poll").hidden=!s.pollOpen;$("question").textContent=s.question;const total=s.votes.reduce((a,b)=>a+b,0);
 fxCatalog=Object.keys(APPROVED_ASSETS);
 $("pollOptions").replaceChildren(...s.votes.map((n,i)=>{let row=document.createElement("div"),label=document.createElement("span"),value=document.createElement("span"),track=document.createElement("div"),bar=document.createElement("div");row.className="result";label.textContent=s.options?.[i]||"選項 "+(i+1);value.textContent=n;row.append(label,value);track.className="track";bar.className="bar";bar.style.width=(total?100*n/total:0)+"%";track.append(bar);let item=document.createElement("div");item.append(row,track);return item}));
 $("catalog").replaceChildren(...([]).map(x=>{const p=document.createElement("span");p.className="pill";p.textContent="!"+(typeof x==="string"?x:x.command);return p}));$("catalog").style.display=showCatalog?"flex":"none";
}
connect(e=>{
 if(e.kind==="relay-idle"){queue=[];clearEffect();$("poll").hidden=true;$("catalog").style.display="none";return;}
 if(!cursor.accept(e))return;
 if(e.kind==="snapshot"){state(e.body);return;}
 if(e.kind==="effect" && queue.length<3){queue.push(e);next();}
},online=>{if(!online){cursor.reset();queue=[];clearEffect();$("poll").hidden=true;$("catalog").style.display="none";}});
