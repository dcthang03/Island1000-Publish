export function createPortrait(name,toggle){
 const button=document.createElement('button')
 button.id='captainControl'
 button.type='button'
 button.setAttribute('aria-label','Điều khiển '+name)
 button.setAttribute('aria-pressed','false')
 button.title=name
 const portrait=new Image()
 portrait.alt=''
 portrait.draggable=false
 portrait.src=new URL('../../../assets/characters/captain-portrait.webp',import.meta.url)
 button.append(portrait)
 button.onclick=toggle
 document.body.append(button)
 return button
}

// Capture map gestures only while controlling an actor. A drag or pinch is
// never a destination. Leave the header, dialogs and audio controls alone.
export function captureMap(tap,signal){
 const fingers=new Set()
 let start
 const listen=(type,handler)=>view.addEventListener(type,e=>{
  e.stopImmediatePropagation()
  if(e.cancelable)e.preventDefault()
  handler?.(e,[e.clientX,e.clientY])
 },{capture:true,passive:false,signal})
 listen('wheel')
 listen('pointerdown',(e,pt)=>{
  if(e.button!==0)return
  if(e.isTrusted)view.setPointerCapture(e.pointerId)
  start=fingers.size?null:pt
  fingers.add(e.pointerId)
 })
 listen('pointermove',(e,pt)=>{
  if(start&&fingers.has(e.pointerId)&&dist(start,pt)>6)start=null
 })
 for(const type of ['pointercancel','lostpointercapture','pointerup']){
  listen(type,(e,pt)=>{
   if(!fingers.delete(e.pointerId))return
   if(type==='pointerup'&&start&&dist(start,pt)<=6)tap(pt)
   start=null
  })
 }
}
