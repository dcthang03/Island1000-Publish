// Desktop smoke. All network and session fixtures are isolated by hud03.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {makePage}=require('./hud03.test.cjs')
async function test(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const {page:p,errors}=await makePage(browser,null,true)
  p.setDefaultTimeout(12000)
  const $=s=>p.locator(s),avatar=$('#captainControl'),gear=$('#characterGear'),menu=$('#characterMenu'),modal=$('#characterLogout')
  const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  const rects=()=>p.evaluate(()=>Array.from(document.querySelectorAll(
   '#captainTools,#captainControl,#walletCluster,#walletBalance,.spiritEnergy,.spiritTrack,.spiritHome,#aiSpirit,#residentMailbox,#hudIdentity,#gameClock,#mpBar,#minimap,#mapZoom,#zoom,#places'
  ),el=>{const {x,y,width,height}=el.getBoundingClientRect();return {id:el.id||el.className,x,y,width,height}}))
  await p.evaluate(()=>document.fonts.ready)
  // Let the intercepted map load reach its offline state before comparing HUD geometry.
  await $('#mpRetry').waitFor({state:'visible',timeout:16000})
  const before=await rects()
  await p.evaluate(async()=>{
   const {characterMenu}=await import('./js/characters/owner/menu.js')
   const v=testView
   // The offline fixture exits before controls() normally mounts these panels.
   if(!document.querySelector('#soundPanel'))islandAudio.bind()
   if(!document.querySelector('#office')){identity.bind=()=>{};office.bind()}
   const r=identity.current().record
   Object.assign(r,{role:'resident',resident_number:1,joined_at:'2026-12-01',email:'qa@example.invalid'})
   identity.current=()=>({phase:'ready',record:r})
   globalThis.sessionTest={saves:0,signouts:0,clicks:0}
   const qa=sessionTest
   for(const name of ['pointerdown','pointerup','contextmenu','click'])
    document.querySelector('#view').addEventListener(name,()=>qa.clicks++,true)
   v.link.saveAndLeave=()=>{
    qa.saves++
    return new Promise((yes,no)=>Object.assign(qa,{yes,no}))
   }
   globalThis.IslandEntryAuthClient={}
   identity.logout=async()=>{if(++qa.signouts===1)throw Error('auth retry')}
   v.characterMenu=characterMenu(v,{life:new AbortController(),live:()=>true})
  })
  await settle()
  assert.deepEqual(await rects(),before)
  for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[3840,2160],[1160,800]]){
   await p.setViewportSize({width,height});await settle()
   const fixed=await rects()
   if(!await avatar.isVisible()){assert.ok(width<1280);continue}
   await avatar.click();await menu.waitFor()
   assert.deepEqual(await rects(),fixed)
   const r=await menu.boundingBox()
   assert.ok(r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height)
   assert.equal(await menu.evaluate(el=>el.scrollHeight<=el.clientHeight),true)
   for(const b of fixed)if(b.width&&b.height)
    assert.ok(r.x>=b.x+b.width||r.x+r.width<=b.x||r.y>=b.y+b.height||r.y+r.height<=b.y,b.id)
   assert.deepEqual(await menu.locator('button').allInnerTexts(),['Character Profile','Settings','Logout Character'])
   console.log('Safe',width,height,r.x,r.y,r.width,r.height)
   if(process.env.HUD05_PROOF&&width===1280)await p.screenshot({path:process.env.HUD05_PROOF+'/menu.png',clip:{x:0,y:0,width:810,height:445}})
   await p.keyboard.press('Escape');assert.ok(await menu.isHidden())
   await gear.click();assert.ok(await menu.isVisible())
   await p.mouse.click(width/2,height/2)
   assert.ok(await menu.isHidden());assert.equal(await p.evaluate(()=>sessionTest.clicks),0)
  }
  await p.setViewportSize({width:1280,height:720});await settle()
  await gear.click();await p.setViewportSize({width:480,height:450});await settle()
  assert.ok(await menu.evaluate(el=>el.hidden))
  await p.setViewportSize({width:1920,height:1080});await settle()
  await avatar.waitFor()
  assert.ok(await menu.isHidden())
  await $('#walletBalance').click();await $('#walletInfo').waitFor()
  await avatar.click();await menu.waitFor();assert.ok(await $('#walletInfo').isHidden())
  await menu.locator('[data-command=gear]').click()
  await $('#soundPanel[open]').waitFor();await $('#soundClose').click()
  await gear.click();await menu.locator('[data-command=profile]').click()
  await $('#office[open]').waitFor();await $('#officeClose').click()
  const show=async()=>{await gear.click();await menu.locator('[data-command=logout]').click();await modal.waitFor()}
  await show()
  if(process.env.HUD05_PROOF)await p.screenshot({path:process.env.HUD05_PROOF+'/confirm.png',clip:{x:675,y:355,width:570,height:370}})
  const r=await modal.boundingBox()
  assert.ok(Math.abs(r.x+r.width/2-960)<2&&Math.abs(r.y+r.height/2-540)<2)
  const cancel=modal.locator('.exitButtons button').first(),exit=modal.locator('.exitButtons button').last()
  await cancel.click();assert.ok(await modal.isHidden())
  await show();await p.keyboard.press('Escape');assert.ok(await modal.isHidden())
  await show();await exit.click()
  assert.ok(await exit.isDisabled(),await modal.innerText())
  await p.keyboard.press('Escape')
  assert.ok(await modal.isVisible()&&await exit.isDisabled())
  assert.equal(await modal.locator('[role=status]').textContent(),'Saving character...')
  await exit.evaluate(el=>el.click())
  assert.deepEqual(await p.evaluate(()=>[sessionTest.saves,sessionTest.signouts]),[1,0])
  await p.evaluate(()=>sessionTest.no(Error('no save')))
  await p.waitForFunction(()=>document.querySelector('#characterLogout [role=status]').textContent.includes('confirm'))
  await exit.click();await p.evaluate(()=>sessionTest.yes())
  await p.waitForFunction(()=>sessionTest.signouts===1)
  assert.ok(await exit.isEnabled())
  await exit.click();await p.waitForFunction(()=>sessionTest.signouts===2)
  assert.equal(await p.evaluate(()=>sessionTest.saves),2)
  assert.deepEqual(errors,[])
  console.log('PASS outside, Escape, resize, slots, profile, audio, cancel, double-click, save and sign-out retry')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
