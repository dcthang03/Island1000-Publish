import {SmartTargets} from './targets.js?v=fd62f823e0398c41'
import {characterOutline,paintOutline} from './outline.js?v=3f9c56f4f53997d2'
import {CharacterEngine,FrameBank,cutout} from '../engine.js?v=0328b6efe46da226'

// Insert pooled sprites in reverse order. Restore static group indices after rendering.
export class CrowdRenderer extends CharacterEngine{
 banks=new Map()
 layers=[]
 targets=new SmartTargets(this)
 constructor(captain,sheets,foreground,inspect){
  super(captain,[],foreground,inspect)
  this.banks.set('NPC_001',this.homeBank)
  for(const sheet of sheets)this.banks.set(sheet.appearanceId,new FrameBank(sheet))
 }
 bind(a){a.bank=this.banks.get(a.appearanceId)}
 resources(){
  const banks=[...this.banks.values()],pages=banks.flatMap(b=>[...b.pages.keys()])
  return {banks:banks.length,pages:pages.length,rgba:pages.reduce((sum,p)=>sum+p.size[0]*p.size[1]*4,0),
   textures:new Set(banks.flatMap(b=>[...b.pages.values()].map(t=>t?.source).filter(Boolean))).size,
   labels:this.nameplates.labels.size,layers:this.layers.length,anchors:this.nameplates.anchors.size}
 }
 advance(ms){
  if(document.hidden){this.last=0;return}
  if(this.last&&ms<this.stall)return
  if(this.rate){
   if(this.last&&ms<this.next-.25)return
   const step=1000/this.rate
   this.next=this.last?Math.max(this.next+step,ms+step*.5):ms+step
  }
  const dt=this.last?(ms-this.last)/1000:0
  this.last=ms
  this.control?.update(dt)
 }
 depthIndex(items,bounds){
  this.displayed.clear()
  this.order.length=0
  this.slots=new Map()
  const front=[],houses=[]
  for(let i=items.depthStart;i<items.length;i++){
   const p=items[i]
   if(p.house&&!p.light&&visible(p,bounds))houses.push(p)
   if(p.art.source!==portArt[0]&&p.art.source!==portArt[1]&&visible(p,bounds))front.push([p,i])
  }
  for(const a of this.entities){
   if(!a.visible||a.houseAlpha===0)continue
   let body=this.packet(a)
   const s=a.visualScale
   body.shadow=packet(plant('shade'),plus(a.renderPosition||a.position,[.1,-.06],s),.14*s)
   if(!visible(body,bounds)&&!visible(body.shadow,bounds))continue
   // Khi camera quay lại, lấy thời gian hiện tại trước cả lần vẽ đầu tiên.
   if(a.action)this.control.actions.tick(a)
   const art=this.car?.frame(a)
   if(art)body={...this.packet(a,art),shadow:body.shadow}
   this.displayed.add(a)
   body.masks=this.occluders.filter(o=>(visible(body,o.box)||visible(body.shadow,o.box))&&o.behind(a))
   body.cover=[]
   const box={l:body.x,r:body.x+body.w,t:body.y,b:body.y+body.h}
   // A projecting wing can extend the house depth past its recessed
   // entrance. On a front-facing doorstep use the actual private walk.
   for(const {house,z} of houses){
    if(body.z>=z)continue
    const [door,gate]=house.road.segments[0].path
    if(house.road.segments[0].kind==='private'&&project(gate)[1]>project(door)[1]&&
      lineDistance(a.renderPosition||a.position,door,gate)<.83){
     body.z=z+.002+Math.max(0,body.z-project(door)[1])*.0001
    }
   }
   body.depth=items.length
   for(const [p,i] of front)if(p.z>body.z){
    if(body.depth===items.length)body.depth=i
    if(!p.light&&visible(p,box))body.cover.push(p)
   }
   this.order.push(body)
  }
  this.car?.retain(this.displayed)
  this.order.sort((a,b)=>a.z-b.z||a.actor.rank-b.actor.rank)
  for(const body of this.order){
   if(!this.slots.has(body.depth))this.slots.set(body.depth,[])
   this.slots.get(body.depth).push(body)
  }
  this.nameplates.draw(this.order,bounds,[],this.control?.actor)
  this.control?.encounters?.place()
  this.outlined=this.targets.selected()
  return this.slots
 }
 draw(bounds,group,index){
  const sets=group?[...this.slots].reverse():[[index,this.slots.get(index)]]
  let n=0
  for(const [depth,bodies] of sets){
   let layer,j=0
   if(group){
    layer=this.layers[n++]??=new PIXI.Container()
    group.addChildAt(layer,depth)
   }
   const paint=(item,alpha=1,outline=false)=>{
    const {art,x,y,w,h}=item
    if(layer){
     const t=art.texture||tex(art)
     const node=layer.children[j++]||layer.addChild(new PIXI.Sprite(t))
     node.alpha=alpha;node.visible=true;node.texture=t;node.position.set(x,y);node.width=w;node.height=h
     if(outline){
      this.glow??=characterOutline()
      if(node.filters?.[0]!==this.glow)node.filters=[this.glow]
     }else if(node.filters?.length)node.filters=null
     node.tint=worldTint();renderer.activeTextures.add(t.source)
    }else{
     const src=art.source
     const before=renderer.ctx.globalAlpha
     renderer.ctx.globalAlpha=before*alpha
     if(outline)paintOutline(renderer.ctx,item,this.buffer??=board(1,1),camera.scale)
     renderer.ctx.drawImage(src,...(art.crop||[0,0,src.width,src.height]),x,y,w,h)
     renderer.ctx.globalAlpha=before
     renderer.activeTextures.add(src)
    }
   }
   for(const b of bodies){
    const alpha=(b.actor.carAlpha??1)*(b.actor.houseAlpha??1)
    paint(b.shadow,alpha);paint(b,alpha,b.actor===this.outlined)
    for(const o of b.masks)paint(o.packet??=cutout(o.outline))
   }
   if(layer)for(;j<layer.children.length;j++)layer.children[j].visible=false
  }
 }
 detach(){for(const layer of this.layers)if(layer.parent)layer.removeFromParent()}
 resetViews(){
  this.targets.clear()
  this.outlined=null
  this.nameplates.destroy()
  for(const l of this.layers)l.destroy({children:true})
  this.layers.length=this.order.length=0
  this.slots?.clear();this.displayed.clear()
 }
 destroy(){
  this.resetViews()
  for(const b of this.banks.values())if(b!==this.homeBank)b.release()
  this.glow?.destroy();this.buffer=null
  this.banks.clear();super.destroy()
 }
}
