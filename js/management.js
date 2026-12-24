'use strict'
// A view inside the existing harbour dialog. Only the server decides permissions.
const islandManagement=(()=>{
 Object.assign(icons,{
  crown:'M3 6l5 5 4-8 4 8 5-5-2 11H5L3 6ZM6 20h12',
  shield:'M12 3 4 6v5q0 7 8 11 8-4 8-11V6L12 3Zm-3 9 2 2 4-5'
 })
 const labels={owner:'Island Owner',manager:'Island Manager',resident:'Resident'}
 const states={active:'Hoạt động',pending:'Chờ duyệt',suspended:'Đình chỉ',left:'Đã rời đảo'}
 const actions={appoint:'Bổ nhiệm Manager',dismiss:'Bãi nhiệm',suspend:'Đình chỉ',restore:'Khôi phục',approve:'Duyệt gia nhập',
  hide:'Ẩn khỏi Wall',publish:'Hiện lại trên Wall'}
 const titles={manageResidents:'Manage Residents',manageManagers:'Manage Managers',reviewWall:'Kiểm duyệt Wall'}
 const canManage=role=>role==='owner'||role==='manager'
 const me=()=>identity.current().record
 let view
 function badge(role){
  if(!Object.hasOwn(labels,role))return ''
  return '<span class="islandRole '+role+'">'+icon(({owner:'crown',manager:'shield',resident:'home'})[role])+labels[role]+'</span>'
 }
 function menu(role){
  if(!canManage(role))return ''
  const item=id=>'<button type="button" id="'+id+'">'+titles[id]+icon('right')+'</button>'
  return '<details class="managementMenu" open><summary>Island Management</summary>'+item('manageResidents')+
   (role==='owner'?item('manageManagers'):'')+item('reviewWall')+'</details>'
 }
 function authorized(v=view){
  return !!v&&v===view&&v.member===me()?.membership_id&&v.role===me()?.role&&canManage(v.role)
 }
 function close(){
  if(!view)return
  clearTimeout(view.timer)
  if(view.confirming)$('#confirm').close()
  view=null
 }
 function control(parent,label,click){
  const b=element(parent,'button',label)
  b.type='button';b.onclick=click
  return b
 }
 function open(parent,page,back){
  close()
  const actor=me()
  if(!canManage(actor?.role)||page==='manageManagers'&&actor.role!=='owner')return back()
  const wall=page==='reviewWall',managers=page==='manageManagers'
  const v=view={role:actor.role,member:actor.membership_id,pass:0,wall,managers,history:[]}
  parent.innerHTML='<button type="button" class="officeLink" id="backToCard">'+icon('left')+'Tài khoản</button>'+
    '<h2 id="officeHeading" tabindex="-1">'+titles[page]+'</h2><div class="memberFilters"></div>'+
    '<div class="memberResults" aria-label="'+titles[page]+'"></div><div class="memberPages"></div>'+
    '<div class="memberFeedback" role="status"></div>'
  v.list=$('.memberResults');v.pages=$('.memberPages');v.feedback=$('.memberFeedback')
  const filters=$('.memberFilters')
  function selectFilter(label,choices){
   const select=element(filters,'select')
   select.setAttribute('aria-label',label)
   for(const [key,value] of Object.entries(choices))element(select,'option',value).value=key
   select.onchange=()=>reset(v)
   return select
  }
  if(wall){
   v.kind=selectFilter('Nội dung',{post:'Bài viết',comment:'Bình luận'})
   v.filter=selectFilter('Hiển thị',{published:'Công khai',hidden:'Đã ẩn'})
  }else{
   v.search=element(filters,'input')
   v.search.type='search';v.search.placeholder='Tìm theo tên';v.search.maxLength=80
   v.search.setAttribute('aria-label',v.search.placeholder)
   v.search.oninput=()=>reset(v,240)
   v.filter=selectFilter('Cấp bậc',managers?{manager:labels.manager,resident:labels.resident}:{'':'Mọi cấp bậc',...labels})
   if(managers){
    v.toggle=control(filters,'Bổ nhiệm Manager mới',()=>{
     v.filter.value=v.filter.value==='resident'?'manager':'resident'
     v.search.value='';reset(v)
    })
   }
  }
  $('#officeHeading').focus({preventScroll:true})
  load(v)
 }
 function reset(v,delay=0){
  clearTimeout(v.timer)
  ++v.pass;v.history=[];v.feedback.textContent=''
  v.timer=setTimeout(()=>load(v),delay)
 }
 function row(v,item){
  const line=element(v.list,'article'),info=element(line,'div')
  line.dataset.item=item.id
  info.className='memberInfo'
  info.innerHTML=office.face(item.avatar_key)
  const text=element(info,'div')
  element(text,'strong',item.display_name).dir='auto'
  const buttons=element(line,'div');buttons.className='memberActions'
  function action(key){
   const b=control(buttons,actions[key],()=>confirmChange(v,item,key))
   b.dataset.action=key
   b.setAttribute('aria-label',actions[key]+' · '+item.display_name)
  }
  if(v.wall){
   element(text,'small',date.format(new Date(item.updated_at)))
   const body=document.createElement('p')
   body.textContent=item.content;body.dir='auto'
   line.insertBefore(body,buttons)
   action(v.filter.value==='hidden'?'publish':'hide')
   return
  }
  const tag=element(text,'div')
  tag.innerHTML=badge(item.role)
  element(tag,'span',states[item.status]).className='memberState '+item.status
  const joined=element(text,'small')
  joined.dataset.joined=item.joined_at
  joined.dataset.number=item.number.padStart(4,'0')
  joined.textContent='#'+joined.dataset.number+(islandLocale.lang==='en'?' · Joined ':' · Gia nhập ')+new Date(item.joined_at).toLocaleDateString(islandLocale.locale)
  if(item.mine||item.role==='owner'||item.status==='left'||v.role==='manager'&&item.role!=='resident')return
  if(item.status==='pending'){
   if(item.role==='resident')action('approve')
   return
  }
  if(v.role==='owner'){
   if(item.role==='manager')action('dismiss')
   else if(item.status==='active')action('appoint')
  }
  if(!v.managers)action(item.status==='active'?'suspend':'restore')
 }
 async function load(v){
  if(!authorized(v)||v.busy)return
  clearTimeout(v.timer)
  const pass=++v.pass,cursor=v.history.at(-1)
  const params=v.wall?{p_kind:v.kind.value,p_hidden:v.filter.value==='hidden',p_before:cursor?.updated_at||null,p_cursor:cursor?.id||null}:
    {p_search:v.search.value.trim(),p_role:v.filter.value||null,p_after:cursor?.number||null}
  if(v.toggle)v.toggle.textContent=v.filter.value==='resident'?'Xem danh sách Manager':'Bổ nhiệm Manager mới'
  v.pages.replaceChildren();v.list.replaceChildren()
  element(v.list,'small','Đang tải…')
  try{
   const items=await islandData.managementList(v.wall,params)
   if(!authorized(v)||pass!==v.pass)return
   if(!items.length&&cursor){v.history.pop();return load(v)}
   v.list.replaceChildren()
   if(!items.length)element(v.list,'small',v.wall?'Chưa có nội dung phù hợp.':'Không tìm thấy cư dân phù hợp.')
   for(const item of items.slice(0,20))row(v,item)
   if(cursor)control(v.pages,'Trang trước',()=>{v.history.pop();load(v)})
   if(items.length>20)control(v.pages,'Trang sau',()=>{v.history.push(items[19]);load(v)})
   v.list.scrollTop=0
  }catch(e){
   if(!authorized(v)||pass!==v.pass)return
   v.list.replaceChildren()
   control(v.list,'Chưa tải được danh sách · Thử lại',()=>load(v))
   if(e.code==='42501')identity.refreshAccess()
  }
 }
 function confirmChange(v,item,key){
  if(!authorized(v)||v.busy||v.confirming)return
  const who=item.display_name+(v.wall?'':' · #'+item.number.padStart(4,'0'))
  const note={appoint:'Người này có thể duyệt và đình chỉ Resident, cùng kiểm duyệt Wall.',
   dismiss:'Người này sẽ trở về cấp Resident và mất quyền quản lý.',
   suspend:'Quyền cư dân sẽ tạm dừng. Nhà và bài viết vẫn được giữ nguyên.',
   restore:'Người này sẽ được truy cập lại với cấp bậc '+labels[item.role]+'.',
   approve:'Người này sẽ trở thành cư dân đang hoạt động.'}
  const params=v.wall?{p_kind:v.kind.value,p_item:item.id,p_hide:key==='hide'}:{p_member:item.id,p_action:key}
  params.p_updated_at=item.updated_at
  v.confirming=true
  ask(actions[key]+'?',who+'\n'+(note[key]||item.content.slice(0,120)),async()=>{
   if(!authorized(v)||v.busy)return
   v.busy=true
   v.feedback.textContent='Đang lưu…'
   v.list.inert=true
   try{
    await islandData.moderate(v.wall,params)
    if(authorized(v))v.feedback.textContent='Đã lưu thay đổi.'
   }catch{
    if(authorized(v)){
     v.feedback.textContent='Chưa xác nhận được thay đổi. Hãy kiểm tra lại danh sách và quyền của bạn.'
     await identity.refreshAccess()
    }
   }finally{
    if(authorized(v)){
     v.busy=false;v.list.inert=false
     load(v)
    }
   }
  })
  $('#confirm').addEventListener('close',()=>{
   v.confirming=false
   if(!$('#confirm').open){
    $('#proceed').onclick=null
    $('#confirm h2').textContent=$('#confirm p').textContent=''
   }
  },{once:true})
 }
 function refresh(){
  if(authorized()&&!view.busy&&!view.confirming)load(view)
 }
 return {badge,menu,open,close,authorized,refresh}
})()
