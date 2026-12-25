// AUTH-EDGE-01: obtain the current SDK token, never put it in a URL or send it to an arbitrary host.
;(()=>{
 const allowed=new Set(['https://diary-island-server.onrender.com','https://assets.rivebase.com'])
 globalThis.islandProtectedFetch=async function(input,init={}){
  const url=new URL(input,location.href)
  if(!allowed.has(url.origin)||url.username||url.password)throw Error('Destination not allowed')
  const client=globalThis.IslandEntryAuthClient||(typeof islandData!=='undefined'?islandData.client:null)
  if(!client)throw Error('Sign in required')
  const {data,error}=await client.auth.getSession()
  if(error||!data?.session?.access_token)throw Error('Sign in required')
  const headers=new Headers(init.headers)
  headers.set('Authorization','Bearer '+data.session.access_token)
  return fetch(url,{...init,headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
 }
})()
