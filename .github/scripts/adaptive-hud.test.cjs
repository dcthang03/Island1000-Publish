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
 await $('#officeClose').click()
 assert.deepEqual(await page.evaluate(()=>{loginObserver.disconnect();return loginModes}),[])
 console.log('PASS sign-in, Mail relocation and account panel entrance without spurious hiding')
 for(const [w,h] of [[1920,1080],[2560,1440],[3840,2160]]){
  await resize(page,w,h,full)
  const box=await $('#mapZoom').boundingBox()
  const meter=await $('#aiSpirit').boundingBox()
  assert.deepEqual(box,{x:20,y:h/2-108,width:36,height:216})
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

async function play(browser){
 const sockets=[],packets=[]
 const {page,errors}=await loadGame(browser,null,'mode=local&artSource=local',ws=>{
  sockets.push(ws)
  ws.onMessage(data=>packets.push(JSON.parse(data).op))
 })
 page.setDefaultTimeout(18000)
 await page.waitForFunction(()=>rendered)
 await page.addScriptTag({url:'http://localhost:18983/data/demo.js'})
 await page.evaluate(async()=>{
  entries=demoVillage.filter(completed).slice(0,1).map(hydrate)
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
   active:true,own:'resident',online:2,people:[person('resident',0),person('npc',3)],
   instances:{npc:{npcId:'captain'}},tracks:{},routes:{}}))
 }
 frame(1)
 await page.waitForFunction(()=>roomView.ready&&!cameraSlide)
 await mode(page,full)
 const level=()=>page.evaluate(()=>zoomLevelAt(camera.scale))
 assert.equal(await level(),3)
 const rail=page.locator('#mapZoom')
 const fixed=await rail.boundingBox()
 await page.evaluate(()=>{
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
 await page.evaluate(()=>{buildingInteractions.close();roomView.focus()})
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
  await page.waitForFunction(()=>!cameraSlide)
  assert.equal(await level(),4)
  assert.equal(await page.locator('[data-zoom-level="1"]').isDisabled(),phase==='NIGHT')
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
run().catch(e=>{console.error(e);process.exitCode=1})
