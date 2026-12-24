'use strict'
// The public channel only invalidates reads. Personal controls are rebuilt
// whenever the verified identity or a house changes.
const community=(()=>{
 const me=()=>identity.current().record
 const livesHere=e=>!!e&&me()?.house_id===e.remote.id
 const amount=n=>n==null?'Ẩn':BigInt(n).toLocaleString(islandLocale.locale)
 const action=(parent,label,run,cls='')=>{
  const b=element(parent,'button',label);b.type='button';b.className=cls;b.onclick=run;return b
 }
 let epoch=0,focus=null,wall=null,modal,timer,confirming=false
 const active=w=>!!w&&wall===w&&residentPanel.entry===w.e&&w.epoch===epoch
 function reset(){
  epoch++;wall=null;focus=null;modal?.close();clearTimeout(timer);timer=0
  if(residentPanel.entry)renderResident(residentPanel.entry,'wall')
 }
 function configure(e){
  const own=livesHere(e)
  $('#renameHome').hidden=!own
  $('#composer').hidden=!own
  $('.wallHeading span').textContent=own?'Công khai':me()?.house_id?'Cộng đồng':'Công khai · Chỉ đọc'
 }
 function stats(profile){
  if(wall)wall.publicName=profile?.display_name
  if(!profile){$('#totals').hidden=true;return}
  const who=profile.display_name+' · Cư dân #'+profile.number.padStart(4,'0')
  $('#owner').textContent=$('#owner').title=who
  $('.portrait').innerHTML=office.face(profile.avatar_key)
  const totals=$('#totals')
  totals.hidden=true;totals.replaceChildren()
 }
 function changed(house,preview){
  if(preview)thoughts.change(house) // post changes affect only the respective roof
  if(!active(wall))return
  if(timer)return
  timer=setTimeout(()=>{
   timer=0
   if(active(wall))load(wall)
  },220)
 }
 function feedback(e){
  return ({missing_post:'Bài viết không còn công khai.',
    home_required:'Hãy xây nhà trước khi tham gia.',not_author:'Bạn không phải tác giả.',
    invalid_text:'Hãy kiểm tra nội dung và độ dài.',self_gift:'Bạn không thể tự tặng cho mình.'
  })[e?.message]||'Chưa thể lưu. Hãy kiểm tra kết nối và thử lại.'
 }
 async function save(btn,cmd,id,content=null){
  if(!btn||btn.disabled||!me()?.house_id)return false
  const start=epoch,signature=JSON.stringify([cmd,id,content])
  if(btn.signature!==signature){btn.signature=signature;btn.key=crypto.randomUUID()}
  btn.disabled=true
  const sending=cmd==='comment'&&active(wall)?wall:null
  if(sending)sending.sending.add(id)
  try{
   await islandData.send(cmd,id,content,btn.key)
   if(start!==epoch)return false
   btn.key=null;btn.signature=null
   if(cmd==='comment'){
    islandAudio.effect('comment')
    sending?.counts.delete(id)
   }
   if(['publish','edit','delete'].includes(cmd))thoughts.change(null)
   if(active(wall))load(wall)
   return true
  }catch(e){
   if(start===epoch){
    if(modal.open)$('#actionError').textContent=feedback(e)
    else notice(feedback(e))
   }
   return false
  }finally{sending?.sending.delete(id);btn.disabled=false}
 }
 async function publish(e,text){
  if(!livesHere(e))return
  const field=$('#composer textarea'),send=$('#composer .primary')
  if(await save(send,'publish',e.remote.id,text)&&e===residentPanel.entry&&field.value.trim()===text){
   resetComposer();$('#journal').scrollTop=0
  }
 }
 function dialog(title,label,command,id){
  if(modal.open||confirming)return
  modal.innerHTML='<form><h2></h2><div class="fields"></div><div role="status" id="actionError"></div><div class="row"><button type="button">Hủy</button><button type="submit" class="primary"></button></div></form>'
  modal.querySelector('h2').textContent=title
  modal.querySelector('button').onclick=()=>{if(!confirming)modal.close()}
  const submit=modal.querySelector('.primary')
  submit.textContent=label
  modal.querySelector('form').onsubmit=async e=>{
   e.preventDefault()
   if(confirming||submit.disabled)return
   const text=modal.querySelector('textarea')?.value.trim()
   if(text===''){$('#actionError').textContent='Nhập nội dung bài viết.';return}
   confirming=true
   const done=await save(submit,command,id,text)
   confirming=false
   if(done){modal.close();notice(({edit:'Đã lưu bài viết.'})[command]||'Đã xóa.')}
  }
  return modal.querySelector('.fields')
 }
 function edit(row){
  const wrap=dialog('Chỉnh sửa bài viết','Lưu thay đổi','edit',row.id)
  if(!wrap)return
  const field=element(wrap,'textarea');field.value=row.content;field.rows=6;field.maxLength=3000
  field.setAttribute('aria-label','Nội dung bài viết')
  modal.showModal()
 }
 function remove(id,comment=false){
  if(dialog(comment?'Xóa bình luận này?':'Xóa bài viết này?','Xóa',comment?'delete_comment':'delete',id))modal.showModal()
 }
 function dateLine(el,row){
  const d=new Date(row.created_at)
  const date=element(el,'time',postTime.format(d)+' · '+postDate.format(d))
  date.dateTime=d.toISOString()
 }
 function more(parent,run){
  const b=action(parent,'Xem thêm',()=>{b.disabled=true;run()},'pageMore')
 }
 async function replies(w,article,row,limit=16){
  const thread=article.querySelector('.thread'),list=thread.querySelector('.replies')
  if(thread.hidden)return
  const request=thread.pass=(thread.pass||0)+1
  thread.limit=limit
  try{
   const rows=[]
   let hasMore
   do{
    const data=await islandData.community('comments',row.id,rows.at(-1))
    if(!active(w)||request!==thread.pass||!thread.isConnected)return
    rows.push(...data.items.slice(0,16));hasMore=data.items.length>16
   }while(hasMore&&rows.length<limit)
   list.replaceChildren()
   if(!rows.length)element(list,'small','Chưa có bình luận.')
   for(const item of rows){
    const line=element(list,'div')
    element(line,'strong',item.mine?me()?.display_name??item.display_name:item.display_name).toggleAttribute('data-self',!!item.mine)
    dateLine(line,item)
    element(line,'p',item.content).dir='auto'
    if(item.mine&&me()?.house_id)action(line,'Xóa',()=>remove(item.id,true),'link')
   }
   if(hasMore)more(list,()=>replies(w,article,row,limit+16))
  }catch{list.replaceChildren();action(list,'Thử tải lại',()=>replies(w,article,row,limit))}
 }
 function article(w,row){
  let a=w.nodes.get(row.id)
  if(!a){
   a=document.createElement('article');a.dataset.post=row.id
   a.innerHTML='<div class="byline"><div></div></div><p dir="auto"></p><section></section><div class="thread" hidden><div class="replies"></div></div>'
   w.nodes.set(row.id,a)
   if(me()?.house_id){
    const form=element(a.querySelector('.thread'),'form'),field=element(form,'input')
    field.placeholder='Viết bình luận…';field.maxLength=800;field.required=true;field.setAttribute('aria-label','Bình luận')
    const send=element(form,'button','Gửi')
    form.onsubmit=async e=>{
     e.preventDefault()
     const text=field.value.trim()
     if(text&&await save(send,'comment',row.id,text)&&field.value.trim()===text)field.value=''
    }
   }
  }
  const by=a.querySelector('.byline>div'),bar=a.querySelector('section'),thread=a.querySelector('.thread')
  by.replaceChildren();bar.replaceChildren()
  element(by,'strong',row.mine?me()?.display_name??row.display_name:row.display_name).toggleAttribute('data-self',!!row.mine);dateLine(by,row)
  a.querySelector('p').textContent=row.content
  const reaction=(kind,label,n,run)=>{
   const b=action(bar,'',run,kind)
   b.title=label;b.setAttribute('aria-label',label+' · '+n)
   b.innerHTML=icon(kind);element(b,'span',amount(n))
   if(kind!=='comment')b.disabled=!me()?.house_id||row.mine
   return b
  }
  if(me()&&!row.mine){
   const gift=action(bar,'',e=>islandWallet.gift(e,row.id),'wallGift')
   gift.innerHTML=icon('gift')+'<span>$0.01</span>'
   gift.dataset.recipient=row.display_name
   gift.title='Tặng $0.01 cho '+row.display_name
   gift.setAttribute('aria-label',gift.title)
   gift.disabled=!islandWallet.wall||!islandWallet.canSend()||islandWallet.balance<islandWallet.cent
  }
  const reply=reaction('comment','Bình luận',row.comments,()=>{
   thread.hidden=!thread.hidden;reply.setAttribute('aria-expanded',String(!thread.hidden))
   if(!thread.hidden)replies(w,a,row)
  })
  reply.setAttribute('aria-expanded',String(!thread.hidden))
  if(!thread.hidden)replies(w,a,row,thread.limit)
  if(row.mine&&me()?.house_id){
   const tools=element(by,'div')
   action(tools,'Sửa',()=>edit(row),'link')
   action(tools,'Xóa',()=>remove(row.id),'link')
  }
  return a
 }
 async function load(w){
  const pass=++w.pass,rows=[]
  const {e,feed}=w
  let hasMore
  try{
   do{
    const data=await islandData.community('wall',e.remote.id,rows.at(-1))
    if(!active(w)||pass!==w.pass)return
    if(data.missing){feed.replaceChildren();$('#totals').hidden=true;return}
    if(!rows.length)stats(data.profile&&livesHere(e)?{...data.profile,display_name:me().display_name,avatar_key:me().avatar_key}:data.profile)
    rows.push(...data.items.slice(0,16));hasMore=data.items.length>16
   }while(hasMore&&rows.length<w.limit)
   for(const child of [...feed.children])if(child.tagName!=='ARTICLE')child.remove()
   // Only increases on already visible posts count as incoming comments.
   if(rows.some(r=>w.counts.get(r.id)<r.comments&&!w.sending.has(r.id)))islandAudio.effect('comment')
   w.counts=new Map(rows.map(r=>[r.id,r.comments]))
   const ids=new Set(rows.map(r=>r.id))
   for(const [id,el] of w.nodes)if(!ids.has(id)){el.remove();w.nodes.delete(id)}
   if(!rows.length){
    const blank=element(feed,'div');blank.className='empty';blank.innerHTML=icon('wall')
    element(blank,'p','Chưa có bài viết công khai.')
   }
   for(const [i,row] of rows.entries()){
    const el=article(w,row)
    if(feed.children[i]!==el)feed.insertBefore(el,feed.children[i]||null)
   }
   if(hasMore)more(feed,()=>{w.limit+=16;load(w)})
   if(focus?.house===e.remote.id){
    const el=w.nodes.get(focus.post);focus=null
    if(el){
     if(residentPanel.mobile&&$('#grip').getAttribute('aria-expanded')==='false')$('#grip').click()
     el.classList.add('featured')
     requestAnimationFrame(()=>el.scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'instant':'smooth'}))
     setTimeout(()=>el.classList.remove('featured'),2900)
    }
   }
  }catch{
   if(!active(w)||pass!==w.pass)return
   feed.querySelector('.pageMore')?.remove()
   action(feed,'Không tải được Wall · Thử lại',()=>load(w),'pageMore')
  }
 }
 function show(e,feed){
  wall={e,feed,epoch,pass:0,limit:16,nodes:new Map(),counts:new Map(),sending:new Set()}
  load(wall)
 }
 function bind(){
  modal=element($('#tools'),'dialog');modal.id='socialAction';modal.className='islandAction'
  modal.oncancel=e=>{if(confirming)e.preventDefault()}
  modal.onclose=()=>{if(!modal.open)modal.replaceChildren()}
  const rename=action($('#houseMenu'),'Đổi tên nhà',()=>onlineHome.confirm(residentPanel.entry))
  rename.id='renameHome';rename.hidden=true
 }
 function profileChanged(){
  if(!me()||!active(wall))return
  for(const name of wall.feed.querySelectorAll('strong[data-self]'))name.textContent=me().display_name
  if(livesHere(wall.e))$('#owner').textContent=$('#owner').title=me().display_name+' · Cư dân #'+String(me().resident_number).padStart(4,'0')
  load(wall)
 }
 // Không mở Wall hoặc đọc thêm dữ liệu khi người chơi mở menu trên bản đồ.
 function ownerName(e){
  if(e.remote&&livesHere(e))return me().display_name
  return wall?.e===e&&wall.epoch===epoch?wall.publicName:null
 }
 return {ownerName,bind,show,profileChanged,publish,configure,reset,changed,openPost(e,id){focus={house:e.remote.id,post:id};select(e)}}
})()
