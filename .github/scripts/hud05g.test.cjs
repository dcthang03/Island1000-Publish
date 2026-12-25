// Touch regression using the game's real HUD and isolated resident fixtures.
const assert=require('node:assert/strict')
const {chromium,webkit}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {makePage}=require('./hud03.test.cjs')
const path=require('node:path')
const ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
async function test(browser){
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2,
  serviceWorkers:'block',userAgent:ua})
 await ctx.addInitScript(()=>Object.defineProperty(navigator,'platform',{value:'iPhone'}))
 const {page:p,errors}=await makePage(browser,ctx,true)
 p.setDefaultTimeout(11000)
 const $=s=>p.locator(s),avatar=$('#captainControl'),gear=$('#characterGear'),panel=$('#characterMenu'),dialog=$('#characterLogout')
 const settle=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))))
 const size=async(width,height,left=0,top=0,bottom=0)=>{
  await p.setViewportSize({width,height})
  await p.evaluate(insets=>{
   for(const [name,v] of Object.entries(insets))document.body.style.setProperty('--touch-'+name,v+8+'px')
  },{left,right:left,top,bottom})
  await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
  await settle()
 }
 const fixed=()=>p.evaluate(()=>Array.from(document.querySelectorAll(
  '#captainTools,#captainControl,#walletCluster,#characterLevel,.characterEXP,.spiritTrack,#aiSpirit,#residentMailbox,#hudIdentity,#hudTime,#mpBar,#places,#zoom'
 ),el=>{
  const {x,y,width,height}=el.getBoundingClientRect()
  // The countdown's digits can change width mid-test. Check its fixed anchor.
  if(el.id==='hudTime')return [el.id,Math.round(x+width*(innerWidth>innerHeight ? .5 : 1)),y,0,height]
  return [el.id||el.className,x,y,width,height]
 }))
 const proof=async name=>{
  if(process.env.HUD05_PROOF)await p.screenshot({path:path.join(process.env.HUD05_PROOF,name+'.png'),scale:'css'})
 }
 await p.evaluate(()=>document.fonts.ready)
 await $('#mpRetry').waitFor({state:'visible',timeout:16000})
 await size(390,844,0,47,34)
 const before=await fixed()
 await p.evaluate(async()=>{
  const {characterMenu}=await import('./js/characters/owner/menu.js')
  if(!document.querySelector('#soundPanel'))islandAudio.bind()
  if(!document.querySelector('#office')){identity.bind=()=>{};office.bind()}
  const r=identity.current().record
  Object.assign(r,{role:'resident',resident_number:1,joined_at:'2026-12-01',email:'qa@example.invalid'})
  identity.current=()=>({phase:'ready',record:r})
  const qa=globalThis.menuTest={touches:0,saves:0,signouts:0,life:new AbortController()}
  for(const name of ['touchstart','touchend','pointerdown','pointerup','click','contextmenu'])
   document.querySelector('#view').addEventListener(name,()=>qa.touches++,true)
  testView.link.saveAndLeave=()=>{qa.saves++;return new Promise((resolve,reject)=>Object.assign(qa,{resolve,reject}))}
  globalThis.IslandEntryAuthClient={}
  identity.logout=async()=>{qa.signouts++}
  testView.characterMenu=characterMenu(testView,{life:qa.life,live:()=>true})
 })
 await settle()
 assert.deepEqual(await fixed(),before)
 const inside=async(selector,touch=false)=>{
  const r=await selector.boundingBox(),a=await $('#touchSafeArea').boundingBox()
  assert(r&&r.x>=a.x-.5&&r.y>=a.y-.5&&r.x+r.width<=a.x+a.width+.5&&r.y+r.height<=a.y+a.height+.5,JSON.stringify({r,a}))
  if(touch)assert(r.width>=44&&r.height>=44,JSON.stringify(r))
 }
 for(const args of [[390,844,0,47,34],[844,390,54,0,21],[320,568],[568,320],[375,667],[667,375],[430,932,0,59,34],[932,430,59,0,21],[740,274]]){
  await size(...args)
  await settle()
  const original=await fixed()
  await inside(gear,true)
  const collapsed=await p.evaluate(()=>document.body.dataset.hudMode==='GAME_ONLY')
  if(collapsed){
   // The short landscape fixture includes an offline retry row. A 38px
   // gap is enough to stay visible but below the 48px restore threshold.
   assert.equal(args[1],274)
   assert(await avatar.evaluate(el=>!!el.closest('[inert]')))
   await gear.tap()
  }else{
   await inside(avatar,true)
   const g=await gear.boundingBox()
   for(const [id,x,y,w,h] of original)if(w&&h)assert(g.x+44<=x||g.x>=x+w||g.y+44<=y||g.y>=y+h,JSON.stringify({args,g,id,x,y,w,h}))
   await avatar.tap()
  }
  await panel.waitFor();await inside(panel)
  assert.deepEqual(await panel.locator('button').allInnerTexts(),['Character Profile','Settings','Logout Character'])
  for(const b of await panel.locator('button').all())await inside(b,true)
  assert.deepEqual(await fixed(),original)
  if([390,844].includes(args[0]))await proof('phone-menu-'+args[0])
  await p.touchscreen.tap(args[0]-52,args[1]-85)
  assert(await panel.isHidden())
  await gear.tap()
  await $('[data-command=logout]').tap();await dialog.waitFor();await inside(dialog)
  assert.equal(await $('#characterExitTitle').innerText(),'Logout Character?')
  assert.equal(await $('#characterExitMessage').innerText(),'Your progress will be saved before leaving the island.')
  const [cancel,exit]=await dialog.locator('.exitButtons button').all()
  assert.deepEqual(await fixed(),original)
  await inside(cancel,true);await inside(exit,true)
  if(args[0]===390)await proof('phone-confirm')
  await cancel.tap();assert(await dialog.isHidden())
  assert.deepEqual(await p.evaluate(()=>[menuTest.touches,menuTest.saves]),[0,0])
  console.log('PASS touch targets, insets, UI geometry, safe dismissal and cancel',...args,collapsed?'gear only':'full')
 }
 await size(390,844,0,47,34)
 await gear.tap();await size(844,390,54,0,21);await inside(panel)
 await $('[data-command=gear]').tap();await $('#soundPanel[open]').waitFor();await $('#soundClose').tap()
 await gear.tap();await $('[data-command=profile]').tap()
 await $('#office[open]').waitFor();await $('#officeClose').tap()
 await p.evaluate(()=>document.body.toggleAttribute('data-phone-chat',true));await settle()
 await p.evaluate(()=>{
  Object.defineProperty(visualViewport,'height',{configurable:true,value:158})
  Object.defineProperty(visualViewport,'offsetTop',{configurable:true,value:17})
  visualViewport.dispatchEvent(new Event('resize'))
 })
 await settle()
 await gear.tap();await panel.waitFor()
 for(const el of [gear,panel]){
  const r=await el.boundingBox()
  assert(r.y>=17&&r.y+r.height<=17+158-21)
 }
 await p.evaluate(()=>{
  delete visualViewport.height;delete visualViewport.offsetTop
  visualViewport.dispatchEvent(new Event('resize'))
 })
 await settle()
 await $('[data-command=logout]').tap();await dialog.locator('button').first().tap()
 await p.evaluate(()=>document.body.removeAttribute('data-phone-chat'))
 await size(285,160)
 assert.equal(await p.evaluate(()=>document.body.dataset.hudMode),'GAME_ONLY')
 await inside(gear,true);await gear.tap();await inside(panel)
 await $('[data-command=gear]').tap();await $('#soundPanel[open]').waitFor();await $('#soundClose').tap()
 await gear.tap();await $('[data-command=logout]').tap();await dialog.waitFor()
 await size(390,844,0,47,34);await inside(dialog)
 const exit=dialog.locator('.exitButtons button').last()
 await inside(exit,true)
 await exit.tap()
 assert.equal(await dialog.locator('[role=status]').textContent(),'Saving character...')
 assert(await exit.isDisabled())
 await p.evaluate(()=>menuTest.reject(Error('save')))
 await p.waitForFunction(()=>!document.querySelector('#characterLogout button').disabled)
 await exit.tap()
 await p.evaluate(()=>menuTest.resolve())
 await p.waitForFunction(()=>menuTest.signouts===1)
 assert.deepEqual(await p.evaluate(()=>[menuTest.saves,menuTest.signouts,menuTest.touches]),[2,1,0])
 await p.evaluate(()=>menuTest.life.abort())
 assert.equal(await $('#characterAccess,#characterLogout').count(),0)
 assert.deepEqual(errors,[])
 console.log('PASS rotate, hidden HUD, chat, audio, logout retry, cleanup and no map gestures')
 await ctx.close()
}
;(async()=>{
 const browser=await (process.argv.includes('--webkit')?webkit.launch():chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']}))
 try{await test(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
