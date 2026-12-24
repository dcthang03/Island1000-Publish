// PORT-01 • shared map and real PixiJS renderer. Isolate every transport.
// Run node .github/scripts/port01.test.cjs [--pages] with PLAYWRIGHT_CORE.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const pages=process.argv.includes('--pages')
const root=path.resolve(__dirname,'../..',pages?'_site':'.')
const origin='http://localhost:18997'
const id='00000000-0000-4000-8000-000000000001'
const shots=process.env.PORT_PREVIEW,before=process.env.PORT_BEFORE
// Produced by build(prepare([])) using the authoritative Server terrain.
const signature=['7aef37b9032179834ca01ee0efca3e6a7200f3180e63e96ea71ea328ea184689',
 '7ca8bf1cad161cc225a349cbc5ddb784d66a5c4d22334406f24bb7d772b77065',
 'd313b21d2b97302a6a744163b2714e16c9a2507af274ba90c47bd818dd075194',
 'a042e88df7f917b8469cedce1eaca28797c3a7777b589badb505808b2f6b6763',
 'b601a9f22030404343e1141f6e13c9063cb0fa3ae89ee1d9a36680ae22d23d09']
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
 const errors=[],assets=new Set()
 const atlases=process.env.PORT_ATLASES
 assert.ok(atlases,'Set PORT_ATLASES to the local characters directory with the original R2 WebPs')
 require(path.join(root,'data/r2-1f.js'))
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>{console.log(e.message,e.stack?.slice(0,280));errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100))})
 await p.routeWebSocket('**/*',()=>{})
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
   if(u.pathname.includes('models/harbor/')){
    const name=path.basename(file)
    assets.add(name)
    const digest=createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,16)
    if((pages||name.startsWith('quay'))&&u.searchParams.get('v')!==digest)errors.push('version '+name)
    if(before&&name.startsWith('quay'))return r.fulfill({path:path.join(before,name)})
   }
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
  if(shots)await p.screenshot({path:path.join(shots,name+'.png')})
 }
 try{
 await p.goto(origin+'/index.html?mode=supabase&artSource=local')
 await p.waitForFunction(()=>typeof npcSystem!=='undefined'&&npcSystem?.control?.guest&&rendered&&worldLight?.key==='sun')
 await evaluate(()=>{
  globalThis.v=npcSystem.control
  globalThis.deck=(a,b)=>plus(invert([(quayBox.x+932.8/2.2)/4,(quayBox.y+571/2.2)/4]),[a,b],.25)
  globalThis.showPort=(k=9,x=-4,y=43)=>{stopCameraSlide();setCamera(project(deck(x,y)),k);draw();invalidate()}
  showPort()
 })
 await shot(before?'before':'day')
 if(before)return
 assert.deepEqual([...assets].sort(),['quay-lights.webp','quay.webp','ship-in.webp'])
 assert.deepEqual(await evaluate(()=>portArt.map(img=>[img.naturalWidth,img.naturalHeight])),[[1848,1100],[1260,750],[432,360]])
 assert.equal(await p.locator('#portHint,#portKey').count(),0)
 await p.evaluate(async signature=>v.verifyMap({houses:[],version:'qa',signature}),signature)
 assert.equal(await evaluate(()=>v.diag.values.grid),'Khớp 5/5')
 assert.equal(await evaluate(()=>npcSystem.occluders.length),9)
 assert.ok(await evaluate(()=>[[-177,-35],[-80,0],[0,-14],[80,0],[173,51],[-23,120],[-21,195],[-159,130]].every(([x,y])=>{
  const p=deck(x,y)
  return v.navigation.walkable(p)&&!npcSystem.occluders.some(o=>polyDist(project(p),o.outline)<=0)&&mapSurface(screen(p)).kind==='ground'
 })))
 assert.ok(await evaluate(()=>v.navigation.direct(deck(-98,-41),deck(90,15))&&v.navigation.walkable(deck(-24,119))&&!v.navigation.walkable(deck(50,100))))
 assert.ok(await evaluate(()=>[0,2.4,6.4,10,19,24.6].every(t=>Number.isFinite(shipPose(t).u))&&shipPose(24.6).u===shipPose(0).u))
 await p.locator('#port').click()
 await p.locator('#office[open] #officeEmail').waitFor()
 assert.equal(await p.locator('#officePassword').getAttribute('autocomplete'),'current-password')
 await p.locator('#office #register').click()
 await p.locator('#office #login').waitFor()
 assert.equal(await p.locator('#officePassword').getAttribute('autocomplete'),'new-password')
 await p.locator('#office #login').click()
 await p.locator('#officeClose').click()
 await evaluate(()=>showPort())
 phase='NIGHT'
 turn++;epoch+=180*60000
 await p.evaluate(c=>{islandClock.sync(c.serverTime,0,c);dayNight.apply(islandClock.read());invalidate()},snapshot(phase))
 await p.waitForFunction(()=>worldLight?.key==='moon'&&renderer.slots[0].items.some(t=>t.light&&t.stableKey===portArt[1]))
 await shot('night')
 phase='DAY'
 turn++;epoch+=180*60000
 await p.evaluate(c=>{islandClock.sync(c.serverTime,0,c);dayNight.apply(islandClock.read());invalidate()},snapshot(phase))
 await p.waitForFunction(()=>worldLight?.key==='sun'&&!renderer.slots[0].items.some(t=>t.light&&t.stableKey===portArt[1]))
 await evaluate(()=>showPort(22,0,0))
 await shot('pavement')
 await evaluate(async()=>{
  await v.loadBanks()
  const sheet=npcSystem.banks.get('RES_F001').atlas
  const a=new v.captain.constructor({id:'qa-resident',type:'character',displayName:'Linh',height:1.75,position:deck(0,0),direction:8},v.captain.controller,sheet)
  v.model(a,'RES_F001')
  a.rank=1;a.instanceId=a.id;a.visible=true
  v.captain.instanceId='arthur'
  v.actor=a;v.ready=true
  v.world={people:[a,v.captain]}
  v.roster=new Map(v.world.people.map(a=>[a.id,a]))
  globalThis.orders=[]
  v.link={online:true,active:true,seat:1,outdoors:true,unfollow(){},face(){},intent:{push:(op,data)=>orders.push([op,data.goal]),halt(){}}}
  npcSystem.entities=v.world.people
  showPort(36,0,-2)
 })
 await shot('resident')
 for(const w of [1920,2560,3840]){
  await p.setViewportSize({width:w,height:w*9/16})
  await settle()
  for(const k of [6,13,32]){
   await p.evaluate(k=>showPort(k,0,0),k)
   await settle()
   const state=await evaluate(()=>{
    const item=npcSystem.order.find(o=>o.actor===v.actor)
    return [npcSystem.displayed.has(v.actor),item?.masks.length,mapSurface(screen(deck(0,0))).kind,office.isOpen()]
   })
   assert.deepEqual(state,[true,0,'ground',false])
  }
  await evaluate(()=>showPort(17,0,0))
  await settle()
  const pt=await evaluate(()=>screen(deck(-74,-18)))
  await p.mouse.click(...pt)
  await settle()
  assert.ok(await evaluate(()=>orders.at(-1)?.[0]==='point'&&dist(orders.at(-1)[1],deck(-74,-18))<.5&&!office.isOpen()))
  await p.mouse.click(...pt,{button:'right'})
  await p.locator('#mapContextMenu').waitFor()
  assert.ok(await evaluate(()=>mapMenu.active&&!mapMenu.selectedActor&&!office.isOpen()))
  await evaluate(()=>mapMenu.close(true))
  const target=await evaluate(()=>{
   const foot=screen(v.captain.position)
   for(let y=22;y>3;y--)for(const x of [0,-2,2,-4,4]){
    const hit=[Math.round(foot[0])+x,Math.round(foot[1])-y]
    if(npcSystem.targets.pick(hit)===v.captain&&document.elementFromPoint(...hit)===view)return hit
   }
  })
  assert.ok(target)
  await p.mouse.click(...target,{button:'right'})
  await p.locator('#mapContextMenu').waitFor()
  assert.ok(await evaluate(()=>mapMenu.selectedActor===v.captain))
  await evaluate(()=>mapMenu.close(true))
  console.log('PASS PC',w,'ground, person priority, 3 zoom levels')
 }
 assert.deepEqual(errors,[])
 console.log('PASS PORT-01',pages?'Pages':'source','portal, rendering, clock, masks, 5/5 grid, hashes and assets')
 }catch(e){
  console.error(await evaluate(()=>[document.body.innerText.slice(0,120),typeof rendered!=='undefined'&&rendered,typeof worldLight!=='undefined'&&worldLight?.key,globalThis.v?.guest,globalThis.orders?.length]).catch(()=>''),errors.slice(0,8))
  throw e
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
