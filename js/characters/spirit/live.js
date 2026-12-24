const fmt=n=>Number(n.toFixed(2)).toString()
const px=n=>n+'px'
const messages={
 location:['Hãy vào đúng nhà và đến gần bình.','Enter your home and approach the vessel.'],
 busy:['Đang thực hiện thao tác.','Action in progress.'],
 ownership:['Bạn không có quyền sử dụng bình này.','This vessel belongs to another home.'],
 cooldown:['Đang chờ hết thời gian hồi.','Please wait for the cooldown.'],
 empty:['Bình không đủ SPIRIT.','Not enough SPIRIT.'],
 full:['Energy đã đầy.','Energy is full.'],
 capacity:['Bình không còn đủ chỗ.','Not enough capacity.'],
 cancel:['Đã dừng tương tác.','Interaction cancelled.'],
 route:['Chưa tìm được đường về nhà.','No route home.'],
 inhale:['Đã hít SPIRIT.','SPIRIT inhaled.'],
 refill:['Đã bổ sung SPIRIT.','SPIRIT refilled.'],
 primary:['Đã đổi bình trên HUD.','HUD vessel changed.']
}

export function liveSpirit(el,tip,glass,t,signal,send){
 let packet,chosen,opened,last=0,room,info='',current,hadLive=false
 const panel=document.createElement('div')
 panel.className='spiritEnergy'
 panel.hidden=true
 panel.innerHTML='<div><b>Spirit Energy</b><strong></strong></div><div class="spiritTrack" role="meter" aria-label="Spirit Energy"><i></i></div><div><span></span><small></small></div>'
 el.append(panel)
 function paint(preview,renderer){
  const s=packet?.snapshot
  if(!s){
   if(hadLive){el.hidden=true;panel.hidden=true}
   return
  }
  hadLive=true
  const {visual:v,reservoir:r,energy}=s.config,h=s.houses[0],pct=s.energy*100/energy.maximum
  const level=h?h.amount/h.capacity:0,low=h&&level*100<=r.low,critical=h&&level*100<=r.critical
  el.dataset.live='true';el.hidden=!v.hudEnabled
  Object.assign(el.style,{left:px(v.positionX),top:px(80+v.positionY),transform:'scale('+v.scale+')',gap:'4px '+px(v.gap),fontSize:px(v.fontSize)})
  const color=low?v.warningColor:v.liquidColor
  el.style.setProperty('--sp-liquid',color)
  el.style.setProperty('--sp-border',critical?v.warningColor:v.borderColor)
  el.style.setProperty('--sp-fill',100*(preview??level)+'%')
  glass.hidden=!r.enabled
  glass.dataset.asset=r.asset
  Object.assign(glass.style,{width:px(v.reservoirWidth),height:px(v.reservoirHeight)})
  renderer?.style?.(v,color)
  const value=el.querySelector('.spiritValue')
  value.hidden=!v.showPercentage||!r.enabled
  value.querySelector('strong').style.color=low?v.warningColor:v.liquidColor
  if(!h&&preview==null)value.querySelector('strong').textContent='—'
  panel.hidden=false;panel.style.width=px(v.barWidth)
  panel.querySelector('strong').textContent=v.showPercentage?fmt(pct)+'%':''
  panel.querySelector('span').textContent=v.showStatus?t(s.band.nameVi,s.band.name):''
  panel.querySelector('small').textContent=v.showNumeric?fmt(s.energy)+' / '+energy.maximum:''
  const track=panel.children[1]
  track.setAttribute('aria-valuenow',fmt(pct))
  Object.assign(track.style,{height:px(v.barHeight),borderRadius:px(v.barRadius),background:v.barBackground,borderColor:v.barBorder})
  Object.assign(track.firstChild.style,{transition:'width '+(pct>last?v.increaseMs:v.decreaseMs)+'ms ease, background-color '+v.colorMs+'ms',width:pct+'%',backgroundColor:s.band.color})
  last=pct
  tip.hidden=!v.showTooltip
  if(preview==null){
   tip.children[0].textContent=t('Bình SPIRIT tại nhà','Home Spirit Reservoir')+(h?' · #'+h.number:'')
   tip.children[1].textContent=h?t('Hiện có','Current Capacity')+' '+fmt(h.amount)+'\n'+t('Dung tích tối đa','Maximum Capacity')+' '+h.capacity:t('Chưa sở hữu nhà','No home assigned')
   tip.children[2].textContent=h?t('Còn lại','Remaining Percentage')+' '+fmt(level*100)+'%\n'+t('Số lần hít','Available Inhalations')+' '+h.available:''
   glass.setAttribute('aria-label',tip.innerText)
  }
  draw()
 }
 function draw(){
  room?.remove()
  const s=packet?.snapshot,h=s?.houses.find(h=>h.house===current)
  if(!h||!s.config.reservoir.enabled||!document.querySelector('#room')?.open)return
  const {reservoir:r,inhale:i,refill:f,energy:e}=s.config
  const box=room=document.createElement('section')
  box.id='spiritStation';box.translate=false;box.dataset.placement=r.placement
  const inside=packet.inside===current,busy=packet.task
  const button=(label,task,disabled=false)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=label;b.disabled=!!(task&&busy||disabled)
   b.onclick=()=>{
    if(!task){chosen=!chosen;draw();return}
    info=''
    send({task,house:current,request:crypto.randomUUID()})
   }
   box.append(b)
   return b
  }
  const vessel=button('SPIRIT · '+fmt(h.amount)+' / '+h.capacity)
  vessel.setAttribute('aria-expanded',String(!!chosen))
  const icon=document.createElement('i')
  icon.style.background='linear-gradient(to top,'+s.config.visual.liquidColor+' '+100*h.amount/h.capacity+'%,#f5fbff21 0)'
  vessel.prepend(icon)
  if(chosen){
   const label=document.createElement('span')
   const charge=Math.min(i.cost,h.amount)
   const recovery=Math.min(e.maximum-s.energy,i.recovery*charge/i.cost)
   label.textContent=busy?(busy==='enter'?t('Đang về nhà…','Coming home…'):busy==='inhale'?t('Đang hít…','Inhaling…'):t('Đang bổ sung…','Refilling…')):
    (info?info+' · ':'')+(!inside?t('Xem nội thất · Chưa vào nhà','Preview · Outside home'):t('Hồi phục','Recovery')+' +'+fmt(h.available?recovery:0)+' · −'+fmt(h.available?charge:0)+' SPIRIT')
   box.append(label)
   if(!inside)button(t('Đi về và vào nhà','Walk home and enter'),'enter',!r.interaction)
   else{
    button(t('Hít SPIRIT','Inhale SPIRIT')+' · '+i.duration+'s','inhale',!i.enabled||!r.interaction||!h.available||recovery<=0||s.energy<i.minimum)
    if(f.enabled&&f.source==='test'&&f.testEnabled)button(t('Nạp thử','Test refill')+' +'+fmt(Math.min(f.amount,h.capacity-h.amount)),'refill',h.amount===h.capacity||!f.partial&&f.amount>h.capacity-h.amount)
   }
   if(s.houses[0]!==h)button(t('Đặt làm bình chính','Set as primary'),'primary')
  }
  document.querySelector('#room').append(box)
 }
 function exit(){
  if(current&&(packet?.inside===current||packet?.task))send({task:'exit',house:current,request:crypto.randomUUID()})
  chosen=false;info='';current=null;draw()
 }
 addEventListener('spirit-floor',event=>{
  if(!event.detail){exit();return}
  current=event.detail
  const dialog=document.querySelector('#room')
  if(dialog&&opened!==dialog){opened=dialog;dialog.addEventListener('close',exit,{signal})}
  draw()
 },{signal})
 signal.addEventListener('abort',()=>room?.remove(),{once:true})
 return {paint,
  read(id){
   if(packet?.instance!==id||!packet.snapshot)return null
   const h=packet.snapshot.houses[0]
   return {instanceId:id,spiritLevel:h?h.amount/h.capacity:0}
  },
  receive(p){
   packet=p
   if(!p){current=null;chosen=false;info='';room?.remove();return}
   const code=p.error||p.done
   info=code?t(...(messages[code]??['Không thể thực hiện. Hãy thử lại.','Unable to complete. Try again.'])):''
   if(p.done&&p.snapshot?.config[p.done]?.sound){
    islandAudio.effect('house-click',p.snapshot.config[p.done].volume??1)
   }
  }
 }
}
