/* Isolated generic widget metadata policy. Neither this file nor any fixture QR
   is deployed. Production QR allowlist must be independently approved. */
const plain=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,fields)=>plain(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
const rect=x=>['x','y','width','height'].every(k=>Number.isInteger(x[k]))&&x.x>=0&&x.y>=0&&x.width>=8&&x.height>=8&&x.x+x.width<=1920&&x.y+x.height<=1080;
export const FONTS=Object.freeze(["Microsoft JhengHei","Noto Sans TC","Arial","Segoe UI","monospace"]);
export const EMPTY=()=>({clock:null,qr:[]});
const clockFields=['visible','x','y','width','height','font','fontSize','color','showDate'];
const qrFields=['visible','assetId','x','y','width','height'];
export function validWidgets(w,approved=new Set()){
  if(w===undefined)return true; // v6 prior publisher is compatible
  if(!exact(w,['clock','qr'])||!Array.isArray(w.qr)||w.qr.length>12)return false;
  const c=w.clock;
  if(c!==null&&(!(exact(c,clockFields)||(exact(c,[...clockFields,'bold'])&&typeof c.bold==='boolean'))||!rect(c)||typeof c.visible!=='boolean'||!FONTS.includes(c.font)||!Number.isInteger(c.fontSize)||c.fontSize<12||c.fontSize>120||typeof c.color!=='string'||!/^#[0-9A-Fa-f]{6}$/.test(c.color)||typeof c.showDate!=='boolean'))return false;
  const ids=new Set();
  for(const q of w.qr){if(!exact(q,qrFields)||!rect(q)||typeof q.visible!=='boolean'||typeof q.assetId!=='string'||!/^[a-f0-9]{32}$/.test(q.assetId)||!approved.has(q.assetId)||ids.has(q.assetId))return false;ids.add(q.assetId)}
  return true;
}
const copyRect=x=>({x:x.x,y:x.y,width:x.width,height:x.height});
export function projectWidgets(owner,w,approved=new Set()){
  if(owner!=='mobile'||!w||!validWidgets(w,approved))return EMPTY();
  const c=w.clock;
  return {clock:c?.visible?{visible:true,...copyRect(c),font:c.font,fontSize:c.fontSize,color:c.color,showDate:c.showDate,...(typeof c.bold==="boolean"?{bold:c.bold}:{})}:null,
    qr:w.qr.filter(q=>q.visible).map(q=>({visible:true,assetId:q.assetId,...copyRect(q)}))};
}
export function clockText(at,showDate){
 const f=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const p=Object.fromEntries(f.formatToParts(at).map(x=>[x.type,x.value]));
 return (showDate?p.year+'/'+p.month+'/'+p.day+'\n':'')+p.hour+':'+p.minute+':'+p.second;
}
// Render function receives exact, locally pinned asset ID->public asset path map,
// never arbitrary URL from the relay/snapshot. Use no mapped assets in production
// until their content/publication scope independently approved.
export function createWidgetsRenderer(layer,approvedPaths,doc=document){
 const ids=new Set(Object.keys(approvedPaths)),make=(type)=>doc.createElement(type);
 const styles=(node,r)=>Object.assign(node.style,{position:'absolute',left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px',pointerEvents:'none',overflow:'hidden'});
 let clockNode=null,last=null,showDate=false;
 return {
  clear(){layer.replaceChildren();clockNode=null;last=null},
  tick(at=new Date()){if(clockNode)clockNode.textContent=clockText(at,showDate)},
  update(owner,w,at=new Date()){
   const state=projectWidgets(owner,w,ids),key=JSON.stringify(state);
   if(key===last){this.tick(at);return}
   const parts=[];clockNode=null;
   if(state.clock){const c=state.clock;clockNode=make('div');styles(clockNode,c);Object.assign(clockNode.style,{fontFamily:c.font,fontSize:c.fontSize+'px',fontWeight:c.bold===true?'700':c.bold===false?'400':'600',color:c.color,whiteSpace:'pre-line',lineHeight:'1.1',textShadow:'0 2px 5px #000'});showDate=c.showDate;parts.push(clockNode)}
   for(const q of state.qr){let path=approvedPaths[q.assetId];if(typeof path!=='string'||!/^\/prism-overlay-test\/widgets\/assets\/[a-f0-9]{32}\.png$/.test(path))continue;const img=make('img');styles(img,q);img.alt='';img.style.objectFit='contain';img.src=path;parts.push(img)}
   layer.replaceChildren(...parts);last=key;this.tick(at);
  }
 };
}
