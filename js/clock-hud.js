// CLOCK-01. This bar only reflects the server clock, including for owners.
function bindClockHUD(){
 const panel=$('#gameClock')
 if(!panel||panel.dataset.ready)return
 panel.dataset.ready='true'
 panel.classList.add('glass')
 panel.hidden=false
 panel.setAttribute('role','timer')
 panel.innerHTML='<strong>--:--</strong><span aria-hidden="true">·</span><small>Ngày —</small>'
 const digits=panel.firstElementChild,day=panel.lastElementChild
 const buttons=[...$('#time').querySelectorAll('button')]
 for(const b of buttons){
  b.disabled=true
  b.setAttribute('aria-disabled','true')
 }
 let timer,display,labels
 const fmt=m=>[Math.floor(m/60),m%60].map(x=>String(x).padStart(2,'0')).join(':')
 function paint(){
  clearTimeout(timer)
  if(document.hidden)return
  const state=islandClock.read(),stamp=islandLocale.lang+'|'+state?.config.revision
  if(labels!==stamp){
   labels=stamp
   for(const [i,b] of buttons.entries()){
    const starts=state?.config.starts
    b.title=islandLocale.text(hours[b.id][0])+(starts?' · '+fmt(starts[i])+' – '+fmt(starts[(i+1)%4]):'')
    b.setAttribute('aria-label',b.title)
   }
  }
  let changing=false
  if(state){
   const {minute,day:n,config:c,multiplier}=state
   const id=[stamp,n,minute,Math.floor(state.serverTime/60000)].join('|')
   if(id!==display){
    display=id
    const en=islandLocale.lang==='en',hhmm=fmt(minute),label=(en?'Day ':'Ngày ')+n
    digits.textContent=hhmm;day.textContent=label
    panel.title=hhmm+' · '+label+' · ×'+multiplier.toLocaleString(islandLocale.locale)+' · '+
     (en?'Island day in real hours · '+c.realHoursPerGameDay:'Một ngày đảo bằng '+c.realHoursPerGameDay+' giờ thực')
    const civil=new Intl.DateTimeFormat(en?'en-GB':'vi-VN',{timeZone:'Asia/Ho_Chi_Minh',
     weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    panel.title+='\n'+(en?'Real time':'Giờ thực')+' · '+civil.format(state.serverTime)+' GMT+7'
    panel.setAttribute('aria-label',panel.title)
   }
   changing=dayNight.apply(state)
  }
  timer=setTimeout(paint,changing?100:250)
 }
 for(const event of ['pointerdown','pointerup','click','dblclick','contextmenu','wheel']){
  $('#hudTime').addEventListener(event,e=>{e.stopPropagation();if(event==='contextmenu')e.preventDefault()})
 }
 document.addEventListener('visibilitychange',paint)
 addEventListener('pagehide',()=>clearTimeout(timer))
 addEventListener('pageshow',paint)
 addEventListener('languagechange',paint)
 paint()
}
