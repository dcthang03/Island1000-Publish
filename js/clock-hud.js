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
// CLOCK-02 civil time uses the exact same compensated sample as the light bar.
const clockCivil=(()=>{
 const common={timeZone:'Asia/Ho_Chi_Minh',hourCycle:'h23',weekday:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}
 const vi=new Intl.DateTimeFormat('vi-VN',{...common,month:'2-digit',day:'2-digit'})
 const en=new Intl.DateTimeFormat('en-GB',{...common,month:'long',day:'numeric'})
 return (ms,english)=>{
  if(!Number.isFinite(ms))return {date:'—',time:'—'}
  const p=Object.fromEntries((english?en:vi).formatToParts(ms).map(({type,value})=>[type,value]))
  const date=english?p.weekday+', '+p.day+' '+p.month+' '+p.year:p.weekday+', '+p.day+'/'+p.month+'/'+p.year
  return {date,time:p.hour+':'+p.minute+' · GMT+7'}
 }
})()

function clockDetails(panel){
 const tip=document.createElement('div')
 tip.id='clockDetails'
 tip.hidden=true
 tip.translate=false
 tip.setAttribute('role','tooltip')
 tip.innerHTML='<small></small><strong><span></span></strong><div></div><div></div>'
 const [name,cycle,date,time]=tip.children
 const site=document.querySelector('meta[property="og:site_name"]')?.content||''
 const number=cycle.firstElementChild
 for(const icon of panel.querySelectorAll('.lightScale svg')){
  const svg=icon.cloneNode(true)
  svg.setAttribute('aria-hidden','true')
  cycle.insertBefore(svg,number)
 }
 panel.after(tip)
 panel.tabIndex=0
 panel.setAttribute('aria-describedby',tip.id)
 const show=()=>{tip.hidden=false}
 const hide=()=>{tip.hidden=true}
 for(const node of [panel,tip]){
  node.addEventListener('pointerenter',show)
  node.addEventListener('pointerleave',e=>{
   if(document.activeElement===panel)return
   if(e.relatedTarget instanceof Node&&(panel.contains(e.relatedTarget)||tip.contains(e.relatedTarget)))return
   hide()
  })
  // A click on the readout must not pin keyboard focus to it.
  node.addEventListener('mousedown',e=>e.preventDefault())
 }
 panel.addEventListener('focus',show)
 panel.addEventListener('blur',hide)
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!tip.hidden){
   hide()
   e.preventDefault()
   e.stopPropagation()
  }
 },true)
 let last
 return (state,english)=>{
  const light=state?.light,ms=state?.serverTime
  const title=islandClock.islandName||site
  if(name.textContent!==title)name.textContent=title
  const key=[english,Math.floor(ms/60000),light?.phase,light?.cycleNumber].join('/')
  if(last===key)return
  last=key
  const civil=clockCivil(ms,english)
  tip.dataset.phase=light?.phase??''
  number.textContent=(english?'Cycle ':'Chu kỳ ')+(light?.cycleNumber??'—')
  date.textContent=civil.date
  time.textContent=civil.time
 }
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
 const details=clockDetails(panel)
 let timer,position,lastLabel
 function paint(){
  clearTimeout(timer)
  if(document.hidden)return
  const state=islandClock.read(),light=state?.light
  details(state,islandLocale.lang==='en')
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
