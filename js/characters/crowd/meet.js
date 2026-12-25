import {button,disclosure,node,outdoors,portrait} from './social-ui.js?v=d716b2efc619f43c'

import {Conversation} from './conversation.js?v=58c3bf8dd15cb3ec'
import {SpeechClouds} from './speech.js?v=924c3c6568899b03'

export class Encounters{
 clouds=new SpeechClouds(this)
 contacts=new Map()
 life=new AbortController()
 constructor(view){
  this.view=view
  const {signal}=this.life
  document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||e.isComposing||$('dialog[open]'))return
   if(!e.target.closest('.languagePicker')&&this.chat?.escape(e))e.stopPropagation()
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
  if(this.chat?.money&&!this.chat.money.valid())this.chat.money.render()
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
 // Dùng cùng điều kiện cho tooltip và thời điểm nhấn. Chỉ máy chủ chuyển từ đi bộ sang mời.
 greeting(a,ticket){
  const v=this.view,contact=this.contacts.get(a.id)
  if(!this.enabled||!this.link.online||!this.link.outdoors||v.roster.get(a.id)!==a)
   return ['disabled','Chưa thể giao tiếp']
  if(a===v.player)return ['disabled','Đây là nhân vật của bạn']
  if(this.current?.phase==='approach'&&this.current.target===a.id)return ['approaching','Đang tiếp cận']
  if(this.pending||this.current||v.player.action||v.chat?.session||v.chat?.starting)return ['busy','Bạn đang bận']
  if(a.action||contact&&contact.state!=='free')return ['busy','Người chơi đang bận']
  if(!ticket||contact?.ticket!==ticket)return ['disabled',a.controllerMode==='None'?'Người chơi ngoại tuyến':'Chưa thể giao tiếp']
  return ['available',dist(v.player.position,a.position)<=12?'Xin chào':'Đi đến nói chuyện']
 }
 invite(a,ticket){
  if(this.greeting(a,ticket)[0]!=='available')return
  const op=dist(this.view.player.position,a.position)>12?'approach':'greet'
  this.issue(op,{target:a.id,ticket,...(this.link.hud===2?{autoGreet:true}:{})})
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
  }else if(button.textContent!==islandLocale.text('✕ Hủy lệnh'))button.textContent=islandLocale.text('✕ Hủy lệnh')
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
  if(f.event==='payment'||f.event==='credit')return islandWallet.receive(f,this.current)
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
