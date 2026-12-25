import {node,button,outdoors} from './social-ui.js?v=4732ba08501ebbf8'
import {Conversation} from './conversation.js?v=d1f7ee84970c4f12'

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
   if(v.chat.session&&v.chat.box){e.preventDefault();this.chat?.focusInput();return}
   if(v.encounters.chatting&&peer&&v.encounters.enabled&&v.link.online&&!peer.money?.box){
    e.preventDefault();peer.focusInput();return
   }
   if(this.available()){e.preventDefault();this.open()}
  },{signal:this.life.signal})
 }
 canReadNearby(){
  const v=this.view
  return this.enabled&&!v.buildings?.own&&!!v.player&&v.link?.online&&v.link.active&&v.link.outdoors&&outdoors()
 }
 available(){
  const v=this.view
  return this.canReadNearby()&&!v.chat.session&&!v.chat.starting&&!v.chat.box&&!v.encounters.current&&!v.encounters.pending&&!$('dialog[open]')&&!v.player.action
 }
 configure(f){
  this.enabled=f.enabled===true;this.allowAI=f.aiEnabled===true
  if(!this.enabled){
   this.history=[];this.seen.clear()
   for(const row of this.chat?.log.querySelectorAll('[data-scope="nearby"]')||[])row.remove()
   if(!this.chat?.id&&!this.chat?.npc)this.opened=false
  }
  this.sync()
 }
 sync(){
  const v=this.view
  if(!v.link?.online||!v.link.active){this.clear();return}
  const available=this.available(),paired=!!this.chat?.id&&v.encounters.chatting,npc=!!this.chat?.npc&&!!v.chat.session
  this.root.hidden=!available||this.opened===true
  if(this.chat){
   this.chat.panel.hidden=!(npc||paired||available&&this.opened)
   this.chat.ai.disabled=!this.allowAI
   if(!this.allowAI)this.chat.ai.checked=false
   // Do not reset the user's channel preference during normal frames.
   this.chat.measure()
  }
 }
 ensure(){
  if(!this.chat){
   this.chat=new Conversation(this.view.encounters,this)
   for(const f of this.history)this.chat.line(f,f.mine)
   this.chat.latest()
  }
  return this.chat
 }
 open(focus=true){
  if(!this.available())return
  const chat=this.ensure()
  this.opened=true
  this.sync()
  if(focus)chat.focusInput()
 }
 close(){
  if(this.chat?.id||this.chat?.npc)return
  this.opened=false
  this.chat?.clearDraft()
  this.sync()
 }
 startPair(f){
  const chat=this.ensure()
  chat.attachPair(f)
  this.opened=true
  this.sync()
  return chat
 }
 endPair(chat){
  if(chat!==this.chat)return
  chat.detachPair()
  this.opened=this.enabled
  this.sync()
 }
 startNpc(npc,actor){
  const chat=this.ensure()
  chat.attachNpc(npc,actor)
  this.opened=true
  this.sync()
  return chat
 }
 endNpc(npc){
  if(this.chat?.npc!==npc)return
  this.chat.detachNpc(npc)
  this.opened=this.enabled
  this.sync()
 }
 clear(){
  if(this.chat?.npc)this.chat.npc.reset()
  this.opened=false
  this.chat?.destroy();this.chat=null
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
  if(!this.canReadNearby()||f.visibility!=='public'||!f.text||!f.messageId||this.seen.has(f.messageId)||f.speaker===this.view.actor?.id)return
  if(this.chat?.id&&f.participant&&f.speaker===this.chat.pair?.target)return
  const a=this.view.roster.get(f.speaker)
  if(!a)return
  this.seen.add(f.messageId)
  if(this.seen.size>300)this.seen.delete(this.seen.values().next().value)
  this.add({name:a.displayName,text:f.text,visibility:'public',mine:false})
 }
 submit(text,chat){
  if(this.pending||chat!==this.chat||chat.id||chat.npc||!this.available())return
  const link=this.view.link
  const seq=link.seq+1
  const fields={text,language:islandLocale.lang==='en'?'en':'vi',ai:chat.ai.checked&&this.allowAI===true}
  if(link.packet&&new TextEncoder().encode(JSON.stringify(link.packet('localChat',fields,seq))).byteLength>1024){
   chat.status.textContent=islandLocale.lang==='en'?'Please shorten your message.':'Hãy rút gọn tin nhắn.';return
  }
  const sent=link.send('localChat',fields)
  if(!sent)return
  this.pending={seq:sent,text,chat,epoch:chat.epoch}
  chat.measure()
  chat.status.textContent=''
  clearTimeout(this.timer)
  this.timer=setTimeout(()=>{
   if(this.pending?.seq!==sent)return
   const pending=this.pending;this.pending=null
   if(this.chat===chat&&!chat.id&&!chat.npc&&chat.epoch===pending.epoch){chat.measure();chat.status.textContent=islandLocale.lang==='en'?'Not confirmed. No automatic resend.':'Chưa nhận xác nhận. Không tự gửi lại.'}
  },5000)
 }
 receive(f){
  const en=islandLocale.lang==='en'
  if(f.code==='ai_unavailable'){
   if(this.chat&&!this.chat.id&&!this.chat.npc)this.chat.status.textContent=en?'NPC cannot reply right now.':'NPC chưa thể trả lời lúc này.'
   return
  }
  const pending=this.pending
  if(!pending||pending.seq!==f.seq)return
  clearTimeout(this.timer);this.pending=null
  const chat=this.chat
  if(f.code==='sent'&&this.enabled)this.add({name:'',text:pending.text,visibility:'public',mine:true})
  if(!chat)return
  // Never clear newly typed text, or the draft of a changed channel.
  const same=chat===pending.chat&&!chat.id&&!chat.npc&&chat.epoch===pending.epoch
  if(f.code==='sent'&&same&&chat.input.value.normalize('NFC').trim()===pending.text)chat.input.value=''
  chat.measure()
  const messages={sent:en?'Sent nearby.':'Đã nói với khu vực gần.',rate:en?'Please wait before sending again.':'Hãy đợi một chút trước khi gửi tiếp.',duplicate:en?'Duplicate message.':'Tin nhắn vừa được gửi.',invalid:en?'Please shorten your message.':'Hãy rút gọn tin nhắn.',unavailable:en?'Local chat is unavailable.':'Chưa thể trò chuyện gần.'}
  if(same)chat.status.textContent=messages[f.code]||messages.unavailable
 }
}

