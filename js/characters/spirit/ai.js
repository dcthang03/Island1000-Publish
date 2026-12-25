import {mountVessel} from './vessel.js?v=78a38f6b4adf1de7'
import {watchSpirit} from './ai-live.js?v=b22f38557ad38649'

// The session owns one personal meter and subscription, independent of NPC focus.
export function aiSpirit(session){
 const {signal}=session.life
 const hud=document.createElement('aside')
 hud.id='aiSpirit';hud.translate=false;hud.hidden=true
 hud.innerHTML='<section><span>Private Spirit</span><div tabindex="0" role="img"></div>'+
  '<b aria-live="polite"></b><small></small><button type="button" disabled title="Coming Soon">Refill</button><em></em></section>'
 const [name,body,pct,state,refill,note]=hud.firstElementChild.children
 document.body.append(hud)
 signal.addEventListener('abort',()=>hud.remove(),{once:true})
 const tint='#ffcf28'
 let render,row
 body.addEventListener('pointerenter',()=>render?.hover(true),{signal})
 body.addEventListener('pointerleave',()=>render?.hover(false),{signal})
 function draw(){
  const status=row?.status??'Connecting'
  const level=(row?.pct??0)/100
  pct.textContent=row?.pct==null?'—':Number(row.pct.toFixed(1))+'%'
  const labels={'Not Configured':'Chưa cấu hình',Locked:'Đã khóa',Exhausted:'Đã hết',Connecting:'Đang kết nối'}
  state.textContent=status==='Active'?'':islandLocale.lang==='en'?status:labels[status]??status
  hud.style.setProperty('--fill',level*100+'%')
  body.setAttribute('aria-label',[name.textContent,pct.textContent,state.textContent].filter(Boolean).join(' · '))
  render?.level(level)
 }
 hud.style.setProperty('--ink',tint)
 mountVessel(body,signal,{spiritLevel:0,tint}).then(v=>{
  if(!v||signal.aborted)return
  render=v
  render.style({reservoirIncreaseMs:430,reservoirDecreaseMs:680},tint)
  draw()
 }).catch(()=>{body.className='aiFallback'})
 draw()
 addEventListener('languagechange',draw,{signal})
 if(islandData.client?.channel)watchSpirit(islandData.client,signal,next=>{
  if(next.personal.id!==session.member)return
  row=next.personal
  refill.hidden=next.visual?.refill===false
  draw()
 },s=>{
  hud.classList.toggle('stale',s!=='Live')
  note.textContent=s==='Live'?'':s
 })
 return enabled=>{if(hud.hidden===enabled)hud.hidden=!enabled}
}
