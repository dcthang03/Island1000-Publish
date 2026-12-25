'use strict'
// Map reads and authenticated commands. Local saves never reach this module.
const islandData=(()=>{
 const params=new URLSearchParams(location.search)
 const mode=params.get('mode')
 const enabled=mode==='supabase'||(mode!=='local'&&!!diaryCloud&&location.protocol!=='file:')
 const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
 const tableFields='id,island_id,house_model_id,house_number,house_name,position_x,position_y,rotation_index,metadata,is_demo,version,created_at'
 const pageSize=250
 let api,island
 const library=new Map()
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 async function read(make){
  for(let attempt=0;attempt<3;attempt++){
   try{
    const {data,error}=await make().abortSignal(AbortSignal.timeout(8000))
    if(error)throw error
    return data
   }catch(error){
    if(attempt===2||error.code==='42501'||String(error.code).startsWith('PGRST'))throw error
    await pause(500*2**attempt)
   }
  }
 }
 async function pages(make){
  const all=[]
  for(;;){
   const batch=await read(()=>make().order('id').range(all.length,all.length+pageSize-1))
   all.push(...batch)
   if(batch.length<pageSize)return all
  }
 }
 async function connect(){
  if(api)return
  if(globalThis.IslandEntryAuthClient){api=globalThis.IslandEntryAuthClient;return}
  if(!diaryCloud||!/^https:\/\/[a-z]{20}\.supabase\.co$/.test(diaryCloud.url)||
    !/^sb_publishable_[\w-]+$/.test(diaryCloud.publishableKey))throw Error('configuration')
  if(!window.supabase)await new Promise((ok,no)=>{
   const script=document.createElement('script')
   script.src=assetUrl('vendor/supabase-2.120.1.js')
   script.onload=ok;script.onerror=no
   document.head.append(script)
  })
  api=window.supabase.createClient(diaryCloud.url,diaryCloud.publishableKey,{
   // read() owns the retry budget, including timeouts.
   db:{retry:false},
   auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
  })
 }
 async function catalog(houses){
  // Rendering needs only models actually present on this map. The private
  // collection comes from its own RPC and never enumerates house_models.
  const ids=[...new Set(houses.map(h=>h.house_model_id))]
  if(ids.some(id=>!uuid.test(id)))throw Error('catalog')
  const missing=ids.filter(id=>!(library.get(id)?.expires>Date.now()))
  for(let i=0;i<missing.length;i+=40){
   const batch=missing.slice(i,i+40)
   const rows=await read(()=>api.from('house_models')
    .select('id,model_code,name,asset_key,rotation_count,category,version').eq('is_active',true).in('id',batch))
   for(const row of rows){
    const m=models[row.model_code]
    if(!Object.hasOwn(models,row.model_code)||m.size!==row.category||row.asset_key!==m.modelId||
       row.rotation_count!==16||!uuid.test(row.id))throw Error('catalog')
    library.set(row.id,{...row,expires:Date.now()+300000})
   }
   if(batch.some(id=>!rows.some(row=>row.id===id)))throw Error('catalog')
  }
  return library
 }
 async function open(){
  await connect()
  const info=await read(()=>api.from('islands').select('id,name,slug,map_key,map_version,world_config')
   .eq('slug','diary-island').eq('status','active').eq('visibility','public').single())
  const cfg=info.world_config
  if(!uuid.test(info.id)||info.map_key!=='wilderness'||info.map_version!==13||
    cfg.unit!=='m'||cfg.wild_seed!==wildSeed||cfg.rotation_step!==22.5||
    cfg.rotation_zero!=='N'||cfg.clockwise!==true||cfg.origin!=='parcel.center')throw Error('map')
  island=info
  globalThis.islandClock?.identify(info.id,info.name)
  return info
 }
 function scope(){
  return api.from('houses').select(tableFields).eq('island_id',island.id)
    .eq('visibility','public').eq('status','completed')
 }
 async function homes(ids){
  const rows=ids?await read(()=>scope().in('id',ids)):await pages(scope)
  const catalogRows=await catalog(rows)
  return rows.map(row=>{
   const model=catalogRows.get(row.house_model_id)
   if(row.island_id!==island.id||!model||!uuid.test(row.id)||
     !Number.isSafeInteger(row.house_number)||row.house_number<=0||
     !Number.isInteger(row.rotation_index)||row.rotation_index<0||row.rotation_index>15||
     !Number.isFinite(row.position_x)||!Number.isFinite(row.position_y)||
     !Number.isSafeInteger(row.version)||row.version<1)throw Error('house')
   return {...row,model}
  })
 }
 async function choices(member){
  const data=await read(()=>api.rpc('my_house_choices',{p_island:island.id}))
  const codes=data?.models
  if(data?.membership_id!==member||typeof data.owned!=='boolean'||!Array.isArray(codes)||
     codes.length>12||new Set(codes).size!==codes.length||codes.some(code=>typeof code!=='string'||!Object.hasOwn(models,code)))throw Error('choices')
  return data
 }
 function community(view,target=null,cursor=null){
  return read(()=>api.rpc('community_read',{p_island:island.id,p_view:view,p_target:target,
    p_before:cursor?.created_at||null,p_cursor:cursor?.id||null}))
 }
 function access(user){
  return read(()=>api.from('island_members').select('id,role,status')
    .eq('island_id',island.id).eq('user_id',user).maybeSingle())
 }
 function managementList(wall,params){
  return read(()=>api.rpc(wall?'island_wall_review':'island_roster',{...params,p_island:island.id}))
 }
 async function moderate(wall,params){
  const {error}=await api.rpc(wall?'moderate_island_wall':'manage_island_member',{...params,p_island:island.id})
    .abortSignal(AbortSignal.timeout(12000))
  if(error)throw error
 }
 async function send(action,target,text=null,key=crypto.randomUUID()){
  if(!identity.current().record)throw Error('resident_required')
  const {data,error}=await (action==='rename'?api.rpc('rename_home',{p_island:island.id,p_house:target,p_name:text}):
   api.rpc('community_write',{p_island:island.id,p_action:action,p_target:target,p_text:text,p_amount:null,p_request:key}))
   .abortSignal(AbortSignal.timeout(12000))
  if(error)throw error
  return data
 }
 async function build(spec){
  const {data,error}=await api.functions.invoke('build-house',{body:{island:island.id,...spec},signal:AbortSignal.timeout(30000)})
  if(error||!uuid.test(data?.id))throw Error(data?.code||'unavailable')
  return data.id
 }
 // Broadcast is a hint, never a row. Serialize refreshes and coalesce bursts.
 function watch(apply,status,communityUI){
  const id=island.id,dirty=new Set()
  let channel,closed=false,online=false,busy=false,full=false,timer,retry,accessTimer,checking=false,again=false,delay=1000
  function checkAccess(){
   if(closed||accessTimer)return
   if(checking){again=true;return}
   accessTimer=setTimeout(async()=>{
    accessTimer=null;checking=true
    try{
     await identity.refreshAccess()
     if(!closed)islandManagement.refresh()
    }finally{
     checking=false
     if(again){again=false;checkAccess()}
    }
   },180)
  }
  function schedule(all=false){
   if(closed)return
   full=full||all
   if(!timer&&!busy)timer=setTimeout(sync,120)
  }
  async function sync(){
   timer=null
   if(closed||busy)return
   const ids=full||dirty.size>50?null:[...dirty]
   busy=true;dirty.clear();full=false
   try{
    const rows=await homes(ids)
    if(closed)return
    await apply(rows,ids)
    if(online&&!closed){status('live');delay=1000}
   }catch{
    if(!closed){
     status('stale')
     full=true
     timer=setTimeout(sync,delay)
     delay=Math.min(30000,delay*2)
    }
   }finally{
    busy=false
    if(full||dirty.size)schedule()
   }
  }
  function receive({payload:p}){
   if(closed||p?.island_id!==id||!uuid.test(p.id)||!['INSERT','UPDATE','DELETE'].includes(p.op))return
   if(dirty.size<51)dirty.add(p.id)
   schedule()
  }
  function subscribe(){
   if(closed)return
   const current=channel=api.channel('houses:'+id,{config:{private:false}})
   current.on('broadcast',{event:'membership_changed'},({payload:p})=>{
    if(current===channel&&p?.island_id===id)checkAccess()
   }).on('broadcast',{event:'wall_changed'},({payload:p})=>{
    if(!closed&&current===channel&&p?.island_id===id&&uuid.test(p.house_id))communityUI(p.house_id,!!p.preview)
   }).on('broadcast',{event:'camera_map_changed'},({payload:p})=>{
    if(!closed&&current===channel&&p?.island_id===id)globalThis.islandChart?.refresh(p.revision)
   }).on('broadcast',{event:'island_clock_changed'},({payload:p})=>{
    if(!closed&&current===channel&&p?.island_id===id)globalThis.mpInfo?.clockChanged?.(p.revision)
   }).on('broadcast',{event:'house_changed'},receive).subscribe(state=>{
    if(closed||channel!==current)return
    online=state==='SUBSCRIBED'
    if(online){
     clearTimeout(retry);retry=null
     globalThis.islandChart?.refresh()
     status('sync');schedule(true);communityUI(null,true);checkAccess()
    }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state)){
     status('stale')
     if(!retry){
      retry=setTimeout(restart,delay)
      delay=Math.min(30000,delay*2)
     }
    }
   })
  }
  async function restart(){
   clearTimeout(retry);retry=null
   const old=channel
   if(!old||closed)return
   channel=null;online=false
   try{await api.removeChannel(old)}finally{subscribe()}
  }
  function resume(){if(online)schedule(true);else restart()}
  function offline(){online=false;status('stale')}
  addEventListener('online',resume)
  addEventListener('offline',offline)
  subscribe()
  return ()=>{
   closed=true;clearTimeout(timer);clearTimeout(retry);clearTimeout(accessTimer)
   removeEventListener('online',resume);removeEventListener('offline',offline)
   if(channel)api.removeChannel(channel)
  }
 }
 async function wallet(name,member,fields={}){
  if(!member||identity.current().record?.membership_id!==member)throw Error('resident_required')
  const {data,error}=await api.rpc(name,{...fields,p_island:island.id,p_member:member})
   .abortSignal(AbortSignal.timeout(11000))
  if(error)throw error
  return data
 }
 async function mail(action,member,fields={}){
  if(!api||!island||!member||identity.current().record?.membership_id!==member)throw Error('resident_required')
  const {data,error}=await api.rpc('diary_mail',{...fields,p_island:island.id,p_action:action}).abortSignal(AbortSignal.timeout(12000))
  if(error)throw error
  return data
 }
 return {enabled,open,homes,community,wallet,mail:(action,...args)=>['send','read'].includes(action)?trackWrite(mail,action,...args):mail(action,...args),access,managementList,moderate:(...args)=>trackWrite(moderate,...args),
  send:(...args)=>trackWrite(send,...args),
  build:spec=>trackWrite(build,spec),choices:member=>trackWrite(choices,member),watch,get client(){return api}}
})()

