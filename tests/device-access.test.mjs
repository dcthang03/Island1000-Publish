import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import '../js/device-access.js'
const {signals,allows,classify}=globalThis.IslandDeviceAccess
const touch={coarse:true,hoverless:true,touch:5}
const windows={platform:'Win32',ua:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
const mac={platform:'MacIntel',ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.0 Safari/605.1.15'}
const linux={platform:'Linux x86_64',ua:'Mozilla/5.0 (X11; Linux x86_64) Chrome/131 Safari/537.36'}
test('DEVICE-01A · desktop, hybrid and tiny windows never require viewport checks',()=>{
 for(const device of [windows,mac,linux,{...windows,...touch},{...linux,...touch,fine:true,hover:true},{os:'Windows'},{os:'macOS'},{os:'Linux'}]){
  assert.equal(allows({...device,width:260,height:280}),true,JSON.stringify(device))
 }
})
test('DEVICE-01A · phones, tablets, iPad desktop and conflicting hints',()=>{
 for(const device of [{ua:'Android 13; Pixel 7 Mobile'},{ua:'Android 14; SM-X810'},{platform:'iPad'},
  {ua:'Windows Phone 10'},{ua:'Kindle Fire Silk/2'},{ua:'BlackBerry'}, {...windows,mobile:true},
  {...mac,...touch,fine:true,hover:true},{...linux,os:'Android',mobile:false},{...linux,...touch},
  {...windows,forms:['Tablet']},{ua:'KaiOS'},{}]){
  assert.equal(allows(device),false,JSON.stringify(device))
 }
 assert.equal(classify({...mac,touch:5}),'ipad')
 assert.equal(classify({ua:'iPhone',mobile:true}),'iphone')
 assert.equal(allows({ua:'iPhone',platform:'iPhone',mobile:true}),true)
 const nav={userAgent:linux.ua,platform:linux.platform,maxTouchPoints:5,userAgentData:{mobile:false,platform:'Android'}}
 assert.equal(allows(signals(nav,()=>false)),false)
})
test('DEVICE-01A · touch tablet hint or denied extra hints',async()=>{
 const touchPC={userAgent:windows.ua,platform:'Win32',maxTouchPoints:10}
 const read=fn=>globalThis.IslandDeviceAccess.admit({...touchPC,userAgentData:{getHighEntropyValues:fn}},()=>false)
 assert.equal(await read(async()=>({formFactors:['Tablet']})),false)
 assert.equal(await read(async()=>({formFactors:['Desktop']})),true)
 assert.equal(await read(async()=>{throw Error('unavailable')}),true)
})
test('DEVICE-01C · before admission only local classifier and entry scripts are discoverable',()=>{
 for(const file of ['index','demo','catalog','login/index','register/index','game/index','play/index','auth/callback/index']){
  const html=readFileSync(new URL('../'+file+'.html',import.meta.url),'utf8')
  const eager=html.replace(/<template\b[^>]*>[\s\S]*?<\/template>/g,'')
  assert.equal((eager.match(/<script/g)||[]).length,2,file)
  assert.match(eager,/device-access\.js[\s\S]+device-entry\.js/)
  assert.doesNotMatch(eager,/<(?:audio|img|iframe|video|canvas)|preload|stylesheet|location\.replace|asset-manifest/i)
 }
})
