import {button,disclosure,node,outdoors,portrait} from './social-ui.js?v=a40164323c022ab4'

import {Conversation} from './conversation.js?v=e448c987869d0c49'
import {SpeechClouds} from './speech.js?v=b460757190130398'

export class Encounters{
 clouds=new SpeechClouds(this)
 contacts=new Map()
 life=new AbortController()
 constructor(view){
  this.view=view
  const {signal}=this.life
  document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||e.isComposing||$('dialog[open]'))return
   if(this.chat?.escape(e))e.stopPropagation()
  },{capture:true,signal})
 }
 get link(){return this.view.link}
 get enabled(){return !!(this.link?.social&&this.view.player&&outdoors())}
 get incoming(){return this.current?.phase==='invite'&&this.current.side==='receiver'}
 get locked(){return !!this.current&&!this.incoming}
 get chatting(){return this.current?.phase==='chat'}
 guard(){
  if(!this.locked)return false
  notice(this.chatting?'Hãy bấm Kết thúc trước khi di chuyển.':'Hãy hủy cuộc gặp trước.')
  return true
 }
 manualCamera(){this.trackNext=false;this.chat?.manualCamera()}
 scene(){
  if(!this.link?.social||!this.view.player)return
  const outside=outdoors()
  if(this.link.outdoors!==outside){
   this.link.outdoors=outside
   if(!outside)this.reset()
   this.link.send('scene',{outdoors:outside})
  }
 }
 frame(f){
  if(!this.link.social||!f.active){if(this.contacts.size||this.current)this.reset();return}
  this.contacts=new Map((f.contacts||[]).map(([id,ticket,state])=>[id,{ticket,state}]))
  this.scene()
  this.clouds.prune()
  if(this.trackNext&&this.current?.phase==='approach'&&this.view.actor.trip){
   this.view.camera.track();this.trackNext=false
  }
 }
 // Tên nằm trên bản đồ, nên dùng cùng thứ tự bắt chuột với sprite.
 labelAt([x,y]){
  if(!outdoors())return
  for(const [actor,label] of this.view.engine.nameplates.labels){
   if(label.node.hidden||Math.abs(label.y-y)>26||label.y<y)continue
   if(Math.abs(label.x-x)<=label.node.offsetWidth/2+3)return actor
  }
 }
 get disclosure(){return disclosure}
 get menu(){return mapMenu.panel}
 hideMenu(){mapMenu.close(true)}
 refresh(){mapMenu.refresh()}
 place(){this.clouds.place()}
 canInvite(a,ticket){
  const contact=this.contacts.get(a.id)
  if(!this.enabled||this.pending||this.view.player?.action||a.action||this.view.switcher?.busy||this.view.roster.get(a.id)!==a||
   !ticket||contact?.ticket!==ticket||contact.state!=='free'||a===this.view.actor)return false
  return !this.current||this.current.phase==='approach'&&this.current.target===a.id&&dist(this.view.actor.position,a.position)<=12
 }
 invite(a,ticket){
  if(!this.canInvite(a,ticket))return
  const op=dist(this.view.actor.position,a.position)>12?'approach':'greet'
  this.issue(op,{target:a.id,ticket})
 }
 issue(op,fields){
  if(!this.enabled||this.pending)return
  this.pending=this.link.seq+1
  this.link.send(op,fields)
  this.refresh()
 }
 answer(accept){
  if(this.incoming)this.issue('answer',{meeting:this.current.meeting,accept})
 }
 halt(){
  if(!this.locked)return false
  this.issue(this.chatting?'endChat':'cancelMeet',{meeting:this.current.meeting})
  return true
 }
 controls(){
  const button=$('#mpCancel')
  const s=this.view.player?.action
  button.disabled=!!s&&!s.interruptible&&(!s.loop||s.limit!=null)
  if(s){
   button.hidden=false
   const text=button.disabled?'Đang hoàn tất hành động':'Dừng hành động'
   if(button.textContent!==text)button.textContent=text
   return
  }
  const mode=this.locked&&this.view.player?this.current.phase:''
  if(mode){
   button.hidden=mode==='chat'&&!!this.chat
   button.textContent=mode==='invite'?'✕ Hủy lời chào':mode==='chat'?'Kết thúc trò chuyện':'✕ Hủy gặp'
  }else if(button.textContent!=='✕ Hủy lệnh')button.textContent='✕ Hủy lệnh'
 }
 showInvite(f){
  const panel=this.banner=node(document.body,'section','gh ghInvite')
  if(!this.incoming){
   node(panel,'strong','','Đang chờ '+f.name+' chào lại…')
   node(panel,'small','',disclosure)
   return
  }
  const row=node(panel,'div','ghRow')
  portrait(row,f.model)
  const info=node(row,'div','ghInfo')
  node(info,'strong','',f.name+' đang chào bạn')
  node(info,'small','',disclosure)
  const actions=node(panel,'div','ghRow')
  button(actions,'Chào lại',()=>this.answer(true),'ghPrimary')
  button(actions,'Từ chối',()=>this.answer(false))
 }
 receive(f){
  if(f.seat!==this.link.seat||!this.link.social)return
  if(f.event==='problem'||f.event==='blocked'){
   if(f.event==='blocked')this.link.intent.clear()
   this.chat?.settle(f.seq)
   if(this.pending===f.seq)this.pending=0
   this.refresh();this.view.renderControls()
   return notice(f.message)
  }
  if(f.event==='speech'){
   if(!outdoors()||f.meeting&&this.current?.meeting!==f.meeting)return
   this.chat?.message(f)
   this.clouds.show(f)
   return
  }
  if(f.event==='closed'){
   if(f.meeting!==this.current?.meeting)return
   const arriving=this.current.phase==='approach'
   this.clear()
   if(!arriving||f.message)this.hideMenu()
   this.refresh();this.view.renderControls()
   if(f.message)notice(f.message)
   return
  }
  if(f.event!=='meeting'||!outdoors())return
  if(this.current?.phase==='chat'&&this.current.meeting===f.meeting)return
  this.pending=0
  this.trackNext=false
  this.current=f
  if(!this.incoming){
   this.link.intent.clear()
   this.view.approach=null
   this.view.camera.free()
  }
  this.banner?.remove();this.banner=null
  if(f.phase==='invite')this.showInvite(f)
  if(f.phase==='approach'){this.trackNext=true;if(this.view.actor.trip)this.view.camera.track()}
  else this.hideMenu()
  this.view.renderControls()
  if(f.phase==='chat'){
   this.clouds.clear()
   try{
    this.chat=new Conversation(this,f)
    this.view.renderControls()
    this.chat.focus(this.view.roster.get(f.target))
   }catch{
    notice(this.chat?'Bạn có thể tự chỉnh góc nhìn.':'Không mở được bảng. Bấm Kết thúc trò chuyện ở cuối màn hình.')
   }
  }
  this.refresh()
 }
 clear(){
  this.banner?.remove();this.banner=null
  const chat=this.chat
  this.chat=null
  if(this.current&&!this.incoming)this.view.camera.releaseFollow()
  this.current=null;this.pending=0
  chat?.close()
 }
 reset(){
  this.hideMenu()
  this.clouds.clear()
  this.clear()
  this.contacts.clear()
 }
 destroy(){this.reset();this.life.abort()}
}
