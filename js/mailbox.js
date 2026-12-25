'use strict'
const islandMailbox=(()=>{
 let member=null,epoch=0,serial=0,button,dialog,badge,body,title,closeButton,sending=false,pendingCount=false,lastPoll=0,timer
 const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
 const me=()=>identity.current().record?.membership_id
 const active=()=>shared&&identity.current().phase==='ready'&&!!me()
 const node=(parent,tag,text='',cls='')=>{
  const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e
 }
 const btn=(parent,text,handler,cls='')=>{
  const e=node(parent,'button',text,cls);e.type='button';e.onclick=handler;return e
 }
 function target(kind,id){return uuid.test(id??'')?{kind,id}:null}
 function house(e){return active()&&e?.remote&&!e.remote.demo&&identity.current().record.house_id!==e.remote.id?target('house',e.remote.id):null}
 function actor(a){return active()&&a&&!a.npcId&&a!==npcSystem?.control?.actor?target('instance',a.instanceId):null}
 function err(e){
  return ({recipient_unavailable:t('Không tìm thấy người nhận.','Recipient unavailable.'),recipient_changed:t('Người nhận đã thay đổi. Vui lòng mở lại thư.','Recipient changed. Reopen the letter.'),mail_rate_limit:t('Đã đạt giới hạn gửi thư. Thử lại sau.','Mail limit reached. Try later.')})[e?.message]||t('Chưa thể kết nối hộp thư. Thử lại.','Mailbox unavailable. Try again.')
 }
 async function call(action,fields={}){return islandData.mail(action,member,fields)}
 function ensure(){
  if(button)return
  button=document.createElement('button');button.type='button';button.id='residentMailbox';button.className='glass';button.hidden=true
  button.setAttribute('aria-label',t('Hộp thư','Mailbox'))
  const mark=node(button,'span','✉');mark.setAttribute('aria-hidden','true')
  node(button,'span',t('Hộp thư','Mailbox'),'mailLabel')
  badge=node(button,'strong','0','mailBadge');badge.hidden=true
  button.onclick=inbox
  dialog=document.createElement('dialog');dialog.id='residentMailDialog';dialog.className='glass';dialog.setAttribute('aria-labelledby','residentMailTitle')
  const head=node(dialog,'header','','mailHead')
  title=node(head,'h2');title.id='residentMailTitle'
  closeButton=btn(head,'×',()=>{if(!sending)dialog.close()},'mailClose');closeButton.setAttribute('aria-label',t('Đóng','Close'))
  body=node(dialog,'div','','mailBody')
  dialog.oncancel=e=>{if(sending)e.preventDefault()}
  dialog.onclose=()=>{if(!dialog.open){serial++;body.replaceChildren()}}
  document.body.append(dialog)
 }
 function place(){
  if(!button||!member)return
  const energy=document.querySelector('.spiritEnergy:not([hidden])')
  const hud=energy??document.querySelector('#hudIdentity')
  if(hud&&button.parentElement!==hud)hud.append(button)
  button.hidden=!hud
  button.querySelector('.mailLabel').textContent=t('Hộp thư','Mailbox')
  button.setAttribute('aria-label',t('Hộp thư','Mailbox'))
 }
 function count(n){
  if(!badge)return
  n=Number(n)||0;badge.hidden=n<=0;badge.textContent=n>99?'99+':String(n)
 }
 async function poll(force=false){
  if(!member||document.hidden||pendingCount||(!force&&Date.now()-lastPoll<15000))return
  const e=epoch;pendingCount=true;lastPoll=Date.now()
  try{const result=await call('count');if(e===epoch)count(result.unread)}catch{}
  finally{if(e===epoch)pendingCount=false}
 }
 function sync(){
  const id=active()?me():null
  if(member!==id){
   epoch++;serial++;member=id;pendingCount=false;lastPoll=0;sending=false
   if(dialog?.open)dialog.close()
   if(closeButton)closeButton.disabled=false
   if(button){button.remove();button.hidden=true;count(0)}
  }
  if(!id){clearInterval(timer);timer=null;return}
  ensure();place();poll()
  timer??=setInterval(()=>{if(!active()||me()!==member){sync();return}place();poll()},1000)
 }
 function open(label){
  sync();if(!member)return null
  serial++;title.textContent=label;body.replaceChildren()
  if(!dialog.open)dialog.showModal()
  return {serial,epoch}
 }
 const valid=k=>k&&k.serial===serial&&k.epoch===epoch&&dialog?.open&&member===me()
 const nearHouse=to=>to.kind!=='house'||entries.some(e=>e.remote?.id===to.id&&buildingInteractions.near(e))
 const rangeMessage=()=>t('Đến trong phạm vi 12 m trước cửa nhà.','Move within 12 m of the front door.')
 async function compose(to){
  if(!to)return
  if(!nearHouse(to))return notice(rangeMessage())
  const key=open(t('Gửi thư','Send letter'));if(!key)return
  const status=node(body,'p',t('Đang tìm người nhận…','Finding recipient…'),'mailStatus')
  try{
   const r=await call('resolve',{p_kind:to.kind,p_target:to.id})
   if(!valid(key))return
   if(r.self){status.textContent=t('Đây là hộp thư của bạn.','This is your mailbox.');return}
   status.textContent=t('Đến: ','To: ')+r.name
   const form=node(body,'form','','mailForm')
   const area=node(form,'textarea');area.required=true;area.maxLength=3000;area.rows=6
   area.placeholder=t('Viết thư riêng…','Write a private letter…');area.setAttribute('aria-label',area.placeholder)
   const submit=node(form,'button',t('Gửi thư','Send letter'),'primary');submit.type='submit'
   const note=node(form,'p','','mailStatus')
   let request=crypto.randomUUID(),sentBody=''
   form.onsubmit=async e=>{
    e.preventDefault();if(sending||!valid(key)||!area.value.trim())return
    if(!nearHouse(to)){note.textContent=rangeMessage();return}
    const content=area.value.trim()
    if(sentBody&&content!==sentBody)request=crypto.randomUUID()
    sentBody=content;sending=true;submit.disabled=true;area.disabled=true;closeButton.disabled=true
    note.textContent=t('Đang gửi…','Sending…')
    try{
     await call('send',{p_kind:to.kind,p_target:to.id,p_expected:r.recipient,p_body:content,p_request:request})
     if(valid(key)){body.replaceChildren();node(body,'p',t('Đã gửi thư.','Letter sent.'));btn(body,t('Đóng','Close'),()=>dialog.close())}
    }catch(e){if(valid(key))note.textContent=err(e)}
    finally{if(key.epoch===epoch){sending=false;closeButton.disabled=false;submit.disabled=false;area.disabled=false}}
   }
   area.focus()
  }catch(e){if(valid(key))status.textContent=err(e)}
 }
 async function wall(a){
  const to=actor(a);if(!to)return
  const key=open(t('Xem tường','View wall'));if(!key)return
  const status=node(body,'p',t('Đang tìm nhà…','Finding home…'))
  try{
   const r=await call('resolve',{p_kind:to.kind,p_target:to.id})
   if(!valid(key))return
   const e=entries.find(e=>e.remote?.id===r.house&&completed(e))
   if(!e){status.textContent=t('Cư dân này chưa có tường công khai.','This resident has no public wall.');return}
   if(!buildingInteractions.near(e)){status.textContent=rangeMessage();return}
   dialog.close();select(e)
  }catch(e){if(valid(key))status.textContent=err(e)}
 }
 function detail(letter){
  const key=open(t('Thư từ ','Letter from ')+letter.sender_name);if(!key)return
  node(body,'time',new Date(letter.created_at).toLocaleString(islandLocale.locale))
  node(body,'p',letter.body,'mailText')
  const actions=node(body,'div','','mailActions')
  btn(actions,t('Hộp thư','Inbox'),inbox)
  btn(actions,t('Trả lời','Reply'),()=>compose(target('reply',letter.id)),'primary')
  if(!letter.read_at)call('read',{p_target:letter.id}).then(()=>poll(true),()=>{if(valid(key))node(body,'p',t('Chưa đánh dấu đã đọc.','Could not mark as read.'),'mailStatus')})
 }
 async function inbox(){
  const key=open(t('Hộp thư','Mailbox'));if(!key)return
  const status=node(body,'p',t('Đang tải thư…','Loading letters…'),'mailStatus')
  const list=node(body,'div','','mailList')
  async function page(cursor){
   try{
    const r=await call('inbox',cursor?{p_before:cursor.created_at,p_cursor:cursor.id}:{})
    if(!valid(key))return
    count(r.unread);status.textContent=''
    if(!cursor&&!r.letters?.length)status.textContent=t('Chưa có thư.','No letters yet.')
    for(const l of r.letters??[]){
     const b=btn(list,'',()=>detail(l),'mailLetter')
     b.classList.toggle('unread',!l.read_at)
     node(b,'strong',l.sender_name);node(b,'small',new Date(l.created_at).toLocaleString(islandLocale.locale));node(b,'span',l.body)
    }
    if(r.letters?.length===30){const more=btn(list,t('Tải thêm','Load more'),()=>{more.remove();page(r.letters.at(-1))})}
   }catch(e){if(valid(key)){status.textContent=err(e);btn(status,t('Thử lại','Retry'),()=>{status.replaceChildren();page(cursor)})}}
  }
  page()
 }
 return {sync,house,actor,compose,wall,inbox}
})()
globalThis.islandMailbox=islandMailbox
