import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const controls=read('js/controls.js')
const context=vm.createContext({})
vm.runInContext(read('js/night-camera.js')+'\n'+controls.slice(0,controls.indexOf('function mapControls()'))+'\n;globalThis.Lock=NightCameraLock;globalThis.wheel=discreteWheelZoom',context)
test('wheel steps through 2,3,4, respects night limits and suppresses trackpad bursts and overlays',()=>{
 const lock=new context.Lock()
 lock.sync({},'DAY')
 let t=0,blocked=false,prevented=0
 const wheel=context.wheel(d=>lock.setLevel(lock.level+d),()=>blocked,()=>t)
 const event=(deltaY,extra={})=>wheel({deltaY,deltaX:0,preventDefault(){prevented++},...extra})
 assert.equal(lock.level,3)
 event(100);assert.equal(lock.level,2)
 t+=120;event(100);assert.equal(lock.level,2)
 event(-100);assert.equal(lock.level,3)
 t+=20;event(-100);assert.equal(lock.level,3)
 t+=120;event(-100);assert.equal(lock.level,4)
 t+=120;event(-100);assert.equal(lock.level,4)
 lock.sync(lock.actor,'NIGHT');assert.equal(lock.level,3)
 event(100);assert.equal(lock.level,3)
 event(-100);assert.equal(lock.level,4)
 blocked=true;t+=120;event(100);assert.equal(lock.level,4)
 blocked=false;event(100,{ctrlKey:true});assert.equal(lock.level,4)
 assert.equal(prevented,9)
})
test('level 1 stays inaccessible even with legacy ICC config or no actor',()=>{
 const lock=new context.Lock()
 lock.configure({...lock.config,dayMin:1,dayMax:1,login:1})
 lock.sync({},'DAY');assert.equal(lock.min,2);assert.equal(lock.max,2);assert.equal(lock.level,2)
 assert.equal(lock.setLevel(1),false)
 lock.sync(null,'DAY');assert.equal(lock.min,2)
})
