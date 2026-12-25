import {mountVessel,worldTexture} from './vessel.js?v=f95260bc8907cc15'
import {watchSpirit} from './ai-live.js?v=a0ea1b0327eb1cdb'

let current
const value=row=>row?.pct==null?(row?.status==='Unlimited'?'∞':'—'):Number(row.pct.toFixed(1))+'%'
const caption=row=>row?.status==='Not Configured'?'Not Configured':value(row)
const level=row=>row?.status==='Unlimited'?1:(row?.pct??0)/100
function glass(host,signal,tint){
 const el=document.createElement('section')
 el.innerHTML='<span></span><div tabindex="0" role="img"></div><b></b><small></small>'
 const [name,body,pct,state]=el.children
 host.append(el)
 let render,row
 body.addEventListener('pointerenter',()=>render?.hover(true),{signal})
 body.addEventListener('pointerleave',()=>render?.hover(false),{signal})
 const show=()=>{
  const status=row?.status??'Connecting'
  pct.textContent=value(row)
  state.textContent=['Active','Unlimited'].includes(status)?'':status
  el.style.setProperty('--fill',level(row)*100+'%')
  el.style.setProperty('--ink',tint)
  render?.style({reservoirIncreaseMs:430,reservoirDecreaseMs:680},tint)
  render?.level(level(row))
  body.setAttribute('aria-label',name.textContent+' · '+pct.textContent+' · '+status)
 }
 mountVessel(body,signal,{spiritLevel:0,tint}).then(v=>{
  if(!v||signal.aborted)return
  render=v;show()
 }).catch(()=>{body.className='aiFallback'})
 return {el,update(data,title,color){
  row=data;name.textContent=title
  if(color)tint=color
  show()
 }}
}
export function aiSpirit(session){
 const {signal}=session.life
 const stage=document.querySelector('#stage')
 void worldTexture(signal).then(src=>{
  if(src&&!signal.aborted)stage?.style.setProperty('--mini-glass','url("'+src+'")')
 }).catch(()=>{})
 const hud=document.createElement('aside')
 hud.id='aiSpirit';hud.translate=false;hud.hidden=true
 const personal=glass(hud,signal,'#ffcf28'),npc=glass(hud,signal,'#26e7ff')
 const refill=document.createElement('button')
 refill.type='button';refill.textContent='Refill';refill.disabled=true;refill.title='Coming Soon'
 personal.el.append(refill)
 const tip=document.createElement('div');tip.className='aiHint';tip.role='tooltip'
 personal.el.append(tip)
 const note=document.createElement('em');hud.append(note)
 document.body.append(hud)
 let data,focus,active=false
 function draw(){
  hud.hidden=!active
  const a=data?.personal,n=data?.npcs[focus]
  personal.update(a,'Personal')
  refill.hidden=data?.visual.refill===false
  tip.textContent=['Personal Spirit',a?.available==null?'—':a.available.toLocaleString('vi-VN')+' tokens khả dụng',
   a?.status,a?.refilled?'Nạp gần nhất · '+new Date(a.refilled).toLocaleString('vi-VN'):'',!refill.hidden?'Refill · Coming Soon':''].filter(Boolean).join('\n')
  npc.el.hidden=!n
  if(n)npc.update(n,n.name,data.visual.color)
 }
 const state=current={data:null,stale:true,focus(id){focus=id;draw()}}
 signal.addEventListener('abort',()=>{if(current===state){current=null;stage?.style.removeProperty('--mini-glass')}hud.remove()},{once:true})
 draw()
 if(islandData.client?.channel)watchSpirit(islandData.client,signal,next=>{
  if(next.personal.id!==session.member)return
  data=state.data=next;draw()
 },s=>{
  state.stale=s!=='Live'
  hud.classList.toggle('stale',state.stale)
  note.textContent=state.stale?s:''
 })
 return enabled=>{if(enabled!==active){active=enabled;draw()}}
}
export function focusSpirit(id){current?.focus(id)}

// Nameplates already have viewport culling, occlusion and interpolation. The absolute child
// borrows their transform and never changes offsetWidth, picking, Pixi textures or collision.
export function worldSpirit(label,actor,primary,scale){
 const n=current?.data?.npcs[actor.npcId],v=current?.data?.visual
 let mini=label.mini
 if(!n||!v.show||!primary||Math.hypot(primary.position[0]-actor.position[0],primary.position[1]-actor.position[1])>v.distance){
  if(mini)mini.hidden=true
  return
 }
 if(!mini){
  mini=label.mini=document.createElement('i')
  mini.className='aiMini';mini.setAttribute('aria-hidden','true')
  mini.innerHTML='<i></i><b></b>'
  label.node.append(mini)
 }
 if(mini.hidden)mini.hidden=false
 const size=Math.round(Math.min(v.max,Math.max(v.min,scale*0.95*v.scale)))
 if(label.aiSize!==size){mini.style.height=size+'px';label.aiSize=size}
 if(label.aiValue===n&&label.stale===current.stale)return
 label.aiValue=n;label.stale=current.stale
 mini.style.setProperty('--ink',v.color)
 mini.style.setProperty('--glow',v.glow*5+'px')
 mini.style.setProperty('--fill',level(n)*100+'%')
 mini.style.marginLeft=v.x+'px';mini.style.marginTop=v.y+'px'
 mini.lastChild.textContent=(v.percent?caption(n):'')+(n.status==='Budget Blocked'?' · Budget Blocked':'')+(current.stale?' · …':'')
}
