import {facing,selectedPages} from './lod.js?v=ee83cedb73aa3aec'
// Bộ tải chỉ giữ danh mục khi đăng nhập. Mỗi lượt sử dụng atlas phải trả lại bằng release().
const endpoint='https://bgzvenfmrekzcovhkjjw.supabase.co/functions/v1/car-assets'
const stamp=a=>a.animationId+'@'+a.assetVersion+'-'+a.checksum
const supported=a=>a.enabled && a.status==='published' && ['car-atlas-v1','diary-atlas-v1'].includes(a.metadata?.format) && a.directions===16
const frameIndex=(clip,t,direction)=>{
 const phase=clip.loop?t%clip.duration:Math.min(t,clip.duration)
 const index=Math.max(0,Math.min(clip.frameCount-1,Math.floor(phase*clip.sourceFps)))
 return ((Math.round(direction)%clip.directions+clip.directions)%clip.directions)*clip.frameCount+index
}

async function bytes(client,island,path,checksum,signal){
 const {data:{session}}=await client.auth.getSession()
 if(!session)throw Error('Cần đăng nhập')
 const response=await fetch(endpoint+'?'+new URLSearchParams({island,path}),{
  signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'
 })
 if(!response.ok)throw Error('Không tải được gói CAR')
 const raw=await response.arrayBuffer()
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',raw))
 if(Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==checksum)throw Error('Sai checksum CAR')
 return raw
}

async function readClip(client,island,a,signal,quality=16){
 const fetchBytes=(p,s)=>bytes(client,island,p,s,signal)
 const atlas=JSON.parse(new TextDecoder().decode(await fetchBytes(a.spriteJsonUrl,a.checksum)))
 if(atlas.format!=='car-atlas-v1'||atlas.characterId!==a.characterId||atlas.animation.animationKey!==a.animationKey||
  ['frameCount','duration','loop','sourceFps','directions'].some(k=>atlas.animation[k]!==a[k])||
  atlas.frames.length!==a.frameCount*a.directions||atlas.pages.length!==a.pages.length)throw Error('Sai atlas CAR')
 const pages=[],frames=[]
 const needed=selectedPages(atlas.frames,a.frameCount,a.directions,quality)
 const dispose=()=>{
  for(const art of new Set(frames))art?.texture?.destroy()
  for(const page of pages){
   if(!page)continue
   const {image,texture}=page
   if(typeof renderer!=='undefined'){
    renderer.activeTextures.delete(image)
    if(texture)renderer.activeTextures.delete(texture.source)
   }
   texture?.destroy(true)
   image.close()
  }
  pages.length=frames.length=0
 }
 try{
  for(const [i,p] of a.pages.entries()){
   if(atlas.pages[i].checksum!==p.checksum)throw Error('Sai trang CAR')
   if(!needed.has(i))continue
   const data=await fetchBytes(p.path,p.checksum)
   const image=await createImageBitmap(new Blob([data],{type:'image/webp'}))
   const page={image}
   pages[i]=page
   signal.throwIfAborted()
   const [w,h]=atlas.pages[i].size
   if(image.width!==w||image.height!==h)throw Error('Sai kích thước CAR')
   if(typeof PIXI!=='undefined'&&typeof renderer!=='undefined'&&renderer.gpu)
    page.texture=PIXI.Texture.from(image,true)
  }
  for(const [index,[i,x,y,w,h,ax,ay]] of atlas.frames.entries()){
   const dir=Math.floor(index/a.frameCount)
   if(facing(dir,a.directions,quality)!==dir)continue
   const {image,texture}=pages[i]
   if(![i,x,y,w,h].every(Number.isInteger)||![ax,ay].every(Number.isFinite)||
      x<0||y<0||w<=0||h<=0||x+w>image.width||y+h>image.height)throw Error('Sai khung hình CAR')
   const art={source:image,crop:[x,y,w,h],anchor:[ax,ay]}
   if(texture)art.texture=new PIXI.Texture({source:texture.source,frame:new PIXI.Rectangle(x,y,w,h)})
   frames[index]=art
  }
  for(let i=0;i<atlas.frames.length;i++){
   const direction=facing(Math.floor(i/a.frameCount),a.directions,quality)
   frames[i]=frames[direction*a.frameCount+i%a.frameCount]
   if(!frames[i])throw Error('Thiếu khung hình LOD')
  }
  return {frames,dispose}
 }catch(error){dispose();throw error}
}

export class CharacterAssetLoader{
 constructor(client,{island='diary-island',settings=()=>({}),changed=()=>{},reader=readClip,banks=new Map()}={}){
  Object.assign(this,{client,island,settings,changed,reader,banks})
  this.catalog=new Map()
  this.indexes=new WeakMap()
  this.aliases=new Map()
  this.cache=new Map()
  this.actors=new Map()
  this.actions=new Map()
  this.pictures=new Map()
  this.life=new AbortController()
  this.retry=new Map()
  this.refresh=()=>this.refreshCharacterAssets().catch(()=>{})
  this.wake=()=>{if(!document.hidden)this.refresh()}
 }
 start(){
  if(this.closed||this.timer)return this
  this.channel=this.client.channel('car:'+this.island)
   .on('postgres_changes',{event:'*',schema:'public',table:'car_revisions'},e=>{
    if(!this.scope||this.scope===e.new?.island_id)this.refresh()
   }).subscribe(status=>{if(status==='SUBSCRIBED')this.refresh()})
  window.addEventListener('online',this.refresh)
  document.addEventListener('visibilitychange',this.wake)
  this.timer=setInterval(this.wake,90000)
  this.refresh()
  return this
 }
 async refreshCharacterAssets(characterId){
  if(this.closed)return
  // Xếp hàng để phản hồi chậm không thay thế một danh mục mới hơn.
  if(this.refreshing){
   this.again=true
   return this.refreshing
  }
  this.refreshing=(async()=>{
   do{
    this.again=false
    const {data,error}=await this.client.rpc('car_catalog',{p_island:this.island,p_character:characterId??null})
    if(this.closed)return
    if(error){
     if(error.code==='42501'||error.code==='PGRST301')this.clear()
     throw error
    }
    this.scope=data.islandId
    if(characterId)this.catalog.delete(characterId)
    else this.catalog.clear()
    for(const c of data.characters){
     this.catalog.set(c.characterId,{...c,animations:c.animations.filter(supported)})
    }
    this.aliases.clear()
    for(const c of this.catalog.values()){
     const alias=c.metadata?.appearanceId
     if(alias&&!this.catalog.has(alias))this.aliases.set(alias,c.characterId)
    }
    for(const [actor,s] of this.actors)if(!this.hasAnimation(s.id,s.key))this.drop(actor)
    this.changed(this)
    characterId=null
   }while(this.again&&!this.closed)
  })().finally(()=>{this.refreshing=null})
  return this.refreshing
 }
 renderable(c){
  return c?.status==='published'&&['idle','walk','run'].every(key=>this.find(c.characterId,key)?.pages?.length)
 }
 // Bộ chuyển đổi dùng lại vùng ảnh cũ đã nạp. Vòng đời texture vẫn thuộc FrameBank.
 async read(clip,signal,quality){
  if(clip.metadata?.format!=='diary-atlas-v1')return this.reader(this.client,this.island,clip,signal,quality)
  const bank=this.banks.get(clip.characterId)
  const name=clip.animationName,atlas=bank?.atlas
  if(!bank?.ready||atlas.appearanceId!==clip.characterId||atlas.clips[name]!==clip.frameCount||
    atlas.fps!==clip.sourceFps||atlas.directions.length!==clip.directions)throw Error('Atlas chưa sẵn sàng')
  const start=atlas.offsets[name],n=clip.frameCount*clip.directions
  const frames=bank.frames.slice(start,start+n)
  if(!Number.isInteger(start)||frames.length!==n||frames.includes(undefined))throw Error('Thiếu khung hình')
  return {frames,dispose(){}}
 }
 choices(){
  return this.getCharacters().filter(c=>c.status==='published'&&c.visibility==='members'&&
   (c.metadata?.ownerSelectable??true)===true&&c.avatarUrl&&c.avatarChecksum&&
   ['idle','walk','run'].every(key=>this.find(c.characterId,key)?.pages?.length))
 }
 async avatar(c){
  const key=c.avatarChecksum
  if(!this.pictures.has(key)){
   const signal=this.life.signal
   const task=bytes(this.client,this.island,c.avatarUrl,key,signal).then(async raw=>{
    const url=URL.createObjectURL(new Blob([raw],{type:'image/webp'}))
    try{
     const image=new Image()
     image.src=url
     await image.decode()
     signal.throwIfAborted()
     return url
    }catch(e){URL.revokeObjectURL(url);throw e}
   }).catch(e=>{this.pictures.delete(key);throw e})
   this.pictures.set(key,task)
  }
  return this.pictures.get(key)
 }
 // Giữ cả ba gói đến khi tháo nhân vật. Không chấp nhận Idle thay cho gói bị lỗi.
 async prepare(c,quality=16){
  const id=c.characterId,keys=['idle','walk','run']
  const results=await Promise.allSettled(keys.map(key=>this.loadAnimation(id,key,quality)))
  const release=()=>results.forEach(r=>r.value?.release())
  if(this.closed||this.getCharacter(id)?.assetVersion!==c.assetVersion||
     results.some((r,i)=>r.value?.clip.animationKey!==keys[i]||r.value.clip.characterId!==id)){
   release()
   throw Error('Không đủ động tác hợp lệ')
  }
  return {id,version:c.assetVersion,quality,release,clips:new Map(keys.map((key,i)=>[key,results[i].value]))}
 }
 getCharacters(){return [...this.catalog.values()]}
 getCharacter(id){return this.catalog.get(id)??this.catalog.get(this.aliases.get(id))}
 getAvailableAnimations(id){return this.getCharacter(id)?.animations??[]}
 find(id,key){
  const list=this.getCharacter(id)?.animations
  if(!list)return
  let index=this.indexes.get(list)
  if(!index){
   index=new Map(list.map(a=>[a.animationKey,a]))
   this.indexes.set(list,index)
  }
  return index.get(key)
 }
 hasAnimation(id,key){return !!this.find(id,key)}
 async loadAnimation(id,key,quality=16){
  if(this.closed)throw Error('Phiên đã đóng')
  const clip=this.find(id,key)??this.find(id,'idle')
  if(!clip)return null
  const k=stamp(clip)+'@'+quality
  let item=this.cache.get(k)
  if(!item){
   const task=new AbortController()
   item={task,count:0,promise:this.read(clip,task.signal,quality)}
   this.cache.set(k,item)
  }
  clearTimeout(item.timer)
  item.count++
  let data
  try{
   data=await item.promise
   item.task.signal.throwIfAborted()
   if(!this.hasAnimation(id,clip.animationKey))throw Error('Đã ngừng phát hành')
  }catch(error){
   if(!--item.count)this.evict(k,item)
   if(clip.animationKey!=='idle'&&!this.closed)return this.loadAnimation(id,'idle',quality)
   throw error
  }
  let live=true
  return {clip,quality,frames:data.frames,release:()=>{
   if(!live)return
   live=false
   if(!--item.count && !this.closed && this.cache.get(k)===item)
    item.timer=setTimeout(()=>this.evict(k,item),12000)
  }}
 }
 evict(k,item){
  clearTimeout(item.timer)
  if(this.cache.get(k)!==item)return
  this.cache.delete(k)
  item.task.abort()
  item.promise.then(data=>data.dispose(),()=>{})
 }
 async playAnimation(id,key,quality=16){
  const handle=await this.loadAnimation(id,key,quality)
  if(!handle)return null
  const {clip,frames,release}=handle
  const settings=this.settings(clip.characterId,clip.animationId)??{}
  const playback=settings.animationPlaybackSpeed??clip.defaultAnimationPlaybackSpeed
  return {clip,frames,release,movementSpeed:settings.movementSpeed??clip.defaultMovementSpeed,
   characterScale:settings.characterScale??1,animationPlaybackSpeed:playback,
   at:(seconds,direction=0,sourceTime=false)=>frames[frameIndex(clip,sourceTime?seconds:seconds*playback,direction)]}
 }
 // Chỉ yêu cầu gói hành động sau khi renderer xác định nhân vật trong vùng nhìn.
 dropAction(actor){
  actor.actionArt=null
  this.actions.get(actor)?.handle?.release()
  this.actions.delete(actor)
 }
 actionFrame(actor,id){
  const s=actor.action,clip=this.find(id,s.animationKey)
  if(!clip||clip.characterId!==id||clip.assetVersion!==s.assetVersion||clip.checksum!==s.checksum||
     clip.sourceFps!==s.sourceFps||clip.duration!==s.duration||clip.loop!==s.loop||
     actor.carPack&&actor.carPack.id!==id||s.failed||s.ended){
   this.dropAction(actor)
   return
  }
  let entry=this.actions.get(actor)
  const quality=actor.renderLOD??16
  if(entry?.state!==s||entry.quality!==quality){
   const previous=entry?.state===s?entry.handle:null
   if(previous){entry.handle=null;this.actions.delete(actor)}else this.dropAction(actor)
   entry={state:s,quality,handle:previous}
   this.actions.set(actor,entry)
   const current=()=>this.actions.get(actor)===entry&&actor.action===s
   this.playAnimation(id,s.animationKey,quality).then(handle=>{
    if(!current()){handle?.release();return}
    const actual=this.find(id,s.animationKey)
    if(!handle||!actual||stamp(actual)!==stamp(clip)||stamp(handle.clip)!==stamp(clip)||
       handle.clip.animationKey!==s.animationKey||handle.clip.characterId!==id){
     handle?.release()
     if(!entry.handle)s.failed=true
     return
    }
    entry.handle?.release()
    entry.handle=handle
    this.changed(this)
   }).catch(()=>{if(current()&&!entry.handle)s.failed=true})
  }
  // ICC đã được tính vào thời gian nguồn ở ActionRegistry.
  const art=s.frame>=0&&entry.handle?.at(s.seconds,facing(actor.direction,16,quality),true)
  actor.actionArt=art?entry.handle:null
  return art
 }
 // Với nhân vật mạng, pha và trạng thái luôn do mô phỏng hiện có quyết định.
 frame(actor){
  const id=actor.assetId??actor.characterId??actor.appearanceId
  if(actor.action){
   const art=this.actionFrame(actor,id)
   if(art)return art
  }
  const requested=actor.state.toLowerCase()
  if(actor.carPack){
   const handle=actor.carPack.clips.get(requested)??actor.carPack.clips.get('idle')
   const t=actor.phase/actor.atlas.clips[actor.state]*handle.clip.duration
   return handle.frames[frameIndex(handle.clip,t,facing(actor.direction,16,actor.renderLOD??16))]
  }
  const clip=this.find(id,requested)??this.find(id,'idle')
  if(!clip){this.dropBase(actor);return}
  const key=clip.animationKey
  let state=this.actors.get(actor)
  if(state?.id!==id||state?.key!==key){
   this.dropBase(actor)
   state={id,key,last:-1}
   this.actors.set(actor,state)
  }
  const phase=actor.phase/actor.atlas.clips[actor.state]
  const quality=actor.renderLOD??16
  const k=stamp(clip)+'@'+quality
  if(state.target!==k && (this.retry.get(k)??0)<Date.now()){
   state.target=k
   state.pending?.release()
   state.pending=null
   this.loadAnimation(id,key,quality).then(handle=>{
    if(!handle||this.actors.get(actor)!==state||state.target!==k){handle?.release();return}
    if(stamp(handle.clip)+'@'+handle.quality!==k){
     this.retry.set(k,Date.now()+10000)
     state.target=null
     if(state.current){handle.release();return}
    }else this.retry.delete(k)
    state.pending=handle
    this.changed(this)
   }).catch(()=>{this.retry.set(k,Date.now()+10000);if(state.target===k)state.target=null})
  }
  if(state.pending&&(!state.current||phase<state.last)){
   state.current?.release()
   state.current=state.pending
   state.pending=null
  }
  state.last=phase
  const active=state.current
  if(!active)return
  return active.frames[frameIndex(active.clip,phase*active.clip.duration,facing(actor.direction,16,actor.renderLOD??16))]
 }
 drop(actor){
  this.dropAction(actor)
  this.dropBase(actor)
 }
 dropBase(actor){
  const state=this.actors.get(actor)
  state?.current?.release()
  state?.pending?.release()
  this.actors.delete(actor)
 }
 retain(actors){
  for(const actor of this.actions.keys())if(!actors.has(actor))this.dropAction(actor)
  for(const actor of this.actors.keys())if(!actors.has(actor))this.drop(actor)
 }
 clear(){
  this.life.abort()
  this.life=new AbortController()
  for(const p of this.pictures.values())p.then(url=>URL.revokeObjectURL(url),()=>{})
  this.pictures.clear()
  this.catalog.clear()
  this.aliases.clear()
  this.retry.clear()
  this.retain(new Set())
  for(const [k,item] of this.cache)this.evict(k,item)
  this.changed(this)
 }
 dispose(){
  this.closed=true
  if(this.timer){
   clearInterval(this.timer)
   window.removeEventListener('online',this.refresh)
   document.removeEventListener('visibilitychange',this.wake)
   this.client.removeChannel(this.channel)
  }
  this.clear()
 }
}
