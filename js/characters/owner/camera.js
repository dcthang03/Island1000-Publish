export const FREE_CAMERA='FREE_CAMERA',FOCUS_CHARACTER='FOCUS_CHARACTER',FOLLOW_CHARACTER='FOLLOW_CHARACTER'
// Preserve the NPC-2A map magnification, independently of rendered height.
export const CHARACTER_CAMERA_ZOOM=.125
const referenceScale=4.5
const transitionMS=800

export class CharacterCameraController{
 mode=FREE_CAMERA
 flight=null
 constructor(actor){this.actor=actor}
 view(){
  const {position,height,visualScale}=this.actor
  const [x,y]=project(position)
  const projectedHeight=height*2*.53
  const zoom=mapViewport.h*CHARACTER_CAMERA_ZOOM/(projectedHeight*referenceScale)
  return boundedCamera([x,y-projectedHeight*visualScale/2],zoom)
 }
 focus(){
  this.mode=FOCUS_CHARACTER
  slideCamera(()=>this.view(),()=>this.free(),transitionMS)
  this.flight=cameraSlide
 }
 free(){
  if(this.flight&&this.flight===cameraSlide)stopCameraSlide()
  this.flight=null
  this.mode=FREE_CAMERA
 }
 update(dt){
  if(this.mode===FOCUS_CHARACTER){
   // A gesture or another map action owns the camera as soon as it cancels our slide.
   if(this.flight!==cameraSlide)return this.free()
   this.flight.to=this.view()
   return
  }
  if(this.mode===FOLLOW_CHARACTER)this.follow(dt)
 }
 follow(dt){
  const target=this.view()
  const gap=dist(camera.pos,target.pos)
  if(!gap&&camera.scale===target.scale)return
  const pos=gap*target.scale<.04?target.pos:mix(camera.pos,target.pos,1-Math.exp(-dt/.10))
  setCamera(pos,target.scale)
 }
}
