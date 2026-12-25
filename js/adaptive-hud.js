// UI-DISPLAY-02: keep the real panels mounted, including their form state.
;(()=>{
 const full='FULL_HUD',world='GAME_ONLY'
 const hideGap=24,restoreGap=48
 const critical='#busy,#residentClaim,[role=alert],[role=alertdialog],'+
  '#office:is([data-mode=login],[data-mode=register],[data-mode=password],[data-mode=expired],[data-mode=unavailable])'
 const life=new AbortController(),{signal}=life
 const body=document.body
 // Install before the global shortcuts for Wallet, Chat, Wall and the map.
 function guard(event){
  if(body.dataset.hudMode!==world||event.target.closest?.(critical))return
  if(event.type==='cancel'||event.key==='Escape')event.preventDefault()
  event.stopImmediatePropagation()
 }
 for(const type of ['keydown','keypress','cancel'])addEventListener(type,guard,{capture:true,signal})
 document.addEventListener('island:ready',start,{once:true,signal})

 function start(){
  if(!body.classList.contains('hudPC'))return life.abort()
  const stage=document.querySelector('#stage')
  // Multiple rectangles per dock: don't count internal gaps or fill empty space
  // between the pieces. Each remaining panel is independent, including dialogs.
  const docks=[
   // Mail is in-flow in #hudIdentity until .spiritEnergy takes over. Its
   // current parent already includes it, even while character data loads.
   '#captainTools,#walletInfo,#characterChoices,#spiritVessel,.spiritEnergy,.spiritHome,#spiritPreview,#aiSpirit',
   '#hudIdentity,#hudTime,#clockDetails,#clockEvents,#releaseNotice',
   '#places,header nav',
   '#zoom,#archive,#clouds',
   '.build,#library,#detail,#work,#back,#mpCancel',
   '#blueprint,.orbit',
   '#room>.title,#floors,#spiritStation'
  ]
  const panels='#mapZoom,#mpBar,#mpTake,#resident,#buildingMenu,#mapContextMenu,#portInvite,#navDebug,.npc-dialog,.ghChat,.ghInvite,dialog'
  const selector=[...docks,panels].join(',')
  const layers='body > :not(script,style,link,template,#stage,#tools,#busy,#residentClaim),#tools > :not(#room),#room > :not(canvas)'
  const parts=new Map(),muted=new Set()
  let frame=0,dirty=true,layersChanged=true,focus=null
  const resize=new ResizeObserver(schedule)
  resize.observe(stage)
  const changes=new MutationObserver(records=>{
   for(const record of records){
    if(record.type==='childList'){
     // Text updates (clock, balance, ping) are handled by ResizeObserver.
     if(![...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&
      (record.target===body||record.target.id==='tools'||node.matches(selector)||node.querySelector(selector))))continue
     dirty=true
    }else if(record.target.getAttribute(record.attributeName)===record.oldValue)continue
    schedule()
   }
  })
  const attributes=new MutationObserver(records=>{
   for(const r of records){
    if(r.target.getAttribute(r.attributeName)===r.oldValue)continue
    if(r.attributeName==='data-mode')layersChanged=true
    schedule()
   }
  })
  changes.observe(body,{childList:true,attributes:true,attributeOldValue:true,attributeFilter:['class']})
  changes.observe(document.querySelector('header'),{childList:true,subtree:true})
  changes.observe(document.querySelector('#tools'),{childList:true})
  changes.observe(document.querySelector('#room'),{childList:true})
  // CSS transforms do not notify ResizeObserver when a panel finishes sliding.
  for(const type of ['animationend','animationcancel'])document.addEventListener(type,event=>{
   if(parts.has(event.target))schedule()
  },{signal})
  function collect(){
   dirty=false
   attributes.disconnect()
   const current=new Set(document.querySelectorAll(selector))
   for(const el of parts.keys())if(!current.has(el)){
    resize.unobserve(el)
    parts.delete(el)
   }
   for(const el of current){
    if(!parts.has(el)){
     const group=docks.find(s=>el.matches(s))
     parts.set(el,group||el)
     resize.observe(el)
    }
    const filter=['class','hidden','open','data-state','data-mode']
    if(el.id!=='aiSpirit')filter.push('style')
    if(el.id==='walletInfo')filter.push('inert')
    attributes.observe(el,{attributeFilter:filter,attributeOldValue:true})
   }
   for(const el of document.querySelectorAll(layers))el.toggleAttribute('data-hud-layer',true)
   layersChanged=true
  }
  function schedule(){
   if(!frame)frame=requestAnimationFrame(measure)
  }
  function fits(restoring){
   const bounds=stage.getBoundingClientRect()
   if(!bounds.width||!bounds.height)return false
   const boxes=[]
   for(const [el,group] of parts){
    // Wall slides in from outside the viewport. Its open state schedules the
    // measurement at the settled position, never at a transient animation frame.
    if(el.matches(critical)||el.matches('#room,#walletInfo[inert],#resident:not([data-state=open]),.miOut'))continue
    if(el.matches('#office[open],#mapContextMenu,.ghChat,.ghInvite')&&
       el.getAnimations().some(a=>a.animationName&&a.playState==='running')){
     if(restoring)return false
     continue
    }
    const rect=el.getBoundingClientRect()
    if(!rect.width||!rect.height)continue // e.g. closed panel, never a substitute for hidden HUD
    if(rect.left<bounds.left||rect.top<bounds.top||rect.right>bounds.right||rect.bottom>bounds.bottom)return false
    for(const [other,key] of boxes){
     if(group===key)continue
     const dx=Math.max(0,rect.left-other.right,other.left-rect.right)
     const dy=Math.max(0,rect.top-other.bottom,other.top-rect.bottom)
     const gap=Math.hypot(dx,dy)
     if(restoring?gap<restoreGap:gap<=hideGap)return false
    }
    boxes.push([rect,group])
   }
   return boxes.length>0
  }
  function display(mode){
   const hiding=mode===world
   if(hiding&&body.dataset.hudMode!==world){
    const active=document.activeElement
    focus=active?.closest('[data-hud-layer]')&&!active.closest(critical)?active:null
   }
   if(body.dataset.hudMode!==mode)body.dataset.hudMode=mode
   layersChanged=false
   // Only release inert flags set by this controller.
   for(const el of muted)if(!hiding||!el.isConnected||el.matches(critical)){
    el.inert=false
    muted.delete(el)
   }
   if(focus&&!focus.isConnected)focus=null
   for(const el of document.querySelectorAll('[data-hud-layer]')){
    const exempt=el.matches(critical)
    el.toggleAttribute('data-hud-exempt',exempt)
    if(hiding&&!exempt&&!el.inert){
     el.inert=true
     muted.add(el)
    }
   }
   if(!hiding&&focus){
    if(focus.isConnected&&document.activeElement===body)focus.focus({preventScroll:true})
    focus=null
   }
  }
  // Mail is inside .spiritEnergy. Measure the dock even when a panel or
  // GAME_ONLY makes it invisible. No dependency on any panel's geometry.
  function positionSpirit(){
   const meter=document.getElementById('aiSpirit')
   if(!meter||meter.hidden)return
   const portrait=document.getElementById('captainTools')
   if(!portrait)return
   const energy=portrait.querySelector('.spiritEnergy')
   const bottom=Math.max(portrait.getBoundingClientRect().bottom,energy?.getBoundingClientRect().bottom||0)
   const top=Math.ceil(bottom+16)+'px'
   if(meter.style.getPropertyValue('--spirit-top')!==top)meter.style.setProperty('--spirit-top',top)
  }
  function measure(){
   frame=0
   if(dirty)collect()
   positionSpirit()
   const restoring=body.dataset.hudMode===world
   const mode=fits(restoring)?full:world
   if(mode!==body.dataset.hudMode||layersChanged)display(mode)
  }
  for(const type of ['resize','pageshow'])addEventListener(type,schedule,{signal})
  document.addEventListener('fullscreenchange',schedule,{signal})
  window.visualViewport?.addEventListener('resize',schedule,{signal})
  addEventListener('pagehide',event=>{
   if(event.persisted)return
   life.abort()
   resize.disconnect()
   changes.disconnect()
   attributes.disconnect()
   cancelAnimationFrame(frame)
  },{signal})
  schedule()
 }
})()
