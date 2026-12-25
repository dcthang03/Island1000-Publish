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
 function details(){
  if(!expanded())return
  panel.querySelector('h2').textContent=t('Ví của tôi','My wallet')
  panel.querySelector('.walletClose').setAttribute('aria-label',t('Đóng','Close'))
  panel.querySelector('p').textContent=t('Số dư chỉ dùng trong Diary Island, không thể rút hoặc đổi thành tiền thật.','This balance is for use in Diary Island only and cannot be withdrawn or exchanged for real money.')
  panel.querySelector('h3').textContent=t('Lịch sử giao dịch','Transaction history')
  const node=(parent,tag,label)=>{
   const e=document.createElement(tag);e.textContent=label;parent.append(e);return e
  }
  const top=panel.querySelector('dl')
  top.replaceChildren()
  for(const [label,n] of [[t('Đã ghi sổ','Booked'),booked],[t('Tạm giữ','On hold'),held],[t('Khả dụng','Available'),balance]]){
   node(top,'dt',label);node(top,'dd',walletBalance(n))
  }
  panel.querySelector('.walletState').textContent=locked?t('Đang khóa chi','Spending locked'):!enabled?t('Chưa thể gửi tiền','Sending unavailable'):''
  const log=panel.querySelector('ol')
  log.replaceChildren()
  if(!history||!history.length)node(log,'li',history===false?t('Chưa tải được lịch sử.','History unavailable.'):history?t('Chưa có giao dịch.','No transactions yet.'):t('Đang tải…','Loading…'))
  else for(const item of history.slice(0,15)){
   const line=node(log,'li',''),info=node(line,'div','')
   node(info,'strong',t(...(descriptions[item.kind]||['Giao dịch','Transfer'])))
   const status=item.status==='legacy'?t('Trước chuyển đổi','Earlier record'):t('Đã ghi sổ','Posted')
   node(info,'small',new Date(item.time).toLocaleString(islandLocale.locale,{timeZone:'Asia/Ho_Chi_Minh'})+' · '+status)
   const side=item.incoming?t('Thu','In'):t('Chi','Out')
   node(line,'b',side+' '+(['service','spirit'].includes(item.kind)?exact:short)(parse(item.amount))).className=item.incoming?'in':'out'
  }
  const [prev,next]=panel.querySelectorAll('footer button')
  prev.textContent=t('Trang trước','Previous');prev.disabled=!page||history===null
  next.textContent=t('Trang sau','Next');next.disabled=!(history?.length>15)
  panel.querySelector('footer span').textContent=String(page+1)
 }
 // Reuse the current page and any outstanding request across quick toggles.
 let loading=false,readAt=0,residentName,character=''
 function resetHistory(){
  stamp++;history=null;readAt=0;loading=false
 }
 async function loadHistory(replace=false){
  if(!member||!expanded())return
  if(replace){resetHistory();details()}
  if(loading||history&&Date.now()-readAt<6000)return
  const seq=++stamp
  loading=true
  try{
   const data=await islandData.wallet('wallet_history',member,{p_page:page})
   if(seq!==stamp||data.member!==member)return
   history=data.items;readAt=Date.now()
  }catch{if(seq!==stamp)return;history=false}
  finally{if(seq===stamp)loading=false}
  details()
 }
 const expanded=()=>panel?.isConnected&&!panel.inert&&!panel.closest('[hidden]')
 function close(returnFocus=false){
  if(!panel)return
  panel.inert=true
  output.setAttribute('aria-expanded','false')
  if(returnFocus)output.focus({preventScroll:true})
 }
 function toggle(){
  if(!member)return
  if(expanded())return close()
  output.setAttribute('aria-expanded','true')
  panel.inert=false
  details()
  void loadHistory()
 }
 function dropdown(){
  const box=document.createElement('section')
  box.className='walletInfo';box.id='walletInfo';box.inert=true
  box.innerHTML='<div class="walletHeading"><h2 id="walletTitle"></h2><button class="walletClose" type="button">×</button></div><dl></dl><div class="walletState"></div><p></p><h3></h3><ol></ol><footer><button type="button"></button><span></span><button type="button"></button></footer>'
  box.setAttribute('aria-labelledby','walletTitle')
  box.querySelector('.walletClose').onclick=()=>close(true)
  const [prev,next]=box.querySelectorAll('footer button')
  prev.onclick=()=>{page--;void loadHistory(true)}
  next.onclick=()=>{page++;void loadHistory(true)}
  return box
 }
 function outside(e){
  if(!expanded()||output.contains(e.target)||panel.contains(e.target))return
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
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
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
  panel=dropdown()
  cluster.append(residentName,output,panel)
  // Portrait already isolates pointer events. Keep keyboard actions in the wallet.
  cluster.addEventListener('keydown',e=>e.stopPropagation())
  group.prepend(cluster)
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
  page=0;clearPrivate()
  close()
  if(panel)for(const node of panel.querySelectorAll('ol,dl,.walletState,footer span'))node.replaceChildren()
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
  restore();paint();schedule(0)
 })
 addEventListener('offline',()=>{reading++;clearPrivate();paint()})
 addEventListener('online',()=>schedule(0))
 addEventListener('languagechange',paint)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)})
 document.addEventListener('keydown',e=>{
  if(e.repeat&&e.target.closest?.('.wallGift,.moneyPanel,.sendMoney')&&['Enter',' '].includes(e.key))e.preventDefault()
 },true)
 return {parse,decimal,money:walletBalance,short,cent,sync,mount,unmount,characterName,gift,begin,receive,paint,refresh,canSend,
  get wall(){return wall},get chatMax(){return chatMax},get balance(){return balance},get chat(){return chat},get pending(){return !!pending}}
})()
