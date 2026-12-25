import {talkMode} from './speech.js?v=41dafa65305e9e00'
import {node,button,portrait} from './social-ui.js?v=4732ba08501ebbf8'

const glyphs=new Intl.Segmenter('vi',{granularity:'grapheme'})
const count=value=>Array.from(glyphs.segment(value)).length
const length=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength

function focusPair(view,other,width){
 const [x,y]=project(mix(view.actor.position,other.position,.5))
 const h=view.actor.height*view.actor.visualScale*1.06
 const scale=clamp(Math.max(camera.scale,mapViewport.h*.19/h),minZoom(),44)
 const offset=Math.min(mapViewport.w*.16,width/2+16)
 return boundedCamera([x+offset/scale,y-h*.7],scale)
}

export class Conversation{
 mid=0
 pending=new Map()
 unread=0
 mini=false
 composing=false
 epoch=0
 constructor(owner,local){
  this.owner=owner
  this.local=local
  this.id=null
  this.life=new AbortController()
  const panel=this.panel=node(document.body,'section','gh ghChat')
  panel.hidden=true
  try{
   panel.setAttribute('aria-label','Chat')
   panel.dataset.channel='nearby'
   const head=node(panel,'div','ghRow ghChatTop')
   const en=islandLocale.lang==='en'
   this.person=node(head,'div','chatPerson')
   this.person.hidden=true
   const info=node(head,'div','ghInfo')
   this.title=node(info,'strong','','Chat')
   this.subtitle=node(info,'small','',en?'Nearby':'Xung quanh')
   this.fold=button(head,'×',()=>this.id||this.npc?this.toggle():local.close(),'ghClose')
   this.fold.setAttribute('aria-label','Close nearby chat')
   this.end=button(head,en?'End':'Kết thúc',()=>this.npc?this.npc.post('end'):owner.halt(),'ghFinish')
   this.end.hidden=true
   this.end.title='Kết thúc trò chuyện'
   this.body=node(panel,'div','ghConversation')
   const log=this.log=node(this.body,'div','ghLines')
   log.setAttribute('role','log')
   log.setAttribute('aria-label','Hội thoại')
   log.tabIndex=0
   node(log,'div','ghStart',en?'Nearby and private messages appear here.':'Tin nhắn gần và riêng tư cùng xuất hiện tại đây.')
   this.jump=button(this.body,'',()=>this.latest(),'ghJump')
   this.jump.hidden=true
   log.onscroll=()=>{if(!this.mini&&this.atEnd())this.read()}
   this.visibility=talkMode(this.body,owner.view,()=>{
    if(this.input)this.clearDraft()
   })
   this.npcMode=node(this.body,'div','talkMode ghNpcMode')
   this.npcMode.hidden=true
   node(this.npcMode,'strong','',en?'Private · NPC':'Riêng tư · NPC')
   node(this.npcMode,'small','',en?'Spirit and service rules apply.':'Áp dụng Spirit và quy tắc dịch vụ.')
   const opt=this.aiOption=node(this.body,'label','ghNearbyAI')
   this.ai=node(opt,'input');this.ai.type='checkbox'
   this.aiLabel=node(opt,'span','',en?'Allow AI replies (uses Spirit)':'Cho phép AI trả lời (dùng Spirit)')
   const form=node(this.body,'div','ghComposer')
   const input=this.input=node(form,'textarea')
   input.placeholder=en?'Write a message…':'Viết lời nhắn…'
   input.setAttribute('aria-label',en?'Message':'Tin nhắn')
   input.enterKeyHint='send'
   input.rows=2
   input.autocomplete='off'
   input.spellcheck=false
   const tools=node(form,'div','ghRow')
   this.counter=node(tools,'small')
   this.counter.setAttribute('aria-live','polite')
   this.submit=button(tools,en?'Send ↑':'Gửi ↑',()=>this.send(),'ghPrimary')
   // A finger tap must not blur the input and move Send before click fires.
   this.submit.addEventListener('pointerdown',e=>{if(document.activeElement===input)e.preventDefault()})
   this.status=node(form,'small','ghSendStatus');this.status.setAttribute('role','status')
   this.npcActions=node(form,'div','ghRow ghNpcActions');this.npcActions.hidden=true
   this.cancel=button(this.npcActions,en?'Cancel reply':'Hủy trả lời',()=>{const n=this.npc;if(n?.turn)n.post('cancel',{request:n.turn.request})})
   this.retry=button(this.npcActions,en?'Retry':'Thử lại',()=>{const n=this.npc;if(n?.retry)n.submit(n.retry)})
   this.cancel.hidden=this.retry.hidden=true
   input.oncompositionstart=()=>{this.composing=true}
   input.oncompositionend=()=>{this.composing=false;this.imeEnd=performance.now();this.measure()}
   input.oninput=()=>this.measure()
   input.onkeydown=e=>{
    if(this.composing||e.isComposing||e.keyCode===229)return
    if(e.key==='Enter'&&!e.shiftKey&&performance.now()-this.imeEnd<65){e.preventDefault();return}
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!e.repeat)this.send()}
    if(!this.id&&!this.npc&&e.key==='Escape'){e.preventDefault();local.close()}
   }
   for(const event of ['keydown','keyup','keypress','wheel','pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu'])panel.addEventListener(event,e=>e.stopPropagation())
   // Keep the same shared composer in view when the iPhone keyboard opens.
   const viewport=()=>{const v=window.visualViewport;if(v){const k=Math.max(0,window.innerHeight-v.height-v.offsetTop);panel.style.setProperty('--chat-keyboard',k+'px');panel.dataset.keyboard=k>45?'open':'closed'}}
   window.visualViewport?.addEventListener('resize',viewport,{signal:this.life.signal})
   window.visualViewport?.addEventListener('scroll',viewport,{signal:this.life.signal})
   viewport()
   this.measure()
   this.latest()
  }catch(e){this.life.abort();panel.remove();throw e}
 }
 clearDraft(){
  this.epoch++
  this.input.value=''
  this.status.textContent=''
  this.measure()
 }
 attachPair(f){
  if(this.npc)throw Error('NPC conversation is active')
  if(this.id===f.meeting)return
  if(this.id)this.detachPair()
  this.id=f.meeting;this.pair=f;this.mid=0;this.last=null;this.final=null
  this.panel.dataset.channel='pair'
  this.subtitle.textContent=f.name
  this.subtitle.translate=false
  this.person.hidden=false
  const avatar=portrait(this.person,f.model)
  const target=this.owner.view.roster.get(f.target)
  const car=this.owner.view.engine.car,model=car?.getCharacter(target?.assetId)
  if(model?.avatarUrl)car.avatar(model).then(url=>{if(avatar.isConnected)avatar.src=url},()=>{})
  if(!target?.npcId)this.money=new Payment(this,this.person,avatar,f)
  this.end.hidden=false;this.aiOption.hidden=true
  this.visibility.setPair(true)
  this.clearDraft()
  this.panel.hidden=false
  if(this.mini)this.toggle()
  this.fold.setAttribute('aria-label','Thu nhỏ')
  this.latest()
 }
 detachPair(){
  if(!this.id)return
  this.money?.close();this.money=null
  this.cancelPending()
  this.restoreCamera()
  if(this.final){
   const end=node(document.body,'div','gh ghGoodbye',this.final)
   end.setAttribute('role','status')
   setTimeout(()=>end.remove(),2250)
  }
  this.id=null;this.pair=null;this.last=null;this.final=null
  this.panel.dataset.channel='nearby'
  this.person.replaceChildren();this.person.hidden=true
  this.subtitle.textContent=islandLocale.lang==='en'?'Nearby':'Xung quanh'
  this.subtitle.translate=true
  this.end.hidden=true;this.aiOption.hidden=false
  this.ai.checked=false
  this.mini=false;this.body.hidden=false;this.panel.classList.remove('ghMini')
  for(const row of this.log.querySelectorAll('[data-scope="pair"]'))row.remove()
  this.visibility.setPair(false)
  this.clearDraft()
  this.fold.setAttribute('aria-label','Close nearby chat')
  this.latest()
 }
 attachNpc(npc,actor){
  if(this.npc===npc)return
  if(this.id)throw Error('Resident conversation is active')
  this.npc=npc
  this.panel.dataset.channel='npc'
  this.panel.setAttribute('aria-label','Trò chuyện với '+actor.displayName)
  this.person.hidden=false
  const avatar=portrait(this.person,actor.appearanceId??actor.model)
  const view=this.owner.view,car=view.engine.car,model=car?.getCharacter(actor.assetId)
  const fallback=view.portraitURL(actor)
  if(fallback)avatar.src=fallback
  if(model?.avatarUrl)car.avatar(model).then(url=>{if(avatar.isConnected)avatar.src=url},()=>{})
  this.subtitle.textContent=actor.displayName
  this.subtitle.translate=false
  this.end.hidden=false;this.aiOption.hidden=true
  this.visibility.root.hidden=true;this.npcMode.hidden=false;this.npcActions.hidden=false
  this.cancel.hidden=this.retry.hidden=true
  this.input.maxLength=1200;this.input.disabled=true
  this.clearDraft()
  this.panel.hidden=false
  if(this.mini)this.toggle()
  this.fold.setAttribute('aria-label','Thu nhỏ')
  this.latest()
 }
 removeNpcRows(){
  for(const row of this.log.querySelectorAll('[data-scope=npc]'))row.remove()
 }
 detachNpc(npc){
  if(this.npc!==npc)return
  this.npc=null
  this.removeNpcRows()
  this.panel.dataset.channel='nearby'
  this.panel.setAttribute('aria-label','Chat')
  this.person.replaceChildren();this.person.hidden=true
  this.subtitle.textContent=islandLocale.lang==='en'?'Nearby':'Xung quanh'
  this.subtitle.translate=true
  this.end.hidden=true;this.aiOption.hidden=false;this.ai.checked=false
  this.visibility.root.hidden=false;this.npcMode.hidden=this.npcActions.hidden=true
  this.cancel.hidden=this.retry.hidden=true
  this.input.removeAttribute('maxlength');this.input.disabled=false
  this.mini=false;this.body.hidden=false;this.panel.classList.remove('ghMini','compact')
  this.visibility.setPair(false)
  this.clearDraft()
  this.fold.setAttribute('aria-label','Close nearby chat')
  this.latest()
 }
 focusInput(){
  if(this.money?.box||this.input.disabled)return false
  if(this.mini)this.toggle()
  this.input.focus({preventScroll:true});return true
 }
 focus(other){
  if(!other)return
  const view=this.owner.view
  this.before={pos:[...camera.pos],scale:camera.scale}
  view.camera.free()
  this.goal=focusPair(view,other,this.panel.offsetWidth)
  slideCamera(()=>this.goal,()=>{this.arrived=true},760)
  this.flight=cameraSlide
 }
 manualCamera(){
  this.before=null
  if(this.flight&&this.flight===cameraSlide)stopCameraSlide()
 }
 escape(e){
  if(this.money?.box){this.money.dismiss();e.preventDefault();return true}
  if(this.composing||e.keyCode===229||e.target.matches('input,textarea,[contenteditable=true]')&&e.target!==this.input)return false
  if(e.target===this.input){this.input.blur();return true}
  if(this.mini)return false
  this.toggle()
  return true
 }
 toggle(){
  this.money?.dismiss()
  this.mini=!this.mini
  this.body.hidden=this.mini
  this.panel.classList.toggle('ghMini',this.mini)
  if(this.npc){this.panel.classList.toggle('compact',this.mini);this.npc.phone?.sync()}
  this.fold.setAttribute('aria-label',this.mini?'Mở trò chuyện':'Thu nhỏ')
  this.badge()
  if(!this.mini&&this.atEnd())this.read()
 }
 atEnd(){return this.log.scrollHeight-this.log.scrollTop-this.log.clientHeight<24}
 latest(){this.log.scrollTop=this.log.scrollHeight;this.read()}
 read(){this.unread=0;this.badge()}
 badge(){
  const n=this.unread
  this.fold.textContent=!this.id&&!this.npc?'×':this.mini?(n?'Mở · '+n:'Mở'):'−'
  this.jump.hidden=!n
  this.jump.textContent=n+' tin mới ↓'
 }
 measure(){
  const value=this.input.value.normalize('NFC').trim()
  const limit=this.npc?1200:240
  const size=this.npc?value.length:value.length>8192?Infinity:count(value)
  const tooBig=size>limit||(!this.npc&&length(value)>762)
  this.counter.textContent=(size===Infinity?limit+'+':size)+' / '+limit+(tooBig?' · Cần rút gọn':'')
  this.counter.classList.toggle('ghLimit',tooBig)
  this.submit.disabled=!value||tooBig||(this.npc?this.input.disabled||!!this.npc.turn||!!this.npc.quoting:!!this.owner.pending||(!this.id&&(!this.local.available()||!!this.local.pending)))
  return !tooBig&&value
 }
 send(){
  if(this.composing)return
  if(this.npc)return this.npc.submit()
  if(this.owner.pending)return
  const text=this.measure()
  if(!text)return
  if(!this.id)return this.local.submit(text,this)
  const link=this.owner.link
  if(!this.owner.enabled||this.owner.current?.meeting!==this.id||link.ws?.readyState!==1)return notice('Chưa gửi. Kiểm tra kết nối.')
  const mid=++this.mid,seq=link.seq+1
  const fields={meeting:this.id,mid,text,visibility:this.visibility.value}
  // Tính cả phần địa chỉ và JSON theo đúng giới hạn socket hiện có.
  if(length(link.packet('say',fields,seq))>1024)return notice('Chưa gửi. Hãy rút gọn tin nhắn.')
  const timer=setTimeout(()=>{
   if(this.pending.delete(seq))notice('Chưa xác nhận được tin vừa gửi.')
  },8500)
  this.pending.set(seq,{mid,timer})
  link.send('say',fields)
  this.input.value=''
  this.measure()
  if(document.activeElement===this.submit)this.input.focus({preventScroll:true})
 }
 settle(seq){
  clearTimeout(this.pending.get(seq)?.timer)
  this.pending.delete(seq)
 }
 message(f){
  if(!this.id||f.meeting!==this.id||this.last===f.messageId)return
  this.last=f.messageId
  const mine=f.speaker===this.owner.view.actor?.id
  if(mine)for(const [seq,item] of this.pending)if(item.mid===f.mid)this.settle(seq)
  if(f.visibility==='public'&&!f.final&&this.local.enabled)this.local.add({...f,mine})
  else this.line(f,mine,'pair')
 }
 line(f,mine,scope='nearby'){
  const stick=!this.mini&&this.atEnd()
  const log=this.log
  const line=node(log,'div',f.final?'ghFinal':'ghLine'+(mine?' ghMine':''))
  line.dataset.scope=scope
  if(f.final){
   this.final=f.name+' · '+f.text
   line.textContent=this.final
  }else{
   const en=islandLocale.lang==='en'
   node(line,'small','',(mine?(en?'You':'Bạn'):f.name)+(f.visibility==='public'?(en?' · Public':' · Công khai'):(en?' · Private':' · Riêng tư'))).translate=mine
   node(line,'div','',f.text).translate=false
  }
  if(log.childElementCount>100){
   const removed=log.firstElementChild,adjust=removed.offsetHeight+10,scroll=log.scrollTop
   removed.remove()
   if(!stick)log.scrollTop=Math.max(0,scroll-adjust)
  }
  if(stick)this.latest()
  else{this.unread++;this.badge()}
 }
 cancelPending(){
  for(const entry of this.pending.values())clearTimeout(entry.timer)
  if(this.pending.size)notice('Chưa xác nhận được tin nhắn trước khi đóng.')
  this.pending.clear()
 }
 restoreCamera(){
  if(this.before){
   const same=this.arrived&&!cameraSlide&&Math.abs(camera.scale-this.goal.scale)<.001&&dist(camera.pos,this.goal.pos)<.01
   if(same||this.flight&&cameraSlide===this.flight){
    const saved=this.before
    slideCamera(()=>saved,null,620)
   }
  }
  this.before=this.flight=this.goal=null;this.arrived=false
 }
 destroy(){
  this.life.abort()
  this.money?.close()
  this.cancelPending()
  this.restoreCamera()
  this.input.value=''
  this.log.replaceChildren()
  this.panel.remove()
 }

}

class Payment{
 life=new AbortController()
 constructor(chat,parent,avatar,f){
  Object.assign(this,{chat,avatar,f})
  this.action=button(parent,'Gửi tiền',()=>this.open(),'sendMoney')
  const {signal}=this.life
  for(const event of ['walletchange','languagechange','online','offline'])
   addEventListener(event,()=>this.render(),{signal})
  addEventListener('walletsettled',e=>{
   if(this.request!==e.detail.request)return
   this.request=null
   if(e.detail.sent)this.dismiss()
   this.render()
  },{signal})
  this.render()
 }
 valid(){
  const {owner}=this.chat,l=owner.link
  return owner.current===this.f&&owner.enabled&&!owner.pending&&navigator.onLine&&l.active&&l.online&&l.ws?.readyState===1&&
   l.chatPayments&&owner.contacts.get(this.f.target)?.ticket===this.f.ticket
 }
 open(){
  if(this.box||!this.valid()||!islandWallet.canSend()||!islandWallet.chat)return
  const panel=this.box=node(this.chat.panel,'div','moneyPanel')
  panel.setAttribute('role','group')
  const recipient=node(panel,'div','ghRow')
  const face=this.avatar.cloneNode()
  recipient.append(face)
  node(recipient,'strong','',this.f.name).translate=false
  this.funds=node(panel,'div')
  const label=node(panel,'label')
  this.label=node(label,'span')
  const row=node(label,'div','ghRow')
  node(row,'strong','','$')
  const field=this.field=node(row,'input')
  field.type='text';field.inputMode='decimal';field.autocomplete='off'
  field.oninput=()=>this.render()
  field.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
  this.error=node(panel,'small','amountError')
  this.error.id='amountError'
  this.error.setAttribute('aria-live','polite')
  field.setAttribute('aria-describedby',this.error.id)
  this.rest=node(panel,'div')
  const tools=node(panel,'div','ghRow')
  this.cancel=button(tools,'Hủy',()=>this.dismiss())
  this.confirm=button(tools,'',e=>{if(e.detail<=1)this.submit()},'ghPrimary')
  this.chat.body.hidden=true
  this.render()
  field.focus()
 }
 render(){
  const w=islandWallet
  const t=(vi,en)=>islandLocale.lang==='en'?en:vi
  const label=t('Gửi tiền','Send money')
  if(this.action.textContent!==label)this.action.textContent=label
  this.action.disabled=!!this.box||!this.valid()||!w.canSend()||!w.chat
  if(!this.box)return
  if(!this.valid()&&!this.request)return this.dismiss()
  const value=this.field.value,n=w.parse(value),balance=w.balance
  const error=!value?t('Nhập số tiền gửi.','Enter an amount.'):
   n==null?t('Dùng một dấu phẩy hoặc chấm và tối đa 8 số lẻ.','Use a decimal comma or point and up to 8 decimal places.'):
   n<w.cent?t('Tối thiểu $0.01.','Minimum $0.01.'):
   balance==null?t('Chưa tải được số dư.','Balance unavailable.'):
   n>balance?t('Số dư không đủ.','Insufficient balance.'):
   w.chatMax!=null&&n>w.chatMax?t('Vượt hạn mức.','Transfer limit exceeded.'):
   !w.chat&&!this.request?t('Chưa thể giao dịch.','Payments unavailable.'):''
  this.funds.textContent=t('Số dư khả dụng','Available balance')+'  '+w.money(balance)
  this.label.textContent=t('Số tiền gửi','Amount')
  this.field.setAttribute('aria-label',this.label.textContent)
  this.field.setAttribute('aria-invalid',String(!!error))
  this.rest.textContent=t('Số dư còn lại','Remaining balance')+'  '+w.money(error?null:balance-n)
  this.error.textContent=this.request?t('Đang đối soát…','Checking transfer…'):error
  this.cancel.textContent=t('Hủy','Cancel')
  this.confirm.textContent=n==null?t('Xác nhận','Confirm'):t('Xác nhận gửi ','Confirm sending ')+w.short(n)
  this.confirm.disabled=!!error||!w.canSend()||!this.valid()||!!this.request
  this.field.disabled=this.cancel.disabled=!!this.request
 }
 submit(){
  this.render()
  if(!this.box||this.confirm.disabled)return
  const w=islandWallet,field=this.field,n=w.parse(field.value)
  w.begin(n,(request,amount)=>{
   this.request=request
   w.rememberPeer(request,this.f.name)
   this.render()
   this.chat.owner.link.send('payment',{meeting:this.f.meeting,request,amount})
  },()=>this.box&&this.field===field&&field.isConnected&&w.parse(field.value)===n&&this.valid()&&w.chat&&(w.chatMax==null||n<=w.chatMax))
 }
 dismiss(){
  if(!this.box)return
  this.box.remove()
  this.field.value=''
  this.box=null
  this.chat.body.hidden=this.chat.mini
  this.render()
 }
 close(){this.life.abort();this.dismiss()}
}


