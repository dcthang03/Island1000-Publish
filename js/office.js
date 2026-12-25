'use strict'
// This single surface hosts arrivals, account settings and the resident card.
const office=(()=>{
 const faces={sail:'Cánh buồm',sun:'Bình minh',pine:'Rừng thông',moon:'Trăng non'}
 function face(key){
  const palettes={sail:['#e8ebe0','#ffce80','#4d8484'],sun:['#ffe2bc','#e78950','#548895'],pine:['#dcebe4','#ffd58c','#427566'],moon:['#394e70','#fff0c9','#7499a9']}
  const [sky,sun,water]=palettes[key]||palettes.sail
  const shape={
   sail:'<path d="M29 13 16 35h13zm3 4v18h13zM13 38h36l-6 7H19z" fill="#fffdf4"/>',
   sun:'<path d="M-2 39 12 26l11 8 18-10 24 14v5H0Z" fill="#897a65"/>',
   pine:'<path d="M21 12 9 31h5L5 43h33l-9-12h5Zm21 8L30 40h25Z" fill="#315e50"/>',
   moon:'<circle cx="42" cy="16" r="11" fill="#394e70"/><path d="M14 12v7m-3-4h6m31 12v6m-3-3h6" stroke="#fff9d4"/>'
  }
  return '<svg class="face" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="'+sky+'"/><circle cx="36" cy="22" r="'+(key==='sun'?15:11)+'" fill="'+sun+'"/><path fill="'+water+'" d="M0 35q14-4 30 1t34-1v32H0Z"/>'+shape[key]+'<path d="M3 48q10-3 22 0t26-1l14-2M20 54h18m9-1h11" stroke="#fff" opacity=".65"/></svg>'
 }
 const heading='<div class="portTitle">'+icon('anchor')+'<span>Văn phòng cảng</span></div>'
 const action=(id,label,primary=false)=>'<button type="button" id="'+id+'" class="'+(primary?'primary':'officeLink')+'">'+label+'</button>'
 const password=(id,label,auto)=>'<div class="officeField"><label for="'+id+'">'+label+'</label><div class="passWrap"><input id="'+id+'" type="password" required minlength="8" name="'+id+'" autocomplete="'+auto+'"><button type="button" data-reveal="'+id+'" aria-label="Hiện mật khẩu" aria-pressed="false">'+icon('eye')+'</button></div></div>'
 const submit=label=>'<button type="submit" class="primary">'+label+'</button>'
 const email='<div class="officeField"><label for="officeEmail">Email</label><input id="officeEmail" type="email" name="email" required autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" placeholder="ban@example.com"></div>'
 const again=password('officeRepeat','Nhập lại mật khẩu','new-password')
 const eyeClosed='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M3 9l-1 3q8 11 16 5M7 6q8-4 15 6l-2 3M10 10a3 3 0 0 0 4 4"/></svg>'
 let dialog,content,invite,mode,returnFocus,pending=false,revision=0,selectedAvatar
 let priorProfile,arrival
 const entry=new URLSearchParams(location.search).get('entry')
 let fromLogo=false,afterAuth=null,restoring=true,buildRequested=false
 function message(text='',good=false){
  const el=$('#officeMessage')
  el.textContent=text;el.hidden=!text;el.classList.toggle('success',good)
  if(text)el.scrollIntoView({block:'nearest'})
 }
 function formFor(register){
  return '<h2 id="officeHeading">'+(register?'Tạo tài khoản':'Chào mừng đến <br>Diary Island')+'</h2>'+
   '<form id="officeForm" novalidate>'+email+
   password('officePassword','Mật khẩu',register?'new-password':'current-password')+
   (register?'<small>Tối thiểu 8 ký tự</small>'+again:'<div class="forgot">'+action('forgot','Quên mật khẩu?')+'</div>')+
   submit(register?'Tạo tài khoản':'Đăng nhập')+'</form>'+
   '<div class="switchMode">'+(register?'Đã có tài khoản? '+action('login','Đăng nhập'):'Chưa có tài khoản? '+action('register','Tạo tài khoản'))+'</div>'
 }
 function card(r){
  const date=new Date(r.joined_at).toLocaleDateString(islandLocale.locale)
  return '<div class="residentCard">'+face(r.avatar_key)+'<div><h2 id="officeHeading" dir="auto"></h2>'+islandManagement.badge(r.role)+'<strong id="residentNumber"></strong></div></div>'+
   '<p id="residentBio" dir="auto"></p><dl class="officeDetails"><dt>Ngày gia nhập</dt><dd>'+date+'</dd><dt>Nhà ở</dt><dd>'+(r.house_id?'Đã có nhà':'Chưa có nhà')+'</dd></dl>'+
   '<p id="accountEmail"></p>'+action('editProfile','Chỉnh sửa hồ sơ',true)+(r.house_id?'':action('browseHomes','Bộ sưu tập kiến trúc'))+
   '<details class="residentGuide"><summary>Hướng dẫn cư dân</summary><p>Chọn một NPC rồi bấm Talk để trò chuyện. Lời bạn nói và câu trả lời của NPC đều công khai. Cư dân ở gần có thể đọc lời thoại khi nhìn thấy người nói. Thư và tin nhắn riêng vẫn được giữ kín.</p></details>'+
   islandManagement.menu(r.role)+
   '<div class="officePair">'+action('changePassword','Đổi mật khẩu')+action('logout','Đăng xuất')+'</div>'
 }
 function editForm(r){
  priorProfile=r
  selectedAvatar=r.avatar_key
  return '<h2 id="officeHeading">Chỉnh sửa hồ sơ</h2><form id="officeForm" novalidate>'+
   '<fieldset><legend>Ảnh đại diện</legend>'+Object.entries(faces).map(([id,name])=>
     '<button type="button" data-avatar="'+id+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(id===selectedAvatar)+'">'+face(id)+'</button>').join('')+'</fieldset>'+
   '<div class="officeField"><label for="myName">Tên hiển thị</label><input id="myName" autocomplete="nickname" required maxlength="80" dir="auto"></div>'+
   '<div class="officeField"><label for="myBio">Tiểu sử</label><textarea id="myBio" rows="3" maxlength="600" dir="auto"></textarea><small>Tối đa 600 ký tự</small></div>'+
   submit('Lưu thay đổi')+'</form>'+action('backToCard','Hủy')
 }
 function show(next){
  const {record:r,phase}=identity.current()
  ++revision
  islandManagement.close()
  mode=phase==='ready'?(['edit','password'].includes(next)?next:'profile'):
    phase==='visitor'||phase==='expired'?(next==='register'?'register':'login'):phase
  const prevEmail=$('#officeEmail')?.value||''
  if(mode==='login'||mode==='register')content.innerHTML=formFor(mode==='register')
  else if(mode==='loading')content.innerHTML='<h2 id="officeHeading">Đang mở hồ sơ…</h2>'
  else if(['suspended','pending','left'].includes(mode)){
   const title={suspended:'Tạm đình chỉ quyền cư dân',pending:'Đang chờ duyệt',left:'Bạn đã rời đảo'}[mode]
   content.innerHTML='<h2 id="officeHeading">'+title+'</h2><p>Bạn vẫn có thể tham quan đảo và đọc Wall công khai.</p>'+
    action('checkAccess','Kiểm tra lại',true)+action('logout','Đăng xuất')
  }
  else if(mode==='unavailable')content.innerHTML='<h2 id="officeHeading">Chưa tải được hồ sơ</h2><p>Kiểm tra kết nối rồi thử lại. Bạn không cần đăng ký lần nữa.</p>'+action('retryProfile','Thử lại',true)+action('logout','Đăng xuất')
  else if(mode==='edit'){
   content.innerHTML=editForm(r)
   if(npcSystem?.control?.resident?.confirmed){
    $('#myName').removeAttribute('maxlength')
    element($('#myName').parentElement,'small','2–24 ký tự · Dùng chung trên hồ sơ, Wall và nhân vật ở các đảo.')
   }
   $('#myName').value=r.display_name;$('#myBio').value=r.bio||''
  }else if(mode==='password'){
   content.innerHTML='<h2 id="officeHeading">Đổi mật khẩu</h2><form id="officeForm" novalidate>'+
     password('oldPassword','Mật khẩu hiện tại','current-password')+
     password('officePassword','Mật khẩu mới','new-password')+again+submit('Lưu mật khẩu')+'</form>'+action('backToCard','Hủy')
  }else{
   content.innerHTML=card(r)
   if(!fromLogo&&npcSystem?.control?.hasControl()){
    const route=npcSystem.control.approachSite('port')
    if(route)content.insertAdjacentHTML('beforeend',action('portWalk','Đi đến cửa cảng'))
   }
   $('#officeHeading').textContent=r.display_name
   $('#residentNumber').textContent='Cư dân #'+String(r.resident_number).padStart(4,'0')
   $('.officeDetails dd').dataset.date=r.joined_at
   $('#residentBio').translate=!r.bio
   $('#residentBio').textContent=r.bio||'Chưa có tiểu sử.'
   $('#accountEmail').textContent=r.email
  }
  if($('#officeEmail'))$('#officeEmail').value=prevEmail
  if($('#officeForm'))$('#officeForm').onsubmit=save
  message(phase==='expired'?'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.':'')
  dialog.dataset.mode=mode;dialog.scrollTop=0
  if(!reduceMotion.matches)content.animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:185})
 }
 function onIdentity({record,phase},background){
  const requested=restoring&&!record&&(phase==='visitor'||phase==='expired')&&(entry==='login'||entry==='register')
  const key=residentRole(record)?record.user_id+':'+record.membership_id+':'+record.role:null
  const entering=key&&key!==arrival
  arrival=key
  if(entering){
   if(dialog.open)dialog.close()
   afterAuth=null;restoring=false;buildRequested=false
   stopCameraSlide()
  }
  if(!record)priorProfile=null
  npcSystem?.control?.sync()
  const b=$('#village'),home=!!record?.house_id,label=home?'Nhà của tôi':'Về làng'
  b.title=label;b.setAttribute('aria-label',label);b.querySelector('span').textContent=label
  if(record)dismissInvite()
  // Activating the owner's controls must not move the map, even at the harbour.
  const intent=dialog.open?(record?.role==='owner'&&afterAuth==='home'?'close':afterAuth):null
  if(record&&intent==='close')dialog.close()
  onlineHome.session(record,restoring?'restore':intent)
  if(record||phase==='visitor'||phase==='expired'||['suspended','pending','left'].includes(phase)){
   if(restoring&&buildRequested&&!dialog.open){
    if(record&&!residentRole(record))harbour.arrive()
    else invite.hidden=false
   }
   restoring=false;afterAuth=null
  }
  window.restoreDiaryView?.()
  if(dialog.open&&(!background||mode==='profile'||(mode==='management'&&!islandManagement.authorized()))){
   if(phase==='visitor'||phase==='expired')content.replaceChildren()
   show()
  }
  if(requested&&!dialog.open)open(entry==='register','logo')
  invalidate()
 }
 function failText(error){
  const code=error?.code
  if(error?.status===429||code?.includes('rate_limit'))return 'Có quá nhiều yêu cầu. Hãy chờ một lát rồi thử lại.'
  if(code==='profile_conflict')return 'Tên đã đổi ở phiên khác. Hãy mở lại hồ sơ trước khi sửa.'
  if(code==='22023')return 'Tên nhân vật cần từ 2 đến 24 ký tự hiển thị.'
  if(code==='signup_not_ready')return 'Đăng ký đang tạm đóng. Đảo chưa bật đăng nhập ngay sau khi tạo tài khoản.'
  if(code==='missing_session')return 'Chưa thể đăng nhập ngay. Hãy thử đăng nhập bằng email vừa nhập.'
  if(code==='email_not_confirmed')return 'Tài khoản chưa được xác nhận. Vui lòng liên hệ quản lý đảo.'
  if(code==='weak_password')return 'Mật khẩu chưa đủ mạnh. Hãy dùng thêm chữ hoa, chữ thường, số và ký tự đặc biệt.'
  if(code==='same_password')return 'Hãy chọn mật khẩu khác mật khẩu hiện tại.'
  if(code==='invalid_credentials'||code==='invalid_password'||code==='current_password_invalid'||(!code&&mode==='login'&&error?.status===400))return mode==='password'?'Mật khẩu hiện tại không đúng.':'Email hoặc mật khẩu không đúng.'
  if(code==='email_address_invalid')return 'Địa chỉ email không hợp lệ.'
  if(code==='user_already_exists'||code==='email_exists')return 'Email này đã được sử dụng. Hãy thử đăng nhập.'
  if(code==='captcha_failed')return 'Chưa xác thực được yêu cầu. Hãy thử lại sau.'
  if(code==='session_expired'||error?.status===401)return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if(!navigator.onLine||!error?.status||error.status>=500)return 'Không thể kết nối với máy chủ. Hãy kiểm tra mạng và thử lại.'
  return 'Không thể hoàn tất yêu cầu. Vui lòng kiểm tra thông tin và thử lại.'
 }
 function invalid(selector,text){
  $(selector).focus();message(text)
 }
 async function processAction(task,done){
  if(pending)return
  const start=revision
  pending=true;message()
  const buttons=Array.from(content.querySelectorAll('button'))
  for(const b of buttons)b.disabled=true
  const send=content.querySelector('button[type=submit]'),label=send?.textContent
  if(send)send.textContent='Đang xử lý…'
  try{
   await trackWrite(task)
   if(start===revision&&dialog.open)done?.()
  }catch(error){
   if(start===revision&&dialog.open)message(failText(error))
  }finally{
   pending=false
   if(send)send.textContent=label
   for(const b of buttons)b.disabled=false
  }
 }
 function save(event){
  event.preventDefault()
  if(pending)return
  if(mode==='edit'){
   if(event.isComposing)return
   const raw=$('#myName').value
   let name=raw,bio=$('#myBio').value.trim()
   if(raw!==priorProfile.display_name){
    if(npcSystem?.control?.resident?.confirmed){
     const checked=checkCharacterName(raw)
     if(!checked.valid)return invalid('#myName','Tên nhân vật cần từ 2 đến 24 ký tự hiển thị.')
     name=checked.name
    }else name=raw.trim()
   }
   if(name!==priorProfile.display_name&&(!name||[...name].length>80))return invalid('#myName','Tên hiển thị cần từ 1 đến 80 ký tự.')
   if([...bio].length>600)return invalid('#myBio','Tiểu sử tối đa 600 ký tự.')
   return processAction(()=>identity.edit(name,bio,selectedAvatar,priorProfile),()=>{show();message('Đã lưu hồ sơ.',true)})
  }
  const mail=$('#officeEmail')?.value.trim(),password=$('#officePassword').value
  if(mode!=='password'&&(!mail||!$('#officeEmail').validity.valid||!/^\S+@[^\s@]+\.[^\s@]+$/.test(mail)))
   return invalid('#officeEmail','Hãy nhập địa chỉ email hợp lệ.')
  if(mode==='password'&&!$('#oldPassword').value)return invalid('#oldPassword','Nhập mật khẩu hiện tại.')
  if([...password].length<8)return invalid('#officePassword','Mật khẩu cần ít nhất 8 ký tự.')
  if($('#officeRepeat')&&$('#officeRepeat').value!==password)return invalid('#officeRepeat','Mật khẩu nhập lại không khớp.')
  if(mode==='password')return processAction(()=>identity.changePassword($('#oldPassword').value,password),()=>{show();message('Đã đổi mật khẩu.',true)})
  const register=mode==='register'
  return processAction(async()=>{
   afterAuth=fromLogo?'close':register?null:'home'
   try{await identity.authenticate(register,mail,password)}
   catch(error){globalThis.mpInfo?.problem('MP-LOGIN');afterAuth=null;throw error}
  })
 }
 function click(event){
  const b=event.target.closest('button')
  if(!b||pending)return
  if(b.dataset.reveal){
   const input=document.getElementById(b.dataset.reveal),reveal=input.type==='password'
   input.type=reveal?'text':'password'
   pressed(b,reveal);b.setAttribute('aria-label',reveal?'Ẩn mật khẩu':'Hiện mật khẩu')
   b.innerHTML=reveal?eyeClosed:icon('eye')
  }else if(b.dataset.avatar){
   selectedAvatar=b.dataset.avatar
   for(const item of $$('[data-avatar]'))pressed(item,item===b)
  }else switch(b.id){
   case 'forgot':message('Khôi phục mật khẩu qua email chưa được mở. Chưa có email nào được gửi.');break
   case 'register':case 'login':show(b.id);break
   case 'editProfile':show('edit');break
   case 'manageResidents':case 'manageManagers':case 'reviewWall':
    if(mode!=='profile')return
    mode=dialog.dataset.mode='management'
    message();dialog.scrollTop=0
    islandManagement.open(content,b.id,()=>show())
    break
   case 'checkAccess':identity.refreshAccess();break
   case 'browseHomes':dialog.close();select(null);openLibrary();break
   case 'backToCard':show();break
   case 'changePassword':show('password');break
   case 'retryProfile':identity.reload();break
   case 'portWalk':dialog.close();npcSystem?.control?.visitSite('port');break
   case 'logout':{
    const view=npcSystem?.control
    if(view?.characterMenu&&(!view.link?.online||view.link.active)){
     dialog.close()
     view.characterMenu.confirm()
    }else processAction(identity.logout)
    break
   }
  }
 }
 function dismissInvite(){if(invite)invite.hidden=true}
 function open(register=false,source='port'){
  if($('#residentClaim[open]'))return
  dismissInvite()
  fromLogo=source==='logo';afterAuth=null
  returnFocus=document.activeElement
  show(register?'register':'login')
  if(!dialog.open)dialog.showModal()
  $('#officeClose').focus({preventScroll:true})
  fit();invalidate()
 }
 function fit(){
  const vv=window.visualViewport
  if(!dialog.open||!vv)return
  dialog.style.setProperty('--visible-height',vv.height+'px')
  dialog.style.setProperty('--visible-top',vv.offsetTop+'px')
  const field=document.activeElement
  if(dialog.contains(field)&&field.matches('input,textarea'))requestAnimationFrame(()=>field.scrollIntoView({block:'nearest'}))
 }
 function bind(){
  $('#tools').insertAdjacentHTML('beforeend','<section id="portInvite" class="glass" hidden><div><strong>Bạn muốn xây nhà tại đây?</strong><p>Hãy ghé bến cảng để trở thành cư dân của đảo.</p>'+action('goRegister','Đến bến cảng',true)+'</div>'+button('inviteClose','Đóng','','close')+'</section>'+
   '<dialog id="office" aria-labelledby="officeHeading"><div id="officeGrip"></div><div class="officeHead">'+heading+button('officeClose','Đóng văn phòng cảng','','close')+'</div>'+
   '<div id="officeBody"></div><button type="button" id="officeDiagnostics" class="mpAccess">Kết nối và chẩn đoán</button><p id="officeMessage" hidden role="status" aria-live="polite"></p></dialog>')
  dialog=$('#office');content=$('#officeBody');invite=$('#portInvite')
  const build=document.documentElement.dataset.build
  element(dialog,'small','Diary Island · '+(build?'Build '+build:'Local Development')).id='buildInfo'
  const logo=$('#brand')
  logo.disabled=false
  // Keep Enter on the logo from also confirming a placement on the map.
  logo.onkeydown=e=>{if(e.key==='Enter')e.stopPropagation()}
  logo.onclick=()=>{
   stopCameraSlide()
   open(false,'logo')
  }
  $('#officeDiagnostics').onclick=()=>mpInfo.show()
  $('#officeClose').onclick=()=>dialog.close()
  $('#goRegister').onclick=()=>harbour.arrive(true)
  $('#inviteClose').onclick=dismissInvite
  dialog.onclose=()=>{
   if(dialog.open)return
   if(npcSystem?.control?.approach?.site==='port')npcSystem.control.approach=null
   islandManagement.close()
   ++revision;afterAuth=null;content.replaceChildren();message();hoverHouse(null);invalidate()
   if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true})
  }
  dialog.onclick=e=>{
   if(e.target!==dialog)return
   const r=dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
  content.onclick=click
  const grip=$('#officeGrip')
  let start
  grip.onpointerdown=e=>{start=e.clientY;grip.setPointerCapture(e.pointerId)}
  grip.onpointerup=e=>{if(start!=null&&e.clientY-start>55)dialog.close();start=null}
  grip.onpointercancel=()=>{start=null}
  for(const key of ['resize','scroll'])window.visualViewport?.addEventListener(key,fit)
  dialog.onfocusin=fit
  addEventListener('pagehide',()=>{if(dialog.open)dialog.close();content.replaceChildren()})
  const url=new URL(location.href)
  buildRequested=url.searchParams.has('build')
  if(buildRequested){
   url.searchParams.delete('build');url.searchParams.delete('direction')
   history.replaceState(null,'',url)
  }
  identity.bind(islandData.client,onIdentity)
 }
 return {bind,open,face,dismissInvite,isOpen:()=>!!dialog?.open}
})()
