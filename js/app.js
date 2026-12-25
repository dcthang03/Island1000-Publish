'use strict'
const isDemo=page==='demo'
const ENABLE_NPC_SYSTEM = true
const shared=!isDemo&&islandData.enabled
const storageKey='Island1000.diary.parcels.v5'+(isDemo?'.demo':'')
let entries=[],state,selected=null,visiting=null,previous,stories={},readOnly=false
const completed=e=>e.residence.constructionStatus==='completed'
const nameOf=e=>e.remote?.name||models[e.residence.modelId].name
function hydrate(e){
 const o=structuredClone(e),p=o.parcel,r=o.residence
 if(!Object.hasOwn(models,r.modelId)||r.modelId[0]!==p.size||!Number.isInteger(p.directionIndex)||p.directionIndex<0||p.directionIndex>15)throw Error('Mẫu không hợp lệ')
 r.yard=template(r.modelId,Number(p.parcelId.slice(1)))
 lockParcel(p)
 return o
}
function restore(){
 try{
  const raw=localStorage.getItem(storageKey)
  if(raw){
   const data=JSON.parse(raw)
   if(data.version!==5||!Array.isArray(data.entries))throw Error('Phiên bản khác')
   entries=data.entries.map(hydrate);stories=data.stories||{}
   return
  }
 }catch{
  readOnly=true
  notice('Không đọc được bản lưu. Đã khóa ghi để giữ nguyên dữ liệu.')
 }
 entries=isDemo?demoVillage.map(hydrate):[]
 stories={}
}
function snapshot(){
 const rows=entries.map(e=>{
  const {yard,...residence}=e.residence
  return {parcel:e.parcel,residence,road:e.road}
 })
 return JSON.stringify({version:5,demo:isDemo,entries:rows,stories})
}
function save(){
 if(shared)return false
 if(readOnly){notice('Thay đổi chỉ được giữ trong phiên này');return false}
 try{localStorage.setItem(storageKey,snapshot());return true}
 catch{notice('Bộ nhớ đã đầy hoặc bị khóa. Hãy tải bản lưu.');return false}
}
const soundTools=desktopHUD
 ?button('minus','Giảm âm lượng 5%')+button('audio','Cài đặt âm thanh','<span id="masterLevel"></span>','sound')+button('plus','Tăng âm lượng 5%')
 :button('audio','Cài đặt âm thanh','','sound')+button('zoomOut','Thu nhỏ','','minus')+button('zoomIn','Phóng to','','plus')
const toolbar='<div id="places" class="glass bar">'+button('fit','Toàn đảo','<span>Toàn đảo</span>')+button('village','Về làng','<span>Về làng</span>','home')+button('port','Thương cảng','<span>Thương cảng</span>','anchor')+'</div>'+
 '<div class="glass bar build">'+button('build','Chọn mẫu và đặt nhà','Xây nhà','plus')+'</div>'+
 '<div id="zoom" class="glass bar">'+button('archive','Dữ liệu đảo','','layers')+soundTools+'</div>'
$('#tools').innerHTML=toolbar+
 '<aside id="library" class="card glass" hidden><div class="title"><h2>Chọn kiểu nhà</h2>'+button('hideLibrary','Đóng','','close')+'</div><div class="filters"></div><div class="models"></div></aside>'+
 '<div class="glass card" id="detail" hidden><div class="title"><small></small>'+button('close','Bỏ chọn')+'</div><h2>Đất đã sở hữu</h2><p></p><div class="row">'+button('rebuild','Dựng lại căn nhà đã dỡ','Dựng lại','home')+'</div></div>'+
 '<div class="glass" id="back" hidden>'+button('return','Quay lại','Về đảo','left')+'<strong></strong>'+button('interior','Xem nội thất','Nội thất','layers')+button('posts','Bài đăng','Wall','wall')+button('mail','Hộp thư','Mailbox','mail')+'</div>'+
 '<section id="work" class="glass" hidden><span></span><progress id="progress" value="0"></progress></section>'+
 '<dialog id="confirm"><h2></h2><p></p><div class="row">'+button('dismiss','Hủy','Hủy',null)+button('proceed','Xác nhận','Xác nhận','check')+'</div></dialog>'+blueprintUI()+journalUI()+archiveUI()+roomUI()
// Keep the diagnostics and camera event owners on their original nodes.
function IslandConnectionHUD(){
 const column=document.createElement('div')
 column.id='hudTop'
 column.className='islandConnectionHUD'
 column.append($('#mpBar'))
 return column
}
if(desktopHUD){
 document.body.classList.add('hudPC')
 if(mobileHUD)document.body.classList.add('hudTouch')
 // Đồng hồ căn giữa theo viewport, tách nút ngôn ngữ.
 $('header').insertAdjacentHTML('beforeend','<div id="hudTime"><div id="gameClock" hidden></div></div>')
 bindClockHUD()
 if(!shared)void import('./characters/crowd/network.js?v=a87b4956ac68db2e').then(({mpConfig})=>{
  islandClock.api=mpConfig.api
  void islandClock.request()
 }).catch(()=>{})
 const identityBar=document.createElement('div')
 identityBar.id='hudIdentity'
 $('#brand').before(identityBar)
 identityBar.append($('#brand'))
 islandLocale.mount(identityBar)
 const column=IslandConnectionHUD()
 const stops=[2,3,4].map(level=>
  '<button type="button" data-zoom-level="'+level+'" aria-label="Mức zoom '+level+'"></button>'
 ).reverse().join('')
 column.insertAdjacentHTML('beforeend','<div id="mapZoom" class="glass" role="group" aria-label="Thu phóng bản đồ">'+
  button('zoomIn','Phóng to bản đồ','','plus')+'<div class="zoomStops">'+stops+'</div>'+
  button('zoomOut','Thu nhỏ bản đồ','','minus')+'</div>')
 const zoomControl=column.querySelector('#mapZoom')
 if(mobileHUD)zoomControl.hidden=zoomControl.inert=true
 for(const type of ['pointerdown','pointerup','click','dblclick','contextmenu','wheel']){
  zoomControl.addEventListener(type,e=>e.stopPropagation())
 }
 document.body.append(column)
 $('#zoom').setAttribute('role','group')
 $('#zoom').setAttribute('aria-label','Âm lượng tổng')
 syncCameraHUD()
}
let shelf='S'
function openLibrary(){
 if(shared)return onlineHome.openCollection()
 const choices=Object.values(models)
 $('#library').hidden=false
 $('.filters').innerHTML=['S','M','L'].map(s=>'<button data-size="'+s+'">'+s+' · '+choices.filter(m=>m.size===s).length+' mẫu</button>').join('')+'<a href="catalog.html?mode=local">Xem 16 hướng '+icon('right')+'</a>'
 function display(){
  for(const el of $$('.filters button'))pressed(el,shelf===el.dataset.size)
  $('.models').innerHTML=choices.filter(m=>m.size===shelf).map(m=>'<button data-home="'+m.modelId+'"><img loading="lazy" alt="" src="'+assetUrl(m.thumb)+'"><span><b>'+m.name+'</b><small>'+m.modelId+' · '+num(sizes[shelf][0]*sizes[shelf][1])+' m²</small></span></button>').join('')
  $('.models').scrollTop=0
  for(const b of $$('[data-home]'))b.onclick=()=>chooseModel(b.dataset.home)
 }
 for(const el of $$('.filters button'))el.onclick=()=>{shelf=el.dataset.size;display()}
 display()
}
function chooseModel(code){
 if(shared&&!onlineHome.canBuild(code))return
 if(shared&&innerWidth<600)zoomBy(Math.min(3.6,innerWidth/105)/camera.scale)
 else if(camera.scale<4)zoomBy(5/camera.scale)
 startDraft(code)
}
function ask(title,note,act){
 const dialog=$('#confirm')
 $('#confirm h2').textContent=title;$('#confirm p').textContent=note
 $('#dismiss').onclick=()=>dialog.close()
 $('#proceed').onclick=()=>{dialog.close();act()}
 dialog.showModal()
}
function select(e=null){
 if(e&&(draft||visiting||e.residence.constructionStatus==='building'))return
 if(shared&&e&&completed(e)&&!buildingInteractions.near(e))return notice(buildingInteractions.rangeLabel())
 buildingInteractions.close()
 if(e)npcSystem?.control?.cancelPreview()
 stopCameraSlide()
 selected=e
 highlightHouse(e&&completed(e)?e:null)
 const removed=e?.residence.constructionStatus==='removed'
 $('#detail').hidden=!removed
 if(removed){
  const p=e.parcel
  $('#detail small').textContent='LÔ '+p.parcelId.slice(1)+'  /  '+e.residence.modelId+'  ·  '+axisLabel(p.directionIndex)
  $('#detail p').textContent=dimensions(p.size)
  $('#rebuild').hidden=p.ownerId!=='visitor'
 }
 if(e&&!removed){
  residentPanel.show(e,'wall')
  revealHouse(e)
 }else{
  residentPanel.close(!!visiting)
 }
 invalidate()
}
function visit(e=selected){
 if(npcSystem?.control?.buildings?.own)return
 if(npcSystem?.control?.encounters?.guard())return
 if(!e||!completed(e)||visiting||draft)return
 visiting=e;previous={...camera}
 select(null)
 document.body.classList.add('visiting')
 $('#back').hidden=false
 $('#back strong').textContent=nameOf(visiting)+' · HD'
 const m=viewOf(visiting)
 const {w,h}=mapViewport
 setCamera(plus(project(houseCenter(visiting)),[0,-m.height*.3]),
  Math.max(1,Math.min((w-24)*48/m.frame[0],(h-163)*48/m.frame[1])))
 return showDetail(visiting,true).catch(fail)
}
function leave(){
 if(!visiting)return
 const e=visiting
 hideJournal();hideFloor();visiting=null
 setCamera(previous.pos,previous.scale)
 $('#back').hidden=true
 document.body.classList.remove('visiting')
 return showDetail(e,false).catch(fail)
}
// Bấm trái chỉ nhận tên hoặc pixel cơ thể. Vùng hỗ trợ dành riêng cho rê chuột và nhấn phải.
function mapTarget(pt){
 const label=npcSystem?.control?.encounters?.labelAt(pt)
 if(label)return {kind:'character',actor:label}
 const actor=npcSystem?.actorAt(pt)
 if(actor)return {kind:'character',actor}
 return mapSurface(pt)
}
function mapSurface(pt){
 const house=pickHouse(pt)
 if(house)return {kind:'house',house}
 if(shared){
  const site=mapMenu.publicTarget(pt)
  if(site)return site
 }
 return {kind:'ground'}
}
function hit(pt,mouse=false){
 const desktop=shared&&mouse
 const target=mapTarget(pt)
 if(target.kind!=='character'&&npcSystem?.control?.encounters?.guard())return
 if(target.kind!=='ground')npcSystem?.control?.cancelPreview()
 if(target.kind==='character'){
  buildingInteractions.close()
  if(desktop){
   const v=npcSystem.control
   if(v?.ready&&v.actor!==target.actor)v.inspect(target.actor)
   return
  }
  return npcSystem.inspect(target.actor)
 }
 if(target.kind==='house'){
  const e=target.house
  islandAudio.effect(completed(e)?'house-click':'land-click')
  if(completed(e)){
   if(selected)select(null)
   if(desktop)return npcSystem?.control?.visitSite(e)
   return buildingInteractions.toggle(e)
  }
  return select(e===selected?null:e)
 }
 if(desktop&&mapMenu.visitPublic(target,npcSystem?.control))return
 if(buildingInteractions.close())return
 // The first tap outside an open sheet dismisses it, even while it slides away.
 if(selected)return select(null)
 if(!$('#resident').hidden)return
 const point=worldAt(pt)
 if(polyDist(point,shoreLine)<0&&polyDist(point,lake)>0)islandAudio.effect('land-click')
 if(npcSystem?.control?.player)npcSystem.control.destination(pt,target)
 else select(null)
}
function controls(){
 mapControls();journalControls();roomControls()
 // Only the separate demo gallery has lighting controls.
 if(isDemo)for(const b of $$('#time button'))b.onclick=()=>{time=b.id;timeDisplay();update()}
 islandAudio.bind()
 bindBlueprint()
 $('#build').onclick=()=>{select(null);openLibrary()}
 if(shared){onlineHome.bind();community.bind();thoughts.bind();harbour.bind();return}
 archiveControls()
 $('#remove').onclick=()=>{
  const e=selected
  if(!e||e.parcel.ownerId!=='visitor'||!completed(e))return
  ask('Dỡ công trình này?','Bạn vẫn giữ khuôn viên, nhật ký và lối ra đường.',()=>{
   e.residence.constructionStatus='removed'
   save();state=contextFor(entries);select(e);update();syncBubbles()
  })
 }
 $('#rebuild').onclick=()=>{
  const e=selected
  e.residence.constructionStatus='building';e.residence.startedAt=Date.now()
  select(null);save();state=contextFor(entries);update();workPanel(e)
 }
}
async function boot(){
 if(!isDemo){
  if(shared)$('header nav')?.remove()
  if(diaryCloud&&!shared)$('#islandInfo').insertAdjacentHTML('beforebegin','<a href="index.html?mode=supabase">Mở đảo chung</a>')
 }
 if(shared){
  if(!await openSharedMap())return
  mpInfo.mapLoaded=true
 }else restore()
 state=contextFor(entries)
 await Promise.all([renderer.init(),textures.reserve('island',sharedArt)])
 landscape()
 controls();resizeScene()
 if(mobileMap())fullView()
 else villageView()
 await refresh()
 syncBubbles()
 const query=new URLSearchParams(location.search),chosen=query.get('build')
 if(shared)watchSharedMap()
 if(!shared&&Object.hasOwn(models,chosen)){
  const i=Number(query.get('direction'))
  chooseModel(chosen)
  if(query.has('direction')&&Number.isInteger(i)&&i>=0&&i<16)rotateDraft(i)
  history.replaceState(null,'',location.pathname+(!isDemo&&diaryCloud?'?mode=local':''))
 }
 requestAnimationFrame(animate)
 if(shared&&ENABLE_NPC_SYSTEM){
  let loading,attempt=0
  mpInfo.startRoom=()=>loading??=import('./characters/crowd/room.js?v=33df34d126ac6024'+(attempt++?'&retry='+attempt:'')).then(m=>m.start()).then(()=>{
   mpInfo.started=true;mpInfo.buttons()
  }).catch(()=>mpInfo.problem('MP-START')).finally(()=>{loading=null})
  mpInfo.startRoom()
 }
}
function startIsland(){
 return boot().catch(e=>{if(shared)mpInfo.problem('MP-ISLAND');fail(e)})
}
if(shared)mpInfo.init(startIsland)
startIsland()
