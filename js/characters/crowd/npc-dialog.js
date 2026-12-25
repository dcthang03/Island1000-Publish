import {PhoneConversation} from './iphone-conversation.js?v=751f90aab193c713'
import {focusSpirit} from '../spirit/ai.js?v=0d3df5f8b2341bbf'
// NPC transport remains session-scoped; use the persistent shared chat composer.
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
  this.phone?.close();this.phone=null
  if(this.box)focusSpirit(null)
  this.quoting=false
  clearTimeout(this.timer)
  const shared=this.shared
  this.shared=null
  this.dots=null
  this.phase=this.starting=this.target=null
  this.box=this.session=this.turn=this.retry=this.transcript=this.input=this.status=this.send=this.cancel=this.retryBtn=null
  if(shared)this.view.localSocial.endNpc(this)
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
   this.shared?.focusInput();return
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
  const label=this.shared.subtitle
  if(offer?.billing!=='PAID'){label.textContent=[actor?.displayName,actor?.occupation].filter(Boolean).join(' · ');return}
  const en=islandLocale.lang==='en',{balance,units,walletBalance}=islandMoney
  label.textContent=(actor?.displayName?actor.displayName+' · ':'')+(en?'Session ':'Phiên ')+balance(units(offer.paid))+(en?' · Available ':' · Khả dụng ')+walletBalance(units(offer.available))
 }
 post(task,extra={}){
  return this.session&&this.view.link.send('npcTalk',{task,session:this.session,...extra})
 }
 show(a){
  this.target=a.id
  focusSpirit(a.npcId??null)
  const shared=this.shared=this.view.localSocial.startNpc(this,a)
  this.box=shared.panel
  Object.assign(this,{input:shared.input,status:shared.status,transcript:shared.log,send:shared.submit,cancel:shared.cancel,retryBtn:shared.retry})
  if(mobileHUD)this.phone=new PhoneConversation(this)
  this.billing()
  this.greetingPending=false
  this.send.disabled=this.input.disabled=true
 }
 add(text,side='npc'){
  const row=document.createElement('div')
  row.className='ghLine'+(side==='me'?' ghMine':'')
  row.dataset.scope='npc'
  const name=document.createElement('small')
  name.textContent=(side==='me'?(islandLocale.lang==='en'?'You':'Bạn'):(this.view.roster.get(this.target)?.displayName??'NPC'))+(islandLocale.lang==='en'?' · Private':' · Riêng tư')
  name.translate=false
  const bubble=document.createElement('div')
  bubble.textContent=text;bubble.translate=false
  row.append(name,bubble);this.transcript.append(row)
  // Keep the unified log bounded, including public history.
  while(this.transcript.childElementCount>100)this.transcript.firstElementChild.remove()
  this.scroll()
  return bubble
 }
 typing(){
  this.dots?.closest('[data-scope=npc]')?.remove()
  this.status.textContent=''
  const row=this.dots=this.add('')
  row.classList.add('nt-typing')
  row.setAttribute('aria-label','Đang soạn tin')
  row.innerHTML='<i></i><i></i><i></i>'
  return row
 }
 scroll(){this.transcript.scrollTop=this.transcript.scrollHeight}
 async submit(retry){
  if(this.turn||!this.input||this.input.disabled||this.quoting||this.shared?.composing)return
  const text=retry?.text??this.shared.measure()
  if(!text)return
  const request=retry?.request??crypto.randomUUID(),session=this.session
  const member=identity.current().record?.membership_id,input=this.input,epoch=this.shared.epoch
  const valid=()=>member&&session===this.session&&input===this.input&&epoch===this.shared?.epoch&&this.box?.isConnected&&
   member===identity.current().record?.membership_id&&!input.disabled&&(!!retry||input.value.normalize('NFC').trim()===text)
  if(!valid())return
  this.quoting=true;this.shared.measure()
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
  }finally{if(input===this.input&&session===this.session){this.quoting=false;this.shared.measure()}}
  if(!valid())return
  if(!this.post('say',{text,request,retry:retry?1:0}))return notice('Mất kết nối với máy chủ.')
  this.greetingPending=false
  if(!retry){this.add(text,'me');this.input.value=''}
  this.retry=null
  this.turn={request,text,bubble:this.typing()}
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
  if(message)this.turn?.bubble.closest('[data-scope=npc]')?.remove()
  this.retry=retryable?this.turn:null
  this.retryBtn.hidden=!this.retry;this.cancel.hidden=true
  this.dots?.closest('[data-scope=npc]')?.remove();this.dots=null
  this.status.textContent=message||''
  this.turn=null;this.shared.measure()
 }
 receive(f){
  // A previous multiplayer build may send a provider-specific localization code.
  if(privateReasons.has(f.code)){
   const message=islandLocale.lang==='en'?"Let's talk later.":'Chúng ta nói chuyện tiếp sau nhé.'
   f={...f,message,...(f.final?{text:message}:{})}
  }
  if(f.event==='problem'){this.starting=null;if(this.turn)this.finish(f.message);else notice(f.message);this.view.localSocial.sync();return}
  if(f.event==='restore'){
   const a=this.view.roster.get(f.target)
   if(!a)return
   if(this.session!==f.session||!this.box){
    this.reset();this.session=f.session;this.show(a)
   }
   this.phase=f.phase
   this.phone?.sync()
   if(f.phase!=='CONVERSATION_ACTIVE')return
   this.greetingPending=false
   this.finish();this.shared.removeNpcRows()
   for(const row of f.history)this.add(row.text,row.side)
   this.input.disabled=false;this.shared.measure()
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
   if(this.phone)this.phone.sync()
   else if(!this.box.classList.contains('compact'))this.input.focus({preventScroll:true})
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
