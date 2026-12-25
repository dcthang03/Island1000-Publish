// CLOCK-04A/B — real PC entry, local-only browser and isolated v1 fixture.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../..',process.argv.includes('--pages')?'_site':'.'),origin='http://localhost:18984'
const t=Date.parse('2026-12-31T15:23+07:00'),m=60000
const at=minutes=>t+minutes*m
const windows=[-487,-316,-145,45,233,387,540,725,913].slice(0,-1).map((n,i)=>({
 phase:i%2?'DAY':'NIGHT',cycleNumber:127+Math.ceil(i/2),startMs:at(n),endMs:at([-316,-145,45,233,387,540,725,913][i])
}))
const {startMs,endMs}=windows[2],next=windows.slice(3,7).map(p=>p.endMs)
const packet={islandId:'diary',serverTime:t,realAnchorAt:t,gameAnchorMs:0,revision:1,paused:false,
 realHoursPerGameDay:6,lightingMode:'AUTO',lightingOverride:null,transitionDuration:25,starts:[300,420,1020,1200],
 light:{version:1,phase:'NIGHT',cycleNumber:128,startMs,endMs,next,windowId:[1,startMs,next.at(-1)].join('/')}}
const events=[[-125,'fire','Lửa trại'],[-27,'fish','Hội câu cá'],[55,'market','Chợ sáng ven biển'],
 [150,'ship','Tàu buôn cập cảng'],[253,'lantern','Lễ hội thả đèn'],[328,'fish','Hội câu cá đêm']].map(([n,icon,title],i)=>({
 id:'e'+i,icon,title,location:['Bãi biển','Hồ','Quảng trường','Cầu tàu phía Tây','Vịnh Hải Đăng','Bến thuyền'][i],
 titleEn:['Beach bonfire','Fishing','Morning market','Merchant ship','Lantern festival','Night fishing'][i],
 description:'Hẹn gặp nhau trên đảo.',descriptionEn:'Meet your neighbors on the island.',locationEn:'Island harbor',
 startMs:at(n),endMs:at(n+20),cycleNumber:n<45?128:129}))
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},timezoneId:'America/Los_Angeles',serviceWorkers:'block',reducedMotion:'reduce'})
 page.setDefaultTimeout(12000)
 const errors=[]
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 let calls=0,rows=events,available=true,offline=false
 await page.route('**/*',r=>{
  const url=new URL(r.request().url()),headers={'access-control-allow-origin':origin}
  if(url.origin==='https://diary-island-server.onrender.com'){
   if(url.pathname==='/clock-config')return r.fulfill({json:packet,headers})
   if(url.pathname==='/island-timeline'){
    calls++
    if(offline)return r.abort()
    const fromMs=+url.searchParams.get('fromMs'),toMs=+url.searchParams.get('toMs')
    assert.ok(toMs-fromMs<=2*86400000)
    return r.fulfill({json:{version:1,revision:calls,available,islandId:'diary',serverTime:t,
     fromMs,toMs,firstMs:t-10*86400000,throughMs:t+10*86400000,phases:windows,events:available?rows:[]},headers})
   }
  }
  if(url.origin!==origin||url.pathname.includes('/audio/'))return r.abort()
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname))
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.abort()
  return r.fulfill({path:file})
 })
 await page.routeWebSocket('**/*',socket=>socket.close())
 await page.goto(origin+'/index.html?mode=local&artSource=local')
 await page.waitForFunction(()=>rendered&&document.querySelector('#gameClock')?.dataset.phase==='NIGHT')
 await page.evaluate(()=>{
  islandClock.now=()=>globalThis.elapsed||0
  islandClock.offset=islandClock.config.serverTime
  islandLocale.select('vi')
  globalThis.mapInputs=[]
  for(const name of ['pointerdown','pointerup','contextmenu','click'])document.querySelector('#view').addEventListener(name,()=>mapInputs.push(name))
 })
 await page.evaluate(()=>document.fonts.ready)
 const $=s=>page.locator(s),panel=$('#gameClock'),track=$('.rulerTrack')
 const photo=async name=>{
  if(!process.env.CLOCK_SHOTS)return
  const output=path.join(process.env.CLOCK_SHOTS,name)
  await page.screenshot({path:output+'.png',clip:{x:600,y:0,width:720,height:name.includes('compact')?144:555}})
  if(name==='vi-selected')await page.screenshot({path:output+'-screen.png'})
 }
 const center=async()=>{
  const box=await track.boundingBox()
  return {x:box.x+box.width/2,y:box.y+box.height/2,width:box.width}
 }
 const move=async(n,offset=0,finish=true)=>{
  const {x,y,width}=await center()
  await page.mouse.move(x+offset,y);await page.mouse.down()
  await page.mouse.move(x+offset-n*width/424,y,{steps:12})
  if(finish)await page.mouse.up()
 }
 const pos=()=>$('.rulerNow').evaluate(el=>parseFloat(el.style.left))
 const active=()=>$('.rulerStatus strong').textContent()
 const home=()=>page.keyboard.press('Home')
 const wake=async()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 const keys=async key=>page.keyboard.press(key)
 const open=async()=>{await track.click();await $('.rulerAgenda').waitFor()}
 const pin=id=>$('.rulerPin[data-event='+id+']')
 const initialCamera=await page.evaluate(()=>JSON.stringify(camera))
 await photo('vi-compact')
 assert.equal((await panel.boundingBox()).width,200)
 const liveMarker=()=>$('.rulerNow').evaluate(el=>el.getBoundingClientRect().left+1.5-el.parentElement.getBoundingClientRect().left)
 const x0=await liveMarker(),requests=calls
 assert.ok(Math.abs(x0-200*(.5+145/424))<.01)
 await page.evaluate(()=>{globalThis.elapsed=30000})
 await page.waitForFunction(x=>document.querySelector('.rulerNow').getBoundingClientRect().left>x,x0+(await track.boundingBox()).x-1.3)
 assert.ok(Math.abs(await liveMarker()-x0-200*.5/424)<.01)
 assert.equal(calls,requests)
 await page.evaluate(()=>{globalThis.elapsed=0;islandLocale.select('vi')})
 await open()
 await pin('e3').waitFor()
 assert.equal((await track.boundingBox()).width,522)
 assert.equal(await pos(),50)
 assert.equal(await $('.rulerCard').count(),3)
 const before=calls
 await move(150.3,0,false)
 assert.ok(Math.abs(await pos()-14.623)<.3)
 await photo('vi-drag')
 await page.mouse.up()
 assert.match(await active(),/Xem trước · Chu kỳ 129/)
 assert.equal(await $('.rulerHead time').innerText(),'15:23 · GMT+7')
 assert.equal(await $('.rulerHead span').innerText(),'45 phút nữa là trời sáng')
 assert.equal(await page.evaluate(()=>worldLight.key),'moon')
 assert.match(await $('.rulerAgenda article').innerText(),/Tàu buôn cập cảng/)
 assert.ok(Math.abs(await pos()-14.623)<.01)
 await photo('vi-selected')
 await move(103)
 assert.equal(await $('.rulerEdge').getAttribute('data-side'),'left')
 await $('.rulerEdge').click()
 assert.equal(await pos(),50)
 await photo('vi-return')
 await move(-260)
 assert.equal(await $('.rulerEdge').getAttribute('data-side'),'right')
 await keys('Escape')
 assert.equal(await pos(),50)
 await pin('e2').click()
 assert.ok(Math.abs(await pos()-37.028)<.01)
 await keys('ArrowRight')
 assert.match(await $('.rulerAgenda article').innerText(),/Tàu buôn/)
 await home()
 const box=await pin('e3').boundingBox()
 await page.mouse.move(box.x+14,box.y+14);await page.mouse.down()
 await page.mouse.move(box.x-80,box.y+14,{steps:10});await page.mouse.up()
 assert.ok(await pos()>28&&await pos()<34)
 await home()
 for(const name of ['pointercancel','blur']){
  await move(30,0,false)
  await page.evaluate(name=>{
   if(name==='blur')window.dispatchEvent(new Event('blur'))
   else document.querySelector('.rulerTrack').dispatchEvent(new PointerEvent('pointercancel',{pointerId:1}))
  },name)
  await page.mouse.up()
  assert.equal(await $('.rulerDragging').count(),0)
  await home()
 }
 assert.ok(calls-before<4)
 await page.mouse.click(950,122,{button:'right'})
 await page.mouse.wheel(0,120)
 await page.mouse.click(1200,550)
 assert.ok(await $('.rulerAgenda').isHidden())
 assert.deepEqual(await page.evaluate(()=>mapInputs),[])
 assert.equal(await page.evaluate(()=>JSON.stringify(camera)),initialCamera)
 await panel.focus();await keys('Enter')
 await $('#hudIdentity [data-language=en]').click()
 assert.ok(await $('.rulerAgenda').isVisible())
 assert.equal(await $('.rulerWait').innerText(),'Sunrise in 45 minutes')
 await pin('e3').click()
 assert.match(await $('.rulerAgenda article').innerText(),/Merchant ship/)
 await photo('en-selected')
 for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
  await page.setViewportSize({width,height})
  for(const lang of ['vi','en']){
   await page.evaluate(l=>islandLocale.select(l),lang)
   const a=await panel.boundingBox(),flag=await $('#hudIdentity .languagePicker').boundingBox(),brand=await $('#brand').boundingBox()
   assert.equal(a.x+a.width/2,width/2);assert.equal(a.width,560);assert.equal(flag.x-brand.x-brand.width,8);assert.ok(flag.y+flag.height<a.y&&brand.y+brand.height<a.y)
   assert.ok(await $('.rulerAgenda').evaluate(el=>el.scrollWidth<=el.clientWidth))
  }
 }
 await page.setViewportSize({width:1920,height:1080})
 await page.evaluate(()=>{globalThis.elapsed=45*60000;islandLocale.select('vi')})
 assert.equal(await $('.rulerHead time').innerText(),'16:08 · GMT+7')
 assert.equal(await page.evaluate(()=>islandClock.read().light.cycleNumber),129)
 assert.equal(await page.evaluate(()=>worldLight.key),'sun')
 assert.match(await $('.rulerStatus small').innerText(),/17:53/)
 await home()
 const pages=calls
 for(let j=0;j<4;j++)await move(570)
 await page.waitForFunction(()=>document.querySelector('.rulerStatus small').textContent.includes('2027'))
 await page.waitForTimeout(900)
 assert.ok(calls>pages&&calls-pages<8)
 assert.equal(await page.evaluate(()=>worldLight.key),'sun')
 await home()
 await wake()
 await pin('e3').waitFor()
 rows=[events[3],{...events[3],id:'other',title:'<b>Other</b>'}]
 await wake();await page.waitForFunction(()=>document.querySelector('.rulerPin')?.textContent==='2')
 await pin('e3').click()
 assert.equal(await $('.rulerCard').count(),2)
 assert.equal(await $('.rulerCard strong b').count(),0)
 await $('.rulerCard').last().click()
 assert.match(await $('.rulerAgenda article').textContent(),/<b>Other/)
 rows=[];await wake()
 await $('.rulerEmpty').waitFor()
 assert.ok(await $('.rulerAgenda article').isHidden())
 assert.match(await $('.rulerEmpty').textContent(),/Chưa có sự kiện/)
 available=false;await wake()
 await page.waitForFunction(()=>document.querySelector('.rulerEmpty').textContent.includes('Chưa đồng bộ'))
 offline=true;await wake()
 await keys('Home')
 await keys('Escape')
 await move(90)
 assert.match(await active(),/Xem trước/)
 await keys('Escape');await keys('Escape')
 await page.evaluate(()=>{
  const input=document.createElement('input');document.body.append(input);input.focus()
  input.onkeydown=e=>{globalThis.chatKey=e.key}
 })
 await keys('Escape');assert.equal(await page.evaluate(()=>chatKey),'Escape')
 offline=false
 available=true
 rows=events
 await page.reload()
 await page.waitForFunction(()=>rendered&&islandClock.read()?.light)
 assert.equal(await $('#hudTime').count(),1)
 await open()
 await pin('e3').waitFor()
 assert.equal(await $('.rulerNow').count(),1)
 assert.deepEqual(errors,[])
 console.log('PASS CLOCK-04AB · ruler, pins, live/view, release, clusters, unpublish, languages and 3 PC viewports')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
