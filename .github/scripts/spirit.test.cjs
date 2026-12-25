// SPIRIT-01B–E · Desktop-only isolated room. Use PLAYWRIGHT_CORE and PORT_ATLASES as for PORT-01.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const pages=process.argv.includes('--pages')
const root=path.resolve(__dirname,'../..',pages?'_site':'.')
const origin='http://localhost:18997'
const id='00000000-0000-4000-8000-000000000001'
const shots=process.env.SPIRIT_QA
let turn=0,epoch=Date.parse('2026-12-31T10:00:00+07:00')
function snapshot(phase){
 const startMs=epoch-3600000,endMs=startMs+180*60000
 return {islandId:id,revision:1+turn,serverTime:epoch,realAnchorAt:epoch,gameAnchorMs:36000000,
  realHoursPerGameDay:6,paused:false,lightingMode:'AUTO',lightingOverride:null,transitionDuration:25,
  starts:[300,420,1020,1200],light:{phase,version:1,cycleNumber:128+Math.floor(turn/2),startMs,endMs,next:[],windowId:[1,startMs,endMs].join('/')}}
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']})
 try{
 const p=await browser.newPage({viewport:{width:1920,height:1080},serviceWorkers:'block',reducedMotion:'reduce'})
 const errors=[],requests=[]
 const atlases=process.env.PORT_ATLASES
 assert.ok(atlases,'Set PORT_ATLASES to the local characters directory with the original R2 WebPs')
 require(path.join(root,'data/r2-1f.js'))
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>{console.log(e.message,e.stack?.slice(0,280));errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100))})
 await p.routeWebSocket('**/*',()=>{})
 p.on('request',r=>{if(r.url().includes('/spirit-vessel/'))requests.push(new URL(r.url()).pathname)})
 let phase='DAY'
 await p.route('**/*',r=>{
  const u=new URL(r.request().url()),headers={'access-control-allow-origin':origin,
   'access-control-allow-methods':'GET,POST,HEAD,OPTIONS','access-control-allow-headers':'*'}
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers})
  if(u.origin===origin){
   if(u.pathname.includes('/audio/'))return r.fulfill({status:204})
   if(/^\/assets\/characters\/RES_[FM]001\/(idle|walk|run)\.webp$/.test(u.pathname)){
    const sheet=path.join(atlases,u.pathname.split('/').slice(-2).join('/'))
    const sha=createHash('sha256').update(fs.readFileSync(sheet)).digest('hex')
    assert.ok(diaryMedia1F.entries[u.pathname.slice(1)].object.includes('/'+sha+'/'))
    return r.fulfill({path:sheet})
   }
   const file=path.resolve(root,'.'+decodeURIComponent(u.pathname))
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){errors.push(u.pathname);return r.abort()}
   return r.fulfill({path:file})
  }
  const reply=json=>r.fulfill({headers,json})
  if(u.hostname.endsWith('.supabase.co')){
   if(u.pathname.endsWith('/islands'))return reply({id,name:'Diary Island',slug:'diary-island',map_key:'wilderness',map_version:13,
    world_config:{unit:'m',wild_seed:103729,rotation_step:22.5,rotation_zero:'N',clockwise:true,origin:'parcel.center'}})
   return reply([])
  }
  const cfg=snapshot(phase)
  if(u.pathname==='/presence')return reply({online:0,clock:cfg})
  if(u.pathname==='/clock-config')return reply(cfg)
  if(u.pathname==='/island-timeline')return reply({version:1,available:false,islandId:id,revision:null,events:[],
   serverTime:epoch,firstMs:epoch-86400000,throughMs:epoch+86400000,
   fromMs:+u.searchParams.get('fromMs'),toMs:+u.searchParams.get('toMs'),phases:[cfg.light]})
  errors.push(u.pathname);return r.abort()
 })
 const evaluate=fn=>p.evaluate(fn)
 const settle=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))))
 async function shot(name){
  await settle()
  if(!shots)return
  await p.screenshot({path:path.join(shots,name+'.png')})
  if(/^(Glass|Spirit|Hover|Wallet|English)/.test(name)){
   await p.screenshot({path:path.join(shots,name+'-detail.png'),clip:{x:0,y:0,width:410,height:name==='Wallet'?500:400}})
  }
 }
 try{
 await p.addInitScript(()=>{
  globalThis.paintLog=[]
  const draw=CanvasRenderingContext2D.prototype.drawImage
  CanvasRenderingContext2D.prototype.drawImage=function(...args){
   if(this.canvas.closest('.spiritGlass')&&this.canvas.width===192&&this.canvas.height===640&&args[0].width===384&&args[0].height===1280&&args.length===5)paintLog.push(performance.now())
   return draw.apply(this,args)
  }
 })
 await p.goto(origin+'/index.html?mode=supabase&artSource=local')
 await p.waitForFunction(()=>typeof npcSystem!=='undefined'&&npcSystem?.control?.guest&&rendered&&worldLight?.key==='sun')
 await evaluate(()=>{
  globalThis.v=npcSystem.control
  globalThis.deck=(a,b)=>plus(invert([(quayBox.x+932.8/2.2)/4,(quayBox.y+571/2.2)/4]),[a,b],.25)
  globalThis.showPort=(k=9,x=-4,y=43)=>{stopCameraSlide();setCamera(project(deck(x,y)),k);draw();invalidate()}
  showPort()
 })

 await p.locator('#brand').click()
 await p.locator('#office[open] #officeEmail').waitFor()
 await p.locator('#officeClose').click()
 await evaluate(async()=>{
  await v.loadBanks()
  const src=performance.getEntriesByType('resource').find(r=>r.name.includes('/crowd/link.js'))
  const {Link}=await import(src.name)
  const entry={membership_id:'m',user_id:'u',role:'owner',display_name:'Profile'}
  const db=islandData.client,rpc=db.rpc.bind(db),channel=db.channel.bind(db),remove=db.removeChannel.bind(db)
  globalThis.aiTest={reads:0,revision:1,level:85}
  db.rpc=(name,...args)=>name!=='spirit_ai_snapshot'?rpc(name,...args):{abortSignal:async()=>{
   aiTest.reads++
   const {revision,level}=aiTest
   const row={pct:level,status:'Active',name:'Arthur',day:new Date(Date.now()+600000),month:new Date(Date.now()+600000)}
   return {data:{revision,at:new Date(),personal:{id:'m',pct:level,status:'Active',available:150},npcs:{arthur:row},
    visual:{color:'#26e7ff',refill:true,scale:1,show:true,x:0,y:0,distance:60,min:24,max:54,percent:true,glow:1}}}
  }}
  db.channel=(name,...args)=>!name.startsWith('ai-spirit-')?channel(name,...args):{
   mocked:true,on(_,__,fn){aiTest.change=fn;return this},subscribe(fn){aiTest.connect=fn;fn('SUBSCRIBED')}
  }
  db.removeChannel=c=>c.mocked?Promise.resolve():remove(c)
  globalThis.login=role=>{
   entry.role=role
   identity.current=()=>({phase:'ready',record:entry})
   islandData.access=async()=>({id:'m',status:'active',role:entry.role})
   islandData.wallet=async(method,member)=>{
    if(method==='wallet_history')return {member,items:[]}
    if(method!=='wallet_state')throw Error('Unexpected write')
    return {member,balance:'42.75000000',booked:'42.75000000',held:'0.00000000',enabled:true}
   }
   islandWallet.sync(entry.membership_id)
   const a=new v.captain.constructor({id:'test',type:'character',displayName:'Hạ Vy',height:1.75,position:deck(0,0),direction:8},v.captain.controller,npcSystem.banks.get('RES_F001').atlas)
   v.model(a,'RES_F001')
   a.rank=1;a.instanceId='actor1';a.visible=true
   const life=new AbortController()
   v.resident={life,uid:'u',member:'m',role,appearance:a.appearanceId,live:()=>!life.signal.aborted&&entry.role===role,destroy:()=>life.abort()}
   v.enableResident(a)
   v.actor=a;v.ready=true;v.guest=false
   v.captain.instanceId='arthur'
   v.roster=new Map([[a.id,a],[v.captain.id,v.captain]])
   v.world={people:[a,v.captain]}
   npcSystem.entities=v.world.people
   globalThis.orders=[]
   v.link={life,diag:mpInfo,status:Link.prototype.status,online:true,active:true,seat:1,outdoors:true,unfollow(){},dispose(){},face(){},
    restart(_retry,reason){if(reason!=='STALE')throw Error(reason);v.navigation.reset();void v.navigation.grid},
    resume(){globalThis.resumed=true},intent:{push:(op,data)=>orders.push([op,data.goal]),halt(){}}}
   v.portrait.sync(a)
   v.renderControls()
   mpInfo.island('live')
   mpInfo.stopPoll();mpInfo.inRoom=true
   v.link.status('Trực tuyến')
   mpInfo.total(2)
   showPort(14,0,15)
  }
  globalThis.logout=()=>{
   islandWallet.sync(null)
   identity.current=()=>({phase:'visitor',record:null})
   v.reset()
  }
  login('owner')
 })
 const $=s=>p.locator(s),glass=$('.spiritGlass'),menu=$('#spiritPreview')
 const waitReady=async()=>{await $('.spiritGlass canvas').waitFor();await p.waitForFunction(()=>islandWallet.balance===4275000000n)}
 await waitReady()
 await p.evaluate(()=>document.fonts.ready)
 await settle()
 // One shared projection drives the nameplate and the chat gauge.
 await p.waitForFunction(()=>document.querySelector('#aiSpirit b')?.textContent==='85%')
 const metrics=await evaluate(async()=>{
  const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/spirit/ai.js?')).name
  const {focusSpirit,worldSpirit}=await import(url)
  focusSpirit('arthur')
  const parent=document.createElement('div')
  document.getElementById('stage').append(parent)
  const labels=Array.from({length:100},(_,i)=>{
   const node=document.createElement('span')
   node.className='characterNameplate';node.textContent='Arthur'
   node.style.transform='translate('+(200+155*(i%10))+'px,'+(100+80*Math.floor(i/10))+'px)'
   parent.append(node)
   return {node}
  })
  const npc={position:[1,2],npcId:'arthur'},actor={position:[0,0]}
  const draw=()=>{for(const l of labels)worldSpirit(l,npc,actor,40)}
  const w=labels[0].node.offsetWidth
  draw()
  const first=labels[0].mini,reads=aiTest.reads,start=performance.now()
  for(let k=0;k<100;k++)draw()
  const ms=performance.now()-start
  globalThis.miniFixture={parent,draw,first}
  const stable=first===labels[0].mini&&labels[0].node.offsetWidth===w
  npc.position=[100,100];draw()
  const culled=first.hidden
  npc.position=[1,2];draw()
  return {ms,stable,culled,extraReads:aiTest.reads-reads,pointer:getComputedStyle(first).pointerEvents}
 })
 assert.ok(metrics.stable&&metrics.culled&&!metrics.extraReads&&metrics.pointer==='none')
 await evaluate(()=>{aiTest.level=42;aiTest.revision=2;aiTest.change({new:{revision:2}})})
 await p.waitForFunction(()=>document.querySelector('#aiSpirit section:nth-child(2) b')?.textContent==='42%')
 assert.equal(await evaluate(()=>{miniFixture.draw();return miniFixture.first.innerText.trim()}),'42%')
 const [ai,places]=await Promise.all(['#aiSpirit','#places'].map(s=>$(s).boundingBox()))
 assert.ok(ai.y+ai.height<places.y)
 for(const [width,height] of [[1280,720],[1366,768],[1600,900],[1920,1080]]){
  await p.setViewportSize({width,height})
  await p.waitForFunction(w=>mapViewport.w===w,width)
  const [gauges,rail,nav]=await Promise.all(['#aiSpirit','#mapZoom','#places'].map(s=>$(s).boundingBox()))
  assert.ok(gauges.x>=rail.x+rail.width+8||gauges.y>=rail.y+rail.height+8,'AI Spirit overlaps zoom at '+width)
  assert.ok(gauges.y+gauges.height<nav.y,'AI Spirit overlaps navigation at '+width)
 }
 await p.waitForFunction(()=>document.querySelector('#aiSpirit section:nth-child(2) canvas'))
 await p.waitForTimeout(700)
 if(shots)await p.screenshot({path:path.join(shots,'AI-filled.png'),clip:{x:0,y:640,width:540,height:440}})
 await evaluate(()=>{aiTest.connect('CHANNEL_ERROR');aiTest.change({new:{revision:1}})})
 assert.equal(await $('#aiSpirit em').textContent(),'Reconnecting')
 await evaluate(()=>{aiTest.level=0;aiTest.revision=3;aiTest.connect('SUBSCRIBED')})
 await p.waitForFunction(()=>document.querySelector('#aiSpirit b').textContent==='0%')
 if(shots)await p.screenshot({path:path.join(shots,'AI.png')})
 await evaluate(async()=>{
  miniFixture.parent.remove()
  const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/spirit/ai.js?')).name
  ;(await import(url)).focusSpirit(null)
 })
 assert.ok(await $('#aiSpirit section:nth-child(2)').isHidden())
 assert.ok(await $('#aiSpirit section:first-child').isVisible())
 console.log('AI · 100 labels / 100 passes',metrics)
 const layout=[]
 for(const width of [1920,2560,3840]){
  const height=width*9/16
  await p.setViewportSize({width,height})
  await p.waitForFunction(w=>mapViewport.w===w,width)
  await evaluate(()=>{mpInfo.total(2);showPort(14,0,15)})
  await settle()
  const [face,tube,wallet,brand,time,bar,rail]=await Promise.all(['#captainControl','.spiritGlass','#walletBalance','#hudIdentity','#gameClock','#mpBar','#mapZoom'].map(s=>$(s).boundingBox()))
  layout.push({width,face,tube,wallet,brand,time,bar,rail})
  const mid=r=>r.x+r.width/2
  assert.equal(face.x,24);assert.equal(face.y,20);assert.equal(face.height,60)
  assert.equal(tube.y-face.y-face.height,20);assert.equal(tube.height,220);assert.ok(Math.abs(mid(face)-mid(tube))<.05)
  assert.ok(wallet.x>face.x+face.width&&wallet.x+wallet.width<brand.x)
  assert.ok(mid(brand)===width/2&&mid(time)===width/2&&brand.y+brand.height<time.y)
  assert.ok(bar.x>time.x+time.width&&bar.y+bar.height<rail.y)
  assert.equal(await $('#walletName').textContent(),'Hạ Vy')
  assert.equal(await $('canvas').first().evaluate(el=>document.elementFromPoint(300,240).id),'view')
  await shot('HUD-'+width)
  await $('#walletBalance').click()
  const info=await $('#walletInfo').boundingBox()
  assert.ok(info.x>tube.x+tube.width)
  assert.deepEqual(await glass.boundingBox(),tube)
  if(width===1920)await shot('Wallet')
  await p.keyboard.press('Escape')
  await evaluate(()=>v.chat.show(v.captain))
  await settle()
  const chat=await $('.npc-dialog').boundingBox()
  const zoom=await $('#mapZoom').boundingBox()
  assert.ok(zoom.x+zoom.width+8<=chat.x)
  if(width===1920)await shot('NPC')
  await evaluate(()=>v.chat.reset())
 }
 if(shots)fs.writeFileSync(path.join(shots,'layout.json'),JSON.stringify(layout,null,2))
 await p.setViewportSize({width:1920,height:1080})
 await evaluate(()=>showPort(14,0,15))
 await settle()
 const cameraStart=await evaluate(()=>JSON.stringify(camera))
 const bounds=await glass.boundingBox()
 await glass.hover()
 await p.mouse.wheel(0,-100)
 await $('#spiritTip').waitFor()
 assert.match(await $('#spiritTip').innerText(),/Sinh khí/)
 await p.waitForTimeout(560)
 await shot('Hover')
 await p.waitForTimeout(5720)
 assert.deepEqual(await glass.boundingBox(),bounds)
 await p.mouse.move(380,320)
 await p.waitForTimeout(1100)
 assert.deepEqual(await glass.boundingBox(),bounds)
 assert.equal(await evaluate(()=>JSON.stringify(camera)),cameraStart)
 assert.deepEqual(await evaluate(()=>orders),[])
 await $('#hudIdentity [data-language=en]').click()
 await glass.hover()
 assert.match(await $('#spiritTip').innerText(),/vitality/)
 await shot('English')
 await $('#hudIdentity [data-language=vi]').click()
 await glass.click()
 await menu.waitFor()
 const set=async n=>{
  await $('#spiritPreview [data-level="'+n+'"]').click()
  await p.waitForTimeout(1510)
  assert.equal(await $('.spiritValue strong').textContent(),n+'%')
 }
 for(const n of [100,75,50,25,10,1,0]){
  await set(n)
  await p.mouse.move(530,260)
  if([0,50,100].includes(n))await shot('Spirit-'+n)
 }
 const empty=await evaluate(()=>{
  const c=document.querySelector('.spiritGlass canvas')
  return [...c.getContext('2d').getImageData(96,320,1,1).data]
 })
 assert.ok(empty[3]<55&&Math.abs(empty[2]-empty[0])<8)
 const count=await evaluate(()=>paintLog.length)
 await p.waitForTimeout(300)
 assert.equal(await evaluate(()=>paintLog.length),count)
 for(const [label,x,y] of [['ocean',210,320],['land',290,-160]]){
  await p.evaluate(([x,y])=>showPort(16,x,y),[x,y])
  await p.waitForTimeout(650)
  await shot('Glass-'+label)
 }
 await p.addScriptTag({url:origin+'/data/demo.js'})
 await evaluate(async()=>{
  entries=demoVillage.filter(completed).slice(0,1).map(hydrate)
  state=contextFor(entries)
  await refresh()
  const e=entries[0]
  const {left,right,top,bottom}=houseFrame(e)
  const k=clamp(220/(bottom-top),minZoom(),cameraLimit())
  setCamera([(left+right)/2+(mapViewport.w/2-54)/k,(top+bottom)/2+(mapViewport.h/2-210)/k],k)
  draw()
 })
 await settle()
 await shot('Glass-building')
 assert.ok(await evaluate(()=>{const b=houseBounds(entries[0]);return b&&b.left<54&&b.right>54&&b.top<210&&b.bottom>210}))
 phase='NIGHT';turn++;epoch+=180*60000
 await p.evaluate(c=>{islandClock.sync(c.serverTime,0,c);dayNight.apply(islandClock.read());invalidate()},snapshot(phase))
 await p.waitForFunction(()=>worldLight.key==='moon')
 await shot('Glass-night')
 await $('#spiritPreview>button').click()
 await menu.waitFor({state:'detached'})
 assert.equal(await $('.spiritValue strong').textContent(),'100%')
 await p.waitForTimeout(1600)
 assert.ok(await evaluate(()=>document.querySelector('.spiritGlass canvas').getContext('2d').getImageData(96,320,1,1).data[3]>180))
 await glass.click()
 await menu.waitFor()
 await set(25)
 await evaluate(()=>{v.actor.instanceId='actor2';v.actor.displayName='Minh';v.renderControls()})
 await menu.waitFor({state:'detached'})
 assert.equal(await $('#walletName').textContent(),'Minh')
 assert.equal(await $('.spiritValue strong').textContent(),'100%')
 await evaluate(()=>{v.link.online=false;v.link.failed=true;v.renderControls();v.link.status('Ngoại tuyến')})
 await glass.waitFor({state:'hidden'})
 assert.equal(await $('#mpBar').getAttribute('data-state'),'offline')
 await evaluate(()=>{v.link.failed=false;v.link.reconnectAt=Date.now()+1500;v.link.status('Đang kết nối lại')})
 assert.equal(await $('#mpBar').getAttribute('data-state'),'retry')
 await shot('Reconnect')
 await evaluate(()=>{v.link.online=true;v.link.reconnectAt=null;v.renderControls();v.link.status('Trực tuyến')})
 assert.equal(await $('#mpBar').getAttribute('data-state'),'online')
 await glass.waitFor()
 const loads=requests.filter(x=>x.endsWith('Nautilus_caps.webp')).length
 assert.equal(loads,1)
 await evaluate(()=>showPort(14,0,15))
 const speeds=await evaluate(async()=>{
  const c=document.querySelector('.spiritGlass')
  const measure=async visible=>{
   c.style.display=visible?'':'none'
   await new Promise(ok=>setTimeout(ok,180))
   paintLog.length=0
   const start=performance.now()
   let n=0
   do{await new Promise(requestAnimationFrame);n++}while(performance.now()-start<1500)
   const s=(performance.now()-start)/1000
   return {visible,fps:+(n/s).toFixed(2),paints:paintLog.length,seconds:+s.toFixed(2)}
  }
  return [await measure(false),await measure(true)]
 })
 assert.equal(speeds[0].paints,0)
 assert.ok(speeds[1].paints>0&&speeds[1].paints<=Math.ceil(speeds[1].seconds*24)+1)
 await evaluate(()=>{
  Object.defineProperty(document,'hidden',{value:true,configurable:true})
  document.dispatchEvent(new Event('visibilitychange'))
  paintLog.length=0
 })
 await p.waitForTimeout(250)
 assert.equal(await evaluate(()=>paintLog.length),0)
 await evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
 await p.waitForFunction(()=>globalThis.resumed&&paintLog.length>0)
 await evaluate(()=>{globalThis.retired=document.querySelector('.spiritGlass canvas');logout()})
 await glass.waitFor({state:'detached'})
 assert.equal(await evaluate(()=>retired.width),0)
 await evaluate(()=>login('resident'));await waitReady()
 await glass.click()
 assert.equal(await menu.count(),0);assert.equal(await glass.getAttribute('role'),'img')
 // Private frame for the controlling seat. Owner preview never participates in settlement.
 await p.evaluate(config=>{
  globalThis.liveFrame=(energy,amount,change={})=>{
   Object.assign(config.visual,change)
   const band=Object.values(config.thresholds).find(row=>energy>=row.min)
   v.hud.spirit({instance:'actor1',snapshot:{config,band,energy,houses:[{house:'home',amount,capacity:100,available:Math.floor(amount/10),number:1}]}})
  }
  liveFrame(15,60)
 },{"visual":{"hudEnabled":true,"positionX":0,"positionY":0,"scale":1,"reservoirWidth":48,"reservoirHeight":86,"liquidColor":"#E6A137","borderColor":"#BC9C63","warningColor":"#E27845","barWidth":153,"barHeight":10,"barRadius":6,"barBackground":"#263937","barBorder":"#77877A","fontSize":12,"showPercentage":true,"showNumeric":false,"showStatus":true,"showTooltip":true,"increaseMs":550,"decreaseMs":650,"colorMs":300,"gap":10},"energy":{"maximum":100,"minimum":0,"initial":100,"global":1,"onlineDay":1,"onlineNight":2,"offlineDay":0.5,"offlineNight":0.5,"idle":1,"walking":1,"running":2,"home":0.5,"resting":0,"enabled":true,"offlineEnabled":true},"reservoir":{"enabled":true,"capacity":100,"maximum":100,"initial":100,"low":20,"critical":10,"asset":"nautilus-a","distance":1.5,"placement":"right","interaction":true},"inhale":{"enabled":true,"cost":10,"recovery":20,"duration":3,"cooldown":5,"distance":1.5,"animationId":"spirit_inhale","sound":false,"volume":0.5,"partial":false,"minimum":0},"refill":{"enabled":true,"amount":20,"duration":3,"cooldown":60,"distance":1.5,"partial":true,"animationId":"spirit_refill","sound":false,"source":"owner","testEnabled":false},"thresholds":{"Inspired":{"name":"Inspired","nameVi":"Tràn cảm hứng","min":80,"max":100,"color":"#3B9963","speed":1.1,"playback":1.1,"walking":true,"running":true,"interactions":true,"enabled":true},"Comfortable":{"name":"Comfortable","nameVi":"Thoải mái","min":60,"max":80,"color":"#83AD65","speed":1,"playback":1,"walking":true,"running":true,"interactions":true,"enabled":true},"Normal":{"name":"Normal","nameVi":"Bình thường","min":40,"max":60,"color":"#C2AA56","speed":1,"playback":1,"walking":true,"running":true,"interactions":true,"enabled":true},"Tired":{"name":"Tired","nameVi":"Mệt mỏi","min":20,"max":40,"color":"#D08B4D","speed":0.8,"playback":0.8,"walking":true,"running":true,"interactions":true,"enabled":true},"Exhausted":{"name":"Exhausted","nameVi":"Kiệt sức","min":0,"max":20,"color":"#B85B55","speed":0.6,"playback":0.6,"walking":true,"running":false,"interactions":true,"enabled":true}}})
 await p.mouse.move(800,620)
 const edge=await $('#captainTools').evaluate(el=>-parseFloat(getComputedStyle(el,'::before').left))
 for(const width of [1920,2560,3840]){
  await p.setViewportSize({width,height:width*9/16})
  const [group,tank,bar,track]=await Promise.all(['#captainTools','.spiritGlass','.spiritEnergy','.spiritTrack'].map(s=>$(s).boundingBox()))
  assert.equal(bar.x,group.x-edge);assert.equal(track.width,group.width+2*edge)
  assert.equal(bar.y-group.y-group.height-edge,12)
  assert.equal(track.height,10)
  assert.equal(tank.x,group.x-edge);assert.equal(tank.width,40);assert.equal(tank.height,110)
  assert.equal(tank.y-track.y-track.height,24)
  assert.equal(await $('.spiritHeading b').textContent(),'SPIRIT ENERGY')
  await shot('Spirit-Layout-'+width)
  assert.equal(await $('.spiritTrack').getAttribute('aria-valuenow'),'15')
  assert.equal(await $('.spiritValue strong').textContent(),'60%')
 }
 await p.waitForTimeout(740)
 assert.equal(await $('.spiritTrack i').evaluate(i=>getComputedStyle(i).backgroundColor),'rgb(184, 91, 85)')
 // The width follows the live wallet row without waiting for a new spirit packet.
 await p.evaluate(()=>document.querySelector('#walletCluster').style.minWidth='260px')
 assert.equal((await $('.spiritTrack').boundingBox()).width,(await $('#captainTools').boundingBox()).width+2*edge)
 await p.evaluate(()=>liveFrame(87,65))
 await p.waitForTimeout(810)
 await shot('Spirit-Layout-Inspired')
 const apply=patch=>p.evaluate(patch=>liveFrame(15,60,patch),patch)
 await apply({matchAvatarWidth:false,barWidth:177,barMarginTop:8,barMarginBottom:4,barShowTitle:false,
  reservoirEnabled:true,reservoirX:10,reservoirY:8,reservoirScale:1,glassOpacity:.55,capColor:'#099ff4',baseColor:'#adbbcd',
  showMarks:false,reservoirTitle:false,reservoirPercentage:false,showInhalations:false,reservoirIncreaseMs:50,reservoirDecreaseMs:120})
 const liveBounds=async()=>Promise.all(['.spiritGlass','.spiritTrack'].map(s=>$(s).boundingBox()))
 const [tank,bar]=await liveBounds()
 assert.equal(bar.width,177)
 assert.equal(tank.x,bar.x+10)
 assert.equal(tank.y-bar.y-bar.height,22)
 assert.ok(await $('.spiritValue').isHidden())
 assert.equal(await glass.getAttribute('data-marks'),'false')
 await apply({reservoirWidth:61,reservoirScale:1.25})
 assert.deepEqual((await liveBounds())[1],bar)
 const larger=(await liveBounds())[0]
 assert.equal(larger.width,76.25)
 await apply({barHeight:20,scale:1.25})
 assert.equal((await liveBounds())[0].width,larger.width)
 assert.equal((await liveBounds())[0].height,larger.height)
 await apply({hudEnabled:false})
 assert.ok(await $('.spiritEnergy').isHidden()&&await glass.isVisible())
 await apply({hudEnabled:true,reservoirEnabled:false})
 assert.ok(await $('.spiritEnergy').isVisible()&&await glass.isHidden())
 await apply({reservoirEnabled:true,reservoirPercentage:true,showTooltip:false})
 assert.ok(await $('#spiritTip').isHidden())
 await p.evaluate(()=>liveFrame(85,0))
 await p.waitForTimeout(780)
 assert.equal(await $('.spiritTrack i').evaluate(i=>getComputedStyle(i).backgroundColor),'rgb(59, 153, 99)')
 assert.equal(await $('.spiritValue strong').textContent(),'0%')
 await p.evaluate(()=>{
  v.link.send=(op,data)=>orders.push([op,data])
  document.querySelector('#room').showModal()
  dispatchEvent(new CustomEvent('spirit-floor',{detail:'home'}))
 })
 await $('#spiritStation button').click()
 await $('#spiritStation button:last-child').click()
 assert.equal(await evaluate(()=>orders.at(-1)[1].task),'enter')
 await p.evaluate(()=>document.querySelector('#room').close())
 await evaluate(()=>logout())
 assert.equal(await $('#spiritVessel').count(),0)
 assert.deepEqual(errors,[])
 const result={speeds,loads,empty,errors}
 if(shots)fs.writeFileSync(path.join(shots,'metrics.json'),JSON.stringify(result,null,2))
 console.log('PASS SPIRIT-01B–E',result)
 }catch(e){
  console.error(await evaluate(()=>[document.body.innerText.slice(0,140),globalThis.v?.guest,globalThis.orders?.length]).catch(()=>''),errors.slice(0,5))
  if(shots)await p.screenshot({path:path.join(shots,'error.png')})
  throw e
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
