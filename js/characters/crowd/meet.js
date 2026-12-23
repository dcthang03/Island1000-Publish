import {anchor,button,disclosure,node,outdoors,portrait} from './social-ui.js?v=a40164323c022ab4'
import {inspect as inspectCaptain} from '../preview.js?v=86099dff90476e0c'

import {Conversation} from './conversation.js?v=e448c987869d0c49'
import {SpeechClouds} from './speech.js?v=d5c8a53512fc54ae'

export class Encounters{
 clouds=new SpeechClouds(this)
 contacts=new Map()
 life=new AbortController()
 constructor(view){
  this.view=view
  const {signal}=this.life
  document.addEventListener('pointerdown',e=>{
   if(this.menu&&!this.menu.contains(e.target))this.hideMenu()
  },{capture:true,signal})
  document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||e.isComposing||$('dialog[open]'))return
   if(this.menu){this.hideMenu();e.stopPropagation()}
   else if(this.chat?.escape(e))e.stopPropagation()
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
  this.refresh()
 }
 // Tên nằm trên bản đồ, nên dùng cùng thứ tự bắt chuột với sprite.
 labelAt([x,y]){
  if(!this.enabled)return
  for(const [actor,label] of this.view.engine.nameplates.labels){
   if(label.node.hidden||Math.abs(label.y-y)>26||label.y<y)continue
   if(Math.abs(label.x-x)<=label.node.offsetWidth/2+3)return actor
  }
 }
 inspect(actor){
  if(!this.enabled||actor===this.view.actor)return false
  if(this.chatting&&actor.appearanceId!=='NPC_001')return true
  const contact=this.contacts.get(actor.id)
  if(!contact&&actor.appearanceId==='NPC_001')return false
  if(this.menu&&this.target===actor){this.hideMenu();return true}
  this.hideMenu()
  this.view.watch=this.target=actor
  this.ticket=contact?.ticket
  const panel=this.menu=node(document.body,'section','gh ghMenu')
  panel.setAttribute('aria-label','Gặp cư dân')
  const top=node(panel,'div','ghRow')
  portrait(top,actor.appearanceId)
  const info=node(top,'div','ghInfo')
  this.title=node(info,'strong')
  this.status=node(info,'small')
  button(top,'×',()=>this.hideMenu(),'ghClose').setAttribute('aria-label','Đóng')
  node(panel,'small','ghDisclosure',disclosure)
  this.action=button(panel,'',()=>this.invite(),'ghPrimary')
  if(actor.appearanceId==='NPC_001')button(panel,'Thông tin Captain',()=>{this.hideMenu();inspectCaptain(actor)})
  this.refresh();this.place();invalidate()
  return true
 }
 hideMenu(){
  if(!this.menu)return
  if(this.view.watch===this.target)this.view.watch=null
  this.menu.remove()
  this.menu=this.target=this.action=this.status=this.title=null
  invalidate()
 }
 refresh(){
  if(!this.menu)return
  const a=this.target,c=this.contacts.get(a.id)
  if(!this.enabled||this.view.roster.get(a.id)!==a||c?.ticket!==this.ticket)return this.hideMenu()
  const d=dist(this.view.actor.position,a.position)
  const onWay=this.current?.phase==='approach'&&this.current.target===a.id
  const busy=c?.state!=='free'||!!this.current&&!onWay
  this.title.textContent=a.displayName
  this.status.textContent=(c?(c.state==='chat'?'Đang trò chuyện':c.state==='busy'?'Đang bận':a.trip?'Đang di chuyển':'Đang rảnh'):'Chưa thể chào')+' · '+d.toFixed(1).replace('.',',')+' m'
  this.action.disabled=busy||onWay&&d>12||!!this.pending
  this.action.textContent=busy?'Chưa thể chào':d<=12?'👋 Xin chào':onWay?'Đang chạy lại gần…':'Chạy lại gần'
 }
 place(){
  this.clouds.place()
  if(!this.menu)return
  const pos=anchor(this.view,this.target)
  if(!pos)return this.hideMenu()
  const el=this.menu,w=el.offsetWidth,h=el.offsetHeight
  const left=pos.x+w+78<innerWidth?pos.x+55:pos.x-w-55
  el.style.left=clamp(left,12,innerWidth-w-12)+'px'
  el.style.top=clamp(pos.y-h*.42,80,innerHeight-h-80)+'px'
 }
 invite(){
  if(!this.enabled||!this.target||this.pending||this.action.disabled)return
  const target=this.target.id,ticket=this.ticket
  const op=dist(this.view.actor.position,this.target.position)>12?'approach':'greet'
  this.issue(op,{target,ticket})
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
