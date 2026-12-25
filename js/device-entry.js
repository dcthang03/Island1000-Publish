// Only this file and the device classifier run before admission.
;(async()=>{
 'use strict'
 const entryRoot=new URL('../',document.currentScript.src)
 const templates=document.querySelectorAll('template[data-device]')
 const mobile=document.getElementById('exclusive')
 const desktop=document.getElementById('gameplay')
 templates.forEach(node=>node.remove())
 const copy={
  en:['Some worlds deserve a bigger screen.',
   'Diary Island is thoughtfully designed for desktop computers, where every little detail can be fully appreciated.',
   'We look forward to welcoming you to the island on your computer.',
   'Your island awaits.'],
  vi:['Một số thế giới xứng đáng được trải nghiệm trên màn hình lớn hơn.',
   'Diary Island được thiết kế dành riêng cho máy tính, nơi bạn có thể tận hưởng trọn vẹn từng chi tiết nhỏ của hòn đảo.',
   'Hẹn gặp bạn trên máy tính.',
   'Hòn đảo vẫn đang chờ bạn.']
 }
 function welcome(){
  const language=(navigator.language||'').toLowerCase().split(/[-_]/)[0]
  const lang=Object.prototype.hasOwnProperty.call(copy,language)?language:'en'
  const [title,description,returning,signoff]=copy[lang]
  document.documentElement.lang=lang
  document.title='Diary Island · '+title
  document.documentElement.style.cssText='background-color:#092e36;color:#fff8e9'
  document.body.className='desktop-exclusive'
  const style=mobile.content.querySelector('link')
  document.body.hidden=true
  styleReady(style).catch(()=>{}).finally(()=>{document.body.hidden=false})
  document.body.innerHTML='<main aria-labelledby="invitation">'+
   '<header><span class="compass" aria-hidden="true"></span>DIARY ISLAND</header>'+
   '<section><h1 id="invitation">'+title+'</h1><div class="tide" aria-hidden="true"><i></i></div>'+
   '<p>'+description+'</p><p>'+returning+'</p><em>'+signoff+'</em></section>'+
   '<footer><a href="https://rivebase.com/" rel="noreferrer">rivebase.com</a></footer></main>'
 }
 function redirect(entry){
  const url=new URL('/',location.origin)
  url.search=location.search
  url.hash=location.hash
  if(entry==='login'||entry==='register')url.searchParams.set('entry',entry)
  if(entry==='catalog')url.searchParams.set('build','library')
  location.replace(url.href)
 }
 function styleReady(link){
  return new Promise((resolve,reject)=>{
   link.onload=resolve
   link.onerror=reject
   document.head.append(link)
  })
 }
 async function start(){
  const content=desktop.content
  const scripts=[...content.querySelectorAll('script[src]')].filter(tag=>{
   if(globalThis.IslandEntryAuthClient&&new URL(tag.getAttribute('src'),location.href).pathname.endsWith('/data/supabase.js')){tag.remove();return false}
   return true
  })
  const styles=[...content.querySelectorAll('link[rel=stylesheet]')]
  // Allow parallel downloads, but preserve the original order and currentScript metadata.
  for(const tag of scripts){
   const preload=document.createElement('link')
   preload.rel='preload';preload.as='script';preload.href=tag.getAttribute('src')
   document.head.append(preload)
   tag.remove()
  }
  const ready=Promise.all(styles.map(styleReady))
  document.body.append(content)
  await ready
  for(const tag of scripts){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    for(const attr of tag.attributes)script.setAttribute(attr.name,attr.value)
    script.async=false
    script.onload=resolve
    script.onerror=reject
    document.head.append(script)
   })
  }
  document.dispatchEvent(new Event('island:ready'))
 }
 const policy=globalThis.IslandDeviceAccess
 if(!policy||!await policy.admit(navigator,q=>globalThis.matchMedia?.(q).matches===true)){
  welcome()
  return
 }
 const device=policy.classify(policy.signals(navigator,q=>globalThis.matchMedia?.(q).matches===true))
 if(device==='iphone')document.body.dataset.device='iphone'
 const entry=document.body.dataset.entry
 if(!desktop){redirect(entry);return}
 if(entry==='catalog'&&location.protocol!=='file:'&&new URLSearchParams(location.search).get('mode')!=='local'){
  redirect(entry)
  return
 }
 async function open(){
  // Local development remains available; hosted routes cannot bypass login via a query parameter.
  if(/^https?:$/.test(location.protocol)&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src=new URL('js/auth-gate.js?v=a11ae2763443b8a3',entryRoot).href
    script.onload=resolve;script.onerror=reject;document.head.append(script)
   })
   await globalThis.IslandLoginGate.admit()
  }
  await start()
 }
 open().catch(()=>{
  const status=document.getElementById('busy')
  if(status){status.hidden=false;status.textContent='Chưa tải được Diary Island. Hãy tải lại trang.'}
  else{const message=document.createElement('p');message.textContent='Chưa tải được trang đăng nhập. Hãy tải lại trang.';message.setAttribute('role','alert');document.body.append(message)}
 })
})()
