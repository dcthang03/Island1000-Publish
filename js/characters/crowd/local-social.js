import {node,button,outdoors} from './social-ui.js?v=4732ba08501ebbf8'

// A deliberately public composer; nothing is broadcast until Send/Enter.
// Spirit-enabled automatic AI is opt-in, never a wallet-priced turn.
export class LocalSocialUI{
 constructor(view){
  this.view=view;this.enabled=false
  const root=this.root=node(document.body,'section','localSocial')
  root.id='localSocial';root.hidden=true
  root.setAttribute('aria-label','Local Chat')
  this.toggle=button(root,'💬 Chat',()=>this.open())
  const panel=this.panel=node(root,'div','localSocialPanel');panel.hidden=true
  const bar=node(panel,'div','localSocialBar')
  this.title=node(bar,'strong','','Local Chat')
  this.closeButton=button(bar,'×',()=>this.close())
  this.closeButton.setAttribute('aria-label','Close local chat')
  this.hint=node(panel,'small','','Công khai cho cư dân ở gần.')
  const form=node(panel,'form','localSocialForm')
  this.input=node(form,'input');this.input.maxLength=240;this.input.autocomplete='off'
  this.input.setAttribute('aria-label','Local message');this.input.enterKeyHint='send'
  this.send=node(form,'button','','Gửi');this.send.type='submit'
  const opt=node(panel,'label','localSocialAI')
  this.ai=node(opt,'input');this.ai.type='checkbox'
  this.aiLabel=node(opt,'span','','Cho phép AI trả lời (dùng Spirit)')
  this.status=node(panel,'small','localSocialStatus');this.status.setAttribute('role','status')
  form.onsubmit=e=>{e.preventDefault();this.submit()}
  this.input.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();this.close()}
   if(e.key==='Enter'&&e.isComposing)e.preventDefault()
  }
  for(const event of ['keydown','keyup','keypress','pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu','wheel'])
   root.addEventListener(event,e=>e.stopPropagation())
  addEventListener('keydown',e=>{
   if(e.key!=='Enter'||e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||
      e.target?.closest?.('input,textarea,select,button,[contenteditable=true]')||!this.available())return
   e.preventDefault();this.open()
  })
  const viewport=()=>{if(!this.panel.hidden&&window.visualViewport)root.style.setProperty('--local-keyboard',Math.max(0,window.innerHeight-window.visualViewport.height-window.visualViewport.offsetTop)+'px')}
  window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport)
 }
 available(){
  const v=this.view
  return this.enabled&&!!v.player&&v.link?.online&&v.link.active&&v.link.outdoors&&outdoors()&&
   !v.chat.session&&!v.chat.starting&&!v.chat.box&&!v.encounters.current&&!v.encounters.pending&&!$('dialog[open]')&&!v.player.action
 }
 configure(f){this.enabled=f.enabled===true;this.allowAI=f.aiEnabled===true;this.sync()}
 sync(){
  const show=this.available()
  this.root.hidden=!show
  if(!show&&!this.panel.hidden)this.close(true)
  this.ai.disabled=!this.allowAI
  if(!this.allowAI)this.ai.checked=false
  if(!this.view.link?.online||!this.view.link.active){this.input.value='';this.ai.checked=false;this.pending=null}
  this.localize()
 }
 localize(){
  const en=islandLocale.lang==='en'
  this.title.textContent=en?'Local Chat':'Trò chuyện gần'
  this.toggle.textContent=en?'💬 Chat':'💬 Chat gần'
  this.hint.textContent=en?'Public: nearby residents can read your message.':'Công khai: cư dân ở gần có thể đọc.'
  this.aiLabel.textContent=en?'Allow AI replies (uses Spirit)':'Cho phép AI trả lời (dùng Spirit)'
  this.input.placeholder=en?'Say something…':'Nói gì đó…'
  this.send.textContent=en?'Send':'Gửi'
 }
 open(){
  if(!this.available())return
  this.panel.hidden=false;this.toggle.hidden=true
  this.input.focus({preventScroll:true})
 }
 close(clear=false){
  this.panel.hidden=true;this.toggle.hidden=false;this.input.blur();this.root.style.removeProperty('--local-keyboard')
  if(clear){this.input.value='';this.status.textContent='';this.pending=null;this.send.disabled=false}
 }
 reset(){this.enabled=false;this.allowAI=false;this.ai.checked=false;this.close(true);this.root.hidden=true}
 submit(){
  const text=this.input.value.trim()
  if(this.pending||!text||!this.available())return
  const seq=this.view.link.send('localChat',{text,language:islandLocale.lang==='en'?'en':'vi',ai:this.ai.checked&&this.allowAI})
  if(!seq)return
  this.pending=seq;this.send.disabled=true
  clearTimeout(this.timer);this.timer=setTimeout(()=>{if(this.pending===seq){this.pending=null;this.send.disabled=false;this.status.textContent='Chưa nhận xác nhận. Không tự gửi lại.'}},5000)
 }
 receive(f){
  if(f.code==='ai_unavailable'){this.status.textContent=islandLocale.lang==='en'?'NPC cannot reply right now.':'NPC chưa thể trả lời lúc này.';return}
  if(this.pending!==f.seq)return
  clearTimeout(this.timer);this.pending=null;this.send.disabled=false
  const en=islandLocale.lang==='en'
  const messages={sent:en?'Sent nearby.':'Đã nói với khu vực gần.',rate:en?'Please wait before sending again.':'Hãy đợi một chút trước khi gửi tiếp.',duplicate:en?'Duplicate message.':'Tin nhắn vừa được gửi.',invalid:en?'Please shorten your message.':'Hãy rút gọn tin nhắn.',unavailable:en?'Local chat is unavailable.':'Chưa thể trò chuyện gần.'}
  this.status.textContent=messages[f.code]||messages.unavailable
  if(f.code==='sent')this.input.value=''
 }
}
