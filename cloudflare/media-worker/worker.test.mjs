import test from 'node:test'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const base='https://diary-island-media.dcthang03.workers.dev/assets/test.webp'
let reads=0,calls=0
const env={MEDIA:{get:async()=>{reads++;return {size:3,body:'abc'}},head:async()=>{reads++;return {size:3}}},SUPABASE_PUBLISHABLE_KEY:'test'}
const token=(name,exp=Date.now()/1000+120)=>'a.'+Buffer.from(JSON.stringify({exp,name})).toString('base64url')+'.b'
test('guest, foreign origin, methods, and forbidden paths do not read storage',async()=>{
 for(const [url,init,status] of [[base,{},401],[base,{headers:{Origin:'https://other.example'}},403],[base,{method:'PUT'},405],[base.replace('test.webp','secret.json'),{},404]]){
  assert.equal((await worker.fetch(new Request(url,init),env)).status,status)
 }
 assert.equal(reads,0)
})
test('authenticated images and HEAD work; invalid identities fail closed',async()=>{
 const old=globalThis.fetch
 try{
  globalThis.fetch=async()=>{calls++;return Response.json({id:'x',role:'authenticated'})}
  const headers={Authorization:'Bearer '+token('valid'),Origin:'https://diary.rivebase.com'}
  let r=await worker.fetch(new Request(base,{headers}),env)
  assert.equal(r.status,200);assert.equal(await r.text(),'abc');assert.equal(r.headers.get('cache-control'),'private, no-store')
  r=await worker.fetch(new Request(base,{headers,method:'HEAD'}),env)
  assert.equal(r.status,200);assert.equal(reads,2);assert.equal(calls,1)
  for(const user of [{id:'x',role:'anon'},{id:'x',role:'authenticated',is_anonymous:true},{id:'x',role:'authenticated',app_metadata:{diary_runtime:true}}]){
   globalThis.fetch=async()=>Response.json(user)
   assert.equal((await worker.fetch(new Request(base,{headers:{Authorization:'Bearer '+token(JSON.stringify(user))}}),env)).status,401)
  }
  assert.equal(reads,2)
 }finally{globalThis.fetch=old}
})
