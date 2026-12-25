// Desktop startup and the independent invitation only. No live auth, payment, AI or room.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const origin='http://localhost:18983'
const root=path.resolve(__dirname,'../..',process.argv.includes('--pages')?'_site':'.')
const shots=process.env.DEVICE_SHOTS
const windows='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36'
const mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'
const linux='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36'
const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1'
const authKey='sb-bgzvenfmrekzcovhkjjw-auth-token'
const paths=['/','/index.html?mode=supabase&build=library','/?mode=local','/demo.html','/catalog.html',
 '/catalog.html?mode=local','/login/','/register/','/game/','/play/','/auth/callback/?code=fixture#access_token=demo',
 '/index.html?code=demo#refresh_token=fixture','/?entry=register','/?entry=login','/?diary_release=test#build=house']
const allowed=/^\/(?:js\/device-(?:entry|access)\.js|css\/(?:desktop-exclusive|fonts)\.css|assets\/(?:fonts\/(?:lora|be-vietnam-pro)-[\w-]+\.woff2|exclusive\/(?:compass|arrival)\.webp))$/
async function exercise(browser,{name,ua,platform,os,locale='en-US',width,height,touch=5,desktop=false,iphoneMode=false,urls=['/'],hints=true,mobile=false}){
 const page=await browser.newPage({locale,viewport:{width,height},userAgent:ua,hasTouch:!!touch,
  isMobile:!desktop,reducedMotion:'reduce',serviceWorkers:'block'})
 const errors=[],bad=[],requests=new Set(),sockets=[]
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('websocket',w=>sockets.push(w.url()))
 await page.routeWebSocket('**/*',w=>{sockets.push(w.url());w.close()})
 await page.addInitScript(({platform,os,touch,hints,mobile,authKey})=>{
  Object.defineProperties(navigator,{platform:{value:platform},maxTouchPoints:{value:touch},
   userAgentData:{value:hints?{platform:os,mobile}:undefined}})
  if(!sessionStorage.getItem('fixture')){
   localStorage.setItem(authKey,'preserve-existing-session')
   localStorage.setItem('diary.island.language',navigator.language.startsWith('vi')?'en':'vi')
   sessionStorage.setItem('fixture','yes')
  }
 },{platform,os,touch,hints,mobile,authKey})
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  if((desktop||iphoneMode)&&url.hostname==='bgzvenfmrekzcovhkjjw.supabase.co'&&url.pathname.startsWith('/rest/v1/')){
   const info={id:'bbbbbbbb-0eef-4eea-847a-7627d5639483',name:'Test',map_key:'wilderness',map_version:13,
    world_config:{unit:'m',wild_seed:103729,rotation_step:22.5,rotation_zero:'N',clockwise:true,origin:'parcel.center'}}
   return route.fulfill({json:url.pathname==='/rest/v1/islands'?info:[],headers:{'access-control-allow-origin':origin}})
  }
  const file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''))
  if(!req.isNavigationRequest())requests.add(url.pathname)
  if(!desktop&&!iphoneMode&&(url.origin!==origin||!req.isNavigationRequest()&&!allowed.test(url.pathname)))bad.push(url.pathname)
  if(url.origin!==origin||!file.startsWith(root+path.sep)||!fs.existsSync(file)||file.includes('assets'+path.sep+'audio'))return route.abort()
  return route.fulfill({path:file})
 })
 try{
  const inspect=async url=>{
   await page.locator('#invitation').waitFor()
   await page.evaluate(()=>document.fonts.ready)
   assert.equal(page.url(),origin+url)
   const state=await page.evaluate(authKey=>({
    html:document.documentElement.lang,title:document.querySelector('h1').innerText,
    overflow:document.documentElement.scrollWidth>innerWidth,
    height:document.documentElement.scrollHeight,
    game:!!document.querySelector('canvas,button,dialog,form,video,audio,#stage,#gameplay')||
      !!(globalThis.PIXI||globalThis.islandClock||globalThis.diaryManifest||globalThis.supabase),
    links:[...document.links].map(a=>a.href),session:localStorage.getItem(authKey),fixture:sessionStorage.getItem('fixture'),
    text:document.body.innerText}),authKey)
   const vi=locale.startsWith('vi')
   assert.equal(state.html,vi?'vi':'en')
   assert.equal(state.title,vi?'Một số thế giới xứng đáng được trải nghiệm trên màn hình lớn hơn.':'Some worlds deserve a bigger screen.')
   assert.doesNotMatch(state.text,/access denied|unsupported device|error|đăng nhập|login/i)
   assert.equal(state.overflow,false)
   assert.equal(state.game,false)
   assert.equal(state.session,'preserve-existing-session')
   assert.equal(state.fixture,'yes')
   assert.deepEqual(state.links,['https://rivebase.com/'])
   assert.deepEqual(sockets,[])
   assert.deepEqual(bad,[])
   return state.height
  }
  for(const url of urls){
   await page.goto(origin+url)
   if(desktop||iphoneMode){
    if(url==='/catalog.html?mode=local'){
     await page.locator('#collection canvas').waitFor()
     await page.waitForFunction(()=>document.getElementById('title').textContent.length>0)
     continue
    }
    await page.waitForFunction(()=>!!globalThis.PIXI&&!!document.querySelector('#view')&&typeof startIsland==='function')
    assert.equal(await page.locator('#invitation').count(),0)
    if(iphoneMode&&new URL(page.url()).pathname==='/')assert.equal(await page.locator('body').getAttribute('data-device'),'iphone')
    assert(!requests.has('/assets/exclusive/arrival.webp'))
    if(url==='/login/'||url==='/register/'){
     const expected=url.split('/')[1]
     await page.locator('#office[open][data-mode='+expected+']').waitFor({timeout:16000})
     assert.equal(new URL(page.url()).searchParams.get('entry'),expected)
    }
    if(url.startsWith('/auth/callback/'))assert.equal(page.url(),origin+'/?code=fixture#access_token=demo')
   }else{
    const size=await inspect(url)
    if(url===urls[0]){
     if(shots)await page.screenshot({path:path.join(shots,name+'.png'),fullPage:true})
     console.log(name,width,height,'content',size)
     await page.reload()
     await inspect(url)
    }
   }
  }
  if(!desktop&&!iphoneMode){
   for(const asset of ['arrival','compass'])assert(requests.has('/assets/exclusive/'+asset+'.webp'),asset)
   assert.deepEqual(bad,[])
   assert.deepEqual(sockets,[])
  }
  assert.deepEqual(errors,[])
  console.log('PASS',name,urls.length,'routes',requests.size,'unique resources')
 }finally{await page.close()}
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  for(const row of [
   {name:'iphone',ua:iphone,platform:'iPhone',iphoneMode:true,hints:false,width:390,height:844,urls:['/','/?mode=local','/login/','/register/','/game/','/play/','/auth/callback/?code=fixture#access_token=demo']},
   {name:'android',ua:'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile Safari/537.36',os:'Android',platform:'Linux armv8l',mobile:true,width:360,height:800,locale:'vi-VN'},
   {name:'ipad',ua:mac,platform:'MacIntel',hints:false,width:820,height:1180,urls:['/demo.html','/?mode=local','/register/']},
   {name:'tablet',ua:'Mozilla/5.0 (Linux; Android 13; SM-X800) Chrome/110',platform:'Linux armv8l',os:'Android',width:1280,height:800,locale:'vi'},
   {name:'desktop-mode',ua:linux,os:'Android',platform:'Linux x86_64',width:852,height:393,locale:'vi-VN',urls:['/auth/callback/?code=example','/game/']},
   {name:'small',ua:iphone,platform:'iPhone',iphoneMode:true,width:320,height:568,locale:'vi-VN'},
   {name:'wide',ua:iphone,platform:'iPhone',iphoneMode:true,width:667,height:375,locale:'fr-FR'},
   {name:'touch-pc',desktop:true,ua:windows,platform:'Win32',os:'Windows',width:540,height:640,urls:['/index.html?mode=local','/demo.html','/catalog.html?mode=local']},
   {name:'mac',desktop:true,ua:mac,platform:'MacIntel',hints:false,width:1280,height:800,touch:0,urls:['/play/?mode=local','/login/','/register/']},
   {name:'linux',desktop:true,ua:linux,platform:'Linux x86_64',os:'Linux',width:1366,height:768,touch:0,urls:['/auth/callback/?code=fixture#access_token=demo']}
  ])await exercise(browser,row)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
