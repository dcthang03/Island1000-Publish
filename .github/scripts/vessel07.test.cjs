const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const {makePage}=require('./hud03.test.cjs')
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const {page,errors}=await makePage(browser,null,true)
  const update=async(count,available)=>{
   await page.evaluate(({count,available})=>{
    aiTest.multi={count,available,capacity:(100*count).toFixed(8),balance:available}
    aiTest.sale={price:'10.00000000',level:available,units:true,percent:true,usd:true,full:true,configured:true,enabled:true,upgradePrice:'3.50000000'}
    aiTest.change({new:{revision:++aiTest.revision}})
   },{count,available})
   await page.waitForFunction(count=>document.querySelectorAll('#aiSpirit[data-multi] .aiBottle:not([hidden])').length===count,count,{timeout:4000})
   await page.waitForTimeout(240)
  }
  const resize=async(width,height)=>{await page.setViewportSize({width,height});await page.waitForTimeout(330)}
  const state=()=>page.evaluate(()=>{
   const box=el=>{const {left,right,top,bottom,width,height}=el.getBoundingClientRect();return {left,right,top,bottom,width,height}}
   const get=s=>box(document.querySelector(s))
   return {mode:document.body.dataset.hudMode,track:get('.spiritTrack'),mail:get('#residentMailbox'),row:get('#aiSpirit'),zoom:get('#mapZoom'),
    bottles:[...document.querySelectorAll('#aiSpirit .aiBottle:not([hidden])')].map(box)}
  })
  await resize(1920,1080)
  for(let n=1;n<=6;n++){
   await update(n,n===1?'35.12345678':'111.12345678')
   const s=await state()
   if(n===1){
    await page.evaluate(()=>{
     const base=islandData.wallet
     aiTest.paid=[]
     islandData.wallet=async(name,member,p)=>{
      if(name!=='spirit_refill')return base(name,member,p)
      const q={member,mode:p.p_mode,input:p.p_value,charge:'3.50000000',count:1,next:2}
      if(p.p_request){aiTest.paid.push(p);return {status:'posted',id:p.p_request,quote:q}}
      return {status:'ready',quote:q}
     }
    })
    await page.locator('#aiSpirit .aiBottle').click()
    const dialog=page.locator('#spiritRefill')
    const fields=dialog.locator('input')
    await fields.nth(2).fill('12.12345678')
    assert.equal(await fields.first().inputValue(),'1.21234568')
    assert.equal(await fields.nth(1).inputValue(),'12.12345678')
    await dialog.locator('.rfUpgrade').click()
    const pay=dialog.locator('.rfPay')
    await pay.click({timeout:3000})
    assert.match(await pay.textContent(),/3.50000000/)
    assert.equal(await page.evaluate(()=>aiTest.paid.length),0)
    await pay.click()
    assert.equal(await page.evaluate(()=>aiTest.paid[0].p_mode),'upgrade')
    await dialog.locator('.rfClose').click()
   }
   assert.equal(s.mode,'FULL_HUD')
   assert.equal(s.bottles.length,n)
   assert.equal(s.row.width,s.track.width)
   assert.equal(s.bottles[0].left,s.track.left)
   assert.ok(Math.abs(s.row.width*.15-s.bottles[0].width)<.02)
   assert.ok(s.row.top>=s.mail.bottom&&s.row.top<=s.mail.bottom+12)
   assert.ok(s.row.bottom<=s.zoom.top)
   if(n===1)assert.match(await page.locator('#aiSpirit .aiBottle').first().getAttribute('title'),/35.12345678%/)
  }
  for(const [w,h] of [[1920,1080],[2560,1440],[3840,2160]]){
   await resize(w,h)
   const s=await state()
   assert.equal(s.mode,'FULL_HUD')
   assert.equal(s.bottles.at(-1).right,s.track.right)
   for(const [i,b] of s.bottles.entries()){
    assert.ok(Math.abs(b.width-s.track.width*.15)<.02)
    assert.ok(Math.abs(b.width-.3*b.height)<.02)
    if(i)assert.ok(Math.abs(b.left-s.bottles[i-1].right-s.track.width*.02)<.03)
   }
   console.log(w,h,s.track.left,s.track.right,s.row.width,s.bottles[0].width)
  }
  for(const [w,h] of [[260,1080],[1920,355]]){
   await resize(w,h)
   assert.equal((await state()).mode,'GAME_ONLY')
   assert.ok(await page.locator('#aiSpirit').evaluate(el=>el.inert))
   await resize(1920,1080)
   assert.equal((await state()).mode,'FULL_HUD')
  }
  if(process.env.SPIRIT_QA)await page.screenshot({path:process.env.SPIRIT_QA+'/row-07.png',clip:{x:0,y:0,width:680,height:690}})
  const bottles=page.locator('#aiSpirit .aiBottle:not([hidden])')
  assert.match(await bottles.nth(1).getAttribute('title'),/11.12345678%/)
  assert.match(await bottles.last().getAttribute('title'),/0.00000000%/)
  for(const b of await bottles.all()){
   await b.click({timeout:2000})
   assert.equal(await page.locator('#spiritRefill[open]').count(),1)
   assert.match(await page.locator('.rfSummary').textContent(),/111.12345678 .*600.00000000/)
   assert.equal(await page.locator('.rfUpgrade').isDisabled(),true)
   await page.locator('.rfClose').click({timeout:2000})
  }
  await page.evaluate(()=>document.querySelector('.spiritTrack').style.width='218.75px')
  await page.waitForTimeout(240)
  const custom=await state()
  assert.equal(custom.row.width,218.75)
  assert.equal(custom.bottles.at(-1).right,custom.track.right)
  await page.evaluate(()=>document.querySelector('.spiritTrack').style.removeProperty('width'))
  await page.waitForTimeout(240)
  const orig=await state()
  const panel=async()=>{
   await page.waitForTimeout(400)
   const open=await state()
   assert.equal(open.mode,'FULL_HUD')
   assert.deepEqual(open.zoom,orig.zoom)
   assert.deepEqual(open.row,orig.row)
  }
  await page.locator('#residentMailbox').click()
  await panel()
  await page.locator('.mailClose').click({timeout:3000})
  await page.evaluate(()=>residentPanel.show({remote:{id:'home',name:'Home'},parcel:{ownerId:'shared',parcelId:'p1',size:'S',directionIndex:0},residence:{modelId:'S01'}},'wall'))
  await panel()
  await page.evaluate(()=>residentPanel.close())
  await page.waitForTimeout(380)
  await page.evaluate(()=>openChat())
  await page.waitForTimeout(420)
  const chat=await state()
  assert.equal(chat.mode,'FULL_HUD')
  assert.deepEqual(chat.row,orig.row)
  assert.deepEqual(chat.zoom,orig.zoom)
  assert.equal(await page.evaluate(()=>aiTest.channels),1)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
