'use strict'
// Một bảng cho toàn bản đồ. Dữ liệu từ CAR, nhà và người chơi chỉ được đưa vào nút bằng textContent.
const mapMenu=(()=>{
 let panel,current,fade,observer,hoveredPublic
 const buildings=new Map()
 const paths={
  door:'M3 21h18M5 21V3h14v18M9 21V6l8-2v17M13 13h1',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 5 0 0 1 16 0v2',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.4',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  eye:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  walk:'M15 4a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 1 1 15 4M5 12l3-4 5-1 3 5 4 1m-8-5-2 7 5 2 1 5m-6-7-2 5-4 2',
  run:'M18 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M4 10l3-4 7 2 2 4 5-1m-7-3-4 6 5 2 2 5m-7-7-3 5H2',
  greet:'M5 18a8 8 0 0 1-2-5V9a1.5 1.5 0 0 1 3 0v3-7a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v9l3-3c2-2 4 0 2 2l-4 6q-5 5-11-1M18 3q3 1 3 5',
  talk:'M5.5 17.3A8 8 0 0 1 2.7 11c0-4.6 4.1-8 9.3-8s9.3 3.4 9.3 8-4.1 8-9.3 8a11 11 0 0 1-2.9-.4L4 21l1.5-3.7ZM8 11h.1m3.85 0h.1m3.85 0h.1',
  focus:'M5 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0M2 12h5m10 0h5M12 2v5m0 10v5M12 12h.01',
  spark:'M10 3l2 6 6 2-6 2-2 7-2-7-6-2 6-2zM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5',
  anchor:'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M12 8v13M7 11h10M2 15q10 12 20 0m-20 4v-4h4m12 0h4v4',
  mail:'M3 5h18v14H3zM3 6l9 7 9-7',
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
 // Touch shortcuts are bound to one local view. CAR + the server catalogue
 // remain authoritative, including when the resident changes character.
 function touchControls(v){
  const life=new AbortController(),{signal}=life
  const dock=make(document.body,'div')
  dock.id='touchActions';dock.hidden=true;dock.translate=false
  dock.setAttribute('role','group')
  const direct=make(dock,'div','quickDirect')
  const more=make(dock,'button','quickMore')
  const pace=make(dock,'button','quickPace')
  const sheet=make(dock,'div','quickSheet')
  sheet.id='touchGestures';more.setAttribute('aria-controls',sheet.id)
  more.type=pace.type='button'
  glyph(more,'spark')
  const moreLabel=make(more,'span')
  const paceIcon=glyph(pace,'walk'),label=make(pace,'span')
  let running=false,actor,asset,allowed,catalog,buttons=[],lang
  function expand(open){
   sheet.hidden=!open
   more.setAttribute('aria-expanded',String(open))
  }
  function setPace(run){
   running=run
   paceIcon.setAttribute('d',paths[run?'run':'walk'])
   label.textContent=islandLocale.text(run?'Chạy':'Đi bộ')
   pace.setAttribute('aria-pressed',String(run))
  }
  pace.onclick=()=>{expand(false);setPace(!running)}
  more.onclick=()=>expand(sheet.hidden)
  document.addEventListener('pointerdown',e=>{
   if(!sheet.hidden&&!dock.contains(e.target))expand(false)
  },{capture:true,signal})
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!sheet.hidden){
    e.stopPropagation();expand(false);more.focus({preventScroll:true})
   }
  },{capture:true,signal})
  function rebuild(){
   expand(false)
   lang=islandLocale.lang
   dock.setAttribute('aria-label',lang==='en'?'Character actions':'Động tác nhân vật')
   moreLabel.textContent=lang==='en'?'More':'Thêm'
   setPace(running)
   direct.replaceChildren();sheet.replaceChildren()
   const wave=item=>item.icon==='wave'||item.actionKey==='wave'||item.animationKey==='wave'
   const targeted=/^(?:mail|send_mail|wall|view_wall|chat|talk|target|interaction)(?:_|$)/
   const items=v.actions.list(v.engine.car,actor).filter(item=>!item.requiresTarget&&
    ![item.actionKey,item.animationKey,item.category].some(key=>targeted.test(key)))
   items.sort((a,b)=>Number(wave(b))-Number(wave(a)))
   more.hidden=items.length<=2
   buttons=items.map((item,i)=>{
    const host=i===0||more.hidden?direct:sheet
    const b=make(host,'button')
    b.type='button';b.dataset.action=item.actionKey
    glyph(b,wave(item)?'greet':item.icon)
    const name=islandLocale.text(item.displayName||item.actionKey)
    make(b,'span','',name);b.setAttribute('aria-label',name)
    b.onclick=()=>{
     expand(false)
     if(!dock.hidden&&v.player===actor&&v.link.outdoors&&!interiorActive())
      v.actions.invoke(v,item.actionKey,catalog)
    }
    return {b,item}
   })
  }
  function sync(force=false){
   const player=v.player,link=v.link
   const hidden=!player||!!v.buildings?.own||!link.outdoors||visiting||draft||interiorActive()
   if(dock.hidden!==!!hidden)dock.hidden=!!hidden
   if(hidden){if(!sheet.hidden)expand(false);return}
   if(force||player!==actor||asset!==player.assetId||allowed!==v.actions.allowed||catalog!==v.actions.catalog||lang!==islandLocale.lang){
    actor=player;asset=player.assetId;allowed=v.actions.allowed;catalog=v.actions.catalog
    rebuild()
   }
   const disabled=!link.pace||!link.pointer||!link.pointNow||!v.canCommand()||
    !!(v.chat.session||v.chat.starting||v.encounters.current||v.encounters.pending)
   if(pace.disabled!==disabled)pace.disabled=disabled
   for(const {b,item} of buttons){
    const available=v.actions.available(v,item)
    if(b.disabled===available)b.disabled=!available
   }
  }
  addEventListener('languagechange',()=>sync(true),{signal})
  expand(false)
  return {sync,get pace(){return running?'run':'walk'},
   reset(){running=false;actor=allowed=null;expand(false);dock.hidden=true},
   destroy(){life.abort();dock.remove()}}
 }
 function avatar(parent,a,interactive=false){
  const face=make(parent,interactive?'button':'div','miAvatar')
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
  return face
 }
 function heading(title,detail,icon,actor){
  const head=make(panel,'div','miHead')
  if(actor)avatar(head,actor)
  else glyph(make(head,'div','miAvatar'),icon)
  const info=make(head,'div','miInfo')
  make(info,'strong','',title).translate=!actor&&icon!=='home'
  return make(info,'small','',detail)
 }
 function action(label,icon,run,parent=panel){
  const owner=current
  const b=make(parent,'button','miAction')
  b.type='button';b.setAttribute('role','menuitem')
  const path=glyph(b,icon),caption=make(b,'span','',label)
  b.onclick=e=>{
   if(e.button!==0||b.disabled||!b.isConnected||owner!==current)return
   if(!valid())return close()
   close(true)
   run()
  }
  return {b,path,caption}
 }
 function message(text){return make(panel,'small','miNote',text)}
 // Chỉ mở thông tin công khai khi nhấn avatar. Không gửi yêu cầu gặp hoặc gọi AI.
 function profile(v,a,pt){
  if(a.npcId||a.id==='NPC_001'&&!a.instanceId)return v.showCaptain(a)
  open(pt,{kind:'details',actor:a})
 }
 function details(v,a,pt){
  const own=a===v.player
  const status=heading(a.displayName||'Cư dân','','person',a)
  const model=v.engine.car?.getCharacter(a.assetId)
  message('Ngoại hình · '+(model?.characterName??a.assetId??a.appearanceId))
  const motion=message('')
  if(own){
   action('Tìm nhân vật','focus',()=>v.focus()).b.disabled=!v.canCommand()
   action('Hành động','spark',()=>open(pt,{kind:'character',actor:a}))
  }else if(v.encounters.disclosure)message(v.encounters.disclosure)
  current.update=()=>{
   const contact=v.encounters.contacts.get(a.id)
   const online=contact||a.controllerMode==='Human'
   const tag=own?'Nhân vật của bạn':online?'Trực tuyến':a.controllerMode==='None'?'Ngoại tuyến':'Chưa thể tương tác'
   const range=!own&&v.player?' · '+dist(v.player.position,a.position).toFixed(1).replace('.',',')+' m':''
   const state=a.action?'Đang thực hiện động tác':contact?.state==='chat'?'Đang trò chuyện':
    contact?.state==='busy'?'Đang bận':a.trip?(a.trip.run?'Đang chạy':'Đang đi bộ'):'Đang đứng nghỉ'
   const label=islandLocale.text(tag)+(islandLocale.lang==='en'?range.replace(',','.'):range)
   if(status.textContent!==label)status.textContent=label
   if(motion.textContent!==islandLocale.text(state))motion.textContent=islandLocale.text(state)
  }
  current.update()
 }
 // Restore the original compact eight-slot geometry, with every dimension +7%.
 const slots=8,scale=1.07,diameter=36*scale,radius=42/(2*Math.sin(Math.PI/slots))*scale
 const size=Math.ceil(2*radius/scale+36)*scale
 function wheelDimensions(){
  panel.classList.add('miWheel')
  panel.style.setProperty('--wheel-size',size+'px')
  panel.style.setProperty('--wheel-button',diameter+'px')
 }
 function wheelPosition(b,index){
  const t=index*2*Math.PI/slots
  b.dataset.slot=String(index)
  b.style.left=50+100*radius/size*Math.sin(t)+'%'
  b.style.top=50-100*radius/size*Math.cos(t)+'%'
 }
 function vacant(ring,index){
  const b=make(ring,'span','miVacant');b.setAttribute('aria-hidden','true');wheelPosition(b,index)
 }
 function wheel(v,target){
  const menu=current,actor=v.player,portrait=target??actor
  const {ticket,pt}=menu
  const catalog=v.actions.catalog,model=actor&&v.engine.car?.getCharacter(actor.assetId)
  const all=v.actions.list(v.engine.car,actor)
  const wave=all.find(a=>a.icon==='wave'||a.actionKey==='wave'||a.animationKey==='wave')
  const options=all.filter(a=>a!==wave)
  const dynamic=[3,5,6],perPage=dynamic.length,pages=Math.max(1,Math.ceil(options.length/perPage))
  wheelDimensions()
  const ring=make(panel,'div','miRing'),core=make(ring,'div','miCore')
  const tip=make(ring,'span','miTip')
  tip.setAttribute('role','tooltip')
  const status=make(core,'span','miStatus')
  status.setAttribute('role','status')
  const face=avatar(core,portrait,true)
  const label='Thông tin nhân vật · '+portrait.displayName
  face.type='button';face.setAttribute('aria-label',label)
  face.onclick=e=>{
   if(e.button!==0||current!==menu)return
   if(!valid())return close()
   close(true)
   profile(v,portrait,pt)
  }
  let page=0,count,described,lastWheel=-Infinity
  const buttons=[]
  function describe(b){
   described=b
   tip.textContent=b?.getAttribute('aria-label')||''
  }
  function bind(b){
   b.onpointerenter=b.onfocus=()=>describe(b)
   b.onpointerleave=b.onblur=()=>{if(described===b)describe(null)}
  }
  bind(face)
  const position=wheelPosition
  function conversation(){
   if(!actor)return ['disabled','Bạn đang ở chế độ xem']
   if(!target)return ['disabled','Chọn người để nói chuyện']
   if(actor===target)return ['disabled','Đây là nhân vật của bạn']
   if(target.npcId)return v.chat.availability(target)
   return v.encounters.greeting(target,ticket)
  }
  // Capture the world coordinate before the ring is fitted or the camera moves.
  const goal=!target&&v.cursor(pt)==='move'?[...worldAt(pt)]:null
  const runner=mobileHUD?null:action('Chạy','run',()=>v.runTo(target,goal),ring)
  if(runner){
   runner.caption.remove()
   position(runner.b,4)
   bind(runner.b)
  }
  const talk=action('Nói chuyện','talk',()=>{
   if(conversation()[0]!=='available')return
   if(target.npcId)v.chat.start(target)
   else v.encounters.invite(target,ticket)
  },ring)
  if(!mobileHUD)talk.caption.remove()
  const bubble=talk.b
  bubble.classList.add('miTalk')
  position(bubble,0)
  bind(bubble)
  function fixed(label,icon,slot,run,enabled){
   const a=action(label,icon,run,ring);if(!mobileHUD)a.caption.remove()
   a.b.setAttribute('aria-label',islandLocale.text(label));a.b.disabled=!enabled
   position(a.b,slot);bind(a.b);return a.b
  }
  const mailTarget=globalThis.islandMailbox?.actor(target)
  const wallButton=fixed('Xem tường','book',1,()=>islandMailbox.wall(target),mailTarget)
  const mailButton=fixed('Gửi thư','mail',2,()=>islandMailbox.compose(mailTarget),mailTarget)
  function update(){
   if(actor!==v.player||catalog!==v.actions.catalog||actor&&v.engine.car?.getCharacter(actor.assetId)!==model)return close(true)
   if(runner){
    const enabled=v.canRun(target,goal)
    runner.b.disabled=!enabled
    runner.b.setAttribute('aria-label',islandLocale.text(enabled?(target?'Chạy đến gần nhân vật':'Chạy đến điểm đã chọn'):'Chạy · Chưa có đích hợp lệ hoặc quyền điều khiển'))
    if(described===runner.b)describe(runner.b)
   }
   const [state,source]=conversation(),text=islandLocale.text(source)
   if(bubble.dataset.state!==state||bubble.getAttribute('aria-label')!==text){
    bubble.dataset.state=state
    bubble.disabled=state!=='available'
    if(target?.npcId&&state==='disabled'&&!described)tip.textContent=text
    else if(!described)tip.textContent=''
    bubble.setAttribute('aria-label',text)
    if(described===bubble)describe(bubble)
   }
   const active=actor?.action?.actionKey
   status.hidden=!active
   if(active)status.title='Đang thực hiện · '+(v.actions.allowed.get(active)?.displayName??active)
   for(const {b,item} of buttons){
    const playing=item.actionKey===active
    b.disabled=!v.actions.available(v,item)
    b.classList.toggle('miPlaying',playing)
    b.setAttribute('aria-current',String(playing))
    b.setAttribute('aria-description',playing?'Đang thực hiện':b.disabled?'Chưa thể thực hiện':item.loop?'Lặp lại':'Một lần')
   }
  }
  function draw(){
   buttons.length=0
   if(![runner?.b,bubble,face,wallButton,mailButton].includes(described))describe(null)
   for(const prior of ring.querySelectorAll('[data-slot]'))if(!['0','1','2','4'].includes(prior.dataset.slot))prior.remove()
   if(wave){
    const a=action('Vẫy tay','greet',()=>v.actions.invoke(v,wave.actionKey,catalog,target),ring)
    if(!mobileHUD)a.caption.remove();a.b.setAttribute('aria-label',islandLocale.text('Vẫy tay'));position(a.b,7);bind(a.b);buttons.push({b:a.b,item:wave})
   }else fixed('Vẫy tay','greet',7,()=>{},false)
   for(let i=1;i<=perPage;i++){
    const item=options[page*perPage+i-1]
    if(!item){
     const vacant=make(ring,'span','miVacant')
     vacant.setAttribute('aria-hidden','true')
     position(vacant,dynamic[i-1])
     continue
    }
    const {b,caption}=action(item.displayName,item.icon==='wave'?'greet':item.icon,
     ()=>v.actions.invoke(v,item.actionKey,catalog,target),ring)
    if(!mobileHUD)caption.remove()
    b.setAttribute('aria-label',item.displayName)
    bind(b)
    buttons.push({b,item})
    position(b,dynamic[i-1])
   }
   if(count){
    count.textContent=(page+1)+'/'+pages
    count.setAttribute('aria-label','Trang '+(page+1)+' trên '+pages)
   }
   update()
  }
  function turn(delta){
   if(current!==menu||pages<2)return
   if(!valid())return close()
   page=(page+delta+pages)%pages
   draw()
  }
  if(pages>1){
   const nav=make(core,'div','miPages')
   const arrow=(delta,title,symbol)=>{
    const b=make(nav,'button','',symbol)
    b.type='button';b.setAttribute('aria-label',title)
    b.onclick=e=>{if(e.button===0)turn(delta)}
   }
   arrow(-1,'Trang trước','‹')
   count=make(nav,'span')
   count.setAttribute('aria-live','polite')
   arrow(1,'Trang sau','›')
  }
  ring.addEventListener('wheel',e=>{
   e.preventDefault();e.stopPropagation()
   if(!e.deltaY||pages<2)return
   const now=performance.now()
   if(now-lastWheel<220)return
   lastWheel=now
   turn(Math.sign(e.deltaY))
  },{passive:false})
  menu.update=update
  draw()
 }
 // Public buildings/objects use the same hit provider for menu and hover.
 function hoverPublic(target){
  const provider=target&&buildings.get(target.kind)
  if(hoveredPublic?.provider===provider&&hoveredPublic?.target?.kind===target?.kind)return
  if(hoveredPublic)hoveredPublic.provider.hover?.(false,hoveredPublic.target)
  hoveredPublic=provider?{provider,target}:null
  provider?.hover?.(true,target)
 }
 function register(kind,provider){buildings.set(kind,provider)}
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
  wheelDimensions()
  const ring=make(panel,'div','miRing'),core=make(ring,'div','miCore')
  const tip=make(ring,'span','miTip');tip.setAttribute('role','tooltip')
  const face=make(core,'div','miAvatar');glyph(face,'home')
  face.title=nameOf(e);face.setAttribute('aria-label',nameOf(e))
  function at(label,icon,slot,run,enabled=true){
   const a=action(label,icon,run,ring);if(!mobileHUD)a.caption.remove()
   const b=a.b;wheelPosition(b,slot)
   b.setAttribute('aria-label',islandLocale.text(label));b.title=islandLocale.text(label);b.disabled=!enabled
   b.onpointerenter=b.onfocus=()=>tip.textContent=b.title
   b.onpointerleave=b.onblur=()=>tip.textContent=''
   return b
  }
  const opts=new Map(info.actions.map(o=>[o.id,o]))
  const invoke=id=>{const item=opts.get(id);if(item)buildingInteractions.run(e,item)}
  at('Nói chuyện','talk',0,()=>{},false)
  const wall=at('Xem tường','book',1,()=>invoke('VIEW_WALL'),false)
  const mail=at('Gửi thư','mail',2,()=>{if(buildingInteractions.near(e))islandMailbox.compose(islandMailbox.house(e))},false)
  at('Đi đến cửa','walk',4,()=>invoke('APPROACH'),opts.has('APPROACH')&&!!v?.canCommand())
  const building=v?.buildings
  const inside=building?.own?.state==='INSIDE_BUILDING'&&building.own.key===e.parcel.parcelId
  const door=at(inside?'Ra khỏi nhà':'Vào nhà','door',3,()=>building.send(e),false)
  for(const slot of [5,6])vacant(ring,slot)
  current.update=()=>{
   door.disabled=!(inside&&v.player||building?.canEnter(e))
   const near=buildingInteractions.near(e)
   for(const [button,label,available] of [[wall,'Xem tường',opts.has('VIEW_WALL')],[mail,'Gửi thư',!!globalThis.islandMailbox?.house(e)]]){
    button.disabled=!near||!available
    const hint=!near?' · '+buildingInteractions.rangeLabel():''
    button.title=islandLocale.text(label)+hint
    button.setAttribute('aria-label',button.title)
   }
  }
  current.update()
  const wave=v?.actions?.list(v.engine.car,v.player).find(a=>a.icon==='wave'||a.actionKey==='wave'||a.animationKey==='wave')
  const catalog=v?.actions?.catalog
  at('Vẫy tay','greet',7,()=>v.actions.invoke(v,wave.actionKey,catalog,null),!!wave&&v.actions.available(v,wave))
 }

 const key=a=>a&&[a.id,a.instanceId,a.assetId].join('|')
 function valid(){
  const c=current
  if(!c||draft||visiting||$('dialog[open]')||!$('#library').hidden)return false
  const {v,target:{actor,house}}=c
  if(npcSystem?.control!==v||v?.link?.seat!==c.seat||key(v?.player)!==c.me)return false
  if(house&&(!entries.includes(house)||!completed(house)))return false
  if(c.session!==v?.link?.epoch||c.player!==v?.player)return false
  if(actor){
   if(key(actor)!==c.targetKey||!v?.engine.entities.includes(actor))return false
   const contact=v.encounters.contacts.get(actor.id)
   if(contact?.ticket!==c.ticket||c.mode!==actor.controllerMode||c.version!==actor.npcVersion)return false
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
  if(mobileHUD){panel.style.left='';panel.style.top='';return}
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
  if(v&&target.actor&&v.watch===target.actor)v.watch=null
  if(target.actor)invalidate()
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
  v?.engine?.targets?.clear()
  if(draft||visiting||$('dialog[open]')||!$('#library').hidden)return
  if(!a&&!target.house&&!buildings.has(target.kind)&&!v?.player)return
  if((target.house||buildings.has(target.kind))&&v?.encounters?.locked)return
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
  current={pt,target,v,session:v?.link?.epoch,version:a?.npcVersion,player:v?.player,seat:v?.link?.seat,me:key(v?.player),targetKey:key(a),mode:a?.controllerMode,ticket:v?.encounters?.contacts.get(a?.id)?.ticket}
  if(a){
   if(v&&a!==v.actor){v.watch=a;invalidate()}
   if(target.kind==='details')details(v,a,pt)
   else wheel(v,a)
  }else if(target.house)house(v,target.house)
  else if(buildings.has(target.kind))buildings.get(target.kind).show(v,target)
  else wheel(v,null)
  if(mobileHUD){
   const head=make(panel,'div','miTouchHead')
   make(head,'strong','',a?.displayName||(target.house?nameOf(target.house):islandLocale.text('Hành động')))
   const closeButton=make(head,'button','miTouchClose','×');closeButton.type='button';closeButton.setAttribute('aria-label',islandLocale.text('Đóng'));closeButton.onclick=()=>close(true)
   panel.prepend(head)
  }
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  fit()
 }
 function context(pt,target=mapTarget(pt)){
  const v=npcSystem?.control
  if(v?.canCommand()&&!v.chat?.session&&!v.chat?.starting&&target.actor!==v.player)
   v.link.face(target.actor?.position??worldAt(pt))
  open(pt,target)
 }
 return {touchControls,open,context,close,refresh,register,publicTarget,visitPublic,hoverPublic,
  get selectedActor(){return current?.target.kind==='character'?current.target.actor:null},
  get isHouse(){return !!current?.target.house},get panel(){return current?panel:null},get active(){return !!current}}
})()
