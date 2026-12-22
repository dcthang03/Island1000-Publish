import {mpConfig} from './network.js?v=c1b14c822094164b'

// The SDK owns the session. Each identity has a separate transport lifetime.
export class Link{
 online=false
 active=false
 attempts=0
 last=0
 life=new AbortController()
 constructor(view,uid){
  this.view=view
  this.diag=view.diag
  this.uid=uid
 }
 start(){
  const {signal}=this.life
  const changed=(event,session)=>{
   if(signal.aborted)return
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
  addEventListener('online',()=>{if(!this.online&&!this.ws&&!this.request)this.restart(true)},{signal})
  addEventListener('offline',()=>{this.disconnect();this.schedule()},{signal})
  this.monitor=setInterval(()=>{
   if(!document.hidden&&this.online&&performance.now()-this.seen>9000)this.restart()
  },1500)
  this.prepare()
 }
 status(text,fields={}){
  if(this.life.signal.aborted)return
  this.diag.set(text,fields)
  const bar=$('#mpBar')
  const state=this.online?'online':this.failed||navigator.onLine===false?'offline':this.reconnectAt!=null?'retry':'connecting'
  const description=state==='online'?(this.active?'Trực tuyến':'Trực tuyến · Chỉ xem'):
   state==='offline'?'Ngoại tuyến':state==='retry'?'Đang kết nối lại':
   text==='Đang chờ máy chủ khởi động'?'Đang chờ máy chủ':'Đang kết nối'
  bar.hidden=false
  if(bar.dataset.state!==state)bar.dataset.state=state
  if($('#mpStatus').textContent!==description)$('#mpStatus').textContent=description
  $('#mpRetry').hidden=!this.failed
 }
 disconnect(logout=false){
  this.request?.abort()
  this.request=null
  clearTimeout(this.retry);this.retry=null
  clearTimeout(this.deadline);clearTimeout(this.refreshTimer)
  const ws=this.ws
  this.ws=null
  if(ws){
   if(logout&&ws.readyState===1)ws.send('{"op":"logout"}')
   ws.close()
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
 restart(manual=false){
  if(this.life.signal.aborted)return
  this.disconnect()
  this.failed=false
  if(manual){this.attempts=0;this.prepare()}
  else this.schedule()
 }
 stop(message){
  this.disconnect()
  this.failed=true
  this.status('Không được phép',{auth:'Chưa xác minh',error:message})
  notice(message)
 }
 schedule(error='Mất kết nối với phòng.'){
  if(this.life.signal.aborted||this.retry||this.failed)return
  this.reconnectAt??=performance.now()
  this.diag.values.error=error
  if(this.attempts>=7){
   this.failed=true
   this.status('Máy chủ không khả dụng',{auth:'Chờ thử lại'})
   return
  }
  this.status('Đang kết nối lại',{auth:'Chờ thử lại'})
  if(!navigator.onLine)return
  const delay=Math.min(15000,600*2**this.attempts)+Math.random()*250
  this.retry=setTimeout(()=>{
   this.retry=null
   this.attempts++
   this.diag.values.attempts++
   this.prepare()
  },delay)
 }
 async prepare(){
  if(this.request||this.ws||this.life.signal.aborted)return
  const request=this.request=new AbortController()
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(125000)])
  const current=()=>this.request===request&&!this.life.signal.aborted
  let warm
  try{
   this.status('Đang kết nối',{auth:'Đang kiểm tra phiên'})
   const {data,error}=await islandData.client.auth.getSession()
   if(!current())return
   if(error)throw Error('session')
   if(!data.session?.access_token||data.session.user.id!==this.uid){
    this.stop('Cần đăng nhập để điều khiển nhân vật.');return
   }
   this.token=data.session.access_token
   this.status('Đang đồng bộ bản đồ',{auth:'Đã đăng nhập Supabase'})
   const start=performance.now()
   warm=setTimeout(()=>{if(current())this.status('Đang chờ máy chủ khởi động')},3000)
   const response=await fetch(mpConfig.api+'/island',{cache:'no-store',credentials:'omit',redirect:'error',signal})
   if(!response.ok)throw Error('island')
   clearTimeout(warm)
   const map=await response.json()
   if(!current())return
   await this.view.verifyMap(map)
   if(!current())return
   await this.view.loadBanks()
   if(!current())return
   signal.throwIfAborted()
   if(this.view.navigation.stale())throw Error('grid')
   this.diag.duration('mapMs',start)
   this.mapVersion=this.diag.values.map=map.version
   this.request=null
   this.open()
  }catch(e){
   if(!current())return
   this.request=null
   this.schedule(e.message==='grid'?'Lưới đảo đang thay đổi. Chờ đồng bộ lại.':'Chưa thể tải dữ liệu nhân vật hoặc bản đồ.')
  }finally{clearTimeout(warm)}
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
  this.online=this.active=false
  this.view.renderControls()
  this.authStart=this.authSent=performance.now()
  this.status('Đang xác thực',{auth:'Đang kiểm tra quyền vào phòng'})
  clearTimeout(this.deadline)
  this.deadline=setTimeout(()=>{if(this.ws===ws&&!this.online)this.restart()},45000)
  ws.send(JSON.stringify({op:'auth',token:this.token}))
 }
 open(){
  if(this.life.signal.aborted||!this.token||this.ws)return
  this.seq=this.last=0
  this.waiting=false
  this.status('Đang kết nối',{auth:'Đã đăng nhập Supabase'})
  const start=performance.now()
  let ws
  try{ws=this.ws=new WebSocket(mpConfig.socket)}catch{this.schedule();return}
  const current=()=>this.ws===ws&&!this.life.signal.aborted
  this.deadline=setTimeout(()=>{if(current()&&!this.online)this.restart()},45000)
  ws.onopen=()=>{
   if(!current())return
   this.diag.duration('connectMs',start)
   this.authenticate(ws)
  }
  ws.onmessage=e=>{
   if(!current()||this.failed)return
   try{
    const f=JSON.parse(e.data)
    this.seen=performance.now()
    if(f.type==='beat')return
    if(f.type==='error'){
     if(f.reason==='network'){this.restart();return}
     this.stop(f.reason==='character'?'Chưa xác minh được nhân vật của bạn.':
      f.reason==='expired'?'Phiên chơi đã hết hạn. Vui lòng đăng nhập lại.':'Chưa được phép vào phòng chơi.')
     return
    }
    if(f.type==='checking'||f.type==='loading'){
     this.down(f.type==='loading'?'Đang đồng bộ bản đồ':'Đang xác thực')
     return
    }
    if(f.type==='map'){
     this.diag.duration('authMs',this.authStart)
     this.authStart=null
     this.down('Đang đồng bộ bản đồ')
     this.diag.values.auth='Đã xác minh'
     if(f.map!==this.mapVersion){this.restart();return}
     ws.send(JSON.stringify({op:'ready',map:f.map}))
     return
    }
    if(f.type==='reject'){
     this.diag.values.error='Máy chủ từ chối lệnh ('+f.reason+').'
     notice(f.reason==='route'?'Không tìm thấy lối đi phù hợp.':'Lệnh đã thay đổi. Hãy chọn lại.')
     if(f.reason==='order')this.restart()
     else this.sync()
     return
    }
    if(f.type==='watch'){this.active=false;this.view.menu.hide();this.view.renderControls();this.status('Đã kết nối');notice('Cửa sổ khác đã tiếp quản.');return}
    if(f.type==='ok'){if(f.follow&&this.active&&f.seat===this.seat&&f.cmd===this.view.actor?.command)this.view.camera.track();return}

    if(f.type!=='frame'||f.no<=this.last)return
    if(f.map!==this.mapVersion){this.restart();return}
    if(!f.full&&(!this.online||f.epoch!==this.epoch||f.map!==this.map||f.no!==this.last+1)){
     if(this.last)this.sync()
     else this.restart()
     return
    }
    if(f.full){
     clearTimeout(this.deadline)
     this.diag.duration('authMs',this.authStart)
     this.authStart=null
     this.diag.duration('reconnectMs',this.reconnectAt)
     this.reconnectAt=null
     this.waiting=false
     this.attempts=0
    }
    this.diag.frame(f,this.last)
    this.last=f.no;this.epoch=f.epoch;this.map=f.map;this.seat=f.seat;this.active=f.active;this.own=f.own
    this.online=true
    this.view.frame(f)
    this.status('Đã kết nối',{auth:'Đã xác minh'})
   }catch{this.restart()}
  }
  ws.onclose=()=>{
   if(!current())return
   this.disconnect()
   this.schedule()
  }
 }
 down(text){
  this.online=this.active=false
  this.view.renderControls()
  this.status(text)
 }
 sync(){
  if(this.waiting||!this.last||this.ws?.readyState!==1)return
  this.waiting=true
  this.down('Đang đồng bộ bản đồ')
  const ws=this.ws
  ws.send('{"op":"sync"}')
  setTimeout(()=>{if(this.ws===ws&&this.waiting)this.restart()},7000)
 }
 send(op,extra={}){
  if(!this.online||this.ws.readyState!==1||!this.active&&op!=='take')return
  this.ws.send(JSON.stringify({op,epoch:this.epoch,map:this.map,id:this.own,seat:this.seat,seq:++this.seq,...extra}))
 }
}
