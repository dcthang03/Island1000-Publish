// Real index and local art. Intercept every request, including the room clock.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../..'),origin='http://localhost:18983'
const m=60000,base=Date.parse('2026-12-21T20:00:00+07:00')
function packet(serverTime,startMs,phase,len,after){
 const endMs=startMs+len*m,next=after.map(n=>endMs+n*m)
 return {serverTime,islandId:'test',realAnchorAt:base,gameAnchorMs:0,revision:1,paused:false,
  realHoursPerGameDay:6,lightingMode:'AUTO',lightingOverride:null,transitionDuration:25,starts:[300,420,1020,1200],
  light:{version:1,phase,startMs,endMs,next,windowId:[1,startMs,next.at(-1)??endMs].join('/')}}
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},timezoneId:'America/New_York',serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  let count=0,offline=false,clock=packet(base,base-10*m,'DAY',175,[180,360])
  await page.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin==='https://diary-island-server.onrender.com'&&url.pathname==='/clock-config'){
    count++
    return offline?r.abort():r.fulfill({json:clock,headers:{'access-control-allow-origin':origin}})
   }
   if(url.origin!==origin)return r.abort()
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname))
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||file.includes('assets'+path.sep+'audio'))return r.abort()
   return r.fulfill({path:file})
  })
  await page.routeWebSocket('**/*',socket=>socket.close())
  page.setDefaultTimeout(16000)
  await page.goto(origin+'/index.html?mode=local&artSource=local')
  const panel=page.locator('#gameClock'),bar=page.locator('#hudTime')
  await page.waitForFunction(()=>document.querySelector('#gameClock')?.dataset.phase==='DAY')
  await page.waitForFunction(()=>rendered)
  await page.evaluate(()=>document.fonts.ready)
  const verify=async(name,label,phase)=>{
   await page.waitForFunction(label=>document.querySelector('#gameClock .rulerWait').textContent===label,label)
   assert.equal(await panel.getAttribute('role'),'timer')
   assert.equal(await panel.getAttribute('aria-live'),'off')
   const current=await panel.locator('.rulerHead time').innerText()
   assert.match(current,/^\d\d:\d\d · GMT\+7$/)
   assert.equal(await panel.getAttribute('aria-label'),current+' · '+label)
   assert.equal(await panel.locator('.rulerHead b').count(),0)
   assert.ok(await panel.evaluate(el=>{
    const css=getComputedStyle(el)
    return css.backgroundImage==='none'&&css.backgroundColor==='rgba(0, 0, 0, 0)'&&
     css.boxShadow==='none'&&css.borderWidth==='0px'&&css.padding==='0px'&&css.backdropFilter==='none'
   }))
   assert.equal(await panel.getAttribute('title'),null)
   assert.equal(await panel.getAttribute('data-phase'),phase)
   assert.equal(await page.locator('#time, #gameClock button:visible').count(),0)
   const dimensions=await bar.evaluate(el=>[el,...el.querySelectorAll('.rulerTrack canvas,.rulerNow'),document.querySelector('#hudIdentity .languagePicker>button')].map(n=>{
    const b=n.getBoundingClientRect();return [b.width,b.height,b.x,b.y].map(Math.round)
   }))
   assert.deepEqual(dimensions.slice(1).map(d=>d.slice(0,2)),[[200,23],[3,33],[24,32]])
   assert.equal(dimensions[0][0],220)
   assert.equal(dimensions[0][3],247)
   assert.ok(dimensions.at(-1)[3]+32<dimensions[0][3])
   if(process.env.CLOCK_SHOTS){
    const basePath=path.join(process.env.CLOCK_SHOTS,name)
    await page.screenshot({path:basePath+'.png',clip:{x:672,y:0,width:576,height:210}})
    if(name.endsWith('-vi'))await page.screenshot({path:basePath+'-screen.png'})
   }
  }
  const language=async key=>{
   await page.locator('#hudIdentity [data-language='+key+']').click()
  }
  await language('vi')
  await verify('day-vi','2 giờ 45 phút nữa là trời tối','DAY')
  await language('en')
  await verify('day-en','Nightfall in 2 hours 45 minutes','DAY')
  const cameraBefore=await page.evaluate(()=>JSON.stringify(camera))
  const box=await panel.boundingBox()
  const x=box.x+box.width/2,y=box.y+18
  await page.mouse.move(x,y)
  await page.mouse.wheel(0,-150)
  await page.mouse.click(x,y,{button:'right'})
  await page.mouse.click(x,y)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(()=>JSON.stringify(camera)),cameraBefore)
  assert.equal(await page.evaluate(()=>islandClock.read().light.endMs),clock.light.endMs)
  const night=clock.light.endMs
  clock=packet(night+133*m,night,'NIGHT',180,[180,340])
  await page.evaluate(c=>islandClock.sync(c.serverTime,0,c),clock)
  await verify('night-en','Sunrise in 47 minutes','NIGHT')
  await language('vi')
  await verify('night-vi','47 phút nữa là trời sáng','NIGHT')
  assert.equal(await page.evaluate(()=>worldLight.power),1)
  for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
   await page.setViewportSize({width,height})
   const rect=await panel.boundingBox()
   assert.equal(rect.x+100,width-134)
   assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  }
  offline=true
  await page.context().setOffline(true)
  await page.evaluate(()=>{
   const monotonic=islandClock.now
   islandClock.now=()=>monotonic()+600*60000
   document.dispatchEvent(new Event('visibilitychange'))
  })
  await panel.locator('.rulerWait').filter({hasText:'Đang đồng bộ…'}).waitFor()
  assert.equal(await page.evaluate(()=>worldLight.power),1)
  assert.ok(await panel.locator('.rulerNow').isHidden())
  const calls=count
  offline=false
  const restart=base+2*86400000
  clock=packet(restart,restart-60*m,'DAY',180,[195,355])
  await page.context().setOffline(false)
  await page.evaluate(()=>dispatchEvent(new Event('online')))
  await page.waitForFunction(()=>document.querySelector('#gameClock').dataset.phase==='DAY')
  assert.equal(count,calls+1)
  assert.equal(await page.evaluate(()=>worldLight.power),0)
  assert.deepEqual(errors,[])
  console.log('PASS actual HUD, language picker, both phases, timer, camera, offline exhaustion, background and reconnect')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
