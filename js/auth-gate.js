// LOGIN-01: authenticate before admitting any published gameplay document.
;(()=>{
 'use strict'
 const root=new URL('../',document.currentScript.src)
 const required=loc=>/^https?:$/.test(loc.protocol)&&!['localhost','127.0.0.1','[::1]'].includes(loc.hostname)
 async function verifiedUser(api){
  const {data,error}=await api.auth.getSession()
  if(error)throw error
  const session=data?.session
  if(!session?.user?.id)return null
  const result=await api.auth.getUser()
  if(result.error)throw result.error
  if(result.data?.user?.id!==session.user.id)throw Error('session_mismatch')
  return result.data.user
 }
 function script(path){
  return new Promise((resolve,reject)=>{
   const node=document.createElement('script')
   node.src=new URL(path,root).href
   node.onload=resolve
   node.onerror=()=>{node.remove();reject(Error('load_failed'))}
   document.head.append(node)
  })
 }
 let loading
 function client(){
  return loading??= (async()=>{
   if(typeof diaryCloud==='undefined')await script('data/supabase.js?v=b81e12c6875e99fb')
   if(!globalThis.supabase)await script('vendor/supabase-2.120.1.js')
   return globalThis.supabase.createClient(diaryCloud.url,diaryCloud.publishableKey,{
    db:{retry:false},auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
   })
  })().catch(error=>{loading=null;throw error})
 }
 function errorText(error){
  if(error?.code==='invalid_credentials')return 'Email hoặc mật khẩu không đúng.'
  if(error?.code==='email_not_confirmed')return 'Tài khoản chưa được xác nhận. Vui lòng liên hệ quản lý đảo.'
  if(error?.code==='signup_not_ready')return 'Đăng ký đang tạm đóng. Vui lòng liên hệ quản lý đảo.'
  if(error?.code==='weak_password')return 'Mật khẩu chưa đủ mạnh.'
  if(error?.code==='email_exists'||error?.code==='user_already_exists')return 'Email đã được sử dụng. Hãy đăng nhập.'
  if(error?.code==='over_request_rate_limit'||error?.status===429)return 'Đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.'
  if(error?.status===401||error?.status===403)return 'Phiên không hợp lệ. Vui lòng đăng nhập lại.'
  return 'Chưa thể xác thực. Kiểm tra mạng và thử lại.'
 }
 // A suspended WebKit document can miss a sign-out in another tab. Mask
 // the old frame before suspension, including dialogs in the top layer.
 function protectSession(api,userId){
  const phone=document.body.dataset.device==='iphone'
  const style=document.createElement('style')
  style.textContent=`
   html[data-session-locked] body > :not(#sessionCheck),
   html[data-session-locked] body > :not(#sessionCheck) *,
   html[data-session-locked] dialog:not(#sessionCheck)::backdrop{
    visibility:hidden!important;opacity:0!important;pointer-events:none!important;transition:none!important
   }
   #sessionCheck{padding:22px;background:#142e36;color:#fff8e9;border:1px solid #c9b88e55;border-radius:18px}
   #sessionCheck button{min-height:44px;padding:0 16px;color:#102d35;background:#e5c98b;border-radius:10px}
  `
  document.head.append(style)
  const html=document.documentElement
  let leaving=false,generation=0,retry
  function mask(){
   ++generation
   retry?.close()
   html.setAttribute('data-session-locked','')
   document.body.inert=true
  }
  function leave(){
   if(leaving)return
   leaving=true
   mask()
   // The SDK clears its own session on local sign-out. Keep unrelated
   // preferences and outstanding payment receipts intact.
   try{
    sessionStorage.removeItem('diary-island:camera')
    sessionStorage.removeItem('diary-island:update-view:'+location.pathname)
   }catch{}
   location.replace(new URL('/?entry=login',location.origin).href)
  }
  async function resume(){
   if(leaving||document.hidden||!html.hasAttribute('data-session-locked'))return
   const attempt=++generation
   document.body.inert=true
   retry?.close()
   try{
    const user=await verifiedUser(api)
    if(attempt!==generation||document.hidden)return
    if(user?.id!==userId)return leave()
    document.body.inert=false
    html.removeAttribute('data-session-locked')
    document.dispatchEvent(new Event('island:session-verified'))
   }catch(error){
    if(attempt!==generation||document.hidden)return
    if(error?.status===401||error?.status===403)return leave()
    // A temporary loss of connectivity must not clear a valid session.
    if(!retry){
     retry=document.createElement('dialog')
     retry.id='sessionCheck'
     retry.setAttribute('role','alertdialog')
     retry.innerHTML='<p>Chưa thể kiểm tra phiên đăng nhập.</p><button type="button">Kiểm tra lại</button>'
     retry.oncancel=e=>e.preventDefault()
     retry.querySelector('button').onclick=resume
     document.body.append(retry)
    }
    // The modal makes the game inert itself. WebKit also applies an
    // explicit inert on body to the retry button in the top layer.
    retry.showModal()
    document.body.inert=false
   }
  }
  api.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')leave()})
  addEventListener('pagehide',()=>{leaving=true;mask()})
  // The room releases its transport on pagehide. Re-enter through the
  // authenticated bootstrap instead of showing the old page from BFCache.
  addEventListener('pageshow',e=>{if(e.persisted){leaving=true;mask();location.reload()}})
  if(phone){
   document.addEventListener('visibilitychange',()=>{if(document.hidden)mask();else void resume()})
   if(document.hidden)mask()
  }
 }
 function admit(){
  if(!required(location))return Promise.resolve()
  return new Promise(resolve=>{
   const style=document.createElement('style')
   style.textContent=`
    html,body{margin:0;min-height:100%;background:#102d35}
    #islandLoginGate{box-sizing:border-box;min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:max(18px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));font:16px/1.45 system-ui,-apple-system,sans-serif;color:#fff8e9;background:radial-gradient(ellipse at 25% 0%,#365e62,#102d35 65%);overflow:auto}
    #islandLoginGate *{box-sizing:border-box}
    #islandLoginGate .loginCard{width:100%;max-width:390px;padding:clamp(20px,5vw,32px);background:#142e36;border:1px solid #c9b88e55;border-radius:20px;box-shadow:0 18px 70px #0004}
    #islandLoginGate .loginBrand{font:500 26px/1.2 Georgia,serif;letter-spacing:.1em;color:#ebd5a6;margin:0 0 16px}
    #islandLoginGate h1{font-size:21px;line-height:1.3;margin:0 0 8px}
    #islandLoginGate p{margin:0 0 16px;color:#c3d6d7;font-size:14px}
    #islandLoginGate label{display:block;margin:12px 0 5px;font-size:14px}
    #islandLoginGate input,#islandLoginGate button{font:inherit;min-height:46px;border-radius:9px}
    #islandLoginGate input{width:100%;padding:10px 12px;background:#0c242b;color:#fff8e9;border:1px solid #738c8e}
    #islandLoginGate button{cursor:pointer;padding:9px 12px;border:0;color:#102d35;background:#e5c98b;font-weight:650}
    #islandLoginGate button:disabled{opacity:.65;cursor:wait}
    #islandLoginGate button[type=submit]{width:100%;margin-top:18px}
    #islandLoginGate .loginLinks{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px;margin-top:12px}
    #islandLoginGate .loginLinks button{background:transparent;color:#ebd5a6;font-size:13px;font-weight:500;text-align:left;padding:5px}
    #islandLoginGate #gateStatus{margin:10px 0 0;color:#ffd8aa;overflow-wrap:anywhere}
    #islandLoginGate [hidden]{display:none!important}
    @media(max-height:500px){#islandLoginGate{align-items:flex-start}}
   `
   document.head.append(style)
   const gate=document.createElement('main')
   gate.id='islandLoginGate'
   gate.innerHTML='<section class="loginCard" aria-labelledby="gateHeading"><div class="loginBrand">DIARY ISLAND</div><h1 id="gateHeading">Đăng nhập</h1><p>Đăng nhập tài khoản để vào đảo.</p><form id="gateForm"><label for="gateEmail">Email</label><input id="gateEmail" name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" required><label for="gatePassword">Mật khẩu</label><input id="gatePassword" name="password" type="password" autocomplete="current-password" required><div id="gateConfirmWrap" hidden><label for="gateConfirm">Nhập lại mật khẩu</label><input id="gateConfirm" type="password" autocomplete="new-password"></div><button type="submit" id="gateSubmit" disabled>Đăng nhập</button></form><div class="loginLinks"><button type="button" id="gateSwitch">Tạo tài khoản</button><button type="button" id="gateForgot">Quên mật khẩu?</button><button type="button" id="gateRetry" hidden>Kiểm tra lại</button></div><p id="gateStatus" role="status" aria-live="polite">Đang kiểm tra phiên đăng nhập…</p></section>'
   document.body.append(gate)
   const el=id=>gate.querySelector('#'+id)
   const form=el('gateForm'),submit=el('gateSubmit'),retry=el('gateRetry')
   let api,admitted=false,checking=false
   let register=new URLSearchParams(location.search).get('entry')==='register'
   function mode(){
    el('gateHeading').textContent=register?'Tạo tài khoản':'Đăng nhập'
    submit.textContent=register?'Tạo tài khoản':'Đăng nhập'
    el('gateSwitch').textContent=register?'Đã có tài khoản? Đăng nhập':'Tạo tài khoản'
    el('gateConfirmWrap').hidden=!register
    el('gateConfirm').required=register
    el('gatePassword').autocomplete=register?'new-password':'current-password'
    el('gatePassword').minLength=register?8:1
   }
   mode()
   const status=text=>{el('gateStatus').textContent=text}
   function enter(user){
    if(admitted)return
    admitted=true
    globalThis.IslandEntryAuthClient=api
    protectSession(api,user.id)
    // The login form never coexists with the game DOM.
    gate.remove();style.remove()
    resolve()
   }
   async function check(){
    if(checking||admitted)return
    checking=true;submit.disabled=true;retry.hidden=true
    status('Đang kiểm tra phiên đăng nhập…')
    try{
     api=await client()
     const user=await verifiedUser(api)
     if(user){enter(user);return}
     status('')
    }catch(error){status(errorText(error));retry.hidden=false}
    finally{checking=false;if(!admitted)submit.disabled=false}
   }
   retry.onclick=check
   el('gateForgot').onclick=()=>status('Khôi phục mật khẩu qua email chưa được mở. Vui lòng liên hệ quản lý đảo.')
   el('gateSwitch').onclick=()=>{if(!checking){register=!register;mode();status('')}}
   form.onsubmit=async event=>{
    event.preventDefault()
    if(checking||admitted)return
    const email=el('gateEmail').value.trim(),password=el('gatePassword').value
    if(register&&(password.length<8||el('gateConfirm').value!==password)){status('Mật khẩu cần ít nhất 8 ký tự và nhập lại phải khớp.');return}
    checking=true;submit.disabled=true;retry.hidden=true;status('Đang xác thực…')
    try{
     api=await client()
     if(register){
      const res=await fetch(diaryCloud.url+'/auth/v1/settings',{headers:{apikey:diaryCloud.publishableKey},cache:'no-store',signal:AbortSignal.timeout(8000)})
      if(!res.ok)throw {status:res.status}
      const settings=await res.json()
      if(settings.disable_signup||!settings.external?.email||settings.mailer_autoconfirm!==true)throw {code:'signup_not_ready'}
     }
     const result=register?await api.auth.signUp({email,password}):await api.auth.signInWithPassword({email,password})
     if(result.error)throw result.error
     const user=await verifiedUser(api)
     if(!user)throw Error('missing_session')
     el('gatePassword').value='';el('gateConfirm').value=''
     enter(user)
    }catch(error){status(errorText(error))}
    finally{checking=false;if(!admitted)submit.disabled=false}
   }
   void check()
  })
 }
 globalThis.IslandLoginGate=Object.freeze({required,verifiedUser,admit})
})()
