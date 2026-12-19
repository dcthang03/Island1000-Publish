'use strict'
// Map reads and authenticated commands. Local saves never reach this module.
const islandData=(()=>{
 const params=new URLSearchParams(location.search)
 const mode=params.get('mode')
 const enabled=mode==='supabase'||(mode!=='local'&&!!diaryCloud&&location.protocol!=='file:')
 const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
 const tableFields='id,island_id,house_model_id,house_number,house_name,position_x,position_y,rotation_index,metadata,is_demo,version,created_at'
 const pageSize=250
 let api,island,library,expires=0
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
  if(!diaryCloud||!/^https:\/\/[a-z]{20}\.supabase\.co$/.test(diaryCloud.url)||
    !/^sb_publishable_[\w-]+$/.test(diaryCloud.publishableKey))throw Error('configuration')
  if(!window.supabase)await new Promise((ok,no)=>{
   const script=document.createElement('script')
   script.src='vendor/supabase-2.120.1.js'
   script.onload=ok;script.onerror=no
   document.head.append(script)
  })
  api=window.supabase.createClient(diaryCloud.url,diaryCloud.publishableKey,{
   // read() owns the retry budget, including timeouts.
   db:{retry:false},
   auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
  })
 }
 async function catalog(){
  if(library&&expires>Date.now())return library
  const rows=await pages(()=>api.from('house_models')
   .select('id,model_code,name,asset_key,rotation_count,category,version').eq('is_active',true))
  const next=new Map()
  for(const row of rows){
   const m=models[row.model_code]
   if(!Object.hasOwn(models,row.model_code)||m.size!==row.category||row.asset_key!==m.modelId||
      row.rotation_count!==16||!uuid.test(row.id))throw Error('catalog')
   next.set(row.id,row)
  }
  if(!next.size)throw Error('catalog')
  library=next;expires=Date.now()+300000
  return library
 }
 async function open(){
  await connect()
  const [info]=await Promise.all([
   read(()=>api.from('islands').select('id,name,slug,map_key,map_version,world_config')
    .eq('slug','diary-island').eq('status','active').eq('visibility','public').single()),catalog()
  ])
  const cfg=info.world_config
  if(!uuid.test(info.id)||info.map_key!=='wilderness'||info.map_version!==13||
    cfg.unit!=='m'||cfg.wild_seed!==wildSeed||cfg.rotation_step!==22.5||
    cfg.rotation_zero!=='N'||cfg.clockwise!==true||cfg.origin!=='parcel.center')throw Error('map')
  island=info
  return info
 }
 function scope(){
  return api.from('houses').select(tableFields).eq('island_id',island.id)
    .eq('visibility','public').eq('status','completed')
 }
 async function homes(ids){
  const rows=ids?await read(()=>scope().in('id',ids)):await pages(scope)
  if(rows.some(row=>!library.has(row.house_model_id)))expires=0
  const catalogRows=await catalog()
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
 function community(view,target=null,cursor=null){
  return read(()=>api.rpc('community_read',{p_island:island.id,p_view:view,p_target:target,
    p_before:cursor?.created_at||null,p_cursor:cursor?.id||null}))
 }
 async function send(action,target,text=null,amount=null,key=crypto.randomUUID()){
  if(!identity.current().record)throw Error('resident_required')
  const {data,error}=await (action==='rename'?api.rpc('rename_home',{p_island:island.id,p_house:target,p_name:text}):
   api.rpc('community_write',{p_island:island.id,p_action:action,p_target:target,p_text:text,p_amount:amount,p_request:key}))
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
  let channel,closed=false,online=false,busy=false,full=false,timer,retry,delay=1000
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
   current.on('broadcast',{event:'wall_changed'},({payload:p})=>{
    if(!closed&&current===channel&&p?.island_id===id&&uuid.test(p.house_id))communityUI(p.house_id,!!p.preview)
   }).on('broadcast',{event:'house_changed'},receive).subscribe(state=>{
    if(closed||channel!==current)return
    online=state==='SUBSCRIBED'
    if(online){
     clearTimeout(retry);retry=null
     status('sync');schedule(true);communityUI(null,true)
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
   closed=true;clearTimeout(timer);clearTimeout(retry)
   removeEventListener('online',resume);removeEventListener('offline',offline)
   if(channel)api.removeChannel(channel)
  }
 }
 return {enabled,open,homes,community,send,build,watch,get client(){return api},
  availableModels:()=>[...library.values()].sort((a,b)=>a.model_code.localeCompare(b.model_code))}
})()
