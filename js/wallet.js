'use strict'
// Credits travel as decimal strings. All arithmetic is in 10^-8 units.
globalThis.islandWallet=(()=>{
 const {units:parse,decimal,balance:exact,money:short,walletBalance}=islandMoney,cent=1000000n
 let booked=null,held=null,chatMax=null,wall=false,panel,page=0,history=null,stamp=0,latest,locked=false
 const descriptions={
  spirit:['Nạp Spirit','Spirit Refill'],
  wall:['Quà trên tường','Wall gift'],chat:['Chuyển trong chat','Chat transfer'],reward:['Thưởng từ quỹ','Reward'],
  refund:['Hoàn tiền','Refund'],service:['Phí dịch vụ AI','AI service fee'],test_credit:['Số dư thử','Test credit']
 }
 function clearPrivate(){
  resetHistory()
  booked=held=balance=chatMax=null;wall=chat=enabled=locked=false
 }
 function apply(data){
  const previousBalance=balance,previousBooked=booked,previousHeld=held
  balance=parse(data.balance);enabled=data.enabled===true;chat=data.chat===true
  booked=parse(data.booked??data.balance);held=parse(data.held);locked=!!data.locked
  if(previousBalance!=null&&(previousBalance!==balance||previousBooked!==booked||previousHeld!==held))resetHistory()
  chatMax=parse(data.chatMax)
  wall=enabled&&data.wall!==false
  if(data.wallReceipt&&latest!==undefined&&latest!==data.wallReceipt)notice(t('Đã nhận $0.01','Received $0.01'))
  latest=data.wallReceipt??null
 }
 const peers=new Map()
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
 let slot,filter='all',loading=false,readAt=0,more=false,failed=false,residentName,character=''
 function rememberPeer(request,name){
  if(!request||typeof name!=='string'||!name.trim())return
  // Names are session-only. Match the exact receipt, never a similar amount or timestamp.
  peers.set(request,name.trim())
  if(peers.size>200)peers.delete(peers.keys().next().value)
 }
 function party(item){
  const name=item.counterparty_name||item.counterparty||(!item.incoming&&peers.get(item.request))
  if(typeof name==='string'&&name.trim())return name.trim()
  switch(item.kind){
   case 'spirit':return 'Private Spirit'
   case 'service':return t('Dịch vụ AI','AI services')
   case 'reward':case 'refund':case 'test_credit':return t('Quỹ Diary Island','Diary Island fund')
   default:return item.incoming?t('Cư dân gửi','From a resident'):t('Cư dân nhận','To a resident')
  }
 }
 const accepts=item=>filter==='all'||(filter==='received')===item.incoming
 const expanded=()=>panel?.isConnected&&!panel.inert&&!panel.closest('[hidden]')
 function node(parent,tag,text){
  const el=document.createElement(tag)
  el.textContent=text;parent.append(el)
  return el
 }
 function renderItems(){
  if(!expanded())return
  const log=panel.querySelector('ol'),rows=document.createDocumentFragment()
  const date=new Intl.DateTimeFormat(islandLocale.locale,{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const items=history?.filter(accepts)??[]
  for(const item of items){
   const line=node(rows,'li','')
   node(line,'strong',party(item)).dir='auto'
   const amount=(['service','spirit'].includes(item.kind)?exact:short)(parse(item.amount))
   node(line,'b',(item.incoming?'+':'−')+amount).className=item.incoming?'in':'out'
   const kind=t(...(descriptions[item.kind]||['Giao dịch','Transfer']))
   const note=typeof item.note==='string'?item.note.trim():''
   node(line,'span',note||kind).dir='auto'
   const time=new Date(item.time)
   const when=node(line,'time',Number.isFinite(+time)?date.format(time):'—')
   if(Number.isFinite(+time))when.dateTime=time.toISOString()
   if(item.status==='legacy')node(line,'small',t('Trước chuyển đổi','Earlier record'))
  }
  log.replaceChildren(rows)
  const state=panel.querySelector('.walletMessage'),next=panel.querySelector('.walletMore')
  state.textContent=failed?t('Chưa tải được lịch sử.','History unavailable.'):
   loading||!history?t('Đang tải…','Loading…'):
   items.length?'' :more?t('Chưa có kết quả trong các lượt đã tải.','No matches in the loaded entries.'):
   filter==='sent'?t('Chưa có giao dịch gửi.','No outgoing transactions.'):
   filter==='received'?t('Chưa có giao dịch nhận.','No incoming transactions.'):t('Chưa có giao dịch.','No transactions yet.')
  state.hidden=!state.textContent
  next.hidden=!more&&!failed
  next.disabled=loading
  next.textContent=failed?t('Thử lại','Retry'):t('Xem thêm','Load more')
 }
 function details(){
  if(!expanded())return
  panel.querySelector('h2').textContent=t('Lịch sử giao dịch','Transaction history')
  panel.querySelector('.walletClose').setAttribute('aria-label',t('Đóng','Close'))
  const tabs=panel.querySelector('[role=tablist]')
  tabs.setAttribute('aria-label',t('Loại giao dịch','Transaction type'))
  for(const tab of tabs.children){
   const selected=tab.dataset.filter===filter
   tab.textContent=({all:t('Tất cả','All'),sent:t('Gửi','Sent'),received:t('Nhận','Received')})[tab.dataset.filter]
   tab.setAttribute('aria-selected',String(selected))
   tab.tabIndex=selected?0:-1
   if(selected)panel.querySelector('[role=tabpanel]').setAttribute('aria-labelledby',tab.id)
  }
  const top=panel.querySelector('dl')
  top.replaceChildren()
  for(const [label,n] of [[t('Đã ghi sổ','Booked'),booked],[t('Tạm giữ','On hold'),held],[t('Khả dụng','Available'),balance]]){
   node(top,'dt',label);node(top,'dd',walletBalance(n))
  }
  panel.querySelector('.walletState').textContent=locked?t('Đang khóa chi','Spending locked'):!enabled?t('Chưa thể gửi tiền','Sending unavailable'):''
  panel.querySelector('p').textContent=t('Số dư chỉ dùng trong Diary Island, không thể rút hoặc đổi thành tiền thật.','This balance is for use in Diary Island only and cannot be withdrawn or exchanged for real money.')
  renderItems()
 }
 function resetHistory(){
  stamp++;history=null;page=0;readAt=0;loading=more=failed=false
 }
 // wallet_history returns 15 rows plus one look-ahead. Filter the combined
 // history, not just the most recent page. Bound automatic reads on sparse tabs.
 async function loadHistory(append=false){
  if(!member||!expanded()||loading||!navigator.onLine)return
  if(append&&!more)return
  if(!append&&!failed&&history&&Date.now()-readAt<5000)return
  const seq=++stamp,owner=member
  loading=true;failed=false
  if(append||!history)renderItems()
  try{
   let index=append?page+1:0
   for(let reads=0;reads<3;reads++){
    const data=await islandData.wallet('wallet_history',owner,{p_page:index})
    if(seq!==stamp||member!==owner)return
    if(data?.member!==owner||!Array.isArray(data.items))throw Error('history')
    const chunk=data.items.slice(0,15)
    if(index===0){
     readAt=Date.now()
     if(page>0&&history&&data.items.length>15&&JSON.stringify(history.slice(0,15))===JSON.stringify(chunk))break
     history=chunk
    }else history.push(...chunk)
    page=index++
    more=data.items.length>15
    if(!expanded()||!more||history.some(accepts))break
   }
  }catch{if(seq===stamp)failed=true}
  finally{if(seq===stamp){loading=false;renderItems()}}
 }
 function close(returnFocus=false){
  slot?.release()
  if(!panel)return
  panel.inert=true
  output.setAttribute('aria-expanded','false')
  if(returnFocus)output.focus({preventScroll:true})
 }
 function toggle(){
  if(!member)return
  if(expanded())return close()
  if(!slot?.open()){
   notice(t('Hãy mở rộng cửa sổ để xem lịch sử ví.','Enlarge the window to view wallet history.'))
   return
  }
  output.setAttribute('aria-expanded','true')
  panel.inert=false
  panel.querySelector('.walletScroll').scrollTop=0
  details()
  void loadHistory()
 }
 function historyPanel(){
  const box=document.createElement('section')
  box.className='walletInfo';box.id='walletInfo';box.inert=true
  box.innerHTML='<div class="walletHeading"><h2 id="walletTitle"></h2><button class="walletClose" type="button">×</button></div>'+
   '<div role="tablist"></div><div class="walletScroll" role="tabpanel" id="walletRows" tabindex="0">'+
   '<ol></ol><div class="walletMessage" role="status"></div><button type="button" class="walletMore"></button>'+
   '<dl></dl><div class="walletState"></div><p></p></div>'
  box.setAttribute('aria-labelledby','walletTitle')
  box.querySelector('.walletClose').onclick=()=>close(true)
  const tabs=box.querySelector('[role=tablist]')
  for(const key of ['all','sent','received']){
   const tab=node(tabs,'button','')
   tab.type='button';tab.id='walletTab-'+key;tab.dataset.filter=key
   tab.setAttribute('role','tab');tab.setAttribute('aria-controls','walletRows')
   tab.onclick=()=>{
    filter=key
    box.querySelector('.walletScroll').scrollTop=0
    details()
    if(more&&!history.some(accepts))void loadHistory(true)
   }
  }
  tabs.onkeydown=e=>{
   const i=[...tabs.children].indexOf(e.target)
   const next={ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[e.key]
   if(next==null)return
   e.preventDefault();tabs.children[next].focus();tabs.children[next].click()
  }
  box.querySelector('.walletMore').onclick=()=>void loadHistory(more)
  return box
 }
 function outside(e){
  if(!expanded()||output.parentElement.contains(e.target)||e.target.closest?.('#mapZoom'))return
  close()
  // Consume a map press used for dismissal before it starts a tap, pan or move.
  if(e.target.id==='view'){e.preventDefault();e.stopImmediatePropagation()}
 }
 addEventListener('pointerdown',outside,true)
 addEventListener('click',outside,true)
 addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.isComposing&&expanded()){
   e.preventDefault();e.stopImmediatePropagation();close(true)
  }
 },true)
 let member,balance=null,enabled=false,chat=false,output,version=0,reading=0,refreshTimer,lockedUntil=0
 let pending=null,settling=false,unavailable=false
 const key=()=> 'diary.wallet.v1.'+member
 const errors={
  wallet_locked:['Ví đang khóa chi.','Spending is locked.'],
  limit_exceeded:['Vượt hạn mức.','Transfer limit exceeded.'],
  insufficient:['Số dư không đủ.','Insufficient balance.'],
  self_gift:['Bạn không thể tự tặng cho mình.','You cannot send money to yourself.'],
  missing_post:['Bài viết không còn công khai.','This post is no longer public.'],
  chat_closed:['Hội thoại đã kết thúc.','The conversation has ended.'],
  invalid_recipient:['Người nhận không còn hợp lệ.','The recipient is unavailable.']
 }
 function canSend(){
  return !!(member&&enabled&&!pending&&!unavailable&&navigator.onLine&&balance!=null&&Date.now()>=lockedUntil)
 }
 function paint(){
  if(output){
   output.parentElement.hidden=!member
   output.hidden=!member
   const amount=output.firstElementChild
   amount.textContent=member?walletBalance(balance):''
   // Keep the old footprint even when the active font has proportional digits.
   amount.dataset.measure=member?exact(balance):''
   output.title=t('Ví của tôi','My wallet')
   output.setAttribute('aria-label',output.title+' · '+output.textContent)
  }
  details()
  for(const b of document.querySelectorAll('button.wallGift'))b.disabled=!wall||!canSend()||balance<cent
  dispatchEvent(new Event('walletchange'))
 }
 function nameplate(){
  if(!residentName)return
  const record=identity.current().record
  const name=member&&record?.membership_id===member?character||record.display_name||'':''
  residentName.textContent=residentName.title=name
  residentName.hidden=!name
 }
 function characterName(value){
  character=typeof value==='string'?value.trim():''
  nameplate()
 }
 function unmount(group){
  if(!group.contains(output))return
  close()
  resetHistory()
  slot?.dispose();slot=null
  panel=residentName=output=null
  character=''
 }
 function mount(group){
  character=''
  close()
  const cluster=document.createElement('div')
  cluster.id='walletCluster';cluster.translate=false
  residentName=document.createElement('span')
  residentName.id='walletName';residentName.dir='auto'
  output=document.createElement('button')
  output.type='button';output.onclick=toggle
  output.id='walletBalance'
  output.append(document.createElement('span'))
  output.setAttribute('aria-expanded','false')
  output.setAttribute('aria-controls','walletInfo')
  panel=historyPanel()
  const identityRow=document.createElement('div')
  identityRow.className='walletIdentityRow'
  const level=document.createElement('span');level.id='characterLevel';level.hidden=true
  identityRow.append(residentName,level)
  cluster.append(identityRow,output,panel)
  // Portrait already isolates pointer events. Keep keyboard actions in the wallet.
  cluster.addEventListener('keydown',e=>e.stopPropagation())
  cluster.addEventListener('click',event=>{
   if(!panel.contains(event.target)&&!output.contains(event.target))toggle()
  })
  group.prepend(cluster)
  slot?.dispose()
  slot=globalThis.islandHUDLayout?.register({panel,anchor:cluster,container:cluster,
   maxWidth:360,maxHeight:452,minWidth:278,minHeight:222,offset:168,dismiss:close})
  nameplate()
  paint()
 }
 // Local storage holds only an opaque ID and its deadline. Other tabs read
 // their own authenticated balance and never receive balances via a broadcast.
 function restore(){
  if(!member)return
  try{
   const item=JSON.parse(localStorage.getItem(key()))
   pending=item?.request&&Number.isFinite(item.until)?item:null
   unavailable=false
  }catch{unavailable=true}
 }
 function sync(id){
  if(id===member)return nameplate()
  version++;reading++;latest=undefined
  peers.clear();filter='all';clearPrivate()
  close()
  if(panel)for(const node of panel.querySelectorAll('ol,dl,.walletState,.walletMessage'))node.replaceChildren()
  clearTimeout(refreshTimer)
  member=id;character='';pending=null;balance=null;chat=enabled=settling=false
  restore();nameplate();paint()
  if(member)schedule(0)
 }
 function schedule(ms){
  clearTimeout(refreshTimer)
  if(member)refreshTimer=setTimeout(refresh,ms)
 }
 async function refresh(){
  if(!member||settling)return
  if(pending&&Date.now()>=pending.until)return settle(pending.request)
  const ticket=++reading
  let delay=document.hidden?30000:6000
  try{
   const data=await islandData.wallet('wallet_state',member)
   if(ticket!==reading||data?.member!==member)return
   apply(data);void loadHistory()
   if(!enabled)delay=60000
  }catch{
   if(ticket!==reading)return
   clearPrivate();delay=30000
  }
  paint()
  schedule(pending?Math.min(delay,Math.max(0,pending.until-Date.now())):delay)
 }
 async function settle(request,reason){
  if(!member||pending?.request!==request||settling)return
  const gen=version
  settling=true;reading++
  try{
   const state=await islandData.wallet('wallet_state',member,{p_resolve:request})
   if(version!==gen||state?.member!==member||pending?.request!==request)return
   if(!state.status)throw Error('unknown')
   apply(state);void loadHistory()
   if(JSON.parse(localStorage.getItem(key()))?.request===request)localStorage.removeItem(key())
   pending=null
   lockedUntil=Date.now()+650
   setTimeout(paint,670)
   const sent=state.status==='sent'
   const paid=parse(state.sentAmount)
   notice(sent?(paid==null?t('Đã gửi tiền.','Money sent.'):t('Đã gửi ','Sent ')+short(paid)):t(...(errors[state.status]||errors[reason]||
    ['Chưa gửi tiền. Hãy kiểm tra kết nối.','Money was not sent. Check your connection.'])))
   dispatchEvent(new CustomEvent('walletsettled',{detail:{request,sent}}))
  }catch{
   if(gen===version){clearPrivate()}
  }finally{
   if(gen===version){settling=false;paint();schedule(pending?4000:6000)}
  }
 }
 function begin(n,send,valid=()=>true){
  const gen=version
  const issue=()=>{
   if(gen!==version||!canSend()||!valid()||n<cent||n>balance)return
   restore()
   if(!canSend()){paint();schedule(0);return}
   const order={request:crypto.randomUUID(),until:Date.now()+13000}
   try{localStorage.setItem(key(),JSON.stringify(order))}
   catch{unavailable=true;paint();return}
   pending=order;reading++;paint();schedule(13100)
   try{send(order.request,decimal(n))}catch{void settle(order.request)}
  }
  if(navigator.locks)void navigator.locks.request(key(),issue)
  else issue()
 }
 function gift(e,id){
  if(e.detail>1||!wall||e.currentTarget.disabled)return
  const button=e.currentTarget
  begin(cent,async(request,amount)=>{
   rememberPeer(request,button.dataset.recipient)
   try{
    const receipt=await islandData.wallet('wallet_send',member,{p_channel:'wall',p_target:id,p_amount:amount,p_request:request})
    void settle(request,receipt.status)
   }catch{void settle(request)}
  },()=>button.isConnected)
 }
 function receive(f,current){
  if(f.event==='payment')void settle(f.request,f.status)
  if(f.event==='credit'&&f.meeting===current?.meeting&&current.phase==='chat'){
   const n=parse(f.amount)
   if(n!=null)notice(t('Đã nhận ','Received ')+short(n))
   void refresh()
  }
 }
 addEventListener('storage',e=>{
  if(!member||e.key!==key())return
  // Another tab may have resolved this ID first, while our reply was lost.
  // Confirm the same receipt here too so a pending chat form can finish.
  if(pending&&e.newValue==null){void settle(pending.request);return}
  if(e.newValue==null)resetHistory()
  restore();paint();schedule(0)
 })
 addEventListener('offline',()=>{reading++;clearPrivate();paint()})
 addEventListener('online',()=>schedule(0))
 addEventListener('languagechange',paint)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)})
 document.addEventListener('keydown',e=>{
  if(e.repeat&&e.target.closest?.('.wallGift,.moneyPanel,.sendMoney')&&['Enter',' '].includes(e.key))e.preventDefault()
 },true)
 return {parse,decimal,money:walletBalance,short,cent,sync,mount,unmount,characterName,gift,rememberPeer,begin,receive,paint,refresh,canSend,
  get wall(){return wall},get chatMax(){return chatMax},get balance(){return balance},get chat(){return chat},get pending(){return !!pending}}
})()
