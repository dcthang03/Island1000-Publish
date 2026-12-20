// This layer belongs to VillageRenderer. It has no canvas, renderer or ticker
// of its own. Sprite frames and all texture references die with the session.
export async function loadAtlas(path,signal){
 const response=await fetch(await resolveAsset(path+'.json'),{signal})
 if(!response.ok)throw Error('NPC atlas '+response.status)
 const data=await response.json()
 const image=new Image()
 image.src=await resolveAsset(path+'.webp')
 await image.decode()
 signal.throwIfAborted()
 if(image.width!==data.size[0]||image.height!==data.size[1])throw Error('NPC atlas dimensions')
 return {...data,image}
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
  this.occluders=foreground.map(o=>{
   const x=o.outline.map(p=>p[0]),y=o.outline.map(p=>p[1])
   return {...o,box:{l:Math.min(...x),r:Math.max(...x),t:Math.min(...y),b:Math.max(...y)}}
  })
  this.order=[]
  this.last=0
  const [w,h]=atlas.cell
  const cols=atlas.image.width/w
  const count=Object.values(atlas.clips).reduce((a,b)=>a+b,0)*atlas.directions.length
  for(let i=0;i<count;i++){
   this.frames.push({source:atlas.image,crop:[i%cols*w,Math.floor(i/cols)*h,w,h]})
  }
  if(renderer.gpu){
   this.layer=new PIXI.Container()
   this.texture=PIXI.Texture.from(atlas.image,true)
   for(const art of this.frames)art.texture=new PIXI.Texture({
    source:this.texture.source,frame:new PIXI.Rectangle(...art.crop)
   })
  }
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
   const frame=actor.frame,walking=actor.state==='Walk'
   actor.update(seconds)
   if(changed)continue
   const displayed=this.displayed.has(actor)
   if(!actor.visible){changed=displayed;continue}
   if(displayed)changed=walking||actor.state==='Walk'||frame!==actor.frame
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
  return {actor,art:this.frames[actor.frame],x:x-actor.anchor[0]*kx,y:y-actor.anchor[1]*ky,
   w:this.atlas.cell[0]*kx,h:this.atlas.cell[1]*ky,z:y}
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
 select(pt){
  const [x,y]=project(worldAt(pt))
  for(let i=this.order.length-1;i>=0;i--){
   const item=this.order[i]
   if(camera.scale*item.actor.visualScale<7)continue
   if(!this.opaque(item,x,y)||this.cover.some(o=>this.opaque(o,x,y)))continue
   if(item.masks.some(o=>polyDist([x,y],o.outline)<=0))continue
   this.inspect(item.actor)
   return true
  }
  return false
 }
 destroy(){
  this.control?.destroy()
  this.layer?.destroy({children:true})
  for(const art of this.frames)art.texture?.destroy()
  this.texture?.destroy(true)
  for(const o of this.occluders)if(o.packet)cacheSource.get(o.packet.art.source)?.destroy(true)
  this.displayed.clear()
  this.entities.length=this.order.length=this.frames.length=0
  invalidate()
 }
}
