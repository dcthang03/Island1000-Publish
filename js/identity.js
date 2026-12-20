'use strict'
// One SDK client for Auth, PostgREST and the map. Keep credentials in the SDK.
const identity=(()=>{
 let api,listener,subscription,userId=null,version=0,record=null,phase='loading',refreshAt,readVersion=0
 const current=()=>({phase,record})
 const inactive=status=>['pending','suspended','left'].includes(status)
 function restrict(status){
  ++version
  ++readVersion
  record=null;phase=inactive(status)?status:'unavailable'
  listener(current())
 }
 function clear(next='visitor'){
  ++version;userId=null;record=null
  phase=next;listener(current())
 }
 function sync(session,force=false){
  const id=session?.user?.id
  if(!id){if(userId||phase!=='visitor')clear();return}
  if(!force&&userId===id&&(['ready','loading'].includes(phase)||inactive(phase)))return
  const generation=++version
  userId=id;record=null;phase='loading';listener(current())
  // Never wait on another SDK call within the auth-state callback.
  setTimeout(async()=>{
   if(generation!==version)return
   try{
    const {data:{user},error}=await api.auth.getUser()
    if(generation!==version)return
    if(error||user?.id!==id){
     if([401,403].includes(error?.status)||!user&&!error){
      clear('expired');await api.auth.signOut({scope:'local'});return
     }
     throw error||Error()
    }
    const member=await islandData.access(id)
    if(generation!==version)return
    if(member?.status!=='active')return restrict(member?.status)
    const {data,error:failure}=await api.rpc('my_residence').abortSignal(AbortSignal.timeout(10000)).maybeSingle()
    if(generation!==version)return
    if(failure||!data||data.user_id!==id||data.membership_id!==member.id)throw failure||Error()
    record={...data,email:user.email,role:member.role}
    phase='ready'
    listener(current())
   }catch{
    if(generation===version){phase='unavailable';record=null;listener(current())}
   }
  },0)
 }
 async function reload(refresh=false){
  const start=version
  try{
   const {data,error}=await api.auth.getSession()
   if(start!==version)return
   if(error)throw error
   sync(data.session)
   if(refresh&&start===version){
    await refreshAccess()
    if(record&&start===version)await refreshProfile()
   }
  }catch{
   // The SDK emits SIGNED_OUT for revoked sessions. A failed network
   // request alone must not discard a session or prompt for a password.
   if(start===version&&!record)clear('unavailable')
  }
 }
 function authChanged(event,session){
  if(event==='SIGNED_OUT'){clear();return}
  // INITIAL_SESSION can also be null when a stored token could not be
  // refreshed. Check the SDK result outside the callback before showing Login.
  if(event==='INITIAL_SESSION'&&!session){setTimeout(()=>{if(subscription)reload()},0);return}
  // A successful password change also sends USER_UPDATED. Keep the form's
  // success message when neither the account nor the address has changed.
  sync(session,event==='USER_UPDATED'&&session?.user?.email!==record?.email)
 }
 function bind(client,update){
  if(subscription)return
  api=client;listener=update
  watchAgain()
  addEventListener('pagehide',()=>{
   clearTimeout(refreshAt);clear('loading')
   subscription?.unsubscribe();subscription=null
  })
  addEventListener('pageshow',e=>{if(e.persisted&&!subscription)watchAgain()})
  function watchAgain(){
   subscription=api.auth.onAuthStateChange(authChanged).data.subscription
  }
  function resume(){
   clearTimeout(refreshAt)
   refreshAt=setTimeout(()=>{if(subscription)reload(true)},300)
  }
  addEventListener('online',resume)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()})
  // Recheck inactive sessions too, in case a realtime invalidation was missed.
  setInterval(()=>{if(subscription&&!document.hidden)refreshAccess()},45000)
  // Supabase normally uses BroadcastChannel. Re-read through the SDK on
  // storage changes too, including browsers where broadcasts are blocked.
  addEventListener('storage',e=>{
   if(subscription&&(e.key===null||e.key===api.auth.storageKey))reload()
  })
 }
 let accessVersion=0
 async function refreshAccess(){
  if(!userId||phase==='loading')return
  const generation=version,request=++accessVersion
  try{
   const member=await islandData.access(userId)
   if(generation!==version||request!==accessVersion)return
   if(member?.status!=='active'){
    if(phase!==member?.status)restrict(member?.status)
   }else if(!record||record.membership_id!==member.id){
    sync({user:{id:userId}},true)
   }else if(record.role!==member.role){
    record={...record,role:member.role}
    listener(current(),true)
   }
  }catch{/* A network error does not change the Auth session. RPCs still enforce membership. */}
 }
 async function refreshProfile(){
  if(!record)return
  const generation=version,request=++readVersion
  try{
   const {data,error}=await api.rpc('my_residence').abortSignal(AbortSignal.timeout(10000)).maybeSingle()
   if(generation!==version||request!==readVersion||error)return
   if(data?.user_id!==userId){restrict();await refreshAccess();return}
   record={...data,email:record.email,role:record.role}
   listener(current(),true)
  }catch{/* A transient network failure leaves the previously verified session intact. */}
 }
 async function authenticate(register,email,password,captchaToken){
  const generation=version
  const credentials={email,password,options:captchaToken?{captchaToken}:{}}
  if(register){
   // Refuse to send a confirmation email while immediate signup is unavailable.
   const res=await fetch(diaryCloud.url+'/auth/v1/settings',{
    headers:{apikey:diaryCloud.publishableKey},cache:'no-store',signal:AbortSignal.timeout(8000)
   })
   if(!res.ok)throw {status:res.status}
   const settings=await res.json()
   if(settings.disable_signup||!settings.external?.email||settings.mailer_autoconfirm!==true)
    throw {code:'signup_not_ready'}
  }
  if(generation!==version||userId)return
  const result=register?await api.auth.signUp(credentials):await api.auth.signInWithPassword(credentials)
  if(result.error)throw result.error
  if(!result.data.session)throw {code:'missing_session'}
  if(generation===version)sync(result.data.session)
 }
 async function edit(display_name,bio,avatar_key){
  const generation=version
  if(!record)throw {code:'session_expired'}
  const {data,error}=await api.from('profiles').update({display_name,bio,avatar_key})
    .eq('id',userId).select('id,display_name,bio,avatar_key').single()
  if(error)throw error
  if(generation!==version||data?.id!==userId)throw {code:'session_expired'}
  ++readVersion
  record={...record,display_name:data.display_name,bio:data.bio,avatar_key:data.avatar_key}
 }
 async function changePassword(current_password,password){
  if(!record)throw {code:'session_expired'}
  const {error}=await api.auth.updateUser({current_password,password})
  if(error)throw error
 }
 async function logout(){
  const {error}=await api.auth.signOut({scope:'local'})
  if(error)throw error
  if(userId)clear()
 }
 return {bind,current,authenticate,edit,changePassword,logout,reload,refreshProfile,refreshAccess}
})()
