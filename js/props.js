function cast(ctx,m,pos,intensity=1){
 ctx.save()
 ctx.beginPath()
 for(const part of m.parts){
  const sun=[.526,-.206]
  const shadeAt=(p,h)=>plus(plus(p,pos),sun,h)
  let points
  if(part.kind==='roof'){
   // A gable ridge runs almost to the verge. A hip ridge ends one run before each eave.
   const poly=part.polygon
   const a=dist(poly[0],poly[1]),b=dist(poly[1],poly[2])
   const axis=unit(minus(a>b?poly[1]:poly[3],poly[0]))
   const mid=mix(poly[0],poly[2],.5)
   const reach=m.size==='S'?Math.max(a,b)/2-.145:Math.abs(a-b)/2+.01
   points=poly.flatMap(p=>[shadeAt(p,part.base),shadeAt(p,part.base+.29)])
   for(const end of [-1,1])points.push(shadeAt(plus(mid,axis,end*reach),part.top))
  }else points=part.polygon.flatMap(p=>[shadeAt(p,part.base),shadeAt(p,part.top)])
  contour(ctx,hull(points))
 }
 ctx.fillStyle='rgba(42,58,51,'+intensity*.28+')'
 ctx.shadowColor='rgba(41,51,27,.32)'
 ctx.shadowBlur=ctx.getTransform().a*.48
 ctx.fill()
 ctx.shadowBlur=0
 for(const poly of m.footprint)paint(ctx,movePoly(poly,pos),'#3c402b54','#393f2d3b',.5)
 ctx.restore()
}
function artwork(){
 const custom={}
 function make(name,w,h,ax,ay,draw){
  const c=board(w*26,h*26),ctx=c.getContext('2d')
  ctx.scale(26,26);ctx.translate(ax,ay);draw(ctx)
  custom[name]={source:c,w,h,ax,ay}
 }
 function beam(ctx,x,y,w,d,h,color,left,right){
  const base=rectPoly(x,y,w,d),top=base.map(([a,b])=>[a,b,h])
  for(const i of [1,2])paint(ctx,[base[i],base[i+1],top[i+1],top[i]],i===1?right:left)
  paint(ctx,top,color)
 }
 make('gate',1.8,2.8,.9,2.25,ctx=>{
  beam(ctx,0,0,.48,.48,1.25,'#cda37c','#e8cfaa','#94745a')
  beam(ctx,0,0,.59,.59,1.38,'#f6e4c9','#f2e1c1','#b09a78')
  beam(ctx,0,0,.49,.49,1.29,'#e5d3b8','#f8ebce','#ad956d')
 })
 make('hedge',3,2,1.5,1.25,ctx=>{
  const rng=randGen(668)
  for(let i=0;i<86;i++){
   const a=(rng()-.5)*2,b=(rng()-.5)*.83
   ctx.beginPath()
   ctx.ellipse(a,b,.32,.23,0,0,tau)
   ctx.fillStyle=b+a*.22+rng()*.2>.19?'#537b3c':rng()>.5?'#82a649':'#92b556';ctx.fill()
  }
 })
 make('dock',19,12,9.5,6,ctx=>{
  for(let i=-9;i<=9;i++)beam(ctx,i*.51,0,.49,3.5,.36,i%3?'#b88959':'#cb9865','#98714c','#634933')
  for(const i of [-4,-1,2,4])for(const j of [-1.54,1.54])beam(ctx,i,j,.28,.28,1.16,'#f2d8af','#8e6141','#69412c')
 })
 for(const glow of [true,false]){
  const c=board(128,128),ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
  const color=glow?'255,184,83':'32,48,24'
  g.addColorStop(0,'rgba('+color+','+(glow?.52:.48)+')')
  g.addColorStop(.46,'rgba('+color+','+(glow?.16:.28)+')')
  g.addColorStop(1,'rgba('+color+',0)')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  custom[glow?'glow':'shade']={source:c,w:10,h:5.3,ax:5,ay:2.65}
 }
 return custom
}
const extras=artwork()
function resource(kind){
 if(extras[kind])return extras[kind]
 const flower=typeof kind==='number'
 const [x,y,w,h,ax,ay]=flower?[kind%4*256,Math.floor(kind/4)*256,256,256,32,42]:parkFrames[kind]
 const divisor=flower?(kind<4?40:56):16
 return {source:images.get(flower?shore:atlas).img,crop:[x,y,w,h],w:w/divisor,h:h/divisor,ax:ax*4/divisor,ay:ay*4/divisor}
}
function sprite2d(ctx,{source,w,h,ax,ay,crop},p,k=1){
 const [x,y]=project(p)
 ctx.drawImage(source,...(crop||[0,0,source.width,source.height]),x-k*ax,y-k*ay,w*k,h*k)
}
function buildSprite(m,image){
 const w=m.frame[0]/m.ppm,h=m.frame[1]/m.ppm
 return {source:image,w,h,ax:w*m.anchor.x,ay:h*m.anchor.y}
}
