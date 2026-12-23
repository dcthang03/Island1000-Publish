// Giữ hệ số đèn trên từng lớp, trộn màu và cường độ mà không nhân đôi texture.
let worldLight=null
const worldTint=()=>worldLight?.tint??hours[time][1]
const worldPower=()=>worldLight?.power??hours[time][2]
const cacheSource=new WeakMap(), frameCache=new Map()
function tex(art){
 const {source,crop}=art
 let t=cacheSource.get(source)
 if(!t||t.destroyed){
  t=PIXI.Texture.from(source,true)
  cacheSource.set(source,t)
  if(source instanceof Image)for(const item of images.values())if(item.img===source){item.texture=t;break}
  if(source===soil.source)t.source.style.addressMode='repeat'
 }
 if(!crop)return t
 const id=crop.join()
 if(!frameCache.has(id))frameCache.set(id,new PIXI.Texture({source:t.source,frame:new PIXI.Rectangle(...crop)}))
 return frameCache.get(id)
}
const botanicals=new Map()
function plant(kind){
 if(!botanicals.has(kind))botanicals.set(kind,resource(kind))
 return botanicals.get(kind)
}
function packet(art,p,k=1,depth=0,light=0){
 const [x,y]=project(p)
 return {art,x:x-art.ax*k,y:y-art.ay*k,w:art.w*k,h:art.h*k,z:y+depth,light}
}
function addPlants(ground,things,list){
 for(const o of list){
  const pic=plant(o.kind)
  if(pic.h>1.8){
   const k=o.k*pic.w*.105
   ground.push(packet(plant('shade'),plus(o.p,[.48,-.18],k),k))
  }
  things.push(packet(pic,o.p,o.k))
 }
}
function visible(item,b){
 return item.mesh||item.x+item.w>b.l&&item.x<b.r&&item.y+item.h>b.t&&item.y<b.b
}
class VillageRenderer {
 async init(){
  this.activeTextures=new Set()
  this.root=new PIXI.Container()
  this.slots=[]
  if(location.protocol!=='file:'){
   try{
    this.gpu=await PIXI.autoDetectRenderer({canvas:view,width:innerWidth,height:innerHeight,
     preference:'webgl',background:0x103d53,antialias:false,resolution:pixelScale,autoDensity:false})
   }catch(e){console.warn('Canvas 2D',e.message)}
  }
  if(!this.gpu)this.ctx=view.getContext('2d')
  this.resize()
 }
 resize(w=innerWidth,h=innerHeight){
  if(this.gpu)this.gpu.resize(w,h)
  else {view.width=w*pixelScale;view.height=h*pixelScale}
 }
 makeNode(item){
  const node=item.mesh?new PIXI.Mesh({geometry:item.mesh.geometry,texture:tex(soil)}):new PIXI.Sprite(tex(item.art))
  if(!item.mesh){
   node.position.set(item.x,item.y);node.width=item.w;node.height=item.h
   if(item.flipX){node.scale.x*=-1;node.x+=item.w}
   if(item.flipY){node.scale.y*=-1;node.y+=item.h}
  }
  node.tint=item.light?0xffffff:worldTint()
  node.alpha=item.light?item.light*worldPower():item.alpha||1
  if(item.house&&!item.light)item.node=node
  return node
 }
 // Keep the original layers, mesh geometry and sprites for every unchanged site.
 patchSites(){
  for(const slot of this.slots){
   const items=compose(),group=slot.group
   if(this.gpu){
    const old=new Map(slot.items.map((item,i)=>[item.stableKey||item,group.children[i]]))
    const keep=new Set(items.map(item=>item.stableKey||item))
    for(const [key,node] of old)if(!keep.has(key)){
     group.removeChild(node)
     node.destroy()
    }
    for(const [i,item] of items.entries()){
     const node=old.get(item.stableKey||item)
     if(!node)group.addChildAt(this.makeNode(item),i)
     else{
      if(group.children[i]!==node)group.setChildIndex(node,i)
      if(item.house&&!item.light)item.node=node
     }
    }
   }
   slot.items=items
   slot.houses=items.filter(item=>item.house&&!item.light)
   slot.houseMap=new Map(slot.houses.map(v=>[v.house,v]))
  }
 }
 rebuild(panels,hd){
  this.root.removeChildren()
  for(const slot of this.slots){
   // Destroy display objects, preserve source textures and shared mesh geometry.
   slot.group.mask=null
   for(const c of slot.group.removeChildren())c.destroy()
   slot.mask.destroy()
   slot.group.destroy()
  }
  this.slots=panels.map(p=>{
   const items=compose()
   const group=new PIXI.Container(),mask=new PIXI.Graphics()
   if(this.gpu){
    this.root.addChild(group,mask)
    group.mask=mask
    for(const item of items)group.addChild(this.makeNode(item))
   }
   const houses=items.filter(item=>item.house&&!item.light)
   return {items,mask,group,houses,houseMap:new Map(houses.map(v=>[v.house,v]))}
  })
 }
 draw(panels){
  this.activeTextures.clear()
  for(const [i,p] of panels.entries()){
   const {group,mask,items}=this.slots[i]
   updateHouseEffects(this.slots[i])
   const {x,y,w,h,ox,oy,scale}=p
   const bounds={l:(x-ox)/scale,t:(y-oy)/scale,r:(x+w-ox)/scale,b:(y+h-oy)/scale}
   const depth=npcSystem?.depthIndex(items,bounds)??items.length
   if(this.gpu){
    const box=[x,y,w,h].join(',')
    if(this.slots[i].box!==box){
     mask.clear().rect(x,y,w,h).fill(0xffffff)
     this.slots[i].box=box
    }
    group.position.set(ox,oy);group.scale.set(scale)
    const tint=worldTint(),power=worldPower(),slot=this.slots[i]
    const adjust=slot.tint!==tint||slot.power!==power
    slot.tint=tint;slot.power=power
    const nodes=group.children
    for(let j=0;j<items.length;j++){
     const item=items[j],node=nodes[j]
     if(adjust){
      if(item.light)node.alpha=item.light*power
      else node.tint=tint
     }
     node.visible=!!visible(item,bounds)
     if(item.flora)node.alpha=treeAlpha(item)
     if(node.visible)this.activeTextures.add(node.texture.source)
    }
    npcSystem?.draw(bounds,group,depth)
   }else{
    const ctx=this.ctx
    ctx.save();ctx.scale(pixelScale,pixelScale);ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
    ctx.fillStyle='#103d53';ctx.fillRect(x,y,w,h);ctx.translate(ox,oy);ctx.scale(scale,scale)
    const light=[]
    for(let j=0;j<items.length;j++){
     if(depth instanceof Map&&depth.has(j)){ctx.globalAlpha=1;npcSystem.draw(bounds,null,j)}
     const item=items[j]
     if(!visible(item,bounds))continue
     if(item.mesh){drawRibbon(ctx,item.mesh);continue}
     if(item.light){light.push(item);continue}
     this.activeTextures.add(item.art.source)
     if(item.flipX||item.flipY){
      ctx.save()
      ctx.translate(item.x+(item.flipX?item.w:0),item.y+(item.flipY?item.h:0))
      ctx.scale(item.flipX?-1:1,item.flipY?-1:1)
      ctx.drawImage(item.art.source,0,0,item.w,item.h)
      ctx.restore()
      continue
     }
     ctx.globalAlpha=item.flora?treeAlpha(item):1
     if(item.house)paintHouseEffect(ctx,item,scale)
     ctx.drawImage(item.art.source,...(item.art.crop||[0,0,item.art.source.width,item.art.source.height]),item.x,item.y,item.w,item.h)
     if(item.house)ctx.filter='none'
    }
    ctx.globalAlpha=1
    if(depth instanceof Map&&depth.has(items.length))npcSystem.draw(bounds,null,items.length)
    if(worldTint()!==0xffffff||worldPower()){
     ctx.globalCompositeOperation='multiply'
     ctx.fillStyle='#'+worldTint().toString(16)
     ctx.fillRect(bounds.l,bounds.t,w/scale,h/scale)
     ctx.globalCompositeOperation='source-over'
     for(const t of light){ctx.globalAlpha=t.light*worldPower();ctx.drawImage(t.art.source,t.x,t.y,t.w,t.h)}
    }
    ctx.restore()
   }
  }
  if(this.gpu){
   // Keep static slot indices unchanged for patchSites and the next frame.
   try{this.gpu.render(this.root)}
   finally{npcSystem?.detach()}
  }
 }
 stats(){
  return {renderer:this.gpu?.constructor.name||'Canvas2D',sources:this.activeTextures.size,
   rgba:[...this.activeTextures].reduce((n,t)=>n+4*t.width*t.height,0)}
 }
}
