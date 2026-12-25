'use strict'
// The square is ordinary walkable ground. Account services remain on the HUD.
const harbour=(()=>{
 let shipAlpha
 function frame(){
  const {ox,oy,scale}=panels()[0]
  return {x:ox+quayBox.x*scale/4,y:oy+quayBox.y*scale/4,k:quayBox.width*scale/(4*1848)}
 }
 function shipAt(x,y){
  const {u,v,angle}=shipPose(runTime)
  if(angle!==0||!portArt[2])return false
  const t=performance.now()*.001
  const sx=Math.floor(quayBox.x+x/2.2-u+144)
  const sy=Math.floor(quayBox.y+y/2.2-v+165-Math.sin(t*1.37)*.83-Math.cos(t*.73)*.35)
  if(sx<0||sy<0||sx>=288||sy>=240)return false
  if(!shipAlpha){
   const ctx=board(288,240).getContext('2d')
   ctx.drawImage(portArt[2],0,0,288,240)
   shipAlpha=ctx.getImageData(0,0,288,240).data
  }
  return shipAlpha[(sy*288+sx)*4+3]>32
 }
 function arrive(register=false){
  npcSystem?.control?.cancelPreview()
  if(draft)cancelDraft()
  $('#library').hidden=true
  select(null);residentPanel.close(true);office.dismissInvite()
  if(!slideCamera(portView,()=>office.open(register)))office.open(register)
 }
 function home(){
  if(!identity.current().record?.house_id)return villageView()
  onlineHome.returnHome()
 }
 function bind(){
  $('#port').onclick=()=>arrive()
  $('#village').onclick=home
  office.bind()
 }
 function overShip([x,y]){
  const f=frame()
  return shipAt((x-f.x)/f.k,(y-f.y)/f.k)
 }
 return {bind,arrive,overShip}
})()
