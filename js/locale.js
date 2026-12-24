'use strict'
globalThis.islandLocale=(()=>{
 const storage = 'diary.island.language'
 let lang='vi'
 try{if(localStorage.getItem(storage)==='en')lang='en'}catch{}
 const locale=()=>lang==='vi'?'vi-VN':'en-GB'
 const {en}=islandStrings
 const lookup=s=>Object.hasOwn(en,s)?en[s]:s
 const prefixes=['Tặng $0.01 cho ','Thông tin nhân vật · ','Đang thực hiện · ','Ngoại hình · ','Chủ nhà · ',
  'Trò chuyện với ','Chào mừng trở về nhà, ','Nhà số ','Cư dân #','Cài đặt âm thanh · ','Bình luận · ',
  'Đang kết nối lại ','Đang chờ máy chủ ','Cỡ ','Mở · ','Đã chọn ','Đã xây xong nhà ']
 function text(s){
  if(lang==='vi'||!s||typeof s!=='string')return s
  const k=s.trim()
  if(!k)return s
  let value=lookup(k)
  if(value===k){
   const start=prefixes.find(v=>k.startsWith(v))
   if(start)value=lookup(start.trim())+(start.endsWith(' ')?' ':'')+k.slice(start.length)
   else if(/^MP-[A-Z]+ · /.test(k))value=k.replace(/^(MP-[A-Z]+ · )(.+)$/,(_,code,note)=>code+lookup(note))
   else if(/^Cư dân [0-9]+$/.test(k))value=k.replace('Cư dân ','Resident ')
   else value=k.replace(/^Trang (\d+) trên (\d+)$/,'Page $1 of $2')
    .replace(/^Đang chờ (.+) chào lại…$/,'Waiting for $1 to greet you back…')
    .replace(/ đang chào bạn$/,' is greeting you').replace(/ chưa tiện trò chuyện\.$/,' is unavailable to chat.')
    .replace(/ · Cư dân #(?=\d)/,' · Resident #').replace(/ · Đảo chung$/,' · Shared island')
    .replace(/ tin mới ↓$/,' new messages ↓').replace(/ · Cần rút gọn$/,' · Shorten message')
    .replace(/ người trực tuyến, mở danh sách$/,' online, open list').replace(/, mở chẩn đoán Internet$/,', open network diagnostics')
    .replace(/ · cấu hình$/,' · settings').replace(/^(.*) · (\d+)$/,(_,label,n)=>lookup(label)+' · '+n)
  }
  return value===k?s:s.replace(k,()=>value)
 }
 // Retain source per text/attribute, including text replaced by live views.
 // Never read or rewrite a form value, chat line, post, name or NPC response.
 const original=new WeakMap()
 const attributes=['title','placeholder','aria-label','aria-description']
 const exclude='script,style,svg,noscript,[translate=no],.characterNameplate,.ghWords,.ghFinal,.ghGoodbye,.nt-head strong,.nt-head small,.npc-dialog [role=log] p:not(.nt-typing),.byline strong,.replies strong,#stream article p,.thought,#houseTitle,#captainName,blockquote,#mpList>div>span:first-child,#accountEmail,#characterChoices button span,[dir=auto]:not(input,textarea,#residentBio)'
 function patch(node,key){
  const el=key?node:node.parentElement
  if(!el||el.closest(exclude))return
  const value=key?node.getAttribute(key):node.data
  if(!value)return
  const cache=original.get(node),prior=cache?.[key]
  const source=prior?.output===value?prior.source:value
  const output=text(source)
  if(output===value)return
  if(!cache)original.set(node,{[key]:{source,output}})
  else cache[key]={source,output}
  if(key)node.setAttribute(key,output)
  else node.data=output
 }
 function visit(root){
  if(root.nodeType===3)return patch(root,'')
  if(root.nodeType!==1||root.matches(exclude))return
  for(const k of attributes)if(root.hasAttribute(k))patch(root,k)
  for(const child of root.childNodes)visit(child)
 }
 const observer=new MutationObserver(list=>{
  if(lang!=='en')return
  for(const change of list){
   if(!change.target.isConnected)continue
   if(change.type==='attributes')patch(change.target,change.attributeName)
   else if(change.type==='characterData')patch(change.target,'')
   else for(const child of change.addedNodes)if(child.isConnected)visit(child)
  }
 })
 function watch(){
  observer.disconnect()
  if(lang==='en')observer.observe(document.documentElement,{attributes:true,attributeFilter:attributes,
   characterData:true,childList:true,subtree:true})
 }
 function dates(){
  const address=document.getElementById('address')
  if(address?.dataset.house)houseAddress(address)
  for(const el of document.querySelectorAll('time[datetime]')){
   const d=new Date(el.dateTime)
   if(Number.isFinite(+d))el.textContent=postTime.format(d)+' · '+postDate.format(d)
  }
  for(const el of document.querySelectorAll('[data-joined]'))el.textContent='#'+el.dataset.number+(lang==='en'?' · Joined ':' · Gia nhập ')+new Date(el.dataset.joined).toLocaleDateString(locale())
  for(const el of document.querySelectorAll('[data-date]'))el.textContent=new Date(el.dataset.date).toLocaleDateString(locale())
 }
 function houseAddress(el){
  const date=el.dataset.since
  el.textContent=(lang==='en'?'House no. ':'Nhà số ')+el.dataset.house+
   (date?(lang==='en'?'  ·  Since ':'  ·  Từ ')+new Date(date).toLocaleDateString(locale()):'')
 }
 function select(next){
  if(!['vi','en'].includes(next))return
  lang=next
  try{localStorage.setItem(storage,next)}catch{}
  observer.disconnect()
  document.documentElement.lang=next
  if(document.getElementById('mpDebug'))document.getElementById('mpDebug').lang=next
  visit(document.title&&document.querySelector('title')||document.body)
  visit(document.body)
  dates()
  watch()
  dispatchEvent(new Event('languagechange'))
 }
 const flags={
  vi:'<rect width="60" height="36" fill="#d92128"/><path fill="#ffdf25" d="M30 5l3 9h10l-8 6 3 10-8-6-8 6 3-10-8-6h10z"/>',
  en:'<rect width="60" height="36" fill="#173778"/><path d="M0 0l60 36M60 0 0 36" stroke="white" stroke-width="8"/><path d="M0 0l60 36M60 0 0 36" stroke="#c8102e" stroke-width="3"/><path d="M30 0v36M0 18h60" stroke="white" stroke-width="12"/><path d="M30 0v36M0 18h60" stroke="#c8102e" stroke-width="7"/>'
 }
 const icon=key=>'<svg viewBox="0 0 60 36" aria-hidden="true" stroke="none">'+flags[key]+'</svg>'
 function mount(host){
  const picker=document.createElement('div')
  picker.className='languagePicker'
  picker.translate=false
  picker.innerHTML='<button type="button" class="glass" aria-expanded="false" aria-haspopup="menu"></button><div role="menu" class="glass" hidden></div>'
  host.append(picker)
  const trigger=picker.firstElementChild,menu=picker.lastElementChild
  const close=()=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false')}
  const open=()=>{menu.hidden=false;trigger.setAttribute('aria-expanded','true');menu.querySelector('[aria-checked=true]').focus()}
  const names={vi:'Tiếng Việt',en:'English'}
  for(const key of ['vi','en']){
   const b=document.createElement('button')
   b.type='button';b.setAttribute('role','menuitemradio')
   b.dataset.language=key;b.lang=key;b.innerHTML=icon(key)+names[key]
   b.onclick=()=>{close();select(key);trigger.focus()}
   menu.append(b)
  }
  const paint=()=>{
   trigger.title=(lang==='en'?'Language':'Ngôn ngữ')+' · '+names[lang]
   trigger.setAttribute('aria-label',trigger.title)
   trigger.textContent=lang.toUpperCase()
   for(const b of menu.children)b.setAttribute('aria-checked',String(b.dataset.language===lang))
  }
  paint()
  addEventListener('languagechange',paint)
  trigger.onclick=()=>menu.hidden?open():close()
  picker.onkeydown=e=>{
   e.stopPropagation()
   if(e.key==='Escape'){e.preventDefault();close();trigger.focus()}
   if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
    e.preventDefault()
    if(menu.hidden)return open()
    const first=menu.firstElementChild
    ;(e.key==='Home'||e.key!=='End'&&document.activeElement!==first?first:menu.lastElementChild).focus()
   }
  }
  document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target))close()},true)
  picker.onfocusout=e=>{if(!picker.contains(e.relatedTarget))close()}
  // Modal dialogs make the rest of the page inert. Move the same picker
  // into the top dialog and back, without rebuilding the underlying form.
  for(const name of ['pointerdown','pointerup','click','dblclick','wheel','contextmenu'])picker.addEventListener(name,e=>e.stopPropagation())
  const place=()=>{
   const parent=Array.from(document.querySelectorAll('dialog[open]')).at(-1)||host
   if(picker.parentNode!==parent){close();parent.append(picker)}
  }
  new MutationObserver(place).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
 }
 document.documentElement.lang=lang
 watch()
 document.addEventListener('island:ready',()=>select(lang),{once:true})
 return {mount,text,select,houseAddress,get lang(){return lang},get locale(){return locale()}}
})()
