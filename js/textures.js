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
  rec.promise=new Promise((ok,no)=>{
   rec.img.onload=async()=>{
    try{await rec.img.decode()}catch{}
    rec.bytes=4*rec.img.width*rec.img.height
    rec.ready=true;ok(rec.img);this.trim()
   }
   rec.img.onerror=()=>{rec.promise=null;no(Error('Không đọc được '+path))}
   resolveAsset(path).then(url=>{rec.img.src=url},no)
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
