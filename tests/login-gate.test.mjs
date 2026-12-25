import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const context={document:{currentScript:{src:'https://diary.rivebase.com/js/auth-gate.js'}},URL}
vm.runInNewContext(read('js/auth-gate.js'),context)
const gate=context.IslandLoginGate
test('LOGIN-01: all hosted routes require auth, including local mode and demo',()=>{
 for(const p of ['/','/?mode=local','/demo.html','/catalog.html?mode=local','/login/','/play/','/auth/callback/']){
  assert.equal(gate.required(new URL('https://diary.rivebase.com'+p)),true)
 }
 assert.equal(gate.required(new URL('http://localhost:18983/')),false)
 assert.equal(gate.required(new URL('file:///game/index.html')),false)
})
test('LOGIN-01: guest and forged session do not count as verified user',async()=>{
 let checked=0
 const api={auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>{checked++;return {data:{user:{id:'user'}}}}}}
 assert.equal(await gate.verifiedUser(api),null)
 assert.equal(checked,0)
 api.auth.getSession=async()=>({data:{session:{user:{id:'forged'}}}})
 await assert.rejects(gate.verifiedUser(api),/session_mismatch/)
 assert.equal(checked,1)
})
test('LOGIN-01: existing session must be validated by Supabase',async()=>{
 const user={id:'resident'}
 const api={auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}})}}
 assert.equal(await gate.verifiedUser(api),user)
 api.auth.getUser=async()=>({error:Error('expired')})
 await assert.rejects(gate.verifiedUser(api),/expired/)
 api.auth.getSession=async()=>({error:Error('offline')})
 await assert.rejects(gate.verifiedUser(api),/offline/)
})
test('LOGIN-01: gate executes before gameplay and shares the verified SDK',()=>{
 const entry=read('js/device-entry.js'),provider=read('js/data-provider.js'),src=read('js/auth-gate.js')
 assert.match(entry,/await globalThis\.IslandLoginGate\.admit\(\)\s*}\s*await start\(\)/)
 assert.match(entry,/IslandEntryAuthClient.*data\/supabase\.js/)
 assert.match(provider,/if\(globalThis\.IslandEntryAuthClient\)\{api=globalThis\.IslandEntryAuthClient;return\}/)
 assert.match(src,/event==='SIGNED_OUT'\)leave\(\)/)
 assert.match(src,/const user=await verifiedUser\(api\)\s*if\(!user\)throw/)
 assert.match(src,/gate\.remove\(\);style\.remove\(\)\s*resolve\(\)/)
 const hash=createHash('sha256').update(src.replaceAll('\r','')).digest('hex').slice(0,16)
 assert.ok(entry.includes('js/auth-gate.js?v='+hash))
})
