// Run with PLAYWRIGHT_CORE pointing at the installed playwright-core package.
// All HTTP requests are intercepted. Never use real identities or payments.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const root=path.resolve(__dirname,'../..',process.argv.includes('--pages')?'_site':'.')
const zoomOnly=process.argv.includes('--zoom-only')
async function loadGame(browser,context,query,socket=ws=>ws.close()){
  const page=context?await context.newPage():await browser.newPage({viewport:{width:1920,height:1080},serviceWorkers:'block'})
  const errors=[]
  page.setDefaultTimeout(4500)
  page.on('pageerror',e=>{console.error(e.message,e.stack?.split('\n')[1]);errors.push(e.message)})
  await page.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(u.origin!=='http://localhost:18983'||u.pathname.includes('/audio/'))return route.abort()
   const file=path.resolve(root,'.'+decodeURIComponent(u.pathname))
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort()
   return route.fulfill({path:file})
  })
  await page.routeWebSocket('**/*',socket)
  await page.goto('http://localhost:18983/index.html?'+query)
  await page.waitForFunction(()=>document.body.dataset.hudMode)
  return {page,errors}
}
async function makePage(browser,context,resident=zoomOnly){
  const {page,errors}=await loadGame(browser,context,'mode=supabase')
  await page.evaluate(async zoomOnly=>{
   const now=Date.now(),startMs=Math.floor(now/60000)*60000-3600000,endMs=startMs+180*60000
   const light={phase:'DAY',version:1,startMs,endMs,next:[],windowId:[1,startMs,endMs].join('/')}
   islandClock.sync(now,0,{islandId:'test',revision:5,light,realAnchorAt:now,gameAnchorMs:28800000,
    realHoursPerGameDay:6,paused:false,lightingMode:'MANUAL',lightingOverride:'moon',
    starts:[300,420,1020,1200],transitionDuration:1})
   document.querySelector('#busy').hidden=true
   globalThis.sent=[]
   globalThis.funds='1.23456789'
   globalThis.receipts=new Map()
   islandData.wallet=async(name,member,fields={})=>{
    if(name==='wallet_history')return {member,items:[{time:'2026-12-24T00:00Z',kind:'wall',amount:'0.01000000',incoming:true,status:'posted'}]}
    if(name==='wallet_send'){
     sent.push(fields)
     receipts.set(fields.p_request,'sent')
     funds=islandWallet.decimal(islandWallet.parse(funds)-islandWallet.parse(fields.p_amount))
     throw Error('lost response')
    }
    return {member,balance:funds,booked:funds,held:'0.00000000',chatMax:'1.23456789',chat:true,enabled:true,status:receipts.get(fields.p_resolve)}
   }
   identity.current=()=>({phase:'ready',record:{membership_id:'a',user_id:'a',display_name:'Hạ Vy'}})
   const {createPortrait}=await import('./js/characters/owner/portrait.js')
   const portrait=createPortrait(()=>{},null,null,'RES_F001')
   if(zoomOnly){
    const {ResidentHUD}=await import('./js/characters/spirit/resident-hud.js')
    const db=islandData.client,rpc=db.rpc.bind(db),channel=db.channel.bind(db),remove=db.removeChannel.bind(db)
    const ai=globalThis.aiTest={reads:0,channels:0,revision:1,pct:83.5,id:'a'}
    db.rpc=(name,...args)=>name==='character_xp01'?{abortSignal:async()=>({data:{
     island:'test',member:'a',level:3,maxLevel:100,total:305,xp:85,next:100,revision:1,color:'#55b58f',badgeColor:'#e4ba70'
    }})}:name!=='spirit_ai_snapshot'?rpc(name,...args):{abortSignal:async()=>{
     ai.reads++
     return {data:{revision:ai.revision,visual:{refill:true,...ai.visual},npcs:ai.npcs??{},inbox:ai.inbox,sale:ai.sale,
      personal:{id:ai.id,pct:ai.pct,available:ai.available,capacity:'10000',held:'0',status:ai.pct==null?'Not Configured':ai.pct===0?'Exhausted':'Active',...ai.multi}}}
    }}
    db.channel=(name,...args)=>name.startsWith('xp-')?{mocked:true,on(){return this},subscribe(){return this}}:
     !name.startsWith('ai-spirit-')?channel(name,...args):{
     mocked:true,on(_,__,fn){ai.change=fn;return this},subscribe(fn){ai.channels++;fn('SUBSCRIBED')}
    }
    db.removeChannel=c=>c.mocked?Promise.resolve():remove(c)
    const hud=ResidentHUD(portrait.group,{life:new AbortController(),role:'resident',member:'a'},()=>{})
    hud.sync({instanceId:'aa',displayName:'Hạ Vy'},true)
    const visual={hudEnabled:true,scale:1,positionX:0,positionY:0,barHeight:10,barRadius:6,fontSize:12,
     reservoirWidth:40,reservoirHeight:110,gap:24,showPercentage:true}
    hud.spirit({instance:'aa',snapshot:{energy:85,band:{color:'#3b9963'},houses:[],
     config:{visual,energy:{maximum:100},reservoir:{enabled:true,asset:'glass'}}}})
    islandData.mail=async()=>({letters:[],unread:0})
    islandMailbox.sync()
    residentPanel.bind()
    community.bind()
    islandData.community=async()=>({items:[]})
   }else islandWallet.mount(portrait.group)
   islandWallet.sync('a')
   const {Encounters}=await import('./js/characters/crowd/meet.js')
   const link={social:true,online:true,active:true,seat:'seat',ws:{readyState:1},seq:0,chatPayments:true,
    packet:(op,fields)=>({op,...fields}),send(op,fields){
     sent.push({op,...fields})
     return ++this.seq
    },intent:{clear(){}},outdoors:true}
   const actor={id:'a',position:[1,0],displayName:'A',instanceId:'aa',appearanceId:'RES_F001',height:1.75,visualScale:1}
   const target={id:'b',position:[3,0],displayName:'Hủy',instanceId:'bb',appearanceId:'RES_M001'}
   const v=globalThis.testView={link,portrait,actor,player:actor,engine:{entities:[actor,target]},
    camera:{free(){},releaseFollow(){}},roster:new Map([['a',actor],['b',target]]),renderControls(){},
    cursor:()=>'move',canCommand:()=>true,canRun:t=>t!==actor,runTo:(t,g)=>sent.push({t:t?.id,g}),portraitURL:()=>null,
    actions:{available:()=>true,list:()=>Array.from({length:9},(_,i)=>({displayName:'CAR '+i,actionKey:i}))}}
   npcSystem={control:v}
   v.encounters=new Encounters(v)
   v.encounters.contacts.set('b',{ticket:'123',state:'free'})
   globalThis.openChat=()=>v.encounters.receive({seat:'seat',event:'meeting',meeting:'m',phase:'chat',
    target:'b',ticket:'123',name:'Hủy',model:'RES_M001',side:'sender'})
  },resident)
  await page.waitForFunction(()=>document.querySelector('#walletBalance')?.textContent==='$001.23')
  assert.equal(await page.evaluate(()=>islandWallet.balance),123456789n)
  const wallet=page.locator('#walletBalance')
  assert.equal(await wallet.innerText(),'$001.23')
  const geometry=await wallet.evaluate(button=>{
   const bounds=()=>[button,button.parentElement].map(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return [x,y,width,height]
   })
   const actual=bounds(),amount=button.firstElementChild
   button.textContent='$1.23456789'
   const original=bounds()
   button.replaceChildren(amount)
   return {actual,original}
  })
  assert.deepEqual(geometry.actual,geometry.original)
  return {page,errors}
}
async function verifyPeers(browser){
  const [a,b]=await Promise.all([makePage(browser),makePage(browser)])
  await a.page.evaluate(()=>openChat())
  await b.page.evaluate(async()=>{
    islandLocale.select('en')
    islandWallet.sync('b')
    identity.current=()=>({phase:'ready',record:{membership_id:'b',user_id:'b'}})
    const v=testView
    v.player=v.actor=v.roster.get('b')
    v.actor.height=1.75; v.actor.visualScale=1
    v.encounters.contacts=new Map([['a',{ticket:'321',state:'chat'}]])
    v.encounters.receive({seat:'seat',event:'meeting',meeting:'m',phase:'chat',target:'a',ticket:'321',name:'A',model:'RES_F001',side:'receiver'})
    await islandWallet.refresh()
  })
  const transfer=async(from,to,amount,expectedDebit,expectedCredit)=>{
   const p=from.page
   const walletText=page=>page.locator('#walletBalance').innerText()
   console.log(await p.locator('.sendMoney').innerText(),amount)
   await p.locator('.sendMoney').click()
   const amountBox=p.locator('.moneyPanel input')
   await amountBox.fill(amount)
   await amountBox.press('Enter')
   assert.equal(await p.evaluate(()=>sent.length),0)
   await p.locator('.moneyPanel .ghPrimary').dblclick()
   await p.waitForFunction(()=>sent.length===1)
   const packet=await p.evaluate(()=>sent[0])
   assert.equal(packet.op,'payment')
   assert.equal(packet.amount,'0.25000000')
   assert.ok(!('target' in packet))
   await p.evaluate(f=>{
    receipts.set(f.request,'sent')
    funds=islandWallet.decimal(islandWallet.parse(funds)-islandWallet.parse(f.amount))
    testView.encounters.receive({...f,seat:'seat',event:'payment',status:'sent'})
   },packet)
   await to.page.evaluate(f=>{
    funds=islandWallet.decimal(islandWallet.parse(funds)+islandWallet.parse(f.amount))
    testView.encounters.receive({seat:'seat',event:'credit',meeting:f.meeting,amount:f.amount})
   },packet)
   await p.waitForFunction(()=>!islandWallet.pending)
   assert.equal(await walletText(p),expectedDebit)
   assert.equal(await walletText(to.page),expectedCredit)
   assert.equal(await p.locator('.ghLine').count(),0)
   assert.equal(await to.page.locator('.ghLine').count(),0)
  }
  await transfer(a,b,'0,25','$000.98','$001.48')
  await transfer(b,a,'0.25','$001.23','$001.23')
  await a.page.locator('.sendMoney').click()
  await a.page.locator('.moneyPanel input').fill('0.01')
  await a.page.evaluate(()=>testView.encounters.reset())
  assert.equal(await a.page.locator('.moneyPanel').count(),0)
  assert.equal(await a.page.evaluate(()=>sent.length),1)
  assert.deepEqual([...a.errors,...b.errors],[])
  console.log('PASS two isolated Chrome sessions, VI/EN, both directions, no public messages, no duplicate, draft discarded on exit')
}
async function verifyTabs(browser){
  const context=await browser.newContext({viewport:{width:1920,height:1080},serviceWorkers:'block'})
  const [a,b]=await Promise.all([makePage(browser,context),makePage(browser,context)])
  const both=fn=>Promise.all([a.page,b.page].map(page=>page.evaluate(fn)))
  await both(async()=>{
   funds='0.01000000'
   await islandWallet.refresh()
   openChat()
   document.querySelector('.sendMoney').click()
   const field=document.querySelector('.moneyPanel input')
   field.value='0.01'
   field.dispatchEvent(new Event('input'))
  })
  await both(()=>document.querySelector('.moneyPanel .ghPrimary').click())
  await both(async()=>{await navigator.locks.request('diary.wallet.v1.a',()=>true)})
  const events=await both(()=>sent)
  const sent=events.flat()
  assert.equal(sent.length,1)
  assert.equal(sent[0].amount,'0.01000000')
  const tab=events[0].length?b.page:a.page,request=sent[0].request
  await Promise.all([a.page,b.page].map(page=>page.evaluate(request=>{
   funds='0.00000000'
   receipts.set(request,'sent')
  },request)))
  await tab.waitForFunction(()=>islandWallet.pending)
  await tab.evaluate(request=>islandWallet.receive({event:'payment',request,status:'sent'}),request)
  await Promise.all([a.page,b.page].map(page=>page.waitForFunction(()=>!islandWallet.pending&&islandWallet.balance===0n)))
  assert.equal(await (events[0].length?a.page:b.page).locator('.moneyPanel').count(),0)
  assert.deepEqual([...a.errors,...b.errors],[])
  console.log('PASS two tabs, one cent, one send, other tab resolves first and both synchronize')
}
async function zoomBounds(page){
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const rail=page.locator('#mapZoom')
  assert.equal(await rail.count(),1)
  assert.equal(await rail.locator('[data-zoom-level]').count(),4)
  assert.doesNotMatch(await rail.innerText(),/%/)
  // GAME_ONLY retains layout, even though Playwright considers the rail hidden.
  const bounds=locator=>locator.evaluate(el=>{
   const {x,y,width,height}=el.getBoundingClientRect()
   return {x,y,width,height}
  })
  const box=await bounds(rail)
  const bottom=await page.evaluate(()=>Math.max(...Array.from(document.querySelectorAll('#aiSpirit,#aiSpirit .aiBottle span,#aiSpirit .aiBottle b'),e=>e.getBoundingClientRect().bottom)))
  const top=Math.max(page.viewportSize().height/2-108,Math.ceil(bottom+12))
  assert.deepEqual(box,{x:20,y:top,width:36,height:216})
  if(await page.evaluate(()=>document.body.dataset.hudMode==='GAME_ONLY')){
   await Promise.all([rail,page.locator('#aiSpirit')].map(el=>el.waitFor({state:'hidden'})))
   return box
  }
  for(const selector of ['#captainControl','#walletCluster','.spiritTrack','#residentMailbox','.spiritHome','#aiSpirit']){
   const rect=await bounds(page.locator(selector))
   assert.ok(rect.y+rect.height<box.y||rect.y>box.y+box.height||rect.x>box.x+box.width,
    selector+' overlaps zoom at '+page.viewportSize().height+'px')
  }
  return box
}
// UI-ZOOM-01: exercise actual panels without sending a message or opening a live session.
async function verifyZoom(page){
  const rail=page.locator('#mapZoom'),box=await zoomBounds(page)
  const meter=page.locator('#aiSpirit')
  await meter.waitFor()
  const anchor=await meter.boundingBox()
  const mail=await page.locator('#residentMailbox').boundingBox()
  assert.equal(anchor.x,box.x)
  assert.ok(anchor.y>=mail.y+mail.height&&anchor.y+anchor.height+48<=box.y,JSON.stringify({anchor,mail,box}))
  assert.equal(await meter.locator('[data-vessel=personal] b').textContent(),'83.5%')
  assert.ok(await meter.locator('[data-vessel=personal] b').isHidden())
  assert.equal(await meter.locator('[data-vessel=personal]').getAttribute('aria-haspopup'),'dialog')
  if(process.env.SPIRIT_UI_SHOT&&page.viewportSize().width===1920){
   await page.waitForTimeout(750)
   await page.screenshot({path:process.env.SPIRIT_UI_SHOT,clip:{x:0,y:0,width:500,height:680}})
  }
  const fixed=async selector=>{
   if(selector)await page.locator(selector).waitFor()
   assert.deepEqual(await rail.boundingBox(),box,selector)
   assert.deepEqual(await meter.boundingBox(),anchor,selector)
   assert.equal(await meter.locator('.aiBottle:visible').count(),1)
   assert.equal(await page.locator('.aiMini').count(),0)
   assert.equal(await page.evaluate(()=>aiTest.channels),1)
  }
  await page.locator('#walletBalance').click()
  await fixed('#walletInfo:not([inert])')
  const wallet=await page.locator('#walletInfo').boundingBox()
  assert.ok(wallet.x>box.x+box.width)
  await page.keyboard.press('Escape')
  await fixed()
  await page.evaluate(()=>openChat())
  await fixed('.ghChat:not(.ghMini)')
  await page.locator('.ghChat .ghClose').click()
  await fixed('.ghChat.ghMini')
  await page.evaluate(()=>testView.encounters.reset())
  await fixed()
  await page.evaluate(async()=>{
   const {NpcDialog}=await import('./js/characters/crowd/npc-dialog.js')
   testView.chat=new NpcDialog(testView)
   testView.chat.show(testView.roster.get('b'))
  })
  await fixed('.npc-dialog')
  await page.evaluate(()=>residentPanel.show({remote:{id:'home',name:'Home'},
   parcel:{ownerId:'shared',parcelId:'p1',size:'S',directionIndex:0},residence:{modelId:'S01'}},'wall'))
  await fixed('#resident[data-state=open]')
  await page.evaluate(()=>testView.chat.reset())
  await fixed()
  await page.evaluate(()=>residentPanel.close())
  await page.locator('#resident').waitFor({state:'hidden'})
  await fixed()
  await page.locator('#residentMailbox').click()
  await fixed('#residentMailDialog[open]')
  await page.locator('.mailClose').click()
  await fixed()
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const {page,errors}=await makePage(browser)
  for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
   await page.setViewportSize({width,height})
   const rect=await page.evaluate(()=>Object.fromEntries(['#brand','#mpBar','#gameClock','.languagePicker','#walletBalance','#walletCluster','#captainControl','#mapZoom','#zoom'].map(k=>[k,document.querySelector(k).getBoundingClientRect().toJSON()])))
   console.log(width,Object.values(rect).map(r=>[r.x,r.y,r.width,r.height].map(Math.round).join(',')).join(' '))
   const mid=r=>r.top+r.height/2
   assert.equal(width-rect['#mpBar'].right,24)
   assert.ok(rect['#mpBar'].bottom<rect['#mapZoom'].top)
   assert.ok(rect['#brand'].bottom<rect['#gameClock'].top)
   assert.equal(rect['#gameClock'].left+rect['#gameClock'].width/2,width/2)
   assert.equal(rect['.languagePicker'].left-rect['#brand'].right,8)
   assert.equal(mid(rect['.languagePicker']),mid(rect['#brand']))
   assert.equal(rect['#mapZoom'].left,20)
   assert.equal(mid(rect['#mapZoom']),height/2)
   assert.equal(rect['#captainControl'].left,24)
   assert.equal(rect['#captainControl'].top,20)
   assert.equal(await page.locator('#walletName').textContent(),'Hạ Vy')
   assert.equal(rect['#gameClock'].width,364)
   assert.equal(await page.locator('#time').count(),0)
   assert.equal(mid(rect['#walletCluster']),mid(rect['#captainControl']))
   assert.ok(rect['#walletBalance'].left>rect['#captainControl'].right)
   assert.ok(rect['#captainControl'].bottom<rect['#mapZoom'].top)
   if(zoomOnly)await verifyZoom(page)
  }
  if(zoomOnly){
   for(const [width,height] of [[1920,968],[1536,864],[1280,720],[694,546]]){
    await page.setViewportSize({width,height})
    await zoomBounds(page)
   }
   assert.deepEqual(errors,[])
   return console.log('PASS UI-ZOOM-01: fixed left rail, wallet, Chat, Wall, NPC, Mail')
  }
  const click=q=>page.locator(q).click()
  await click('#walletBalance')
  assert.deepEqual(await page.locator('.walletInfo dd').allTextContents(),['$001.23','$000.00','$001.23'])
  assert.match(await page.locator('#walletBalance').getAttribute('aria-label'),/\$001\.23$/)
  assert.match(await page.locator('.walletInfo').innerText(),/không thể rút/)
  assert.match(await page.locator('.walletInfo li').innerText(),/\+\$0\.01/)
  await click('#hudIdentity [data-language=en]')
  assert.equal(await page.locator('#walletBalance').getAttribute('aria-expanded'),'false')
  await click('#walletBalance')
  assert.match(await page.locator('.walletInfo').innerText(),/Transaction history/)
  assert.match(await page.locator('.walletInfo li').innerText(),/\+\$0\.01/)
  await page.evaluate(()=>islandLocale.select('vi'))
  await click('.walletClose')
  const at=await page.evaluate(()=>{mapMenu.open([680,520],{kind:'ground'});return worldAt([680,520])})
  for(const n of [1,2]){
   assert.equal(await page.locator('[data-slot]').count(),8)
   assert.equal(await page.locator('[data-slot="0"]').isDisabled(),true)
   assert.equal(await page.locator('[data-slot="4"]').isEnabled(),true)
   if(n===1)await click('.miPages button:last-child')
  }
  // The current wheel has three dynamic slots per page for the nine fixture actions.
  assert.equal(await page.locator('.miPages span').innerText(),'2/3')
  assert.equal(await page.locator('.miVacant').count(),0)
  await click('[data-slot="4"]')
  assert.deepEqual(await page.evaluate(()=>sent.pop().g),at)
  await page.evaluate(()=>mapMenu.open([650,600],{kind:'character',actor:testView.roster.get('b')}))
  assert.equal(await page.locator('[data-slot="0"]').getAttribute('aria-label'),'Xin chào')
  await click('[data-slot="4"]')
  assert.equal(await page.evaluate(()=>sent.pop().t),'b')
  await page.evaluate(()=>openChat())
  await page.locator('.ghComposer textarea').fill('Xin chào')
  await click('.sendMoney')
  const field=page.locator('.moneyPanel input'),confirm=page.locator('.moneyPanel .ghPrimary')
  for(const n of ['','-1','0.00999999','1.23456790','0.250000001','0,2.5','1 000']){
   await field.fill(n)
   assert.ok(await confirm.isDisabled(),n)
  }
  for(const n of ['0.01','1.23456789','0.25','0,25']){
   await field.fill(n)
   assert.ok(await confirm.isEnabled(),n)
  }
  await field.press('Enter')
  await page.locator('.languagePicker [data-language=en]').press('Enter')
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  assert.equal(await confirm.innerText(),'Confirm sending $0.25')
  assert.match(await page.locator('.moneyPanel').innerText(),/Available balance\s+\$001\.23/)
  assert.match(await page.locator('.moneyPanel').innerText(),/Remaining balance\s+\$000\.98/)
  assert.equal(await page.locator('.ghInfo strong').innerText(),'Hủy')
  assert.equal(await field.inputValue(),'0,25')
  await field.press('Escape')
  assert.equal(await page.locator('.ghComposer textarea').inputValue(),'Xin chào')
  await click('.sendMoney')
  await field.fill('0.01')
  await click('.moneyPanel button:not(.ghPrimary)')
  assert.equal(await page.evaluate(()=>sent.length),0)
  await click('.sendMoney')
  await field.fill('0.25')
  await confirm.dblclick()
  await page.waitForFunction(()=>sent.length===1)
  const sent=await page.evaluate(()=>globalThis.sent)
  assert.equal(sent.length,1)
  assert.equal(sent[0].amount,'0.25000000')
  assert.deepEqual(Object.keys(sent[0]).sort(),['amount','meeting','op','request'])
  await page.evaluate(()=>{
   const {request}=sent[0]
   receipts.set(request,'sent');funds='0.98456789'
   testView.encounters.receive({seat:'seat',event:'payment',request,status:'sent'})
  })
  await page.waitForFunction(()=>document.querySelector('#walletBalance').textContent==='$000.98')
  assert.equal(await page.evaluate(()=>islandWallet.balance),98456789n)
  await page.locator('.ghComposer textarea').press('Enter')
  assert.equal(await page.evaluate(()=>sent.at(-1).op),'say')
  await page.evaluate(()=>{
   testView.encounters.reset()
   residentPanel.bind()
   community.bind()
   islandData.community=async()=>({items:[{id:'post',display_name:'Xin chào',content:'Chạy',comments:0,mine:false,created_at:new Date().toISOString()}]})
   residentPanel.show({remote:{id:'home',name:'Hủy'},parcel:{ownerId:'shared',parcelId:'p1',createdAt:'2026-12-23T12:00:00Z',size:'S',directionIndex:0},residence:{modelId:'S01'}},'wall')
  })
  await page.locator('.wallGift').waitFor()
  assert.equal(await page.locator('.wallGift').getAttribute('title'),'Give $0.01 to Xin chào')
  assert.equal(await page.locator('#stream article>p').innerText(),'Chạy')
  assert.equal(await page.locator('#houseTitle').innerText(),'Hủy')
  assert.match(await page.locator('#address').innerText(),/House no. 001.*Since/)
  await page.evaluate(()=>islandLocale.select('vi'))
  assert.match(await page.locator('#address').innerText(),/Nhà số 001.*Từ/)
  await page.evaluate(()=>islandLocale.select('en'))
  await page.locator('.wallGift').dblclick()
  await page.waitForFunction(()=>document.querySelector('#walletBalance').textContent==='$000.97')
  assert.equal(await page.evaluate(()=>islandWallet.balance),97456789n)
  assert.equal(await page.evaluate(()=>sent.filter(x=>x.p_channel==='wall').length),1)
  assert.equal(await page.evaluate(()=>time),'sun')
  assert.equal(await page.locator('#time button:enabled').count(),0)
  await page.evaluate(async()=>{
   const original=islandData.wallet
   let finish
   islandData.wallet=()=>new Promise(resolve=>{finish=resolve})
   const reading=islandWallet.refresh()
   islandWallet.sync('other')
   finish({member:'a',balance:'9999999999999999.99999999',enabled:true})
   await reading
   islandData.wallet=original
   globalThis.staleBalance=islandWallet.balance
   islandWallet.sync(null)
  })
  assert.equal(await page.evaluate(()=>staleBalance),null)
  assert.equal(await page.locator('#walletBalance').textContent(),'')
  await page.evaluate(async()=>{
   residentPanel.close(true)
   identity.current=()=>({phase:'visitor'})
   identity.bind=()=>{}
   office.bind()
   office.open()
  })
  await page.locator('#officeEmail').fill('test@example.invalid')
  assert.equal(await page.locator('#officeForm .primary').innerText(),'Sign in')
  await click('#register')
  assert.equal(await page.locator('#officeHeading').innerText(),'Create account')
  await click('dialog[open] [data-language=vi]')
  assert.equal(await page.locator('#officeHeading').innerText(),'Tạo tài khoản')
  assert.equal(await page.locator('#officeEmail').inputValue(),'test@example.invalid')
  await click('#officeClose')
  await click('#hudIdentity [data-language=en]')
  await page.evaluate(async()=>{
   const {NpcDialog}=await import('./js/characters/crowd/npc-dialog.js')
   const dialog=new NpcDialog(testView)
   dialog.show(testView.roster.get('b'))
   dialog.session='captain'
   dialog.receive({session:'captain',phase:'CONVERSATION_ACTIVE',greeting:''})
   globalThis.captainDialog=dialog
  })
  const greetingLog=page.locator('.npc-dialog [role=log] p')
  assert.equal(await greetingLog.count(),0)
  assert.ok(await page.locator('.npc-dialog textarea').isEnabled())
  await page.evaluate(()=>{
   for(let i=0;i<2;i++)captainDialog.receive({session:'captain',event:'greeting',greeting:'Ahoy, my friend.'})
  })
  assert.deepEqual(await greetingLog.allTextContents(),['Ahoy, my friend.'])
  assert.equal(await page.locator('.npc-dialog .nt-memory,.npc-dialog .sendMoney').count(),0)
  assert.equal(await page.locator('.npc-dialog textarea').getAttribute('placeholder'),'Write a message…')
  // Use the actual NPC composer. Quote and socket are both fakes.
  await page.evaluate(async()=>{
   const {NpcDialog}=await import('./js/characters/crowd/npc-dialog.js')
   const dialog=new NpcDialog(testView)
   identity.current=()=>({phase:'ready',record:{membership_id:'a'}})
   dialog.show(testView.roster.get('b'))
   dialog.session='mock-session'
   dialog.input.disabled=false
   dialog.input.value='Test message'
   globalThis.actions=[]
   islandData.wallet=async(name,member,params)=>{
    actions.push(params.p_accept?'accept':'quote')
    return {mode:'charge',maximum:'0.01000000',total:'0.02000000',pct:50,session:params.p_session,request:params.p_request,fund:'government'}
   }
   dialog.post=()=>{actions.push('send');return true}
   window.confirm=description=>{actions.push(description);return false}
   await dialog.submit()
   globalThis.aiDraft=dialog.input.value
   window.confirm=()=>true
   await dialog.submit()
   dialog.reset()
  })
  const actions=await page.evaluate(()=>actions)
  assert.deepEqual(await page.evaluate(()=>aiDraft),'Test message')
  assert.match(actions[1],/You pay up to \$0.01000000/)
  assert.deepEqual(actions.slice(2),['quote','accept','send'])
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  assert.deepEqual(errors,[])
  console.log('OK PC, clock, CAR slots, draft, Esc, Cancel, Enter, confirmation, double-click, lost response, language, logout')
  await verifyPeers(browser)
  await verifyTabs(browser)
 }finally{await browser.close()}
}
module.exports={makePage,loadGame}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1})
