import test from 'node:test'
import assert from 'node:assert/strict'
import {facing,selectedPages,choose,defaults,normalize,CharacterLOD} from '../js/characters/lod.js'
test('16 directions remain simulation-facing; 4 and 8 choose nearest sector',()=>{
 for(const quality of [4,8,16]){
  const result=Array.from({length:16},(_,i)=>facing(i,16,quality))
  assert.equal(new Set(result).size,quality)
  assert.ok(result.every(v=>v>=0&&v<16))
 }
 assert.equal(facing(15,16,4),0)
})
test('device and visual distance caps compose',()=>{
 assert.equal(choose(defaults,{own:true,distance:200}),16)
 assert.equal(choose(defaults,{mobile:true,own:true}),8)
 assert.equal(choose(defaults,{weak:true}),4)
 assert.equal(choose(defaults,{distance:50}),8)
 assert.equal(choose(defaults,{distance:120}),4)
 assert.equal(choose({...defaults,caps:{NPC_001:4}},{own:true,id:'NPC_001'}),4)
 assert.equal(choose({...defaults,automatic:false},{distance:120}),16)
})
test('hysteresis and config validation',()=>{
 assert.equal(choose(defaults,{distance:38,previous:16}),16)
 assert.equal(choose(defaults,{distance:38,previous:8}),8)
 assert.equal(choose(defaults,{distance:103,previous:8}),8)
 assert.equal(choose(defaults,{distance:103,previous:4}),4)
 assert.equal(normalize({pc:5,near:200,far:3}).far,215)
})
test('page selection reduces requests for direction separated atlas; shared pages stay',()=>{
 const separated=Array.from({length:32},(_,i)=>[Math.floor(i/2)])
 assert.deepEqual([...selectedPages(separated,2,16,4)],[0,4,8,12])
 assert.equal(selectedPages(separated,2,16,8).size,8)
 assert.equal(selectedPages(Array.from({length:32},()=>[0]),2,16,4).size,1)
})
test('asynchronous policy is scoped to signed-in session',async()=>{
 const lod=new CharacterLOD()
 let resolve
 lod.start({rpc:()=>new Promise(r=>resolve=r)})
 lod.stop()
 resolve({data:{config:{pc:4}}})
 await Promise.resolve()
 assert.equal(lod.config.pc,16)
})

test('real CAR loader fetches only selected pages and aliases all bearings',async()=>{
 const {CharacterAssetLoader}=await import('../js/characters/car.js')
 const encode=s=>new TextEncoder().encode(s)
 const checksum=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
 const bytes=encode('page'),pageHash=await checksum(bytes)
 const pages=Array.from({length:16},(_,i)=>({path:'p'+i,checksum:pageHash,size:[1,1]}))
 const animation={animationId:'a',characterId:'npc',animationKey:'idle',animationName:'Idle',assetVersion:1,frameCount:1,duration:1,loop:true,sourceFps:1,directions:16,pages,spriteJsonUrl:'atlas',metadata:{format:'car-atlas-v1'},enabled:true,status:'published'}
 const meta=encode(JSON.stringify({format:'car-atlas-v1',characterId:'npc',animation,pages,frames:pages.map((_,i)=>[i,0,0,1,1,0,0])}))
 animation.checksum=await checksum(meta)
 const requests=[],closed=new Set()
 const oldFetch=globalThis.fetch,oldBitmap=globalThis.createImageBitmap
 globalThis.fetch=async url=>{const p=new URL(url).searchParams.get('path');requests.push(p);return new Response(p==='atlas'?meta:bytes)}
 globalThis.createImageBitmap=async()=>({width:1,height:1,close(){closed.add(this)}})
 const loader=new CharacterAssetLoader({auth:{getSession:async()=>({data:{session:{access_token:'test'}}})}})
 loader.catalog.set('npc',{characterId:'npc',animations:[animation]})
 try{
  const pack=await loader.loadAnimation('npc','idle',4)
  assert.deepEqual(requests,['atlas','p0','p4','p8','p12'])
  assert.equal(pack.frames.length,16)
  assert.equal(new Set(pack.frames).size,4)
  assert.equal(pack.frames[15],pack.frames[0])
  pack.release();loader.dispose()
  await Promise.resolve()
  assert.equal(closed.size,4)
 }finally{globalThis.fetch=oldFetch;globalThis.createImageBitmap=oldBitmap;loader.dispose()}
})
