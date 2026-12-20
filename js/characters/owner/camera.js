// Fraction of the viewport occupied by the projected standing height.
export const CHARACTER_CAMERA_ZOOM=.125
const transitionMS=700

export class CharacterCameraController{
 constructor(actor){this.actor=actor}
 view(){
  const {position,height,visualScale}=this.actor
  const [x,y]=project(position)
  const h=height*visualScale*2*.53
  return boundedCamera([x,y-h/2],mapViewport.h*CHARACTER_CAMERA_ZOOM/h)
 }
 enter(){
  // Re-entering during the return flight must preserve the original view.
  if(!this.returning||this.returning!==cameraSlide){
   this.saved={pos:[...camera.pos],scale:camera.scale}
  }
  this.returning=null
  slideCamera(()=>this.view(),()=>{this.arriving=null},transitionMS)
  this.arriving=cameraSlide
 }
 follow(dt){
  const target=this.view()
  if(this.arriving){
   // Island UI actions such as opening the account sheet can cancel a
   // normal camera flight. Finish this one without snapping to full zoom.
   this.arriving.to=target
   if(cameraSlide!==this.arriving){cameraSlide=this.arriving;invalidate()}
   return
  }
  const gap=dist(camera.pos,target.pos)
  if(!gap&&camera.scale===target.scale)return
  const pos=gap*target.scale<.04?target.pos:mix(camera.pos,target.pos,1-Math.exp(-dt/.10))
  setCamera(pos,target.scale)
 }
 leave(){
  this.arriving=null
  slideCamera(()=>this.saved,()=>{this.returning=null},transitionMS)
  this.returning=cameraSlide
 }
 restoreOnHide(){
  if(this.returning&&cameraSlide===this.returning)setCamera(this.saved.pos,this.saved.scale)
 }
}
