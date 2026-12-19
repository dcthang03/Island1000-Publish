'use strict'
// Construction and navigation on the shared island only.
const onlineHome=(()=>{
 let modal,marker,active,login,previous,highlightTimer,owner,requesting=false
 const me=()=>identity.current().record
 const canBuild=code=>!!me()&&!me().house_id&&(!code||islandData.availableModels().some(m=>m.model_code===code))
 const nextNumber=()=>entries.reduce((n,e)=>Math.max(n,Number(e.parcel.parcelId.slice(1))+1),1)
 const positionKey='diary-island:camera'
 function recheck(){
  if(!draft)return
  draft.id=nextNumber()
  moveDraft([...draft.parcel.center],true,true)
 }
 function session(record,background){
  const id=record?.user_id,home=record?.house_id
  $('.build').hidden=!record||!!home
  if(!record||home){
   $('#library').hidden=true
   if(draft)cancelDraft()
   if(!record||active?.parcel)modal.close()
  }
  if(previous!==id||owner!==home){
   if(previous&&previous!==id){
    marker.hidden=true;clearTimeout(highlightTimer);stopCameraSlide()
    if(!selected)highlightHouse(null)
    try{sessionStorage.removeItem(positionKey)}catch{}
   }
   previous=id;owner=home
   community.reset()
  }
  if(!record||background)return
  const arriving=id===login
  login=null
  if(!home)return
  if(arriving){
   $('#office').close()
   returnHome(true)
   return
  }
  if(office.isOpen()||selected||visiting)return
  try{
   const saved=JSON.parse(sessionStorage.getItem(positionKey))
   if(saved?.id===id&&saved.pos?.length===2&&saved.pos.every(Number.isFinite)&&saved.scale>0&&saved.scale<=44){
    camera.pos=limitCamera(saved.pos);camera.scale=saved.scale;invalidate();return
   }
  }catch{}
  camera.pos=project([record.position_x,record.position_y]);invalidate()
 }
 function returnHome(welcome=false){
  const record=me()
  if(!record?.house_id)return
  const target=project([record.position_x,record.position_y])
  select(null);residentPanel.close(true)
  clearTimeout(highlightTimer)
  harbour.travel(target,camera.scale,()=>{
   if(me()?.house_id!==record.house_id)return
   const home=entries.find(e=>e.remote.id===record.house_id)
   if(home){
    highlightHouse(home)
    highlightTimer=setTimeout(()=>{if(!selected)highlightHouse(null)},1750)
   }
   if(welcome)notice('Chào mừng trở về nhà, '+record.display_name+'.',4000)
  },clamp(800+dist(camera.pos,target)*1.8,800,1400))
 }
 function confirm(subject){
  if(requesting||modal.open)return
  active=subject
  const edit=!!subject.remote
  $('#housePrompt').textContent=edit?'Đổi tên ngôi nhà':'Đặt tên cho ngôi nhà của bạn'
  $('#houseName').value=edit?nameOf(subject):subject.chosenName||''
  $('#saveHome').textContent=edit?'Lưu tên':'Xác nhận xây dựng'
  $('#houseError').textContent=''
  modal.showModal()
  $('#houseName').focus()
 }
 async function submit(event){
  event.preventDefault()
  const who=me(),subject=active,name=$('#houseName').value.trim(),rename=!!subject.remote
  const warning=$('#houseError'),btn=$('#saveHome')
  if(requesting||!who||(!rename&&subject!==draft))return
  if(!name||[...name].length>40){warning.textContent='Tên nhà cần từ 1 đến 40 ký tự.';return}
  if(!rename&&(subject.hits.length||!canBuild(subject.size))){
   modal.close();notice('Vị trí này chưa hợp lệ. Hãy chọn lại trên bản đồ.');return
  }
  const label=btn.textContent
  requesting=true;warning.textContent='';btn.disabled=$('#abortHome').disabled=true
  btn.textContent='Đang kiểm tra…'
  let id
  try{
   if(rename){
    id=subject.remote.id
    await islandData.send('rename',id,name)
   }else{
    const [x,y]=subject.parcel.center
    const spec={model:subject.size,x,y,rotation:subject.dir,name}
    const signature=JSON.stringify(spec)
    subject.chosenName=name
    if(subject.signature!==signature){subject.requestKey=crypto.randomUUID();subject.signature=signature}
    soundStart()
    id=await islandData.build({...spec,request_id:subject.requestKey})
   }
   if(me()?.user_id!==who.user_id)return
   modal.close()
   if(!rename&&draft===subject)cancelDraft()
   notice(rename?'Đã đổi tên nhà.':'Đã nhận vị trí. Đang xây nhà của bạn.')
   try{
    await syncHomes(await islandData.homes([id]),[id])
    if(!rename)await identity.refreshProfile()
   }catch{notice('Đã lưu. Đang chờ đồng bộ bản đồ.')}
  }catch(e){
   if(me()?.user_id!==who.user_id)return
   if(['occupied','stale_site'].includes(e.message)){
    modal.close()
    notice('Vị trí vừa thay đổi hoặc đã có người xây. Hãy chọn lại vị trí.',4500)
    try{await syncHomes(await islandData.homes(),null)}catch{}
    recheck()
   }else if(e.message==='already_owned'){
    modal.close();notice('Bạn đã có nhà trên đảo.')
    await identity.refreshProfile()
   }else warning.textContent='Chưa thể lưu. Hãy kiểm tra kết nối và thử lại.'
  }finally{requesting=false;btn.disabled=$('#abortHome').disabled=false;btn.textContent=label}
 }
 function bind(){
  $('#tools').insertAdjacentHTML('beforeend','<button hidden id="homeMarker" title="Nhà của bạn" aria-label="Nhà của bạn">'+icon('home')+'</button>'+
   '<dialog class="islandAction" id="nameHome" aria-labelledby="housePrompt"><form><h2 id="housePrompt"></h2><input id="houseName" aria-label="Tên nhà" placeholder="Ví dụ: Nhà Có Nắng" autocomplete="off"><small>1–40 ký tự</small><div role="status" id="houseError"></div><div class="row"><button type="button" id="abortHome">Hủy</button><button class="primary" id="saveHome"></button></div></form></dialog>')
  modal=$('#nameHome');marker=$('#homeMarker')
  modal.querySelector('form').onsubmit=submit
  modal.oncancel=e=>{if(requesting)e.preventDefault()}
  $('#abortHome').onclick=()=>modal.close()
  marker.onclick=()=>{
   const home=entries.find(e=>e.remote.id===me()?.house_id)
   if(home&&completed(home))select(home)
  }
  addEventListener('pagehide',()=>{
   if(!me()?.house_id||visiting)return
   try{sessionStorage.setItem(positionKey,JSON.stringify({id:me().user_id,pos:camera.pos,scale:camera.scale}))}catch{}
  })
 }
 return {bind,canBuild,confirm,session,returnHome,nextNumber,recheck,signedIn:id=>{login=id}}
})()
