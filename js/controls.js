// A physical wheel notch advances one preset. Coalesce high-frequency trackpad
// events so a single gesture does not skip the middle preset.
function discreteWheelZoom(stepZoom,blocked,now=()=>performance.now()){
 let last=-Infinity,direction=0
 return e=>{
  if(e.ctrlKey||e.metaKey)return
  e.preventDefault()
  if(blocked()||!Number.isFinite(e.deltaY)||!e.deltaY||Math.abs(e.deltaX||0)>Math.abs(e.deltaY))return
  const next=e.deltaY<0?1:-1,t=now()
  if(next===direction&&t-last<100)return
  last=t;direction=next
  stepZoom(next)
 }
}
// Pinch thresholds advance whole zoom stops, never fractional scale.
function pinchZoomDirection(distance,baseline){
 if(!(baseline>0)||!(distance>0))return 0
 return distance/baseline>=1.22?1:distance/baseline<=1/1.22?-1:0
}
function mapControls(){
 const releaseFollow=()=>{if(syncNightCamera())return;npcSystem?.control?.encounters?.manualCamera();npcSystem?.control?.link?.unfollow();npcSystem?.control?.camera.releaseFollow()}
 for(const el of $$('#places button')){
  el.addEventListener('click',e=>{
   if(!syncNightCamera())return
   e.preventDefault();e.stopImmediatePropagation()
   if(globalThis.islandChart?.handles(el.id)){
    if(el.id==='port')office.open(false)
    else islandChart.open(el.id==='village')
   }
  },true)
  el.addEventListener('click',releaseFollow)
  el.addEventListener('click',stopCameraSlide)
 }
 $('#visit').onclick=()=>visit();$('#return').onclick=leave
 $('#hideLibrary').onclick=()=>$('#library').hidden=true
 $('#close').onclick=()=>select(null)
 $('#fit').onclick=fullView;$('#village').onclick=villageView
 $('#port').onclick=()=>setCamera([-370,55],cameraZoom.publicBuilding())
 // Hai nút âm lượng chỉ do hệ thống âm thanh quản lý.
 const stepZoom=direction=>{
  releaseFollow()
  if(!desktopHUD)return zoomBy(1.38**direction)
  zoomToLevel(nextZoomLevel(direction))
 }
 $('#zoomIn').onclick=()=>stepZoom(1)
 $('#zoomOut').onclick=()=>stepZoom(-1)
 for(const stop of $$('#mapZoom [data-zoom-level]'))stop.onclick=()=>{
  releaseFollow()
  zoomToLevel(Number(stop.dataset.zoomLevel))
 }
 // Limit native gesture suppression to the map. Forms and sheets keep native scrolling.
 for(const type of ['touchmove','gesturestart','gesturechange']){
  view.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false})
 }
 const fingers=new Map(),xy=e=>[e.clientX,e.clientY]
 const activePlayer=()=>npcSystem?.control?.player??null
 // A pointer sequence belongs to the panel or tool that was open at press time.
 const surface=()=>draft||visiting||$('dialog[open],#library:not([hidden]),#resident:not([hidden]),#portInvite:not([hidden])')||buildingInteractions.target
 let tapRevision=0,revision=0
 const invalidateTap=()=>{revision++}
 document.addEventListener('pointerdown',e=>{if(e.target!==view)invalidateTap()},true)
 document.addEventListener('visibilitychange',invalidateTap)
 document.addEventListener('toggle',invalidateTap,true)
 window.addEventListener('blur',invalidateTap)
 // Chuột phải chỉ phát lệnh ở pointerup. contextmenu có thể đến trước hoặc sau tùy hệ điều hành.
 const gameplay=()=>shared&&!draft&&!visiting&&$('#library').hidden&&!$('dialog[open]')
 const targets=()=>shared&&desktopHUD?npcSystem?.targets:null
 let right,dismiss=false,swallow=false
 if(shared){
  // Nhấn phải trên vòng cũ cũng chọn lại điểm bản đồ. Chuột trái vẫn được bảng giữ riêng.
  document.addEventListener('pointerdown',e=>{
   if(e.button===2&&e.pointerType==='mouse'&&mapMenu.panel?.contains(e.target)&&gameplay())view.onpointerdown(e)
  })
  view.addEventListener('contextmenu',e=>{if(gameplay()&&e.pointerType!=='touch')e.preventDefault()})
  window.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   swallow=false
   if(!mapMenu.active||mapMenu.panel.contains(e.target)||e.target.closest('.languagePicker'))return
   mapMenu.close()
   if(e.target===view)dismiss=true
   else{
    swallow=true
    e.preventDefault();e.stopImmediatePropagation()
   }
  },true)
  window.addEventListener('click',e=>{
   if(!swallow||!e.detail)return
   swallow=false;e.preventDefault();e.stopImmediatePropagation()
  },true)
  window.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!e.isComposing&&!e.target.closest('.languagePicker')&&mapMenu.close()){
    e.stopImmediatePropagation();e.preventDefault()
   }
  },true)
  const clearPointer=()=>{targets()?.clear();right=null;dismiss=false;swallow=false;mapMenu.close(true)}
  window.addEventListener('blur',clearPointer)
  document.addEventListener('visibilitychange',clearPointer)
 }
 let start,drag=false,moving=false,offset,tapPlayer,tapSurface,pinchBase=0
 const tolerance=e=>mobileHUD&&e.pointerType==='touch'?10:4
 view.onpointerdown=e=>{
  if(e.pointerType==='mouse'&&e.button===2&&gameplay()){
   e.preventDefault()
   if(fingers.size||e.buttons&1)return
   mapMenu.close(true)
   const start=xy(e),picker=targets()
   const lock=picker?.begin(start)
   // Khóa cả trường hợp không có ai ở điểm nhấn, tránh bắt người vừa chạy ngang.
   const target=lock?(lock.actor?{kind:'character',actor:lock.actor}:mapSurface(start)):mapTarget(start)
   right={id:e.pointerId,start,revision,actor:activePlayer(),seat:npcSystem?.control?.link?.seat,picker,lock,target}
   if(e.isTrusted)view.setPointerCapture(e.pointerId)
   return
  }
  if(e.button!==0||right)return
  targets()?.clear()
  // A tap can retarget the actor during Find. Pan and zoom cancel via setCamera.
  if(!fingers.size){
   tapRevision=revision
   tapPlayer=activePlayer()
   tapSurface=surface()
  }
  if(shared&&!dismiss)office.dismissInvite()
  if(!dismiss&&(fingers.size||!npcSystem?.control?.encounters?.chatting&&cameraSlide!==npcSystem?.control?.camera.flight))stopCameraSlide()
  hoverHouse(null);if(shared)mapMenu.hoverPublic(null)
  if(e.isTrusted)view.setPointerCapture(e.pointerId)
  if(!fingers.size){
   start=xy(e);drag=false
   const q=worldAt(start)
   moving=!!draft&&polyDist(q,draft.parcel.polygon)<0&&(draft.locked||e.pointerType==='touch')
   if(moving)offset=minus(draft.parcel.center,q)
  }else{moving=false;drag=true}
  fingers.set(e.pointerId,xy(e))
  if(fingers.size===2)pinchBase=dist(...fingers.values())
 }
 const pointAt=pt=>{
  const picker=targets()
  const actor=picker&&!mapMenu.active?picker.move(pt):null
  const target=actor?{kind:'character',actor}:picker?mapSurface(pt):mapTarget(pt)
  if(!picker)npcSystem?.control?.highlight?.(target.actor)
  const cursor=target.kind==='ground'?(activePlayer()?npcSystem.control.cursor(pt):'grab'):
   target.house?undefined:'interact'
  hoverHouse(target.house||null,cursor)
  if(shared)mapMenu.hoverPublic(target)
 }
 view.onpointermove=e=>{
  const now=xy(e)
  if(right?.id===e.pointerId){if(dist(now,right.start)>4||e.buttons&1)right.drag=true;return}
  if(!fingers.has(e.pointerId)){
   if(e.pointerType==='mouse'&&draft&&!draft.locked&&!fingers.size)moveDraft(worldAt(now))
   else if(e.pointerType==='mouse'&&!fingers.size&&!draft&&!visiting&&$('#library').hidden&&!$('dialog[open]')){
    pointAt(now)
   }
   return
  }
  const prev=fingers.get(e.pointerId)
  if(dist(now,start)>tolerance(e))drag=true
  if(drag){if(shared)mapMenu.close();releaseFollow()}
  if(drag&&shared&&!mobileHUD)thoughts.moving()
  view.classList.toggle('drag',drag)
  if(fingers.size===2){
   const peer=[...fingers].find(([k])=>k!==e.pointerId)[1]
   if(mobileHUD){
    const distance=dist(now,peer),direction=pinchZoomDirection(distance,pinchBase)
    if(direction){pinchBase=distance;stepZoom(direction)}
   }else zoomBy(dist(now,peer)/Math.max(1,dist(prev,peer)),mid(now,peer),mid(prev,peer))
  }else if(drag&&fingers.size===1){
   if(moving&&draft){draft.locked=true;moveDraft(plus(worldAt(now),offset))}
   else if(!syncNightCamera()&&nightCamera.canPan){
    setCamera(plus(camera.pos,minus(prev,now),1/camera.scale))
   }
  }
  fingers.set(e.pointerId,now)
 }
 view.onpointerleave=()=>{if(!right){targets()?.clear();npcSystem?.control?.highlight?.(null)}hoverHouse(null);if(shared)mapMenu.hoverPublic(null)}
 view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>{
  if(right?.id===e.pointerId){
   const r=right
   right=null
   const valid=r.picker?r.picker.finish(r.lock)&&r.picker===targets():!targets()
   if(valid&&e.type==='pointerup'&&e.button===2&&!e.buttons&&!r.drag&&dist(xy(e),r.start)<=4&&gameplay()&&
     r.actor===activePlayer()&&r.seat===npcSystem?.control?.link?.seat&&revision===r.revision&&
     (!e.isTrusted||document.elementFromPoint(...xy(e))===view))mapMenu.context(xy(e),r.target)
   return
  }
  if(!fingers.delete(e.pointerId))return
  pinchBase=0
  if(!fingers.size){
   view.classList.remove('drag')
   if(!draft){
    if(e.type==='pointerup'&&e.pointerType==='mouse'&&!visiting&&$('#library').hidden&&document.elementFromPoint(...xy(e))===view)pointAt(xy(e))
    else gameCursor()
   }
  }
  if(dismiss){
   dismiss=false
   if(mobileHUD&&e.pointerType==='touch'&&e.type==='pointerup'&&!drag&&dist(xy(e),start)<=tolerance(e)&&tapRevision===revision&&tapPlayer===activePlayer()&&gameplay()&&(!e.isTrusted||document.elementFromPoint(...xy(e))===view)){
    const target=mapTarget(xy(e));if(target.kind!=='ground'&&(!target.house||completed(target.house)))mapMenu.context(xy(e),target)
   }
   return
  }
  // Discard a gesture spanning a change of owner, editor, dialog or sheet.
  if(tapRevision===revision&&!drag&&e.button===0&&e.type==='pointerup'&&dist(xy(e),start)<=tolerance(e)&&tapPlayer===activePlayer()&&tapSurface===surface()&&(!e.isTrusted||document.elementFromPoint(...xy(e))===view)){
   if(!$('#library').hidden)$('#library').hidden=true
   else if(draft)pin(worldAt(xy(e)))
   else if(!visiting&&!$('dialog[open]')){
    const pt=xy(e)
    if(mobileHUD&&e.pointerType==='touch'&&gameplay()){
     const target=mapTarget(pt)
     if(target.kind!=='ground'&&(!target.house||completed(target.house))){
      if(target.kind!=='character'&&npcSystem?.control?.encounters?.guard())return
      if(target.kind==='character'&&!npcSystem?.control?.ready)return
      npcSystem?.control?.cancelPreview();mapMenu.context(pt,target);return
     }
    }
    hit(pt,e.pointerType==='mouse')
   }
  }
 }
 view.addEventListener('wheel',discreteWheelZoom(stepZoom,()=>!desktopHUD||!!(draft||visiting||right||fingers.size||$('dialog[open],#library:not([hidden]),#resident:not([hidden]),#portInvite:not([hidden])'))),{passive:false})
 window.addEventListener('keydown',e=>{
  if($('dialog[open]'))return
  if(e.key==='Escape'&&!e.isComposing&&!$('#resident').hidden){hideJournal();return}
  if(e.target.matches('input,textarea,select'))return
  if(e.key==='Escape'&&!e.isComposing){
   if(buildingInteractions.close())return
   if(npcSystem?.control?.cancelPreview())return
   if(draft)cancelDraft()
   else if(visiting)leave()
   else {select(null);$('#library').hidden=true}
  }
  if(!draft)return
  if(e.key==='Shift'&&!shiftDown){shiftDown=true;moveDraft(draft.raw,true)}
  if(e.key==='Enter'){e.preventDefault();accept()}
  if(e.code==='KeyE'||e.code==='KeyQ')rotateDraft(step(draft.dir+(e.code==='KeyE'?1:-1)))
 })
 const unshift=()=>{if(shiftDown&&draft){shiftDown=false;moveDraft(draft.raw,true)}shiftDown=false}
 window.addEventListener('keyup',e=>{if(e.key==='Shift')unshift()})
 window.addEventListener('blur',unshift)
 window.addEventListener('resize',()=>{resizeScene();if(interiorActive())drawFloor()})
 window.visualViewport?.addEventListener('resize',resizeScene)
 if(window.ResizeObserver)new ResizeObserver(resizeScene).observe($('#stage'))
}
