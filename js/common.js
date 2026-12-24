'use strict'
// Keep model IDs and texture cache keys independent of network URLs.
const assetGroups=new Map()
function assetPath(input){
 if(!globalThis.diaryManifest||typeof input!=='string'||/^(?:[a-z][\w+.-]*:|\/|#|\?)/i.test(input))return ''
 try{return decodeURIComponent(input.split(/[?#]/,1)[0].replace(/^\.\//,''))}catch{return ''}
}
function assetUrl(input){
 const key=assetPath(input),hash=key&&diaryManifest.files[key]
 if(!/^[a-f0-9]{16,20}$/.test(hash))return input
 const [,path,query='',fragment='']=/^([^?#]*)(?:\?([^#]*))?(#.*)?$/.exec(input)
 const params=query.split('&').filter(p=>p&&p.split('=')[0]!=='v')
 params.push('v='+hash)
 return path+'?'+params.join('&')+fragment
}
async function resolveAsset(input){
 const key=assetPath(input)
 if(!key)return input
 const folder=key.slice(0,key.lastIndexOf('/')+1),manifest=diaryManifest.groups[folder]
 if(manifest&&!Object.hasOwn(diaryManifest.files,key)){
  if(!assetGroups.has(folder)){
   const loading=fetch(manifest,{signal:AbortSignal.timeout(8000)}).then(async response=>{
    if(!response.ok)throw Error()
    const rows=await response.json()
    for(const [file,id] of Object.entries(rows))diaryManifest.files[folder+file]=id
   }).catch(()=>assetGroups.delete(folder))
   assetGroups.set(folder,loading)
  }
  await assetGroups.get(folder)
 }
 return assetUrl(input)
}

// A dialog can close before its write settles.
let diaryWrites=0
async function trackWrite(task,...args){
 ++diaryWrites
 try{return await task(...args)}finally{--diaryWrites}
}
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s))
const preview=document.body.classList.contains('compass-preview')
const comparison=document.body.classList.contains('comparison')
const view=$('#view')
const icons={
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0',
 dawn:'M2 18h20M6 21h12M6.5 15a5.5 5.5 0 0 1 11 0M12 6V2m-2 2 2-2 2 2M4 7l1.5 1.5M2 13h1.5M20 7l-1.5 1.5M22 13h-1.5',
 dusk:'M2 18h20M6 21h12M6.5 15a5.5 5.5 0 0 1 11 0M12 2v4m-2-2 2 2 2-2M4 7l1.5 1.5M2 13h1.5M20 7l-1.5 1.5M22 13h-1.5',
 moon:'M21 14a9 9 0 0 1-11-11A9.25 9.25 0 1 0 21 14ZM17 3v6m-3-3h6',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M18 6 6 18',
 fit:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
 layers:'m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
 rotate:'M3 15a9 5 0 1 0 5-7.4M7 4l1 4-4 1m8-4v9',home:'M2 10l10-8 10 8M5 8v12h5v-7h4v7h5V8',
 compare:'M3 4h7v16H3zM14 4h7v16h-7z',auto:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',play:'M7 4v16l12-8z',pause:'M8 5v14m8-14v14',
 quad:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',single:'M3 4h18v16H3z',
 zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6m-3-3v6',
 check:'m4 12 5 5L20 6',up:'m6 15 6-6 6 6'
}
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[n]+'"/></svg>'
const button=(id,name,text='',glyph=id)=>'<button id="'+id+'" aria-label="'+name+'" title="'+name+'">'+(glyph?icon(glyph):'')+text+'</button>'
const hours={dawn:['Rạng sáng',0xdebdd0,.4],sun:['Buổi sáng',0xffffff,0],dusk:['Buổi chiều',0xffc58c,.18],moon:['Ban đêm',0x506590,1]}
let time='sun'
function pressed(el,yes){el.setAttribute('aria-pressed',String(yes))}
function timeDisplay(){
 for(const b of $$('#time button'))pressed(b,b.id===time)
 document.body.classList.toggle('night',time==='moon')
}
const num=n=>n.toLocaleString(islandLocale.locale,{minimumFractionDigits:2,maximumFractionDigits:2})
const deg=n=>String(n).padStart(3,'0')+'°'
const formatSize=n=>n>=1048576?num(n/1048576)+' MiB':num(n/1024)+' KiB'
function board(w,h){
 const c=document.createElement('canvas')
 c.width=Math.ceil(w);c.height=Math.ceil(h)
 return c
}
function fail(e){
 console.error(e)
 $('#busy').hidden=false
 $('#busy').textContent=e.message
}
function stageReady(){
 $('#busy').hidden=true
 window.restoreDiaryView?.()
 if(!window.firstPaintMS)window.firstPaintMS=performance.now()
}
function contour(ctx,poly,close=true){
 for(const [j,pt] of poly.entries())ctx[j?'lineTo':'moveTo'](...project(pt))
 if(close)ctx.closePath()
}
function paint(ctx,poly,fill,stroke,width=.1){
 ctx.beginPath()
 contour(ctx,poly)
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function streetPath(ctx,points,width,color){
 ctx.beginPath()
 contour(ctx,points,false)
 ctx.lineWidth=width
 ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle=color;ctx.stroke()
}
