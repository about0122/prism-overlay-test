/* Isolated renderer adapter. Mount #vipLayer inside the existing logical canvas.
 * Put #widgetLayer before #mediaStage; existing stage and poll CSS remain unchanged.
 * Only use local Blob URLs produced by verified bounded asset loader.
 */
export const VIP_LAYER_CSS='#widgetLayer,#vipLayer{position:absolute;inset:0;pointer-events:none;background:transparent;overflow:hidden}#vipLayer[hidden]{display:none}';
const LABEL=/^[\p{L}\p{N} ._-·]+$/u;
export function createVipLayer(layer,doc=document,makeAudio=(s)=>new Audio(s),revoke=(u)=>URL.revokeObjectURL(u)){
 let audio=null;
 function hide(){if(audio){try{audio.pause();audio.removeAttribute('src');audio.load();}catch{}audio=null;}layer.replaceChildren();layer.hidden=true;}
 function text(value,y,size,color){let n=doc.createElement('div');n.textContent=value;Object.assign(n.style,{position:'absolute',left:'960px',top:y+'px',transform:'translate(-50%,-50%)',width:'1760px',textAlign:'center',fontFamily:'Noto Sans TC, Microsoft JhengHei, sans-serif',fontSize:size+'px',fontWeight:'900',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',color,webkitTextStroke:'2px #123b65',textShadow:'0 2px 4px #001328, 0 0 11px #1575a8',pointerEvents:'none'});return n}
 return {
  show(media,displayLabel){
   if(!media||typeof media.visual!=='string'||!media.visual.startsWith('blob:')||typeof media.audio!=='string'||!media.audio.startsWith('blob:')||typeof displayLabel!=='string'||displayLabel.length>24||!LABEL.test(displayLabel))throw Error('invalid media');
   hide();const img=doc.createElement('img');img.alt='';img.src=media.visual;Object.assign(img.style,{position:'absolute',inset:'0',width:'100%',height:'100%',objectFit:'contain',pointerEvents:'none'});
   const top=text('\u5927\u5496\u51fa\u6c92',648,48,'#fff4bb'),name=text(displayLabel,728,72,'#ffe176'),bottom=text('\u62b5\u9054\u6838\u80fd\u68d2\u804a\u5929\u5ba4',808,48,'#f5faff');
   layer.replaceChildren(img,top,name,bottom);layer.hidden=false;
   audio=media.audioElement||makeAudio(media.audio);audio.preload='auto';audio.play().catch(()=>{}); // iOS autoplay policy may deny; don't replay
  },
  hide,
  drop(media){if(media){if(media.audioElement){try{media.audioElement.pause();media.audioElement.removeAttribute('src');media.audioElement.load()}catch{}}for(const u of [media.visual,media.audio])if(typeof u==='string'&&u.startsWith('blob:'))revoke(u)}}
 };
}
