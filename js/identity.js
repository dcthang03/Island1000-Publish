'use strict'
// NPC-4D. Use the same code points as npc4d_private.clean_name.
function checkCharacterName(input){
 const name=input.normalize('NFC').replace(/[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]+/gu,' ').replace(/^ +| +$/g,'')
 const count=[...name].length
 const valid=count>=2&&count<=24&&new TextEncoder().encode(input).length<=4096&&
  !/[\u0000\u0001-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E01EF}\ud800-\udfff]/u.test(name)&&/[^ \u0300-\u036f\u0483-\u0489\u0591-\u05bd\u064b-\u065f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/u.test(name)
 return {name,count,valid}
}
function residentRole(r){return r?.role==='resident'||r?.role==='manager'}
// One SDK client for Auth, PostgREST and the map. Keep credentials in the SDK.
const identity=(()=>{
 let api,listener,subscription,userId=null,version=0,record=null,phase='loading',refreshAt,readVersion=0
 const current=()=>({phase,record})
 function notify(){
  if(desktopHUD)residentCamera.identify(phase==='ready'?record:null)
  globalThis.islandWallet?.sync(record?.membership_id);globalThis.mpInfo?.identity(phase);listener(current());globalThis.islandMailbox?.sync()}
 const inactive=status=>['pending','suspended','left'].includes(status)
 function restrict(status){
  ++version
  ++readVersion
  record=null;phase=inactive(status)?status:'unavailable'
  notify()
 }
 function clear(next='visitor'){
  ++version;userId=null;record=null
  phase=next;notify()
 }
 function sync(session,force=false){
  const id=session?.user?.id
  if(!id){if(userId||phase!=='visitor')clear();return}
  if(!force&&userId===id&&(['ready','loading'].includes(phase)||inactive(phase)))return
  const generation=++version
  userId=id;record=null;phase='loading';notify()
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
    notify()
   }catch{
    if(generation===version){phase='unavailable';record=null;notify()}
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
  setInterval(async()=>{if(subscription&&!document.hidden){await refreshAccess();if(residentRole(record))await refreshProfile()}},45000)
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
    ++version; ++readVersion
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
   if(data?.user_id!==userId||data.membership_id!==record.membership_id){restrict();await refreshAccess();return}
   const changed=data.display_name!==record.display_name||data.avatar_key!==record.avatar_key
   record={...data,email:record.email,role:record.role}
   if(changed)community.profileChanged()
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
  const began=performance.now()
  const result=register?await api.auth.signUp(credentials):await api.auth.signInWithPassword(credentials)
  if(result.error){globalThis.mpInfo?.problem('MP-LOGIN');throw result.error}
  if(!result.data.session)throw {code:'missing_session'}
  npcSystem?.control?.loginTime?.(began)
  if(generation===version)sync(result.data.session)
 }
 function acceptName(member,uid,name){
  if(!record||record.membership_id!==member||userId!==uid||typeof name!=='string')return false
  ++readVersion
  if(record.display_name!==name){
   record={...record,display_name:name}
   community.profileChanged()
   npcSystem?.control?.sync()
   invalidate()
  }
  return true
 }
 async function edit(display_name,bio,avatar_key,prior){
  const generation=version
  if(!record||record.user_id!==prior.user_id||record.membership_id!==prior.membership_id)throw {code:'session_expired'}
  const changes={}
  if(display_name!==prior.display_name)changes.display_name=display_name
  if(bio!==(prior.bio||''))changes.bio=bio
  if(avatar_key!==prior.avatar_key)changes.avatar_key=avatar_key
  if(!Object.keys(changes).length)return
  let request=api.from('profiles').update(changes).eq('id',userId)
  if('display_name' in changes)request=request.eq('display_name',prior.display_name)
  const {data,error}=await request.select('id,display_name,bio,avatar_key').maybeSingle()
  if(error)throw error
  if(generation!==version)throw {code:'session_expired'}
  if(!data){await refreshProfile();throw {code:'profile_conflict'}}
  if(data.id!==userId)throw {code:'session_expired'}
  ++readVersion
  record={...record,display_name:data.display_name,bio:data.bio,avatar_key:data.avatar_key}
  npcSystem?.control?.sync()
  community.profileChanged()
  invalidate()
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
 return {bind,current,authenticate,edit,acceptName,changePassword,logout,reload,refreshProfile,refreshAccess}
})()
