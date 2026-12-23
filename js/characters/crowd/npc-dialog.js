import {memoryPanel} from './memory.js?v=634ed9d92d1bffe7'
// Tin nhắn riêng chỉ tồn tại trong cửa sổ đang tham gia.
export class NpcDialog{
 constructor(view){this.view=view}
 reset(){
  clearTimeout(this.timer)
  this.box?.remove()
  this.dots=null
  this.phase=this.starting=this.target=null
  this.box=this.session=this.turn=this.retry=this.transcript=this.input=this.status=this.send=this.cancel=this.retryBtn=null
 }
 availability(a){
  const v=this.view
  if(!v.talkAllowed||!v.player||!v.link.online||!v.link.outdoors)return ['disabled','Chưa có quyền trò chuyện với NPC']
  if(!a.npcId||v.roster.get(a.id)!==a)return ['disabled','NPC không khả dụng']
  if(this.target===a.id&&this.session&&this.box&&this.phase==='CONVERSATION_ACTIVE')return ['available','Nói chuyện']
  if(this.starting===a.id||this.target===a.id&&this.phase==='APPROACHING')return ['approaching','Đang tiếp cận']
  if(this.session||this.starting||v.encounters.current||v.encounters.pending||v.player.action)return ['busy','Bạn đang bận']
  if(a.talkBusy)return ['busy','NPC đang bận']
  if(!a.talkReady)return ['disabled','NPC chưa sẵn sàng']
  return ['available','Nói chuyện']
 }
 start(a){
  const v=this.view
  if(this.availability(a)[0]!=='available')return
  if(this.session&&this.target===a.id&&this.box){
   if(this.box.classList.contains('compact'))this.box.querySelector('button').click()
   this.input.focus({preventScroll:true});return
  }
  v.link.intent.clear()
  v.camera.releaseFollow()
  const pin=v.link.hud===2?{targetInstance:a.instanceId,targetVersion:a.npcVersion}:{}
  if(v.link.send('npcTalk',{task:'start',target:a.id,language:navigator.language,...pin}))this.starting=a.id
 }
 post(task,extra={}){
  return this.session&&this.view.link.send('npcTalk',{task,session:this.session,...extra})
 }
 show(a){
  this.target=a.id
  const box=this.box=document.createElement('section')
  box.className='npc-dialog'
  box.setAttribute('aria-label','Hội thoại riêng với NPC')
  box.innerHTML='<div class="nt-head"><img alt=""><div><strong></strong><small></small></div><button type="button" title="Thu nhỏ" aria-label="Thu nhỏ">−</button><button type="button" title="Kết thúc" aria-label="Kết thúc">×</button></div>'+
   '<div class="nt-body"><div role="log"></div><div class="nt-status" role="status"></div><form><textarea rows="2" maxlength="1200" aria-label="Tin nhắn" placeholder="Viết tin nhắn…"></textarea><button>Gửi</button></form>'+
   '<div class="nt-foot"><span>Enter gửi · Shift + Enter xuống dòng</span><button hidden>Hủy trả lời</button><button hidden>Thử lại</button></div></div>'
  const find=q=>box.querySelector(q)
  find('strong').textContent=a.displayName
  find('small').textContent=a.occupation||''
  const img=find('img'),car=this.view.engine.car,model=car?.getCharacter(a.assetId)
  const fallback=this.view.portraitURL(a)
  if(fallback)img.src=fallback
  if(model?.avatarUrl)car.avatar(model).then(url=>{if(img.isConnected)img.src=url},()=>{})
  const [min,exit,send,cancel,retry]=box.querySelectorAll('button')
  Object.assign(this,{input:find('textarea'),status:find('.nt-status'),transcript:find('[role=log]'),send,cancel,retryBtn:retry})
  min.onclick=()=>{
   const hide=box.classList.toggle('compact')
   min.textContent=hide?'+':'−'
   min.title=hide?'Mở rộng':'Thu nhỏ';min.setAttribute('aria-label',min.title)
  }
  exit.onclick=()=>this.post('end')
  cancel.onclick=()=>{if(this.turn)this.post('cancel',{request:this.turn.request})}
  retry.onclick=()=>{if(this.retry)this.submit(this.retry)}
  find('form').onsubmit=e=>{e.preventDefault();this.submit()}
  this.input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();this.submit()}}
  for(const event of ['keydown','keyup','keypress','pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu','wheel'])
   box.addEventListener(event,e=>e.stopPropagation())
  document.body.append(box)
  const memory=document.createElement('button')
  memory.className='nt-memory';memory.type='button'
  memory.textContent='Ký ức riêng · Chỉ lưu khi bạn đồng ý · Quản lý'
  memory.onclick=()=>memoryPanel(a.npcId,a.displayName)
  find('.nt-body').prepend(memory)
  this.typing()
  this.send.disabled=this.input.disabled=true
 }
 add(text,side='npc'){
  const row=document.createElement('p')
  row.className=side;row.textContent=text
  this.transcript.append(row)
  this.scroll()
  return row
 }
 typing(){
  this.dots?.remove()
  this.status.textContent=''
  const row=this.dots=this.add('')
  row.classList.add('nt-typing')
  row.setAttribute('aria-label','Đang soạn tin')
  row.innerHTML='<i></i><i></i><i></i>'
  return row
 }
 scroll(){this.transcript.scrollTop=this.transcript.scrollHeight}
 submit(retry){
  if(this.turn||this.input.disabled)return
  const text=retry?.text??this.input.value.trim()
  if(!text)return
  const request=retry?.request??crypto.randomUUID()
  if(!this.post('say',{text,request,retry:retry?1:0}))return notice('Mất kết nối với máy chủ.')
  if(!retry){this.add(text,'me');this.input.value=''}
  this.retry=null
  this.turn={request,text,bubble:this.typing()}
  this.send.disabled=this.retryBtn.hidden=true;this.cancel.hidden=false
  this.timer=setTimeout(()=>{if(this.turn?.request===request){this.post('cancel',{request});this.finish('Phản hồi quá hạn.')}},58000)
 }
 finish(message,retryable=false){
  clearTimeout(this.timer)
  if(message)this.turn?.bubble.remove()
  this.retry=retryable?this.turn:null
  this.retryBtn.hidden=!this.retry;this.cancel.hidden=true
  this.dots?.remove();this.dots=null
  this.status.textContent=message||''
  this.turn=null;this.send.disabled=false
 }
 receive(f){
  if(f.event==='problem'){this.starting=null;if(this.turn)this.finish(f.message);else notice(f.message);return}
  if(f.event==='restore'){
   const a=this.view.roster.get(f.target)
   if(!a)return
   if(this.session!==f.session||!this.box){
    this.reset();this.session=f.session;this.show(a)
   }
   this.phase=f.phase
   if(f.phase!=='CONVERSATION_ACTIVE')return
   this.finish();this.transcript.replaceChildren()
   for(const row of f.history)this.add(row.text,row.side)
   this.input.disabled=false
   if(f.pending){
    const {request,answer}=f.pending
    this.turn={request,started:!!answer,bubble:answer?this.add(answer):this.typing()}
    this.send.disabled=true;this.cancel.hidden=false
   }
   return
  }
  if(f.phase==='APPROACHING'){
   const a=this.view.roster.get(f.target)
   if(!a)return
   this.reset();this.phase=f.phase;this.session=f.session;this.show(a);return
  }
  if(!this.box||this.session!==f.session)return
  if(f.phase)this.phase=f.phase
  if(f.phase==='CONVERSATION_REQUEST'&&!this.dots)this.typing()
  if(f.phase==='CONVERSATION_ACTIVE'){
   if(!this.input.disabled)return
   this.add(f.greeting)
   this.input.disabled=false;this.finish()
   if(!this.box.classList.contains('compact'))this.input.focus({preventScroll:true})
  }
  if(f.phase==='CONVERSATION_ENDING'||f.phase==='IDLE'){this.reset();if(f.message)notice(f.message);return}
  if(!this.turn||this.turn.request!==f.request)return
  if(f.event==='delta'){
   if(!this.turn.started){
    this.turn.started=true;this.dots=null
    this.turn.bubble.classList.remove('nt-typing');this.turn.bubble.removeAttribute('aria-label')
    this.turn.bubble.textContent=''
   }
   this.turn.bubble.append(document.createTextNode(f.delta));this.scroll()
  }
  if(f.event==='done')this.finish()
  if(f.event==='failure')this.finish(f.message,f.retryable)
 }
}
