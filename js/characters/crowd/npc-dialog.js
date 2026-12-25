import {talkMode} from './speech.js?v=465ba5caa7a7892c'
import {focusSpirit} from '../spirit/ai.js?v=17fc0f35bd94fb0f'
// Nội dung Talk chỉ hiển thị trong cửa sổ riêng.
export function servicePrice(price,en){
 const {balance,units}=islandMoney
 const cash=x=>balance(units(x))
 if(price?.method==='FIXED_REQUEST_PRICE')return cash(price.fixed)+(en?' per reply':' mỗi lượt trả lời')
 if(price?.method==='CUSTOM_TOKEN_PRICE'){
  const r=price.rates
  return (en?'Per million tokens · input, output, cache read, cache write':'Mỗi triệu token · vào, ra, đọc cache, ghi cache')+'\n'+[r.input,r.output,r.cached,r.write30].map(cash).join(' · ')
 }
 return en?'Metered by actual usage':'Tính theo lượng sử dụng thực tế'
}
const privateReasons=new Set(["npc_pause","provider","connection","connection_rate","npc_rate","npc_daily","connection_daily","quota","pricing","per_call","npc_budget","connection_budget","provider_budget","global_budget","openai_quota","billing","api_key","model","provider_rate","permission","bad_request","parameters","prompt_budget","incomplete","output_limit","timeout","usage","accounting","endpoint","discovery"])
export class NpcDialog{
 constructor(view){this.view=view}
 reset(){
  if(this.box)focusSpirit(null)
  this.quoting=false
  clearTimeout(this.timer)
  this.box?.remove()
  this.dots=null
  this.phase=this.starting=this.target=null
  this.visibility=this.box=this.session=this.turn=this.retry=this.transcript=this.input=this.status=this.send=this.cancel=this.retryBtn=null
 }
 availability(a){
  const v=this.view
  const offer=v.npcOffers?.[a.npcId]
  if(v.npcOffers&&!offer?.allowed)return ['disabled',offer?.error==='paid_off'?'Dịch vụ trả phí chưa khả dụng':offer?.error==='sponsor'?'Chưa có hạn mức tài trợ':'Dịch vụ hội thoại chưa khả dụng cho bạn']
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
  const offer=v.npcOffers?.[a.npcId],en=islandLocale.lang==='en'
  if(offer?.billing==='PAID'){
   const {balance,units,walletBalance}=islandMoney
   if(!units(offer.available))return notice(en?'Insufficient balance.':'Số dư khả dụng không đủ.')
   const description=[a.displayName,servicePrice(offer.price,en),
    (en?'Maximum per reply · ':'Tối đa mỗi lượt trả lời · ')+balance(units(offer.maximum)),
    (en?'Available · ':'Khả dụng · ')+walletBalance(units(offer.available)),
    en?'No charge for the greeting. Confirm each paid reply separately. Start?':'Mở đầu miễn phí. Bạn sẽ xác nhận trước từng lượt trả phí. Bắt đầu?'].join('\n')
   if(!confirm(description)||v.npcOffers?.[a.npcId]!==offer||this.availability(a)[0]!=='available')return
  }
  v.link.intent.clear()
  v.camera.releaseFollow()
  const pin=v.link.hud===2?{targetInstance:a.instanceId,targetVersion:a.npcVersion}:{}
  if(v.link.send('npcTalk',{task:'start',target:a.id,language:islandLocale.lang,...pin,offer:offer?.price?.version}))this.starting=a.id
 }
 billing(){
  if(!this.box)return
  const actor=this.view.roster.get(this.target),offer=this.view.npcOffers?.[actor?.npcId]
  const label=this.box.querySelector('.nt-head small')
  if(offer?.billing!=='PAID'){label.textContent=actor?.occupation||'';return}
  const en=islandLocale.lang==='en',{balance,units,walletBalance}=islandMoney
  label.textContent=(en?'Session ':'Phiên ')+balance(units(offer.paid))+(en?' · Available ':' · Khả dụng ')+walletBalance(units(offer.available))
 }
 post(task,extra={}){
  return this.session&&this.view.link.send('npcTalk',{task,session:this.session,...extra})
 }
 show(a){
  this.target=a.id
  focusSpirit(a.npcId??null)
  const box=this.box=document.createElement('section')
  box.className='npc-dialog'
  box.setAttribute('aria-label','Trò chuyện với NPC')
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
  this.visibility=talkMode(find('.nt-body'),this.view)
  find('form').before(this.visibility.root)
  find('form').onsubmit=e=>{e.preventDefault();this.submit()}
  this.input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();this.submit()}}
  for(const event of ['keydown','keyup','keypress','pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu','wheel'])
   box.addEventListener(event,e=>e.stopPropagation())
  document.body.append(box)
  this.billing()
  this.greetingPending=false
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
 async submit(retry){
  if(this.turn||this.input.disabled||this.quoting)return
  const text=retry?.text??this.input.value.trim()
  if(!text)return
  const selected=this.visibility?.value??'private'
  const visibility=retry?.visibility==='private'?'private':selected
  const request=retry?.request??crypto.randomUUID(),session=this.session
  const member=identity.current().record?.membership_id,input=this.input
  const valid=()=>member&&session===this.session&&input===this.input&&this.box?.isConnected&&
   selected===(this.visibility?.value??'private')&&
   member===identity.current().record?.membership_id&&!input.disabled&&(!!retry||input.value.trim()===text)
  if(!valid())return
  this.quoting=true
  const fields={p_session:session,p_request:request}
  const en=islandLocale.lang==='en'
  try{
   const npc=this.view.roster.get(this.target)?.npcId,offer=this.view.npcOffers?.[npc]
   if(this.view.npcOffers&&!offer?.allowed)throw Error('access')
   const quote=offer&&offer.billing!=='PAID'?{mode:'observe'}:await islandData.wallet('finance_quote',member,fields).catch(e=>{
    // A HUD-03-only database has no billing path. The meter enforces consent independently.
    if(!offer&&e?.code==='PGRST202')return {mode:'observe'}
    throw e
   })
   if(!valid())return
   if(quote?.mode==='charge'){
    const {units,balance}=islandMoney,max=units(quote.maximum),total=units(quote.total)
    if(total==null||max==null||total<max||quote.request!==request||quote.session!==session)throw Error('quote')
    const fund=quote.fund==='government'?(en?'Government':'Chính quyền'):(en?'Treasury':'Kho bạc')
    const description=quote.price?servicePrice(quote.price,en)+'\n'+(en?'You pay up to ':'Bạn trả tối đa ')+balance(max)+'\n'+(en?'Send this message?':'Gửi tin nhắn này?'):(en?'Maximum cost for this reply':'Mức tối đa cho lượt trả lời này')+' · '+balance(total)+'\n'+
     (en?'You pay up to ':'Bạn trả tối đa ')+balance(max)+' · '+fund+' '+(100-quote.pct)+'%\n'+
     (en?'Continue? Cancel to keep your draft.':'Tiếp tục? Chọn Hủy để giữ bản nháp.')
    if(!confirm(description)||!valid())return
    const accepted=await islandData.wallet('finance_quote',member,{...fields,p_accept:quote})
    if(accepted.mode!=='charge'||accepted.request!==request)throw Error('consent')
   }else if(quote?.mode!=='observe')throw Error('quote')
  }catch{
   if(valid())notice(en?'Service price unavailable. Your message was not sent.':'Chưa kiểm tra được giá dịch vụ. Tin nhắn chưa gửi.')
   return
  }finally{if(input===this.input)this.quoting=false}
  if(!valid())return
  if(!this.post('say',{text,request,visibility,retry:retry?1:0}))return notice('Mất kết nối với máy chủ.')
  this.greetingPending=false
  if(!retry){this.add(text,'me').dataset.visibility=visibility;this.input.value=''}
  this.retry=null
  this.turn={request,text,visibility,bubble:this.typing()}
  this.send.disabled=this.retryBtn.hidden=true;this.cancel.hidden=false
  this.timer=setTimeout(()=>{if(this.turn?.request===request){this.post('cancel',{request});this.pause(islandLocale.lang==='en'?"Let's talk later.":'Chúng ta nói chuyện tiếp sau nhé.')}},58000)
 }
 // Lời tạm nghỉ chỉ hiển thị cục bộ, không đưa vào lịch sử hay bộ nhớ.
 pause(message,retryable=false){
  this.finish(message,retryable)
  this.status.textContent=''
  this.add(message)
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
  // A previous multiplayer build may send a provider-specific localization code.
  if(privateReasons.has(f.code)){
   const message=islandLocale.lang==='en'?"Let's talk later.":'Chúng ta nói chuyện tiếp sau nhé.'
   f={...f,message,...(f.final?{text:message}:{})}
  }
  if(f.event==='problem'){this.starting=null;if(this.turn)this.finish(f.message);else notice(f.message);return}
  if(f.event==='restore'){
   const a=this.view.roster.get(f.target)
   if(!a)return
   if(this.session!==f.session||!this.box){
    this.reset();this.session=f.session;this.show(a)
   }
   this.phase=f.phase
   if(f.phase!=='CONVERSATION_ACTIVE')return
   this.greetingPending=false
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
  if(f.event==='greeting'){
   if(this.phase==='CONVERSATION_ACTIVE'&&this.greetingPending&&!this.turn&&typeof f.greeting==='string'&&f.greeting){
    this.greetingPending=false
    this.add(f.greeting)
   }
   return
  }
  if(f.phase==='CONVERSATION_ACTIVE'){
   if(!this.input.disabled)return
   this.greetingPending=!f.greeting
   if(f.greeting)this.add(f.greeting)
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
  if(f.event==='done'){
   this.finish()
   if(this.view.npcOffers?.[this.view.roster.get(this.target)?.npcId]?.billing==='PAID')void globalThis.islandWallet?.refresh()
  }
  if(f.event==='failure'){
   if(f.pause)this.pause(f.message,f.retryable)
   else this.finish(f.message,f.retryable)
  }
 }
}
