// Intercept HTTP & WS with hud03. Only fixtures, never a live seat or wallet.
const assert=require('node:assert/strict')
const {chromium,webkit}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {makePage}=require('./hud03.test.cjs')
const agents={
 Safari:'Version/18.0 Mobile/15E148 Safari/604.1',
 Chrome:'CriOS/136.0.0.0 Mobile/15E148 Safari/604.1',
 WebView:'Mobile/15E148'
}
async function phone(browser,agent){
 const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2,
  serviceWorkers:'block',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 '+agents[agent]})
 await ctx.addInitScript(()=>Object.defineProperty(navigator,'platform',{value:'iPhone'}))
 return ctx
}
async function settle(p){
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
}
async function size(p,width,height,side=0,top=0,bottom=0){
 await p.setViewportSize({width,height})
 await p.evaluate(([side,top,bottom])=>{
  for(const [key,n] of Object.entries({left:side,right:side,top,bottom}))
   document.body.style.setProperty('--touch-'+key,(8+n)+'px')
 },[side,top,bottom])
 await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
 await settle(p)
}
async function check(p,n){
 const boxes=await p.evaluate(()=>{
  const rect=e=>{const {left,top,width,height,right,bottom}=e.getBoundingClientRect();return {left,top,width,height,right,bottom}}
  const box=s=>rect(document.querySelector(s))
  return {hud:document.body.dataset.hudMode,track:box('.spiritTrack'),row:box('#aiSpirit'),mail:box('#residentMailbox'),
   bottles:[...document.querySelectorAll('#aiSpirit .aiBottle:not([hidden])')].map(rect)}
 })
 const {track,row,mail,bottles}=boxes
 if(boxes.hud!=='FULL_HUD')console.log(await p.evaluate(()=>[...document.querySelectorAll(
  '#stage,#hudIdentity,#hudTime,#mpBar,#places,#zoom,#archive,#clouds,#captainTools,#walletCluster,#aiSpirit,#touchActions,.spiritEnergy,#residentMailbox'
 )].map(el=>{const {left,top,right,bottom}=el.getBoundingClientRect();return [el.id||el.className,left,top,right,bottom]})))
 assert.equal(boxes.hud,'FULL_HUD',JSON.stringify(p.viewportSize()))
 assert.equal(bottles.length,n)
 assert.equal(row.top-mail.bottom,12)
 assert.equal(track.left,row.left);assert.equal(track.right,row.right)
 assert.equal(track.left,bottles[0].left)
 if(n===6)assert(Math.abs(track.right-bottles[5].right)<.05)
 for(const bottle of bottles){
  assert(Math.abs(bottle.width-bottles[0].width)<.05)
  assert.equal(bottle.top,row.top)
 }
 return bottles[0].width
}
async function controls(browser,ctx,agent){
 const {page:p,errors}=await makePage(browser,ctx,true)
 const $=s=>p.locator(s)
 p.setDefaultTimeout(10000)
 await $('.spiritEnergy #residentMailbox').waitFor()
 await p.waitForFunction(()=>document.querySelector('#gameClock').textContent.includes('Trời tối sau'))
 assert.equal(await p.evaluate(()=>mobileHUD&&nightCamera.compact),true)
 assert.match(await $('#gameClock').innerText(),/^Trời tối sau \d+ phút\.$/)
 assert.equal(await $('#mapZoom:visible,#minimap:visible,#gameClock .lightScale,#clockDetails').count(),0)
 assert(await $('#mapZoom').evaluate(el=>el.inert))
 await p.evaluate(async()=>{
  const v=testView
  const {ActionRegistry}=await import('./js/characters/action-registry.js')
  v.actions=new ActionRegistry()
  Object.assign(v.link,{pointNow:true,pace:true,pointer:true})
  v.chat={}
  const clips=['wave','greet','dance','talk','send_mail','view_wall','missing'].map((key,i)=>({
   actionKey:key,animationKey:key,displayName:['Vẫy tay','Chào','Nhảy'][i]||key,icon:key,
   characterId:'hero',status:'published',enabled:true,assetVersion:2,checksum:key,
   directions:16,metadata:{format:'car-atlas-v1'},pages:[{}]
  }))
  v.player.assetId='hero'
  v.engine.car={getCharacter:id=>({characterId:id,status:'published'}),getAvailableAnimations:()=>clips,
   hasAnimation:(id,key)=>key!=='missing'}
  v.actions.update({full:true,actionProtocol:1,epoch:'e',time:Date.now(),actionCatalog:'fixture',
   actionKeys:clips.map(c=>c.actionKey),actionOptions:clips})
  window.commands=[]
  v.link.send=(op,data)=>commands.push({op,...data})
  v.quick=mapMenu.touchControls(v);v.quick.sync()
  islandMailbox.sync()
 })
 let first
 await size(p,844,390,54,0,21)
 for(let n=1;n<=6;n++){
  await p.evaluate(n=>{
   const available=(100*n-45).toFixed(8)
   aiTest.multi={count:n,available,capacity:(100*n).toFixed(8),balance:available}
   aiTest.sale={price:'10.00000000',level:available,units:true,percent:true,usd:true,full:true,configured:true,enabled:true}
   aiTest.change({new:{revision:++aiTest.revision}})
  },n)
  await p.waitForFunction(n=>document.querySelectorAll('#aiSpirit[data-multi] .aiBottle:not([hidden])').length===n,n)
  await settle(p)
  const w=await check(p,n)
  first??=w;assert.equal(first,w)
 }
 assert.equal(await $('.aiMini:visible,#aiSpirit [data-vessel=public]:visible').count(),0)
 const pace=$('.quickPace')
 await pace.tap();assert.equal(await pace.getAttribute('aria-pressed'),'true')
 await $('.quickDirect button').tap()
 await $('.quickMore').tap()
 assert.equal(await $('.quickSheet button:visible').count(),2)
 await $('.quickSheet [data-action=greet]').tap()
 assert.deepEqual(await p.evaluate(()=>commands),['wave','greet'].map(actionKey=>({op:'actionStart',actionKey,catalog:'fixture'})))
 assert.equal(await $('.quickSheet').isVisible(),false)
 await p.evaluate(()=>{testView.player.assetId='other';testView.quick.sync()})
 assert.equal(await $('#touchActions [data-action]').count(),0)
 await p.evaluate(()=>{testView.player.assetId='hero';testView.quick.sync()})
 for(const args of [[320,568],[390,844,0,47,34],[430,932,0,59,34],[568,320],[667,375],[740,274],[932,430,59,0,21],[844,390,54,0,21]]){
  await size(p,...args)
  await check(p,6)
  const [w,h,side=0,top=0,bottom=0]=args
  for(const r of await $('#touchActions,#hudIdentity,#hudTime,#mpBar,#places,#zoom,#captainTools,#aiSpirit').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()))){
   assert(r.left>=side&&r.right<=w-side&&r.top>=top&&r.bottom<=h-bottom,JSON.stringify({args,r}))
  }
 }
 await size(p,285,160)
 assert(await $('#touchActions').evaluate(el=>el.inert&&getComputedStyle(el).pointerEvents==='none'))
 await size(p,844,390,54,0,21)
 await check(p,6)
 assert.equal(await pace.getAttribute('aria-pressed'),'true')
 await $('#aiSpirit .aiBottle').first().tap()
 await $('#spiritRefill[open]').waitFor()
 await $('#spiritRefill').evaluate(d=>d.close())
 await $('#residentMailbox').tap()
 await $('#residentMailDialog[open]').waitFor()
 await $('.mailClose').tap()
 await p.evaluate(async()=>{
  const {NpcDialog}=await import('./js/characters/crowd/npc-dialog.js')
  testView.chat=new NpcDialog(testView)
  testView.chat.receive({phase:'APPROACHING',target:'b',session:'fixture'})
  testView.chat.receive({phase:'CONVERSATION_ACTIVE',session:'fixture',greeting:'Xin chào!'})
 })
 await $('.npc-dialog').waitFor()
 const chat=$('.npc-dialog')
 const style=await chat.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).opacity,getComputedStyle(el.querySelector('form button')).opacity])
 assert.match(style[0],/0\.55/)
 assert.deepEqual(style.slice(1),['1','1'])
 assert.equal((await chat.boundingBox()).width,648)
 await $('.npc-dialog textarea').fill('Bản nháp')
 await p.evaluate(()=>{
  for(let i=0;i<24;i++)testView.chat.add('Dòng '+i)
  Object.defineProperty(visualViewport,'height',{configurable:true,value:158})
  visualViewport.dispatchEvent(new Event('resize'))
 })
 await p.waitForFunction(()=>testView.chat.box.hasAttribute('data-keyboard'))
 const send=await chat.locator('form button').boundingBox()
 assert(send.y+send.height<=158-4)
 assert(await p.evaluate(()=>!testView.chat.input.closest('[inert]')))
 assert.equal(await chat.locator('[role=log],.nt-head,.nt-foot,.nt-status').filter({visible:true}).count(),0)
 assert.equal(await chat.locator('[role=log] p').count(),25)
 await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))})
 await settle(p)
 assert.equal(await $('.npc-dialog textarea').inputValue(),'Bản nháp')
 assert(await p.evaluate(()=>testView.chat.transcript.scrollHeight>testView.chat.transcript.clientHeight))
 assert.equal(await chat.locator('[role=log] p').count(),25)
 await p.evaluate(()=>testView.chat.reset())
 await p.evaluate(()=>residentPanel.show({remote:{id:'home',name:'Home'},parcel:{ownerId:'shared',parcelId:'p1',size:'S',directionIndex:0},
  residence:{modelId:'S01'}},'wall'))
 await $('#resident[data-state=open]').waitFor()
 await p.evaluate(()=>residentPanel.close())
 await $('#resident').waitFor({state:'hidden'})
 assert.equal(await pace.getAttribute('aria-pressed'),'true')
 await pace.tap();assert.equal(await pace.getAttribute('aria-pressed'),'false')
 assert.equal(await p.evaluate(()=>aiTest.channels),1)
 assert.deepEqual(errors,[])
 console.log('PASS',agent,'HUD, safe areas, 1–6 vessels, 12px, Refill, Mail, NPC draft, Wall, toggle, CAR actions & restore')
 await p.close()
}
async function cinematic(p,packets,agent){
 const shot=async name=>{
  if(process.env.DIARY_SMOKE_SHOTS)await p.screenshot({path:require('node:path').join(process.env.DIARY_SMOKE_SHOTS,agent+'-'+name+'.png')})
 }
 await size(p,844,390,54,0,21)
 const chat=p.locator('.npc-dialog')
 const input=chat.locator('textarea')
 const end=async()=>p.waitForFunction(()=>!nightCamera.conversation?.transition)
 await p.evaluate(()=>{
  globalThis.mobileFixture={member:'test',revision:10,camera:cameraDefaults,map:{"minimap":true,"full":true,"size":216,"position":"top-right","insetX":24,"insetY":20,"opacity":1,"zoom":1,"background":"parchment","orientation":"north","player":true,"playerSize":13,"direction":true,"waypoint":true,"route":true,"publicBuildings":true,"port":true,"residential":true,"home":true,"connection":true,"hotkey":"Tab"},markers:[],mobileConversation:{"enabled":true,"zoom":4,"restore":3,"dual":true,"autoOffset":true,"offsetX":0,"offsetY":0,"duration":450,"width":30,"maxHeight":80,"opacity":55,"autoFit":true,"padding":12,"layout":"Horizontal","horizontalWidth":90,"height":35,"hideHistory":true,"hideHud":true}}
  Object.defineProperty(islandData,'client',{value:{rpc(name){
   if(name!=='island_chart')throw Error(name)
   return {abortSignal:async()=>({data:structuredClone(mobileFixture)})}
  }}})
  islandChart.session('test')
  const clouds=roomView.encounters.clouds
  clouds.configure({island:'test',revision:1,settings:{"enabled":true,"background":"#fffdf2","opacity":0.94,"text":"#223737","font":14,"width":260,"lines":4,"radius":18,"border":"#d7d3c7","stroke":1,"shadow":0.14,"offsetX":0,"offsetY":0,"tail":"dots","residentStyle":"regular","npcStyle":"regular","fadeIn":150,"fadeOut":300,"minMs":4000,"maxMs":12000,"speed":17,"queue":5,"segment":true,"public":true,"private":true,"frustum":true,"distance":20,"maxVisible":6,"interior":true,"floor":true,"avoid":true,"priority":true,"mode":"public","debug":false}})
  globalThis.beforePair=roomView.world.people.map(a=>[...a.position,a.visualScale])
  roomView.chat.receive({phase:'APPROACHING',target:'npc',session:'day'})
  if(nightCamera.level!==3)throw Error('Zoomed while approaching')
  roomView.chat.receive({phase:'CONVERSATION_ACTIVE',session:'day',greeting:'Xin chào!'})
  const at=islandClock.read()?.serverTime??Date.now()
  for(const id of ['resident','npc'])clouds.show({speaker:id,kind:id,visibility:'public',instance:roomView.roster.get(id).instanceId,
   messageId:id,island:'test',revision:1,participant:true,interior:null,floor:null,startAt:at,expiresAt:at+28000,
   serverTime:at,text:id==='npc'?'Tôi đang ở cạnh hải đăng.':'Xin chào!'})
  draw()
 })
 await p.waitForFunction(()=>nightCamera.conversation?.active)
 await end()
 assert.deepEqual(await p.evaluate(()=>[nightCamera.locked,nightCamera.canPan,zoomLevelAt(camera.scale),nightCamera.conversation.settings.duration]),[true,false,4,450])
 assert(await p.evaluate(()=>JSON.stringify(beforePair)===JSON.stringify(roomView.world.people.map(a=>[...a.position,a.visualScale]))))
 const bounds=async()=>p.evaluate(()=>{
  const d=roomView.chat.box.getBoundingClientRect(),a=roomView.chat.phone.area
  const panel=panels()[0],actors=roomView.engine.order.map(o=>({left:panel.ox+o.x*panel.scale,
   right:panel.ox+(o.x+o.w)*panel.scale,top:panel.oy+o.y*panel.scale,bottom:panel.oy+(o.y+o.h)*panel.scale}))
  const bubbles=[...document.querySelectorAll('.ghCloud:not([hidden])')].map(e=>e.getBoundingClientRect())
  return {actors:actors.length,bubbles:bubbles.length,fit:[...actors,...bubbles].every(b=>
   b.left>=a.left-1&&b.right<=a.right+1&&b.top>=a.top-1&&b.bottom<=d.top+1)}
 })
 const layout=await chat.boundingBox()
 assert.equal(layout.width,648)
 assert(Math.abs(layout.height-390*.35)<.05)
 assert.equal(layout.x+layout.width/2,422)
 assert.equal(layout.y+layout.height,361)
 assert.equal(await p.locator('.quickPace').isVisible(),false)
 assert.deepEqual(await bounds(),{actors:2,bubbles:2,fit:true})
 await shot('horizontal')
 await input.fill('Bản nháp chưa gửi')
 await p.evaluate(()=>{
  Object.defineProperty(visualViewport,'height',{configurable:true,value:168})
  Object.defineProperty(visualViewport,'offsetTop',{configurable:true,value:17})
  visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'))
 })
 await p.waitForFunction(()=>roomView.chat.box.hasAttribute('data-keyboard'))
 await p.waitForTimeout(750)
 for(const el of [input,chat.locator('form button')]){
  const r=await el.boundingBox()
  assert(r.y>=17&&r.y+r.height<=17+168-4)
 }
 assert.deepEqual(await bounds(),{actors:2,bubbles:2,fit:true})
 assert(await p.evaluate(()=>camera.scale<zoomLevels[3]*cameraZoom.overview()))
 assert.equal(await chat.locator('[role=log]').isVisible(),false)
 assert.equal(await chat.locator('.nt-head').isVisible(),false)
 await shot('composer')
 // Exercise the native form with a local transport stub, including an incoming
 // reply while the transcript is hidden. No AI, wallet or multiplayer request.
 await p.evaluate(()=>{
  const v=roomView
  globalThis.oldPhone={identity:identity.current,offers:v.npcOffers}
  identity.current=()=>({record:{membership_id:'test'}})
  v.npcOffers={[v.roster.get('npc').npcId]:{allowed:true,billing:'FREE'}}
  v.chat.post=(task,data)=>{if(task!=='say')throw Error(task);globalThis.sent=data;return true}
 })
 await chat.locator('form button').tap()
 await p.waitForFunction(()=>globalThis.sent)
 assert(await input.evaluate(e=>document.activeElement===e))
 assert.equal(await input.inputValue(),'')
 await input.fill('Bản nháp tiếp theo')
 await p.evaluate(()=>{
  const v=roomView,session='day',request=sent.request
  v.chat.receive({event:'delta',request,session,delta:'Phản hồi mô phỏng'})
  v.chat.receive({event:'done',request,session})
  delete v.chat.post;identity.current=oldPhone.identity;v.npcOffers=oldPhone.offers
 })
 assert.equal(await chat.locator('[role=log]').isVisible(),false)
 await p.evaluate(()=>{
  delete visualViewport.height;delete visualViewport.offsetTop
  visualViewport.dispatchEvent(new Event('resize'))
 })
 await p.waitForFunction(()=>zoomLevelAt(camera.scale)===4)
 assert.equal(await input.inputValue(),'Bản nháp tiếp theo')
 assert.deepEqual(await chat.locator('[role=log] p').allTextContents(),['Xin chào!','Bản nháp chưa gửi','Phản hồi mô phỏng'])
 await p.evaluate(async()=>{
  const c=mobileFixture.mobileConversation
  Object.assign(c,{horizontalWidth:80,height:40,opacity:67,zoom:3,offsetY:6,hideHud:false,hideHistory:false})
  await islandChart.refresh(++mobileFixture.revision)
 })
 await p.waitForFunction(()=>Math.abs(roomView.chat.box.getBoundingClientRect().width-720*.8)<.05&&zoomLevelAt(camera.scale)===3)
 assert.equal(await chat.evaluate(e=>e.style.getPropertyValue('--chat-alpha')),'0.67')
 assert.equal((await chat.boundingBox()).height,156)
 assert.equal(await p.locator('.quickPace').isVisible(),true)
 await input.focus()
 await p.evaluate(()=>{
  Object.defineProperty(visualViewport,'height',{configurable:true,value:180})
  visualViewport.dispatchEvent(new Event('resize'))
 })
 await p.waitForFunction(()=>roomView.chat.box.hasAttribute('data-keyboard'))
 assert.equal(await chat.locator('[role=log]').isVisible(),true)
 await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))})
 await p.evaluate(async()=>{
  Object.assign(mobileFixture.mobileConversation,{horizontalWidth:90,height:35,opacity:55,zoom:4,offsetY:0,hideHud:true,hideHistory:true})
  await islandChart.refresh(++mobileFixture.revision)
 })
 await p.waitForFunction(()=>zoomLevelAt(camera.scale)===4)
 for(const dims of [[390,844,0,47,34],[667,375],[844,390,54,0,21]]){
  await size(p,...dims)
  await p.waitForTimeout(650)
  const box=await chat.boundingBox()
  assert(Math.abs(box.x+box.width/2-dims[0]/2)<.1)
  assert(Math.abs(box.height-dims[1]*.35)<.1)
  assert.deepEqual(await bounds(),{actors:2,bubbles:2,fit:true})
  await shot('screen-'+dims[0])
 }
 await chat.locator('.nt-head button').first().tap()
 await end()
 assert.equal(await p.evaluate(()=>zoomLevelAt(camera.scale)),3)
 await chat.locator('.nt-head button').first().tap()
 await end()
 assert.equal(await p.evaluate(()=>zoomLevelAt(camera.scale)),4)
 assert.equal(await input.inputValue(),'Bản nháp tiếp theo')
 assert.deepEqual(await chat.locator('[role=log] p').allTextContents(),['Xin chào!','Bản nháp chưa gửi','Phản hồi mô phỏng'])
 await p.evaluate(()=>roomView.chat.receive({phase:'IDLE',session:'day'}))
 await end()
 assert.deepEqual(await p.evaluate(()=>[zoomLevelAt(camera.scale),nightCamera.locked,!!nightCamera.conversation]),[3,true,false])
 assert.equal(await p.locator('.quickPace').isVisible(),true)
 assert(!packets.some(b=>b.op==='npcTalk'||b.op==='spirit'))
 await p.evaluate(()=>roomView.encounters.clouds.clear())
 console.log('PASS cinematic, two actors and bubbles, keyboard, draft, ICC refresh, minimize/restore, no AI or Spirit commands')
}
async function world(browser,ctx,agent){
 const {loadWorld}=require('./adaptive-hud.test.cjs')
 const packets=[]
 const {page:p,errors,frame,sockets}=await loadWorld(browser,ctx,b=>packets.push(b))
 const pace=p.locator('.quickPace')
 await settle(p)
 if(!await pace.isVisible())console.log(await p.evaluate(()=>[document.body.dataset.hudMode,document.body.className,roomView.link.outdoors,!!roomView.player,...[...document.querySelectorAll(
  '#stage,header>*,header nav,#mpBar,#places,#zoom,#archive,#clouds,#captainTools,#walletCluster,#aiSpirit,#touchActions,.spiritEnergy,#residentMailbox'
 )].map(el=>{const {left,top,right,bottom}=el.getBoundingClientRect();return [el.id||el.className,left,top,right,bottom,el.hidden]})]))
 await pace.waitFor({timeout:2400})
 assert(packets.some(b=>b.op==='ready'&&b.actions===1&&b.pointer&&b.social))
 assert.deepEqual(await p.evaluate(()=>[nightCamera.locked,nightCamera.canPan,zoomLevelAt(camera.scale)]),[true,false,3])
 await cinematic(p,packets,agent)
 await p.evaluate(()=>{
  const startMs=Math.floor(Date.now()/60000)*60000,endMs=startMs+10800000,now=startMs+3660000
  islandClock.sync(now,0,{islandId:'test',revision:2,realAnchorAt:now,gameAnchorMs:28800000,
   realHoursPerGameDay:6,paused:false,lightingMode:'AUTO',lightingOverride:null,starts:[300,420,1020,1200],transitionDuration:1,
   light:{phase:'NIGHT',version:1,startMs,endMs,next:[],windowId:[1,startMs,endMs].join('/')}})
  draw()
 })
 await p.waitForFunction(()=>/^Trời sáng sau \d+ phút\.$/.test(document.querySelector('#gameClock').textContent))
 await p.evaluate(()=>{
  roomView.chat.receive({phase:'APPROACHING',target:'npc',session:'fixture'})
  roomView.chat.receive({phase:'CONVERSATION_ACTIVE',session:'fixture',greeting:'Xin chào!'})
 })
 await p.waitForFunction(()=>!nightCamera.conversation.transition&&zoomLevelAt(camera.scale)===4)
 await p.locator('.npc-dialog textarea').fill('Bản nháp')
 await size(p,290,170)
 frame(2)
 await p.waitForFunction(()=>roomView.world.no===2)
 assert.equal(await p.evaluate(()=>document.body.dataset.hudMode),'GAME_ONLY')
 await size(p,844,390)
 assert.equal(await p.locator('.npc-dialog textarea').inputValue(),'Bản nháp')
 await p.evaluate(()=>{roomView.chat.reset();roomView.renderControls();draw()})
 await p.waitForFunction(()=>!nightCamera.conversation)
 assert.deepEqual(await p.evaluate(()=>[nightCamera.locked,nightCamera.canPan,zoomLevelAt(camera.scale)]),[true,false,3])
 assert.equal(sockets.length,1)
 for(const toggle of [true,false,true]){
  if(toggle)await pace.tap()
  const pt=await p.evaluate(()=>{
   const v=roomView
   v.link.intent.clear()
   for(let x=180;x<670;x+=10)for(let y=80;y<310;y+=10){
    const pt=[x,y],goal=worldAt(pt)
    if(v.cursor(pt)==='move'&&v.canRun(null,goal)&&document.elementFromPoint(x,y)===view&&mapTarget(pt).kind==='ground')return pt
   }
   throw Error('No valid destination')
  })
  await p.touchscreen.tap(...pt)
 }
 await p.waitForTimeout(100)
 assert.deepEqual(packets.filter(b=>b.op==='pointNow').map(b=>b.pace),['run','run','walk'])
 await p.evaluate(async()=>{
  roomView.link.intent.clear()
  await visit(entries[0])
  document.querySelector('#interior').click()
  if(!interiorActive())throw Error('Interior not active')
  roomView.encounters.scene();roomView.renderControls()
 })
 assert.equal(await pace.isVisible(),false)
 await p.evaluate(async()=>{hideFloor();await leave();roomView.encounters.scene();roomView.renderControls();draw()})
 await pace.waitFor()
 assert.deepEqual(await p.evaluate(()=>[nightCamera.locked,nightCamera.level]),[true,3])
 assert.deepEqual(errors,[])
 console.log('PASS rendered iPhone world, one intercepted WS, camera, NPC draft, night, pointNow run/run/walk and indoors')
 await p.close()
}
;(async()=>{
 const wk=process.argv.includes('--webkit')
 const browser=await (wk?webkit.launch():chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']}))
 try{
  for(const agent of wk?['Safari','WebView']:['Chrome']){
   const ctx=await phone(browser,agent)
   if(!process.argv.includes('--world-only'))await controls(browser,ctx,agent)
   await world(browser,ctx,agent)
   await ctx.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
