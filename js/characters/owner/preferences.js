// NPC-4C. One preference per authenticated user and island membership.
// All authorisation is repeated by Postgres. A choice confers no role.
const allowed=new Set(['NPC_001','RES_F001','RES_M001'])
export function preferenceStore(client,member,user){
 const active=new Set()
 let closed=false
 async function query(id){
  if(closed||!member||!user||!client||(id!==undefined&&!allowed.has(id)))throw Error('preference unavailable')
  const task=new AbortController()
  active.add(task)
  const timer=setTimeout(()=>task.abort(),8000)
  try{
   const rows=client.from('diary_character_preferences')
   const key={membership_id:member,user_id:user}
   const request=id===undefined?
    rows.select('appearance_id').eq('membership_id',member).eq('user_id',user):
    rows.upsert({...key,appearance_id:id},{onConflict:'membership_id,user_id'}).select('appearance_id')
   const {data,error}=await request.abortSignal(task.signal).maybeSingle()
   if(task.signal.aborted||closed||error)throw Error('preference unavailable')
   if(id===undefined&&data===null)return null
   if(!allowed.has(data?.appearance_id)||(id!==undefined&&id!==data.appearance_id))throw Error('preference not confirmed')
   return data.appearance_id
  }finally{clearTimeout(timer);active.delete(task)}
 }
 return {
  read:()=>query(),
  save:id=>allowed.has(id)?query(id):Promise.reject(Error('unknown character')),
  close(){closed=true;for(const task of active)task.abort();active.clear()}
 }
}
