const assert=require('node:assert/strict')
const {chromium,webkit}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {loadWorld}=require('./adaptive-hud.test.cjs')
async function test(phone){
 const browser=await (phone?webkit.launch():chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']}))
 try{
  const viewport=phone?{width:844,height:390}:{width:1920,height:1080}
  const ctx=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,serviceWorkers:'block',
   userAgent:phone?'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1':undefined})
  if(phone)await ctx.addInitScript(()=>Object.defineProperty(navigator,'platform',{value:'iPhone'}))
  const commands=[]
  const {page:p,sockets,errors}=await loadWorld(browser,ctx,b=>commands.push(b))
  p.on('console',m=>{if(m.text().includes('MP-DATA'))console.log(m.text())})
  p.setDefaultTimeout(6500)
  const [key,x,y]=await p.evaluate(()=>[entries[0].parcel.parcelId,...roomView.navigation.door(entries[0])])
  const ws=sockets[0],ids=['resident','other','third','fourth','fifth']
  let no=1
  async function frame(state,others=0,allowed=true){
   const occupants=ids.slice(0,others+1).map((id,i)=>({id,key,state:i?'INSIDE_BUILDING':state,
    ...(i||state==='INSIDE_BUILDING'?{badge:[34,0,0,4,true]}:{start:Date.now(),duration:300})})).filter(o=>o.state)
   ws.send(JSON.stringify({type:'frame',full:no===1,no:++no,epoch:'e',map:'map',time:Date.now(),seat:1,active:true,own:'resident',online:5,
    entry:allowed?[key]:[],occupants,instances:Object.fromEntries(occupants.map(o=>[o.id,{sheltered:true}])),
    people:ids.map((id,i)=>[id,i+1,'NPC_001',id,x+i,y,1,'Idle',1,0,0,1,'idle',0,0,0,6]),tracks:{},routes:{}}))
   await p.waitForFunction(n=>roomView.world.no===n,no)
  }
  const tap=el=>phone?el.tap():el.click()
  const shot=async step=>{if(process.env.HOUSE_SHOTS)await p.screenshot({path:require('node:path').join(process.env.HOUSE_SHOTS,(phone?'iphone':'pc')+'-'+step+'.png')})}
  const menu=()=>p.evaluate(()=>mapMenu.open([innerWidth/2,innerHeight/2],{house:entries[0]}))
  await frame(null,0,false)
  await menu()
  const door=p.locator('#mapContextMenu [data-slot="3"]')
  assert.equal(await door.isEnabled(),false)
  await frame(null)
  await p.waitForFunction(()=>!document.querySelector('#mapContextMenu [data-slot="3"]').disabled)
  assert.equal(await p.locator('#mapContextMenu [data-slot]').count(),8)
  assert.match(await door.getAttribute('aria-label'),/Vào nhà|Enter House/)
  await p.waitForTimeout(180)
  await shot('menu')
  await tap(door)
  await p.waitForTimeout(170)
  assert(commands.some(b=>b.op==='building'&&b.task==='enter'&&b.house===key))
  assert(commands.some(b=>b.op==='buildingView'&&b.keys.includes(key)))
  const scale=await p.evaluate(()=>camera.scale)
  await frame('ENTERING_BUILDING')
  await p.waitForFunction(()=>roomView.actor.houseAlpha>0&&roomView.actor.houseAlpha<1)
  await frame('INSIDE_BUILDING',4)
  const avatar=p.locator('.houseGuests button').first()
  await avatar.waitFor()
  await p.waitForTimeout(600)
  assert.equal(await p.locator('.houseGuests button').count(),4)
  assert.equal(await p.locator('.houseGuests strong').textContent(),'+1')
  assert.deepEqual(await p.evaluate(()=>[roomView.engine.entities.length,roomView.engine.order.length,roomView.canCommand(),nightCamera.locked,camera.scale]),[5,0,false,true,scale])
  if(phone)await avatar.tap()
  else await avatar.hover()
  await avatar.locator('span').waitFor()
  assert.equal(await avatar.locator('span').textContent(),'resident')
  assert(await p.evaluate(()=>!document.querySelector('.build')||getComputedStyle(document.querySelector('.build')).visibility==='hidden'))
  await shot('inside')
  const exit=p.locator('#houseLeave')
  await tap(exit)
  await frame('EXITING_BUILDING')
  await p.waitForFunction(()=>roomView.actor.houseAlpha>0&&roomView.actor.houseAlpha<1)
  assert(commands.some(b=>b.op==='building'&&b.task==='exit'))
  await frame(null)
  await p.waitForFunction(()=>roomView.engine.order.some(b=>b.actor===roomView.actor))
  assert.equal(await p.locator('#houseLeave,.houseGuests').count(),0)
  assert(await p.evaluate(()=>roomView.canCommand()&&nightCamera.locked))
  assert.equal(sockets.length,1)
  assert.deepEqual(errors,[])
  console.log('PASS',phone?'iPhone WebKit':'PC Chrome','slot 3, denied, enter, fade, camera lock, 4+1, name, exit, restore, one WS')
 }finally{await browser.close()}
}
;(async()=>{await test(false);await test(true)})().catch(e=>{console.error(e);process.exitCode=1})
