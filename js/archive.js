// v3/v4 snapshots are immutable. Copy a residence and its conversations only after the new site validates.
let pendingImport=null
function archiveUI(){
 return '<dialog id="vault"><div class="title"><h2>Dữ liệu đảo</h2>'+button('vaultClose','Đóng','','close')+'</div><p id="islandInfo"></p><div class="row">'+button('exportSave','Tải tệp lưu của đảo','Tải bản lưu','layers')+button('restoreFile','Chọn bản lưu','Mở bản lưu','home')+'</div><input hidden type="file" id="loadFile" accept=".json,application/json"><div id="legacy"></div><div class="row reset">'+button('reset','Làm lại đảo','Đặt lại đảo','auto')+'</div></dialog>'
}
function exportFile(){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([snapshot()],{type:'application/json'}))
 link.download='Diary-Island-'+(isDemo?'demo-':'')+Date.now()+'.json'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
function legacyHouses(){
 const rows=[]
 for(const key of ['Island1000.diary.nature.v4','Island1000.diary.root2.v3'])try{
  const obj=JSON.parse(localStorage.getItem(key)||'null')
  if(![3,4].includes(obj?.version)||!Array.isArray(obj.residences))continue
  const posts=JSON.parse(localStorage.getItem(key+'.social')||'{}')
  for(const item of obj.residences){
   const code=Object.keys(models).find(k=>models[k].legacyId===item.modelId&&k[0]===item.size)
   const id=item.residenceId,source=key+'/'+id
   if(!code||entries.some(e=>e.residence.importedFrom===source))continue
   rows.push({code,source,label:'v'+obj.version+' · '+id+' · '+models[code].name,
    wall:posts['mine-'+id+'-wall']||[],mail:posts['mine-'+id+'-mail']||[]})
  }
 }catch{}
 return rows
}
function commitImport(e){
 if(pendingImport?.code!==e.residence.modelId)return
 const {source,wall,mail}=pendingImport
 e.residence.importedFrom=source
 stories[e.parcel.parcelId]={wall:structuredClone(wall),mail:structuredClone(mail)}
}
function openVault(){
 const homes=entries.filter(completed).length
 $('#islandInfo').textContent=(isDemo?'Đảo mẫu':'Đảo của tôi')+' · '+entries.length+' lô, '+homes+' nhà. Dữ liệu được lưu riêng trong trình duyệt trên máy này.'
 const old=$('#legacy')
 old.replaceChildren()
 const rows=isDemo?[]:legacyHouses()
 if(rows.length){
  const p=document.createElement('p')
  p.textContent='Nhà từ phiên bản trước. Chọn lại vị trí để sao chép nhà, Wall và thư. Bản cũ được giữ nguyên.'
  old.append(p)
  for(const row of rows){
   const b=document.createElement('button')
   b.textContent=row.label
   b.onclick=()=>{$('#vault').close();pendingImport=row;chooseModel(row.code)}
   old.append(b)
  }
 }
 $('#vault').showModal()
}
function parseBackup(data){
 if(data?.version!==5||!Array.isArray(data.entries)||data.entries.length>850||!data.stories||typeof data.stories!=='object')throw Error()
 const list=[]
 for(const row of data.entries){
  const p=row.parcel,r=row.residence
  const id=list.length+1
  if(!Object.hasOwn(models,r.modelId)||p.parcelId!=='p'+id||p.center.length!==2||!p.center.every(Number.isFinite)||
    !Number.isInteger(p.directionIndex)||p.directionIndex<0||p.directionIndex>15||!['removed','completed','building'].includes(r.constructionStatus))throw Error()
  const e=confirmSite(proposal(r.modelId,p.center,p.directionIndex,id,String(p.ownerId)),contextFor(list),true)
  e.parcel=lockParcel({...e.parcel,createdAt:p.createdAt})
  e.residence.constructionStatus=r.constructionStatus
  if(r.constructionStatus==='building'&&(!Number.isFinite(r.startedAt)||r.startedAt>Date.now()))throw Error()
  e.residence.startedAt=r.startedAt;e.residence.importedFrom=r.importedFrom
  list.push(e)
 }
 for(const [k,set] of Object.entries(data.stories)){
  if(!list.some(e=>e.parcel.parcelId===k))throw Error()
  for(const type of ['wall','mail']){
   if(!Array.isArray(set[type]))throw Error()
   for(const post of set[type]){
    if(typeof post.text!=='string'||!Number.isFinite(post.ts))throw Error()
    if(post.comments&&(!Array.isArray(post.comments)||post.comments.some(v=>typeof v?.text!=='string')))throw Error()
   }
  }
 }
 return list
}
function swapIsland(list,notes){
 const before=[entries,stories]
 entries=list;stories=notes
 if(!save()){[entries,stories]=before;return}
 islandAudio.work(false,false);state=contextFor(entries)
 $('#work').hidden=true;$('#library').hidden=true
 select(null);syncBubbles();time='sun';timeDisplay();villageView();update()
}
function archiveControls(){
 $('#archive').onclick=()=>{if(draft)cancelDraft();select(null);$('#library').hidden=true;openVault()}
 $('#vaultClose').onclick=()=>$('#vault').close()
 $('#reset').onclick=()=>{
  $('#vault').close()
  ask(isDemo?'Đặt lại đảo mẫu?':'Làm lại từ đầu?',isDemo?'Khôi phục làng 20 căn và xóa thay đổi trên đảo mẫu.':'Xóa nhà, đất, thư và bài viết trên đảo cá nhân này. Bạn có thể tải bản lưu trước khi xóa.',()=>swapIsland(isDemo?demoVillage.map(hydrate):[],{}))
 }
 $('#exportSave').onclick=exportFile
 $('#restoreFile').onclick=()=>$('#loadFile').click()
 $('#loadFile').onchange=async ev=>{
  const file=ev.target.files[0]
  if(!file)return
  ev.target.value='';$('#vault').close()
  try{
   if(file.size>8*1024*1024)throw Error()
   const data=JSON.parse(await file.text())
   if(!!data.demo!==isDemo)throw Error()
   const list=parseBackup(data)
   ask('Khôi phục '+list.length+' lô?', 'Bản lưu sẽ thay thế nhà và nhật ký trên đảo đang mở.',()=>swapIsland(list,data.stories))
  }catch{notice('Tệp không hợp lệ hoặc thuộc đảo khác. Dữ liệu hiện tại vẫn được giữ nguyên.')}
 }
}
