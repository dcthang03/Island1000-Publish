'use strict'
// Construction and navigation on the shared island only.
const onlineHome=(()=>{
 let modal,marker,active,previous,highlightTimer,owner,requesting=false
 const me=()=>identity.current().record
 let offers=null,choice='',revision=0,verified=false
 const canBuild=code=>!!me()&&!me().house_id&&(!code||!!offers?.includes(code))
 const empty='Hiện tại hòn đảo đã hết mẫu nhà khả dụng.'
 const taken='Mẫu nhà này vừa được một cư dân khác lựa chọn. Chúng tôi đã cập nhật bộ sưu tập của bạn.'
 function collectionLabel(message){
  const count=offers?.length||0
  $('#modelChoice').textContent=message||(choice?'Đã chọn '+choice:count?count+' mẫu khả dụng':empty)
  $('#placeChoice').disabled=!verified||!choice
  $('#placeChoice').hidden=!count
  for(const b of $$('#library [data-home]')){
   b.disabled=!verified
   pressed(b,b.dataset.home===choice)
  }
 }
 function showCollection(){
  const grid=$('#library .models'),scroll=grid.scrollTop
  grid.replaceChildren()
  for(const code of offers){
   const m=models[code],[w,d]=sizes[m.size]
   const card=element(grid,'button'),image=element(card,'img')
   card.type='button';card.dataset.home=code;card.title=code
   image.alt='';image.loading='lazy';image.src=assetUrl(m.thumb)
   const label=element(card,'span')
   element(label,'b',m.name)
   element(label,'small','Cỡ '+m.size+' · '+num(w*d)+' m²')
   card.onclick=()=>{
    if(!canBuild(code)||!verified)return
    $('#collectionChange').hidden=true
    choice=code;collectionLabel()
   }
  }
  grid.scrollTop=scroll
  collectionLabel()
 }
 async function refreshChoices(){
  const member=me()?.membership_id,request=++revision
  if(!member||!canBuild())return false
  try{
   const data=await islandData.choices(member)
   if(request!==revision||member!==me()?.membership_id||!canBuild())return false
   if(data.owned){
    offers=null;verified=false;choice=''
    $('#library').hidden=true
    $('#library .models').replaceChildren()
    if(draft){modal.close();cancelDraft()}
    await identity.refreshProfile()
    return false
   }
   const prior=offers
   offers=data.models;verified=true
   const lost=prior?.some(code=>!offers.includes(code))
   if(!canBuild(choice))choice=''
   if(draft&&!canBuild(draft.size)){
    modal.close();cancelDraft()
    $('#library').hidden=false
   }
   if(!$('#library').hidden){
    const cards=$$('#library [data-home]')
    if(cards.length!==offers.length||cards.some((b,i)=>b.dataset.home!==offers[i]))showCollection()
    else collectionLabel()
   }
   if(lost&&!$('#library').hidden){
    const change=$('#collectionChange')
    change.textContent=taken+(offers.length&&offers.length<12?' Còn '+offers.length+' mẫu.':'')
    change.hidden=false
   }
   return true
  }catch{
   if(request===revision){
    verified=false
    collectionLabel('Chưa tải được bộ sưu tập. Hãy mở lại khi có kết nối.')
    if(draft)notice('Chưa thể kiểm tra mẫu nhà. Hãy thử lại khi có kết nối.')
   }
   return false
  }
 }
 function syncChoices(){
  if(!requesting&&canBuild()&&(offers||!$('#library').hidden))return refreshChoices()
 }
 function openCollection(){
  if(!canBuild()||requesting)return
  $('#collectionChange').hidden=true
  $('#library').hidden=false
  verified=false
  collectionLabel('Đang kiểm tra mẫu nhà…')
  return refreshChoices()
 }
 function bindCollection(){
  $('#library h2').textContent='Bộ sưu tập kiến trúc của bạn'
  $('.filters').className='collectionIntro'
  $('.collectionIntro').textContent='Mỗi kiến trúc chỉ có một chủ nhân trên đảo. Hãy lựa chọn ngôi nhà dành cho bạn.'
  $('.collectionIntro').insertAdjacentHTML('afterend','<div id="collectionChange" role="status" hidden></div>')
  $('#library').insertAdjacentHTML('beforeend','<div class="row collectionActions"><span role="status" id="modelChoice"></span><button type="button" class="primary" id="placeChoice" disabled>Đặt trên đảo</button></div>')
  $('#placeChoice').onclick=()=>{if(verified&&choice&&canBuild(choice))chooseModel(choice)}
 }
 const nextNumber=()=>entries.reduce((n,e)=>Math.max(n,Number(e.parcel.parcelId.slice(1))+1),1)
 const positionKey='diary-island:camera'
 function recheck(){
  if(!draft)return
  draft.id=nextNumber()
  moveDraft([...draft.parcel.center],true,true)
 }
 function session(record,navigation){
  const id=record?.user_id,home=record?.house_id
  $('.build').hidden=!record||!!home
  if(!record||home||previous!==id){
   ++revision;offers=null;choice='';verified=false
   $('#library .models').replaceChildren()
   collectionLabel('')
   $('#library').hidden=true
   if(draft)cancelDraft()
   if(!record||active?.parcel||previous!==id)modal.close()
  }
  if(previous!==id||owner!==home){
   if(previous&&previous!==id){
    marker.hidden=true;clearTimeout(highlightTimer);stopCameraSlide()
    if(!selected&&!buildingInteractions.target)highlightHouse(null)
    try{sessionStorage.removeItem(positionKey)}catch{}
   }
   previous=id;owner=home
   community.reset()
  }
  if(!home)return
  if(navigation==='home'){
   $('#office').close()
   returnHome(true)
   return
  }
  if(navigation!=='restore'||mobileMap()||office.isOpen()||selected||visiting)return
  try{
   const saved=JSON.parse(sessionStorage.getItem(positionKey))
   if(saved?.id===id&&saved.pos?.length===2&&saved.pos.every(Number.isFinite)&&saved.scale>0&&saved.scale<=44){
    setCamera(saved.pos,saved.scale);return
   }
  }catch{}
  setCamera(project([record.position_x,record.position_y]))
 }
 function returnHome(welcome=false){
  const record=me()
  if(!record?.house_id)return
  const pos=project([record.position_x,record.position_y]),scale=camera.scale
  const mine=()=>entries.find(e=>e.remote.id===record.house_id)
  $('#library').hidden=true
  select(null);residentPanel.close(true);harbour.hover(false)
  clearTimeout(highlightTimer)
  // Login at the port keeps its welcome framing. The Home button frames the sprite.
  slideCamera(()=>welcome?{pos,scale}:homeView(mine(),pos),()=>{
   if(me()?.house_id!==record.house_id)return
   const home=mine()
   if(home){
    highlightHouse(home)
    highlightTimer=setTimeout(()=>{if(!selected&&!buildingInteractions.target)highlightHouse(null)},1750)
   }
   if(welcome)notice('Chào mừng trở về nhà, '+record.display_name+'.',4000)
  },welcome?clamp(800+dist(camera.pos,pos)*1.8,800,1400):800)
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
    if(!await refreshChoices()||subject!==draft||!canBuild(subject.size)){
     if(modal.open)warning.textContent='Chưa xác nhận được mẫu nhà. Hãy thử lại.'
     return
    }
    const [x,y]=subject.parcel.center
    const spec={model:subject.size,x,y,rotation:subject.dir,name}
    const signature=JSON.stringify(spec)
    subject.chosenName=name
    if(subject.signature!==signature){subject.requestKey=crypto.randomUUID();subject.signature=signature}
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
   if(e.message==='invalid_model'){
    if(!await refreshChoices()&&modal.open)warning.textContent='Chưa thể cập nhật bộ sưu tập. Hãy thử lại.'
   }else if(['occupied','stale_site'].includes(e.message)){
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
  bindCollection()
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
 return {bind,canBuild,confirm,session,returnHome,nextNumber,recheck,openCollection,syncChoices}
})()
