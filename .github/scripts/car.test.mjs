import test from 'node:test'
import {CharacterSwitch} from '../../js/characters/crowd/switch.js'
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

test('CF-04I · không gửi lệnh nếu Walk lỗi, giữ tọa độ và hướng khi đổi',async t=>{
 const make=(characterId,visibility='members')=>({
  characterId,characterName:characterId,assetVersion:3,visibility,status:'published',avatarUrl:'a',avatarChecksum:'h',
  animations:['idle','walk','run'].map(animationKey=>({animationKey,animationId:characterId+':'+animationKey,
   enabled:true,status:'published',characterId,directions:16,metadata:{format:'car-atlas-v1'},
   pages:[{}],assetVersion:1,checksum:characterId+animationKey,sourceFps:24,duration:1,frameCount:24}))
 })
 let sent=0,bad=true,current='original',stops=0
 const reader=async(_client,_scope,a)=>{
  if(bad&&a.characterId==='new'&&a.animationKey==='walk')throw Error('mạng')
  return {frames:Array(384).fill(a.characterId),dispose(){}}
 }
 const all=[make('original'),make('new'),make('hidden','owner'),{...make('partial'),animations:[]}]
 const car=new CharacterAssetLoader({rpc:async()=>({data:{characters:all}})},{reader})
 t.after(()=>car.dispose())
 await car.refreshCharacterAssets()
 assert.deepEqual(car.choices().map(c=>c.characterId),['original','new'])
 car.avatar=async c=>c.characterId
 const actor={characterId:'original',motion:{visualScale:3},carPack:await car.prepare(all[0]),direction:11,position:[14,3],
  atlas:{clips:{Idle:12}},phase:0,state:'Idle',setVisualScale(scale){this.scale=scale}}
 const v={actor,player:actor,canCommand:()=>true,release(){},encounters:{},portrait:{
  available(){},busy(){},close(){},sync(a){current=a.characterId}
 },link:{seat:'session',online:true,intent:{halt(){stops++}},send(op,fields){
  assert.equal(op,'carSwitch')
  assert.deepEqual(fields,{characterId:'new',assetVersion:3})
  return ++sent
 }}}
 const control=new CharacterSwitch(v,car,true)
 control.control({full:true,carSwitch:true,active:true})
 await control.choose(all[1])
 assert.equal(sent,0)
 assert.equal(car.frame(actor),'original')
 assert.equal(control.busy,false)
 bad=false
 await control.choose(all[1])
 assert.equal(sent,1)
 assert.equal(stops,2)
 assert.equal(car.frame(actor),'original')
 globalThis.invalidate=()=>{}
 globalThis.requestAnimationFrame=cb=>setImmediate(()=>cb(performance.now()+200))
 t.after(()=>{delete globalThis.invalidate;delete globalThis.requestAnimationFrame})
 control.sync(actor,'new',3,'new',3.5,true)
 control.result({seq:1,ok:true})
 for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve))
 assert.equal(current,'new')
 assert.equal(car.frame(actor),'new')
 assert.deepEqual(actor.position,[14,3])
 assert.equal(actor.direction,11)
 assert.equal(actor.scale,3.5)
 assert.equal(actor.carAlpha,1)
 assert.equal(control.busy,false)
 control.reset()
})

test('CF-04J · dùng chung atlas sẵn có, giữ tên riêng và không cấp quyền chọn',async t=>{
 const id='static',clips={Idle:2,Walk:2,Run:2}
 const bank={ready:true,frames:Array.from({length:96},(_,i)=>({index:i})),
  atlas:{clips,appearanceId:id,offsets:{Idle:0,Walk:32,Run:64},directions:Array(16),fps:12}}
 const profile={characterId:id,characterName:'Mẫu',assetVersion:3,status:'published',visibility:'members',
  metadata:{ownerSelectable:false},avatarUrl:'x',avatarChecksum:'h',
  animations:Object.keys(clips).map(name=>({characterId:id,animationName:name,animationKey:name.toLowerCase(),
   animationId:id+':'+name,assetVersion:1,enabled:true,status:'published',directions:16,sourceFps:12,
   frameCount:2,duration:2/12,loop:true,metadata:{format:'diary-atlas-v1'},pages:[{}]}))}
 const car=new CharacterAssetLoader({rpc:async()=>({data:{characters:[profile]}})},{banks:new Map([[id,bank]])})
 t.after(()=>{car.dispose();delete globalThis.invalidate})
 await car.refreshCharacterAssets()
 assert.deepEqual(car.choices(),[])
 const switcher=new CharacterSwitch({},car,false)
 globalThis.invalidate=()=>{}
 const make=instanceId=>({instanceId,assetId:id,phase:0,state:'Run',direction:0,atlas:bank.atlas,
   motion:{visualScale:1},setVisualScale(n){this.visualScale=n}})
 const a=make('one'),b=make('two')
 switcher.sync(a,id,3,'Một',2,false)
 switcher.sync(b,id,3,'Hai',3,false)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(a.displayName,'Một')
 assert.equal(b.displayName,'Hai')
 assert.equal(car.frame(a),bank.frames[64])
 assert.equal(car.frame(a),car.frame(b))
 assert.notEqual(a.visualScale,b.visualScale)
 switcher.drop(a)
 assert.equal(car.frame(b),bank.frames[64])
 switcher.reset()
})
