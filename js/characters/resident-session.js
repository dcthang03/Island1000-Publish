import {appearances} from './owner/portrait.js?v=0d44c18458d4d55c'
import {loadAtlas} from './engine.js?v=0d319bcb90350609'
import {CharacterEntity,IdleController} from './character.js?v=013605594ba1a8c5'

const options=appearances.slice(1)
const find=id=>options.find(o=>o.id===id)
const fieldName='Tên này sẽ thay thế tên hiển thị trên hồ sơ và Wall của bạn.'
function suggestion(name,record){
 const text=name.trim()
 if(!text||text.includes('@')||[record.user_id,record.membership_id,record.email].includes(text)||
  /^Cư dân(?: \d+)?$/iu.test(text)||/^(?:[\da-f]{32}|[\da-f-]{36})$/i.test(text))return ''
 return name
}
function problem(error){
 if(error?.code==='42501'||error?.status===401)return 'Phiên hoặc quyền cư dân đã thay đổi. Hãy kiểm tra lại.'
 if(['PGRST202','42P01','42883'].includes(error?.code))return 'Đảo chưa mở tính năng nhân vật. Vui lòng thử lại sau.'
 if(error?.code==='22023')return 'Tên hoặc mẫu không hợp lệ. Hãy kiểm tra lại.'
 if(error?.image)return 'Chưa tải được hình nhân vật. Hãy thử tải lại.'
 return 'Chưa kết nối được với đảo. Hãy kiểm tra mạng và thử lại.'
}

// One instance per verified identity. No browser persistence or client-side entitlement.
export class ResidentSession{
 life=new AbortController()
 confirmed=false
 busy=false
 constructor(control,r){
  this.control=control
  this.member=r.membership_id
  this.uid=r.user_id
  this.role=r.role
  const signal=this.life.signal
  this.dialog=document.createElement('dialog')
  const d=this.dialog
  d.id='residentClaim'
  d.lang='vi'
  d.setAttribute('aria-labelledby','claimTitle')
  d.setAttribute('aria-describedby','claimNote')
  d.setAttribute('aria-modal','true')
  d.oncancel=e=>e.preventDefault()
  d.onclose=()=>{if(this.live()&&!this.confirmed&&!d.open)d.showModal()}
  for(const type of ['pointerdown','pointerup','click','wheel','dblclick','keydown','keyup'])
   d.addEventListener(type,e=>e.stopPropagation(),{signal})
  document.body.append(d)
  const fit=()=>{
   const vv=window.visualViewport
   d.style.setProperty('--ch',(vv?.height||innerHeight)+'px')
   d.style.setProperty('--cy',(vv?.offsetTop||0)+'px')
   d.style.setProperty('--cw',(vv?.width||innerWidth)+'px')
   d.style.setProperty('--cx',(vv?.offsetLeft||0)+'px')
   d.classList.toggle('short',(vv?.height||innerHeight)<480)
   if(d.open&&this.input===document.activeElement)requestAnimationFrame(()=>{
    d.querySelector('#claimSubmit')?.scrollIntoView({block:'nearest'})
   })
  }
  for(const type of ['resize','scroll'])window.visualViewport?.addEventListener(type,fit,{signal})
  addEventListener('resize',fit,{signal});fit()
  queueMicrotask(()=>{if(this.live())this.start()})
 }
 live(){
  const {record,phase}=identity.current()
  return !this.life.signal.aborted&&this.control.resident===this&&phase==='ready'&&residentRole(record)&&
   record.role===this.role&&record.user_id===this.uid&&record.membership_id===this.member
 }
 destroy(){
  this.life.abort();this.dialog.close();this.dialog.remove()
  this.input=null;this.draft=this.base=this.pick=null
 }
 start(){
  stopCameraSlide()
  if(draft)cancelDraft()
  if(visiting)leave()
  $('#library').hidden=true
  if(selected)select(null)
  residentPanel.close(true);buildingInteractions.close()
  for(const other of $$('dialog[open]'))if(other!==this.dialog)other.close()
  office.dismissInvite()
  this.control.captain.visible=false
  this.read()
 }
 screen(step,title,note){
  const d=this.dialog
  d.dataset.step=step
  d.innerHTML='<div class="claimHead"><span class="claimBrand">'+icon('anchor')+' DIARY ISLAND</span>'+
   '<button type="button" id="claimLogout">Đăng xuất</button></div>'+
   '<div class="claimSteps" aria-hidden="true"><i></i><i></i></div>'+
   '<h2 id="claimTitle" tabindex="-1"></h2><p id="claimNote"></p><div id="claimBody"></div>'+
   '<p id="claimMsg" role="status" aria-live="polite"></p>'
  $('#claimTitle').textContent=title
  $('#claimNote').textContent=note
  $('#claimLogout').onclick=async()=>{
   if(!this.live())return
   try{await identity.logout()}catch{if(this.live())this.message('Chưa đăng xuất được. Hãy thử lại.')}
  }
  if(!d.open)d.showModal()
  d.scrollTop=0
  $('#claimTitle').focus({preventScroll:true})
  return $('#claimBody')
 }
 message(text){if(this.live())$('#claimMsg').textContent=text}
 async rpc(method,args={}){
  if(!this.live())throw Error()
  const signal=AbortSignal.any([this.life.signal,AbortSignal.timeout(11000)])
  const {data,error,status}=await islandData.client.rpc('npc4d_'+method,{p_member:this.member,...args}).abortSignal(signal)
  signal.throwIfAborted()
  if(!this.live())throw Error()
  if(error){
   if(status===401||error.code==='42501')identity.reload(true)
   throw {...error,status}
  }
  if(!data||data.user_id!==this.uid||data.membership_id!==this.member||
   typeof data.display_name!=='string'||!['ok','conflict'].includes(data.result)||
   (data.appearance_id!==null&&!find(data.appearance_id)))throw Error('Bad server response')
  return data
 }
 async read(){
  if(this.busy||!this.live())return
  this.busy=true
  this.screen('load','Đang mở nhân vật…','Đang kiểm tra lựa chọn đã lưu trên đảo.')
  try{
   const data=await this.rpc('get_character')
   if(!this.live())return
   if(data.appearance_id){await this.mount(data);return}
   this.adopt(data)
   if(this.draft==null)this.draft=suggestion(this.base,identity.current().record)
   this.first()
  }catch(e){this.retry(e)}
  finally{this.busy=false}
 }
 adopt(data){
  if(!this.live())throw Error()
  this.base=data.display_name
  identity.acceptName(this.member,this.uid,this.base)
 }
 retry(e){
  if(!this.live())return
  const box=this.screen('error','Chưa mở được nhân vật',problem(e))
  const b=element(box,'button','Thử lại')
  b.className='claimPrimary';b.id='claimRetry';b.onclick=()=>this.read()
 }
 first(){
  const box=this.screen('1','Chọn nhân vật của bạn','Bước 1 / 2 · Bạn có thể đổi ngoại hình sau.')
  const group=element(box,'div');group.className='claimOptions'
  group.setAttribute('role','group');group.setAttribute('aria-labelledby','claimTitle')
  const next=element(box,'button','Tiếp tục')
  next.id='claimNext';next.className='claimPrimary';next.disabled=!this.pick
  next.onclick=()=>{if(this.pick)this.second()}
  for(const opt of options){
   const b=element(group,'button')
   b.type='button';b.dataset.pick=opt.id
   b.setAttribute('aria-pressed',String(this.pick===opt.id))
   const frame=element(b,'span'),im=element(frame,'img')
   im.alt='';im.src=assetUrl(opt.portrait);im.draggable=false
   im.onerror=()=>{this.message('Không tải được chân dung. Bấm vào mẫu để thử lại.')}
   element(b,'strong',opt.name)
   b.onclick=()=>{
    if(!im.naturalWidth){im.src=assetUrl(opt.portrait);return}
    this.message('');this.pick=opt.id
    for(const row of group.children)row.setAttribute('aria-pressed',String(row===b))
    next.disabled=false
   }
  }
  group.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
 }
 second(){
  const opt=find(this.pick)
  const box=this.screen('2','Bạn muốn mọi người gọi mình là gì?','Bước 2 / 2 · Đặt tên nhân vật')
  box.innerHTML='<form novalidate><div class="claimIdentity"><img alt=""><strong></strong></div>'+
   '<div class="claimLabel"><label for="claimName">Tên nhân vật</label><span id="claimCount"></span></div>'+
   '<input id="claimName" type="text" autocomplete="off" dir="auto" enterkeyhint="done" aria-describedby="claimHelp claimCount claimMsg" placeholder="Nhập 2–24 ký tự">'+
   '<small id="claimHelp">'+fieldName+' Hồ sơ được dùng chung trên các đảo.</small>'+
   '<div class="claimActions"><button type="button" id="claimBack">Quay lại</button>'+
   '<button type="submit" class="claimPrimary" id="claimSubmit">Xác nhận</button></div></form>'
  box.querySelector('img').src=assetUrl(opt.portrait)
  box.querySelector('strong').textContent=opt.name
  const field=this.input=$('#claimName')
  field.value=this.draft
  let composing=false
  const refresh=()=>{
   this.draft=field.value
   if(composing)return
   const {count}=checkCharacterName(this.draft)
   $('#claimCount').textContent=count+' / 24'
   field.removeAttribute('aria-invalid')
   this.message('')
  }
  field.addEventListener('compositionstart',()=>composing=true)
  field.addEventListener('compositionend',()=>{composing=false;refresh()})
  field.oninput=refresh
  field.onkeydown=e=>{if(e.key==='Enter'&&(composing||e.isComposing||e.keyCode===229))e.preventDefault()}
  field.onpaste=e=>{
   if(/[\r\n]/.test(e.clipboardData?.getData('text')||'')){
    e.preventDefault();this.message('Tên cần nằm trên một dòng.')
   }
  }
  refresh()
  if(checkCharacterName(this.draft).count>24)this.message('Tên cũ dài hơn 24 ký tự. Bạn có thể sửa trước khi xác nhận.')
  $('#claimBack').onclick=()=>{if(!this.busy){this.draft=field.value;this.first()}}
  box.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   if(this.busy||composing||!this.live())return
   const {name,valid}=checkCharacterName(field.value)
   if(!valid){
    field.setAttribute('aria-invalid','true')
    this.message('Nhập 2–24 ký tự hiển thị, không dùng ký tự ẩn hoặc xuống dòng.')
    field.focus();return
   }
   this.claim(name)
  }
  field.focus({preventScroll:true});field.select()
 }
 async claim(name){
  this.busy=true
  const btn=$('#claimSubmit'),back=$('#claimBack'),field=this.input
  btn.disabled=back.disabled=field.readOnly=true
  btn.textContent='Đang lưu…';this.message('')
  try{
   let data
   if(this.uncertain){
    data=await this.rpc('get_character')
    if(!this.live())return
    this.uncertain=false
    if(!data.appearance_id&&data.display_name===this.base)data=null
   }
   if(!data){
    try{
     data=await trackWrite(()=>this.rpc('claim_character',{p_appearance:this.pick,p_name:name,p_expected_name:this.base}))
    }catch(e){
     if(!this.live())return
     this.uncertain=true
     if(e?.code==='22023'){this.uncertain=false;throw e}
    }
   }
   if(!data||data.result==='conflict')data=await this.rpc('get_character')
   if(!this.live())return
   this.uncertain=false
   if(!data.appearance_id){
    const changed=data.display_name!==this.base
    this.adopt(data)
    if(changed){
     this.draft=suggestion(this.base,identity.current().record);this.second()
     this.message('Tên hồ sơ đã đổi ở phiên khác. Hãy kiểm tra lại rồi xác nhận.')
    }else this.message('Chưa lưu được. Tên và mẫu đã chọn vẫn còn để bạn thử lại.')
    return
   }
   const different=data.appearance_id!==this.pick||data.display_name!==name
   await this.mount(data)
   if(this.live())notice(different?'Đã tải nhân vật được xác nhận ở phiên khác.':'Đã nhận nhân vật.')
  }catch(e){
   if(e?.image)this.retry(e)
   else this.message(problem(e))
  }finally{
   this.busy=false
   btn.disabled=back.disabled=field.readOnly=false;btn.textContent='Xác nhận'
  }
 }
 async prepare(id){
  const option=find(id)
  if(!option||!this.live())throw Error()
  const task=new AbortController()
  const signal=AbortSignal.any([this.life.signal,task.signal,AbortSignal.timeout(24000)])
  try{
   const image=new Image()
   image.src=assetUrl(option.portrait)
   const [atlas]=await Promise.all([loadAtlas(option.atlas,signal,false,id),image.decode()])
   signal.throwIfAborted()
   return new CharacterEntity({id:this.member,type:'resident',name:this.base,height:1.75,
    position:this.control.actor.position},new IdleController(),atlas)
  }catch{task.abort();throw {image:true}}
 }
 async mount(data,loaded){
  this.adopt(data)
  this.screen('load','Đang tải nhân vật…','Đang chuẩn bị hình ảnh trên đảo.')
  const actor=loaded||await this.prepare(data.appearance_id)
  if(!this.live())return
  actor.displayName=identity.current().record.display_name
  this.appearance=data.appearance_id
  this.control.enableResident(actor)
  this.confirmed=true
  this.dialog.close();this.dialog.replaceChildren()
  this.input=this.draft=null
  this.control.camera.focus()
  identity.refreshProfile()
 }
 async change(option){
  const c=this.control
  if(!this.confirmed||!this.live()||this.busy||!c.canCommand()||!find(option.id))return
  if(option.id===this.appearance&&!this.checkFirst)return c.portrait.close()
  this.busy=true;c.portrait.busy(option.id)
  try{
   let data,actor
   if(this.checkFirst){
    data=await this.rpc('get_character')
   }else{
    actor=await this.prepare(option.id)
    if(!this.live()||!c.canCommand())return
    this.checkFirst=true
    try{
     data=await trackWrite(()=>this.rpc('change_appearance',{p_appearance:option.id,p_expected_appearance:this.appearance}))
    }catch{
     data=await this.rpc('get_character')
    }
   }
   if(!this.live()||!data.appearance_id)throw Error()
   if(data.appearance_id!==this.appearance){
    if(actor?.appearanceId!==data.appearance_id)actor=await this.prepare(data.appearance_id)
    if(!this.live())return
    actor.displayName=identity.current().record.display_name
    c.activate(actor)
    this.appearance=data.appearance_id
   }
   this.checkFirst=false
   if(this.appearance===option.id)c.portrait.close()
   else notice('Đã tải lựa chọn trên máy chủ. Chọn lại để thay đổi.')
   identity.refreshProfile()
  }catch(e){if(this.live())notice(problem(e))}
  finally{this.busy=false;if(this.live())c.portrait.busy(null)}
 }
}
