import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const controls=read('js/controls.js')
const context=vm.createContext({})
vm.runInContext(read('js/night-camera.js')+'\n'+controls.slice(0,controls.indexOf('function mapControls()'))+'\n;globalThis.Lock=NightCameraLock;globalThis.pinch=pinchZoomDirection',context)
test('iPhone follows at level 3 in daylight and stays locked at night',()=>{
 const actor={},lock=new context.Lock();lock.compact=true
 lock.configure({...lock.config,dayLock:false,login:4})
 lock.sync(actor,'DAY')
 assert.equal(lock.locked,true);assert.equal(lock.canPan,false);assert.equal(lock.level,3)
 assert.equal(lock.setLevel(2),true);assert.equal(lock.setLevel(1),false)
 assert.equal(lock.setLevel(4),true);assert.equal(lock.setLevel(5),false)
 assert.equal(lock.sync(actor,'DAY'),false);assert.equal(lock.level,4)
 lock.sync(actor,'NIGHT');assert.equal(lock.locked,true);assert.equal(lock.level,3);assert.equal(lock.canPan,false)
 assert.equal(lock.setLevel(2),false);assert.equal(lock.setLevel(4),true)
 lock.sync(actor,'DAY');lock.configure({...lock.config,manualPan:false});lock.sync(actor,'DAY')
 assert.equal(lock.locked,true);assert.equal(lock.canPan,false)
 const desktop=new context.Lock();desktop.sync(actor,'DAY');assert.equal(desktop.locked,true)
})
test('pinch changes one stop only after threshold and rejects bad distances',()=>{
 assert.equal(context.pinch(109,100),0);assert.equal(context.pinch(123,100),1)
 assert.equal(context.pinch(80,100),-1);assert.equal(context.pinch(0,100),0)
 assert.equal(context.pinch(100,0),0)
})
test('touch action uses existing map menu and scoped compact sheet',()=>{
 assert.match(controls,/mobileHUD&&e.pointerType==='touch'&&gameplay\(\)/)
 assert.match(controls,/mapMenu.context\(pt,target\);return/)
 assert.match(read('js/context-menu.js'),/if\(!mobileHUD\)a.caption.remove\(\)/)
 assert.match(read('css/iphone-hud.css'),/hudPC\.hudTouch #mapContextMenu/)
 assert.match(read('index.html'),/css\/iphone-hud.css/)
})

const cinematic=vm.createContext({performance:{now:()=>0},invalidate(){},nightCamera:new context.Lock()})
vm.runInContext(read('js/characters/crowd/iphone-conversation.js').replaceAll('export ','')+
 '\n;globalThis.api={frameConversation,PhoneConversation,defaults}',cinematic)
test('dual framing preserves preferred zoom and continuously fits projected sprite edges',()=>{
 const {frameConversation,defaults}=cinematic.api
 const area={left:60,right:564,top:8,bottom:364},viewport={w:844,h:390}
 const sprite=(cx,cy)=>({cx,cy,x:cx-2,y:cy-4,w:4,h:8})
 for(const [dx,dy] of [[4,1],[56,0],[0,60],[-100,-28]]){
  const bodies=[sprite(10,15),sprite(10+dx,15+dy)]
  const {pos,scale}=frameConversation(bodies,area,viewport,defaults,10,100)
  assert.equal(scale,Math.min(10,480/(Math.abs(dx)+4),232/(Math.abs(dy)+8)))
  for(const b of bodies){
   const x=422+(b.x-pos[0])*scale,y=195+(b.y-pos[1])*scale
   assert(x>=72-1e-6&&x+b.w*scale<=552+1e-6)
   assert(y>=120-1e-6&&y+b.h*scale<=352+1e-6)
  }
 }
 const bodies=[sprite(10,15),sprite(14,15)]
 const fixed=frameConversation(bodies,area,viewport,{...defaults,autoFit:false,autoOffset:false,offsetX:10,offsetY:-10},10,100)
 assert.deepEqual([...fixed.pos],[12,14])
})
test('camera restoration interpolates for 450ms and releases the overlay exactly at the end',()=>{
 const {PhoneConversation,defaults}=cinematic.api
 const controller=Object.assign(Object.create(PhoneConversation.prototype),{
  settings:defaults,transition:true,start:10,from:{pos:[10,16],scale:16}
 })
 cinematic.nightCamera.conversation=controller
 const follow={pos:[2,4],scale:10}
 assert.equal(controller.step(follow,10).scale,16)
 assert.equal(controller.step(follow,235).scale,13)
 assert.deepEqual([...controller.step(follow,235).pos],[6,10])
 assert(controller.step(follow,459).scale>10)
 assert.equal(controller.step(follow,460),follow)
 assert.equal(cinematic.nightCamera.conversation,null)
})

test('horizontal framing stays centered and changes only the vertical offset',()=>{
 const {frameConversation,defaults}=cinematic.api
 const bodies=[{cx:1,cy:3,x:0,y:1,w:2,h:4},{cx:5,cy:4,x:4,y:2,w:2,h:4}]
 const area={left:62,right:782,top:8,bottom:224},viewport={w:844,h:390}
 const base=frameConversation(bodies,area,viewport,defaults,10,40)
 const moved=frameConversation(bodies,area,viewport,{...defaults,offsetX:80,offsetY:15},10,40)
 assert.equal(base.scale,10)
 assert.equal(base.pos[0],3)
 assert.equal(moved.pos[0],3)
 assert.equal(195+(3.5-base.pos[1])*10,136)
 assert.equal(195+(3.5-moved.pos[1])*10,121)
})
