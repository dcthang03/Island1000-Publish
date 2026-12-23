// Scene packets use the same anchor, dimensions and depth order as their Pixi sprites.
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
const alphaCache=new Map()
function cacheMask(image,mask){
 alphaCache.set(image,mask)
 if(alphaCache.size>16)alphaCache.delete(alphaCache.keys().next().value)
 return mask
}
function houseMask(image){
 if(alphaCache.has(image))return alphaCache.get(image)
 const w=image.naturalWidth,h=image.naturalHeight
 const ctx=board(w,h).getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0)
 let pixels
 try{pixels=ctx.getImageData(0,0,w,h).data}
 catch{ // file:// can taint local images. Retain the existing plot test in this case.
  return cacheMask(image,null)
 }
 const alpha=new Uint8Array(w*h)
 let l=w,r=0,t=h,b=0
 for(let i=0;i<alpha.length;i++){
  if(pixels[i*4+3]<48)continue
  alpha[i]=1
  const x=i%w,y=Math.floor(i/w)
  l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)
 }
 return cacheMask(image,{w,h,alpha,l:l/w,r:r/w,t:t/h,b:b/h})
}
function pickHouse(pt){
 const {ox,oy,scale}=panels()[0],x=(pt[0]-ox)/scale,y=(pt[1]-oy)/scale
 const houses=renderer.slots[0]?.houses||[]
 for(let i=houses.length-1;i>=0;i--){
  const item=houses[i]
  const u=(x-item.x)/item.w,v=(y-item.y)/item.h
  if(u<0||u>=1||v<0||v>=1||!completed(item.house))continue
  const m=houseMask(item.art.source)
  if(m?m.alpha[Math.floor(v*m.h)*m.w+Math.floor(u*m.w)]:polyDist(worldAt(pt),item.house.parcel.polygon)<=0)return item.house
 }
 const q=worldAt(pt)
 return entries.find(e=>e.residence.constructionStatus==='removed'&&polyDist(q,e.parcel.polygon)<=0)||null
}
function houseFrame(e){
 let item=renderer.slots[0]?.houseMap.get(e)
 if(!item){
  const m=viewOf(e)
  item=packet(buildSprite(m,textures.ready(m.sprite)),houseCenter(e))
 }
 const mask=item.art.source&&houseMask(item.art.source)
 const {l,r,t,b}=mask||{l:0,r:1,t:0,b:1}
 return {left:item.x+l*item.w,right:item.x+r*item.w,top:item.y+t*item.h,bottom:item.y+b*item.h}
}
function houseBounds(e){
 if(!renderer.slots[0]?.houseMap.has(e))return null
 const {left,right,top,bottom}=houseFrame(e)
 const {ox,oy,scale}=panels()[0]
 return {left:ox+left*scale,right:ox+right*scale,top:oy+top*scale,bottom:oy+bottom*scale}
}

// Two reusable effects, never one filter per building. The alpha samples are in
// screen pixels so the contour follows the current sprite at every zoom level.
const houseFX={
 focus:{e:null,start:0,duration:180},hover:{e:null,start:0,duration:135,fade:false}
}
function houseFilter(){
 const fragment=`
 in vec2 vTextureCoord;
 out vec4 finalColor;
 uniform sampler2D uTexture;
 uniform highp vec4 uInputSize;
 uniform vec4 uInputClamp;
 uniform float uOutline;
 uniform float uGlow;
 void main(){
  vec4 house=texture(uTexture,vTextureCoord);
  float edge=0.0;
  if(uOutline>0.0 && house.a<1.0){
   for(int i=0;i<12;i++){
    float a=float(i)*0.523598776;
    vec2 uv=vTextureCoord+vec2(cos(a),sin(a))*uInputSize.zw*2.0;
    edge=max(edge,texture(uTexture,clamp(uv,uInputClamp.xy,uInputClamp.zw)).a);
   }
  }
  house.rgb=min(house.rgb*(1.0+uGlow*.05),vec3(house.a));
  finalColor=house+vec4(1.0,.976,.884,1.0)*(1.0-house.a)*edge*uOutline;
 }`
 return new PIXI.Filter({
  glProgram:PIXI.GlProgram.from({vertex:PIXI.defaultFilterVert,fragment}),
  padding:3,resolution:'inherit',
  resources:{effect:{uOutline:{value:0,type:'f32'},uGlow:{value:0,type:'f32'}}}
 })
}
function hoverHouse(e,cursor){
 const h=houseFX.hover
 if(!draft)gameCursor(cursor??(e?completed(e)?'interact':'unavailable':'default'))
 if(e===houseFX.focus.e||e&&!completed(e))e=null
 if(e===h.e&&!h.fade||!e&&(h.fade||!h.e))return
 h.fade=!e
 if(e)h.e=e
 h.start=performance.now()
 invalidate()
}
function highlightHouse(e){
 const {focus,hover}=houseFX
 hover.e=null;hover.fade=false
 gameCursor()
 focus.e=e
 focus.start=performance.now()
 invalidate()
}
function updateHouseEffects(slot){
 const now=performance.now()
 for(const fx of [houseFX.focus,houseFX.hover]){
  const item=fx.e&&slot.houseMap.get(fx.e)
  if(fx.item!==item){
   if(fx.item?.node&&!fx.item.node.destroyed&&fx.item.node.filters?.[0]===fx.filter)fx.item.node.filters=null
   fx.item=item
  }
  if(!item)continue
  const progress=reduceMotion.matches?1:clamp((now-fx.start)/fx.duration)
  if(progress<1)invalidate()
  const amount=fx.fade?1-progress:progress
  if(!amount&&fx.fade){
   fx.e=null
   if(item.node)item.node.filters=null
   continue
  }
  if(!item.node)continue
  const filter=fx.filter??=houseFilter()
  const uniforms=filter.resources.effect.uniforms
  uniforms.uGlow=fx===houseFX.hover?amount:0
  uniforms.uOutline=fx===houseFX.focus?amount:0
  if(item.node.filters?.[0]!==filter)item.node.filters=[filter]
 }
}
// Canvas2D fallback uses the same alpha silhouette, including on tainted file: images.
let outlineSource,outlineCanvas
function paintHouseEffect(ctx,item,scale){
 if(item.house===houseFX.hover.e){ctx.filter='brightness(105%)';return}
 if(item.house!==houseFX.focus.e)return
 if(outlineSource!==item.art.source){
  outlineSource=item.art.source
  outlineCanvas=board(outlineSource.width,outlineSource.height)
  const c=outlineCanvas.getContext('2d')
  c.drawImage(outlineSource,0,0)
  c.globalCompositeOperation='source-in'
  c.fillStyle='#fff9e1';c.fillRect(0,0,outlineCanvas.width,outlineCanvas.height)
 }
 for(let i=0;i<12;i++){
  const a=tau*i/12
  ctx.drawImage(outlineCanvas,item.x+Math.cos(a)*2/scale,item.y+Math.sin(a)*2/scale,item.w,item.h)
 }
}

function revealHouse(e){
 const box=houseBounds(e),panel=$('#resident')
 if(!box)return
 const mobile=residentPanel.mobile
 // offset* ignores the slide transform. A switch always reopens at preview height.
 const left=panel.offsetLeft,top=mobile?innerHeight*.55:panel.offsetTop
 if(box.bottom<=top||box.top>=top+panel.offsetHeight||box.right<=left||box.left>=left+panel.offsetWidth)return
 const toolbarGap=mobile?Math.max(...$$('.bar').map(bar=>bar.offsetHeight))+22:0
 const shift=mobile?[0,Math.min(Math.max(0,box.top-8),box.bottom-top+toolbarGap)]
                   :[Math.min(Math.max(0,box.left-8),box.right-left+40),0]
 const {pos,scale}=camera
 if(shift[0]||shift[1])slideCamera(()=>({pos:plus(pos,shift,1/scale),scale}),null,400)
}
