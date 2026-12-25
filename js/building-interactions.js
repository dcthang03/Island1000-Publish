'use strict'
// A single map overlay. Opening it never mounts a feed or reserves HD textures.
const buildingInteractions=(()=>{
 let target=null,group,title,address,press,lastX,lastY
 const actions=[
  {id:'VIEW_WALL',label:'Xem tường',icon:'book',execute:e=>select(e)},
  {id:'APPROACH',label:'Đến trước cửa',icon:'home',execute:e=>npcSystem?.control?.visitSite(e)}
 ]
 function mount(){
  icons.book='M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14M5 9l4 .5M5 13l4 .5M15 9.5l4-.5M15 13.5l4-.5'
  group=element($('#tools'),'div')
  group.id='buildingMenu'
  group.hidden=true
  group.setAttribute('role','group')
  group.setAttribute('aria-labelledby','buildingName buildingAddress')
  title=element(group,'strong')
  title.id='buildingName'
  address=element(group,'small')
  address.id='buildingAddress'
  const row=element(group,'div')
  for(const action of actions){
   const b=element(row,'button')
   b.type='button'
   b.className='glass'
   b.dataset.action=action.id
   b.title=action.label
   b.setAttribute('aria-label',action.label)
   b.innerHTML=icon(action.icon)
   element(b,'span',action.label)
   // Touch browsers can retarget a tap in the gap to the nearest button.
   // Check the original contact before the synthetic click snaps to its edge.
   b.onpointerdown=ev=>{
    const {clientX:x,clientY:y}=ev
    press=ev.isPrimary&&b.contains(document.elementFromPoint(x,y))?{x,y,button:b}:null
   }
   b.onpointermove=ev=>{
    if(press&&Math.hypot(ev.clientX-press.x,ev.clientY-press.y)>4)press=null
   }
   b.onpointercancel=()=>{press=null}
   b.onclick=ev=>{
    const e=target
    const valid=!ev.detail||press?.button===b
    press=null
    if(!valid)return
    if(!e||group.hidden||draft||visiting||$('dialog[open]'))return
    close()
    run(e,action)
   }
  }
 }
 function close(){
  if(!target)return false
  press=null
  target=null
  group.hidden=true
  highlightHouse(null)
  return true
 }
 function toggle(e){
  if(e===target)return close()
  if(!entries.includes(e)||!completed(e))return
  if(!group)mount()
  press=null
  target=e
  title.translate=false;title.textContent=nameOf(e)
  address.textContent='Nhà số '+e.parcel.parcelId.slice(1).padStart(3,'0')
  highlightHouse(e)
  const control=npcSystem?.control
  if(control?.canCommand())control.approachSite(e)
  layout()
 }
 function layout(){
  if(!target)return
  if(!completed(target))return close()
  const box=houseBounds(target),{w,h}=mapViewport
  if(!box||box.right<=0||box.left>=w||box.bottom<=0||box.top>=h){
   if(!group.hidden)group.hidden=true
   return
  }
  group.querySelector('[data-action="VIEW_WALL"]').disabled=!near(target)
  const go=group.querySelector('[data-action="APPROACH"]')
  const control=npcSystem?.control
  go.hidden=!control?.canCommand()
  if(!go.hidden){
   const label=islandLocale.text('Đi đến cửa')
   if(go.title!==label){
    go.title=label
    go.setAttribute('aria-label',label)
    go.querySelector('span').textContent=label
   }
  }
  if(group.hidden)group.hidden=false
  // Try the roof, then the foot of the building, then its sides. For very
  // large sprites the last resort is a free spot inside the visible portion.
  const width=group.offsetWidth,height=group.offsetHeight,margin=desktopHUD?50:7,gap=13
  const style=getComputedStyle(group)
  const inset=side=>margin+(parseFloat(style.getPropertyValue('--safe-'+side))||0)
  const left=inset('left'),right=w-width-inset('right')
  const top=inset('top'),bottom=h-height-inset('bottom')
  const x=clamp((box.left+box.right-width)/2,left,right)
  const y=clamp((box.top+box.bottom-height)/2,top,bottom)
  const above=box.top-height-gap,below=box.bottom+gap
  const obstacles=$$('header .glass,#hudIdentity,#mpBar,#captainTools,#spiritVessel,#spiritPreview,#aiSpirit,#hudTop,#hudTime,#resident,.npc-dialog,.ghChat,#walletInfo:not([inert]),#tools>.bar,#work,#releaseNotice')
   .map(el=>el.getBoundingClientRect()).filter(r=>r.width)
  const fits=([u,v])=>u>=left&&u<=right&&v>=top&&v<=bottom&&!obstacles.some(r=>
   u<r.right+margin&&u+width>r.left-margin&&v<r.bottom+margin&&v+height>r.top-margin)
  const candidates=[[x,above],[x,below],[box.right+gap,y],[box.left-width-gap,y]]
  const fallback=[x,clamp(above,top,bottom)]
  candidates.push(fallback)
  for(const r of obstacles)candidates.push([x,r.bottom+margin],[x,r.top-height-margin])
  let position=candidates.find(fits)
  if(!position){
   // In landscape the status badge and vertical zoom bar can share an edge.
   const columns=obstacles.flatMap(r=>[r.right+margin,r.left-width-margin])
    .sort((a,b)=>Math.abs(a-x)-Math.abs(b-x))
   for(const u of columns){
    position=candidates.map(([,v])=>[u,v]).find(fits)
    if(position)break
   }
  }
  const [u,v]=position||fallback
  if(u===lastX&&v===lastY)return
  lastX=u;lastY=v
  group.style.transform='translate3d('+u+'px,'+v+'px,0)'
 }
 // Authoritative player world position, not the interpolated sprite or camera.
 const houseRange=25
 const rangeLabel=()=>islandLocale.lang==='en'?'Move within '+houseRange+' m of the house':'Đến trong phạm vi '+houseRange+' m quanh nhà'
 function near(e,v=npcSystem?.control){
  if(!shared)return true
  if(!entries.includes(e)||!completed(e)||!v?.player||!v.link?.outdoors)return false
  // Circle around the building's world-space center, independent of entrance and navigation.
  const p=houseCenter(e),a=v.player.position
  return !!(p&&a&&Math.hypot(a[0]-p[0],a[1]-p[1])<=houseRange)
 }
 function run(e,action){
  if(!actions.includes(action)||draft||visiting||$('dialog[open]'))return
  if(action.id==='VIEW_WALL'&&!near(e))return notice(rangeLabel())
  if(entries.includes(e)&&completed(e))action.execute(e)
 }
 function describe(e){
  return {address:'Nhà số '+e.parcel.parcelId.slice(1).padStart(3,'0'),owner:community.ownerName(e),actions}
 }
 return {get target(){return target},toggle,close,layout,describe,run,near,rangeLabel}
})()
