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
  assert.equal(await $('#mapZoom,[data-zoom-level]').count(),0)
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
  assert.equal(await page.evaluate(()=>localStorage.getItem('diary.island.language')),'vi')
  assert.equal(await vi.getAttribute('aria-pressed'),'true')
  assert.deepEqual(await liveState(),snapshot)
  await en.press('Enter')
  assert.equal(await page.evaluate(()=>localStorage.getItem('diary.island.language')),'en')
  assert.deepEqual(await liveState(),snapshot)
  const geometry=()=>page.evaluate(()=>[fixture.actor.scale,fixture.actor.visualScale,fixture.actor.effectiveMoveSpeed,houseFrame(entries[0])])
  const original=await geometry()
  let previous
  // The same pointer location must pick the same world destination at all four levels.
  for(let i=1;i<=4;i++){
   await page.evaluate(i=>{setCamera(project(fixture.goal),cameraZoom.overview()*zoomLevels[i-1]);draw()},i)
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
  await shot('atlas',1640,0,280,375)
  await shot('brand',674,0,572,170)
  for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160],[3440,1440]]){
   await page.setViewportSize({width,height})
   await page.waitForFunction(w=>mapViewport.w===w,width)
   const error=await page.evaluate(()=>{
    const p=[21,18]
    return dist(p,worldAt(screen(p)))
   })
   assert.ok(error<1e-9)
   assert.deepEqual(await $('#miniMap').boundingBox(),{x:width-244,y:20,width:220,height:220})
  }
  await page.setViewportSize({width:1920,height:1080})
  await verifyWallet()
  assert.deepEqual(errors,[])
  console.log('PASS pathfinding, hit tests, projection, fixed minimap and saved language')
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
    return {member,items:p_page?[{...item,incoming:false}]:Array(16).fill(item)}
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
  assert.ok(box.width<=360&&box.x>balance.x+balance.width)
  assert.equal(await panel.locator('[role=tab]').count(),3)
  await panel.locator('li').first().click()
  await wallet.click()
  assert.ok(await panel.isHidden())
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
  await shot('wallet',0,0,710,540)
  await panel.locator('[data-filter=sent]').click()
  await panel.locator('.out').waitFor()
  assert.equal(await panel.locator('li').count(),1)
  await panel.locator('[data-filter=received]').click()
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
