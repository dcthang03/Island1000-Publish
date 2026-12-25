import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const src=read('js/scene.js')
const part=src.slice(src.indexOf('function stopCameraSlide()'),src.indexOf('function stepCamera()'))
function setup(){
 const node=()=>({dataset:{},attrs:{},disabled:false,classList:{toggle(){}},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]}})
 const nodes={'#mapZoom':node(),'#zoomOut':node(),'#zoomIn':node()}
 const stops=Array.from({length:4},(_,i)=>{const n=node();n.dataset.zoomLevel=String(i+1);return n})
 const places=[node(),node(),node()]
 let phase='DAY',free=0
 const actor={position:[20,30],renderPosition:[20,30],height:2,visualScale:1}
 const v={ready:true,link:{online:true,unfollow:()=>{}},actor,camera:{free:()=>free++},encounters:{manualCamera:()=>{}}}
 const context={desktopHUD:true,mobileHUD:false,npcSystem:{control:v},islandClock:{read:()=>({light:phase?{phase}:null})},camera:{pos:[0,0],scale:4},cameraSlide:null,zoomLevels:[4,6.472,10.472,16.944],cameraZoom:{overview:()=>2},zoomDuration:450,boundedCamera:(pos,scale)=>({pos,scale}),project:p=>p,mapViewport:{w:1000,h:600},performance:{now:()=>0},invalidate:()=>{},islandLocale:{lang:'vi'},$:s=>nodes[s],$$:s=>s==='#places button'?places:stops}
 vm.createContext(context)
 vm.runInContext(read('js/night-camera.js')+'\nconst nightCamera=new NightCameraLock();\n'+part+'\n;globalThis.api={syncNightCamera,applyNightCamera,setCamera,zoomBy,zoomToLevel,nextZoomLevel,syncCameraHUD,slideCamera};globalThis.lock=nightCamera',context)
 return {api:context.api,lock:context.lock,camera:context.camera,phase:p=>phase=p,actor,v,stops,places,nodes,free:()=>free,context}
}
test('CAMERA-NIGHT-01: sunset locks at 3, level 4 works, tracks interpolated resident position',()=>{
 const s=setup(),{api,lock,camera,actor}=s
 assert.equal(api.applyNightCamera(),true)
 assert.equal(api.setCamera([99,99],7),false)
 s.phase('NIGHT');assert.equal(api.applyNightCamera(),true);api.syncCameraHUD()
 assert.equal(lock.level,3);assert.equal(camera.scale,20.944)
 assert.deepEqual(Array.from(camera.pos),[20,28.94])
 assert.ok(s.stops[0].disabled&&s.stops[1].disabled&&s.nodes['#zoomOut'].disabled)
 assert.equal(s.stops[2].attrs['aria-pressed'],'true')
 assert.equal(s.places[0].attrs['aria-disabled'],'true')
 api.zoomToLevel(4);api.applyNightCamera()
 assert.equal(camera.scale,33.888);assert.equal(lock.level,4)
 assert.equal(s.nodes['#zoomIn'].disabled,true);assert.equal(s.nodes['#zoomOut'].disabled,false)
 actor.renderPosition=[60,70];api.applyNightCamera()
 assert.deepEqual(Array.from(camera.pos),[60,68.94])
 assert.equal(api.setCamera([0,0],1),false)
 assert.equal(api.slideCamera(()=>({pos:[0,0],scale:1})),false)
 assert.equal(api.zoomBy(.1),false)
 api.zoomToLevel(1);api.applyNightCamera();assert.equal(lock.level,4)
 api.zoomToLevel(3);api.applyNightCamera();api.zoomToLevel(2);assert.equal(lock.level,3)
 assert.equal(s.free(),2,'normal follow canceled only on phase transition')
})
test('CAMERA-NIGHT-01: dawn unlocks, missing clock retains confirmed night, next sunset resets to 3',()=>{
 const s=setup(),{api,lock,camera}=s
 lock.configure({...lock.config,dayLock:false,dayMin:1})
 s.phase('NIGHT');api.applyNightCamera();api.zoomToLevel(4)
 s.phase(null);api.applyNightCamera();assert.equal(lock.locked,true);assert.equal(lock.level,4)
 s.phase('DAY');assert.equal(api.applyNightCamera(),false);api.syncCameraHUD()
 assert.ok(s.stops[0].disabled&&s.stops.slice(1).every(n=>!n.disabled));assert.equal(s.places[0].attrs['aria-disabled'],undefined)
 assert.equal(api.setCamera([100,101],5),true);assert.equal(camera.scale,5)
 s.phase('NIGHT');api.applyNightCamera();assert.equal(lock.level,3)
 s.v.link.online=false;assert.equal(api.applyNightCamera(),false)
})
test('CAMERA-NIGHT-01: controls preserve movement and prevent panning, renderer applies lock before any slide',()=>{
 const controls=read('js/controls.js')
 assert.match(controls,/else if\(!syncNightCamera\(\)&&nightCamera.canPan\)\{\s*setCamera\(/)
 assert.match(controls,/if\(!syncNightCamera\(\)\)return\s+e.preventDefault\(\);e.stopImmediatePropagation\(\)/)
 assert.match(src,/if\(!applyNightCamera\(\)\)\{\s*if\(cameraSlide\)stepCamera\(\)/)
})
test('Damping is time based, stops at rest, snaps on teleport and returns from interiors',()=>{
 function simulate(n){
  const {lock,actor}=setup()
  lock.sync(actor,'DAY')
  const view=t=>lock.view(p=>p,1,[4,6,10,16],t)
  view(0)
  actor.renderPosition=[22,30]
  for(let i=1;i<=n;i++)view(i*100/n)
  const x=lock.center[0]
  assert.ok(x>21&&x<22)
  assert.equal(view(1000).pos[0],22)
  assert.equal(lock.moving,false)
  actor.renderPosition=actor.position=[120,80]
  assert.equal(view(1001).pos[0],120)
  lock.setLevel(4);lock.sync(actor,'DAY',true);assert.equal(lock.locked,false)
  lock.sync(actor,'DAY');assert.equal(lock.locked,true);assert.equal(lock.level,4)
  lock.configure({...lock.config,dayMax:3});lock.sync(actor,'DAY');assert.equal(lock.level,3)
  return x
 }
 assert.ok(Math.abs(simulate(3)-simulate(12))<1e-9)
})
