import {node,anchor} from './social-ui.js?v=d716b2efc619f43c'

const glyphs=new Intl.Segmenter('vi',{granularity:'grapheme'})
const overlap=(a,b)=>a.left<b.right+7&&a.right>b.left-7&&a.top<b.bottom+5&&a.bottom>b.top-5

// Cùng điểm neo với nhãn tên. Dọn theo frame và hạn của từng câu, không cần ticker riêng.
export class SpeechClouds{
 entries=new Map()
 constructor(encounters){this.owner=encounters}
 remove(id){
  const item=this.entries.get(id)
  if(!item)return
  clearTimeout(item.timer)
  item.el.remove()
  this.entries.delete(id)
 }
 clear(){for(const id of this.entries.keys())this.remove(id)}
 allowed(f){
  const v=this.owner.view,a=v.roster.get(f.speaker)
  return a&&v.actor&&this.owner.contacts.get(a.id)?.ticket===f.ticket&&
   (f.meeting||dist(a.position,v.actor.position)<=20.00002)
 }
 prune(){
  for(const [id,{f}] of this.entries)if(!this.allowed(f))this.remove(id)
 }
 show(f){
  if(!this.allowed(f))return
  const id=f.speaker
  if(this.entries.get(id)?.f.messageId===f.messageId)return
  this.remove(id)
  const el=node(document.body,'div','ghCloud')
  el.translate=false;el.setAttribute('aria-label',f.name)
  const body=node(el,'div','ghWords',f.text)
  body.title=f.text
  const duration=5000+Math.min(3000,Array.from(glyphs.segment(f.text)).length*32)
  el.style.animationDuration=duration+'ms'
  const timer=setTimeout(()=>this.remove(id),duration)
  this.entries.set(id,{el,timer,f})
  this.place()
 }
 place(){
  if(!this.entries.size)return
  const owner=this.owner,v=owner.view,items=[],used=[]
  for(const el of [owner.chat?.panel,owner.menu,owner.banner,$('#hudTime'),$('#hudTop'),$('#miniMap'),$('.languagePicker'),$('#mpBar'),$('#captainTools'),$('#spiritVessel'),$('#walletInfo:not([inert])'),$('#hudIdentity'),$('#resident'),$('#zoom'),$('#clouds')]){
   if(el&&!el.hidden)used.push(el.getBoundingClientRect())
  }
  for(const [actor,label] of v.engine.nameplates.labels){
   if(!label.node.hidden)used.push(label.node.getBoundingClientRect())
  }
  for(const {el,f} of this.entries.values()){
   const a=v.roster.get(f.speaker)
   const head=a&&anchor(v,a)
   el.hidden=!head||head.y<51||head.x<0||head.x>innerWidth
   if(!el.hidden)items.push({el,...head,w:el.offsetWidth,h:el.offsetHeight})
  }
  items.sort((a,b)=>a.x-b.x)
  for(const [i,{el,x,y,w,h}] of items.entries()){
   const leftSide=i<items.length/2
   const bias=items.length===1 ? .5 : leftSide ? .87 : .13
   const left=clamp(x-w*bias,9,innerWidth-w-9)
   let bottom=y-17
   for(let j=0;j<6;j++){
    const hit=used.filter(r=>overlap(r,{left,right:left+w,top:bottom-h,bottom}))
    if(!hit.length)break
    bottom=Math.min(...hit.map(r=>r.top))-9
   }
   if(bottom-h<8){el.hidden=true;continue}
   const tail=clamp(x-left,20,w-20)
   el.style.transform='translate3d('+left+'px,'+(bottom-h)+'px,0)'
   el.style.setProperty('--tail',tail+'px')
   el.style.setProperty('--tip',clamp(x-left,2,w-2)+'px')
   el.style.setProperty('--drop',Math.max(10,y-bottom-3)+'px')
   used.push({left,right:left+w,top:bottom-h,bottom})
  }
 }
}
