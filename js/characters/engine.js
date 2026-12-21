import {clipOffsets} from './character.js?v=de267b99f98f0a0e'
import {CharacterNameplates} from './nameplates.js?v=0511ebb492ea6ebf'

// This layer belongs to VillageRenderer. It has no canvas, renderer or ticker
// of its own. Sprite frames and all texture references die with the session.
async function decodePage(page,signal){
 if(page.source)return
 const image=await globalThis.DiaryAssets.image(page.path,signal,page.size)
 signal.throwIfAborted()
 if(image.width!==page.size[0]||image.height!==page.size[1])throw Error('NPC atlas dimensions')
 page.source=image
}
function legacyGrid(data){
 const [w,h]=data.cell,cols=data.size[0]/w
 const count=Object.values(data.clips).reduce((a,b)=>a+b,0)*data.directions.length
 const frames=Array.from({length:count},(_,i)=>[i%cols*w,Math.floor(i/cols)*h,w,h,...data.anchor])
 return [{image:data.image,size:data.size,first:0,frames}]
}
export async function loadAtlas(path,signal,idleOnly=false){
 const response=await fetch(await resolveAsset(path+'.json'),{signal})
 if(!response.ok)throw Error('NPC atlas '+response.status)
 const data=await response.json()
 if(data.clips.Run&&!(data.runStride>0))throw Error('Missing Run stride')
 const offsets=clipOffsets(data)
 const pages=data.pages||legacyGrid(data)
 const folder=path.slice(0,path.lastIndexOf('/')+1)
 for(const page of pages){
  page.path=folder+page.image
  page.start=(page.clip?offsets[page.clip]:0)+page.first
 }
 const initial=pages.filter(p=>!idleOnly||!p.clip||p.clip==='Idle')
 await Promise.all(initial.map(p=>decodePage(p,signal)))
 return {...data,pages,offsets}
}

function cutout(outline){
 const k=portArt[0].width*4/quayBox.width
 const x=outline.map(p=>p[0]),y=outline.map(p=>p[1])
 const l=Math.min(...x),t=Math.min(...y)
 const canvas=board((Math.max(...x)-l)*k,(Math.max(...y)-t)*k)
 const ctx=canvas.getContext('2d')
 ctx.scale(k,k);ctx.translate(-l,-t)
 ctx.beginPath()
 for(const p of outline)ctx.lineTo(...p)
 ctx.clip()
 ctx.drawImage(portArt[0],quayBox.x/4,quayBox.y/4,quayBox.width/4,quayBox.height/4)
 return {art:{source:canvas},x:l,y:t,w:canvas.width/k,h:canvas.height/k}
}

export class CharacterEngine{
 constructor(atlas,entities,foreground,inspect){
  this.atlas=atlas
  this.entities=entities
  this.inspect=inspect
  this.frames=[]
  this.nameplates=new CharacterNameplates(this.frames)
  this.textures=[]
  this.loading=new AbortController()
  this.occluders=foreground.map(o=>{
   const x=o.outline.map(p=>p[0]),y=o.outline.map(p=>p[1])
   return {...o,box:{l:Math.min(...x),r:Math.max(...x),t:Math.min(...y),b:Math.max(...y)}}
  })
  this.order=[]
  this.last=0
  if(renderer.gpu)this.layer=new PIXI.Container()
  this.movementReady=atlas.pages.every(p=>p.source)
  try{
   for(const page of atlas.pages)if(page.source)this.installPage(page)
  }catch(error){
   this.destroy()
   throw error
  }
 }
 installPage(page){
  const {source,start}=page
  if(this.frames[start])return
  let texture
  if(this.layer){
   texture=PIXI.Texture.from(source,true)
   this.textures.push(texture)
   // Upload before enabling movement, outside the input and animation paths.
   renderer.gpu.texture.initSource(texture.source)
  }
  for(const [i,[x,y,w,h,ax,ay]] of page.frames.entries()){
   const art={source,crop:[x,y,w,h],anchor:[ax,ay]}
   if(texture)art.texture=new PIXI.Texture({source:texture.source,frame:new PIXI.Rectangle(x,y,w,h)})
   this.frames[start+i]=art
  }
 }
 prepareMovement(){
  if(this.movementReady)return Promise.resolve()
  if(!this.preparing){
   const {signal}=this.loading
   const pending=this.atlas.pages.filter(p=>!this.frames[p.start])
   this.preparing=Promise.all(pending.map(page=>decodePage(page,signal))).then(()=>{
    signal.throwIfAborted()
    for(const page of pending)this.installPage(page)
    this.movementReady=true
   }).finally(()=>{this.preparing=null})
  }
  return this.preparing
 }
 advance(ms){
  if(document.hidden){this.last=0;return}
  // A still scene normally only draws the guide. Wake Pixi only on a
  // visible animation change or a movement sample, at most 60 times/s.
  if(this.last&&ms<this.next-.25)return
  const seconds=this.last?(ms-this.last)/1000:0
  const step=1000/60
  this.next=this.last?Math.max(this.next+step,ms+step*.5):ms+step
  this.last=ms
  this.control?.sync()
  let changed=false
  for(const actor of this.entities){
   const frame=actor.frame,moving=actor.state!=='Idle'
   actor.update(seconds)
   if(changed)continue
   const displayed=this.displayed.has(actor)
   if(!actor.visible){changed=displayed;continue}
   if(displayed)changed=moving||actor.state!=='Idle'||frame!==actor.frame
   else if(this.bounds)changed=visible(this.packet(actor),this.bounds)
  }
  this.control?.update(seconds)
  if(changed)invalidate()
 }
 displayed=new Set()
 setVisualScale(value){
  for(const actor of this.entities)actor.setVisualScale(value)
  invalidate()
 }
 packet(actor){
  const [kx,ky]=actor.scale
  const [x,y]=project(actor.position)
  const art=this.frames[actor.frame]
  return {actor,art,x:x-art.anchor[0]*kx,y:y-art.anchor[1]*ky,
   w:art.crop[2]*kx,h:art.crop[3]*ky,z:y}
 }
 depthIndex(items,bounds){
  // The controlled actor uses the same back-to-front list as the island.
  // Ignore the baked quay here. Its local silhouettes are handled below.
  this.cover=[]
  const actor=this.entities[0]
  if(!actor?.visible)return items.length
  const body=this.packet(actor)
  if(!visible(body,bounds))return items.length
  const box={l:body.x,r:body.x+body.w,t:body.y,b:body.y+body.h}
  let index=items.length
  for(let i=index-1;i>=items.depthStart&&items[i].z>body.z;i--){
   const item=items[i]
   if(item.art.source===portArt[0]||item.art.source===portArt[1]||!visible(item,box))continue
   if(!item.light)this.cover.push(item)
   index=i
  }
  return index
 }
 draw(bounds,group,depth){
  const {order,layer}=this
  order.length=0
  this.bounds=bounds
  this.displayed.clear()
  for(const actor of this.entities){
   if(!actor.visible)continue
   const item=this.packet(actor)
   const s=actor.visualScale
   item.shadow=packet(plant('shade'),plus(actor.position,[.1,-.06],s),.14*s)
   if(!visible(item,bounds)&&!visible(item.shadow,bounds))continue
   this.displayed.add(actor)
   item.masks=this.occluders.filter(o=>(visible(item,o.box)||visible(item.shadow,o.box))&&o.behind(actor))
   order.push(item)
  }
  this.nameplates.draw(order,bounds,this.cover,this.entities[0])
  // A single pose can be behind both a building and a stack of crates.
  if(!order.length)return
  if(layer)group.addChildAt(layer,depth)
  order.sort((a,b)=>a.z-b.z)
  let index=0
  const paint=item=>{
   const {art,x,y,w,h}=item
   if(layer){
    const texture=art.texture||tex(art)
    const node=layer.children[index]||layer.addChild(new PIXI.Sprite(texture))
    node.visible=true
    node.texture=texture
    node.position.set(x,y);node.width=w;node.height=h
    node.tint=hours[time][1]
    renderer.activeTextures.add(texture.source)
    index++
   }else{
    const src=art.source
    renderer.ctx.drawImage(src,...(art.crop||[0,0,src.width,src.height]),x,y,w,h)
    renderer.activeTextures.add(src)
   }
  }
  for(const item of order){
   paint(item.shadow)
   paint(item)
   for(const o of item.masks)paint(o.packet??=cutout(o.outline))
  }
  if(layer)for(;index<layer.children.length;index++)layer.children[index].visible=false
 }
 opaque(item,x,y){
  const u=(x-item.x)/item.w,v=(y-item.y)/item.h
  if(u<0||u>=1||v<0||v>=1)return false
  const {source,crop}=item.art
  const [sx,sy,w,h]=crop||[0,0,source.width,source.height]
  this.pixel??=board(1,1).getContext('2d',{willReadFrequently:true})
  this.pixel.clearRect(0,0,1,1)
  this.pixel.drawImage(source,sx+Math.floor(u*w),sy+Math.floor(v*h),1,1,0,0,1,1)
  return this.pixel.getImageData(0,0,1,1).data[3]>=40
 }
 actorAt(pt){
  const [x,y]=project(worldAt(pt))
  for(let i=this.order.length-1;i>=0;i--){
   const item=this.order[i]
   if(!this.opaque(item,x,y)||this.cover.some(o=>this.opaque(o,x,y)))continue
   if(item.masks.some(o=>polyDist([x,y],o.outline)<=0))continue
   return item.actor
  }
  return null
 }
 destroy(){
  this.loading.abort()
  this.control?.destroy()
  this.nameplates.destroy()
  this.layer?.destroy({children:true})
  for(const art of this.frames)art?.texture?.destroy()
  for(const texture of this.textures){
   renderer.activeTextures.delete(texture.source)
   texture.destroy(true)
  }
  for(const page of this.atlas.pages){
   renderer.activeTextures.delete(page.source)
   page.source=null
  }
  for(const o of this.occluders)if(o.packet)cacheSource.get(o.packet.art.source)?.destroy(true)
  this.displayed.clear()
  this.entities.length=this.order.length=this.frames.length=this.textures.length=0
  invalidate()
 }
}
