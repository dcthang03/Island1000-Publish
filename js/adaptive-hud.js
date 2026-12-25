// UI-DISPLAY-02: keep the real panels mounted, including their form state.
;(()=>{
 // WALLET-UI-02. Measure expansion slots independently of their contents and open
 // state. Coordinates are viewport CSS pixels, never projected world units.
 const slots=new Set()
 let active=null,layoutNow=()=>{}
 function closeAll(){
  const current=active
  active=null
  current?.dismiss()
 }
 function register({panel,anchor,container,maxWidth,maxHeight,minWidth=maxWidth,minHeight,offset=0,dismiss,signal,touchRect}){
  const slot={panel,anchor,container,maxWidth,maxHeight,minWidth,minHeight,offset,dismiss,touchRect,rect:null}
  slots.add(slot)
  const release=()=>{if(active===slot)active=null}
  const dispose=()=>{release();slots.delete(slot)}
  signal?.addEventListener('abort',dispose,{once:true})
  layoutNow()
  return {
   open(){
    if(!slots.has(slot))return false
    if(active!==slot)closeAll()
    // Validate against fresh geometry even when another control just closed.
    layoutNow()
    if(!slot.rect)return false
    active=slot
    return true
   },
   release,dispose
  }
 }
 // Intrinsic panels (e.g. the centered calendar) retain their own positioning,
 // but share exclusive ownership and are dismissed on a collision.
 function claim(panel,dismiss){
  closeAll()
  const current=active={panel,dismiss,intrinsic:true}
  return ()=>{if(active===current)active=null}
 }
 globalThis.islandHUDLayout={register,claim,closeAll}
 const gap=12
 function rightSlot(slot,bounds,boxes,dockRight){
  const a=slot.anchor.getBoundingClientRect()
  if(!a.width||!a.height||a.right>bounds.right||a.bottom>bounds.bottom)return null
  const left=Math.ceil(Math.max(a.right,dockRight)+gap)
  const width=Math.floor(Math.min(slot.maxWidth,bounds.right-gap-left))
  if(width<slot.minWidth)return null
  const top=Math.ceil(Math.max(a.top,bounds.top+gap))
  // The centered clock may block the first few rows at 1280px. Try the
  // nearest free band below it, always to the right of the original anchor.
  const candidates=[top,...boxes.map(r=>Math.ceil(r.bottom+gap)).filter(y=>y>top&&y<=top+slot.offset)]
  let best=null
  for(const y of candidates){
   const bottom=Math.min(bounds.bottom-gap,y+slot.maxHeight)
   let w=width,h=bottom-y
   for(const r of boxes){
    if(r.right+gap<=left||r.bottom+gap<=y||r.left>=left+w+gap||r.top>=y+h+gap)continue
    if(r.left-gap-left>=slot.minWidth)w=Math.floor(r.left-gap-left)
    else h=Math.floor(r.top-gap-y)
   }
   if(h>=slot.minHeight&&(!best||w*h>best.width*best.height))best={left,top:y,width:w,height:h}
  }
  return best
 }
 function plan(bounds,parts,unsafe=false){
  const boxes=[],base=[]
  let dockRight=0
  const modal=document.querySelector('dialog[open]')
  const fixed=active?.intrinsic?active.panel:null
  let blocked=unsafe||!!modal
  for(const el of parts.keys()){
   if(fixed?.contains(el)||el.matches('#resident:not([data-state=open]),.miOut'))continue
   const r=el.getBoundingClientRect()
   if(!r.width||!r.height)continue
   if(el.matches('#captainTools,#spiritVessel,.spiritEnergy,.spiritHome,#aiSpirit,.aiGift,.aiInvitation,#aiSpirit .aiBottle *'))dockRight=Math.max(dockRight,r.right)
   // Fixed controls take priority over every expansion, even if the
   // browser is now too small for the original controls themselves.
   if(el.matches('#captainTools,#hudTime,#hudIdentity,#mpBar,#minimap,#places,#mapZoom,#zoom,#aiSpirit')){
    if(r.right>bounds.right||r.bottom>bounds.bottom||base.some(b=>
     r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top))blocked=true
    base.push(r)
   }
   boxes.push(r)
  }
  if(fixed){
   const r=fixed.getBoundingClientRect()
   if(blocked||!r.width||!r.height||r.left<bounds.left||r.top<bounds.top||r.right>bounds.right||r.bottom>bounds.bottom||
    boxes.some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top))closeAll()
   else blocked=true
  }
  for(const slot of slots){
   const {panel,container}=slot
   if(panel.hasAttribute('data-world-anchor'))continue
   const r=slot.rect=blocked?null:rightSlot(slot,bounds,boxes,dockRight)
   if(!r){
    if(active===slot)closeAll()
    // A slot is not an instruction to reopen when space returns.
    panel.removeAttribute('data-hud-slot')
    continue
   }
   const parent=container?.getBoundingClientRect()
   const pos={left:r.left-(parent?.left||0),top:r.top-(parent?.top||0),width:r.width,maxHeight:r.height}
   for(const [key,value] of Object.entries(pos)){
    if(panel.style[key]!==value+'px')panel.style[key]=value+'px'
   }
   if(!panel.hasAttribute('data-hud-slot'))panel.setAttribute('data-hud-slot','right')
  }
 }
 const full='FULL_HUD',world='GAME_ONLY'
 const hideGap=24,restoreGap=48
 // HUD-04: the resident used to bypass fits() entirely. Measure only the
 // fixed controls here; a transient panel must not hide an otherwise safe HUD.
 // Controls intentionally packed into one dock need no 24/48px internal
 // margin, but unrelated rectangles in that dock still must not overlap.
 const baseDocks=[
  '#captainTools,#walletCluster,#residentMailbox,.spiritEnergy,.spiritHome,#spiritVessel:not([data-live]),#aiSpirit,#aiSpirit .aiBottle span,#aiSpirit .aiBottle b',
  '#hudIdentity,#hudTime,#clockDetails',
  '#mpBar,#minimap,#miniMap',
  '#places,header nav',
  '#zoom,#archive,#clouds',
  '#mapZoom'
 ]
 const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
 // The phone has one compact top cluster and one bottom control strip.
 // Use the same visibility, overlap and restore logic as the desktop HUD.
 const touchDocks=[[...baseDocks.slice(0,3),'header nav'].join(','),['#places',baseDocks[4],'#touchActions'].join(',')]
 function residentFits(bounds,parts,restoring,groups=baseDocks){
  if(!bounds.width||!bounds.height)return false
  const boxes=[]
  for(const el of parts.keys()){
   const dock=groups===baseDocks&&el.matches('#residentMailbox')&&el.closest('#hudIdentity')?1:
    groups.findIndex(selector=>el.matches(selector))
   if(dock<0)continue
   const r=el.getBoundingClientRect()
   if(!r.width||!r.height)continue
   if(r.left<bounds.left||r.top<bounds.top||r.right>bounds.right||r.bottom>bounds.bottom)return false
   for(const [other,b,key] of boxes){
    // Parent and child represent the same control, not a collision.
    if(el.contains(other)||other.contains(el))continue
    // The Spirit rail is explicitly positioned 12px below the bottles.
    // It must not touch them, but its authored gap is not a collision.
    if(dock===key||(dock===5&&key===0)||(dock===0&&key===5)){
     if(overlap(r,b))return false
     continue
    }
    const dx=Math.max(0,r.left-b.right,b.left-r.right)
    const dy=Math.max(0,r.top-b.bottom,b.top-r.bottom)
    const distance=Math.hypot(dx,dy)
    if(restoring?distance<restoreGap:distance<=hideGap)return false
   }
   boxes.push([el,r,dock])
  }
  return boxes.length>0
 }
 const critical='body[data-device=iphone] :is(.npc-dialog,#characterAccess,#soundPanel,#office),#busy,#residentClaim,[role=alert],[role=alertdialog],#spiritRefill[open],#residentMailDialog[open],'+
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
  const compact=body.dataset.device==='iphone'
  function touchSlots(area,collapsed){
   const vv=window.visualViewport,w=Math.min(area.width,vv?.width||innerWidth),h=Math.min(area.height,vv?.height||innerHeight)
   for(const slot of slots){
    // A persistent control may need space even when the rest of the HUD is inert.
    if(slot.touchRect){
     const inset=getComputedStyle(safeArea),x=vv?.offsetLeft||0,y=vv?.offsetTop||0
     slot.rect=slot.touchRect({collapsed,
      left:x+parseFloat(inset.left),top:y+parseFloat(inset.top),
      right:x+(vv?.width||innerWidth)-parseFloat(inset.right),
      bottom:y+(vv?.height||innerHeight)-parseFloat(inset.bottom)
     })
     if(!slot.rect){if(active===slot)closeAll();continue}
     slot.panel.setAttribute('data-hud-slot','anchored')
     continue
    }
    const width=Math.min(slot.maxWidth,w),height=Math.min(slot.maxHeight,h*.58)
    slot.rect=width>0&&width>=Math.min(slot.minWidth,w)&&height>=slot.minHeight?{width,height}:null
    if(!slot.rect){if(active===slot)closeAll();continue}
    slot.panel.setAttribute('data-hud-slot','mobile')
    slot.panel.style.width=width+'px';slot.panel.style.maxHeight=height+'px'
   }
  }
  const stage=document.querySelector('#stage')
  // Multiple rectangles per dock: don't count internal gaps or fill empty space
  // between the pieces. Each remaining panel is independent, including dialogs.
  const docks=[
   // Mail is in-flow in #hudIdentity until .spiritEnergy takes over. Its
   // current parent already includes it, even while character data loads.
   '#captainTools,#walletCluster,#residentMailbox,#characterSwitch,#spiritVessel,.spiritEnergy,.spiritTrack,.spiritHome,#aiSpirit,.aiGift,.aiInvitation,#aiSpirit .aiBottle span,#aiSpirit .aiBottle b',
   '#hudIdentity,#hudTime,#clockDetails,#clockEvents,#releaseNotice',
   '#places,header nav',
   '#zoom,#archive,#clouds',
   '.build,#library,#detail,#work,#back,#mpCancel',
   '#blueprint,.orbit',
   '#room>.title,#floors,#spiritStation',
   '#minimap,#mpBar'
  ]
  const panels='#mapZoom,#mpBar,#toast,#mpDebug,#mpTake,#resident,#buildingMenu,#mapContextMenu,#portInvite,#navDebug,.npc-dialog,.ghChat,.ghInvite,dialog'
  const selector=[...docks,panels,...(compact?touchDocks:baseDocks)].join(',')
  const layers='body > :not(script,style,link,template,#stage,#tools,#busy,#residentClaim),#tools > :not(#room),#room > :not(canvas)'
  const parts=new Map(),muted=new Set()
  let frame=0,dirty=true,layersChanged=true,focus=null
  const resize=new ResizeObserver(schedule)
  resize.observe(stage)
  // Inset changes need not resize the stage or any individual button.
  let safeArea
  if(compact){
   safeArea=document.createElement('div')
   safeArea.id='touchSafeArea'
   safeArea.inert=true
   stage.append(safeArea)
   resize.observe(safeArea)
  }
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
    if(r.attributeName==='data-mode'||r.attributeName==='open')layersChanged=true
    schedule()
   }
  })
  changes.observe(body,{childList:true,attributes:true,attributeOldValue:true,attributeFilter:['class','data-phone-chat']})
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
    const group=el.matches('#residentMailbox')&&el.closest('#hudIdentity')?docks[1]:docks.find(s=>el.matches(s))
    if(!parts.has(el))resize.observe(el)
    parts.set(el,group||el)
    const filter=['class','hidden','open','data-state','data-mode','data-multi']
    if(el.id!=='mapZoom')filter.push('style')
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
    if(el.matches(critical)||el.matches('#islandAtlas,#room,#resident:not([data-state=open]),.miOut'))continue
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
   if(compact||meter.hasAttribute('data-multi')){
    const track=energy?.querySelector('.spiritTrack')?.getBoundingClientRect()
    const mail=document.querySelector('#residentMailbox')?.getBoundingClientRect()
    const rect=track?.width?track:portrait.getBoundingClientRect()
    const bottom=Math.max(rect.bottom,mail?.bottom||0,energy?.getBoundingClientRect().bottom||0)
    const home=portrait.querySelector('.spiritHome')
    if(home){
     const offset=rect.right-home.parentElement.getBoundingClientRect().left+24+'px'
     if(home.style.getPropertyValue('--row-end')!==offset)home.style.setProperty('--row-end',offset)
    }
    const right=Math.max(rect.right,home?.getBoundingClientRect().right||0)
    // iOS may update its safe-area insets after the viewport resize. Keep
    // offsets relative to the same CSS origin as the portrait on iPhone.
    const anchor=compact?portrait.getBoundingClientRect():null
    const left=rect.left-(anchor?.left||0),top=compact?bottom-anchor.top+12:bottom+8
    for(const [key,n] of Object.entries({left,width:rect.width,top,notice:right-rect.left+12})){
     if(meter.style.getPropertyValue('--spirit-'+key)!==n+'px')meter.style.setProperty('--spirit-'+key,n+'px')
    }
    return
   }
   const bottom=Math.max(portrait.getBoundingClientRect().bottom,energy?.getBoundingClientRect().bottom||0)
   const top=Math.ceil(bottom+16)+'px'
   if(meter.style.getPropertyValue('--spirit-top')!==top)meter.style.setProperty('--spirit-top',top)
  }
  function positionRail(bounds){
   const rail=document.getElementById('mapZoom'),meter=document.getElementById('aiSpirit')
   if(!rail)return
   const bottle=meter?.getBoundingClientRect(),r=rail.getBoundingClientRect()
   const bottom=Math.max(bottle?.bottom||0,...Array.from(meter?.querySelectorAll('.aiBottle span,.aiBottle b')||[],label=>label.getBoundingClientRect().bottom))
   const clearance=meter?.hasAttribute('data-multi')?restoreGap:gap
   const centered=bounds.top+(bounds.height-r.height)/2
   const lower=bottle?.width&&bottle.left<r.right+gap&&bottle.right+gap>r.left&&bottom+clearance>centered
   const y=lower?Math.ceil(bottom+clearance+r.height/2)+'px':''
   if(rail.style.top!==y)rail.style.top=y
  }
  layoutNow=()=>{
   if(dirty)collect()
   positionSpirit()
   const bounds=stage.getBoundingClientRect()
   const restoring=body.dataset.hudMode===world
   if(compact){
    const area=safeArea.getBoundingClientRect()
    const safe=residentFits(area,parts,restoring,touchDocks)
    touchSlots(area,!safe||body.hasAttribute('data-phone-chat'))
    return safe
   }
   positionRail(bounds)
   const resident=document.querySelector('#walletCluster:not([hidden])')
   let safe=resident?residentFits(bounds,parts,restoring):fits(restoring)
   // A wide calendar can be the reason fixed controls collide. Dismiss it
   // before deciding whether the collapsed HUD itself needs hiding.
   if(!safe&&active){
    closeAll()
    safe=resident?residentFits(bounds,parts,restoring):fits(restoring)
   }
   // Recompute reservations even when their panels are closed; an unsafe
   // viewport cannot be used to force a panel open programmatically.
   plan(bounds,parts,!safe)
   return safe
  }
  function measure(){
   frame=0
   const mode=layoutNow()?full:world
   if(mode!==body.dataset.hudMode||layersChanged)display(mode)
  }
  for(const type of ['resize','pageshow'])addEventListener(type,schedule,{signal})
  document.addEventListener('fullscreenchange',schedule,{signal})
  window.visualViewport?.addEventListener('resize',schedule,{signal})
  if(compact)window.visualViewport?.addEventListener('scroll',schedule,{signal})
  addEventListener('pagehide',event=>{
   if(event.persisted)return
   closeAll();slots.clear()
   life.abort()
   resize.disconnect()
   safeArea?.remove()
   changes.disconnect()
   attributes.disconnect()
   cancelAnimationFrame(frame)
  },{signal})
  schedule()
 }
})()
