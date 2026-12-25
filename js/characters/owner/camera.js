export const FREE_CAMERA='FREE_CAMERA',FOCUS_CHARACTER='FOCUS_CHARACTER',FOLLOW_CHARACTER='FOLLOW_CHARACTER'
// Preserve the NPC-2A map magnification, independently of rendered height.
export const CHARACTER_CAMERA_ZOOM=.125
const referenceScale=4.5
const transitionMS=800

export class CharacterCameraController{
 mode=FREE_CAMERA
 flight=null
 focusLevel=0
 constructor(actor){this.actor=actor}
 view(){
  const {position,height,visualScale}=this.actor
  const [x,y]=project(position)
  const projectedHeight=height*2*.53
  const zoom=this.focusLevel&&desktopHUD?zoomLevels[this.focusLevel-1]*cameraZoom.overview():mapViewport.h*CHARACTER_CAMERA_ZOOM/(projectedHeight*referenceScale)
  return boundedCamera([x,y-projectedHeight*visualScale/2],zoom)
 }
 focus(level=0){
  this.focusLevel=level
  this.mode=FOCUS_CHARACTER
  if(!slideCamera(()=>this.view(),()=>this.free(),transitionMS))return this.free()
  this.flight=cameraSlide
 }
 free(){
  if(this.flight&&this.flight===cameraSlide)stopCameraSlide()
  this.flight=null
  this.focusLevel=0
  this.mode=FREE_CAMERA
 }
 update(dt){
  if(typeof residentCamera!=='undefined'&&residentCamera.managed)return this.free()
  if(this.mode===FOCUS_CHARACTER){
   // A gesture or another map action owns the camera as soon as it cancels our slide.
   if(this.flight!==cameraSlide)return this.free()
   this.flight.to=this.view()
   return
  }
  if(this.mode===FOLLOW_CHARACTER)this.follow(dt)
 }
 track(){
  if(typeof residentCamera!=='undefined'&&residentCamera.managed)return this.free()
  this.free()
  stopCameraSlide()
  this.mode=FOLLOW_CHARACTER
 }
 releaseFollow(){
  if(this.mode===FOLLOW_CHARACTER)this.free()
 }
 follow(dt){
  if(cameraSlide||this.actor.state==='Idle')return this.free()
  // Follow at the zoom the player selected, even at the edge of the island.
  const [x,y]=project(this.actor.position)
  const target=boundedCamera([x,y-this.actor.height*.53*this.actor.visualScale],camera.scale)
  const gap=dist(camera.pos,target.pos)
  const f=1-Math.exp(-dt/.16)
  const pos=gap*camera.scale<.04?target.pos:mix(camera.pos,target.pos,f)
  setCamera(pos,camera.scale)
 }
}
