// Shared both by the atlas inspector and the village, including the off-centre house vector.
function drawPool(ctx,p,shape){
 const mat=shape.map(q=>localToWorld(p,q))
 const center=mid(mat[0],mat[2]),rng=randGen(12)
 paint(ctx,mat,'#c3ae8a','#946e4d',.08)
 const [x,y]=mid(shape[0],shape[2]),w=dist(shape[0],shape[1]),d=dist(shape[1],shape[2])
 const ring=(a,b)=>rectPoly(x,y,w-9+a,d-4.22+b).map(q=>localToWorld(p,q))
 for(let i=0;i<15;i++)streetPath(ctx,[mix(mat[0],mat[1],i/15),mix(mat[3],mat[2],i/15)],.036,'#ecdeba')
 paint(ctx,ring(8,3.22),'#297e8c','#fff4db',.28)
 paint(ctx,ring(7.7,2.94),'#54c9cb')
 for(let i=0;i<83;i++){
  const xy=localToWorld(p,[x+(rng()-.5)*(w-2),y+(rng()-.5)*(d-1.62)])
  streetPath(ctx,[xy,plus(xy,[.22,-.125])],.06,'#f5ffff69')
 }
}
function gardenLayer(ctx,e,shadow=true,access=true){
 const {parcel:p,residence:r}=e
 const at=q=>localToWorld(p,q),y=r.yard
 if(y.pool)drawPool(ctx,p,y.pool)
 if(access){
  const [a,b]=y.walk
  paint(ctx,rectPoly(a[0],(a[1]+b[1])/2,1.65,b[1]-a[1]).map(at),'#dbb785')
  const n=Math.ceil(dist(a,b)/.58)
  for(let i=0;i<n;i++){
   const q=mix(a,b,(i+.5)/n)
   paint(ctx,rectPoly(...q,1.38,dist(a,b)/n*.84).map(at),i%2?'#e5cb9f':'#efdbb7','#af966d',.035)
  }
 }
 if(shadow)cast(ctx,viewOf(e),houseCenter(e))
 for(const f of y.fences){
  const [a,b]=f.map(at)
  streetPath(ctx,[a,b],.78,'#49623264')
  for(const g of scatter([a,b],.94))sprite2d(ctx,extras.hedge,g,.74)
 }
 for(const side of [-1,1])sprite2d(ctx,extras.gate,at(plus(y.gate,[side*1.1,-.34])),.97)
 function plank(q,z,w,h,color){
  const [a,b]=[-1,1].map(sign=>at(plus(q,[w/2*sign,0])))
  paint(ctx,[[...a,z],[...b,z],[...b,z+h],[...a,z+h]],color,'#69492e',.06)
 }
 const [x,y0]=at(y.mailbox)
 streetPath(ctx,[[x,y0],[x,y0,1.22]],.18,'#704a2c')
 plank(y.mailbox,1.04,.62,.44,'#ab5438')
 plank(y.mailbox,1.45,.72,.12,'#f9d399')
 for(const k of [-.6,.6]){
  const q=at(plus(y.wall,[k,0]))
  streetPath(ctx,[q,[...q,1.2]],.13,'#70472c')
 }
 plank(y.wall,.51,1.58,.84,'#e4be83')
 plank(y.wall,1.31,1.75,.13,'#6e4c37')
 plank(y.wall,.82,.88,.085,'#965539')
}
function plantList(e){return e.residence.yard.props.map(o=>({...o,p:localToWorld(e.parcel,o.p)}))}
function paintHouse(ctx,e,pic,props,light=null,alpha=1,blue=false){
 const m=viewOf(e),h=houseCenter(e)
 const ordered=[...props,{p:h,kind:'house'}].sort((a,b)=>project(a.p)[1]-project(b.p)[1])
 ctx.save()
 ctx.globalAlpha=alpha
 for(const item of ordered){
  if(item.kind!=='house'){sprite2d(ctx,resource(item.kind),item.p,item.k);continue}
  if(pic){
   sprite2d(ctx,buildSprite(m,pic),h)
   if(light)sprite2d(ctx,buildSprite(m,light),h)
  }
  if(!pic||blue)for(const poly of m.footprint)paint(ctx,movePoly(poly,h),pic?'#47f1c327':'#43b7af93',pic?null:'#fffce1',.14)
 }
 ctx.restore()
}
function plotLines(ctx,e,scale,ok=true,bounds=true,arrow=true){
 const p=e.parcel,v=p.polygon
 ctx.save();ctx.lineJoin='round'
 const color=ok?'#5ff8d1':'#ff7768'
 if(bounds){
  paint(ctx,v,null,ok?'#127869':'#aa302b',4/scale)
  paint(ctx,v,null,'#fffee8',1.35/scale)
  ctx.shadowColor=color;ctx.shadowBlur=9
  for(let i=0;i<4;i++){
   const corner=v[i]
   streetPath(ctx,[mix(corner,v[(i+1)%4],.1),corner,mix(corner,v[(i+3)%4],.1)],4/scale,color)
   ctx.beginPath();ctx.arc(...project(corner),3.1/scale,0,tau);ctx.fillStyle='#fff9e4';ctx.fill()
  }
 }
 if(arrow){
  const n=basis(p.directionIndex),t=[n[1],-n[0]]
  const start=localToWorld(p,e.residence.entrance)
  const h=clamp(29/scale,2.7,6)
  const tip=plus(start,n,h),wing=plus(start,n,h*.52)
  ctx.shadowColor='#724c12';ctx.shadowBlur=4
  streetPath(ctx,[start,tip],3.6/scale,'#ffcf51')
  paint(ctx,[plus(wing,t,h*.32),tip,plus(wing,t,-h*.32)],'#ffcf51','#fff4b3',1/scale)
  ctx.beginPath();ctx.arc(...project(start),4/scale,0,tau);ctx.fillStyle='#ffe085';ctx.fill()
 }
 ctx.restore()
}
