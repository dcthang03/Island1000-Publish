// HUD-05. Desktop resident controls live for exactly one verified identity.
const icons={
 gear:'M10 2h4l.6 2.5 2.1.9 2.2-1.3 2.9 3-1.3 2.1.8 2.1 2 .6v3.3l-2.4.5-.9 2 1.1 2-2.7 2.7-2-1.2-2.2.8-.5 2H10l-.6-2.3-2.1-.9-2 1.1-2.7-2.8 1.2-2.1-.8-2-2.1-.6v-3.4l2.3-.6.8-2.1L3 6.2l2.7-2.6L8 4.8l1.5-.5z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-1c0-7 16-7 16 0v1',
 logout:'M11 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h6m-1-8h11m-5-5 5 5-5 5'
}
const icon=id=>'<svg viewBox="-1 -1 26 27" aria-hidden="true"><path d="'+icons[id]+'"/></svg>'

export function characterMenu(view,session){
 const {group}=view.portrait,{signal}=session.life
 const avatar=group.querySelector('#captainControl')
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
 group.append(gear,panel)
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
 for(const name of ['pointerdown','pointerup','pointercancel','click','contextmenu'])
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
 for(const el of [dialog,panel,gear,avatar])for(const event of ['pointerdown','pointerup','click','dblclick','wheel','keyup','keydown','contextmenu'])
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
  document.body.classList.remove('leavingIsland')
 },{once:true})
 return {close,confirm}
}
