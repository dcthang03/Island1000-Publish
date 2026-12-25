import {worldSpirit} from './spirit/ai.js?v=68f67534cab0824d'
// Use the same world-space silhouettes as house picking.
function covers(house,x,y){
 const u=(x-house.x)/house.w,v=(y-house.y)/house.h
 if(u<0||u>=1||v<0||v>=1)return false
 const mask=houseMask(house.art.source)
 return mask?.alpha[Math.floor(v*mask.h)*mask.w+Math.floor(u*mask.w)]
}

export class CharacterNameplates{
 labels=new Map()
 anchors=new Map()
 constructor(frames){this.frames=frames}
 // Each bearing has a different projected height and lean. Measure once per
 // cycle, excluding transparent padding. The current stride phase never enters
 // the projection, so a moving head cannot make the text bounce.
 anchor(actor){
  const handle=actor.actionArt??actor.carPack?.clips.get(actor.state.toLowerCase())
  const count=handle?.clip.frameCount??actor.atlas.clips[actor.state]
  const first=(handle?0:actor.offsets[actor.state])+actor.direction*count
  const key=(handle?.clip.checksum??actor.appearanceId)+':'+first
  const frames=handle?.frames??actor.bank?.frames??this.frames
  if(this.anchors.has(key))return this.anchors.get(key)
  let high=frames[first]
  for(let i=1;i<count;i++){
   const frame=frames[first+i]
   if(frame.anchor[1]>high.anchor[1])high=frame
  }
  const edge=this.headSamples(high)[0]?.[1]??0
  const top=high.anchor[1]-edge*high.crop[3]
  let center=0
  for(let i=0;i<4;i++){
   const art=frames[first+Math.floor(i*count/4)]
   const crown=this.headSamples(art).filter(([,v])=>v<.10)
   if(crown.length)center+=(crown.reduce((n,[u])=>n+u,0)/crown.length*art.crop[2]-art.anchor[0])/4
  }
  const anchor={center,top}
  if(this.anchors.size>=512)this.anchors.delete(this.anchors.keys().next().value)
  this.anchors.set(key,anchor)
  return anchor
 }
 headSamples(art){
  if(art.head)return art.head
  const cols=32,rows=20
  this.probe??=board(cols,rows).getContext('2d',{willReadFrequently:true})
  const [x,y,w,h]=art.crop
  this.probe.clearRect(0,0,cols,rows)
  this.probe.drawImage(art.source,x,y,w,h/5,0,0,cols,rows)
  const pixels=this.probe.getImageData(0,0,cols,rows).data
  const head=[]
  for(let i=0;i<cols*rows;i++){
   if(pixels[i*4+3]>127)head.push([(i%cols+.5)/cols,(Math.floor(i/cols)+.5)/(5*rows)])
  }
  art.head=head
  return head
 }
 headVisible(item,cover){
  const houses=cover.filter(o=>o.house&&o.z>item.z&&o.x<item.x+item.w&&o.x+o.w>item.x&&
   o.y<item.y+item.h/5&&o.y+o.h>item.y)
  if(!houses.length&&!item.masks.length)return true
  return this.headSamples(item.art).some(([u,v])=>{
   const x=item.x+item.w*u,y=item.y+item.h*v
   return !item.masks.some(m=>polyDist([x,y],m.outline)<=0)&&!houses.some(o=>covers(o,x,y))
  })
 }
 update(item,bounds,cover){
  const a=item.actor
  if(!a.displayName||!a.nameplateVisible||!visible(item,bounds)||!this.headVisible(item,cover))return
  let label=this.labels.get(a)
  if(!label){
   const node=document.createElement('span')
   node.className='characterNameplate'
   node.dataset.characterId=a.id
   $('#stage').append(node)
   label={node}
   this.labels.set(a,label)
  }
  const {node}=label
  label.shown=true
  node.style.opacity=String(a.carAlpha??1)
  node.dataset.characterId=a.assetId??a.characterId??a.appearanceId
  node.dataset.instanceId=a.instanceId??a.id
  if(node.hidden)node.hidden=false
  if(node.firstChild?.nodeValue!==a.displayName){
   node.textContent=a.displayName;label.mini=label.aiValue=label.aiSize=null
  }
  if(label.color!==a.nameplateColor){
   label.color=a.nameplateColor
   node.style.color=label.color||''
  }
  const {center,top}=this.anchor(a)
  const [pivot,ground]=screen(a.renderPosition||a.position)
  let x=pivot+center*a.scale[0]*camera.scale
  let y=ground-top*a.scale[1]*camera.scale-a.nameplateOffset
  if(this.placed){
   const half=7+a.displayName.length*4
   if(x>=0&&x<=mapViewport.w)x=clamp(x,half+3,mapViewport.w-half-3)
   const me=a===this.primary
   if(label.me!==me){label.me=me;node.classList.toggle('mine',me)}
   for(let j=0;j<3;j++){
    if(!this.placed.some(p=>Math.abs(p.x-x)<p.half+half&&Math.abs(p.y-y)<20))break
    if(j===2){label.shown=false;return}
    y-=21
   }
   this.placed.push({x,y,half})
  }
  if(a.npcId||label.mini)worldSpirit(label,a,this.primary,camera.scale)
  if(label.x!==x||label.y!==y){
   label.x=x;label.y=y
   node.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-100%)'
  }
 }
 draw(order,bounds,cover,primary){
  this.primary=primary
  this.placed=[]
  const first=order.find(p=>p.actor===primary)
  if(first)this.update(first,bounds,first.cover||cover)
  for(const item of order)if(item!==first)this.update(item,bounds,item.cover||renderer.slots[0].houses)
  for(const label of this.labels.values()){
   if(!label.shown&&!label.node.hidden)label.node.hidden=true
   label.shown=false
  }
 }
 destroy(){
  for(const label of this.labels.values())label.node.remove()
  this.labels.clear()
  this.anchors.clear()
 }
}
