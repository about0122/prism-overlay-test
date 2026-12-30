import {validWidgets,projectWidgets,clockText} from "./widgets.js?v=8";
import {VipScheduler,makeXhrAssetLoader} from "./vip-scheduler.js";
import {createVipLayer} from "./vip-layer.js?v=9";
const base="https://nuclearrod-prism-relay-candidate.streamgate-7x4m2.workers.dev/view-cc2228f91759651e5d8d86a2d10bc134",layer=document.getElementById("widgetLayer"),vipLayer=document.getElementById("vipLayer"),vipUI=createVipLayer(vipLayer);
let store=null;try{store=localStorage}catch{}
const binaryLoader=makeXhrAssetLoader(base);
const vip=new VipScheduler({now:()=>performance.now(),clock:Date.now,setTimer:setTimeout,clearTimer:clearTimeout,load:async(v,a,signal)=>{const media=await binaryLoader(v,a,signal);try{const player=new Audio(media.audio);player.preload="auto";player.load();media.audioElement=player;}catch{}return media;},show:vipUI.show,hide:vipUI.hide,drop:vipUI.drop,seenStore:store});
let current=null,clockNode=null,clockWithDate=false;
function tick(){if(clockNode)clockNode.textContent=clockText(new Date(),clockWithDate)}
function rect(n,r){Object.assign(n.style,{position:"absolute",left:r.x+"px",top:r.y+"px",width:r.width+"px",height:r.height+"px",overflow:"hidden",pointerEvents:"none"})}
function widget(owner,w){
 const ids=Array.isArray(w?.qr)?new Set(w.qr.map(q=>q?.assetId)):new Set();
 const s=(validWidgets(w,ids)&&(w?.qr?.length||0)<=1)?projectWidgets(owner,w,ids):{clock:null,qr:[]};
 const key=JSON.stringify(s);if(key===current){tick();return}
 let nodes=[];clockNode=null;
 if(s.clock){const c=s.clock;clockNode=document.createElement("div");rect(clockNode,c);Object.assign(clockNode.style,{fontFamily:c.font,fontSize:c.fontSize+"px",fontWeight:c.bold===true?"700":c.bold===false?"400":"600",color:c.color,whiteSpace:"pre-line",lineHeight:"1.1",textShadow:"0 2px 5px #000"});clockWithDate=c.showDate;nodes.push(clockNode);}
 for(const q of s.qr){const img=document.createElement("img");img.alt="";rect(img,q);img.style.objectFit="contain";img.onerror=()=>{img.hidden=true};img.src=base+"/asset/"+q.assetId;nodes.push(img)}
 layer.replaceChildren(...nodes);current=key;tick();
}
window.PRISM_EXTRA_SNAPSHOT=(data)=>{const owner=data.snapshot?.body?.source?.owner;widget(owner,data.widgets);const rtt=Number.isFinite(data._clientRtt)?Math.max(0,Math.min(500,Math.round(data._clientRtt/2))):0;void vip.update(owner,data.vip,data.serverAt+rtt).catch(()=>vip.clear())};
window.PRISM_EXTRA_OFFLINE=()=>{widget("idle",undefined);vip.clear()};
const interval=setInterval(tick,1000);
addEventListener("pagehide",()=>{clearInterval(interval);window.PRISM_EXTRA_OFFLINE()},{once:true});
