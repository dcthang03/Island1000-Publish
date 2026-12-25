// WALLET-UI-02: Chrome, actual game modules, isolated read-only wallet responses.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {makePage}=require('./hud03.test.cjs')
const settle=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const {page:p,errors}=await makePage(browser,null,true)
  p.setDefaultTimeout(10000)
  const $=s=>p.locator(s),wallet=$('#walletBalance'),panel=$('#walletInfo'),tab=f=>panel.locator('[data-filter='+f+']')
  await p.evaluate(()=>{
   const original=islandData.wallet
   const items=globalThis.ledger=Array.from({length:34},(_,i)=>({
    amount:i===0?'0.00000001':'0.25000000',time:new Date(1766707200000-i*60000).toISOString(),
    kind:i===0?'service':i===1?'spirit':'chat',status:'posted',request:'item-'+i,incoming:i>=16
   }))
   items[2].note='<b>not markup</b>'
   islandWallet.rememberPeer('item-2','Hạ Vy')
   globalThis.pages=[]
   islandData.wallet=async(name,member,fields)=>{
    if(name==='wallet_state')return original(name,member,fields)
    if(name!=='wallet_history')throw Error('unexpected write')
    const start=fields.p_page*15
    pages.push(fields.p_page)
    return {member,items:ledger.slice(start,start+16)}
   }
  })
  const hud=()=>p.evaluate(()=>Object.fromEntries(Array.from(document.querySelectorAll(
   '#captainTools,#captainControl,#walletCluster,#walletBalance,.spiritEnergy,.spiritTrack,.spiritHome,#aiSpirit,#residentMailbox,#hudIdentity,#gameClock,#mpBar,#mapZoom,#zoom,#places'
  )).map(el=>{
   const {x,y,width,height}=el.getBoundingClientRect()
   return [el.id||el.className,{x,y,width,height,visible:el.checkVisibility({visibilityProperty:true})}]
  })))
  const safe=async()=>{
   const rect=await panel.boundingBox(),basic=await hud()
   assert.ok(rect&&rect.width<=360&&rect.height<=452)
   assert.ok(rect.x>=basic.walletCluster.x+basic.walletCluster.width)
   assert.ok(rect.x+rect.width<=p.viewportSize().width&&rect.y+rect.height<=p.viewportSize().height)
   for(const [id,b] of Object.entries(basic)){
    if(!b.width||!b.height)continue
    assert.ok(b.visible,id+' hidden')
    assert.ok(rect.x>=b.x+b.width||rect.x+rect.width<=b.x||rect.y>=b.y+b.height||rect.y+rect.height<=b.y,id+' overlapped')
   }
   return rect
  }
  await p.evaluate(()=>document.fonts.ready)
  for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
   await p.setViewportSize({width,height})
   await settle(p)
   const before=await hud()
   assert.equal(await wallet.innerText(),'$001.23')
   assert.equal(await wallet.evaluate(el=>getComputedStyle(el,'::after').content),'none')
   const spiritBottom=await p.evaluate(()=>Math.max(...Array.from(document.querySelectorAll('#aiSpirit,#aiSpirit .aiBottle span,#aiSpirit .aiBottle b'),e=>e.getBoundingClientRect().bottom)))
   assert.equal(before.mapZoom.y,Math.max(height/2-108,Math.ceil(spiritBottom+12)))
   assert.equal(await panel.getAttribute('data-hud-slot'),'right')
   const reserved=await panel.evaluate(el=>[el.style.left,el.style.top,el.style.width,el.style.maxHeight])
   await $('#walletName').click()
   await panel.waitFor()
   assert.deepEqual(await hud(),before)
   assert.deepEqual(await panel.evaluate(el=>[el.style.left,el.style.top,el.style.width,el.style.maxHeight]),reserved)
   const rect=await safe()
   const scales=new Set()
   for(const z of [2,4,1]){
    scales.add(await p.evaluate(z=>{setCamera(camera.pos,cameraZoom.overview()*zoomLevels[z-1]);return camera.scale},z))
    await settle(p)
    assert.deepEqual(await safe(),rect)
   }
   assert.equal(scales.size,3)
   await wallet.click()
   assert.ok(await panel.isHidden())
   console.log('PASS',width,height,JSON.stringify(rect),'precomputed, fixed HUD and zoom')
  }
  await p.setViewportSize({width:1280,height:720})
  await settle(p)
  await $('#walletCluster').click({position:{x:175,y:4}})
  await panel.waitFor()
  assert.deepEqual(await panel.locator('[role=tab]').allTextContents(),['Tất cả','Gửi','Nhận'])
  assert.equal(await panel.locator('li').count(),15)
  assert.match(await panel.locator('li').first().innerText(),/0\.00000001/)
  assert.equal(await panel.locator('li strong').nth(2).innerText(),'Hạ Vy')
  assert.equal(await panel.locator('li span').nth(2).textContent(),'<b>not markup</b>')
  const scroller=$('.walletScroll')
  assert.ok(await scroller.evaluate(el=>{el.scrollTop=100;return el.scrollTop>0}))
  await tab('received').click()
  await panel.locator('.in').first().waitFor()
  assert.equal(await panel.locator('.out').count(),0)
  assert.equal(await panel.locator('.in').count(),14)
  await panel.locator('.walletMore').click()
  await p.waitForFunction(()=>document.querySelectorAll('#walletInfo .in').length===18)
  assert.equal(await panel.locator('.walletMore').isVisible(),false)
  await tab('sent').click()
  assert.equal(await panel.locator('.out').count(),16)
  await tab('sent').press('ArrowLeft')
  assert.equal(await tab('all').getAttribute('aria-selected'),'true')
  assert.equal(await panel.locator('li').count(),34)
  assert.equal(await p.evaluate(()=>islandWallet.balance),123456789n)
  await p.evaluate(()=>{
   funds='1.48456789'
   ledger.unshift({...ledger.at(-1),request:'incoming',kind:'reward'})
   islandWallet.receive({event:'credit',meeting:'local',amount:'0.25000000'},{meeting:'local',phase:'chat'})
  })
  await p.waitForFunction(()=>document.querySelector('#walletInfo li .in')&&document.querySelector('#walletBalance').textContent==='$001.48')
  assert.match(await panel.locator('li').first().innerText(),/Quỹ Diary Island/)
  assert.equal(await p.evaluate(()=>islandWallet.balance),148456789n)
  assert.equal(await p.evaluate(()=>sent.length),0)
  await panel.locator('.walletClose').click()
  assert.equal(await wallet.getAttribute('aria-expanded'),'false')
  console.log('PASS tabs, paging, scrolling, exact amounts, escaping, live credit, no writes')
  await wallet.click()
  await p.evaluate(()=>document.querySelector('#aiSpirit .aiBottle').click())
  assert.ok(await panel.isHidden())
  assert.ok(await $('#aiSpiritInfo').isVisible())
  await p.evaluate(()=>document.querySelector('#walletBalance').click())
  assert.ok(await $('#aiSpiritInfo').isHidden())
  await safe()
  await $('#residentMailbox').click()
  await $('#residentMailDialog[open]').waitFor()
  assert.ok(await panel.isHidden())
  await $('.mailClose').click()
  await wallet.click()
  for(const [width,height] of [[1650,850],[1520,745],[1280,657],[1090,550],[865,470],[800,355],[650,320]]){
   await p.setViewportSize({width,height});await settle(p)
   if(await panel.isVisible())await safe()
   if(await p.evaluate(()=>document.body.dataset.hudMode==='GAME_ONLY')){
    await p.waitForFunction(()=>getComputedStyle(document.querySelector('#captainControl')).visibility==='hidden')
    assert.ok(await panel.isHidden())
   }
  }
  assert.ok(await panel.isHidden())
  assert.equal(await p.evaluate(()=>document.body.dataset.hudMode),'GAME_ONLY')
  await p.evaluate(()=>document.querySelector('#walletBalance').click())
  assert.ok(await panel.isHidden())
  await p.setViewportSize({width:1920,height:1080});await settle(p)
  assert.ok(await panel.isHidden())
  await wallet.click();await safe()
  await p.evaluate(()=>islandWallet.sync(null))
  assert.ok(await panel.isHidden())
  assert.equal(await panel.locator('li,dd').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS panel exclusion, insufficient space, no automatic reopen, logout')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
