import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {CharacterCameraController,FREE_CAMERA,FOCUS_CHARACTER} from '../js/characters/owner/camera.js'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const phi=(1+Math.sqrt(5))/2
test('CAMERA-01: first controlled login centers the actor at the exact third zoom stop',()=>{
 let overview=1.25
 const actor={position:[10,20],height:1.75,visualScale:2}
 Object.assign(globalThis,{
  desktopHUD:true,zoomLevels:Array.from({length:4},(_,i)=>4*phi**i),
  cameraZoom:{overview:()=>overview},mapViewport:{w:1920,h:1080},project:p=>p,
  boundedCamera:(pos,scale)=>({pos,scale}),cameraSlide:null,
  syncNightCamera:()=>false,
  slideCamera:(destination,done)=>{globalThis.cameraSlide={destination,to:destination(),done};return true},
  stopCameraSlide:()=>{globalThis.cameraSlide=null}
 })
 const c=new CharacterCameraController(actor)
 c.focus(3)
 assert.equal(c.mode,FOCUS_CHARACTER)
 assert.equal(cameraSlide.to.scale,zoomLevels[2]*overview)
 assert.equal(Math.round(cameraSlide.to.scale/overview/zoomLevels[0]*100),262)
 assert.equal(cameraSlide.to.pos[0],10)
 actor.position=[11,21];overview=2;c.update(.1)
 assert.equal(cameraSlide.to.pos[0],11)
 assert.equal(cameraSlide.to.scale,zoomLevels[2]*2)
 const done=cameraSlide.done;stopCameraSlide();done()
 assert.equal(c.mode,FREE_CAMERA)
 c.track()
 c.focus(3)
 assert.equal(c.mode,FOCUS_CHARACTER)
 assert.equal(cameraSlide.to.scale,zoomLevels[2]*2)
 assert.equal(Math.round(cameraSlide.to.scale/overview/zoomLevels[0]*100),262)
 const doneFind=cameraSlide.done;stopCameraSlide();doneFind()
 assert.equal(c.mode,FREE_CAMERA)
 actor.position=[90,90];c.update(.1)
 assert.equal(cameraSlide,null,'finding a moving character never locks the camera after arrival')
 const room=read('js/characters/crowd/room.js')
 assert.match(room,/this\.encounters\.manualCamera\(\);this\.link\?\.unfollow\(\)\s*if\(syncNightCamera\(\)\)zoomToLevel\(3\)\s*else this\.camera\.focus\(3\)/)
 assert.match(room,/if\(this\.focusOnJoin&&f\.active&&this\.actor\)\{[^]*?else this\.camera\.focus\(3\)\s*\}\s*this\.focusOnJoin=false/)
})
test('CAMERA-01: zoom rail has four unlabeled clickable stops and keeps its plus/minus',()=>{
 const app=read('js/app.js'),css=read('css/hud.css')
 const stops=app.slice(app.indexOf('const stops=zoomLevels'),app.indexOf('column.insertAdjacentHTML',app.indexOf('const stops=zoomLevels')))
 assert.match(stops,/data-zoom-level/)
 assert.match(stops,/aria-label="Mức zoom /)
 assert.match(stops,/><\/button>/)
 assert.doesNotMatch(stops,/%|title=/)
 assert.match(app,/button\('zoomIn'/);assert.match(app,/button\('zoomOut'/)
 assert.match(css,/#mapZoom \[data-zoom-level\]::before\{[^}]*left:50%/)
 assert.match(read('js/scene.js'),/zoomLevels=Array.from\(\{length:4\}/)
})
