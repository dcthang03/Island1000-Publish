// DEVICE-02: open an explicit iPhone client; other handhelds keep the existing policy. No DOM, storage, screen dimensions or network.
;(()=>{
 'use strict'
 const handheld=/android|iphone|ipad|ipod|windows phone|windows ce|iemobile|webos|blackberry|bb10|kindle|silk\/|playbook|opera mini|opera mobi|mobile|tablet|fennec|symbian|kaios|harmonyos|openharmony|touchpad|palm os|nintendo|playstation|xbox|smart-tv|smarttv|tizen|visionos/i
 function classify({ua='',platform='',os='',mobile=false,touch=0,coarse=false,hoverless=false,fine=false,hover=false,forms=[]}={}){
  const device=[ua,platform,os].join(' ')
  if(/\biphone\b/i.test(device)&&! /ipad|ipod|android/i.test(device)&&!forms?.some?.(x=>/tablet|watch/i.test(x)))return 'iphone'
  if(mobile||handheld.test(device)||/^(ios|ipados)$/i.test(os)||
    Array.isArray(forms)&&forms.some(value=>/^(mobile|tablet|watch|automotive|xr|eink)$/i.test(value)))return 'mobile'
  const mac=/macintosh|macintel|mac os x|macos|macppc/i.test(device)
  // iPadOS can identify itself as MacIntel even with a keyboard and pointer.
  if(mac&&touch>1)return 'ipad'
  if(/windows nt|windows|win32|win64|wow64/i.test(device))return 'windows'
  if(mac)return 'mac'
  if(/linux|x11|cros|chrome os/i.test(device)){
   // Some Android desktop UAs look like Linux. Don't penalize touch PCs with a trackpad/mouse.
   if(touch>1&&coarse&&hoverless&&!fine&&!hover)return 'touch-only'
   return 'linux'
  }
  return 'unknown'
 }
 function signals(nav,match){
  const hints=nav.userAgentData
  return {ua:nav.userAgent,platform:nav.platform,os:hints?.platform,mobile:hints?.mobile,
   touch:nav.maxTouchPoints,coarse:match('(pointer: coarse)'),hoverless:match('(hover: none)'),
   fine:match('(any-pointer: fine)'),hover:match('(any-hover: hover)'),forms:hints?.formFactors}
 }
 const allows=s=>['windows','mac','linux','iphone'].includes(classify(s))
 async function admit(nav,match){
  const input=signals(nav,match)
  if(!allows(input))return false
  // Additional hint only when a touch device would otherwise start the game.
  // Unsupported/denied hints must not block startup. No identifiers are requested or stored.
  if(input.touch>0&&typeof nav.userAgentData?.getHighEntropyValues==='function'){
   let timer
   try{
    const extra=await Promise.race([nav.userAgentData.getHighEntropyValues(['formFactors']),
     new Promise(resolve=>{timer=setTimeout(resolve,180)})])
    if(extra?.formFactors)return allows({...input,forms:extra.formFactors})
   }catch{/* Use the low-entropy signals already collected. */}
   finally{clearTimeout(timer)}
  }
  return true
 }
 globalThis.IslandDeviceAccess=Object.freeze({signals,classify,allows,admit})
})()
