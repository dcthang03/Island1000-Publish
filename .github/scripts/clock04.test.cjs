// The public PC entry with only local art and a fixed diary v1 clock packet.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../..'),origin='http://localhost:18984'
const startMs=Date.UTC(2026,11,1),endMs=1796093820000
const next=[1796104260000,1796115480000,1796125200000,1796136480000]
const packet={islandId:'diary',serverTime:startMs+30000,realAnchorAt:startMs,gameAnchorMs:0,revision:1,
 realHoursPerGameDay:6,paused:false,lightingMode:'AUTO',lightingOverride:null,transitionDuration:25,starts:[300,420,1020,1200],
 light:{version:1,phase:'DAY',cycleNumber:1,startMs,endMs,next,windowId:[1,startMs,next.at(-1)].join('/')}}
async function check(browser,timezoneId,photos){
 const page=await browser.newPage({timezoneId,viewport:{width:1920,height:1080},serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 let requests=0
 await page.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin==='https://diary-island-server.onrender.com'&&u.pathname==='/clock-config'){
   requests++
   return r.fulfill({json:packet,headers:{'access-control-allow-origin':origin}})
  }
  if(u.origin!==origin||u.pathname.includes('/audio/'))return r.abort()
  const file=path.resolve(root,'.'+decodeURIComponent(u.pathname))
  return file.startsWith(root+path.sep)&&fs.existsSync(file)?r.fulfill({path:file}):r.abort()
 })
 await page.routeWebSocket('**/*',ws=>ws.close())
 page.setDefaultTimeout(18000)
 await page.goto(origin+'/index.html?mode=local&artSource=local')
 const panel=page.locator('#gameClock'),tip=page.locator('#hudTime > [role=tooltip]')
 const flag=page.locator('#hudIdentity [data-language=en]')
 await page.waitForFunction(()=>rendered&&document.querySelector('#gameClock')?.dataset.phase==='DAY')
 await page.evaluate(()=>document.fonts.ready)
 await page.evaluate(()=>{
  globalThis.ticks=0
  islandClock.now=()=>ticks
  islandClock.offset=islandClock.config.serverTime
  globalThis.mapInputs=[]
  for(const type of ['pointerdown','pointerup','contextmenu','click'])document.getElementById('view').addEventListener(type,()=>mapInputs.push(type))
 })
 assert.equal(await page.locator('html').getAttribute('data-phase'),JSON.parse(fs.readFileSync(path.join(root,'version.json'))).phase)
 await page.evaluate(()=>{
  const session={inRoom:true,values:{},total(){}}
  for(const serverVersion of ['CLOCK-03','CLOCK-04','CLOCK-04AB','PORT-01']){
   mpInfo.frame.call(session,{full:true,serverVersion,online:1})
   if(session.serverVersion!==serverVersion)throw Error('Unrecognized clock version')
  }
 })
 const calls=requests
 const photo=async name=>{
  if(photos&&process.env.CLOCK_SHOTS){
   const base=path.join(process.env.CLOCK_SHOTS,name)
   await page.screenshot({path:base+'.png',clip:{x:704,y:0,width:512,height:246}})
   if(name.endsWith('-open'))await page.screenshot({path:base+'-screen.png'})
  }
 }
 assert.equal(await panel.getAttribute('aria-describedby'),await tip.getAttribute('id'))
 assert.equal(await panel.getAttribute('role'),'timer')
 assert.equal(await panel.getAttribute('title'),null)
 assert.equal(await tip.getAttribute('title'),null)
 const select=async lang=>page.evaluate(key=>islandLocale.select(key),lang)
 for(const [phase,ms,time] of [['DAY',packet.serverTime,'07:00'],['NIGHT',endMs+180000,'10:00']]){
  await page.evaluate(n=>{ticks=n},ms-packet.serverTime)
  await page.waitForFunction(p=>document.getElementById('clockDetails').dataset.phase===p,phase)
  for(const lang of ['vi','en']){
   const en=lang==='en',id=phase.toLowerCase()+'-'+lang
   await select(lang)
   await flag.hover()
   assert.ok(await tip.isHidden())
   const rect=await panel.boundingBox()
   await page.mouse.move(1100,210)
   await photo(id+'-closed')
   await panel.hover()
   await tip.waitFor()
   assert.equal((await tip.locator('small').innerText()).toUpperCase(),'DIARY ISLAND')
   assert.equal(await tip.locator('strong').innerText(),en?'Cycle 1':'Chu kỳ 1')
   assert.equal(await tip.locator('div').first().innerText(),en?'Tuesday, 1 December 2026':'Thứ Ba, 01/12/2026')
   assert.equal(await tip.locator('div').last().innerText(),time+' · GMT+7')
   assert.equal(await tip.locator('svg:visible').count(),1)
   assert.equal(await tip.locator('svg:visible circle').count(),phase==='DAY'?1:0)
   assert.deepEqual(await panel.boundingBox(),rect)
   await photo(id+'-open')
   const tx=rect.x+rect.width/2,ty=(await tip.boundingBox()).y+14
   await page.mouse.move(tx,ty-18,{steps:4})
   await page.mouse.move(tx,ty,{steps:6})
   assert.ok(await tip.isVisible())
   const before=await page.evaluate(()=>JSON.stringify(camera))
   for(const button of ['right','left'])await page.mouse.click(tx,ty,{button})
   assert.deepEqual(await page.evaluate(()=>mapInputs),[])
   assert.equal(await page.evaluate(()=>JSON.stringify(camera)),before)
   await select(en?'vi':'en')
   assert.ok(await tip.isVisible())
   assert.equal(await tip.locator('strong').innerText(),en?'Chu kỳ 1':'Cycle 1')
   await page.keyboard.press('Escape')
   assert.ok(await tip.isHidden())
   await flag.hover()
   await panel.focus()
   assert.ok(await tip.isVisible())
   await page.keyboard.press('Tab')
   if(await page.locator('#worldAtlas').isVisible()){
    await page.keyboard.press('Escape')
    await page.locator('#worldAtlas').waitFor({state:'hidden'})
    await flag.focus()
   }
   assert.ok(await tip.isHidden())
   await panel.hover()
   await flag.hover()
   assert.ok(await tip.isHidden())
  }
 }
 await flag.click()
 await page.locator('#hudIdentity [data-language=vi]').click()
 await panel.focus()
 await page.evaluate(n=>{ticks=n},next[0]-packet.serverTime)
 await page.waitForFunction(()=>document.querySelector('#clockDetails strong').textContent==='Chu kỳ 2')
 assert.equal(await tip.getAttribute('data-phase'),'DAY')
 assert.ok(await tip.isVisible())
 assert.equal(await page.evaluate(()=>worldLight.changing),true)
 await page.keyboard.press('Escape')
 assert.ok(await tip.isHidden())
 await flag.focus()
 for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
  await page.setViewportSize({width,height})
  await panel.hover()
  const b=await panel.boundingBox(),d=await tip.boundingBox(),f=await flag.boundingBox()
  assert.equal(b.x+b.width/2,width-134)
  assert.equal(d.x+d.width,width-24)
  assert.ok(d.y>b.y+b.height&&f.y+f.height<b.y)
  assert.equal(await tip.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  await flag.hover()
  assert.ok(await tip.isHidden())
 }
 assert.equal(requests,calls)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('PASS CLOCK-04',timezoneId,'VI/EN day/night, mid-transition, keyboard, flag, pointer isolation, three viewports, no hover fetch')
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  await check(browser,'Pacific/Honolulu',true)
  await check(browser,'Asia/Tokyo',false)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
