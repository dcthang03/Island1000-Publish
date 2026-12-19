function mobileSheet(panel){
 const query=matchMedia('(max-width:767px) and (orientation:portrait)')
 const grip=$('#grip'),viewport=window.visualViewport
 let drag,expanded=false
 function setHeight(full){
  expanded=full
  panel.dataset.sheet=full?'expanded':'preview'
  document.body.classList.toggle('expanded-sheet',full&&query.matches)
  grip.setAttribute('aria-expanded',String(full))
  grip.setAttribute('aria-label',full?'Thu gọn hồ sơ':'Mở rộng hồ sơ')
 }
 function release(){
  if(drag&&grip.hasPointerCapture(drag.id))grip.releasePointerCapture(drag.id)
  drag=null
  panel.style.removeProperty('transform')
  panel.classList.remove('pulling')
 }
 function reset(){
  release()
  setHeight(false)
  panel.style.removeProperty('--keyboard')
  panel.style.removeProperty('--available')
  panel.classList.remove('typing')
 }
 grip.onpointerdown=ev=>{
  if(drag||ev.button!==0)return
  grip.setPointerCapture(ev.pointerId)
  drag={id:ev.pointerId,y:ev.clientY}
  panel.classList.add('pulling')
 }
 grip.onpointermove=ev=>{
  if(!drag||drag.id!==ev.pointerId)return
  const dy=ev.clientY-drag.y
  panel.style.transform='translateY('+Math.max(-20,dy*.8)+'px)'
 }
 grip.onpointerup=ev=>{
  if(!drag||drag.id!==ev.pointerId)return
  const dy=ev.clientY-drag.y
  release()
  if(dy>42&&!expanded)hideJournal()
  else if(Math.abs(dy)<6)setHeight(!expanded)
  else if(Math.abs(dy)>30)setHeight(dy<0)
 }
 grip.onpointercancel=grip.onlostpointercapture=release
 grip.onclick=ev=>{if(ev.detail===0)setHeight(!expanded)}
 query.addEventListener('change',()=>{reset();stopCameraSlide()})
 function fitInput(){
  if(panel.hidden||!query.matches||!viewport)return
  const input=document.activeElement
  const editing=panel.contains(input)&&input.matches('textarea,input')
  panel.classList.toggle('typing',editing&&viewport.height<550)
  const inset=editing?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0
  panel.style.setProperty('--keyboard',inset+'px')
  panel.style.setProperty('--available',editing?viewport.height+'px':'100dvh')
  if(editing){
   setHeight(true)
   input.closest('form').scrollIntoView({block:'nearest'})
  }
 }
 panel.addEventListener('focusin',()=>requestAnimationFrame(fitInput))
 panel.addEventListener('focusout',()=>requestAnimationFrame(fitInput))
 // Keep the keyboard and form still between a tap's synthetic mousedown and click.
 panel.addEventListener('mousedown',event=>{
  const form=event.target.closest('form')
  if(query.matches&&form?.contains(document.activeElement)&&event.target.closest('button'))event.preventDefault()
 })
 viewport?.addEventListener('resize',fitInput)
 viewport?.addEventListener('scroll',fitInput)
 return {reset,release,get mobile(){return query.matches}}
}
