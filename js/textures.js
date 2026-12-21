// INFRA-1E: raw Pages deployments also have versioned, lazy asset groups.
if(!globalThis.diaryManifest&&/^https?:$/.test(location.protocol)){
 globalThis.diaryManifest={files:{},groups:{
  "assets/houses/L/": "data/r2-1e/houses-L.json?v=b801674d1e0a5d1e",
  "assets/houses/M/": "data/r2-1e/houses-M.json?v=7699b1b9f9dd1598",
  "assets/houses/S/": "data/r2-1e/houses-S.json?v=6637799731cf38be",
  "assets/houses/map/": "data/r2-1e/houses-map.json?v=cfda53f6af716ed5",
  "assets/lighting/": "data/r2-1e/lighting.json?v=e48edde80a0ce753",
  "assets/lighting/map/": "data/r2-1e/lighting-map.json?v=64973a562cc2ccd7"
}}
}
const R2_HOUSE_ART = true
const islandArt=(()=>{
 const mode=new URLSearchParams(location.search).get('artSource')
 const isPreview=location.origin==='http://localhost:4173'||location.origin==='http://127.0.0.1:4173'
 const useR2=mode!=='local'&&(
  (isPreview&&mode==='r2')||(R2_HOUSE_ART&&(isPreview||location.origin==='https://diary.rivebase.com'))
 )
 const allowed=/^assets\/(?:houses\/(?:map|[SML])|lighting(?:\/map)?)\/[SML]\d{2}_(?:0\d|1[0-5])\.webp$/
 const origin='https://assets.rivebase.com/'
 let errors=0,pausedUntil=0

 function read(img,url,remote){
  return new Promise((resolve,reject)=>{
   let settled=false,timer
   function finish(failed){
    if(settled)return
    settled=true
    clearTimeout(timer)
    img.onload=img.onerror=null
    if(failed){
     if(remote)img.removeAttribute('src')
     reject(Error('Không đọc được '+url))
    }else resolve(img)
   }
   img.onload=async()=>{
    try{if(img.decode)await img.decode()}catch{if(remote)return finish(true)}
    finish(!img.naturalWidth||!img.naturalHeight)
   }
   img.onerror=()=>finish(true)
   if(remote){
    img.crossOrigin='anonymous'
    timer=setTimeout(()=>finish(true),6000)
   }
   img.src=url
  })
 }


 function mapKey(path){
  return path.replace(/^assets\/houses\/[SML]\//,'assets/houses/map/')
   .replace(/^assets\/lighting\/(?!map\/)/,'assets/lighting/map/')
 }
 function available(path){
  return useR2&&performance.now()>=pausedUntil&&allowed.test(path)
 }
 async function link(path){
  const image=textures.ready(path)
  if(image)return image.currentSrc||image.src
  if(globalThis.DiaryAssets?.has(path))return globalThis.DiaryAssets.url(path)
  if(!available(path))return resolveAsset(mapKey(path))
  return origin+await resolveAsset(path)
 }
 async function load(path,localImage){
  if(globalThis.DiaryAssets?.has(path))return globalThis.DiaryAssets.image(path)
  if(!allowed.test(path))return read(localImage,await resolveAsset(path),false)
  const url=await resolveAsset(path)
  if(available(path)&&url.split(/[?#]/,1)[0]===path){
   try{
    const image=await read(new Image(),origin+url,true)
    errors=0
    return image
   }catch{
    if(++errors>=3){pausedUntil=performance.now()+30000;errors=0}
   }
  }
  // Original map image, same orientation and anchor, with its own content hash.
  const key=mapKey(path)
  return read(localImage,key===path?url:await resolveAsset(key),false)
 }
 return {load,link}
})()
const readDiaryTexture=islandArt.load

// References are scoped to scene, palette, draft or visit. Unreferenced entries are LRU.
const atlas='assets/world/meadow.webp',shore='assets/world/shore.png',land='assets/world/terrain.webp'
class TextureManager{
 constructor(mib){this.limit=mib*1048576;this.images=new Map();this.groups=new Map();this.loads=0}
 bind(key,urls){
  const prev=this.groups.get(key)||new Set(),next=new Set(urls)
  if(next.size)this.groups.set(key,next);else this.groups.delete(key)
  for(const path of prev)if(!next.has(path)){
   const rec=this.images.get(path)
   if(rec)rec.refs=Math.max(0,rec.refs-1)
  }
  for(const path of next)if(!prev.has(path))this.record(path).refs++
  this.trim()
 }
 record(path){
  let rec=this.images.get(path)
  if(!rec){rec={path,img:new Image(),refs:0,bytes:0};this.images.set(path,rec)}
  return rec
 }
 load(path){
  const rec=this.record(path)
  this.images.delete(path);this.images.set(path,rec)
  if(rec.promise)return rec.promise
  this.loads++
  rec.promise=readDiaryTexture(path,rec.img).then(img=>{
   rec.img=img
   rec.bytes=4*img.naturalWidth*img.naturalHeight
   rec.ready=true
   this.trim()
   return img
  }).catch(error=>{
   rec.promise=null
   throw error
  })
  return rec.promise
 }
 ready(path){const t=this.images.get(path);return t?.ready?t.img:null}
 async reserve(key,urls){
  this.bind(key,urls)
  return Promise.all([...new Set(urls)].map(path=>this.load(path)))
 }
 size(){return [...this.images.values()].reduce((a,t)=>a+t.bytes,0)}
 trim(){
  let bytes=this.size()
  for(const [key,t] of this.images){
   if(t.refs||t.promise&&!t.ready)continue
   if(bytes<=this.limit&&t.promise)continue
   if(t.texture&&!t.texture.destroyed)t.texture.destroy(true)
   t.img.onload=t.img.onerror=null;this.images.delete(key);bytes-=t.bytes
  }
 }
 async directions(size,index,onLoad){
  const key=++this.generation,start=performance.now()
  const order=[0,-1,1,...Array.from({length:13},(_,j)=>j+2)].map(k=>viewFor(size,index+k).sprite)
  this.bind('directions',order)
  let count=0
  const one=async path=>{
   await this.load(path)
   if(key!==this.generation)return
   count++;onLoad(count)
   if(count===16)this.lastBatch={size,ms:performance.now()-start}
  }
  await one(order[0])
  if(key!==this.generation)return
  await Promise.all(order.slice(1,3).map(one))
  for(let n=3;n<16&&key===this.generation;n+=4)await Promise.all(order.slice(n,n+4).map(one))
 }
 stop(){this.generation++;this.bind('directions',[])}
}
const textures=new TextureManager(144),images=textures.images
textures.generation=0
