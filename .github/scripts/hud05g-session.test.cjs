// Real SDK, gate, menu and Link with only in-memory HTTP responses and a simulated room ACK.
// Navigation is real, visibility and persisted PageTransitionEvents are also injected explicitly.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium,webkit}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const app='https://island.example',root=path.resolve(__dirname,'../..',process.argv.includes('--pages')?'_site':'.')
const user={id:require('node:crypto').randomUUID(),email:'qa@example.invalid',aud:'authenticated',role:'authenticated'}
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body data-device="iphone">
<script>
const diaryCloud={url:location.origin,publishableKey:'test-only'}
const islandData={access:async()=>({status:'active',role:'resident',id:'r1'})}
const islandHUDLayout={register:()=>({open:()=>true,release(){}})}
</script>
<script src="/js/auth-gate.js"></script>
<script src="/js/identity.js"></script>
<script type="module">
import {characterMenu} from '/js/characters/owner/menu.js'
import {Link} from '/js/characters/crowd/link.js'
await IslandLoginGate.admit()
await new Promise(resolve=>identity.bind(IslandEntryAuthClient,state=>{if(state.phase==='ready')resolve()}))
const stage=document.createElement('canvas')
stage.id='stage'
document.body.append(stage)
const group=document.createElement('div')
group.id='captainTools'
group.innerHTML='<button id="captainControl">Avatar</button>'
document.body.append(group)
const view={portrait:{group},diag:{reset(){}},empty(){}}
const link=view.link=new Link(view,'fixture')
Object.assign(link,{online:true,characterExit:true,active:true,own:'r1',seat:'s',epoch:'e',map:'island',seq:0,ws:{
readyState:1,send(raw){if(JSON.parse(raw).op==='characterExit'){console.log('qa:save');setTimeout(()=>{console.log('qa:ack');link.exitReply(true)},250)}},close(){this.readyState=3;console.log('qa:wsclose')}
}})
characterMenu(view,{life:new AbortController(),live:()=>true})
</script></body></html>`
async function main(){
 const browser=await (process.argv.includes('--webkit')?webkit.launch():chromium.launch({channel:'chrome',headless:true}))
 try{
  const page=await browser.newPage({serviceWorkers:'block',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  const events=[],errors=[]
  let reads=0,offline=false
  page.setDefaultTimeout(8500)
  page.on('console',msg=>{if(msg.text().startsWith('qa:'))events.push(msg.text().slice(3))})
  page.on('pageerror',err=>{errors.push(err.message);console.log(err.message.slice(0,120))})
  await page.route('**/*',r=>{
   const u=new URL(r.request().url()),p=u.pathname
   if(u.origin!==app)return r.abort()
   if(p==='/')return r.fulfill({contentType:'text/html',body:html})
   if(p==='/auth/v1/token'&&u.searchParams.get('grant_type')==='password'){
     events.push('signin')
     return r.fulfill({json:{user,access_token:'test-fixture',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'}})
   }
   if(p==='/auth/v1/user'){
     reads++
     if(offline)return r.fulfill({status:400,json:{message:'temporarily unavailable'}})
     return r.fulfill({json:user})
   }
   if(p==='/rest/v1/rpc/my_residence')return r.fulfill({json:{user_id:user.id,membership_id:'r1'}})
   if(p==='/auth/v1/logout'){
     events.push('logout-'+u.searchParams.get('scope'))
     return r.fulfill({status:204})
   }
   if(/^\/(js|vendor)\/.+\.js$/.test(p)){
     const file=path.resolve(root,'.'+p)
     if(file.startsWith(root+path.sep)&&fs.existsSync(file))return r.fulfill({path:file,contentType:'application/javascript'})
   }
   console.log('blocked',p);return r.abort()
  })
  const signin=async()=>{
    await page.fill('#gateEmail',user.email)
    await page.fill('#gatePassword','fixture-only')
    await page.tap('#gateSubmit')
    await page.waitForSelector('#captainControl')
  }
  try{
   const hide=()=>page.evaluate(()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:true})
     document.dispatchEvent(new Event('visibilitychange'))
   })
   const resume=()=>page.evaluate(()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:false})
     document.dispatchEvent(new Event('visibilitychange'))
   })
   const guest=async()=>{
     await page.waitForSelector('#gateSubmit:enabled')
     assert.equal(await page.locator('#stage,#captainTools,#characterMenu').count(),0)
   }
   await page.goto(app+'/?previous',{waitUntil:'commit'})
   await signin()
   await page.goto(app+'/?playing')
   await page.waitForSelector('#captainControl')
   await hide()
   assert.equal(await page.isVisible('#stage'),false)
   assert.equal(await page.evaluate(()=>document.body.inert),true)
   const prior=reads
   await page.evaluate(()=>{
    globalThis.verified=0
    document.addEventListener('island:session-verified',()=>verified++)
   })
   await resume()
   await page.waitForSelector('#stage')
   assert(reads>prior)
   assert.equal(await page.evaluate(()=>verified),1)
   await hide()
   offline=true
   await resume()
   await page.waitForSelector('#sessionCheck button')
   assert.equal(await page.isVisible('#stage'),false)
   assert.equal(await page.evaluate(()=>verified),1)
   offline=false
   await page.tap('#sessionCheck button')
   await page.waitForSelector('#stage')
   assert.equal(await page.evaluate(()=>verified),2)
   await page.evaluate(()=>{
     sessionStorage.setItem('diary-island:camera','test')
     sessionStorage.setItem('diary-island:update-view:/','test')
     localStorage.setItem('preferences','kept')
   })
   await page.tap('#characterGear')
   await page.tap('[data-command=logout]')
   await page.tap('#characterLogout .exitButtons button:last-child')
   assert.equal(await page.textContent('#characterLogout [role=status]'),'Saving character...')
   assert.equal(await page.isDisabled('#characterLogout .exitButtons button:last-child'),true)
   await page.waitForURL('**/?entry=login',{waitUntil:'commit'})
   await guest()
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('diary-island:camera')===null&&
    sessionStorage.getItem('diary-island:update-view:/')===null&&localStorage.getItem('preferences')==='kept'),true)
   await page.goBack({waitUntil:'commit'})
   await guest()
   await signin()
   // Force the persisted branch too. Desktop test engines may skip BFCache when routing.
   await page.evaluate(()=>{
     window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
     if(!document.body.inert||getComputedStyle(document.querySelector('#stage')).visibility!=='hidden')throw Error('cached map exposed')
     localStorage.removeItem(IslandEntryAuthClient.auth.storageKey)
     window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
   })
   await guest()
   await signin()
   await hide()
   await page.evaluate(()=>localStorage.removeItem(IslandEntryAuthClient.auth.storageKey))
   await resume()
   await guest()
   assert.deepEqual(events,['signin','save','ack','wsclose','logout-local','signin','signin'])
   assert.deepEqual(errors,[])
   console.log('PASS login, resume/retry, local sign-out, Back, re-login, BFCache and revoked session',events)
  }catch(err){console.log(events);throw err}
 }finally{await browser.close()}
}
main().catch(err=>{console.error(err.message.slice(0,430));process.exitCode=1})
