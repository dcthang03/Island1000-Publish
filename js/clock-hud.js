// CLOCK-03 · The scene, dial and countdown share one server-time reading.
function lightCountdown(light,en){
 if(!light)return en?'Syncing…':'Đang đồng bộ…'
 const night=light.phase==='DAY',ms=light.remaining
 const mins=Math.ceil(ms/60000),h=Math.floor(mins/60),m=mins%60
 const duration=ms<60000?Math.ceil(ms/1000)+(en?'s':' giây'):
  [h?h+(en?'h':' giờ'):'',m?m+(en?'m':' phút'):''].filter(Boolean).join(' ')
 return en?(night?'Nightfall in ':'Daylight in ')+duration:
  duration+(night?' nữa trời tối':' nữa trời sáng')
}
function bindClockHUD(){
 const panel=$('#gameClock')
 if(!panel||panel.dataset.ready)return
 panel.dataset.ready='true'
 panel.classList.add('glass')
 panel.hidden=false
 panel.translate=false
 panel.setAttribute('role','timer')
 panel.setAttribute('aria-live','off')
 panel.innerHTML='<div class="lightScale" aria-hidden="true">'+
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.7"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1m0-15.6-2.1 2.1M6.3 17.7l-2.1 2.1"/></svg>'+
  '<div class="lightTrack"><i hidden></i></div>'+
  '<svg viewBox="0 0 24 24"><path d="M20.9 14.4A9.3 9.3 0 0 1 9.6 3.1a9.4 9.4 0 1 0 11.3 11.3Z"/></svg></div>'+
  '<span aria-hidden="true"></span>'
 const label=panel.lastElementChild,dot=panel.querySelector('i')
 let timer,position,lastLabel
 function paint(){
  clearTimeout(timer)
  if(document.hidden)return
  const state=islandClock.read(),light=state?.light
  const text=lightCountdown(light,islandLocale.lang==='en')
  if(lastLabel!==text){
   label.textContent=lastLabel=text
   panel.setAttribute('aria-label',text)
  }
  let delay=500
  if(light){
   if(panel.dataset.phase!==light.phase)panel.dataset.phase=light.phase
   const next=light.position.toFixed(3)+'%'
   if(dot.hidden)dot.hidden=false
   if(position!==next)dot.style.left=position=next
   const changing=dayNight.apply(state)
   delay=Math.min(changing?50:500,light.remaining,light.remaining%1000||1000)
  }else{
   if(!dot.hidden)dot.hidden=true
   void islandClock.request()
  }
  timer=setTimeout(paint,Math.max(1,Math.ceil(delay)))
 }
 for(const event of ['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','contextmenu','wheel']){
  $('#hudTime').addEventListener(event,e=>{
   e.stopPropagation()
   if(event==='contextmenu'||event==='wheel')e.preventDefault()
  },{passive:false})
 }
 function wake(){
  if(!document.hidden)void islandClock.request(true)
  paint()
 }
 document.addEventListener('visibilitychange',wake)
 addEventListener('pagehide',()=>clearTimeout(timer))
 addEventListener('pageshow',wake)
 addEventListener('online',wake)
 addEventListener('languagechange',paint)
 paint()
}
