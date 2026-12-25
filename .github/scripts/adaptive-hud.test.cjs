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
 await page.evaluate(()=>{
  const link={online:true,active:true,ws:{readyState:1},view:{roster:new Map()}}
  mpInfo.island('live');mpInfo.inRoom=true
  mpInfo.state(link,'Trực tuyến')
  mpInfo.presence({roster:[],online:0,ping:58})
  islandMap.configure();islandMap.tick(performance.now())
 })
 await $('#atlasWifi[data-quality=good]').waitFor()
 assert.match(await $('#atlasWifi').getAttribute('title'),/58 ms/)
 await $('#atlasWifi').click()
 await $('#mpDebug[open]').waitFor()
 await $('#mpRoster').click()
 await $('#mpList').waitFor({state:'attached'})
 assert.ok(await $('#mpPanel').isHidden())
 await $('#mpClose').click()
 await page.evaluate(()=>{mpInfo.presence({roster:[],online:0,ping:301});islandMap.tick(performance.now()+510)})
 await $('#atlasWifi[data-quality=warn]').waitFor()
 await page.evaluate(()=>{mpInfo.link.online=false;mpInfo.link.ws.readyState=3;mpInfo.link.retry=1;islandMap.tick(performance.now()+1020)})
 await $('#atlasWifi.retry[data-quality=lost]').waitFor()
 await page.evaluate(()=>{mpInfo.reset(true);mpInfo.guest()})
 console.log('PASS presence latency, warning, disconnection, reconnect and online roster')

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
 for(const [w,h] of [[1920,1080],[2560,1440],[3440,1440],[3840,2160]]){
  await resize(page,w,h,full)
  const box=await $('#miniMap').boundingBox()
  const meter=await $('#aiSpirit').boundingBox()
  assert.deepEqual(box,{x:w-244,y:20,width:220,height:220})
  await page.evaluate(()=>openChat())
  const input=$('.ghComposer textarea')
  await input.fill('Chưa gửi 🌴 '+w)
  await input.evaluate(e=>e.setSelectionRange(2,6))
  await mode(page,full)
  assert.deepEqual(await $('#miniMap').boundingBox(),box)
  await resize(page,680,h,full)
  await page.evaluate(value=>{
   aiTest.pct=value
   aiTest.change({new:{revision:++aiTest.revision}})
  },w/100)
  await page.waitForFunction(value=>document.querySelector('#aiSpirit [data-vessel=personal] b').textContent===value,w/100+'%')
  for(const selector of ['#captainControl','#walletBalance','#spiritVessel','.spiritEnergy','#aiSpirit','#miniMap',
   '#places','#gameClock','#atlasWifi','#residentMailbox','#zoom','.ghChat']){
   assert.ok(await $(selector).evaluate(el=>el.getBoundingClientRect().width>0&&!el.closest('[inert]')&&
    getComputedStyle(el).visibility==='visible'),selector)
  }
  // Never suspend a resident's base HUD or discard an in-progress chat.
  assert.ok(await input.evaluate(e=>document.activeElement===e))
  await resize(page,w,520,full)
  await resize(page,w,h,full)
  assert.deepEqual(await $('#aiSpirit').boundingBox(),meter)
  assert.equal(await $('#aiSpirit [data-vessel=personal] b').textContent(),w/100+'%')
  assert.equal(await page.evaluate(()=>aiTest.channels),1)
  assert.deepEqual(await input.evaluate(el=>[el.value,el.selectionStart,el.selectionEnd,document.activeElement===el]),
   ['Chưa gửi 🌴 '+w,2,6,true])
  assert.equal(await $('.ghMini').count(),0)
  assert.equal(await page.evaluate(()=>sent.length),0)
  await page.evaluate(()=>testView.encounters.reset())
  console.log('PASS',w,h,'Chat, draft, selection, keyboard, fixed minimap')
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
 for(const [width,height] of [[1920,1080],[1250,1080],[1024,768],[1280,720],[3440,1440]]){
  await resize(page,width,height,full)
  const reserved=await page.evaluate(()=>['#hudTop','#hudTime','#captainTools','#spiritVessel','#resident','.npc-dialog'].map(s=>{
   const {left,right,top,bottom}=document.querySelector(s).getBoundingClientRect()
   return {s,left,right,top,bottom}
  }))
  for(const panel of reserved.slice(-2)){
   assert.ok(panel.left>=0&&panel.right<=width&&panel.bottom<=height,JSON.stringify(panel))
   for(const r of reserved)if(r!==panel){
    assert.ok(panel.left>=r.right||panel.right<=r.left||panel.top>=r.bottom||panel.bottom<=r.top,JSON.stringify([panel,r]))
   }
  }
 }
 await resize(page,1920,1080,full)
 await $('#resident[data-state=open]').waitFor()
 await $('.npc-dialog').waitFor()
 await page.evaluate(()=>{testView.chat.reset();residentPanel.close()})
 await $('#resident').waitFor({state:'hidden'})
 await $('#residentMailbox').click()
 await mode(page,full)
 await resize(page,680,540,full)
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
 // The original 24/48px hysteresis still applies to the guest view.
 await page.evaluate(()=>islandWallet.sync(null))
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
   const left=document.querySelector('#hudIdentity').getBoundingClientRect().right+px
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
 for(let i=0;i<18;i++)await page.setViewportSize({width:1920-i,height:320+i*3})
 await mode(page,world)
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
 const rail=page.locator('#miniMap')
 await page.waitForFunction(()=>document.querySelector('#miniMap canvas').width>=220)
 const home=await page.evaluate(()=>JSON.stringify(camera))
 const drag=async(x,y)=>{
  await page.mouse.move(x,y);await page.mouse.down()
  await page.mouse.move(x+90,y+40,{steps:5});await page.mouse.up()
 }
 await drag(910,460)
 assert.equal(await page.evaluate(()=>JSON.stringify(camera)),home)
 await page.keyboard.press('Tab')
 await page.locator('#worldAtlas').waitFor()
 const transform=()=>page.evaluate(()=>document.querySelector('.atlasField canvas').toDataURL().slice(-4000))
 const beforeMap=await transform()
 await page.mouse.move(900,420)
 await page.mouse.wheel(0,-600)
 await drag(950,520)
 assert.notEqual(await transform(),beforeMap)
 await page.keyboard.press('Escape')
 await page.locator('#worldAtlas').waitFor({state:'hidden'})
 assert.equal(await page.evaluate(()=>JSON.stringify(camera)),home)
 await page.locator('#atlasExpand').click()
 await page.keyboard.press('Tab')
 await page.locator('#worldAtlas').waitFor({state:'hidden'})
 assert.equal(packets.filter(op=>op==='point').length,0)
 console.log('PASS locked pan, Tab, Esc, independent zoom and drag')

 const fixed=await rail.boundingBox()
 await page.evaluate(()=>{
  const r=houseBounds(entries[0])
  const p=worldAt([(r.left+r.right)/2,(r.top+r.bottom)/2])
  roomView.actor.position=roomView.actor.renderPosition=p
  roomView.focus();draw()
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
  assert.equal(await page.locator('[data-zoom-level]').count(),0)
  await page.mouse.move(780,460)
  await page.mouse.wheel(0,200)
  assert.equal(await level(),3)
  await resize(page,520,390,world)
  const before=await page.evaluate(()=>[lastFx,...roomView.world.people.map(a=>a.phase)])
  const no=phase==='DAY'?2:3
  frame(no)
  await page.waitForFunction(n=>roomView.world.no===n,no)
  await page.waitForFunction(before=>lastFx>before[0]&&roomView.world.people.every((a,i)=>a.phase!==before[i+1]&&a.phase!==1),before)
  assert.deepEqual(await page.evaluate(()=>roomView.world.people.map(a=>a.position[0])),[x+no,x+3+no])
  assert.ok(await page.evaluate(()=>roomView.link.online&&roomView.link.ws.readyState===1&&document.querySelector('#view').checkVisibility()))
  assert.equal(await level(),3)
  await resize(page,1920,1080,full)
  assert.equal(await level(),3)
  console.log('PASS',phase,'camera, game loop, NPC and resident updates over intercepted WebSocket')
 }
 assert.equal(sockets.length,1)
 assert.equal(packets.filter(op=>op==='auth').length,1)
 await page.evaluate(()=>{
  globalThis.measureCount=0
  const rail=document.querySelector('#miniMap'),read=rail.getBoundingClientRect.bind(rail)
  rail.getBoundingClientRect=()=>{measureCount++;return read()}
 })
 await page.evaluate(()=>new Promise(done=>{
  let n=0
  function tick(){if(++n===15)done(true);else requestAnimationFrame(tick)}
  requestAnimationFrame(tick)
 }))
 assert.equal(await page.evaluate(()=>measureCount),0)
 console.log('PASS no HUD polling across 15 game frames')
 await page.evaluate(()=>{
  const form=document.createElement('form')
  form.id='chatFixture';form.innerHTML='<input><button type="button">Send</button>'
  document.body.append(form);form.firstChild.focus()
 })
 await page.keyboard.press('Tab')
 assert.ok(await page.locator('#worldAtlas').isHidden())
 await page.evaluate(()=>{
  document.querySelector('#chatFixture').remove()
  globalThis.runtime={island:'test',member:'m',revision:1,free:true,config:{zoom:262}}
  globalThis.reads=0
  islandClock.identify('test','Diary Island')
  Object.defineProperty(islandData,'client',{value:{rpc:(op,args)=>{
   if(op!=='icc_camera_map'||args.p_op!=='runtime'||args.p_island!=='test')throw Error('unexpected RPC')
   reads++
   return {abortSignal:async()=>({data:structuredClone(runtime)})}
  }}})
  residentCamera.identify({membership_id:'m',role:'owner'})
 })
 await page.locator('#atlasFree').click()
 await page.waitForFunction(()=>residentCamera.free)
 const original=await page.evaluate(()=>structuredClone(camera))
 await drag(900,510)
 await page.mouse.wheel(0,-240)
 await page.waitForFunction(s=>camera.scale>s,original.scale)
 assert.notDeepEqual(await page.evaluate(()=>camera.pos),original.pos)
 await page.evaluate(()=>roomView.focus())
 await page.waitForFunction(()=>residentCamera.locked&&!residentCamera.snap)
 assert.deepEqual(await page.evaluate(()=>camera),original)
 await page.locator('#atlasFree').click()
 await page.waitForFunction(()=>residentCamera.free)
 await page.evaluate(()=>{
  runtime={...runtime,revision:2,free:false,config:{zoom:300,width:240,npcs:false}}
  residentCamera.hint({island_id:'unrelated',revision:99})
  for(let n=0;n<10;n++)residentCamera.hint({island_id:'test',revision:2,free:true,config:{zoom:999}})
 })
 await page.waitForFunction(()=>residentCamera.revision===2&&!residentCamera.free&&camera.scale===cameraUnit(mapViewport)*3)
 assert.equal((await rail.boundingBox()).width,240)
 assert.equal(await page.evaluate(()=>reads),4)
 assert.ok(await page.locator('#atlasFree').isHidden())
 assert.ok(await page.locator('.atlasLegend').evaluate(el=>!el.textContent.includes('NPC')))
 console.log('PASS form Tab, Owner Free Camera, pan/zoom, Find, coalesced revision and immediate permission revocation')
 await page.evaluate(()=>{
  residentCamera.identify(null)
  roomView.focus()
 })
 await settle(page)
 if(process.env.MAP_QA)await page.screenshot({path:process.env.MAP_QA+'/hud.png'})
 await page.locator('#atlasExpand').click()
 await page.waitForTimeout(200)
 if(process.env.MAP_QA)await page.screenshot({path:process.env.MAP_QA+'/map.png'})
 await page.locator('#atlasHome').click()
 await page.locator('#atlasReset').click()
 await page.locator('#atlasClose').click()
 await page.locator('#worldAtlas').waitFor({state:'hidden'})
 const result=await page.evaluate(async()=>{
  const overlay=document.querySelector('#worldAtlas'),start=document.querySelector('#atlasExpand')
  const canvases=[...overlay.querySelectorAll('canvas')]
  const close=document.querySelector('#atlasClose')
  for(let n=0;n<20;n++){start.click();close.click()}
  await new Promise(done=>setTimeout(done,490))
  const retained=canvases.every(c=>c.width===1&&c.isConnected)
  const layers=document.querySelectorAll('#worldAtlas canvas,#miniMap canvas').length
  const now=performance.now(),a=roomView.actor,p=a.renderPosition
  const times=[]
  const base=document.querySelector('#miniMap canvas').getContext('2d')
  const draw=base.drawImage;let repaints=0
  base.drawImage=function(...args){repaints++;return draw.apply(this,args)}
  for(let n=1;n<=300;n++){
   a.renderPosition=[p[0]+n*.01,p[1]]
   const before=performance.now()
   islandMap.tick(now+n*40)
   times.push(performance.now()-before)
  }
  a.renderPosition=p;base.drawImage=draw;islandMap.configure()
  return {retained,layers,repaints,mean:times.reduce((a,b)=>a+b)/times.length,p95:times.sort((a,b)=>a-b)[284]}
 })
 assert.equal(result.layers,4);assert.equal(result.retained,true);assert.equal(result.repaints,0)
 assert.equal(sockets.length,1)
 assert.equal(packets.filter(op=>op==='point').length,0)
 console.log('PASS 20 open/close cycles, 300 moving marker batches (ms)',result)
 if(process.env.MAP_QA){
  const samples=await page.evaluate(async()=>{
   const output=[],base=residentCamera.config
   for(const enabled of [false,true,true,false]){
    residentCamera.config={...base,enabled}
    islandMap.configure()
    await new Promise(resolve=>setTimeout(resolve,300))
    let n=0,start=performance.now()
    const a=roomView.actor,p=a.renderPosition
    do{
     await new Promise(requestAnimationFrame)
     a.renderPosition=[p[0]+Math.sin(n/24)*3,p[1]]
     invalidate();n++
    }while(performance.now()-start<2000)
    output.push({enabled,fps:+(n*1000/(performance.now()-start)).toFixed(1)})
    a.renderPosition=p
   }
   residentCamera.config=base;islandMap.configure()
   return output
  })
  console.log('Moving actor, requestAnimationFrame samples',samples)
 }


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
