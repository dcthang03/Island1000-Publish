import test from 'node:test'
import assert from 'node:assert/strict'
import {CharacterAssetLoader} from '../../js/characters/car.js'

test('CAR · giữ chu kỳ, nạp lười, dùng chung, giải phóng',async()=>{
 let calls=0,disposed=0
 const clip=(key,v)=>({animationId:'c:'+key,characterId:'c',animationKey:key,enabled:true,
  status:'published',metadata:{format:'car-atlas-v1'},directions:16,frameCount:2,duration:1,
  sourceFps:2,defaultAnimationPlaybackSpeed:1,loop:true,checksum:String(v),assetVersion:v})
 const person={characterId:'c',animations:[clip('idle',1)]}
 const rpc=async()=>({data:{islandId:1,characters:[person]}})
 const reader=async(_client,_island,asset)=>{
  calls++
  return {frames:Array.from({length:32},(_,i)=>[asset.assetVersion,i]),dispose(){disposed++}}
 }
 const car=new CharacterAssetLoader({rpc},{reader,settings:()=>({animationPlaybackSpeed:2})})
 await car.refreshCharacterAssets()
 assert.equal(calls,0)
 const [idle,other]=await Promise.all([car.playAnimation('c','missing'),car.loadAnimation('c','idle')])
 assert.deepEqual(idle.at(.3,2),[1,5])
 assert.equal(calls,1)
 const actor={appearanceId:'c',state:'Idle',direction:1,phase:.5,atlas:{clips:{Idle:2}}}
 const tick=()=>new Promise(resolve=>setImmediate(resolve))
 car.frame(actor)
 await tick()
 assert.deepEqual(car.frame(actor),[1,2])
 person.animations=[clip('idle',2),clip('wave',1)]
 await car.refreshCharacterAssets()
 assert.equal(car.hasAnimation('c','wave'),true)
 assert.equal(calls,1)
 car.frame(actor)
 await tick()
 actor.phase=1.75
 assert.deepEqual(car.frame(actor),[1,3])
 actor.phase=.05
 assert.deepEqual(car.frame(actor),[2,2])
 assert.deepEqual(idle.at(.3,2),[1,5])
 idle.release();other.release();car.dispose()
 await tick()
 assert.equal(disposed,2)
})
