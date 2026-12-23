import {memoryPanel} from './crowd/memory.js?v=634ed9d92d1bffe7'
import { CharacterEngine, loadAtlas } from './engine.js?v=a1b26ece7fd4ebda'
import { CHARACTER_VISUAL_SCALE } from './character.js?v=013605594ba1a8c5'
import { captain, makeCaptain, foreground, spawn } from './captain.js?v=ba08988dd895dc1e'

const counts=[0,1,10,20,50,100]
const percentages=[100,150,200,250,300,350,400,450]
let visualScale=CHARACTER_VISUAL_SCALE
let pending,dialog,toolbar

export function inspect(actor){
 if(!actor?.npcId&&actor?.appearanceId&&actor.appearanceId!==captain.id)return
 if(!dialog){
  dialog=document.createElement('dialog')
  dialog.id='captainCard'
  dialog.setAttribute('aria-labelledby','captainName')
  dialog.innerHTML=`
   <form method="dialog"><button aria-label="Đóng">${icon('close')}</button></form>
   <small>${icon('anchor')} DIARY ISLAND</small>
   <h2 id="captainName"></h2><dl></dl><blockquote></blockquote>`
  document.body.append(dialog)
 }
 const npc=actor?.npcId,profile=npc?actor.npcProfile??{}:captain
 dialog.querySelector('h2').textContent=npc?actor.displayName:captain.name
 const list=dialog.querySelector('dl')
 list.replaceChildren()
 for(const [label,value] of [['Họ tên',profile.fullName],['Tuổi',profile.age],['Giới tính',profile.gender],
    ['Quốc tịch',profile.nationality],['Quê quán',profile.hometown],['Nghề nghiệp',npc?actor.occupation:captain.occupation],
    ['Ngôn ngữ',profile.languages],['Sở thích',profile.interests],['Tiểu sử',profile.biography],['Loại nhân vật',actor?.talkReady?'NPC · Hội thoại bằng AI':'NPC'],['NPC ID',npc||captain.id]]){
  if(value==null||value==='')continue
  const dt=document.createElement('dt'),dd=document.createElement('dd')
  dt.textContent=label;dd.textContent=String(value)
  list.append(dt,dd)
 }
 dialog.style.overflowWrap='anywhere'
 const quote=dialog.querySelector('blockquote')
 quote.hidden=!profile.greeting
 quote.textContent=profile.greeting?'“'+profile.greeting+'”':''
 dialog.querySelector('.di-memory-open')?.remove()
 if(npc){
  const control=document.createElement('button')
  control.type='button';control.className='di-memory-open';control.textContent='Quản lý ký ức riêng'
  control.onclick=()=>memoryPanel(npc,actor.displayName)
  dialog.append(control)
 }
 if(!dialog.open)dialog.showModal()
}

function focusCaptain(){
 const pos=project(npcSystem?.entities[0]?.position||spawn)
 setCamera([pos[0],pos[1]-1],32)
}

async function change(count){
 pending?.abort()
 npcSystem?.destroy()
 npcSystem=null
 dialog?.close()
 const task=pending=new AbortController()
 if(toolbar)toolbar.dataset.active='0'
 if(!count)return
 try{
  const start=performance.now()
  const atlas=await loadAtlas(captain.atlas,task.signal,shared)
  if(task.signal.aborted)return
  const actors=Array.from({length:count},(_,i)=>makeCaptain(i,atlas))
  npcSystem=new CharacterEngine(atlas,actors,foreground,inspect)
  if(!shared)npcSystem.setVisualScale(visualScale)
  npcSystem.loadMS=performance.now()-start
  if(toolbar)toolbar.dataset.active=String(count)
 }catch(error){
  if(task.signal.aborted)return
  if(toolbar)toolbar.querySelector('select').value='0'
  console.error(error)
  notice('Không tải được Captain. Hệ thống NPC đã tắt.')
  if(shared)throw error
 }
}

function debug(count){
 const requested=Number(new URLSearchParams(location.search).get('npcScale'))
 if(percentages.includes(requested))visualScale=requested/100
 toolbar=document.createElement('aside')
 toolbar.className='glass'
 toolbar.id='npcPreview'
 toolbar.innerHTML=`<label>NPC <select id="npcCount" aria-label="Số nhân vật">${counts.map(n=>
  '<option value="'+n+'">'+(n||'OFF')+'</option>').join('')}</select></label>
  <label>Tỷ lệ <select id="npcScale" aria-label="Tỷ lệ nhân vật">${percentages.map(n=>
  '<option value="'+n+'">'+n+'%</option>').join('')}</select></label>
  <button type="button" title="Đến bến cảng" aria-label="Đến bến cảng">${icon('anchor')}</button>`
 const select=toolbar.querySelector('#npcCount')
 const scale=toolbar.querySelector('#npcScale')
 scale.value=String(visualScale*100)
 scale.onchange=()=>{
  visualScale=Number(scale.value)/100
  const url=new URL(location.href)
  url.searchParams.set('npcScale',scale.value)
  history.replaceState(history.state,'',url)
  npcSystem?.setVisualScale(visualScale)
 }
 select.value=String(count)
 select.onchange=()=>{
  const url=new URL(location.href)
  url.searchParams.set('npc',select.value)
  history.replaceState(history.state,'',url)
  change(Number(select.value))
 }
 toolbar.querySelector('button').onclick=focusCaptain
 document.body.append(toolbar)
}

export async function start(value,ownerControl){
 const count=counts.find(n=>String(n)===value)
 if(count===undefined||pending)return
 const css=document.createElement('link')
 css.rel='stylesheet'
 css.href=assetUrl('css/captain.css')
 document.head.append(css)
 if(!shared&&new URLSearchParams(location.search).get('debug')==='1')debug(count)
 await change(shared&&count?1:count)
 if(!shared&&ownerControl&&npcSystem){
  const {CharacterModeManager}=await import('./owner/modes.js?v=408a012e2cc4086f')
  npcSystem.control=new CharacterModeManager(npcSystem,npcSystem.entities[0])
 }
 // Keep bfcache snapshots usable. Release GPU resources on a full unload.
 addEventListener('pagehide',event=>{
  if(!event.persisted)change(0)
 })
 document.addEventListener('visibilitychange',()=>{if(npcSystem)npcSystem.last=0})
}
