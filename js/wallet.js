'use strict'
// Credits travel as decimal strings. All arithmetic is in 10^-8 units.
globalThis.islandWallet=(()=>{
 const scale=100000000n,cent=1000000n
 function parse(s){
  if(typeof s!=='string'||!/^[0-9]{1,16}([.,][0-9]{1,8})?$/.test(s))return null
  const [whole,fraction='']=s.split(/[.,]/)
  return BigInt(whole)*scale+BigInt(fraction.padEnd(8,'0'))
 }
 function decimal(n){
  return String(n/scale)+'.'+String(n%scale).padStart(8,'0')
 }
 const money=n=>n==null?'—':'$'+decimal(n)
 const short=n=>money(n).replace(/(\.\d\d\d*?)0+$/,'$1')
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
 let member,balance=null,enabled=false,chat=false,output,version=0,reading=0,refreshTimer,lockedUntil=0
 let pending=null,settling=false,unavailable=false
 const key=()=> 'diary.wallet.v1.'+member
 const errors={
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
   output.hidden=!member
   output.textContent=member?money(balance):''
   output.title=t('Số dư ví','Wallet balance')
  }
  for(const b of document.querySelectorAll('button.wallGift'))b.disabled=!canSend()||balance<cent
  dispatchEvent(new Event('walletchange'))
 }
 function mount(group){
  output=document.createElement('output')
  output.id='walletBalance'
  output.setAttribute('translate','no')
  group.prepend(output)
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
  if(id===member)return
  version++;reading++
  clearTimeout(refreshTimer)
  member=id;pending=null;balance=null;chat=enabled=settling=false
  restore();paint()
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
   balance=parse(data.balance);enabled=data.enabled===true;chat=data.chat===true
   if(!enabled)delay=60000
  }catch{
   if(ticket!==reading)return
   enabled=chat=false;balance=null;delay=30000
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
   balance=parse(state.balance);enabled=state.enabled===true;chat=state.chat===true
   if(JSON.parse(localStorage.getItem(key()))?.request===request)localStorage.removeItem(key())
   pending=null
   lockedUntil=Date.now()+650
   setTimeout(paint,670)
   const sent=state.status==='sent'
   notice(sent?t('Đã gửi tiền.','Money sent.'):t(...(errors[state.status]||errors[reason]||
    ['Chưa gửi tiền. Hãy kiểm tra kết nối.','Money was not sent. Check your connection.'])))
   dispatchEvent(new CustomEvent('walletsettled',{detail:{request,sent}}))
  }catch{
   if(gen===version){enabled=chat=false;balance=null}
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
  if(e.detail>1||e.currentTarget.disabled)return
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
   if(n!=null)notice(t('Đã nhận ','Received ')+money(n))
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
 addEventListener('offline',()=>{reading++;enabled=chat=false;balance=null;paint()})
 addEventListener('online',()=>schedule(0))
 addEventListener('languagechange',paint)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)})
 document.addEventListener('keydown',e=>{
  if(e.repeat&&e.target.closest?.('.wallGift,.moneyPanel,.sendMoney')&&['Enter',' '].includes(e.key))e.preventDefault()
 },true)
 return {parse,decimal,money,short,cent,sync,mount,gift,begin,receive,paint,refresh,canSend,
  get balance(){return balance},get chat(){return chat},get pending(){return !!pending}}
})()
