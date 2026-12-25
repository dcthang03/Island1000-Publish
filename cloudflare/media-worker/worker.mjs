// AUTH-EDGE-01. R2 is only reachable via the bound bucket, never by public origin.
const origins=new Set(['https://diary.rivebase.com','https://control.rivebase.com'])
const types={webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',avif:'image/avif'}
const accepted=new Map()
function assetPath(url){
 try{
  const key=decodeURIComponent(url.pathname.slice(1))
  if(key.length>1024||!/^(?:assets|spirit-vessel)\/[A-Za-z0-9_.\/-]+$/.test(key))return null
  if(key.split('/').some(s=>!s||s==='.'||s==='..'))return null
  const type=types[key.split('.').at(-1)?.toLowerCase()]
  return type?{key,type}:null
 }catch{return null}
}
async function authenticated(authorization,env){
 if(typeof authorization!=='string'||authorization.length>7010||!/^Bearer [-\w]+\.[-\w]+\.[-\w]+$/.test(authorization))return false
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(authorization))),v=>v.toString(16).padStart(2,'0')).join('')
 if((accepted.get(hash)||0)>Date.now())return true
 accepted.delete(hash)
 try{
  const r=await fetch('https://bgzvenfmrekzcovhkjjw.supabase.co/auth/v1/user',{headers:{Authorization:authorization,apikey:env.SUPABASE_PUBLISHABLE_KEY},redirect:'error',signal:AbortSignal.timeout(7000)})
  if(!r.ok)return false
  const u=await r.json()
  if(!u.id||u.role!=='authenticated'||u.is_anonymous||String(u.app_metadata?.diary_runtime)==='true')return false
  const raw=authorization.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')
  const expiration=Number(JSON.parse(atob(raw)).exp)*1000
  if(!Number.isFinite(expiration)||expiration<=Date.now())return false
  if(accepted.size>=256)accepted.delete(accepted.keys().next().value)
  accepted.set(hash,Math.min(expiration,Date.now()+30000))
  return true
 }catch{return false}
}
export default {
 async fetch(request,env){
  const headers=new Headers({'Cache-Control':'private, no-store','Vary':'Origin, Authorization','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'cross-origin'})
  const origin=request.headers.get('Origin')
  const reply=status=>new Response(null,{status,headers})
  if(origin&&!origins.has(origin))return reply(403)
  if(origin){
   headers.set('Access-Control-Allow-Origin',origin)
   headers.set('Access-Control-Allow-Headers','authorization')
   headers.set('Access-Control-Allow-Methods','GET, HEAD, OPTIONS')
   headers.set('Access-Control-Max-Age','600')
  }
  if(request.method==='OPTIONS')return reply(origin?204:403)
  if(!['GET','HEAD'].includes(request.method))return reply(405)
  const path=assetPath(new URL(request.url))
  if(!path)return reply(404)
  if(!await authenticated(request.headers.get('Authorization'),env))return reply(401)
  try{
   const object=request.method==='HEAD'?await env.MEDIA.head(path.key):await env.MEDIA.get(path.key)
   if(!object)return reply(404)
   headers.set('Content-Type',path.type)
   headers.set('Content-Length',String(object.size))
   return new Response(request.method==='HEAD'?null:object.body,{headers})
  }catch{return reply(503)}
 }
}
