import {facing} from './lod.js?v=ee83cedb73aa3aec'
import {clipOffsets} from './character.js?v=013605594ba1a8c5'
import {CharacterNameplates} from './nameplates.js?v=048977d1b306bfd9'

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
function validateResident(data,id){
 const p=data.motion
 if(data.appearanceId!==id||p?.characterId!==id||data.source!==256||data.fps!==12||
    data.directions?.join(' ')!=='N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'||
    data.angles?.length!==16||data.angles.some((a,i)=>a!==i*22.5)||
    data.anchor?.join()!=='128,220'||data.orthoScale!==2.04||
    Object.keys(data.clips).join()!=='Idle,Walk,Run'||data.clips.Idle!==24||data.clips.Walk!==16||data.clips.Run!==16||
    p.walkStride!==data.stride||p.runStride!==data.runStride||p.runSpeed<=p.walkSpeed||
    ![data.modelHeight,data.stride,data.runStride,p.walkSpeed,p.runSpeed,p.visualScale,p.walkAccelerationDuration,
     p.walkDecelerationDuration,p.accelerationDuration,p.decelerationDuration,p.startWalkSteps,p.stopWalkSteps,p.shortWalkSteps,
     p.minimumRunDistance,p.shortPathMaxDistance,p.minRunCycles,p.rules.minimumStepFraction].every(v=>Number.isFinite(v)&&v>0)||
    [p.walkLeftFootContact,p.walkRightFootContact,p.runLeftFootContact,p.runRightFootContact].join()!=='0,8,0,8'||
    [p.walkToRunTransitionFrames,p.runToWalkTransitionFrames].some(m=>JSON.stringify(m)!=='[[0,0],[8,8]]'))
  throw Error('Invalid resident profile')
 const next={Idle:0,Walk:0,Run:0}
 for(const {image,clip,size,first,frames} of data.pages){
  if(!Object.hasOwn(next,clip)||!/^([a-z0-9_-]+)\.webp$/.test(image)||first!==next[clip]||
    size.length!==2||!size.every(v=>Number.isInteger(v)&&v>0&&v<=4096)||!frames.length)throw Error('Invalid page')
  for(const rect of frames){
   const [x,y,w,h,ax,ay]=rect
   if(rect.length!==6||!rect.every(Number.isInteger)||x<0||y<0||w<1||h<1||
     x+w>size[0]||y+h>size[1]||ax<0||ax>w||ay<0||ay>256)throw Error('Invalid frame')
  }
  next[clip]+=frames.length
 }
 for(const key of Object.keys(next))if(next[key]!==16*data.clips[key])throw Error('Missing frames')
}
export async function loadAtlas(path,signal,idleOnly=false,residentId){
 const response=await fetch(await resolveAsset(path+'.json'),{signal})
 if(!response.ok)throw Error('NPC atlas '+response.status)
 const data=await response.json()
 if(data.clips.Run&&!(data.runStride>0))throw Error('Missing Run stride')
 if(residentId)validateResident(data,residentId)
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

export function cutout(outline){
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

// Retain only Captain's idle page for offline revocation. Page resources
// are owned by this bank, never by the map or the shared shadow layer.
export class FrameBank{
 frames=[]
 pages=new Map()
 constructor(atlas){
  this.atlas=atlas
  try{
   for(const page of atlas.pages)if(page.source)this.install(page)
  }catch(error){this.release();throw error}
 }
 get ready(){return this.pages.size===this.atlas.pages.length}
 install(page){
  if(this.pages.has(page))return
  const {source,start}=page
  const texture=renderer.gpu?PIXI.Texture.from(source,true):null
  this.pages.set(page,texture)
  if(texture)renderer.gpu.texture.initSource(texture.source)
  for(const [i,[x,y,w,h,ax,ay]] of page.frames.entries()){
   const art={source,crop:[x,y,w,h],anchor:[ax,ay]}
   if(texture)art.texture=new PIXI.Texture({source:texture.source,frame:new PIXI.Rectangle(x,y,w,h)})
   this.frames[start+i]=art
  }
 }
 prepare(){
  if(this.ready)return Promise.resolve()
  if(this.pending)return this.pending
  const task=this.task=new AbortController()
  const pages=this.atlas.pages.filter(p=>!this.pages.has(p))
  this.pending=Promise.all(pages.map(async p=>{
   const copy={...p,source:null}
   await decodePage(copy,task.signal)
   return copy.source
  })).then(images=>{
   task.signal.throwIfAborted()
   pages.forEach((p,i)=>{p.source=images[i];this.install(p)})
  }).catch(error=>{
   if(this.task===task)this.release(true)
   throw error
  }).finally(()=>{if(this.task===task)this.pending=this.task=null})
  return this.pending
 }
 release(keepIdle=false){
  this.task?.abort()
  this.pending=this.task=null
  for(const [page,texture] of this.pages){
   if(keepIdle&&(!page.clip||page.clip==='Idle'))continue
   for(let j=page.start;j<page.start+page.frames.length;j++){
    this.frames[j]?.texture?.destroy()
    delete this.frames[j]
   }
   if(texture){
    renderer.activeTextures.delete(texture.source)
    texture.destroy(true)
   }
   renderer.activeTextures.delete(page.source)
   page.source=null
   this.pages.delete(page)
  }
  if(!keepIdle)this.frames.length=0
 }
}

export class CharacterEngine{
 constructor(atlas,entities,foreground,inspect){
  this.bank=this.homeBank=new FrameBank(atlas)
  this.entities=entities
  this.inspect=inspect
  this.nameplates=new CharacterNameplates(this.frames)
  this.occluders=foreground.map(o=>{
   const x=o.outline.map(p=>p[0]),y=o.outline.map(p=>p[1])
   return {...o,box:{l:Math.min(...x),r:Math.max(...x),t:Math.min(...y),b:Math.max(...y)}}
  })
  this.order=[]
  this.last=0
  if(renderer.gpu)this.layer=new PIXI.Container()
 }
 get frames(){return this.bank.frames}
 get atlas(){return this.bank.atlas}
 get movementReady(){return this.bank.ready}
 get preparing(){return this.bank.pending}
 prepareMovement(){return this.bank.prepare()}
 switchActor(actor){
  const next=actor.atlas===this.homeBank.atlas?this.homeBank:new FrameBank(actor.atlas)
  const previous=this.bank
  this.layer?.removeChildren().forEach(sprite=>sprite.destroy())
  this.nameplates.destroy()
  this.bank=next
  this.entities[0]=actor
  this.nameplates=new CharacterNameplates(this.frames)
  this.displayed.clear()
  this.order.length=0
  this.cover=[]
  if(previous!==next)previous.release(previous===this.homeBank)
  this.last=0
  invalidate()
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
  for(const actor of this.entities)if(actor.appearanceId==='NPC_001')actor.setVisualScale(value)
  invalidate()
 }
 packet(actor,art){
  const frames=(actor.bank||this.bank).frames
  const count=actor.atlas.clips[actor.state]
  const direction=facing(actor.direction,actor.atlas.directions.length,actor.renderLOD??16)
  const index=actor.frame+(direction-actor.direction)*count
  art??=frames[index]??frames[actor.frame]
  const [kx,ky]=actor.scale
  const [x,y]=project(actor.renderPosition||actor.position)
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
   item.shadow=packet(plant('shade'),plus(actor.renderPosition||actor.position,[.1,-.06],s),.14*s)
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
    node.tint=worldTint()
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
   if(!this.opaque(item,x,y)||(item.cover||this.cover).some(o=>this.opaque(o,x,y)))continue
   if(item.masks.some(o=>polyDist([x,y],o.outline)<=0))continue
   return item.actor
  }
  return null
 }
 destroy(){
  this.control?.destroy()
  this.nameplates.destroy()
  this.layer?.destroy({children:true})
  if(this.bank!==this.homeBank)this.bank.release()
  this.homeBank.release()
  for(const o of this.occluders)if(o.packet)cacheSource.get(o.packet.art.source)?.destroy(true)
  this.displayed.clear()
  this.entities.length=this.order.length=0
  invalidate()
 }
}
