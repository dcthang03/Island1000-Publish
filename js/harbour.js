'use strict'
// Silhouette of the main building in the 1848 x 1100 Phase 13 quay image.
// The warehouses, cranes, docks and surrounding water are outside the shape.
const harbour=(()=>{
 const outline=[[670,370],[742,278],[784,289],[784,266],[800,254],[815,263],[814,300],
  [871,324],[926,299],[926,249],[964,274],[964,287],[971,281],[1014,338],
  [1032,334],[1092,416],[1074,428],[1075,443],[1167,486],[1167,467],[1182,457],
  [1198,467],[1198,496],[1249,524],[1231,534],[1231,628],[1102,696],[928,616],
  [917,628],[811,574],[808,541],[674,476],[674,453],[660,441],[677,425],[686,426],[686,378]]
 let pin,tip,hovered=false,shipAlpha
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
 function contains([x,y]){
  if(!pin||visiting||draft||office.isOpen())return false
  const f=frame(),a=(x-f.x)/f.k,b=(y-f.y)/f.k
  return a>=660&&a<=1250&&b>=249&&b<=697&&polyDist([a,b],outline)<=0&&!shipAt(a,b)
 }
 function hover(active){
  if(!pin)return
  if(hovered!==active){hovered=active;tip.hidden=!active;invalidate()}
  if(active)view.style.cursor='pointer'
 }
 function paint(){
  if(!pin)return
  const {x,y,k}=frame(),left=x+941*k,top=y+247*k-23
  const hide=!!(draft||visiting||selected||office.isOpen()||left<21||left>innerWidth-21||top<74||top>innerHeight-82)
  pin.hidden=hide||identity.current().phase!=='visitor'||!$('#library').hidden
  tip.hidden=hide||!hovered
  const transform='translate3d('+Math.round(left)+'px,'+Math.round(top)+'px,0)'
  if(pin.style.transform!==transform)pin.style.transform=transform
  if(!tip.hidden)tip.style.transform='translate3d('+Math.round(left)+'px,'+Math.round(top-38)+'px,0)'
  if(!hovered||visiting||office.isOpen())return
  g.save();g.translate(x,y);g.scale(k,k)
  g.beginPath()
  for(const p of outline)g.lineTo(...p)
  g.closePath();g.lineJoin='round';g.fillStyle='#ffedbd24';g.fill()
  g.lineWidth=1.7/k;g.strokeStyle='#fff6ccec';g.stroke();g.restore()
 }
 function travel(pos,zoom,done,duration=740){
  stopCameraSlide();hover(false);hoverHouse(null)
  const start=performance.now(),from=camera.pos,z=camera.scale
  function tick(ms){
   const t=reduceMotion.matches?1:clamp((ms-start)/duration)
   const ease=t*t*(3-2*t)
   camera.pos=mix(from,pos,ease);camera.scale=z+(zoom-z)*ease;invalidate()
   if(t<1)cameraSlide=requestAnimationFrame(tick)
   else{cameraSlide=0;done?.()}
  }
  tick(start)
 }
 function arrive(register=false){
  if(draft)cancelDraft()
  $('#library').hidden=true
  select(null);residentPanel.close(true);office.dismissInvite()
  const mobile=innerWidth<=780
  const room=mobile?innerWidth:innerWidth-438
  const scale=Math.min(4.5,room/230,innerHeight/168)
  const center=[(quayBox.x+950/2.2)/4,(quayBox.y+471/2.2)/4]
  center[0]+=mobile?0:208/scale
  center[1]+=mobile?Math.min(145,innerHeight*.19)/scale:0
  travel(center,scale,()=>office.open(register))
 }
 function home(){
  if(!identity.current().record?.house_id)return villageView()
  onlineHome.returnHome()
 }
 function bind(){
  $('#tools').insertAdjacentHTML('beforeend','<button id="portKey" type="button" aria-label="Văn phòng cảng" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="16" cy="8" r="5"/><path d="M12.5 11.5 3 21m3-3 2 2m1-5 2 2"/></svg></button><span id="portHint" hidden>Văn phòng cảng</span>')
  pin=$('#portKey');tip=$('#portHint')
  pin.onpointerenter=()=>hover(true)
  pin.onpointerleave=()=>hover(false)
  pin.onclick=()=>arrive()
  $('#port').onclick=()=>arrive()
  $('#village').onclick=home
  office.bind()
 }
 return {bind,contains,hover,paint,arrive,travel}
})()
