'use strict'
// Public coordinates are metres in the original ground axes. North projects straight up.
const BASE=15,RATIO=Math.SQRT2
const sizes={S:[BASE*RATIO,BASE],M:[BASE*RATIO,2*BASE],L:[2*BASE*RATIO,2*BASE]}
const winds='N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ')
const dirs=Array.from({length:16},(_,i)=>i)
const step=i=>(i%16+16)%16
const bearing=i=>step(i)*22.5
function basis(i){
 const a=bearing(i)*rad,c=Math.cos(a),s=Math.sin(a)
 return [(s-c)*Math.SQRT1_2,-(c+s)*Math.SQRT1_2]
}
function localToWorld(p,[x,y]){
 const [a,b]=basis(p.directionIndex)
 return [p.center[0]+b*x+a*y,p.center[1]+b*y-a*x]
}
function toLocal(p,q){
 const [u,v]=minus(q,p.center),[a,b]=basis(p.directionIndex)
 return [b*u-a*v,a*u+b*v]
}
const metre=v=>v.map(x=>x/4)
const shoreLine=coast.map(metre), reserve=sanctuary.boundary.map(metre), lake=poolShape.map(metre)
const harbor=metre(quayGate),apron=rectPoly((quayApron.a+quayApron.w/2)/4,(quayApron.b+quayApron.d/2)/4,quayApron.w/4,quayApron.d/4)
const rocks=outcrops.map(metre)
const mid=(a,b)=>mix(a,b,.5)
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const edges=poly=>poly.map((p,i)=>[p,poly[(i+1)%poly.length]])
const links=path=>path.slice(1).map((b,i)=>[path[i],b])
const EPS=1e-7
function signed(poly){return edges(poly).reduce((a,[p,q])=>a+p[0]*q[1]-p[1]*q[0],0)/2}
function properCross(a,b,c,d){return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0}
function lineDistance(p,a,b){
 const x=b[0]-a[0],y=b[1]-a[1],u=p[0]-a[0],v=p[1]-a[1],t=clamp((x*u+y*v)/(x*x+y*y||1))
 return Math.hypot(u-x*t,v-y*t)
}
function separation(a,b,c,d){
 if(properCross(a,b,c,d))return 0
 return Math.min(lineDistance(a,c,d),lineDistance(b,c,d),lineDistance(c,a,b),lineDistance(d,a,b))
}
function segmentGap(a,b,poly){
 let gap=Infinity
 for(let i=0,j=poly.length-1;i<poly.length;j=i++)gap=Math.min(gap,separation(a,b,poly[j],poly[i]))
 return gap
}
function box(poly){
 let x=Infinity,y=Infinity,u=-Infinity,v=-Infinity
 for(const [a,b] of poly){x=Math.min(x,a);u=Math.max(u,a);y=Math.min(y,b);v=Math.max(v,b)}
 return [x,y,u,v]
}
class SpatialHash {
 constructor(){this.cells=new Map()}
 walk(poly,r,fn){
  const [x,y,u,v]=box(poly)
  for(let a=Math.floor((x-r)/25);a<=Math.floor((u+r)/25);a++)
   for(let b=Math.floor((y-r)/25);b<=Math.floor((v+r)/25);b++)fn(a+1024*b)
 }
 insert(record){this.walk(record.polygon,0,k=>{
  if(!this.cells.has(k))this.cells.set(k,[])
  this.cells.get(k).push(record)
 })}
 query(poly,r=0){
  const set=new Set()
  this.walk(poly,r,k=>{for(const rec of this.cells.get(k)||[])set.add(rec)})
  return [...set]
 }
}
// SAT for the oriented rectangles and convex road capsules. Shared boundaries have zero area.
function overlaps(p,q){
 for(const poly of [p,q])for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],n=unit([b[1]-a[1],a[0]-b[0]])
  if(!n[0]&&!n[1])continue
  let lo=Infinity,hi=-Infinity,low=Infinity,high=-Infinity
  for(const v of p){const d=dot(v,n);lo=Math.min(lo,d);hi=Math.max(hi,d)}
  for(const v of q){const d=dot(v,n);low=Math.min(low,d);high=Math.max(high,d)}
  if(hi<=low+EPS||high<=lo+EPS)return false
 }
 return true
}
function intersectPolygon(subject,clip){
 let out=subject
 const sign=Math.sign(signed(clip))
 for(const [a,b] of edges(clip)){
  const input=out;out=[]
  for(const [p,q] of edges(input)){
   const r=sign*cross(a,b,p),s=sign*cross(a,b,q)
   if(r>=0)out.push(p)
   if((r>=0)!==(s>=0))out.push(mix(p,q,r/(r-s)))
  }
 }
 return out
}
function diskPoly(p,r,n=16){
 return Array.from({length:n},(_,j)=>plus(p,[Math.cos(tau*j/n),Math.sin(tau*j/n)],r/Math.cos(Math.PI/n)))
}
function capsule(a,b,r){return hull([...diskPoly(a,r),...diskPoly(b,r)])}
function terrainIssue(poly){
 // Boundary crossing and containment are both tested, even for a concave coast or lake.
 if(poly.some(v=>polyDist(v,shoreLine)>-.35)||edges(poly).some(([a,b])=>segmentGap(a,b,shoreLine)<.35))
  return {reason:'Lô đất lấn ra biển hoặc quá sát mép bờ',outside:shoreLine}
 for(const [q,reason] of [[lake,'Mặt nước trong khu bảo tồn'],[reserve,'Khu bảo tồn trung tâm'],[apron,'Sân và bến thương cảng']]){
  if(polyDist(poly[0],q)<=0||polyDist(q[0],poly)<=0||edges(poly).some(([a,b])=>segmentGap(a,b,q)<.2))
   return {reason,polygon:q}
 }
 for(const [x,y,r] of rocks)if(polyDist([x,y],poly)<r+.3)return {reason:'Địa hình có mỏm đá',polygon:diskPoly([x,y],r,32)}
}
const prototypeId={S:'S01',M:'M02',L:'L01'}
const modelKey=code=>prototypeId[code]||code
function architecture(code,i){
 const m=models[modelKey(code)]
 const p={directionIndex:i,center:[0,0]}
 const parts=m.local.parts.map(t=>({...t,polygon:t.polygon.map(q=>localToWorld(p,q))}))
 const footprint=parts.filter(o=>o.kind==='wall').map(o=>o.polygon)
 const image=m.modelId+'_'+String(i).padStart(2,'0')+'.webp'
 return {...m,directionIndex:i,rotationDegrees:22.5*i,parts,footprint,
  depthSort:Math.max(...footprint.flat().map(q=>project(q)[1]))*.38,
  sprite:'assets/houses/map/'+image,hd:'assets/houses/'+m.size+'/'+image,
  night:'assets/lighting/'+image,nightMap:'assets/lighting/map/'+image}
}
const geometryCache=new Map()
function viewFor(code,i){
 const key=modelKey(code)+'/'+step(i)
 if(!geometryCache.has(key))geometryCache.set(key,architecture(code,step(i)))
 if(geometryCache.size>256)geometryCache.delete(geometryCache.keys().next().value)
 return geometryCache.get(key)
}
function template(code,id=1){
 const size=code[0],m=models[modelKey(code)].local,[w,d]=sizes[size]
 const rng=randGen(36841+id*319)
 const offset=plus(m.offset,[(rng()-.5)*1.36,(rng()-.5)*.62])
 const [x,y,u,v]=m.envelope
 offset[0]=clamp(offset[0],-w/2+.61-x,w/2-.61-u)
 offset[1]=clamp(offset[1],-d/2+.61-y,d/2-.61-v)
 const door=plus(offset,m.entrance),steps=plus(offset,m.landing)
 const gate=[door[0],d/2]
 const sign=id%2?1:-1
 const mailbox=[gate[0]+1.67*sign,d/2-.56]
 const wall=[gate[0]-1.98*sign,d/2-.42]
 const pool=m.pool?movePoly(rectPoly(...m.pool),modelKey(code)==='L01'?[0,0]:offset):null
 const obstructions=m.parts.map(o=>movePoly(o.polygon,offset))
 if(pool)obstructions.push(pool)
 const props=[],fences=[]
 function available(p,r){
  return Math.abs(p[0])+r<w/2&&Math.abs(p[1])+r<d/2&&
   lineDistance(p,steps,gate)>r+1.1&&dist(mailbox,p)>r+.6&&dist(wall,p)>r+.8&&
   !obstructions.some(q=>polyDist(p,q)<r)&&!props.some(o=>dist(o.p,p)<r+o.r)
 }
 if(id%4!==0)for(const side of [-1,1]){
  const a=gate[0]+side*1.25,b=clamp(a+side*(2.6+rng()*7),-w/2+.7,w/2-.7)
  if(Math.abs(a-b)>1)fences.push([[a,d/2-.35],[b,d/2-.35]])
 }
 const types=['cypress','lime','elm','jacaranda','pine']
 let trees={S:1,M:2,L:4}[size]
 for(let j=0;j<180;j++){
  const p=[w*(rng()-.5),d*(rng()-.5)]
  const kind=types[Math.floor(rng()*types.length)],k=.52+rng()*.36
  const radius=kind==='cypress'?1.05:2.1*k
  if(trees&&p[1]<d*.34&&available(p,radius)){props.push({kind,p,k,r:radius});trees--}
 }
 for(let j=0;j<160&&props.length<Math.ceil(w*d/24);j++){
  const p=[w*(rng()-.5),d*(rng()-.5)]
  if(available(p,.55)&&p[1]<d/2-1.05)props.push({kind:rng()<.4?'saltbush':4+Math.floor(rng()*4),p,k:.43+rng()*.52,r:.55})
 }
 return {offset,door,steps,gate,mailbox,wall,walk:[steps,gate],pool,props,fences}
}
const templates=new Map()
function proposal(code,center,directionIndex,id,ownerId='visitor'){
 const size=code[0],key=modelKey(code)+'-'+id
 if(!templates.has(key))templates.set(key,template(code,id))
 const yard=templates.get(key)
 if(templates.size>300)templates.delete(templates.keys().next().value)
 const [width,depth]=sizes[size],parcelId='p'+id
 const parcel={parcelId,ownerId,size,center:[...center],directionIndex:step(directionIndex),width,depth,status:'draft',createdAt:null}
 const world=p=>localToWorld(parcel,p)
 parcel.polygon=rectPoly(0,0,width,depth).map(world)
 parcel.accessPoint=world(yard.gate)
 const residence={residenceId:'r'+id,parcelId,modelId:modelKey(code),localDirectionIndex:0,localOffset:yard.offset,
  entrance:yard.door,mailbox:yard.mailbox,wallId:'w'+id,constructionStatus:'preview',yard}
 return {parcel,residence}
}
function lockParcel(p){
 for(const q of p.polygon)Object.freeze(q)
 Object.freeze(p.polygon);Object.freeze(p.center);Object.freeze(p.accessPoint)
 return Object.freeze(p)
}
const viewOf=({parcel:p,residence:r})=>viewFor(r.modelId,p.directionIndex+r.localDirectionIndex)
const houseCenter=({parcel:p,residence:r})=>localToWorld(p,r.localOffset)
function indexLand(entries,index=new SpatialHash()){
 for(const e of entries){
  const p=e.parcel
  index.insert({polygon:p.polygon,reason:'Đất đã có chủ',parcel:p})
  if(e.residence.constructionStatus!=='removed'){
   const h=houseCenter(e)
   for(const part of viewOf(e).parts)index.insert({polygon:movePoly(part.polygon,h),reason:'Công trình hiện hữu',building:true})
  }
  for(const segment of e.road.segments)for(const [a,b] of links(segment.path))
   index.insert({reason:segment.kind==='access'?'Lối vào nhà đã được bảo vệ':'Đường và hành lang giao thông',polygon:capsule(a,b,segment.radius),segment})
 }
 return index
}
function conflicts(p,index){
 const hits=[]
 for(const rec of index.query(p.polygon)){
  if(overlaps(p.polygon,rec.polygon))hits.push(rec)
 }
 const issue=terrainIssue(p.polygon)
 if(issue)hits.unshift(issue)
 return hits
}
