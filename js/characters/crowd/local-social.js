import {node,button,outdoors} from './social-ui.js?v=4732ba08501ebbf8'
import {Conversation} from './conversation.js?v=582608ef16064063'

// Nearby and private meetings use Conversation, never two simultaneous editors.
// Public nearby history is transient; private messages and drafts never enter it.
export class LocalSocialUI{
 history=[];seen=new Set()
 constructor(view){
  this.view=view;this.enabled=false;this.life=new AbortController()
  const root=this.root=node(document.body,'section','localSocial')
  root.id='localSocial';root.hidden=true
  root.setAttribute('aria-label','Chat')
  this.toggle=button(root,'💬 Chat',()=>this.open())
  addEventListener('keydown',e=>{
   if(e.key!=='Enter'||e.repeat||e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.defaultPrevented||
      e.target?.closest?.('input,textarea,select,button,[contenteditable=true]')||$('dialog[open]'))return
   const v=this.view,peer=v.encounters.chat
   if(v.encounters.chatting&&peer&&v.encounters.enabled&&v.link.online&&!peer.money?.box){
    e.preventDefault();peer.focusInput();return
   }
   if(this.available()){e.preventDefault();this.open()}
  },{signal:this.life.signal})
 }
 available(){
  const v=this.view
  return this.enabled&&!v.buildings?.own&&!!v.player&&v.link?.online&&v.link.active&&v.link.outdoors&&outdoors()&&
   !v.chat.session&&!v.chat.starting&&!v.chat.box&&!v.encounters.current&&!v.encounters.pending&&!$('dialog[open]')&&!v.player.action
 }
 configure(f){this.enabled=f.enabled===true;this.allowAI=f.aiEnabled===true;this.sync()}
 sync(){
  const v=this.view
  if(!this.enabled||!v.link?.online||!v.link.active){this.clear();return}
  const available=this.available()
  if(v.encounters.chatting)this.resumeNear=true
  if(!available&&this.chat){
   if(v.encounters.current||v.encounters.pending)this.resumeNear=true
   this.close()
  }
  if(available&&this.resumeNear){this.resumeNear=false;this.open(false)}
  this.root.hidden=!available||!!this.chat
  if(this.chat){
   this.chat.ai.disabled=!this.allowAI
   if(!this.allowAI)this.chat.ai.checked=false
  }
 }
 open(focus=true){
  if(!this.available())return
  if(!this.chat){
   this.chat=new Conversation(this.view.encounters,null,this)
   this.chat.ai.disabled=!this.allowAI
   this.chat.ai.checked=false
   for(const f of this.history)this.chat.line(f,f.mine)
   this.chat.latest()
  }
  this.root.hidden=true
  if(focus)this.chat.focusInput()
 }
 close(){
  const chat=this.chat
  this.chat=null
  chat?.close()
  this.root.hidden=!this.available()
 }
 clear(){
  this.resumeNear=false
  this.close()
  this.root.hidden=true
  clearTimeout(this.timer)
  this.pending=null
  this.history=[];this.seen.clear()
 }
 reset(){this.enabled=false;this.allowAI=false;this.clear()}
 destroy(){this.reset();this.life.abort();this.root.remove()}
 add(f){
  this.history.push(f)
  if(this.history.length>100)this.history.shift()
  this.chat?.line(f,!!f.mine)
 }
 hear(f){
  // Only validated, actually delivered public speech. Never a private transcript.
  if(!this.available()||f.visibility!=='public'||!f.text||!f.messageId||this.seen.has(f.messageId)||f.speaker===this.view.actor?.id)return
  const a=this.view.roster.get(f.speaker)
  if(!a)return
  this.seen.add(f.messageId)
  if(this.seen.size>300)this.seen.delete(this.seen.values().next().value)
  this.add({name:a.displayName,text:f.text,visibility:'public',mine:false})
 }
 submit(text,chat){
  if(this.pending||chat!==this.chat||!this.available())return
  const link=this.view.link
  const seq=link.seq+1
  const fields={text,language:islandLocale.lang==='en'?'en':'vi',ai:chat.ai.checked&&this.allowAI===true}
  if(link.packet&&new TextEncoder().encode(JSON.stringify(link.packet('localChat',fields,seq))).byteLength>1024){
   chat.status.textContent=islandLocale.lang==='en'?'Please shorten your message.':'Hãy rút gọn tin nhắn.';return
  }
  const sent=link.send('localChat',fields)
  if(!sent)return
  this.pending={seq:sent,text,chat}
  chat.measure()
  chat.status.textContent=''
  clearTimeout(this.timer)
  this.timer=setTimeout(()=>{
   if(this.pending?.seq!==sent)return
   this.pending=null
   if(this.chat===chat){chat.measure();chat.status.textContent=islandLocale.lang==='en'?'Not confirmed. No automatic resend.':'Chưa nhận xác nhận. Không tự gửi lại.'}
  },5000)
 }
 receive(f){
  const en=islandLocale.lang==='en'
  if(f.code==='ai_unavailable'){
   if(this.chat)this.chat.status.textContent=en?'NPC cannot reply right now.':'NPC chưa thể trả lời lúc này.'
   return
  }
  const pending=this.pending
  if(!pending||pending.seq!==f.seq)return
  clearTimeout(this.timer);this.pending=null
  const chat=this.chat
  if(f.code==='sent')this.add({name:'',text:pending.text,visibility:'public',mine:true})
  if(!chat)return
  // Never clear newly typed text, or the draft of a changed channel.
  if(f.code==='sent'&&chat===pending.chat&&chat.input.value.normalize('NFC').trim()===pending.text)chat.input.value=''
  chat.measure()
  const messages={sent:en?'Sent nearby.':'Đã nói với khu vực gần.',rate:en?'Please wait before sending again.':'Hãy đợi một chút trước khi gửi tiếp.',duplicate:en?'Duplicate message.':'Tin nhắn vừa được gửi.',invalid:en?'Please shorten your message.':'Hãy rút gọn tin nhắn.',unavailable:en?'Local chat is unavailable.':'Chưa thể trò chuyện gần.'}
  if(chat===pending.chat)chat.status.textContent=messages[f.code]||messages.unavailable
 }
}
