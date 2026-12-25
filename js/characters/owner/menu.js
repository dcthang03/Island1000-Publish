// HUD-05. Resident controls live for exactly one verified identity.
const icons={
 gear:'M10 2h4l.6 2.5 2.1.9 2.2-1.3 2.9 3-1.3 2.1.8 2.1 2 .6v3.3l-2.4.5-.9 2 1.1 2-2.7 2.7-2-1.2-2.2.8-.5 2H10l-.6-2.3-2.1-.9-2 1.1-2.7-2.8 1.2-2.1-.8-2-2.1-.6v-3.4l2.3-.6.8-2.1L3 6.2l2.7-2.6L8 4.8l1.5-.5z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-1c0-7 16-7 16 0v1',
 logout:'M11 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h6m-1-8h11m-5-5 5 5-5 5'
}
const icon=id=>'<svg viewBox="-1 -1 26 27" aria-hidden="true"><path d="'+icons[id]+'"/></svg>'

// Keep a 44px target outside the portrait and wallet. The phone can hide
// the whole header (including its focus tree) during chat or at small heights.
function positionPhone({left,top,right,bottom,collapsed},group,gear,panel,dialog){
 const dock=group.getBoundingClientRect(),bar=document.querySelector('#mpBar')?.getBoundingClientRect()
 collapsed=collapsed||!dock.width
 const x=collapsed?left:Math.min(right-44,Math.max(left,dock.right+6))
 let y=collapsed?top:Math.max(top,dock.top)
 if(!collapsed&&bar?.width&&x+44>bar.left&&bar.bottom>y&&bar.top<y+44)y=bar.bottom+4
 y=Math.max(top,Math.min(bottom-44,y))
 Object.assign(gear.style,{left:x+'px',top:y+'px'})
 Object.assign(dialog.style,{left:(left+right)/2+'px',top:(top+bottom)/2+'px',
  maxWidth:right-left+'px',maxHeight:bottom-top+'px'})
 const width=Math.min(216,right-x>=196?right-x:right-left)
 // Prefer the clear space beside the portrait. On a short keyboard viewport
 // keep the menu scrollable beside the gear instead of clipping the last row.
 const beside=bottom-y<210&&right-x-50>=width
 const px=beside?x+50:Math.min(x,right-width)
 let py=beside?y:y+50
 if(!collapsed&&!beside){
  const time=document.querySelector('#hudTime')?.getBoundingClientRect()
  for(const r of [time,bar])if(r?.width&&px<r.right&&px+width>r.left&&r.bottom+6>py&&r.bottom+164<=bottom)py=r.bottom+6
 }
 if(!collapsed&&px<dock.right&&bottom-py>300){
  const vessel=document.getElementById('aiSpirit')?.getBoundingClientRect()
  py=Math.min(bottom-158,Math.max(py,dock.bottom+8,(vessel?.bottom||0)+12))
 }
 const height=Math.min(158,bottom-py)
 if(width<160||height<60)return null
 Object.assign(panel.style,{left:px+'px',top:py+'px',width:width+'px',maxHeight:height+'px'})
 return {left:px,top:py,width,height}
}

export function characterMenu(view,session){
 const {group}=view.portrait,{signal}=session.life
 const avatar=group.querySelector('#captainControl')
 const phone=document.body.dataset.device==='iphone'
 const host=phone?document.createElement('div'):group
 const gear=document.createElement('button'),panel=document.createElement('div')
 const dialog=document.createElement('dialog')
 gear.id='characterGear';gear.type='button';gear.innerHTML=icon('gear')
 panel.id='characterMenu';panel.hidden=true;panel.translate=false
 panel.setAttribute('role','group')
 panel.setAttribute('aria-label','Character Menu')
 dialog.id='characterLogout';dialog.translate=false
 dialog.setAttribute('role','alertdialog')
 dialog.setAttribute('aria-labelledby','characterExitTitle')
 dialog.setAttribute('aria-describedby','characterExitMessage')
 dialog.innerHTML='<div class="exitIcon">'+icon('logout')+'</div>'+
  '<h2 id="characterExitTitle">Logout Character?</h2>'+
  '<p id="characterExitMessage">Your progress will be saved before leaving the island.</p>'+
  '<p role="status" aria-live="polite"></p><div class="exitButtons">'+
  '<button type="button" autofocus>Cancel</button><button type="button">Logout</button></div>'
 const [cancel,submit]=dialog.querySelectorAll('button'),status=dialog.querySelector('[role=status]')
 let busy=false,saved=false,trigger=avatar
 const slot=islandHUDLayout.register({panel,anchor:avatar,container:group,maxWidth:216,minWidth:196,
  touchRect:phone?area=>positionPhone(area,group,gear,panel,dialog):null,
  maxHeight:144,minHeight:144,offset:160,signal,dismiss:close})
 function close(){
  panel.hidden=true
  for(const button of [avatar,gear])button.setAttribute('aria-expanded','false')
  slot.release()
 }
 function toggle(event){
  if(!panel.hidden){close();return}
  if(!view.link?.active||!slot.open())return
  trigger=event.currentTarget
  panel.hidden=false
  for(const button of [avatar,gear])button.setAttribute('aria-expanded','true')
  if(!event.detail)panel.querySelector('button')?.focus({preventScroll:true})
 }
 function confirm(){
  if(dialog.open||busy||!session.live())return
  close()
  status.textContent=''
  dialog.showModal()
  cancel.focus({preventScroll:true})
 }
 function item(name,key,run){
  const button=document.createElement('button')
  button.type='button';button.dataset.command=key
  button.innerHTML=icon(key)+'<span>'+name+'</span>'
  button.onclick=()=>{close();trigger.focus({preventScroll:true});run()}
  panel.append(button)
 }
 if(typeof office!=='undefined'&&office.open)item('Character Profile','profile',()=>office.open(false,'logo'))
 const audio=document.querySelector('#audio')
 if(audio&&document.getElementById('soundPanel'))item('Settings','gear',()=>audio.click())
 item('Logout Character','logout',confirm)
 for(const button of [avatar,gear]){
  button.title=button===gear?'Settings':'Character Menu'
  button.setAttribute('aria-label',button.title)
  button.setAttribute('aria-controls',panel.id)
  button.setAttribute('aria-expanded','false')
  button.onclick=toggle
 }
 if(phone){
  host.id='characterAccess'
  host.hidden=group.hidden||!view.link?.active
  // Keep the dismissal tap on the shield until Safari has emitted its click.
  const shield=document.createElement('div')
  shield.className='characterShield'
  shield.onclick=e=>{e.stopPropagation();close()}
  host.append(shield)
  document.body.append(host)
 }
 host.append(gear,panel)
 document.body.append(dialog)
 const inside=target=>[avatar,gear,panel].some(el=>el.contains(target))
 // Eat the dismissal gesture on the map, including the matching up/contextmenu.
 let swallowed=null
 function outside(e){
  if(e.type==='pointerdown'){
   swallowed=null
   if(panel.hidden||inside(e.target))return
   close()
   if(!e.target.closest('#stage'))return
   swallowed=e.pointerId
  }else if(swallowed===null||e.pointerId!=null&&e.pointerId!==swallowed)return
  e.stopImmediatePropagation()
  e.preventDefault()
  if(e.type==='pointercancel'||e.type==='click')swallowed=null
 }
 if(!phone)for(const name of ['pointerdown','pointerup','pointercancel','click','contextmenu'])
  window.addEventListener(name,outside,{capture:true,signal})
 window.addEventListener('keydown',e=>{
  if(panel.hidden)return
  if(e.key==='Escape'){
   e.preventDefault();e.stopImmediatePropagation()
   close();trigger.focus({preventScroll:true})
  }else if(inside(e.target)&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation()
   const items=[...panel.children],i=items.indexOf(e.target),n=items.length
   items[e.key==='Home'?0:e.key==='End'?n-1:e.key==='ArrowDown'?(i+1)%n:i<1?n-1:i-1].focus()
  }
 },{capture:true,signal})
 document.addEventListener('focusin',e=>{if(!panel.hidden&&!inside(e.target))close()},{signal})
 for(const el of [dialog,panel,gear,avatar])for(const event of ['pointerdown','pointerup','click','dblclick','wheel','keyup','keydown','contextmenu','touchstart','touchend','touchmove'])
  el.addEventListener(event,e=>{e.stopPropagation();if(event==='contextmenu')e.preventDefault()},{signal})
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 cancel.onclick=()=>{if(!busy)dialog.close()}
 dialog.onclose=()=>{
  if(signal.aborted)return
  if(saved){
   saved=false
   view.link.parked=false
   view.link.restart(true)
  }else trigger.focus({preventScroll:true})
 }
 submit.onclick=async()=>{
  if(busy||!session.live())return
  busy=submit.disabled=cancel.disabled=true
  dialog.setAttribute('aria-busy','true')
  status.textContent=saved?'Signing out...':'Saving character...'
  const link=view.link
  try{
   if(!saved)await link.saveAndLeave()
   if(!session.live()||view.link!==link)return
   saved=true
   document.body.classList.add('leavingIsland')
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    await new Promise(resolve=>setTimeout(resolve,220))
   if(!session.live()||view.link!==link)return
   await identity.logout()
   if(!globalThis.IslandEntryAuthClient)location.replace('/?entry=login')
  }catch{
   document.body.classList.remove('leavingIsland')
   if(signal.aborted)return
   status.textContent=saved?'Character saved. Sign-out failed. Please retry.':
    'Could not confirm the save. Check your connection and retry.'
   busy=cancel.disabled=submit.disabled=false
   dialog.removeAttribute('aria-busy')
   submit.focus({preventScroll:true})
  }
 }
 signal.addEventListener('abort',()=>{
  dialog.close();dialog.remove();panel.remove();gear.remove()
  if(phone)host.remove()
  document.body.classList.remove('leavingIsland')
 },{once:true})
 return {close,confirm,sync(show){
  if(phone&&host.hidden===show)host.hidden=!show
  if(!show&&!panel.hidden)close()
 }}
}
