// Real Chrome, game modules and DOM. All network traffic is routed locally.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {makePage,loadGame}=require('./hud03.test.cjs')
const full='FULL_HUD',world='GAME_ONLY'
const settle=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
async function mode(page,expected){
 await settle(page)
 const actual=await page.evaluate(()=>document.body.dataset.hudMode)
 if(actual!==expected)console.log(await page.evaluate(()=>Array.from(document.querySelectorAll(
  '#hudTop>*,header>*,#tools>*,body>[data-hud-layer],#spiritVessel,#aiSpirit,#gameClock'
 )).flatMap(e=>{
  const {x,y,width,height}=e.getBoundingClientRect()
  return width*height?[[e.id||e.className||e.tagName,x,y,width,height]]:[]
 })))
 assert.equal(actual,expected,JSON.stringify(page.viewportSize()))
 await page.waitForFunction(hidden=>{
  const el=document.querySelector('#hudTop')
  return el.inert===hidden&&getComputedStyle(el).opacity===(hidden?'0':'1')&&
   getComputedStyle(el).visibility===(hidden?'hidden':'visible')
 },expected===world)
}
async function resize(page,width,height,expected){
 await page.setViewportSize({width,height})
 await mode(page,expected)
}
async function panels(browser){
 const {page,errors}=await makePage(browser,null,true)
 const $=s=>page.locator(s)
 await mode(page,full)
 // During sign-in Mail is inside the identity bar before Spirit data arrives.
 await page.evaluate(()=>{
  globalThis.loginModes=[]
  globalThis.loginObserver=new MutationObserver(()=>loginModes.push(document.body.dataset.hudMode))
  loginObserver.observe(document.body,{attributeFilter:['data-hud-mode']})
  document.querySelector('.spiritEnergy').hidden=true
  islandMailbox.sync()
 })
 await mode(page,full)
 assert.equal(await $('#hudIdentity #residentMailbox').count(),1)
 await page.evaluate(()=>{
  document.querySelector('.spiritEnergy').hidden=false
  islandMailbox.sync()
  identity.bind=()=>{}
  office.bind()
  office.open(false,'logo')
 })
 await $('#office').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)).then(()=>true))
 await mode(page,full)
 const guide=$('#office .residentGuide')
 assert.equal(await guide.count(),1)
 await guide.locator('summary').click()
 assert.match(await guide.innerText(),/đều công khai|are public/)
 await guide.locator('summary').click()
 await $('#officeClose').click()
 assert.deepEqual(await page.evaluate(()=>{loginObserver.disconnect();return loginModes}),[])
 console.log('PASS sign-in, Mail relocation and account panel entrance without spurious hiding')
 for(const [w,h] of [[1920,1080],[2560,1440],[3840,2160]]){
  await resize(page,w,h,full)
  const box=await $('#mapZoom').boundingBox()
  const meter=await $('#aiSpirit').boundingBox()
  assert.deepEqual(box,{x:20,y:h/2-91,width:36,height:182})
  await page.evaluate(()=>openChat())
  const input=$('.ghComposer textarea')
  await input.fill('Chưa gửi 🌴 '+w)
  await input.evaluate(e=>e.setSelectionRange(2,6))
  await mode(page,full)
  assert.deepEqual(await $('#mapZoom').boundingBox(),box)
  await resize(page,680,h,world)
  await page.evaluate(value=>{
   aiTest.pct=value
   aiTest.change({new:{revision:++aiTest.revision}})
  },w/100)
  await page.waitForFunction(value=>document.querySelector('#aiSpirit [data-vessel=personal] b').textContent===value,w/100+'%')
  for(const selector of ['#captainControl','#walletBalance','#spiritVessel','.spiritEnergy','#aiSpirit','#mapZoom',
   '#places','#gameClock','#mpBar','#residentMailbox','#zoom','.ghChat']){
   assert.ok(await $(selector).evaluate(el=>el.getBoundingClientRect().width>0&&el.closest('[inert]')!==null&&
    getComputedStyle(el).visibility==='hidden'),selector)
  }
  // Hide unsafe HUD, preserve the in-progress chat and restore its state.
  assert.equal(await input.inputValue(),'Chưa gửi 🌴 '+w)
  await page.setViewportSize({width:w,height:520})
  await resize(page,w,h,full)
  assert.deepEqual(await $('#aiSpirit').boundingBox(),meter)
  assert.equal(await $('#aiSpirit [data-vessel=personal] b').textContent(),w/100+'%')
  assert.equal(await page.evaluate(()=>aiTest.channels),1)
  assert.deepEqual(await input.evaluate(el=>[el.value,el.selectionStart,el.selectionEnd,document.activeElement===el]),
   ['Chưa gửi 🌴 '+w,2,6,true])
  assert.equal(await $('.ghMini').count(),0)
  assert.equal(await page.evaluate(()=>sent.length),0)
  await page.evaluate(()=>testView.encounters.reset())
  console.log('PASS',w,h,'Chat, draft, selection, keyboard, fixed zoom')
 }
 await resize(page,1920,1080,full)
 // A stale or wrong membership must never be allowed to paint another balance.
 const reads=await page.evaluate(()=>{
  aiTest.id='other'
  aiTest.pct=100
  aiTest.change({new:{revision:++aiTest.revision}})
  return aiTest.reads
 })
 await page.waitForFunction(previous=>aiTest.reads>previous,reads)
 assert.equal(await $('#aiSpirit [data-vessel=personal] b').textContent(),'38.4%')
 await page.evaluate(()=>{
  aiTest.id='a'
  aiTest.pct=null
  aiTest.change({new:{revision:++aiTest.revision}})
 })
 await page.waitForFunction(()=>document.querySelector('#aiSpirit [data-vessel=personal] b').textContent==='—')
 assert.match(await $('#aiSpirit [data-vessel=personal]').getAttribute('aria-label'),/Chưa cấu hình|Not Configured/)
 assert.equal(await $('#aiSpirit .aiBottle:visible').count(),1)
 await page.evaluate(async()=>{
  const {NpcDialog}=await import('./js/characters/crowd/npc-dialog.js')
  testView.chat=new NpcDialog(testView)
  testView.chat.show(testView.roster.get('b'))
  residentPanel.show({remote:{id:'home',name:'Home'},parcel:{ownerId:'shared',parcelId:'p1',size:'S',directionIndex:0},
   residence:{modelId:'S01'}},'wall')
 })
 await $('#resident[data-state=open]').waitFor()
 await mode(page,full)
 // The Wall moves the connection dock across the clock at this width.
 await resize(page,1250,1080,world)
 assert.ok(await page.evaluate(()=>{
  const r=id=>document.getElementById(id).getBoundingClientRect()
  return r('mpBar').left<r('hudTime').right&&r('mpBar').bottom>r('hudTime').top
 }))
 await resize(page,1920,1080,full)
 await $('#resident[data-state=open]').waitFor()
 await $('.npc-dialog').waitFor()
 await page.evaluate(()=>{testView.chat.reset();residentPanel.close()})
 await $('#resident').waitFor({state:'hidden'})
 await $('#residentMailbox').click()
 await mode(page,full)
 await resize(page,680,540,world)
 assert.ok(await $('#residentMailDialog').isVisible())
 assert.equal(await $('#residentMailDialog[open]').count(),1)
 await resize(page,1920,1080,full)
 await $('.mailClose').click()
 assert.equal(await $('#residentMailDialog[open]').count(),0)
 console.log('PASS Wall, NPC, Mail remain open. Closed panels stay closed.')
 await resize(page,1920,968,full)
 await resize(page,1920,1080,full)
 await page.evaluate(()=>document.documentElement.requestFullscreen())
 await mode(page,full)
 await page.evaluate(()=>document.exitFullscreen())
 await mode(page,full)
 assert.ok(await $('#hudTop').evaluate(el=>getComputedStyle(el).transitionDuration.startsWith('0.15s')))
 // The 24/48px hysteresis also applies with a signed-in wallet.
 await mode(page,full)
 // Drive exact gaps with a real HUD resize, independent of window resolution.
 await page.evaluate(()=>{
  globalThis.flips=[]
  new MutationObserver(records=>{
   for(const r of records)if(r.oldValue!==document.body.dataset.hudMode)flips.push(document.body.dataset.hudMode)
  }).observe(document.body,{attributeFilter:['data-hud-mode'],attributeOldValue:true})
 })
 const gap=async(px,expected)=>{
  await page.evaluate(px=>{
   const el=document.querySelector('#hudTop')
   const right=el.getBoundingClientRect().right
   const left=document.querySelector('#hudTime').getBoundingClientRect().right+px
   el.style.width=(right-left)+'px'
  },px)
  await settle(page)
  await mode(page,expected)
 }
 await gap(25,full)
 await gap(24,world)
 for(const px of [27,38,28,47,45,32,46])await gap(px,world)
 await gap(48,full)
 assert.deepEqual(await page.evaluate(()=>flips),[world,full])
 await page.evaluate(()=>document.querySelector('#hudTop').removeAttribute('style'))
 await page.evaluate(()=>{document.querySelector('#places').style.left='-1px'})
 await mode(page,world)
 await page.evaluate(()=>{document.querySelector('#places').style.left=''})
 await mode(page,full)
 // Start below the rail, then grow through the 48px restore gap.
 await resize(page,1920,580,world)
 for(let i=1;i<18;i++)await page.setViewportSize({width:1920-i,height:580+i*12})
 await mode(page,full)
 await resize(page,1920,1080,full)
 assert.deepEqual(await page.evaluate(()=>flips),[world,full,world,full,world,full])
 console.log('PASS 24/48px, out of bounds, enter/exit fullscreen, continuous resizes')
 await resize(page,680,540,world)
 await page.evaluate(()=>{
  const error=document.querySelector('#busy')
  error.hidden=false
  error.textContent='Test system error'
  const auth=document.createElement('dialog')
  auth.id='residentClaim'
  auth.innerHTML='<input>'
  document.body.append(auth)
  auth.showModal()
 })
 await settle(page)
 assert.ok(await $('#busy').isVisible())
 await $('#residentClaim input').fill('ok')
 assert.equal(await $('#residentClaim input').inputValue(),'ok')
 console.log('PASS system and security exceptions')
 assert.deepEqual(errors,[])
 await page.close()
}

async function measureSpeechView(page,distance){
 const views=[]
 for(const [w,h] of [[1920,1080],[2560,1440],[3840,2160]]){
  await resize(page,w,h,full)
  views.push(...await page.evaluate(({w,h,distance})=>{
   const a=roomView.actor,pos=a.position,[x,y]=project(pos),before={...camera}
   // Sample all four raw projection stops, even if CAMERA-04 disallows selecting Z1.
   try{return zoomLevels.map((z,i)=>{
    const scale=cameraZoom.overview()*z
    Object.assign(camera,boundedCamera([x,y-a.height*.53*a.visualScale],scale))
    const [px,py]=screen(pos)
    const quad=[[0,0],[w,0],[w,h],[0,h]].map(worldAt)
    const width=dist(quad[0],quad[1]),depth=dist(quad[1],quad[2])
    const corners=quad.map(p=>dist(p,pos)),far=Math.max(...corners)
    const sides=[[0,py],[w,py],[px,0],[px,h]].map(p=>dist(worldAt(p),pos))
    if(Math.abs(width-w/Math.SQRT2/scale)>.00001||Math.abs(depth-h/Math.SQRT2/.53/scale)>.00001)throw Error('projection mismatch')
    return {w,h,level:i+1,scale,height:a.height,visualScale:a.visualScale,width,depth,area:width*depth,sides,corners,far,range:Math.min(far,distance)}
   })}finally{Object.assign(camera,before)}
  },{w,h,distance}))
 }
 await resize(page,1920,1080,full)
 assert.equal(views.length,12)
 if(process.env.SPEECH_CAMERA_REPORT)require('node:fs').writeFileSync(process.env.SPEECH_CAMERA_REPORT,JSON.stringify(views))
}
async function speechCheck(page,socket,packets){
 const cfg={"enabled":true,"background":"#fffdf2","opacity":0.94,"text":"#223737","font":14,"width":260,"lines":4,"radius":18,"border":"#d7d3c7","stroke":1,"shadow":0.14,"offsetX":0,"offsetY":0,"tail":"dots","residentStyle":"regular","npcStyle":"regular","fadeIn":150,"fadeOut":300,"minMs":4000,"maxMs":12000,"speed":17,"queue":5,"segment":true,"public":true,"private":true,"frustum":true,"distance":20,"maxVisible":6,"interior":true,"floor":true,"avoid":true,"priority":true,"mode":"public","debug":false}
 const settings=(revision,settings)=>socket.send(JSON.stringify({type:'speechSettings',seat:1,settings,island:'test',revision}))
 settings(1,cfg)
 await page.waitForFunction(()=>roomView.encounters.clouds.revision===1)
 await page.waitForFunction(()=>roomView.encounters.clouds.last)
 await measureSpeechView(page,cfg.distance)
 const messages=await page.evaluate(()=>{
  const at=islandClock.read()?.serverTime??Date.now()
  return ['resident','npc'].map((id,i)=>({type:'speech',seat:1,speaker:id,kind:i?'npc':'resident',visibility:'public',
   instance:roomView.roster.get(id).instanceId,messageId:id,conversation:'one',island:'test',revision:1,participant:true,
   interior:null,floor:null,startAt:at,expiresAt:at+12000,serverTime:at,text:i?'Xin chào! Tôi là thuyền trưởng.':'Chào bạn.'}))
 })
 const send=msg=>socket.send(JSON.stringify(msg))
 send({...messages[0],messageId:'private',visibility:'private',participant:false})
 send({...messages[0],messageId:'old',expiresAt:messages[0].startAt-1})
 send({...messages[0],messageId:'room',interior:'house'})
 await settle(page)
 assert.equal(await page.locator('.ghCloud').count(),0)
 send(messages[0]);send(messages[0]);send(messages[1])
 await page.waitForFunction(()=>document.querySelectorAll('#stage .ghCloud:not([hidden])').length===2)
 const inspect=()=>page.evaluate(()=>{
  const els=[...document.querySelectorAll('#stage .ghCloud:not([hidden])')]
  const boxes=els.map(el=>el.getBoundingClientRect())
  const labels=[...document.querySelectorAll('.characterNameplate:not([hidden])')].map(el=>el.getBoundingClientRect())
  const hit=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
  return {safe:boxes.every((b,i)=>b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight&&
   !labels.some(l=>hit(l,b))&&!boxes.slice(i+1).some(l=>hit(l,b))),fonts:els.map(e=>getComputedStyle(e).fontSize)}
 })
 assert.deepEqual(await inspect(),{safe:true,fonts:['14px','14px']})
 const fpsSpeech=await page.evaluate(async()=>{
  const start=performance.now()
  for(let i=0;i<60;i++){await new Promise(requestAnimationFrame);draw()}
  return Math.round(60000/(performance.now()-start))
 })
 console.log('Two bubbles, FPS',fpsSpeech)
 await page.evaluate(()=>{zoomToLevel(4);draw()})
 assert.equal((await inspect()).safe,true)
 await page.evaluate(()=>{
  const a=roomView.roster.get('npc')
  a.renderPosition=plus(a.position,[200,0]);draw()
 })
 assert.equal(await page.locator('.ghCloud:visible').count(),1)
 await page.evaluate(()=>{const a=roomView.roster.get('npc');a.renderPosition=a.position;draw()})
 assert.equal(await page.locator('.ghCloud:visible').count(),2)
 await resize(page,710,490,world)
 assert.ok(await page.locator('#stage .ghCloud:visible').count()>=1)
 assert.equal((await inspect()).safe,true)
 await resize(page,1920,1080,full)
 await page.evaluate(()=>{zoomToLevel(3);draw()})
 await page.evaluate(()=>{globalThis.speechEffects=Array.from(document.querySelectorAll('.ghCloud'),n=>n.getAnimations()[0])})
 settings(2,{...cfg,mode:'private',font:16,tail:'none'})
 await page.waitForFunction(()=>roomView.encounters.clouds.revision===2)
 assert.deepEqual(await page.evaluate(()=>{
  const states=speechEffects.map(effect=>effect.playState)
  delete globalThis.speechEffects
  return states
 }),['idle','idle'])
 assert.equal(await page.locator('.ghCloud').count(),0)
 await page.evaluate(()=>{
  const v=roomView,npc=v.roster.get('npc')
  globalThis.chatFixture={identity:identity.current,offers:v.npcOffers,npcId:npc.npcId,send:v.link.send,events:[]}
  identity.current=()=>({phase:'ready',record:{membership_id:'test'}})
  npc.npcId='fixture'
  v.npcOffers={fixture:{allowed:true,billing:'FREE'}}
  v.link.send=(op,data)=>{chatFixture.events.push({op,...data});return true}
  v.chat.receive({phase:'APPROACHING',target:npc.id,session:'fixture'})
  v.chat.receive({phase:'CONVERSATION_ACTIVE',session:'fixture',greeting:'Xin chào!'})
 })
 const npcChat=page.locator('.npc-dialog')
 assert.equal(await npcChat.locator('.talkMode,select,[data-visibility]').count(),0)
 assert.doesNotMatch(await npcChat.innerText(),/Public|Private|20 m|xung quanh/i)
 await npcChat.locator('textarea').fill('Chào bạn')
 await npcChat.locator('form button').click()
 const sent=await page.evaluate(()=>chatFixture.events)
 assert.equal(sent.length,1)
 assert.equal(sent[0].task,'say')
 assert.equal(sent[0].text,'Chào bạn')
 assert.equal('visibility' in sent[0],false)
 assert.equal(await npcChat.locator('.me[data-visibility]').count(),0)
 await page.evaluate(()=>{
  const v=roomView,c=chatFixture
  v.chat.reset();identity.current=c.identity;v.npcOffers=c.offers
  v.roster.get('npc').npcId=c.npcId;v.link.send=c.send
  delete globalThis.chatFixture
 })
 console.log('PASS NPC composer without private controls, visibility metadata or proximity warnings')
 const at=await page.evaluate(()=>islandClock.read()?.serverTime??Date.now())
 send({...messages[0],visibility:'private',revision:2,serverTime:at,startAt:at-3200,expiresAt:at+800})
 await page.locator('.ghCloud').waitFor()
 assert.equal(await page.locator('.ghCloud').evaluate(el=>getComputedStyle(el).fontSize),'16px')
 await page.locator('.ghCloud').waitFor({state:'detached'})
 assert.ok(packets.includes('speechView'))
 const count=packets.filter(op=>op==='speechView').length
 await page.evaluate(()=>{for(let i=0;i<30;i++)draw()})
 await settle(page)
 assert.equal(packets.filter(op=>op==='speechView').length,count)
 console.log('PASS speech, simultaneous speakers, NPC, private, viewport exit/entry, GAME_ONLY, zoom, realtime, expiry, stable view traffic',count)
}
async function loadWorld(browser,context,onPacket){
 const sockets=[],packets=[];let viewBytes=0
 const {page,errors}=await loadGame(browser,context,'mode=local&artSource=local',ws=>{
  sockets.push(ws)
  ws.onMessage(data=>{
   const packet=JSON.parse(data),{op}=packet
   packets.push(op)
   onPacket?.(packet)
   if(op==='speechView')viewBytes+=Buffer.byteLength(data)
  })
 })
 page.setDefaultTimeout(18000)
 await page.waitForFunction(()=>rendered)
 await page.addScriptTag({url:'http://localhost:18983/data/demo.js'})
 await page.evaluate(async()=>{
  entries=demoVillage.filter(completed).map(hydrate).filter(e=>Math.max(...models[e.residence.modelId].blocks.map(b=>b[4]))>=2).slice(0,1)
  state=contextFor(entries)
  await refresh()
  mpInfo.init(()=>{})
  identity.current=()=>({phase:'visitor'})
  const {start}=await import('./js/characters/crowd/room.js')
  await start()
  const {Link}=await import('./js/characters/crowd/link.js')
  const v=globalThis.roomView=npcSystem.control
  v.guest=false
  v.portrait={group:document.createElement('div'),sync(){},destroy(){}}
  v.focusOnJoin=true
  v.link=new Link(v,'fixture')
  v.link.token='intercepted-in-test'
  v.link.mapVersion='map'
  v.link.open()
 })
 await page.waitForFunction(()=>roomView.link.ws?.readyState===1)
 const [x,y]=await page.evaluate(()=>roomView.captain.position)
 const frame=no=>{
  const person=(id,offset)=>[id,1,'NPC_001',id,x+offset+no,y,1,'Idle',1,0,0,1,'idle',0,0,0,6]
  sockets[0].send(JSON.stringify({type:'frame',full:no===1,no,epoch:'e',map:'map',time:Date.now(),seat:1,
   ...(context?{pointNow:true,pace:1}:{}),active:true,own:'resident',online:2,people:[person('resident',0),person('npc',3)],
   instances:{npc:{npcId:'captain'}},tracks:{},routes:{}}))
 }
 sockets[0].send(JSON.stringify({type:'map',map:'map',social:true,speech:1,pointer:!!context,actions:1}))
 await page.waitForFunction(()=>roomView.link.social)
 frame(1)
 await page.waitForFunction(()=>roomView.ready&&!cameraSlide&&zoomLevelAt(camera.scale)===3)
 return {page,errors,frame,sockets,packets,x,get viewBytes(){return viewBytes}}
}
async function play(browser){
 const worldTest=await loadWorld(browser)
 const {page,errors,frame,sockets,packets,x}=worldTest
 await mode(page,full)
 const level=()=>page.evaluate(()=>zoomLevelAt(camera.scale))
 assert.equal(await level(),3)
 const rail=page.locator('#mapZoom')
 const fixed=await rail.boundingBox()
 await speechCheck(page,sockets[0],packets)
 console.log('Speech viewport payload bytes',worldTest.viewBytes)
 await page.evaluate(()=>{
  configureCamera({...cameraDefaults,lock:false});draw()
  const r=houseBounds(entries[0])
  const p=worldAt([(r.left+r.right)/2,(r.top+r.bottom)/2])
  setCamera(project(p),cameraZoom.overview()*zoomLevels[2]);draw()
  buildingInteractions.toggle(entries[0])
 })
 await page.locator('#buildingMenu').waitFor()
 await mode(page,full)
 assert.deepEqual(await rail.boundingBox(),fixed)
 await resize(page,540,440,world)
 await page.keyboard.press('Escape')
 await resize(page,1920,1080,full)
 assert.ok(await page.evaluate(()=>buildingInteractions.target===entries[0]))
 await page.evaluate(()=>{buildingInteractions.close();configureCamera(cameraDefaults);roomView.focus()})
 await page.waitForFunction(()=>!cameraSlide)
 assert.equal(await level(),3)
 console.log('PASS rendered world, login zoom, Building Info, retained selection and find')
 const dayStart=Math.floor(Date.now()/60000)*60000-3600000
 for(const phase of ['DAY','NIGHT']){
  await page.evaluate(({phase,dayStart})=>{
   const startMs=dayStart+(phase==='NIGHT'?10800000:0),endMs=startMs+10800000
   const now=startMs+3660000
   islandClock.sync(now,0,{islandId:'test',revision:phase==='DAY'?1:2,realAnchorAt:now,gameAnchorMs:28800000,
    realHoursPerGameDay:6,paused:false,lightingMode:'AUTO',lightingOverride:null,starts:[300,420,1020,1200],transitionDuration:1,
    light:{phase,version:1,startMs,endMs,next:[],windowId:[1,startMs,endMs].join('/')}})
   draw()
  },{phase,dayStart})
  await page.waitForFunction(p=>islandClock.read()?.light?.phase===p,phase)
  await page.locator('[data-zoom-level="4"]').click()
  // Locked zoom is applied in draw() on the next frame, without a slide.
  await page.waitForFunction(()=>!cameraSlide&&zoomLevelAt(camera.scale)===4)
  assert.equal(await level(),4)
  assert.equal(await page.locator('[data-zoom-level="1"]').count(),0)
  await resize(page,520,390,world)
  const before=await page.evaluate(()=>[lastFx,...roomView.world.people.map(a=>a.phase)])
  const no=phase==='DAY'?2:3
  frame(no)
  await page.waitForFunction(n=>roomView.world.no===n,no)
  await page.waitForFunction(before=>lastFx>before[0]&&roomView.world.people.every((a,i)=>a.phase!==before[i+1]&&a.phase!==1),before)
  assert.deepEqual(await page.evaluate(()=>roomView.world.people.map(a=>a.position[0])),[x+no,x+3+no])
  assert.ok(await page.evaluate(()=>roomView.link.online&&roomView.link.ws.readyState===1&&document.querySelector('#view').checkVisibility()))
  assert.equal(await level(),4)
  await resize(page,1920,1080,full)
  assert.equal(await level(),4)
  console.log('PASS',phase,'camera, game loop, NPC and resident updates over intercepted WebSocket')
 }
 await page.waitForFunction(()=>!nightCamera.moving)
 const mini=page.locator('#minimap'),atlas=page.locator('#islandAtlas')
 await mini.waitFor()
 const canvas=atlas.locator('canvas')
 const mapButton=page.locator('#chartOpen')
 for(const [w,h] of [[1920,1080],[2560,1440],[3840,2160]]){
  await resize(page,w,h,full)
  const r=await mini.boundingBox()
  assert.equal(r.x+r.width,w-24);assert.equal(r.y,20);assert.equal(r.width,216)
  await page.keyboard.press('Tab');await atlas.waitFor()
  const view=await page.evaluate(()=>JSON.stringify(camera))
  await page.locator('#chartMore').click()
  const b=await canvas.boundingBox()
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down()
  await page.mouse.move(b.x+b.width*.7,b.y+b.height*.44,{steps:4});await page.mouse.up()
  await page.keyboard.press('Tab');await atlas.waitFor({state:'hidden'})
  assert.equal(await page.evaluate(()=>JSON.stringify(camera)),view)
 }
 await resize(page,1920,1080,full)
 await page.evaluate(()=>{
  const form=document.createElement('form')
  form.id='chartTest';form.innerHTML='<input><input>'
  document.body.append(form);form.firstChild.focus()
 })
 await page.keyboard.press('Tab')
 assert.ok(!await atlas.isVisible())
 await page.evaluate(()=>document.getElementById('chartTest').remove())
 await page.locator('#chartFold').click();assert.equal(await mini.locator('canvas').isVisible(),false)
 await page.locator('#chartFold').click()
 await page.locator('#chartStatus').click();await page.locator('#mpBar').waitFor()
 await page.locator('#chartStatus').click()
 await mapButton.click()
 await canvas.click({position:{x:325,y:320}})
 assert.ok(await page.locator('#chartClear').isEnabled())
 await page.locator('#chartClear').click()
 await page.locator('#chartSites button').first().click()
 assert.equal(packets.filter(op=>op==='point').length,0)
 console.log('Route',await page.locator('#chartNav span').textContent())
 await resize(page,480,320,world)
 await resize(page,1920,1080,full)
 assert.ok(await atlas.isVisible()&&await page.locator('#chartClear').isEnabled())
 await page.locator('#chartClose').click()
 assert.equal(await page.evaluate(()=>{
  const p=roomView.actor.position.slice()
  const cmd=roomView.link.intent
  const push=cmd.push,actions=[]
  cmd.push=(type,payload)=>actions.push({type,payload})
  islandChart.open()
  document.querySelector('#chartGo').click()
  cmd.push=push
  return actions.length===1&&['point','door'].includes(actions[0].type)&&dist(p,roomView.actor.position)===0
 }),true)
 await page.evaluate(async()=>{
  await visit(entries[0])
  if(nightCamera.locked||!visiting)throw Error('detail view')
  document.querySelector('#interior').click()
  const floors=document.querySelectorAll('[data-floor]')
  if(floors.length<2)throw Error('need multi-storey fixture')
  floors[1].click()
  if(floorNo!==2||!interiorActive())throw Error('second storey')
  hideFloor();await leave();draw()
  if(!nightCamera.locked||nightCamera.level!==4)throw Error('resume lock')
 })
 console.log('PASS confirmed go-to, multiple floors and return to locked level 4')
 await page.evaluate(()=>{
  globalThis.fixtureSettings={member:'test',revision:10,camera:{...cameraDefaults,nightMin:2},map:{"minimap":true,"full":true,"size":216,"position":"top-right","insetX":24,"insetY":20,"opacity":1,"zoom":1,"background":"parchment","orientation":"north","player":true,"playerSize":13,"direction":true,"waypoint":true,"route":true,"publicBuildings":true,"port":true,"residential":true,"home":true,"connection":true,"hotkey":"Tab"},markers:[]}
  Object.defineProperty(islandData,'client',{value:{rpc:name=>{
   if(name!=='island_chart')throw Error(name)
   return {abortSignal:async()=>({data:structuredClone(fixtureSettings)})}
  }}})
  islandChart.session('test')
 })
 await page.waitForFunction(()=>nightCamera.min===2)
 await page.evaluate(()=>{
  fixtureSettings.revision++
  fixtureSettings.map.size=260;fixtureSettings.map.hotkey='M'
  fixtureSettings.markers=[{id:'abc',name:'Lighthouse',size:17,color:'#993315',icon:'star',target:'both',x:1,y:2}]
  fixtureSettings.camera.nightLock=false
  islandChart.refresh(11)
 })
 await page.waitForFunction(()=>!nightCamera.locked&&document.getElementById('minimap').offsetWidth===260)
 await mode(page,full)
 await page.keyboard.press('m');await atlas.waitFor()
 await page.getByText('Lighthouse',{exact:false}).first().waitFor()
 await page.keyboard.press('m');await atlas.waitFor({state:'hidden'})
 await page.evaluate(()=>{
  fixtureSettings.revision++
  fixtureSettings.markers=[]
  fixtureSettings.camera.nightLock=true
  islandChart.refresh(12)
 })
 await page.waitForFunction(()=>nightCamera.locked&&!document.getElementById('chartSites').innerText.includes('Lighthouse'))
 console.log('PASS new revision, night range, lock, hotkey and marker update without reload')
 const cdp=await page.context().newCDPSession(page)
 await cdp.send('Performance.enable')
 async function metrics(){
  await cdp.send('HeapProfiler.collectGarbage')
  const {metrics}=await cdp.send('Performance.getMetrics')
  return Object.fromEntries(metrics.filter(m=>['Timestamp','TaskDuration','JSHeapUsedSize','Nodes','JSEventListeners'].includes(m.name)).map(m=>[m.name,m.value]))
 }
 const gpu=await page.evaluate(()=>{
  const gl=document.createElement('canvas').getContext('webgl2')
  const ext=gl?.getExtension('WEBGL_debug_renderer_info')
  const name=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return name
 })
 console.log('WebGL device',gpu)
 const start=await metrics()
 const fps=await page.evaluate(async()=>{
  for(let i=0;i<20;i++){islandChart.open();document.getElementById('chartClose').click()}
  const s=performance.now()
  const actor=roomView.actor
  for(let i=0;i<60;i++){
   actor.renderPosition=plus(actor.position,[Math.sin(i/10),0]);invalidate()
   await new Promise(requestAnimationFrame)
  }
  actor.renderPosition=actor.position;invalidate()
  return Math.round(60000/(performance.now()-s))
 })
 const end=await metrics()
 console.log('PASS chart, Tab, pan, waypoint, restoration. Headless FPS',fps,'metrics',start,end)
 assert.ok(end.JSEventListeners-start.JSEventListeners<20)
 assert.ok(end.JSHeapUsedSize-start.JSHeapUsedSize<5000000)
 assert.equal(sockets.length,1)
 assert.equal(packets.filter(op=>op==='auth').length,1)
 await page.evaluate(()=>{
  globalThis.measureCount=0
  const rail=document.querySelector('#mapZoom'),read=rail.getBoundingClientRect.bind(rail)
  rail.getBoundingClientRect=()=>{measureCount++;return read()}
 })
 await page.evaluate(()=>new Promise(done=>{
  let n=0
  function tick(){if(++n===15)done(true);else requestAnimationFrame(tick)}
  requestAnimationFrame(tick)
 }))
 assert.equal(await page.evaluate(()=>measureCount),0)
 console.log('PASS no HUD polling across 15 game frames')
 assert.deepEqual(errors,[])
 await page.close()
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  if(!process.argv.includes('--world-only'))await panels(browser)
  await play(browser)
 }finally{await browser.close()}
}
module.exports={loadWorld}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1})
