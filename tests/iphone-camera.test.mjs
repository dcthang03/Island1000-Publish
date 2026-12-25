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
