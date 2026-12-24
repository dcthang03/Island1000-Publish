// Loaded only by Pages. Keep release checks separate from Supabase and asset URLs.
;(()=>{
 'use strict'
 const {build,releaseRun}=document.documentElement.dataset
 if(!build||!/^https?:$/.test(location.protocol))return
 const initial=new URL(location.href),marker='diary_release',retryMarker='diary_retry'
 const requested=initial.searchParams.get(marker)
 const interval=12*60*1000,started=performance.now()
 const cameraKey='diary-island:update-view:'+location.pathname
 const callback=url=>/(?:[?&#])(?:access_token|refresh_token|id_token|token(?:_hash)?|code|password|error_description)=/i.test(url.search+url.hash)
 // A same-origin navigation can inherit activation from the Update click.
 // Only new interactions should cancel the camera handoff.
 let interacted=false,hidden=document.hidden
 let timer,controller,notice,latest,deferred,navigating=false,view
 const mark=()=>{interacted=true}
 for(const type of ['pointerdown','touchstart','keydown','input','submit','wheel','click']){
  addEventListener(type,mark,{capture:true,passive:true,once:true})
 }

 // A camera snapshot is a one-use handoff, never part of a public URL.
 if(requested&&!callback(initial)){
  try{
   view=JSON.parse(sessionStorage.getItem(cameraKey))
   if(requested===build)sessionStorage.removeItem(cameraKey)
  }catch{}
  if(requested===build){
   initial.searchParams.delete(marker)
   initial.searchParams.delete(retryMarker)
   history.replaceState(history.state,'',initial)
  }
 }
 window.restoreDiaryView=()=>{
  if(requested!==build||!view||view.target!==requested||interacted||typeof rendered==='undefined'||!rendered||
     visiting||draft||shared&&identity.current().phase==='loading')return
  const {pos,scale}=view
  view=null
  if(!Array.isArray(pos)||pos.length!==2||!pos.every(Number.isFinite)||!(scale>0&&scale<=cameraLimit()))return
  setCamera(pos,scale)
 }

 function busy(){
  if(typeof diaryWrites!=='undefined'&&diaryWrites>0)return true
  if(typeof draft!=='undefined'&&draft)return true
  if(document.querySelector('dialog[open],#blueprint:not([hidden]),#composer.writing,[contenteditable=true]'))return true
  return Array.from(document.querySelectorAll('textarea,.thread input,#stream input')).some(field=>field.value.length>0)
 }
 function promptUpdate(message='Diary Island đã có phiên bản mới.'){
  if(!notice){
   notice=document.createElement('section')
   notice.id='releaseNotice';notice.className='glass'
   notice.innerHTML='<span role="status"></span><div><button type="button" class="primary">Cập nhật</button><button type="button">Để sau</button></div>'
   notice.querySelector('button').onclick=()=>navigate(false)
   notice.querySelector('button:last-child').onclick=()=>{deferred=latest;notice.hidden=true}
   document.body.append(notice)
  }
  notice.querySelector('span').textContent=message
  notice.querySelector('button').textContent=requested===latest&&build!==latest?'Thử lại':'Cập nhật'
  notice.hidden=false
 }
 function navigate(automatic){
  const url=new URL(location.href)
  if(navigating||!latest||callback(url)||document.hidden)return
  if(busy())return promptUpdate('Hãy hoàn tất thao tác hoặc lưu nội dung trước khi cập nhật.')
  const key='diary-island:tried:'+latest
  try{
   if(automatic&&sessionStorage.getItem(key))return promptUpdate()
   sessionStorage.setItem(key,'1')
   if(!automatic&&typeof rendered!=='undefined'&&rendered&&!visiting){
    sessionStorage.setItem(cameraKey,JSON.stringify({target:latest,pos:camera.pos,scale:camera.scale}))
   }
  }catch{
   // With storage blocked, require a click. The URL marker also guards stale HTML.
   if(automatic)return promptUpdate()
  }
  // Always use a fresh navigation URL, including retries for the same target.
  // Do not clear localStorage, cookies, CacheStorage or other session data.
  url.searchParams.set(marker,latest)
  url.searchParams.set(retryMarker,nonce())
  navigating=true
  location.replace(url.href)
 }
 function nonce(){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
 async function check(opening=false){
  if(controller||navigating||hidden||document.hidden||navigator.onLine===false||callback(initial))return
  const request=controller=new AbortController()
  const timeout=setTimeout(()=>request.abort(),8000)
  try{
   // Fetch the canonical manifest with a unique URL to avoid stale edge caches.
   const response=await fetch('/version.json?check='+nonce(),{
    cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:request.signal
   })
   if(!response.ok)return
   const {buildId,sequence}=await response.json()
   if(request.signal.aborted||hidden||document.hidden||typeof buildId!=='string'||!/^[a-f0-9]{7,16}$/.test(buildId))return
   if(sequence&&Number(releaseRun)>sequence)return
   if(buildId===build){
    if(notice)notice.hidden=true
    latest=null
    // A newer deployment may supersede the originally requested target.
    if(requested&&requested!==build){
     const clean=new URL(location.href)
     clean.searchParams.delete(marker);clean.searchParams.delete(retryMarker)
     history.replaceState(history.state,'',clean)
     try{sessionStorage.removeItem(cameraKey)}catch{}
    }
    return
   }
   latest=buildId
   if(deferred===latest)return
   if(requested===latest&&build!==latest){
    return promptUpdate('Chưa tải được phiên bản mới. Hãy thử lại sau ít phút.')
   }
   if(opening&&!interacted&&!navigator.userActivation?.hasBeenActive&&!requested&&!initial.searchParams.has('build')&&
      performance.now()-started<12000&&!busy())navigate(true)
   else promptUpdate()
  }catch{/* Offline or incomplete deployment: keep the current page usable. */}
  finally{
   clearTimeout(timeout)
   if(controller===request)controller=null
  }
 }
 function stop(){
  hidden=true
  clearInterval(timer);timer=null
  controller?.abort();controller=null
 }
 function start(opening=false){
  if(document.hidden||timer||callback(initial))return
  hidden=false
  timer=setInterval(check,interval)
  check(opening)
 }
 document.addEventListener('visibilitychange',()=>document.hidden?stop():start())
 addEventListener('pagehide',stop)
 addEventListener('pageshow',event=>{if(event.persisted)start()})
 document.addEventListener('island:ready',()=>start(true),{once:true})
})()
