// Real PC canvas and local map assets. No account, live server or transfer is used.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../..',process.argv.includes('--pages')?'_site':'.')
const origin='http://localhost:18985'
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},serviceWorkers:'block'})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',e=>{if(!errors.length)console.error(e.stack);errors.push(e.message)})
  await page.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin!==origin||url.pathname.includes('/audio/'))return r.abort()
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname))
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.abort()
   return r.fulfill({path:file})
  })
  await page.routeWebSocket('**/*',ws=>ws.close())
  await page.addInitScript(()=>localStorage.setItem('diary.island.language','en'))
  await page.goto(origin+'/index.html?mode=local&artSource=local')
  await page.waitForFunction(()=>rendered)
  const $=s=>page.locator(s)
  const stop=i=>$('[data-zoom-level="'+i+'"]')
  const shot=(name,x,y,width,height)=>process.env.HUD_SHOTS&&page.screenshot({
   path:path.join(process.env.HUD_SHOTS,name+'.png'),clip:{x,y,width,height}})
  const flags=$('#hudIdentity .languagePicker')
  assert.equal(await flags.locator('button').count(),2)
  assert.equal(await flags.locator('[role=menu]').count(),0)
  assert.deepEqual(await flags.locator('button').evaluateAll(nodes=>nodes.map(b=>
   [b.dataset.language,b.title,b.getAttribute('aria-label'),b.getAttribute('aria-pressed')])),
   [['en','English','English','true'],['vi','Tiếng Việt','Tiếng Việt','false']])
  const [a,b]=await flags.locator('svg').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))
  assert.deepEqual([a.width,a.height,b.width,b.height,b.x-a.right],[24,16,24,16,8])
  const vi=flags.locator('[data-language=vi]'),en=flags.locator('[data-language=en]')
  assert.equal(await vi.evaluate(el=>getComputedStyle(el).opacity),'0.55')
  assert.equal(await vi.evaluate(el=>getComputedStyle(el).transitionDuration),'0.15s')
  await vi.hover()
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-language=vi]')).opacity==='1')
  assert.equal(await page.evaluate(()=>localStorage.getItem('diary.island.language')),'en')
  assert.deepEqual(await $('#mapZoom button').evaluateAll(nodes=>nodes.map(n=>n.id||n.innerText)),
   ['zoomIn','','','','','zoomOut'])
  await page.addScriptTag({url:origin+'/data/demo.js'})
  await page.evaluate(async()=>{
   entries=demoVillage.filter(completed).slice(0,1).map(hydrate)
   state=contextFor(entries)
   await refresh()
   const {NavigationController}=await import('./js/characters/owner/navigation.js')
   const {CharacterCameraController}=await import('./js/characters/owner/camera.js')
   const {CrowdRenderer}=await import('./js/characters/crowd/renderer.js')
   const {loadAtlas}=await import('./js/characters/engine.js')
   const {captain,makeCaptain,onDeck,foreground}=await import('./js/characters/captain.js')
   const atlas=await loadAtlas(captain.atlas,new AbortController().signal,true)
   const actor=makeCaptain(0,atlas),navigation=new NavigationController()
   const tracking=new CharacterCameraController(actor)
   globalThis.fixture={actor,tracking,goal:onDeck([52,65]),inspected:0,moves:[]}
   npcSystem=new CrowdRenderer(atlas,[],foreground,a=>{if(a===actor)fixture.inspected++})
   npcSystem.bind(actor)
   npcSystem.entities.push(actor)
   npcSystem.control={navigation,player:actor,camera:tracking,sync(){},update(dt){tracking.update(dt)},
    cancelPreview(){},canCommand:()=>false,cursor:()=>'move',paint(){},
    destination(pt){fixture.moves.push(navigation.plan(actor.position,worldAt(pt)))}}
   setCamera(project(fixture.goal),cameraZoom.overview())
   draw()
  })
  if(process.argv.includes('--wallet-only')){
   await verifyWallet()
   assert.deepEqual(errors,[])
   return
  }
  const liveState=()=>page.evaluate(()=>[camera,fixture.actor.position,fixture.actor===npcSystem.entities[0],fixture.moves.length])
  const snapshot=await liveState()
  await vi.click()
  assert.equal(await $('#mapZoom').getAttribute('aria-label'),'Thu phóng bản đồ')
  assert.equal(await page.evaluate(()=>localStorage.getItem('diary.island.language')),'vi')
  assert.equal(await vi.getAttribute('aria-pressed'),'true')
  assert.deepEqual(await liveState(),snapshot)
  await en.press('Enter')
  assert.equal(await $('#mapZoom').getAttribute('aria-label'),'Map zoom')
  assert.equal(await page.evaluate(()=>localStorage.getItem('diary.island.language')),'en')
  assert.deepEqual(await liveState(),snapshot)
  const level=async i=>{
   await page.waitForFunction(()=>!cameraSlide)
   assert.equal(await stop(i).getAttribute('aria-pressed'),'true')
   assert.equal(await $('#zoomIn').isDisabled(),i===4)
   assert.equal(await $('#zoomOut').isDisabled(),i===1)
   const [ratio,free]=await page.evaluate(()=>[camera.scale/cameraZoom.overview(),fixture.tracking.mode])
   assert.ok(Math.abs(ratio-4*Math.pow((1+Math.sqrt(5))/2,i-1))<1e-12,ratio)
   assert.equal(free,'FREE_CAMERA')
  }
  const geometry=()=>page.evaluate(()=>[fixture.actor.scale,fixture.actor.visualScale,fixture.actor.effectiveMoveSpeed,houseFrame(entries[0])])
  const original=await geometry()
  let previous
  // The same pointer location must pick the same world destination at all four levels.
  for(let i=1;i<=4;i++){
   await $('#zoomIn').click()
   await level(i)
   await page.evaluate(()=>{setCamera(project(fixture.goal));draw()})
   assert.deepEqual(await geometry(),original)
   await page.mouse.click(960,540)
   const trip=await page.evaluate(()=>fixture.moves.at(-1))
   assert.equal(await page.evaluate(()=>fixture.moves.length),i)
   assert.ok(trip?.length>0&&trip.path.length>0,JSON.stringify(await page.evaluate(()=>[camera.pos,fixture.goal,worldAt([960,540]),fixture.actor.position,fixture.moves])))
   if(previous)assert.ok(Math.abs(trip.length-previous.length)<1e-8)
   previous=trip
   const actorPoint=await page.evaluate(()=>{
    const o=npcSystem.order[0]
    const {ox,oy,scale}=panels()[0]
    for(let j=5;j<16;j++)for(let k=7;k<14;k++){
     const p=[Math.round(ox+(o.x+o.w*k/20)*scale),Math.round(oy+(o.y+o.h*j/20)*scale)]
     if(mapTarget(p).actor===fixture.actor)return p
    }
   })
   assert.ok(actorPoint,'opaque actor pixel')
   await page.mouse.click(...actorPoint)
   assert.equal(await page.evaluate(()=>fixture.inspected),i)
   const housePoint=await page.evaluate(()=>{
    const e=entries[0],{left,right,top,bottom}=houseFrame(e)
    setCamera([(left+right)/2,(top+bottom)/2])
    draw()
    for(let j=3;j<8;j++)for(let k=3;k<8;k++){
     const p=screen(invert([left+(right-left)*k/10,top+(bottom-top)*j/10])).map(Math.round)
     if(mapTarget(p).house===e)return p
    }
   })
   assert.ok(housePoint,'opaque building pixel')
   await page.mouse.click(...housePoint)
   assert.equal(await page.evaluate(()=>buildingInteractions.target===entries[0]),true)
   await page.evaluate(()=>buildingInteractions.close())
  }
  await $('#zoomOut').click()
  await level(3)
  await shot('stops',0,390,162,312)
  await shot('brand',674,0,572,170)
  console.log('PASS ground clicks, navigation, actor pixels, building selection, geometry and pace at all four stops')
  // Sample the existing flight at known fractional times, then retarget within one frame.
  const rapid=await page.evaluate(()=>{
   setCamera([25,-17],cameraZoom.overview()*4)
   fixture.tracking.track()
   $('#zoomIn').click()
   const initial=camera.scale,flight=cameraSlide
   flight.start=performance.now()-112.5
   stepCamera()
   const live=camera.scale
   $('#zoomIn').click()
   const next=cameraSlide
   $('#zoomIn').click()
   const last=cameraSlide
   $('#zoomOut').click()
   return {ratio:(live-initial)/(flight.to.scale-initial),pos:camera.pos,
    levels:[flight.level,next.level,last.level,cameraSlide.level],duration:cameraSlide.duration,
    continuous:[next,last,cameraSlide].every(f=>f.from.scale===live)&&camera.scale===live}
  })
  assert.ok(Math.abs(rapid.ratio-.0625)<.008)
  assert.deepEqual(rapid.levels,[2,3,4,3])
  assert.deepEqual(rapid.pos,[25,-17])
  assert.equal(rapid.continuous,true)
  assert.equal(rapid.duration,450)
  await level(3)
  for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
   await page.setViewportSize({width,height})
   await page.waitForFunction(w=>mapViewport.w===w,width)
   await level(3)
   for(const i of [1,4,2,3]){
    await stop(i).click()
    await level(i)
    assert.deepEqual(await page.evaluate(()=>camera.pos),[25,-17])
    assert.ok(await page.evaluate(()=>{
     const p=[21,18]
     return dist(p,worldAt(screen(p)))<1e-8
    }))
   }
   const rail=$('#mapZoom'),box=await rail.boundingBox()
   assert.equal(box.x,20)
   assert.equal(box.width,36)
   assert.equal(box.y+box.height/2,height/2)
   for(const selector of ['#resident','#blueprint']){
    if(selector==='#resident'){
     await page.evaluate(()=>residentPanel.show(entries[0],'wall'))
     await $('#resident[data-state=open]').waitFor()
    }else await page.evaluate(()=>startDraft(entries[0].residence.modelId))
    const side=await $(selector).boundingBox(),moved=await rail.boundingBox()
    assert.ok(moved.x+moved.width+8<=side.x,'controller clears '+selector)
    assert.deepEqual(moved,box)
    await stop(2).click()
    await level(2)
    assert.ok(await $(selector).isVisible())
    if(selector==='#resident'){
     if(width===1920)await shot('wall',width-620,300,620,476)
     await page.evaluate(()=>residentPanel.close(true))
    }else await page.evaluate(()=>cancelDraft())
    assert.deepEqual(await rail.boundingBox(),box)
    await stop(3).click()
    await level(3)
   }
   console.log('PASS golden levels, projection, left rail, wall, blueprint and stable anchor',width,height)
  }
  await page.evaluate(()=>setCamera([9000,-9000]))
  await stop(1).click()
  await level(1)
  assert.ok(await page.evaluate(()=>{
   const {ox,oy,scale,w}=panels()[0],r=terrainRect
   return Math.abs(ox+(r.x+r.w)*scale-w-1)<1e-7&&Math.abs(oy+r.y*scale+1)<1e-7
  }))
  await page.evaluate(()=>{if(fixture.moves.length!==4)throw Error('Unexpected ground input')})
  await verifyWallet()
  assert.deepEqual(errors,[])
  console.log('PASS rapid retarget, 450 ms cubic, no follow, pan bounds, saved language')
  // Mount the same portrait and wallet as a resident, with a local read-only RPC fixture.
  async function verifyWallet(){
  await page.setViewportSize({width:1920,height:1080})
  await page.waitForFunction(()=>mapViewport.w===1920)
  await page.evaluate(async()=>{
   const {createPortrait}=await import('./js/characters/owner/portrait.js')
   const record={membership_id:'test',display_name:'Hạ Vy'}
   identity.current=()=>({phase:'ready',record})
   const wallet=fixture.wallet={reads:0,pages:[],amount:'12.34567890'}
   islandData.wallet=async(name,member,{p_page}={})=>{
    if(name==='wallet_state'){
     wallet.reads++
     return {member,balance:wallet.amount,booked:wallet.amount,held:'0.00000000',enabled:true}
    }
    if(name!=='wallet_history')throw Error('Unexpected wallet write')
    wallet.pages.push(p_page)
    const item={time:'2026-12-24T00:00Z',kind:'wall',amount:'0.01000000',incoming:true,status:'posted'}
    return {member,items:p_page?[]:Array(16).fill(item)}
   }
   const portrait=createPortrait(()=>fixture.tracking.focus(),null,null,'RES_F001')
   islandWallet.mount(portrait.group)
   islandWallet.sync(record.membership_id)
   setCamera(project(fixture.goal))
  })
  await page.waitForFunction(()=>islandWallet.balance===1234567890n)
  const wallet=$('#walletBalance'),panel=$('.walletInfo')
  assert.equal(await wallet.textContent(),'$012.34')
  const before=await page.evaluate(()=>[camera,fixture.moves.length,fixture.wallet.reads])
  await wallet.click()
  await panel.waitFor()
  assert.equal(await panel.locator('li').count(),15)
  const box=await panel.boundingBox(),balance=await wallet.boundingBox()
  assert.ok(box.width>=260&&box.width<=300&&box.y>balance.y+balance.height)
  assert.ok(Math.abs(box.x-balance.x)<15)
  assert.equal(await panel.evaluate(node=>getComputedStyle(node).transitionDuration),'0.22s, 0.22s, 0s')
  await panel.locator('li').first().click()
  await wallet.click()
  assert.equal(await panel.evaluate(node=>getComputedStyle(node).transitionDuration),'0.17s, 0.17s, 0s')
  assert.equal(await panel.evaluate(node=>getComputedStyle(node).transitionDelay),'0s, 0s, 0.17s')
  await wallet.click()
  await page.keyboard.press('Escape')
  assert.equal(await wallet.getAttribute('aria-expanded'),'false')
  await wallet.click()
  await page.mouse.click(960,540)
  assert.equal(await wallet.getAttribute('aria-expanded'),'false')
  assert.deepEqual(await page.evaluate(()=>fixture.wallet.pages),[0])
  assert.deepEqual(await page.evaluate(()=>[camera,fixture.moves.length,fixture.wallet.reads]),before)
  await wallet.click()
  await panel.locator('li').first().click()
  await shot('wallet',0,0,430,720)
  await panel.locator('footer button').last().click()
  assert.match(await panel.innerText(),/No transactions yet/)
  await panel.locator('footer button').first().click()
  assert.equal(await panel.locator('li').count(),15)
  await page.evaluate(async()=>{fixture.wallet.amount='10.00000001';await islandWallet.refresh()})
  assert.equal(await wallet.innerText(),'$010.00')
  assert.deepEqual(await panel.locator('dd').allTextContents(),['$010.00','$000.00','$010.00'])
  assert.equal(await page.evaluate(()=>islandWallet.balance),1000000001n)
  await page.evaluate(()=>islandWallet.sync(null))
  assert.equal(await $('#walletCluster').isHidden(),true)
  assert.equal(await panel.locator('li,dd').count(),0)
  await $('#captainControl').click()
  await page.waitForFunction(()=>!cameraSlide)
  assert.deepEqual(await page.evaluate(()=>camera.pos),await page.evaluate(()=>fixture.tracking.view().pos))
  console.log('PASS wallet anchor, cache, timing, dismissal, pagination, live balance, logout and portrait focus')
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
