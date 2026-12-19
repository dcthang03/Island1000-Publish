'use strict'
// One SDK client for Auth, PostgREST and the map. Keep credentials in the SDK.
const identity=(()=>{
 let api,listener,subscription,userId=null,version=0,record=null,phase='visitor',refreshAt,readVersion=0
 const current=()=>({phase,record})
 function clear(next='visitor'){
  ++version;userId=null;record=null
  phase=next;listener(current())
 }
 function sync(session,force=false){
  const id=session?.user?.id
  if(!id){if(userId||phase!=='visitor')clear();return}
  if(!force&&userId===id&&['ready','loading'].includes(phase))return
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
    const {data,error:failure}=await api.rpc('my_residence').abortSignal(AbortSignal.timeout(10000)).maybeSingle()
    if(generation!==version)return
    if(failure||!data||data.user_id!==id)throw failure||Error()
    record={...data,email:user.email}
    phase='ready'
    listener(current())
   }catch{
    if(generation===version){phase='unavailable';record=null;listener(current())}
   }
  },0)
 }
 async function reload(){
  const start=version
  const {data,error}=await api.auth.getSession()
  if(start!==version)return
  if(error){clear('expired');return}
  sync(data.session,true)
 }
 function authChanged(event,session){
  if(event==='SIGNED_OUT'){clear();return}
  // A successful password change also sends USER_UPDATED. Keep the form's
  // success message when neither the account nor the address has changed.
  sync(session,event==='USER_UPDATED'&&session?.user?.email!==record?.email)
 }
 function bind(client,update){
  if(subscription)return
  api=client;listener=update
  subscription=api.auth.onAuthStateChange(authChanged).data.subscription
  addEventListener('pagehide',()=>{
   clearTimeout(refreshAt);clear()
   subscription?.unsubscribe();subscription=null
  })
  addEventListener('pageshow',e=>{if(e.persisted&&!subscription)watchAgain()})
  function watchAgain(){
   subscription=api.auth.onAuthStateChange(authChanged).data.subscription
  }
  addEventListener('online',()=>{if(phase==='unavailable')reload()})
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&userId&&phase==='ready'){
    clearTimeout(refreshAt)
    refreshAt=setTimeout(()=>{if(userId&&phase==='ready')refreshProfile()},300)
   }
  })
 }
 async function refreshProfile(){
  if(!record)return
  const generation=version,request=++readVersion
  try{
   const {data,error}=await api.rpc('my_residence').abortSignal(AbortSignal.timeout(10000)).maybeSingle()
   if(generation!==version||request!==readVersion||error)return
   if(data?.user_id!==userId){record=null;phase='unavailable';listener(current());return}
   record={...data,email:record.email}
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
  if(!register)onlineHome.signedIn(result.data.session.user.id)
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
 return {bind,current,authenticate,edit,changePassword,logout,reload,refreshProfile}
})()
