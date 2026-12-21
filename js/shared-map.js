'use strict'
// Bridge the SQL rows to the same v5 engine used by the local editor.
function sharedEntry(row){
 const {house_number:n,model,position_x:x,position_y:y,rotation_index:dir,metadata}=row
 const e=proposal(model.model_code,[x,y],dir,n,'shared')
 const road=metadata?.road
 const point=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<2000)
 if(metadata?.parcel_id!==e.parcel.parcelId||metadata.wall_id!==e.residence.wallId||
   !point([x,y])||!Array.isArray(road?.segments)||!road.segments.length||road.segments.length>8||
   !road.segments.every(s=>Object.hasOwn(kindSpec,s.kind)&&s.width===kindSpec[s.kind][0]&&
     s.radius===kindSpec[s.kind][1]&&Array.isArray(s.path)&&s.path.length>=2&&s.path.length<=1024&&s.path.every(point)))
   throw Error('house '+row.id)
 e.parcel.status='owned'
 e.parcel.createdAt=row.is_demo?null:row.created_at
 e.residence.constructionStatus='completed'
 e.residence.startedAt=null
 if(metadata.constructed===true&&Date.now()-Date.parse(row.created_at)<15000){
  e.residence.startedAt=Math.min(Date.now(),Date.parse(row.created_at))
  e.residence.constructionStatus='building'
 }
 e.road=road
 e.remote={id:row.id,version:row.version,modelVersion:model.version,name:row.house_name||model.name,demo:row.is_demo}
 lockParcel(e.parcel)
 return e
}
function reconcileHomes(current,rows,ids){
 const previous=new Map(current.map(e=>[e.remote.id,e]))
 const next=ids?new Map(previous):new Map()
 if(ids)for(const id of ids)next.delete(id)
 for(const row of rows){
  const old=previous.get(row.id)
  if(old&&old.remote.version>=row.version&&old.remote.modelVersion===row.model.version)next.set(row.id,old)
  else next.set(row.id,sharedEntry(row))
 }
 const list=[...next.values()].sort((a,b)=>Number(a.parcel.parcelId.slice(1))-Number(b.parcel.parcelId.slice(1)))
 if(new Set(list.map(e=>e.parcel.parcelId)).size!==list.length)throw Error('duplicate')
 return list
}
async function syncHomes(rows,ids){
 const list=reconcileHomes(entries,rows,ids)
 // A full read also happens after reconnect, even if the map looks unchanged.
 onlineHome.syncChoices()
 if(list.length===entries.length&&list.every((e,i)=>e===entries[i])&&committed===rev)return
 if(buildingInteractions.target&&!list.includes(buildingInteractions.target))buildingInteractions.close()
 const old=selected||visiting
 if(old&&!list.includes(old)){
  const replacement=list.find(e=>e.remote.id===old.remote.id)
  if(visiting){
   hideFloor();hideJournal()
   visiting=replacement||null
   if(visiting)$('#back strong').textContent=nameOf(visiting)+' · HD'
   else{
    document.body.classList.remove('visiting')
    $('#back').hidden=true
    setCamera(previous.pos,previous.scale)
   }
  }else{
   stopCameraSlide()
   selected=replacement||null
   highlightHouse(selected)
   if(selected)residentPanel.show(selected,'wall')
   else residentPanel.close(true)
  }
 }
 const movedIn=list.some(e=>!entries.includes(e))
 entries=list
 if(movedIn)thoughts.change()
 state=contextFor(entries)
 onlineHome.recheck()
 await refresh(true)
 syncBubbles()
 if(identity.current().record)identity.refreshProfile()
}

let stopSharing
function connectionStatus(key){
 const titles={live:'Đảo chung · Trực tuyến',sync:'Đang đồng bộ đảo…',stale:'Mất kết nối · Dữ liệu có thể đã cũ',
  error:'Không tải được đảo chung',setup:'Chưa cấu hình kết nối Supabase'}
 const box=$('#connection')
 box.dataset.state=key
 box.querySelector('span').textContent=titles[key]
 box.querySelector('button').hidden=!['error','stale'].includes(key)
}
async function openSharedMap(){
 readOnly=true
 document.body.classList.add('shared')
 $('#archive').hidden=$('#mail').hidden=$('.build').hidden=true
 $('#view').setAttribute('aria-label','Diary Island')
 $('header').insertAdjacentHTML('beforeend','<div id="connection" class="glass" role="status"><span></span><button hidden>Thử lại</button></div>')
 $('#connection button').onclick=()=>location.reload()
 connectionStatus('sync')
 try{
  const info=await islandData.open()
  document.title=info.name+' · Đảo chung'
  entries=reconcileHomes([],await islandData.homes(),null)
  return true
 }catch(error){
  $('#busy').hidden=true
  connectionStatus(error.message==='configuration'?'setup':'error')
  return false
 }
}
function watchSharedMap(){
 const start=()=>{stopSharing?.();stopSharing=islandData.watch(syncHomes,connectionStatus,community.changed)}
 start()
 addEventListener('pagehide',()=>{stopSharing?.();stopSharing=null})
 addEventListener('pageshow',event=>{if(event.persisted)start()})
}

// Community content is resolved through the scoped read RPC in community.js.
