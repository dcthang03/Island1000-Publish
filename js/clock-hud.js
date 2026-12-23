// HUD-01B đã dành hàng thứ hai cho đồng hồ. Chỉ cập nhật phần chữ có thay đổi.
function bindClockHUD(){
 const panel=$('#gameClock')
 if(!panel||panel.dataset.ready)return
 panel.dataset.ready='true'
 panel.classList.add('glass')
 panel.hidden=false
 panel.setAttribute('role','timer')
 panel.innerHTML='<strong>--:--</strong><span aria-hidden="true">·</span><small>Ngày —</small>'
 const digits=panel.firstElementChild,day=panel.lastElementChild
 const bar=$('#time'),buttons=[...bar.querySelectorAll('button')]
 const back=document.createElement('button')
 back.type='button'
 back.id='clockAuto'
 back.textContent='Tự động'
 back.title='Trở lại ánh sáng chung của đảo'
 back.hidden=true
 bar.append(back)
 let preview=null,timer,display,labels
 const fmt=m=>[Math.floor(m/60),m%60].map(x=>String(x).padStart(2,'0')).join(':')
 const owner=()=>{const {record,phase}=identity.current();return phase==='ready'&&record?.role==='owner'}
 function paint(){
  clearTimeout(timer)
  if(document.hidden)return
  const state=islandClock.read(),canPreview=owner()
  if(!canPreview)preview=null
  if(back.hidden===!!preview)back.hidden=!preview
  const revision=state?.config.revision,stamp=revision+'|'+canPreview
  if(labels!==stamp){
   labels=stamp
   for(const [i,b] of buttons.entries()){
    const starts=state?.config.starts
    b.title=hours[b.id][0]+(starts?' · '+fmt(starts[i])+' – '+fmt(starts[(i+1)%4]):'')+
      (canPreview?' · Xem thử trên máy này':'')
    b.setAttribute('aria-label',b.title)
    b.setAttribute('aria-disabled',String(!canPreview))
   }
  }
  let changing=false
  if(state){
   const {minute,day:n,config:c,multiplier}=state
   const id=[revision,n,minute].join('|')
   if(id!==display){
    display=id
    const hhmm=fmt(minute),label='Ngày '+n
    if(digits.textContent!==hhmm)digits.textContent=hhmm
    if(day.textContent!==label)day.textContent=label
    panel.title=hhmm+' · '+label+' · ×'+multiplier.toLocaleString('vi-VN')+
     ' · Một ngày đảo bằng '+c.realHoursPerGameDay+' giờ thực'+(c.paused?' · Đã tạm dừng':'')+
     (c.lightingMode==='MANUAL'?' · Ánh sáng cố định':'')
    panel.setAttribute('aria-label',panel.title)
   }
   changing=dayNight.apply(state,preview)
  }
  timer=setTimeout(paint,changing?100:250)
 }
 for(const b of buttons)b.onclick=()=>{if(owner()&&islandClock.config){preview=b.id;paint()}}
 back.onclick=()=>{preview=null;paint()}
 for(const event of ['pointerdown','pointerup','click','dblclick','contextmenu','wheel']){
  $('#hudTime').addEventListener(event,e=>e.stopPropagation())
 }
 const pause=()=>clearTimeout(timer)
 document.addEventListener('visibilitychange',paint)
 addEventListener('pagehide',pause)
 addEventListener('pageshow',paint)
 paint()
}
