// Production UI regression: read-only, isolated browser contexts; no resident
// login, wallet, AI requests, or changes to shared state.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const url=process.env.DIARY_SMOKE_URL||'https://diary.rivebase.com/'
const shots=process.env.DIARY_SMOKE_SHOTS||'iphone-smoke'
const iphoneUA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
async function test(browser,mobile,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,userAgent:mobile?iphoneUA:undefined,deviceScaleFactor:mobile?2:1,serviceWorkers:'block'})
 const page=await ctx.newPage(),name=mobile?'iphone':'desktop',errors=[]
 page.on('pageerror',e=>errors.push(String(e.message)))
 await page.addInitScript(mobile=>{if(mobile)Object.defineProperty(navigator,'platform',{value:'iPhone'})},mobile)
 const u=new URL(url);u.searchParams.set('smoke',String(Date.now()))
 // Real production guest: verify the actual form with no map or room.
 await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:90000})
 await page.locator('#gateEmail').waitFor({timeout:90000})
 await page.waitForFunction(()=>!document.querySelector('#gateSubmit').disabled,null,{timeout:90000})
 assert.equal(await page.locator('#stage,#view,#mapZoom').count(),0)
 assert.equal(await page.locator('#gateSubmit').isVisible(),true)
 const form=await page.locator('#islandLoginGate .loginCard').boundingBox()
 assert(form.x>=0&&form.x+form.width<=viewport.width+1,'login card clips horizontally')
 fs.mkdirSync(shots,{recursive:true})
 await page.screenshot({path:path.join(shots,name+'-'+viewport.width+'-login.png')})
 console.log('PASS production '+name+' '+viewport.width+'x'+viewport.height+' — login required, no guest map')
 // Camera regressions use a local-mode authorized SDK fixture, not a real resident.
 // No mock credentials are transmitted to Supabase.
 await page.route('**/vendor/supabase-2.120.1.js*',route=>route.fulfill({
  contentType:'application/javascript',
  body:"globalThis.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'smoke-fixture'}}}}),getUser:async()=>({data:{user:{id:'smoke-fixture'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})};"
 }))
 u.searchParams.set('mode','local')
 try{
  await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:90000})
  await page.waitForFunction(()=>typeof mobileHUD!=='undefined'&&!!document.querySelector('#mapZoom')&&typeof document.querySelector('#view')?.onpointerup==='function',null,{timeout:90000})
  assert.equal(await page.evaluate(()=>mobileHUD),mobile)
  assert.equal(await page.evaluate(()=>desktopHUD),true)
  assert.equal(await page.locator('body').getAttribute('data-device'),mobile?'iphone':null)
  assert.deepEqual(await page.locator('#mapZoom [data-zoom-level]').evaluateAll(els=>els.map(e=>Number(e.dataset.zoomLevel))),[4,3,2])
  if(!mobile)for(const level of [3,2,4,3]){
   const stop=page.locator('#mapZoom [data-zoom-level="'+level+'"]')
   await stop.click()
   await page.waitForFunction(level=>document.querySelector('#mapZoom [data-zoom-level="'+level+'"]').getAttribute('aria-pressed')==='true',level)
  }
  if(mobile){
   assert.equal(await page.locator('#mapZoom:visible,#minimap:visible,#gameClock .lightScale').count(),0)
   assert.equal(await page.locator('#mapZoom').evaluate(e=>e.inert),true)
   assert.deepEqual(await page.evaluate(()=>{
    const lock=new NightCameraLock(),actor={}
    lock.compact=nightCamera.compact;lock.sync(actor,'DAY')
    const day=[lock.locked,lock.level,lock.canPan]
    lock.sync(actor,'NIGHT')
    return [...day,lock.locked,lock.level,lock.canPan]
   }),[true,3,false,true,3,false])
   const checks=await page.evaluate(()=>[...document.querySelectorAll('#hudIdentity,#hudTime,#mapZoom,#places,#zoom')].filter(e=>e.getBoundingClientRect().width&&getComputedStyle(e).visibility!=='hidden').map(e=>{const r=e.getBoundingClientRect();return [e.id,r.left,r.top,r.right,r.bottom,innerWidth,innerHeight]}))
   for(const [id,l,t,r,b,w,h] of checks)assert(l>=-1&&t>=-1&&r<=w+1&&b<=h+1,id+' outside viewport')
  }else{
   await page.mouse.move(viewport.width/2,viewport.height/2)
   await page.mouse.wheel(0,-100)
   await page.waitForFunction(()=>document.querySelector('#mapZoom [data-zoom-level="4"]').getAttribute('aria-pressed')==='true')
  }
  assert.deepEqual(errors,[])
  console.log('PASS production '+name+' '+viewport.width+'x'+viewport.height+' — admitted, '+(mobile?'compact HUD, camera lock and viewport':'mouse wheel')+' verified')
 }finally{
  fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,name+'-'+viewport.width+'.png')}).catch(()=>{});await ctx.close()
 }
}

// Actual published XP module and styles, mocked authenticated RPC only.
// This proves PC/iPhone layout and level changes without editing any live resident.
async function xpFixture(browser,mobile,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,userAgent:mobile?iphoneUA:undefined})
 const page=await ctx.newPage(),u=new URL('/__character_exp_smoke',url)
 await page.route(u.href,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/hud.css"><link rel="stylesheet" href="/css/iphone-hud.css"><body class="hudPC '+(mobile?'hudTouch':'')+'"><div id="captainTools" style="width:200px;height:60px"><div id="walletCluster"><div class="walletIdentityRow"><span id="walletName">Test resident</span><span id="characterLevel" hidden></span></div></div></div></body>'}))
 try{
  await page.goto(u.href)
  await page.evaluate(async()=>{
   const {mountProgression}=await import('/js/characters/spirit/progression.js')
   let row={island:'fixture',member:'fixture',level:1,maxLevel:100,total:10,xp:10,next:100,revision:1,color:'#369bc4',badgeColor:'#b58a40'},cb
   const client={rpc:()=>({abortSignal:async()=>({data:row})}),channel:()=>({on(a,b,c){cb=c;return this},subscribe(){return this}}),removeChannel(){}}
   const life=new AbortController()
   mountProgression(document.querySelector('#captainTools'),{member:'fixture',life},{client,lang:()=> 'en',notice:()=>{}}).sync(true)
   window.xpFixtureAdvance=()=>{row={...row,level:2,total:110,xp:10,next:105,revision:2};cb()}
  })
  await page.locator('#characterLevel').waitFor({state:'visible'})
  assert.equal(await page.locator('#characterLevel').textContent(),'Lv. 1')
  assert.equal(await page.locator('.characterEXP .spiritTrack').getAttribute('aria-valuenow'),'10')
  for(const selector of ['#characterLevel','.characterEXP','.spiritTrack']){
   const r=await page.locator(selector).boundingBox()
   assert(r&&r.width>0&&r.x>=0&&r.y>=0&&r.x+r.width<=viewport.width+1&&r.y+r.height<=viewport.height+1,selector+' outside viewport')
  }
  await page.evaluate(()=>window.xpFixtureAdvance())
  await page.waitForFunction(()=>document.querySelector('#characterLevel')?.textContent==='Lv. 2')
  await page.screenshot({path:path.join(shots,(mobile?'iphone':'desktop')+'-xp-'+viewport.width+'.png')})
  console.log('PASS published EXP HUD '+viewport.width+'x'+viewport.height+' — level, percent, realtime fixture, no clipping')
 }finally{await ctx.close()}
}

// Shared resident conversation + nearby composer, with mocked seat transport.
// Assert private drafts and messages never appear on the public channel.
async function localSocialFixture(browser,mobile,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,userAgent:mobile?iphoneUA:undefined})
 const page=await ctx.newPage(),u=new URL('/__local_social_smoke',url)
 await page.route(u.href,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/encounters.css"><link rel="stylesheet" href="/css/iphone-hud.css"><body class="hudPC '+(mobile?'hudTouch':'')+'"><main tabindex="-1">Island fixture</main></body>'}))
 // Stub only the Spirit display hook; no real balance or NPC request is mutated.
 await page.route('**/js/characters/spirit/ai.js*',r=>r.fulfill({contentType:'text/javascript',body:'export function focusSpirit(id){window.spiritFocus=id}'}))
 try{
  await page.goto(u.href)
  await page.evaluate(async mobile=>{
   window.$=s=>document.querySelector(s);window.visiting=false;window.draft=false;window.interiorActive=()=>false;window.islandLocale={lang:'en'}
   window.islandWallet={canSend:()=>false,chat:false};window.notice=()=>{}
   const {LocalSocialUI}=await import('/js/characters/crowd/local-social.js')
   const {NpcDialog}=await import('/js/characters/crowd/npc-dialog.js')
   Object.assign(window,{mobileHUD:mobile,identity:{current:()=>({record:{membership_id:'test-member'}})},
    camera:{pos:[0,0],scale:1},nightCamera:{phoneSettings:{enabled:true,hideHud:false},locked:false,limit:x=>x,setLevel(){}},
    invalidate(){},islandMoney:{units:Number,balance:String,walletBalance:String}})
   window.priceRequests=[]
   window.islandData={wallet:async(task,member,fields)=>{
    window.priceRequests.push({task,member,fields})
    return {mode:'charge',session:fields.p_session,request:fields.p_request,maximum:1,total:2,pct:50,fund:'government'}
   }}
   const packets=window.localPackets=[]
   const link={seq:0,online:true,active:true,outdoors:true,ws:{readyState:1},chatPayments:false,
    packet(op,b,seq){return {op,...b,seq}},send(op,b){packets.push({op,...b});return ++this.seq}}
   const view={actor:{id:'me'},player:{},roster:new Map([['peer',{displayName:'Peer'}],['arthur',{id:'arthur',npcId:'NPC_001',displayName:'Arthur',occupation:'Captain',appearanceId:'fixture'}]]),engine:{},chat:{},link,portraitURL:()=>'',npcOffers:{NPC_001:{allowed:true,billing:'FREE'}}}
   const owner=view.encounters={view,link,enabled:true,contacts:new Map(),clouds:{cfg:{enabled:true,public:true,mode:'public',distance:20}},get chatting(){return this.current?.phase==='chat'},halt(){}}
   const ui=new LocalSocialUI(view);view.localSocial=ui;window.localUI=ui
   ui.configure({enabled:true,aiEnabled:true})
   window.openPair=()=>{
    const f={meeting:'meeting-1',name:'Peer',target:'peer',model:'fixture'}
    owner.current={...f,phase:'chat'};ui.sync()
    owner.chat=ui.startPair(owner.current);ui.sync()
   }
   window.closePair=()=>{const chat=owner.chat;owner.current=null;owner.chat=null;ui.endPair(chat);ui.sync()}
   view.chat=new NpcDialog(view)
   window.openNpc=(session='npc-session')=>{
    view.chat.receive({phase:'APPROACHING',session,target:'arthur'})
    view.chat.receive({phase:'CONVERSATION_ACTIVE',session,greeting:'Welcome aboard'})
   }
   window.closeNpc=()=>view.chat.receive({phase:'IDLE',session:view.chat.session})
  },mobile)
  if(mobile)await page.locator('#localSocial>button').tap()
  else await page.keyboard.press('Enter')
  const input=page.getByRole('textbox',{name:'Message',exact:true})
  await input.waitFor({state:'visible'})
  assert.equal(await page.locator('.ghChat').count(),1)
  assert.equal(await page.locator('.ghChat').getAttribute('data-channel'),'nearby')
  await input.fill('Hello Arthur')
  assert.equal(await page.getByRole('checkbox').isChecked(),false)
  if(mobile)await page.getByRole('button',{name:'Send ↑',exact:true}).tap();else await input.press('Enter')
  await page.waitForFunction(()=>window.localPackets.length===1)
  assert.deepEqual(await page.evaluate(()=>window.localPackets.at(-1)),{op:'localChat',text:'Hello Arthur',language:'en',ai:false})
  await page.evaluate(()=>window.localUI.receive({code:'sent',seq:1}))
  assert.equal(await input.inputValue(),'')
  await page.evaluate(()=>{
   window.localUI.hear({visibility:'public',speaker:'arthur',text:'Good day!',messageId:'a1'})
   window.localUI.hear({visibility:'private',speaker:'peer',text:'Do not leak',messageId:'p1'})
  })
  assert.match(await page.locator('.ghLines').innerText(),/Good day!/)
  assert.doesNotMatch(await page.locator('.ghLines').innerText(),/Do not leak/)
  const fit=async()=>{
   for(const selector of ['.ghChat','.ghComposer textarea','.ghComposer .ghPrimary']){
    const r=await page.locator(selector).boundingBox()
    assert(r&&r.width>0&&r.x>=0&&r.y>=0&&r.x+r.width<=viewport.width+1&&r.y+r.height<=viewport.height+1,selector+' outside viewport')
   }
  }
  await fit()
  await page.screenshot({path:path.join(shots,(mobile?'iphone':'desktop')+'-social-'+viewport.width+'.png')})
  // Entering a private meeting must retain the very same DOM and public log.
  await page.evaluate(()=>{window.chatElements=[document.querySelector('.ghChat'),document.querySelector('.ghComposer textarea'),document.querySelector('.ghLines')]})
  await input.fill('Unsent public draft')
  await page.evaluate(()=>window.openPair())
  assert.equal(await page.locator('.ghChat').count(),1)
  assert.equal(await page.locator('.ghChat').getAttribute('data-channel'),'pair')
  assert.equal(await input.inputValue(),'')
  assert.equal(await page.locator('.talkMode select').inputValue(),'private')
  assert.equal(await page.locator('#localSocial').isVisible(),false)
  const sameElements=()=>page.evaluate(()=>window.chatElements.every((el,i)=>el===document.querySelector(['.ghChat','.ghComposer textarea','.ghLines'][i])))
  assert.equal(await sameElements(),true)
  assert.match(await page.locator('.ghLines').innerText(),/Hello Arthur/)
  assert.match(await page.locator('.ghLines').innerText(),/Good day!/)
  await page.evaluate(()=>window.localUI.hear({visibility:'public',speaker:'arthur',text:'Nearby during meeting',messageId:'a2'}))
  assert.match(await page.locator('.ghLines').innerText(),/Nearby during meeting/)
  if(!mobile){
   await page.locator('.ghChat .ghClose').click()
   await page.locator('main').focus()
   await page.keyboard.press('Enter')
   await input.waitFor({state:'visible'})
   assert.equal(await input.evaluate(e=>document.activeElement===e),true)
  }
  await input.fill('Private note')
  if(mobile)await page.getByRole('button',{name:'Send ↑',exact:true}).tap();else await input.press('Enter')
  await page.waitForFunction(()=>window.localPackets.length===2)
  assert.deepEqual(await page.evaluate(()=>window.localPackets.at(-1)),{op:'say',meeting:'meeting-1',mid:1,text:'Private note',visibility:'private'})
  await page.evaluate(()=>{
   const c=window.localUI.view.encounters.chat
   c.message({meeting:'meeting-1',speaker:'me',text:'Private note',name:'Me',visibility:'private',messageId:'private-1',mid:1})
  })
  await fit()
  await page.screenshot({path:path.join(shots,(mobile?'iphone':'desktop')+'-private-'+viewport.width+'.png')})
  assert.match(await page.locator('.ghLines').innerText(),/Private note/)
  await input.fill('Do not make this public')
  await page.locator('.talkMode select').selectOption('public')
  assert.equal(await input.inputValue(),'')
  await input.fill('Public in meeting')
  if(mobile)await page.getByRole('button',{name:'Send ↑',exact:true}).tap();else await input.press('Enter')
  await page.waitForFunction(()=>window.localPackets.length===3)
  assert.deepEqual(await page.evaluate(()=>window.localPackets.at(-1)),{op:'say',meeting:'meeting-1',mid:2,text:'Public in meeting',visibility:'public'})
  await page.evaluate(()=>{
   const c=window.localUI.view.encounters.chat
   c.message({meeting:'meeting-1',speaker:'me',name:'Me',text:'Public in meeting',visibility:'public',messageId:'public-1',mid:2})
   c.message({meeting:'meeting-1',speaker:'peer',name:'Peer',text:'Public peer reply',visibility:'public',messageId:'public-2',mid:3})
   window.localUI.hear({visibility:'public',speaker:'peer',participant:true,text:'Public peer reply',messageId:'cloud-p2'})
  })
  assert.equal(await page.locator('.ghLines .ghLine').filter({hasText:'Public peer reply'}).count(),1)
  await page.locator('.talkMode select').selectOption('private')
  await input.fill('Unsent private draft')
  await page.evaluate(()=>window.closePair())
  assert.equal(await page.locator('.ghChat').count(),1)
  assert.equal(await page.locator('.ghChat').getAttribute('data-channel'),'nearby')
  assert.equal(await input.inputValue(),'')
  assert.equal(await sameElements(),true)
  assert.match(await page.locator('.ghLines').innerText(),/Hello Arthur/)
  assert.match(await page.locator('.ghLines').innerText(),/Public in meeting/)
  assert.match(await page.locator('.ghLines').innerText(),/Nearby during meeting/)
  assert.doesNotMatch(await page.locator('.ghLines').innerText(),/Private note|Unsent private draft|Unsent public draft/)
  assert.equal(await page.evaluate(()=>window.localPackets.length),3)
  // NPC uses the identical panel, composer and public log, but the original NPC transport.
  await input.fill('Unsent nearby text')
  await page.evaluate(()=>window.openNpc())
  assert.equal(await sameElements(),true)
  assert.equal(await page.locator('.ghChat').count(),1)
  assert.equal(await page.locator('.npc-dialog').count(),0)
  assert.equal(await page.locator('.ghChat').getAttribute('data-channel'),'npc')
  assert.equal(await input.inputValue(),'')
  assert.equal(await page.evaluate(()=>window.spiritFocus),'NPC_001')
  assert.match(await page.locator('.ghLines').innerText(),/Hello Arthur/)
  assert.match(await page.locator('.ghLines').innerText(),/Welcome aboard/)
  await fit()
  await input.fill('Private NPC question')
  if(mobile)await page.getByRole('button',{name:'Send ↑',exact:true}).tap();else await input.press('Enter')
  await page.waitForFunction(()=>window.localPackets.length===4)
  const npcPacket=await page.evaluate(()=>window.localPackets.at(-1))
  assert.equal(npcPacket.op,'npcTalk');assert.equal(npcPacket.task,'say');assert.equal(npcPacket.session,'npc-session');assert.equal(npcPacket.text,'Private NPC question')
  assert.equal(await page.evaluate(()=>window.priceRequests.length),0)
  await page.evaluate(({session,request})=>{
   const n=window.localUI.view.chat
   n.receive({event:'delta',session,request,delta:'NPC private response'})
   n.receive({event:'done',session,request})
  },npcPacket)
  assert.match(await page.locator('.ghLines').innerText(),/NPC private response/)
  await page.evaluate(()=>window.localUI.view.chat.receive({event:'restore',session:'npc-session',target:'arthur',phase:'CONVERSATION_ACTIVE',history:[{side:'npc',text:'Restored NPC reply'}]}))
  assert.match(await page.locator('.ghLines').innerText(),/Restored NPC reply/)
  assert.match(await page.locator('.ghLines').innerText(),/Hello Arthur/)
  await page.screenshot({path:path.join(shots,(mobile?'iphone':'desktop')+'-npc-'+viewport.width+'.png')})
  // Paid consent uses the existing quote + acceptance path, not localChat.
  await page.evaluate(()=>{window.localUI.view.npcOffers.NPC_001={allowed:true,billing:'PAID',paid:0,available:10};window.confirm=()=>false})
  await input.fill('Paid question')
  if(mobile)await page.getByRole('button',{name:'Send ↑',exact:true}).tap();else await input.press('Enter')
  await page.waitForFunction(()=>window.priceRequests.length===1&&!window.localUI.view.chat.quoting)
  assert.equal(await page.evaluate(()=>window.localPackets.length),4)
  assert.equal(await input.inputValue(),'Paid question')
  await page.evaluate(()=>{window.confirm=()=>true})
  if(mobile)await page.getByRole('button',{name:'Send ↑',exact:true}).tap();else await input.press('Enter')
  await page.waitForFunction(()=>window.localPackets.length===5)
  assert.equal(await page.evaluate(()=>window.priceRequests.length),3)
  assert.equal(await page.evaluate(()=>window.priceRequests.at(-1).fields.p_accept.mode),'charge')
  const paidPacket=await page.evaluate(()=>window.localPackets.at(-1))
  assert.equal(paidPacket.op,'npcTalk');assert.equal(paidPacket.task,'say')
  await page.getByRole('button',{name:'Cancel reply'}).click()
  assert.equal(await page.evaluate(()=>window.localPackets.at(-1).task),'cancel')
  await page.evaluate(({session,request})=>window.localUI.view.chat.receive({event:'failure',session,request,message:'Retry allowed',retryable:true}),paidPacket)
  assert.equal(await page.getByRole('button',{name:'Retry',exact:true}).isVisible(),true)
  await input.fill('Unsent NPC draft')
  await page.evaluate(()=>window.closeNpc())
  assert.equal(await sameElements(),true)
  assert.equal(await page.locator('.ghChat').getAttribute('data-channel'),'nearby')
  assert.equal(await input.inputValue(),'')
  assert.equal(await page.evaluate(()=>window.spiritFocus),null)
  assert.match(await page.locator('.ghLines').innerText(),/Hello Arthur/)
  assert.doesNotMatch(await page.locator('.ghLines').innerText(),/Restored NPC reply|NPC private response|Private NPC question|Paid question|Unsent NPC draft/)
  await fit()
  await page.getByRole('button',{name:'Close nearby chat'}).click()
  assert.equal(await input.isVisible(),false)
  await page.evaluate(()=>window.localUI.configure({enabled:false,aiEnabled:false}))
  assert.equal(await page.locator('#localSocial').isVisible(),false)
  console.log('PASS Unified chat '+viewport.width+'x'+viewport.height+' · same panel/input/log, nearby, resident and NPC routing, Spirit focus, paid consent, private drafts')
 }finally{await ctx.close()}
}

;(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});try{await test(browser,false,{width:1440,height:900});await test(browser,true,{width:390,height:844});await test(browser,true,{width:320,height:568});await test(browser,true,{width:667,height:375});await xpFixture(browser,false,{width:1440,height:900});await xpFixture(browser,true,{width:390,height:844});await xpFixture(browser,true,{width:320,height:568});await xpFixture(browser,true,{width:667,height:375});await localSocialFixture(browser,false,{width:1440,height:900});await localSocialFixture(browser,true,{width:390,height:844});await localSocialFixture(browser,true,{width:320,height:568});await localSocialFixture(browser,true,{width:667,height:375})}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1})



