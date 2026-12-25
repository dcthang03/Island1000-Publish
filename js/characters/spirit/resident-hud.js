import {aiSpirit} from './ai.js?v=4af9c528fea352b9'
import {liveSpirit} from './live.js?v=3e8dc53b7fd192c4'
import {mountVessel,localFile} from './vessel.js?v=d95fbbee470df049'
import {previewSteps,spiritData} from './data.js?v=dda7d81f65a2adc7'

// Installed only for the authenticated local character, after the existing portrait.
export function ResidentHUD(group,session,send){
 const {signal}=session.life
 const syncAI=aiSpirit(session)
 const data=spiritData(session,id=>live.read(id))
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
 group.classList.add('residentHUD')
 islandWallet.mount(group)
 const el=document.createElement('section')
 el.id='spiritVessel'
 el.translate=false
 el.innerHTML='<div class="spiritGlass" tabindex="0" aria-describedby="spiritTip" role="img"></div>'+
  '<div class="spiritValue"><strong></strong><span>SPIRIT</span></div>'+
  '<div id="spiritTip" role="tooltip"><b></b><span></span><small></small></div>'
 const glass=el.firstElementChild,tip=el.querySelector('#spiritTip'),percent=el.querySelector('strong')
 const live=liveSpirit(el,tip,glass,t,signal,send)
 const still=new Image()
 still.alt=''
 still.draggable=false
 still.src=localFile('preview.png')
 const fallback=document.createElement('span')
 fallback.className='spiritFallback'
 fallback.innerHTML='<i></i>'
 glass.append(still,fallback)
 group.append(el)
 let renderer,selected,name,active=false,pending=0,menu,previewSlot,failed=false,over=false
 function refresh(){
  const {level,source}=data.current()
  const value=Math.round(level*100)+'%'
  percent.textContent=value
  el.dataset.source=source
  glass.setAttribute('aria-label','Spirit '+value)
  tip.children[0].textContent='Spirit · '+value
  tip.children[1].textContent=t('Sinh khí của nhân vật.','Your character’s vitality.')
  tip.children[2].textContent=failed?t('Chưa tải được hiệu ứng.','Animation unavailable.'):
   source==='owner'?t('Xem thử của chủ đảo','Island Owner preview'):
   source==='preview'?(data.owner()?t('Giá trị xem trước · Bấm để thử','Preview · Click to test'):t('Giá trị xem trước','Preview value')):''
  still.hidden=level!==1
  live.paint(source==='owner'?level:null,renderer)
  renderer?.level(level)
  if(menu){
   menu.querySelector('strong').textContent=t('Xem thử Spirit','Preview Spirit')
   menu.lastElementChild.textContent=t('Kết thúc','End preview')
   for(const b of menu.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(+b.dataset.level===level*100))
  }
 }
 function close(){
  pending++
  previewSlot?.dispose();previewSlot=null
  if(menu){menu.remove();menu=null}
  if(glass.hasAttribute('aria-expanded'))glass.setAttribute('aria-expanded','false')
  data.preview(null)
  refresh()
 }
 async function open(){
  if(menu){close();return}
  if(!active||!data.owner())return
  const ticket=++pending
  // Recheck the existing read-only membership endpoint, including demotions.
  const row=await islandData.access(session.uid).catch(()=>null)
  if(ticket!==pending||signal.aborted||!active||!data.owner())return
  if(row?.id!==session.member||row.role!=='owner'||row.status!=='active'){
   notice(t('Chưa xác nhận được quyền chủ đảo.','Island Owner access was not verified.'))
   return
  }
  menu=document.createElement('section')
  menu.id='spiritPreview'
  menu.setAttribute('aria-labelledby','spiritPreviewTitle')
  menu.innerHTML='<strong id="spiritPreviewTitle"></strong><div></div><button type="button"></button>'
  for(const n of previewSteps){
   const b=document.createElement('button')
   b.type='button'
   b.textContent=n+'%'
   b.dataset.level=n
   b.onclick=()=>{
    if(!active||!data.owner())return close()
    data.preview(n)
    refresh()
   }
   menu.children[1].append(b)
  }
  menu.lastElementChild.onclick=()=>{close();glass.focus({preventScroll:true})}
  group.append(menu)
  previewSlot=globalThis.islandHUDLayout?.register({panel:menu,anchor:glass,container:group,
   maxWidth:236,maxHeight:260,minHeight:165,dismiss:close})
  if(previewSlot&&!previewSlot.open())return close()
  glass.setAttribute('aria-expanded','true')
  refresh()
  menu.querySelector('button').focus({preventScroll:true})
 }
 if(!data.owner()){
  glass.setAttribute('role','button')
  const toggle=()=>glass.setAttribute('aria-expanded',String(el.toggleAttribute('data-details')))
  glass.addEventListener('click',toggle,{signal})
  glass.addEventListener('keydown',e=>{
   if(['Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat)toggle()}
   if(e.key==='Escape'&&el.hasAttribute('data-details'))toggle()
  },{signal})
  document.addEventListener('pointerdown',e=>{
   if(!el.contains(e.target)&&el.hasAttribute('data-details'))toggle()
  },{signal,capture:true})
 }
 if(data.owner()){
  glass.setAttribute('role','button')
  glass.setAttribute('aria-expanded','false')
  glass.addEventListener('click',open,{signal})
  glass.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)void open()}
  },{signal})
  document.addEventListener('pointerdown',e=>{
   if(!el.contains(e.target)&&!menu?.contains(e.target)){if(menu)close();else pending++}
  },{signal,capture:true})
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&menu){
    e.preventDefault()
    e.stopImmediatePropagation()
    close()
    glass.focus({preventScroll:true})
   }
  },{signal,capture:true})
 }
 el.addEventListener('keydown',e=>e.stopPropagation(),{signal})
 glass.addEventListener('pointerenter',()=>{over=true;renderer?.hover(true)},{signal})
 glass.addEventListener('pointerleave',()=>{over=false;renderer?.hover(false)},{signal})
 addEventListener('languagechange',refresh,{signal})
 signal.addEventListener('abort',()=>{
  pending++
  previewSlot?.dispose();menu?.remove()
  el.remove()
  renderer=null
  islandWallet.unmount(group)
 },{once:true})
 refresh()
 void mountVessel(glass,signal,{spiritLevel:data.current().level}).then(value=>{
  if(signal.aborted)return
  renderer=value
  over=glass.matches(':hover')
  renderer.hover(over)
  refresh()
 }).catch(()=>{
  if(signal.aborted)return
  failed=true
  refresh()
 })
 return {
  expectSpirit(){if(!live.read(selected))el.hidden=true},
  spirit(p){
   if(p&&(!active||!selected||p.instance!==selected))return
   live.receive(p);refresh()
   if(p&&!p.snapshot)el.hidden=true
  },
  sync(actor,enabled){
   syncAI(enabled)
   if(active!==enabled){
    active=enabled
    if(!enabled){live.receive(null);over=false;renderer?.hover(false);close()}
   }
   if(!active||!actor)return
   const key=actor.instanceId??actor.id
   if(key!==selected){live.receive(null);selected=key;data.select(key);close()}
   if(name!==actor.displayName){name=actor.displayName;islandWallet.characterName(name)}
  }
 }
}
