// The browser uses real game modules. No live identity or provider calls.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const {makePage}=require('./hud03.test.cjs')
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const {page,errors}=await makePage(browser,null,true)
  const $=s=>page.locator('#spiritRefill '+s)
  const pay=$('.rfPay'),full=$('.rfFull'),[usd,pct]=await $('input').all()
  const launch=async()=>{
   await page.locator('#aiSpirit [data-vessel=personal]').click()
   await page.locator('#aiSpiritInfo button').click()
  }
  const update=async(level,price,version=1)=>{
   await page.evaluate(({level,price,version})=>{
    aiTest.pct=level
    aiTest.sale={price,usd:true,percent:true,full:true,enabled:!!price,version,
     level:String(level),configured:true,fullNow:level===100,accountVersion:1}
    aiTest.change({new:{revision:++aiTest.revision}})
   },{level,price,version})
   await page.waitForFunction(level=>document.querySelector('#aiSpirit b').textContent===level+'%',level)
   await page.waitForTimeout(180)
  }
  await page.evaluate(()=>{
   const original=islandData.wallet
   aiTest.posts=[];aiTest.funds=50
   islandData.wallet=async(name,member,args)=>{
    if(name==='spirit_refill_history')return {items:[{id:'gift',member,kind:'ADMIN_GIFT',at:new Date().toISOString(),added_pct:'20.00',charge:'0'}],total:1}
    if(name!=='spirit_refill')return original(name,member,args)
    const {p_mode:mode,p_value:input,p_request:request,p_quote:q}=args
    const {pct:level,sale:{price,version}}=aiTest
    const want=mode==='full'?100-level:mode==='usd'?Number(input)*100/Number(price):Number(input)
    const added=Math.min(100-level,want),cost=added*Number(price)/100
    const quote={mode,input,member,current:String(level),requested:String(want),added:String(added),
     after:String(added+level),limited:want>added,charge:cost.toFixed(8),version,price}
    if(request){
     aiTest.posts.push(request)
     if(aiTest.lost){aiTest.lost=false;throw Error('connection lost')}
     if(JSON.stringify(q)!==JSON.stringify(quote))return {status:'changed',quote}
     return {id:request,status:'posted',quote}
    }
    return {status:cost<=aiTest.funds?'ready':'insufficient',quote}
   }
  })
  await update(65,null)
  await launch()
  assert.ok(await pay.isDisabled())
  assert.match(await $('[role=status]').innerText(),/Chưa mở bán|unavailable/)
  await update(65,'10.00000000')
  await usd.fill('20')
  const value=async(k,v)=>page.waitForFunction(([k,v])=>document.querySelector('#spiritRefill [data-value='+k+']').textContent===v,[k,v])
  await value('charge','$3.50000000')
  assert.equal(await pct.inputValue(),'200')
  await value('added','35%');await value('after','100%')
  if(process.env.REFILL_SHOT)await page.locator('#spiritRefill').screenshot({path:process.env.REFILL_SHOT})
  await pct.fill('10,5');await value('charge','$1.05000000');assert.equal(await usd.inputValue(),'1.05')
  await full.click();await value('charge','$3.50000000')
  await pay.click();assert.ok(await usd.isDisabled())
  await update(65,'12.00000000',2)
  await value('charge','$4.20000000');assert.ok(await usd.isEnabled())
  assert.match(await $('[role=status]').innerText(),/đã đổi|changed/)
  await pay.click()
  await update(60,'12.00000000',2)
  await value('charge','$4.80000000');assert.ok(await usd.isEnabled())
  assert.equal(await page.evaluate(()=>aiTest.posts.length),0)
  await page.setViewportSize({width:590,height:600})
  await page.waitForFunction(()=>document.body.dataset.hudMode==='GAME_ONLY')
  assert.ok(await page.locator('#spiritRefill[open]').isVisible())
  await page.setViewportSize({width:1920,height:1080})
  await page.waitForFunction(()=>document.body.dataset.hudMode==='FULL_HUD')
  await value('charge','$4.80000000')
  await page.evaluate(()=>aiTest.funds=0)
  await pct.fill('125')
  await page.waitForFunction(()=>/không đủ|Insufficient/.test(document.querySelector('#spiritRefill [role=status]').textContent))
  assert.ok(await pay.isDisabled())
  await page.evaluate(()=>{aiTest.funds=50;aiTest.lost=true})
  await usd.fill('1');await value('charge','$1.00000000')
  await pay.click()
  await pay.evaluate(el=>{el.click();el.click()})
  await page.waitForFunction(()=>/cùng mã|same ID/.test(document.querySelector('#spiritRefill [role=status]').textContent))
  assert.equal(await page.evaluate(()=>aiTest.posts.length),1)
  await pay.click()
  await page.waitForFunction(()=>/thành công|successful/.test(document.querySelector('#spiritRefill [role=status]').textContent))
  const posts=await page.evaluate(()=>aiTest.posts)
  assert.equal(posts.length,2);assert.equal(posts[0],posts[1])
  await $('.rfClose').click()
  await update(100,'10.00000000')
  await page.locator('#aiSpirit [data-vessel=personal]').click()
  assert.ok(await page.locator('#aiSpiritInfo button').isDisabled())
  await page.keyboard.press('Escape')
  await update(99,'10.00000000')
  await launch()
  await update(100,'10.00000000')
  assert.ok(await full.isDisabled()&&await pay.isDisabled())
  await page.evaluate(()=>{
   aiTest.pct=0
   aiTest.sale={...aiTest.sale,level:'0',fullNow:true,pending:true,price:null}
   aiTest.change({new:{revision:++aiTest.revision}})
  })
  await value('current','0%')
  assert.match(await $('[role=status]').innerText(),/tạm giữ|on hold/)
  assert.match(await page.locator('#aiSpirit [data-vessel=personal]').getAttribute('aria-label'),/tạm giữ|On hold/)
  assert.ok(await full.isDisabled()&&await pay.isDisabled())
  await $('.rfHistory').click();await $('.rfList').waitFor()
  await $('.rfList p').first().waitFor()
  assert.match(await $('.rfList p').first().innerText(),/Quà tặng|Gift/)
  assert.ok(!/token|api|provider|ngân sách/i.test(await page.locator('#spiritRefill').innerText()))
  await $('.rfClose').click()
  await update(35,'10.00000000')
  await page.evaluate(()=>{
   const orig=islandData.wallet
   aiTest.decisions=[]
   islandData.wallet=async(name,member,d)=>{
    if(name!=='spirit_refill_decide')return orig(name,member,d)
    aiTest.decisions.push(d)
    return {status:'posted',id:'approved'}
   }
   aiTest.inbox={gift:{id:crypto.randomUUID(),added:'20'},invitation:{
    id:'demo',expires:new Date(Date.now()+3600000),quote:{current:'35',after:'55',added:'20',charge:'2.00000000'}
   }}
   aiTest.change({new:{revision:++aiTest.revision}})
  })
  await page.locator('.aiGift').waitFor()
  assert.match(await page.locator('.aiGift').innerText(),/20%/)
  await page.locator('.aiInvitation').click()
  await $('.rfApprove').click()
  assert.equal(await page.evaluate(()=>aiTest.decisions.length),0)
  assert.match(await $('.rfApprove').innerText(),/2\.00000000/)
  await $('.rfApprove').click()
  await page.waitForFunction(()=>aiTest.decisions.length===1)
  assert.equal(await page.evaluate(()=>aiTest.decisions[0].p_accept),true)
  assert.equal(await page.evaluate(()=>aiTest.channels),1)
  assert.deepEqual(errors,[])
  console.log('PASS Refill 04 · no price, conversions, overflow, full, repricing, consumption, resize, insufficient, duplicate and lost response')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
