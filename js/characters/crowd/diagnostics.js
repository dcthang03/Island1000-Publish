// This script runs independently of the character engine and Auth.
globalThis.mpInfo=(()=>{
 const el=id=>document.getElementById(id)
 const put=(id,text)=>{const e=el(id);if(e.textContent!==text)e.textContent=text}
 const aggregate=n=>Number.isSafeInteger(n)&&n>=0&&n<=32?n:null
 const latency=n=>Number.isFinite(n)&&n>=0&&n<=6500?Math.round(n):null
 const ping=n=>n==null?'—':n+' ms'
 const labels={network:'Mạng thiết bị',island:'Dữ liệu đảo',auth:'Xác thực',server:'Máy chủ nhân vật',ws:'WebSocket',character:'Nhân vật',map:'Bản đồ phòng',grid:'Đối chiếu lưới',online:'Người online',rtt:'Ping của bạn',client:'Bản web',version:'Bản máy chủ',attempts:'Lần kết nối lại',error:'Lỗi gần nhất',time:'Giờ kiểm tra'}
 const islandNames={live:'Trực tuyến',sync:'Đang đồng bộ',stale:'Mất kết nối',error:'Lỗi tải đảo',setup:'Chưa cấu hình'}
 const faults={
  'MP-LOGIN':'Kiểm tra thông tin đăng nhập và mạng. Hãy tự gửi lại biểu mẫu.',
  'MP-ISLAND':'Kiểm tra mạng rồi thử tải lại đảo.',
  'MP-DENIED':'Kiểm tra tư cách thành viên và quyền vào phòng với quản lý đảo.',
  'MP-PROFILE':'Kiểm tra nhân vật và quyền cư dân rồi thử lại.',
  'MP-SESSION':'Kiểm tra phiên tài khoản. Chỉ đăng nhập lại nếu phiên đã hết hạn.',
  'MP-GRID':'Dữ liệu đường đi chưa trùng khớp. Hãy đồng bộ lại.',
  'MP-START':'Không mở được mã hoặc ảnh nhân vật. Hãy thử lại.',
  'MP-ART':'Kiểm tra kết nối khi tải ảnh nhân vật rồi thử lại.'
 }
 const api={
  values:{attempts:0,gaps:0,auth:'Chưa đăng nhập'},
  init(retry){
   this.startIsland=retry;this.panel=el('mpDebug')
   this.nodes={}
   for(const [id,label] of Object.entries(labels)){
    const dt=document.createElement('dt'),dd=document.createElement('dd')
    dt.textContent=label;this.nodes[id]=dd
    this.panel.querySelector('dl').append(dt,dd)
   }
   el('mpBar').hidden=false
   for(const id of ['mpStatus','mpPing','connection'])el(id).onclick=()=>this.show()
   el('mpCount').onclick=()=>this.show(true)
   el('mpClose').onclick=()=>this.panel.close()
   this.panel.onclose=()=>{el('mpText').value='';el('mpText').hidden=true;el('mpList').replaceChildren()}
   let outside=false
   this.panel.onpointerdown=e=>{outside=this.outside(e)}
   this.panel.onclick=e=>{if(outside&&this.outside(e))this.panel.close()}
   el('mpReconnect').onclick=el('mpRetry').onclick=()=>this.retry()
   el('mpCopy').onclick=()=>this.copy()
   this.guest()
   this.island('sync')
   this.config()
   const suspend=()=>{this.stopPoll();this.clearPing()}
   const resume=()=>{if(!document.hidden){this.clearPing();this.poll(0,true)}}
   document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume())
   addEventListener('pagehide',suspend)
   addEventListener('pageshow',e=>{if(e.persisted)resume()})
   addEventListener('online',resume)
   addEventListener('offline',()=>{suspend();this.total(null)})
   let lastCheck=performance.now()
   setInterval(()=>{
    const previous=lastCheck
    lastCheck=performance.now()
    if(document.hidden)return
    if(!this.inRoom&&lastCheck-previous>5000)this.poll(0,true)
    if(this.measured&&performance.now()-this.measured>6500)this.clearPing()
    if(this.count!=null&&performance.now()-this.updated>(this.inRoom?10000:65000))this.total(null)
    if(this.panel.open)this.paint()
   },1000)
  },
  outside(e){const r=this.panel.getBoundingClientRect();return e.target===this.panel&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)},
  async config(){
   try{this.cfg=(await import('./network.js?v=a87b4956ac68db2e')).mpConfig
    if(globalThis.islandClock)globalThis.islandClock.api=this.cfg.api
    this.poll(0)}
   catch{this.problem('MP-START')}
  },
  island(key){
   this.islandKey=key
   el('connection').dataset.state=key
   put('islandStatus',islandNames[key])
   if(['error','setup','stale'].includes(key))this.problem('MP-ISLAND')
   this.buttons()
  },
  identity(phase){
   if(this.phase!==phase){
    this.phase=phase;this.stopPoll();this.clearPing();this.poll(0)
    if(phase==='ready')this.joining()
    if(['left','suspended','pending'].includes(phase))this.problem('MP-DENIED')
    if(['expired','unavailable'].includes(phase))this.problem('MP-SESSION')
   }
  },
  problem(code){
   this.last=/^MP-(LOGIN|ISLAND|DENIED|PROFILE|START|SESSION|ART|GRID|OFFLINE|SERVER|MAP|STALE|VERIFY|WS|AUTH|FRAME|DATA|SYNC|LOST|COMMAND)$/.test(code)?code:'MP-DATA'
   if(['MP-START','MP-PROFILE'].includes(code)){
    this.character='Ngoại tuyến';put('mpCharacter','Ngoại tuyến');el('mpBar').dataset.state='offline'
    el('mpRetry').hidden=false
   }
   if(this.panel?.open)this.paint()
  },
  buttons(){
   el('mpRetry').hidden=!(['stale','error','setup'].includes(this.islandKey)||this.link?.failed||!this.started&&this.last==='MP-START')
  },
  set(text,fields){Object.assign(this.values,fields);this.status=text},
  state(link,text,note){
   this.link=link;this.character=text;this.note=note
   put('mpCharacter',text)
   if(!link.online&&this.inRoom)this.reset(true)
   this.buttons()
  },
  duration(key,start){if(start!=null)this.values[key]=Math.round(performance.now()-start)+' ms'},
  guest(){
   this.link=null;this.note=''
   this.character=['left','suspended','pending'].includes(this.phase)?'Chưa có quyền':this.phase==='unavailable'?'Ngoại tuyến':this.phase==='loading'?'Đang kết nối':'Chưa đăng nhập'
   el('mpBar').dataset.state=this.phase==='loading'?'connecting':this.phase==='unavailable'?'offline':'guest'
   put('mpCharacter',this.character);this.buttons()
  },
  joining(){this.character='Đang kết nối';put('mpCharacter','Đang kết nối');el('mpBar').dataset.state='connecting'},
  reset(sameMap=false){
   if(this.inRoom){this.inRoom=false;this.total(null)}
   this.roster=null;this.clearPing()
   if(!sameMap){this.values.grid=null;this.values.map=null}
   this.values.online=null
   this.serverVersion=null
   if(!sameMap)this.poll(0)
   if(this.panel?.open)this.paint()
  },
  total(value){
   this.count=aggregate(value);this.updated=performance.now()
   if(this.count==null)this.roster=null
   put('mpTotal',String(this.count??'—'))
   el('mpCount').setAttribute('aria-label',(this.count??'—')+' người trực tuyến, mở danh sách')
  },
  stopPoll(){
   clearTimeout(this.timer);this.timer=null
   this.request?.abort();this.request=null
  },
  clockChanged(revision){
   if(this.inRoom||!Number.isSafeInteger(revision)||revision<=(globalThis.islandClock?.config?.revision??0))return
   // Đợi phòng chơi đọc lại RPC, không dùng nội dung broadcast làm cấu hình.
   if(performance.now()<(this.nextHint??0))return
   this.nextHint=performance.now()+4000
   this.poll(3200,true)
  },
  poll(ms,force=false){
   if(this.inRoom||!this.cfg||this.request||document.hidden||!navigator.onLine)return
   // Recreating the character view must not reset the anonymous read interval.
   const wait=force?ms:Math.max(ms,(this.notBefore||0)-performance.now())
   clearTimeout(this.timer);this.timer=setTimeout(()=>this.readCount(),wait)
  },
  async readCount(){
   if(document.hidden||this.inRoom||this.request)return
   const started=performance.now()
   this.notBefore=started+700
   const job=this.request=new AbortController(),timer=setTimeout(()=>job.abort(),8500)
   try{
    const r=await globalThis.islandProtectedFetch(this.cfg.api+'/presence',{signal:job.signal,cache:'no-store',redirect:'error',credentials:'omit'})
    if(!r.ok)throw Error()
    const {online,clock}=await r.json()
    const n=aggregate(online)
    if(this.request===job&&clock)globalThis.islandClock?.sync(clock.serverTime,performance.now()-started,clock)
    if(n==null)throw Error()
    if(this.request===job){this.total(n);this.backoff=30000;this.apiOK=true}
   }catch{
    if(this.request===job){this.total(null);this.apiOK=false;this.backoff=Math.min(180000,(this.backoff||15000)*2)}
   }finally{
    clearTimeout(timer)
    if(this.request===job){this.request=null;this.notBefore=performance.now()+this.backoff;this.poll(this.backoff)}
   }
  },
  displayPing(){
   put('mpLatency',ping(this.ping))
   el('mpPing').setAttribute('aria-label','Ping '+ping(this.ping)+', mở chẩn đoán Internet')
  },
  clearPing(){this.ping=null;this.measured=0;this.displayPing()},
  frame(f,last){
   if(!this.inRoom){this.stopPoll();this.inRoom=true;this.notBefore=0;this.backoff=0}
   if(last&&f.no>last+1)this.values.gaps+=f.no-last-1
   if(f.full)this.serverVersion=['CF-04I','CF-04J','NPC-4I','NPC-4J','HUD-03','FIN-01','CLOCK-03','CLOCK-04','CLOCK-04AB','PORT-01'].includes(f.serverVersion)||/^NPC-(?:4E3[A-Z](?:\.\d{1,3})?|4G\+4H)$/.test(f.serverVersion)?f.serverVersion:null
   this.values.online=f.online;this.total(f.online)
   if(this.roster?.length!==this.count)this.roster=null
  },
  presence(f){
   if(!this.inRoom||document.hidden)return
   this.total(f.online)
   if(!Array.isArray(f.roster)||f.roster.length!==this.count)return
   this.measured=performance.now();this.ping=latency(f.ping)
   this.roster=f.roster
   this.displayPing()
   if(this.panel.open)this.paint()
  },
  show(list=false){
   this.list=list
   el('mpPanel').hidden=list;el('mpList').hidden=!list
   put('mpTitle',list?'Người đang online':'Kết nối và chẩn đoán')
   put('mpNote','');el('mpText').hidden=true
   this.paint()
   if(!this.panel.open)this.panel.showModal()
   this.panel.scrollTop=0
  },
  people(){
   const box=el('mpList'),view=this.link?.view
   if(!this.inRoom||!this.link?.online||!this.roster){
    box.textContent=!this.inRoom?(this.phase==='ready'?'Cần kết nối với phòng để xem danh sách.':'Đăng nhập để xem danh sách người đang online.'):'Chưa có danh sách từ máy chủ.'
    return
   }
   const lines=[]
   for(const [id,ms] of this.roster){
    const a=view.roster.get(id)
    if(!a)continue
    const state=a.wait||a.trip?.bay?'Đang chờ':!a.trip||a.trip.pending?'Đứng nghỉ':a.trip.run?'Chạy':'Đi bộ'
    const row=document.createElement('div')
    for(const s of [a.displayName,state,ping(this.measured?latency(ms):null)]){
     const span=document.createElement('span');span.textContent=s;row.append(span)
    }
    lines.push(row)
   }
   box.replaceChildren(...lines)
  },
  fields(){
   const l=this.link,ready=this.inRoom&&l?.online
   const state=this.phase==='ready'?'Đã đăng nhập':this.phase==='loading'?'Đang xác minh':
    this.phase==='expired'?'Hết phiên':this.phase==='unavailable'?'Chưa xác minh':
    ['pending','left','suspended'].includes(this.phase)?'Chưa có quyền':'Chưa đăng nhập'
   return {network:navigator.onLine?'Có mạng':'Ngoại tuyến',island:islandNames[this.islandKey]||'Chờ dữ liệu',
    auth:ready?'Đã xác minh':l?.blocked&&this.last==='MP-SESSION'?'Phiên không hợp lệ':l?.blocked?'Chưa có quyền':state,
    server:ready?'Đã kết nối':this.apiOK&&this.count!=null?'Đã nhận số tổng':this.apiOK===false?'Chưa liên lạc được':'Chưa xác nhận',
    ws:l?.ws?.readyState===1?'Đã mở':l?.ws?.readyState===0?'Đang mở':l?'Đã ngắt':'Chưa mở',
    character:this.character,map:this.values.map?'Đã nhận':'Chưa nhận',grid:this.values.grid||'Chưa kiểm tra',
    online:this.count??'—',rtt:ping(this.ping),client:document.documentElement.dataset.phase||'CLOCK-04',
    version:this.serverVersion||(this.cfg?this.cfg.version+' · cấu hình':'Chưa biết'),
    attempts:this.values.attempts,error:this.last||'Không có',time:new Date().toLocaleString(islandLocale.locale)}
  },
  paint(){
   if(this.list)return this.people()
   const fields=this.fields()
   for(const [id,node] of Object.entries(this.nodes)){
    const value=islandLocale.text(String(fields[id]))
    if(node.textContent!==value)node.textContent=value
   }
   el('mpDetail').hidden=!this.note||this.inRoom
   put('mpDetail',this.note||'')
   put('mpAdvice',this.inRoom&&this.islandKey==='live'?'Đang nhận dữ liệu phòng.':faults[this.last]||(this.phase==='visitor'?'Đăng nhập để tham gia phòng.':'Kiểm tra mạng và thử kết nối lại.'))
  },
  async copy(){
   // Only named, normalized fields. No DOM, account, server response or exception dump.
   const fields=this.fields()
   const text=Object.entries(labels).map(([k,v])=>islandLocale.text(v)+' · '+islandLocale.text(String(fields[k]))).join('\n')
   try{await navigator.clipboard.writeText(text);put('mpNote','Đã sao chép.')}
   catch{
    const box=el('mpText');box.value=text;box.hidden=false;box.focus();box.select()
    put('mpNote','Chạm giữ để sao chép phần chữ đã chọn.')
   }
  },
  async retry(){
   if(this.busy)return
   this.busy=true
   try{
    if(!this.cfg)await this.config()
    if(!this.mapLoaded&&['setup','error'].includes(this.islandKey))return await this.startIsland()
    if(this.islandKey==='stale')this.rewatch?.()
    const l=this.link
    if(this.mapLoaded&&!this.started&&this.startRoom)await this.startRoom()
    else if(el('claimRetry'))el('claimRetry').click()
    else if(l?.blocked||['pending','left','suspended','unavailable','expired'].includes(this.phase)){
     await identity.reload(true)
     if(this.link===l&&l?.blocked&&this.phase==='ready')l.restart(true)
    }else if(l?.online)l.sync()
    else if(l?.failed||l?.retry)l.restart(true)
    else if(l)l.resume()
    else this.poll(0,true)
    put('mpNote',this.phase==='visitor'?'Đang cập nhật số người. Hãy tự đăng nhập.':'Đã yêu cầu kết nối lại.')
   }finally{setTimeout(()=>{this.busy=false},1200)}
  }
 }
 return api
})()

