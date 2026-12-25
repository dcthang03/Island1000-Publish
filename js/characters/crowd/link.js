import {desktop,outdoors} from './social-ui.js?v=4732ba08501ebbf8'
import {Intent} from './intent.js?v=6d2a9aa34a51fc07'
import {deadline} from './timeout.js?v=2d535c53ba19de70'
import {mpConfig} from './network.js?v=a87b4956ac68db2e'

// UI messages never interpolate credentials, exception strings or server payloads.
const faults={
 SESSION:'Chưa đọc được phiên đăng nhập.',
 OFFLINE:'Mất mạng. Đang chờ kết nối.',
 SERVER:'Máy chủ chưa sẵn sàng.',
 MAP:'Chưa đọc được bản đồ từ máy chủ.',
 GRID:'Lưới đảo không khớp máy chủ.',
 STALE:'Bản đồ vừa thay đổi. Cần đồng bộ lại.',
 VERIFY:'Không kiểm tra được lưới trên máy này.',
 ART:'Chưa tải được ảnh nhân vật.',
 WS:'Không mở được kết nối WSS.',
 AUTH:'Chưa nhận được xác nhận vào phòng.',
 FRAME:'Chưa nhận được khung đầy đủ.',
 DATA:'Không đọc được khung nhân vật.',
 SYNC:'Phòng chưa trả lời đồng bộ.',
 LOST:'Mất kết nối với phòng.'
}

// The SDK owns the session. Each identity has a separate transport lifetime.
export class Link{
 online=false
 active=false
 attempts=0
 last=0
 life=new AbortController()
 constructor(view,uid){
  this.view=view
  this.intent=new Intent(this)
  this.diag=view.diag
  this.uid=uid
 }
 start(){
  const {signal}=this.life
  const changed=(event,session)=>{
   if(signal.aborted||this.parked)return
   if(event==='SIGNED_OUT'||session?.user&&session.user.id!==this.uid){
    this.dispose()
    return
   }
   if(!session?.access_token||event==='INITIAL_SESSION')return
   if(event==='TOKEN_REFRESHED'||event==='SIGNED_IN'){
    if(this.token===session.access_token)return
    this.token=session.access_token
    if(this.ws?.readyState===1)this.reverify()
    else if(!this.request&&!this.ws)this.restart(true)
   }
  }
  this.sub=islandData.client.auth.onAuthStateChange(changed).data.subscription
  addEventListener('online',()=>this.resume(),{signal})
  addEventListener('offline',()=>{
   if(this.blocked)return
   this.disconnect();this.schedule('OFFLINE')
  },{signal})
  navigator.connection?.addEventListener?.('change',()=>this.resume(),{signal})
  this.monitor=setInterval(()=>{
   if(!document.hidden&&this.online&&Date.now()-this.seen>9000)this.restart(false,'LOST')
  },1500)
  this.prepare()
 }
 resume(){
  if(this.life.signal.aborted||this.blocked||this.parked||this.exit||document.hidden)return
  if(this.online&&this.ws?.readyState===1){this.sync();return}
  if(this.request&&Date.now()-this.started<125000)return
  if(this.ws&&this.ws.readyState<=1&&Date.now()-this.progress<45000)return
  this.restart(true)
 }
 failInfo(code,message=faults[code]){
  this.problem='MP-'+code+' · '+message
  this.diag.problem('MP-'+code)
 }
 status(text,fields={}){
  if(this.life.signal.aborted)return
  this.diag.set(text,fields)
  const bar=$('#mpBar')
  const state=this.online?'online':this.failed||navigator.onLine===false?'offline':this.reconnectAt!=null?'retry':'connecting'
  const description=state==='online'?(this.active?'Trực tuyến':'Chỉ xem'):
   state==='offline'?'Ngoại tuyến':state==='retry'?'Đang kết nối lại':
   text==='Đang chờ máy chủ khởi động'?'Đang chờ máy chủ':'Đang kết nối'
  bar.hidden=false
  if(bar.dataset.state!==state)bar.dataset.state=state
  this.diag.state(this,description,this.online?'':this.problem||text)
 }
 // A closed socket alone is not a successful save. Bind the reply to this seat and sequence.
 saveAndLeave(){
  if(this.exit)return this.exit.promise
  if(!this.characterExit||!this.online||!this.active||this.ws?.readyState!==1||this.parked)
   return Promise.reject(Error('Room unavailable'))
  this.intent.clear()
  clearTimeout(this.refreshTimer)
  const seq=++this.seq
  // Older iPhone WebKit builds support Promise but not Promise.withResolvers.
  let resolve,reject
  const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail})
  const timer=setTimeout(()=>{if(this.exit?.seq===seq)this.restart(false,'LOST')},23000)
  this.exit={seq,seat:this.seat,promise,resolve,reject,timer}
  this.post(this.ws,this.packet('characterExit',{},seq))
  return promise
 }
 exitReply(saved){
  const x=this.exit
  if(!x)return
  this.exit=null
  clearTimeout(x.timer)
  if(!saved){x.reject(Error('Save not confirmed'));return}
  this.parked=true
  this.disconnect()
  x.resolve()
 }
 disconnect(logout=false){
  this.exitReply(false)
  this.characterExit=false
  this.hud=null;this.pace=this.chatPayments=false
  this.view.encounters?.clouds?.disconnect()
  this.intent.clear();this.pointNow=this.social=this.pointer=this.facing=false
  this.request?.abort()
  this.request=null
  clearTimeout(this.retry);this.retry=null
  clearTimeout(this.deadline);clearTimeout(this.refreshTimer)
  const ws=this.ws
  this.ws=null
  if(ws){
   try{if(logout&&ws.readyState===1)ws.send('{"op":"logout"}')}catch{/* Already disconnected. */}
   try{ws.close()}catch{/* Continue local cleanup even after a lost transport. */}
  }
  this.online=this.active=this.waiting=false
  this.token=null
  this.last=0
  this.diag.reset()
  this.view.empty()
 }
 dispose(){
  if(this.life.signal.aborted)return
  this.life.abort()
  this.sub?.unsubscribe()
  clearInterval(this.monitor)
  this.disconnect(true)
 }
 restart(manual=false,code='LOST'){
  if(this.life.signal.aborted)return
  this.disconnect()
  this.failed=this.blocked=false
  if(manual){this.attempts=0;this.problem='';this.prepare()}
  else this.schedule(code)
 }
 stop(message,code='AUTH'){
  this.disconnect()
  this.failed=this.blocked=true
  this.failInfo(code,message)
  this.status('Không được phép',{auth:'Chưa xác minh'})
  notice(message)
 }
 schedule(code='LOST'){
  if(this.life.signal.aborted||this.retry||this.failed||this.parked)return
  this.reconnectAt??=performance.now()
  this.failInfo(code)
  if(this.attempts>=7){
   this.failed=true
   this.status('Đã hết lượt thử tự động',{auth:'Chờ thử lại'})
   return
  }
  this.status('Đang kết nối lại',{auth:'Chờ thử lại'})
  if(navigator.onLine===false)return
  const delay=Math.min(15000,600*2**this.attempts)+Math.random()*250
  this.retry=setTimeout(()=>{
   this.retry=null
   this.attempts++
   this.diag.values.attempts++
   this.prepare()
  },delay)
 }
 async prepare(){
  if(this.request||this.ws||this.life.signal.aborted||this.parked)return
  const request=this.request=new AbortController()
  this.started=Date.now()
  const current=()=>this.request===request&&!this.life.signal.aborted
  let warm,task,stage='SESSION'
  try{
   this.status('Đang kiểm tra phiên',{auth:'Đang kiểm tra phiên',grid:null})
   task=deadline(request.signal,125000)
   const {signal}=task
   signal.addEventListener('abort',()=>{
    if(current()&&!request.signal.aborted)this.restart(false,stage)
   },{once:true})
   const {data,error}=await islandData.client.auth.getSession()
   if(!current())return
   if(error)throw Error('session')
   if(!data.session?.access_token||data.session.user.id!==this.uid){
    this.stop('Cần đăng nhập để điều khiển nhân vật.','SESSION');return
   }
   this.token=data.session.access_token
   stage='MAP'
   this.status('Đang tải bản đồ',{auth:'Đã đăng nhập Supabase'})
   const start=performance.now()
   warm=setTimeout(()=>{if(current())this.status('Đang chờ máy chủ khởi động')},3000)
   const response=await globalThis.islandProtectedFetch(mpConfig.api+'/island?port=1',{cache:'no-store',credentials:'omit',redirect:'error',signal})
   clearTimeout(warm)
   if(!response.ok){if(response.status>=500)stage='SERVER';throw Error('island')}
   const map=await response.json()
   if(!current())return
   stage='VERIFY'
   this.status('Đang đối chiếu lưới',{map:map.version})
   await this.view.verifyMap(map)
   if(!current())return
   this.diag.duration('mapMs',start)
   this.mapVersion=map.version
   stage='ART'
   this.status('Đang tải ảnh nhân vật')
   await this.view.loadBanks()
   if(!current())return
   if(this.view.navigation.stale())throw Error('stale')
   this.request=null
   this.open()
  }catch(e){
   if(!current())return
   this.request=null
   if(e.message==='grid'||e.message==='terrain')stage='GRID'
   if(e.message==='stale')stage='STALE'
   if(e.message==='map')stage='MAP'
   this.schedule(stage)
  }finally{clearTimeout(warm);task?.close()}
 }
 post(ws,message){
  if(this.ws!==ws||!ws)return
  try{
   if(ws.readyState!==1)throw Error('socket')
   ws.send(JSON.stringify(message))
  }catch{this.restart(false,'LOST')}
 }
 expect(ws,stage,ms=45000){
  clearTimeout(this.deadline)
  this.expected=stage
  this.progress=Date.now()
  this.deadline=setTimeout(()=>{if(this.ws===ws&&!this.online)this.restart(false,stage)},ms)
 }
 reverify(){
  if(!this.ws||this.ws.readyState!==1||this.life.signal.aborted)return
  clearTimeout(this.refreshTimer)
  const ws=this.ws
  const delay=Math.max(0,1200-(performance.now()-this.authSent))
  this.refreshTimer=setTimeout(()=>{if(this.ws===ws&&ws.readyState===1)this.authenticate(ws)},delay)
 }
 authenticate(ws){
  if(this.ws!==ws||!this.token||this.failed)return
  this.view.encounters.reset()
  this.online=this.active=false
  this.intent.clear();this.view.renderControls()
  this.authStart=this.authSent=performance.now()
  this.status('Đang xác thực',{auth:'Đang kiểm tra quyền vào phòng'})
  this.expect(ws,'AUTH')
  this.post(ws,{op:'auth',token:this.token})
 }
 open(){
  if(this.life.signal.aborted||!this.token||this.ws)return
  this.seq=this.last=0
  this.waiting=false
  this.status('Đang mở WSS',{auth:'Đã đăng nhập Supabase'})
  const start=performance.now()
  let ws
  try{ws=this.ws=new WebSocket(mpConfig.socket)}catch{this.schedule('WS');return}
  const current=()=>this.ws===ws&&!this.life.signal.aborted
  this.expect(ws,'WS')
  ws.onerror=()=>{if(current())this.restart(false,this.online?'LOST':this.expected||'WS')}
  ws.onopen=()=>{
   if(!current())return
   this.diag.duration('connectMs',start)
   this.authenticate(ws)
  }
  ws.onmessage=e=>{
   if(!current()||this.failed)return
   try{
    const f=JSON.parse(e.data)
    if(f.code&&Object.hasOwn(islandStrings.messages,f.code)){
     const message=islandStrings.messages[f.code]
     if(f.final)f.text=islandLocale.text(message)
     else if(f.message)f.message=message
    }
    this.seen=Date.now()
    if(f.type==='beat')return
    if(f.type==='characterOffline'){
     if(f.seat===this.seat){this.parked=true;this.disconnect()}
     return
    }
    if(f.type==='characterExit'){
     if(this.exit&&f.seat===this.seat&&f.seat===this.exit.seat&&f.seq===this.exit.seq)
      this.exitReply(f.saved===true)
     return
    }
    if(this.exit&&(f.type==='reject'&&f.seq===this.exit.seq||f.type==='watch'))this.exitReply(false)
    if(f.type==='localSocialSettings'||f.type==='localSocialStatus'){
     if(this.online&&this.active&&f.seat===this.seat){
      if(f.type==='localSocialSettings')this.view.localSocial.configure(f)
      else this.view.localSocial.receive(f)
     }
     return
    }
    if(f.type==='speechSettings'||f.type==='speech'){
     if(this.online&&this.social&&f.seat===this.seat){
      const clouds=this.view.encounters.clouds
      if(f.type==='speechSettings')clouds.configure(f)
      else if(this.active&&this.outdoors)clouds.show(f)
     }
     return
    }
    if(f.type==='social'){
     if(f.seat===this.seat&&this.social){
      try{this.view.encounters.receive(f)}
      catch{this.view.renderControls();notice('Không thể mở bảng tương tác. Bạn có thể hủy ở cuối màn hình.')}
     }
     return
    }
    if(f.type==='presence'){
     if(this.online&&f.epoch===this.epoch&&f.map===this.map&&f.seat===this.seat){
      this.diag.presence(f)
      globalThis.islandClock?.sync(f.time,this.diag.ping)
      this.view.actions.calibrate(f.time,this.diag.ping)
     }
     return
    }
    if(f.type==='error'){
     if(f.reason==='network'){this.restart(false,'SERVER');return}
     this.stop(f.reason==='character'?'Chưa xác minh được nhân vật của bạn.':
      f.reason==='expired'?'Phiên chơi đã hết hạn. Vui lòng đăng nhập lại.':'Chưa được phép vào phòng chơi.',f.reason==='expired'?'SESSION':f.reason==='character'?'PROFILE':'DENIED')
     return
    }
    if(f.type==='checking'||f.type==='loading'){
     this.view.encounters.reset()
     this.expect(ws,f.type==='loading'?'SERVER':'AUTH')
     this.down(f.type==='loading'?'Đang đồng bộ bản đồ':'Đang xác thực')
     return
    }
    if(f.type==='map'){
     this.diag.duration('authMs',this.authStart)
     this.authStart=null
     if(f.map!==this.mapVersion){this.restart(false,'STALE');return}
     this.diag.values.auth='Đã xác minh'
     this.down('Đang chờ khung nhân vật')
     this.expect(ws,'FRAME')
     this.social=f.social===true&&(desktop()||mobileHUD)
     this.pointer=this.social&&f.pointer===true
     this.outdoors=outdoors()
     this.post(ws,{op:'ready',buildings:1,map:f.map,...(this.social?{social:true,outdoors:this.outdoors}:{}),...(this.pointer?{pointer:true}:{}),...(this.social&&f.speech===1?{speech:1}:{}),...(this.social&&f.actions===1?{actions:1}:{})})
     return
    }
    if(f.type==='spirit'){
     if(this.active&&this.online&&f.seat===this.seat)this.view.hud?.spirit(f)
     return
    }
    if(f.type==='actionResult'){
     if(f.seat!==this.seat)return
     if(f.reason==='order')return this.restart()
     notice(f.reason==='rate'?'Hãy chờ một chút rồi chọn lại.':f.reason==='locked'?'Hãy chờ hành động kết thúc.':'Hành động không còn khả dụng.')
     return
    }
    if(f.type==='faceResult')return
    if(f.type==='npcTalk'){
     if(this.active&&this.online&&f.seat===this.seat)this.view.chat.receive(f)
     return
    }
    if(f.type==='buildingResult'){
     if(f.seat===this.seat)notice(({access:'Bạn không có quyền vào nhà này hoặc cửa chưa hợp lệ.',route:'Không thể đến đúng cửa nhà.',blocked:'Cửa đang bị chặn. Hãy thử lại.'})[f.reason]||'Chưa thể cập nhật trạng thái vào nhà. Hãy thử lại.')
     return
    }
    if(f.type==='reject'){
     if(this.intent.rejected(f))return
     this.diag.problem('MP-COMMAND')
     notice(f.reason==='route'?'Không tìm thấy lối đi phù hợp.':'Lệnh đã thay đổi. Hãy chọn lại.')
     if(f.reason==='order')this.restart()
     else this.sync()
     return
    }
    if(f.type==='watch'){this.view.hud?.spirit(null);this.view.chat.reset();this.view.encounters.reset();this.active=false;this.intent.clear();this.view.camera.free();this.view.renderControls();this.status('Đã kết nối');notice('Cửa sổ khác đã tiếp quản.');return}
    if(f.type==='ok'){this.intent.ack(f);return}

    if(f.type!=='frame'||f.no<=this.last)return
    if(f.map!==this.mapVersion){this.restart(false,'STALE');return}
    if(!f.full&&(!this.online||f.epoch!==this.epoch||f.map!==this.map||f.no!==this.last+1)){
     if(this.last)this.sync()
     else this.restart()
     return
    }
    if(this.last&&(f.seat!==this.seat||f.own!==this.own||f.epoch!==this.epoch||this.active&&!f.active)){
     this.view.hud?.spirit(null);this.view.encounters.reset();this.intent.clear();this.diag.clearPing()
    }
    if(f.full){this.characterExit=f.characterExit===1;this.spirit=f.spirit===1;this.hud=f.hud;this.pace=f.pace===1;this.chatPayments=f.chatPayments===true;this.pointNow=f.pointNow===true;this.facing=f.face===true}
    this.diag.frame(f,this.last)
    globalThis.islandClock?.sync(f.time,this.diag.ping,f.clock)
    this.last=f.no;this.epoch=f.epoch;this.map=f.map;this.seat=f.seat;this.active=f.active;this.own=f.own
    this.online=true
    this.view.frame(f)
    if(this.spirit&&f.full&&f.active)this.view.hud?.expectSpirit()
    if(Number.isSafeInteger(f.configVersion)&&f.configVersion>=0&&(f.full||this.configVersion!==f.configVersion)){
     this.configVersion=f.configVersion
     this.post(ws,{op:'configAck',epoch:f.epoch,version:f.configVersion})
    }
    if(f.full){
     clearTimeout(this.deadline)
     this.diag.duration('authMs',this.authStart)
     this.authStart=null
     this.diag.duration('reconnectMs',this.reconnectAt)
     this.reconnectAt=null
     this.waiting=false
     this.intent.resume()
     this.attempts=0
     this.problem=''
    }
    this.status('Đã kết nối',{auth:'Đã xác minh'})
   }catch(error){
    // A local stack (without message or packet content) helps diagnose malformed frames.
    console.warn('MP-DATA',error?.name,String(error?.stack??'').split('\n').slice(1,5).join('\n'))
    this.restart(false,'DATA')
   }
  }
  ws.onclose=()=>{
   if(current())this.restart(false,this.online?'LOST':this.expected||'WS')
  }
 }
 down(text,keepCancel=false){
  this.view.hud?.spirit(null)
  this.view.chat.reset()
  if(!keepCancel)this.intent.clear()
  this.online=this.active=false
  this.view.encounters.chat?.money?.render()
  this.view.renderControls()
  this.status(text)
 }
 sync(keepCancel=false){
  if(this.waiting||!this.last||this.ws?.readyState!==1)return
  this.waiting=true
  this.down('Đang đồng bộ bản đồ',keepCancel)
  const ws=this.ws
  this.expect(ws,'SYNC',7000)
  this.post(ws,{op:'sync'})
 }
 unfollow(){if(this.intent.flight)this.intent.flight.follow=false;if(this.intent.next)this.intent.next.follow=false}
 face(goal){
  if(!this.facing||!this.outdoors||!this.active||!this.view.canCommand()||
   !goal.every(n=>Number.isFinite(n)&&Math.abs(n)<384))return
  this.send('face',{goal})
 }
 packet(op,extra,seq){
  return {op,epoch:this.epoch,map:this.map,id:this.own,seat:this.seat,seq,...extra}
 }
 send(op,extra={}){
  if(this.exit||!this.online||this.ws.readyState!==1||!this.active&&op!=='take')return
  this.post(this.ws,this.packet(op,extra,++this.seq))
  return this.seq
 }
}

