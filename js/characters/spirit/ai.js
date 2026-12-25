import {mountVessel} from './vessel.js?v=f173c600fb29759e'
import {watchSpirit} from './ai-live.js?v=46b59240862009a5'

import {refillPanel} from './refill.js?v=0893ed248c863486'
// The session owns one personal meter and subscription, independent of NPC focus.
export function aiSpirit(session){
 const {signal}=session.life
 const hud=document.createElement('aside')
 hud.id='aiSpirit';hud.translate=false;hud.hidden=true
 hud.innerHTML='<section><span>Private Spirit</span><div tabindex="0" role="button" aria-haspopup="dialog"></div>'+
  '<b aria-live="polite"></b><small></small><button type="button" disabled aria-haspopup="dialog">Refill</button><em></em></section>'
 const [name,body,pct,state,refill,note]=hud.firstElementChild.children
 let refresh
 const panel=refillPanel(session,()=>refresh?.())
 body.onclick=refill.onclick=()=>panel.open()
 body.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();panel.open()}
 }
 document.body.append(hud)
 signal.addEventListener('abort',()=>hud.remove(),{once:true})
 const tint='#ffcf28'
 let render,row,pending=false
 body.addEventListener('pointerenter',()=>render?.hover(true),{signal})
 body.addEventListener('pointerleave',()=>render?.hover(false),{signal})
 function draw(){
  const status=row?.status??'Connecting'
  const level=(row?.pct??0)/100
  pct.textContent=row?.pct==null?'—':Number(row.pct.toFixed(1))+'%'
  const labels={'Not Configured':'Chưa cấu hình',Locked:'Đã khóa',Exhausted:'Đã hết',Connecting:'Đang kết nối'}
  state.textContent=pending&&status==='Exhausted'?(islandLocale.lang==='en'?'On hold':'Đang tạm giữ'):
   status==='Active'?'':islandLocale.lang==='en'?status:labels[status]??status
  hud.style.setProperty('--fill',level*100+'%')
  body.setAttribute('aria-label',[name.textContent,pct.textContent,state.textContent,'Refill'].filter(Boolean).join(' · '))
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
 if(islandData.client?.channel)refresh=watchSpirit(islandData.client,signal,next=>{
  if(next.personal.id!==session.member)return
  if(row&&row.refilled!==next.personal.refilled)void islandWallet.refresh()
  row=next.personal
  pending=!!next.sale?.pending
  refill.hidden=next.visual?.refill===false
  refill.disabled=!next.sale||(!pending&&!!next.sale.fullNow)
  panel.update(next)
  draw()
 },s=>{
  hud.classList.toggle('stale',s!=='Live')
  note.textContent=s==='Live'?'':s
 })
 return enabled=>{if(hud.hidden===enabled){hud.hidden=!enabled;if(!enabled)panel.hide()}}
}
