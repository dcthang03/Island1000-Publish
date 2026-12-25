import {tokenMode,unitsToTokens,tokensToUnits,formatTokens} from './token-format.js?v=d0f3e25444b0fc28'
// Preview conversions are fixed-point. Only a current server quote can be paid.
const format=(n,places=8)=>{
 const digits=n.toString().padStart(places+1,'0')
 return (digits.slice(0,-places)+'.'+digits.slice(-places)).replace(/0+$/,'').replace(/\.$/,'')
}
export function convertRefill(mode,value,price){
 const n=islandWallet.parse(value),p=islandWallet.parse(price)
 if(!n||!p)return ''
 return mode==='usd'?format((n*10000000000n+p/2n)/p):format((n*p+5000000000n)/10000000000n)
}
export function refillPanel(session,refresh){
 const {signal}=session.life
 const member=session.member,key='diary.spirit.payment.'+member
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
 const dialog=document.createElement('dialog')
 dialog.id='spiritRefill'
 dialog.translate=false
 dialog.setAttribute('aria-labelledby','refillTitle')
 dialog.innerHTML='<div class="rfHead"><div><small>PRIVATE SPIRIT</small><h2 id="refillTitle"></h2></div>'+
  '<button type="button" class="rfClose">×</button></div>'+
  '<section class="rfInvite" hidden><b></b><p></p><button type="button" class="rfApprove"></button><button type="button" class="rfDecline"></button></section>'+
  '<div class="rfSummary" hidden></div><button class="rfUpgrade" type="button" hidden></button>'+
  '<div class="rfPrice"></div><div class="rfTrack"><i></i><b></b></div>'+
  '<div class="rfInputs"><label>USD<input inputmode="decimal" autocomplete="off" maxlength="25" placeholder="0.00"></label>'+
  '<label>Spirit (%)<input inputmode="decimal" autocomplete="off" maxlength="25" placeholder="0"></label>'+
  '<label hidden><span>Spirit Units</span><input inputmode="decimal" autocomplete="off" maxlength="25" placeholder="0"></label></div>'+
  '<button class="rfFull" type="button"></button><dl></dl>'+
  '<p role="status"></p><div class="rfActions"><button class="rfHistory" type="button"></button>'+
  '<button type="button" class="rfPay"></button></div><div class="rfList" hidden></div>'
 const $=s=>dialog.querySelector(s)
 const upgrade=$('.rfUpgrade'),summary=$('.rfSummary')
 const [usd,percent,units]=dialog.querySelectorAll('input')
 const fields={usd,percent,units},full=$('.rfFull'),pay=$('.rfPay'),history=$('.rfHistory'),list=$('.rfList')
 const status=$('[role=status]'),rows=$('dl')
 const keys=['current','requested','added','after','charge']
 const cells={}
 for(const k of keys){
  const name=document.createElement('dt'),value=document.createElement('dd')
  value.dataset.value=k;rows.append(name,value);cells[k]=value
 }
 document.body.append(dialog)
 let snapshot,mode='',quote=null,confirmed=false,busy=false,pending=null,receipt=null
 let timer,seq=0,historySeq=0,changed=false
 try{
  const saved=JSON.parse(sessionStorage.getItem(key))
  if(saved?.p_quote?.member===member&&saved.p_request)pending=saved
 }catch{/* Session storage can be unavailable. Keep the key in memory. */}
 const reason=code=>({
  maximum:t('Đã có đủ sáu bình.','All six vessels unlocked.'),
  unavailable:t('Chưa mở bán Spirit.','Spirit sales are currently unavailable.'),
  unconfigured:t('Bình Spirit chưa được cấu hình.','Your Spirit vessel is not configured.'),
  disabled:t('Thanh toán đang tạm khóa.','Payments are currently disabled.'),
  locked:t('Bình Spirit đang khóa.','Your vessel is locked.'),
  pending:t('Một phần Spirit đang được tạm giữ. Bạn có thể nạp sau khi đối soát.','Spirit is on hold. Please wait for settlement before refilling.'),
  full:t('Bình đã đầy.','Your vessel is full.'),
  insufficient:t('Số dư USD không đủ. Hãy chọn số tiền nhỏ hơn.','Insufficient USD. Please choose a smaller amount.'),
  limit_exceeded:t('Vượt giới hạn dịch vụ. Hãy chọn số tiền nhỏ hơn.','Service limit reached. Choose a smaller amount.'),
  too_small:t('Lượng nạp quá nhỏ. Hãy tăng giá trị.','The amount is too small. Increase it.'),
  invalid_amount:t('Nhập số dương với tối đa 8 chữ số thập phân.','Enter a positive number with up to 8 decimal places.'),
  changed:t('Giá hoặc Spirit đã đổi. Kiểm tra lại báo giá.','Price or Spirit changed. Review the new quote.'),
  offline:t('Không thể lấy báo giá. Hãy thử lại.','Could not load a quote. Please try again.')
 })[code]
 function labels(){
  $('#refillTitle').textContent=t('Nạp Spirit','Refill Spirit')
  $('.rfClose').ariaLabel=t('Đóng','Close')
  full.textContent=t('Nạp đầy bình','Refill to Full')
  history.textContent=t('Lịch sử','History')
  const titles=t(['Hiện tại','Muốn nạp','Thực nạp','Sau khi nạp','Thanh toán'],['Current','Requested','Actual refill','After refill','Amount due'])
  keys.forEach((k,i)=>cells[k].previousSibling.textContent=titles[i])
 }
 let reviewed,answering=false
 const invitation=$('.rfInvite'),approve=$('.rfApprove'),decline=$('.rfDecline')
 function showOffer(){
  const item=snapshot?.inbox?.invitation
  invitation.hidden=!item||!!pending||confirmed
  if(invitation.hidden){reviewed=null;return}
  const q=item.quote
  const amount=value=>tokenMode(snapshot?.sale)?formatTokens(value,islandLocale.locale):value+' U'
  if(reviewed!==item.id)reviewed=null
  $('.rfInvite b').textContent=q.mode==='upgrade'?t('Đề nghị mua bình trống','Empty vessel offer'):t('Đề nghị nạp từ ICC','Refill offer from ICC')
  $('.rfInvite p').textContent=(q.mode==='upgrade'?q.count+' → '+q.next+' · ':amount(q.current)+' → '+amount(q.after)+' · +'+amount(q.added)+' · ')+t('Trừ từ ví của bạn ','From your wallet ')+'$'+q.charge+
   ' · '+t('Hết hạn ','Expires ')+new Date(item.expires).toLocaleString(islandLocale.locale)
  approve.textContent=reviewed?t('Xác nhận trả ','Confirm payment ')+'$'+q.charge:t('Xem đề nghị','Review offer')
  decline.textContent=t('Từ chối','Decline')
  approve.disabled=decline.disabled=busy||answering
 }
 async function answer(accept){
  const item=snapshot?.inbox?.invitation
  if(!item||busy||pending||confirmed||answering)return
  if(accept&&reviewed!==item.id){reviewed=item.id;showOffer();return}
  reviewed=null;answering=busy=true;clear();receipt=null;mode='';usd.value=percent.value=units.value=''
  render(null,'')
  let message
  try{
   const r=await islandData.wallet('spirit_refill_decide',member,{p_id:item.id,p_quote:item.quote,p_accept:accept})
   message=r.status==='posted'?t('Giao dịch thành công · ','Transaction successful · ')+r.id:r.status==='declined'?t('Đã từ chối.','Declined.'):
    r.status==='expired'?t('Đề nghị đã hết hạn.','Offer expired.'):reason(r.status)||reason('changed')
   if(['posted','declined','expired','changed'].includes(r.status)&&snapshot.inbox?.invitation?.id===item.id){
    snapshot={...snapshot,inbox:{...snapshot.inbox,invitation:null}}
   }
  }catch{message=t('Chưa xác minh được kết quả. Kiểm tra lịch sử trước khi thử lại.','Check history before retrying.')}
  finally{busy=answering=false}
  if(!signal.aborted){refresh();render(null,'',message)}
 }
 approve.onclick=()=>answer(true)
 decline.onclick=()=>answer(false)
 function render(q,code,text){
  showOffer()
  const s=snapshot?.sale
  const frozen=busy||confirmed||!!pending
  const p=snapshot?.personal,count=p?.count,asTokens=tokenMode(s)
  const quantity=value=>asTokens?formatTokens(value,islandLocale.locale):value+' U'
  units.parentElement.firstElementChild.textContent=asTokens?'Spirit Token':'Spirit Units'
  const buying=q?.mode==='upgrade'
  dialog.toggleAttribute('data-multi',!!count)
  summary.hidden=upgrade.hidden=units.parentElement.hidden=!count
  if(count){
   $('#refillTitle').textContent=t('Quản lý Spirit','Spirit Management')
   full.textContent=t('Nạp đầy tất cả bình','Fill all vessels')
   summary.textContent=count+'/6 · '+quantity(p.balance)+' / '+quantity(p.capacity)+
    (s.pending?' · '+t('Khả dụng ','Available ')+quantity(p.available):'')+
    (!s.configured?' · '+t('Chưa đặt hệ số','Rate not set'):'')
   upgrade.disabled=!!(frozen||count>=6||!s.upgradePrice||!s.enabled||!s.configured||p.status==='Locked')
   upgrade.textContent=count>=6?reason('maximum'):t('Mua thêm 1 bình trống','Buy one empty vessel')+' · '+
    (s.upgradePrice?'$'+s.upgradePrice:t('Chưa mở bán','Not for sale'))
  }
  const blocked=!s?.price||!s.configured||s.fullNow||s.pending||snapshot?.personal.status==='Locked'
  $('.rfPrice').textContent=t('Giá bình đầy','Full vessel price')+' · '+(s?.price?'$'+s.price:'—')
  for(const k in fields)fields[k].disabled=!!(frozen||blocked||!s[k])
  full.disabled=!!(frozen||blocked||!s.full)
  full.setAttribute('aria-pressed',String(mode==='full'))
  const values=buying?{current:p.balance,after:p.balance,added:'0',charge:q.charge}:q??{current:s?.level??p?.pct}
  for(const k of keys)cells[k].textContent=values[k]==null?'—':k==='charge'?'$'+values[k]:count?quantity(values[k]):values[k]+'%'
  $('.rfTrack i').style.width=(Number(values.current)||0)/(count||1)+'%'
  $('.rfTrack b').style.width=(Number(values.after??values.current)||0)/(count||1)+'%'
  pay.disabled=busy||(!pending&&(!quote||code!=='ready'||!s?.enabled))
  pay.textContent=busy?t('Đang xử lý…','Processing…'):pending?t('Thử lại cùng mã','Retry same request'):
   confirmed?t('Xác nhận trả ','Confirm payment ' )+'$'+q.charge:buying?t('Xem lại đơn mua bình','Review vessel purchase'):t('Xem lại','Review')
  history.disabled=busy
  history.textContent=confirmed?t('Sửa','Edit'):t('Lịch sử','History')
  status.textContent=text||reason(code)||(changed?reason('changed'):buying?t('Bình mới trống. Số dư Spirit giữ nguyên.','The new vessel is empty. Your balance stays the same.'):q?.limited?
   t('Chỉ tính tiền cho phần còn trống.','Only the available space is charged.'):'')
 }
 function clear(){
  clearTimeout(timer);seq++;confirmed=false;quote=null
 }
 function schedule(){
  clear()
  if(!dialog.open||busy)return
  if(pending)return render(pending.p_quote,'',t('Chưa rõ kết quả. Thử lại cùng mã để tránh trừ hai lần.','Result unknown. Retry with the same ID to avoid a duplicate.'))
  if(receipt)return render(receipt.quote,'',t('Giao dịch thành công · ','Transaction successful · ')+receipt.id)
  const s=snapshot?.sale
  if(mode==='upgrade'?!s?.upgradePrice:mode&&(!s?.[mode]||!s.price)){mode='';usd.value=percent.value=units.value=''}
  // The booked balance can be full while reservations leave 0% available.
  // Match the server's precedence so a hold is never labelled as a full vessel.
  const issue=snapshot?.personal.status==='Locked'?'locked':!s?.configured?'unconfigured':
   s.pending?'pending':s.fullNow?'full':!s.price||!s.usd&&!s.percent&&!s.full?'unavailable':null
  if(issue&&mode!=='upgrade')return render(null,issue)
  if(!mode)return render(null,s.enabled?'':'disabled')
  const raw=mode==='full'||mode==='upgrade'?'':fields[mode].value.trim().replace(',','.')
  const asTokens=tokenMode(s)
  const value=mode==='units'&&asTokens?tokensToUnits(raw):raw
  if(mode!=='full'&&mode!=='upgrade'){
   const other=mode==='usd'?percent:usd
   const valid=/^[0-9]{1,16}([.][0-9]{1,8})?$/.test(value)
   other.value=valid?convertRefill(mode,value,s.price):''
   if(mode!=='units'){const u=mode==='usd'?percent.value:value;units.value=u&&asTokens?unitsToTokens(u):u}
   if(mode==='units')percent.value=value
   if(!other.value)return render(null,raw?'invalid_amount':'')
  }else usd.value=percent.value=units.value=''
  const id=seq
  render(null,'',t('Đang lấy báo giá…','Getting quote…'))
  timer=setTimeout(async()=>{
   try{
    const result=await islandData.wallet('spirit_refill',member,{p_mode:mode,p_value:value})
    if(signal.aborted||id!==seq)return
    const q=result.quote
    if(q&&q.member!==member)throw Error()
    if(q&&mode==='full'){usd.value=q.charge;percent.value=q.added;units.value=asTokens?unitsToTokens(q.added):q.added}
    if(result.status==='ready'&&q)quote=q
    render(q,result.status)
   }catch{if(!signal.aborted&&id===seq)render(null,'offline')}
  },160)
 }
 function input(k){
  if(busy||pending||confirmed)return
  mode=k;changed=false;receipt=null;list.hidden=true;historySeq++;schedule()
 }
 for(const k in fields)fields[k].oninput=()=>input(k)
 full.onclick=()=>input('full')
 upgrade.onclick=()=>input('upgrade')
 function forget(){
  pending=null
  try{sessionStorage.removeItem(key)}catch{/* No persistent storage. */}
 }
 pay.onclick=async()=>{
  if(busy||!dialog.open||pay.disabled)return
  if(!pending){
   if(!quote)return
   if(!confirmed){
    confirmed=true;changed=false;list.hidden=true;historySeq++
    return render(quote,'ready',t('Kiểm tra số tiền trước khi xác nhận.','Review the amount before you confirm.'))
   }
   pending={p_request:crypto.randomUUID(),p_quote:quote,p_mode:mode,p_value:quote.input}
   try{sessionStorage.setItem(key,JSON.stringify(pending))}catch{/* In-memory retry is still safe. */}
  }
  busy=true;confirmed=false;render(pending.p_quote,'')
  try{
   const result=await islandData.wallet('spirit_refill',member,pending)
   if(signal.aborted)return
   busy=false
   if(result.status==='posted'&&result.id){
    receipt=result;forget();clear();mode='';usd.value=percent.value=units.value=''
    render(result.quote,'',t('Giao dịch thành công · ','Transaction successful · ')+result.id)
    refresh()
   }else{
    forget();clear()
    if(result.status==='changed'){
     changed=true;refresh();schedule()
    }else render(result.quote,result.status)
   }
  }catch(e){
   if(signal.aborted)return
   busy=false
   if(['insufficient','limit_exceeded','finance_locked','request_conflict'].includes(e.message)){
    forget();clear();render(null,reason(e.message)?e.message:'disabled')
   }else schedule()
  }
 }
 async function showHistory(page){
  const id=++historySeq
  list.hidden=false;list.textContent=t('Đang tải…','Loading…')
  try{
   const result=await islandData.wallet('spirit_refill_history',member,{p_page:page})
   if(id!==historySeq||signal.aborted)return
   list.replaceChildren()
   if(!result.items.length)list.textContent=t('Chưa có giao dịch.','No refills yet.')
   for(const r of result.items){
    if(r.member!==member)continue
    const line=document.createElement('p')
    const label={BUY_VESSEL:t('Mua bình','Vessel purchase'),GIFT_VESSEL:t('Tặng bình','Vessel gift'),ADMIN_GIFT:t('Quà tặng','Gift'),BULK_GIFT:t('Quà tặng hàng loạt','Bulk gift'),
     ADMIN_PAID:t('Đề nghị đã xác nhận','Approved offer'),SELF_REFILL:t('Tự nạp','Self refill')}[r.kind]
    const delta=r.added_pct==null?'—':'+'+(tokenMode(snapshot?.sale)?formatTokens(r.added_pct,islandLocale.locale):String(r.added_pct).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')+'%')
    line.textContent=[new Date(r.at).toLocaleString(islandLocale.locale),label,delta,'$'+r.charge].filter(Boolean).join(' · ')+'\n'+r.id
    list.append(line)
   }
   for(const [n,label] of [[page-1,'‹'],[page+1,'›']])if(n>=0&&n*25<result.total){
    const b=document.createElement('button');b.textContent=label;b.onclick=()=>showHistory(n);list.append(b)
   }
  }catch{if(id===historySeq)list.textContent=t('Không đọc được lịch sử.','History unavailable.')}
 }
 history.onclick=()=>{
  if(confirmed){confirmed=false;render(quote,'ready');return}
  if(list.hidden)void showHistory(0)
  else{list.hidden=true;historySeq++}
 }
 $('.rfClose').onclick=()=>{if(!busy)dialog.close()}
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 dialog.onclose=()=>{clear();historySeq++;list.hidden=true}
 addEventListener('languagechange',()=>{labels();if(dialog.open)schedule()},{signal})
 signal.addEventListener('abort',()=>{clear();historySeq++;dialog.remove()},{once:true})
 labels()
 return {
  open(){
   if(dialog.open||signal.aborted)return
   mode='';receipt=null;changed=false;usd.value=percent.value=units.value=''
   dialog.showModal();schedule()
  },
  update(next){
   const previous=snapshot
   snapshot=next
   if(!dialog.open||busy||pending)return
   if(tokenMode(previous?.sale)!==tokenMode(next.sale)){mode='';usd.value=percent.value=units.value='';labels()}
   if(JSON.stringify(previous?.sale)!==JSON.stringify(next.sale)||previous?.personal.status!==next.personal.status||
      JSON.stringify(previous?.inbox)!==JSON.stringify(next.inbox)){
    receipt=null
    changed=!!mode
    schedule()
    if(!list.hidden)void showHistory(0)
   }
  },
  hide(){if(dialog.open&&!busy)dialog.close()}
 }
}
