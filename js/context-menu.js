'use strict'
// Một bảng cho toàn bản đồ. Dữ liệu từ CAR, nhà và người chơi chỉ được đưa vào nút bằng textContent.
const mapMenu=(()=>{
 let panel,current,fade,observer
 const buildings=new Map()
 const paths={
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 5 0 0 1 16 0v2',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.4',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  eye:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  walk:'M15 4a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 1 1 15 4M5 12l3-4 5-1 3 5 4 1m-8-5-2 7 5 2 1 5m-6-7-2 5-4 2',
  run:'M18 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M4 10l3-4 7 2 2 4 5-1m-7-3-4 6 5 2 2 5m-7-7-3 5H2',
  greet:'M5 18a8 8 0 0 1-2-5V9a1.5 1.5 0 0 1 3 0v3-7a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v9l3-3c2-2 4 0 2 2l-4 6q-5 5-11-1M18 3q3 1 3 5',
  talk:'M4 4h16v12H9l-5 5V4zm4 4h8m-8 4h5',
  focus:'M5 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0M2 12h5m10 0h5M12 2v5m0 10v5M12 12h.01',
  spark:'M10 3l2 6 6 2-6 2-2 7-2-7-6-2 6-2zM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5',
  anchor:'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M12 8v13M7 11h10M2 15q10 12 20 0m-20 4v-4h4m12 0h4v4',
  home:icons.home
 }
 function make(parent,tag,cls='',label=''){
  const node=document.createElement(tag)
  node.className=cls;node.textContent=label;parent.append(node)
  return node
 }
 function glyph(parent,key){
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
  p.setAttribute('d',Object.hasOwn(paths,key)?paths[key]:paths.spark)
  svg.append(p);parent.append(svg)
  return p
 }
 function avatar(parent,a){
  const face=make(parent,'div','miAvatar')
  glyph(face,'person')
  const model=current.v?.engine.car?.getCharacter(a.assetId)
  const show=url=>{
   if(!url||!face.isConnected)return
   const img=new Image()
   img.alt='';img.draggable=false;img.onload=()=>{if(face.isConnected)face.replaceChildren(img)}
   img.src=url
  }
  if(a.carPack?.avatar)show(a.carPack.avatar)
  else if(model?.avatarUrl&&model.avatarChecksum)current.v.engine.car.avatar(model).then(show,()=>{})
  else show(current.v?.portraitURL(a))
 }
 function heading(title,detail,icon,actor){
  const head=make(panel,'div','miHead')
  if(actor)avatar(head,actor)
  else glyph(make(head,'div','miAvatar'),icon)
  const info=make(head,'div','miInfo')
  make(info,'strong','',title)
  return make(info,'small','',detail)
 }
 function action(label,icon,run,parent=panel){
  const owner=current
  const b=make(parent,'button','miAction')
  b.type='button';b.setAttribute('role','menuitem')
  const path=glyph(b,icon),caption=make(b,'span','',label)
  b.onclick=e=>{
   if(e.button!==0||b.disabled||owner!==current)return
   if(!valid())return close()
   close(true)
   run()
  }
  return {b,path,caption}
 }
 function message(text){return make(panel,'small','miNote',text)}
 function wheel(v,a){
  panel.classList.add('miWheel')
  const catalog=v.actions.catalog,model=v.engine.car?.getCharacter(a.assetId)
  // Dây cung giữa hai tâm kề nhau bằng đường kính nút cộng với khe hở.
  const slots=8,diameter=36,gap=6
  const radius=(diameter+gap)/(2*Math.sin(Math.PI/slots))
  const size=Math.ceil(2*radius+diameter)
  panel.style.setProperty('--wheel-size',size+'px')
  panel.style.setProperty('--wheel-button',diameter+'px')
  const options=a.npcId?[
   ...(v.talkAllowed?[{displayName:'Talk · Nói chuyện',icon:'talk',run:()=>v.chat.start(a)}]:[]),
   {displayName:'Thông tin nhân vật',icon:'info',run:()=>v.showCaptain(a)}
  ]:v.actions.list(v.engine.car,a).filter(item=>item.actionKey!=='talk')
  const pages=Math.ceil(options.length/slots)
  let page=0,buttons=[]
  const ring=make(panel,'div','miRing')
  const core=make(ring,'div','miCore')
  avatar(core,a)
  const tip=make(ring,'span','miTip')
  const describe=item=>{tip.textContent=item?.displayName||''}
  const status=make(core,'span','miStatus')
  status.setAttribute('role','status')
  function update(){
   if(catalog!==v.actions.catalog||v.engine.car?.getCharacter(a.assetId)!==model)return close(true)
   const active=!a.npcId&&options.find(item=>item.actionKey===a.action?.actionKey)
   status.hidden=!active
   const label=a.npcId?(a.talkBusy?'Đang bận':a.talkReady?'AI · Sẵn sàng':a.occupation||'NPC'):active?'Đang thực hiện · '+active.displayName:''
   if(a.npcId)status.hidden=false
   if(status.textContent!==label)status.textContent=status.title=label
   for(const {b,item} of buttons){
    b.disabled=item.run?false:!v.actions.available(v,item)
    b.classList.toggle('miPlaying',active===item)
    b.setAttribute('aria-current',String(active===item))
    b.setAttribute('aria-description',active===item?'Đang thực hiện':b.disabled?'Chưa thể thực hiện':item.loop?'Lặp lại':'Một lần')
   }
  }
  function draw(){
   buttons=[]
   describe(null)
   for(const slot of ring.querySelectorAll('.miAction,.miVacant'))slot.remove()
   for(let i=0;i<slots;i++){
    const item=options[page*slots+i]
    let b
    if(item){
     const cell=action(item.displayName,item.icon,item.run??(()=>v.actions.invoke(v,item.actionKey,catalog)),ring)
     b=cell.b
     b.setAttribute('aria-label',item.displayName)
     cell.caption.remove()
     b.onpointerenter=b.onfocus=()=>describe(item)
     b.onpointerleave=b.onblur=()=>describe(null)
     buttons.push({b,item})
    }else{
     b=make(ring,'span','miVacant')
     b.setAttribute('aria-hidden','true')
    }
    const t=i*2*Math.PI/slots
    b.style.left=50+100*radius/size*Math.sin(t)+'%'
    b.style.top=50-100*radius/size*Math.cos(t)+'%'
   }
   update()
  }
  if(pages>1){
   const nav=make(core,'div','miPages')
   const turn=(delta,title,symbol)=>{
    const b=make(nav,'button','',symbol)
    b.type='button';b.setAttribute('aria-label',title)
    b.onclick=()=>{
     if(!valid())return close()
     page=(page+delta+pages)%pages
     paginate()
     draw()
    }
   }
   turn(-1,'Trang trước','‹')
   const count=make(nav,'span')
   const paginate=()=>{
    count.textContent=pages<10?(page+1)+'/'+pages:String(page+1)
    count.title='Trang '+(page+1)+' / '+pages
    count.setAttribute('aria-label',count.title)
   }
   paginate()
   turn(1,'Trang sau','›')
  }
  current.update=update
  draw()
 }
 function self(v,a,pt){
  heading(a.displayName,'Đang điều khiển','person',a)
  action('Thông tin nhân vật','info',()=>open(pt,{kind:'details',actor:a}))
  action('Hành động','spark',()=>open(pt,{kind:'ground'}))
  action('Tìm nhân vật','focus',()=>v.focus())
 }
 function character(v,a,pt,details){
  if(!details&&v?.player===a)return self(v,a,pt)
  const isCaptain=!a.npcId&&a.id==='NPC_001'&&!a.instanceId
  const status=heading(a.displayName||'Cư dân','','person',a)
  const social=v.encounters
  if(a.npcId){
   const model=v.engine.car?.getCharacter(a.assetId)
   status.textContent=a.occupation||'NPC'
   action('Thông tin nhân vật','info',()=>v.showCaptain(a))
   message('Ngoại hình · '+(model?.characterName??a.assetId))
   const info=message('')
   const version=a.npcVersion,asset=a.assetId
   current.update=()=>{
    if(a.npcVersion!==version||a.assetId!==asset||!v.roster.has(a.id))return close()
    if(info)info.textContent=a.action?'Đang thực hiện động tác':a.trip?(a.trip.run?'Đang chạy':'Đang đi bộ'):'Đang đứng nghỉ'
   }
   current.update()
   return
  }
  if(details){
   status.textContent='Nhân vật của bạn'
   const model=v.engine.car?.getCharacter(a.assetId)
   message('Ngoại hình · '+(model?.characterName??a.assetId??a.appearanceId))
   message(a.trip?(a.trip.run?'Đang chạy':'Đang đi bộ'):'Đang đứng nghỉ')
  }else{
   const ticket=current.ticket
   let primary
   if(ticket&&v.player){
    primary=action('Xin chào','greet',()=>social.invite(a,ticket))
    primary.b.classList.add('miPrimary')
    message(social.disclosure)
   }
   current.update=()=>{
    const d=v.actor?dist(v.actor.position,a.position):null
    const state=social.contacts.get(a.id)?.state
    const online=ticket||a.controllerMode==='Human'
    const tag=state==='busy'?'Đang bận':state==='chat'?'Đang trò chuyện':online?'Trực tuyến':isCaptain?'Thuyền trưởng':'Chưa thể tương tác'
    const label=tag+(d===null?'':' · '+d.toFixed(1).replace('.',',')+' m')
    if(status.textContent!==label)status.textContent=label
    if(!primary)return
    const near=d<=12
    primary.b.disabled=!social.canInvite(a,ticket)
    const title=near?'Xin chào':'Chạy lại gần'
    if(primary.caption.textContent!==title){
     primary.caption.textContent=title
     primary.path.setAttribute('d',near?paths.greet:paths.run)
    }
   }
   current.update()
  }
  if(isCaptain)action('Thông tin Captain','info',()=>v.showCaptain(a))
 }
 function register(kind,provider){buildings.set(kind,provider)}
 register('harbour',{
  hit:pt=>harbour.contains(pt),
  visit:v=>v.visitSite('port'),
  show(v,target){
   heading('Bến cảng','Văn phòng cảng','anchor')
   const pt=current.pt
   if(target.info)message('Đăng ký cư dân, quản lý hồ sơ và truy cập các dịch vụ theo quyền của bạn tại văn phòng cảng.')
   else action('Thông tin bến cảng','info',()=>open(pt,{kind:'harbour',info:true}))
   if(v?.canCommand())action('Đến bến cảng','walk',()=>v.visitSite('port'))
   const guest=identity.current().phase==='visitor'
   action(guest?'Đăng nhập':'Dịch vụ cư dân','person',()=>harbour.arrive())
   if(guest)action('Đăng ký cư dân','book',()=>harbour.arrive(true))
  }
 })
 function publicTarget(pt){
  for(const [kind,provider] of buildings)if(provider.hit(pt))return {kind}
 }
 function visitPublic(target,v){
  if(!buildings.has(target.kind))return false
  if(v?.canCommand())buildings.get(target.kind).visit?.(v,target)
  return true
 }
 function house(v,e){
  const info=buildingInteractions.describe(e)
  heading(nameOf(e),info.address,'home')
  if(info.owner)message('Chủ nhà · '+info.owner)
  for(const option of info.actions){
   if(option.id==='APPROACH'&&!v?.canCommand())continue
   action(option.label,option.id==='APPROACH'?'walk':option.icon,()=>buildingInteractions.run(e,option))
  }
 }
 const key=a=>a&&[a.id,a.instanceId,a.assetId].join('|')
 function valid(){
  const c=current
  if(!c||draft||visiting||$('dialog[open]')||!$('#library').hidden)return false
  const {v,target:{actor,house}}=c
  if(npcSystem?.control!==v||v?.link?.seat!==c.seat||key(v?.player)!==c.me)return false
  if(house&&(!entries.includes(house)||!completed(house)))return false
  if(actor){
   if(key(actor)!==c.targetKey||!v?.engine.entities.includes(actor))return false
   if(c.ticket!==v.encounters.contacts.get(actor.id)?.ticket||c.mode!==actor.controllerMode)return false
  }
  return true
 }
 function refresh(){
  if(!current)return
  if(!valid())return close()
  current.update?.()
 }
 function fit(){
  if(!current)return
  const [x,y]=current.pt,w=panel.offsetWidth,h=panel.offsetHeight
  const wheel=panel.classList.contains('miWheel')
  const left=wheel?x-w/2:x+w+22<=innerWidth?x+13:x-w-13
  const top=wheel?y-h/2:y+h+20<=innerHeight?y+8:y-h-8
  panel.style.left=clamp(left,10,innerWidth-10-w)+'px'
  const fittedTop=clamp(top,10,innerHeight-10-h)
  panel.style.top=fittedTop+'px'
  panel.classList.toggle('miTipBelow',wheel&&fittedTop<76)
 }
 function close(immediate=false){
  if(!current)return false
  const {v,target}=current
  current=null
  observer?.disconnect()
  if(v&&target.actor&&v.watch===target.actor){v.watch=null;invalidate()}
  panel.classList.add('miOut')
  panel.inert=true
  const done=()=>{panel.hidden=true;panel.replaceChildren()}
  if(immediate)done()
  else fade=setTimeout(done,145)
  return true
 }
 function open(pt,target){
  close(true)
  const v=npcSystem?.control,a=target.actor
  if(draft||visiting||$('dialog[open]')||!$('#library').hidden)return
  if(target.kind==='ground'&&!v?.player||v?.encounters?.locked&&
      !(v.encounters.current.phase==='approach'&&v.encounters.current.target===a?.id))return
  if(target.house&&!completed(target.house))return
  if(!panel){
   panel=make(document.body,'section','miPanel')
   panel.id='mapContextMenu'
   panel.setAttribute('role','menu')
   panel.setAttribute('aria-label','Tùy chọn trên đảo')
   panel.oncontextmenu=e=>e.preventDefault()
   panel.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return
    const buttons=[...panel.querySelectorAll('button:enabled')]
    if(!buttons.length)return
    e.preventDefault();e.stopPropagation()
    const i=buttons.indexOf(document.activeElement),n=buttons.length
    const next=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowDown'?1:-1)+n)%n
    buttons[next].focus()
   }
   panel.onwheel=e=>e.stopPropagation()
   observer=new MutationObserver(()=>{if(current&&$('dialog[open]'))close(true)})
   new ResizeObserver(fit).observe(panel)
   window.addEventListener('resize',fit)
  }
  clearTimeout(fade)
  v?.portrait?.close?.()
  buildingInteractions.close()
  panel.hidden=false;panel.inert=false;panel.className='miPanel';panel.replaceChildren()
  panel.scrollTop=0
  current={pt,target,v,seat:v?.link?.seat,me:key(v?.player),targetKey:key(a),mode:a?.controllerMode,ticket:v?.encounters?.contacts.get(a?.id)?.ticket}
  if(a){
   if(v&&a!==v.actor){v.watch=a;invalidate()}
   if(a.npcId&&v.player&&target.kind!=='details')wheel(v,a)
   else character(v,a,pt,target.kind==='details')
  }else if(target.house)house(v,target.house)
  else if(buildings.has(target.kind))buildings.get(target.kind).show(v,target)
  else wheel(v,v.player)
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  fit()
 }
 function context(pt){
  const v=npcSystem?.control
  const target=mapTarget(pt,true)
  if(v?.canCommand())v.link.face(worldAt(pt))
  open(pt,target)
 }
 return {open,context,close,refresh,register,publicTarget,visitPublic,
  get panel(){return current?panel:null},get active(){return !!current}}
})()