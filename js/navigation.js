// The graph grows out of the customs quay. Paths point from a gate to their parent edge.
const soilGrid=new Map()
const kindSpec={private:[1.65,.97],access:[1.75,1.12],branch:[3,2.04],main:[4.5,2.85]}
const gridKey=([x,y])=>Math.round(x/2)+512*(Math.round(y/2)+256)+256
const cellPoint=k=>[(k%512-256)*2,(Math.floor(k/512)-256)*2]
function costAt(k){
 if(!soilGrid.has(k)){
  const [x,y]=cellPoint(k).map(a=>a*4)
  const margin=wildClearance(x,y)/4
  const {forest,hill}=habitat(x,y)
  const cost=(hill>.48?8:forest>.68?5:forest>.55?2:forest>.41?1.18:1)+Math.max(0,(11-margin)*.13)
  soilGrid.set(k,{margin,cost})
 }
 return soilGrid.get(k)
}
function makeSegment(kind,path){
 const [width,radius]=kindSpec[kind]
 return {kind,width,radius,path:path.filter((p,i)=>!i||dist(p,path[i-1])>.00001)}
}
const leadIn=plus(harbor,[0,-1],6.5)
function networkEdges(entries){
 const out=[]
 for(const e of entries)for(const seg of e.road.segments){
  if(!['branch','main'].includes(seg.kind))continue
  for(const [a,b] of links(seg.path))out.push({a,b,width:seg.width,radius:seg.radius,id:e.parcel.parcelId})
 }
 return out
}
function nearbyRoad(p,network){
 let d=Infinity,q=leadIn,edge
 for(const e of network){
  const b=onLine(p,e.a,e.b),t=dist(p,b)
  if(t<d){q=b;d=t;edge=e}
 }
 return {d:dist(p,q),q,edge}
}
function groundClear(a,b,r,port=false){
 if(polyDist(a,shoreLine)>0||segmentGap(a,b,shoreLine)<r||polyDist(a,reserve)<=0||segmentGap(a,b,reserve)<r)return false
 if(!port&&(polyDist(a,apron)<=0||segmentGap(a,b,apron)<r))return false
 return !rocks.some(([x,y,w])=>lineDistance([x,y],a,b)<w+r)
}
function missesLand(a,b,r,parcels){
 for(const p of parcels){
  if(p.center[0]<Math.min(a[0],b[0])-27||p.center[0]>Math.max(a[0],b[0])+27||
     p.center[1]<Math.min(a[1],b[1])-27||p.center[1]>Math.max(a[1],b[1])+27)continue
  if(polyDist(a,p.polygon)<r-EPS||segmentGap(a,b,p.polygon)<r-EPS)return false
 }
 return true
}
function secure(path,r,land,port=false){
 return links(path).every(([a,b])=>groundClear(a,b,r,port)&&missesLand(a,b,r,land))
}
class Navigator{
 constructor(land,r){
  this.land=land;this.r=r;this.checked=new Map()
 }
 weight(k){
  if(this.checked.has(k))return this.checked.get(k)
  const {margin,cost}=costAt(k),p=cellPoint(k)
  let gap=margin
  for(const l of this.land){
   if(Math.abs(p[0]-l.center[0])<33&&Math.abs(p[1]-l.center[1])<33)gap=Math.min(gap,polyDist(p,l.polygon))
  }
  const w=gap>=this.r+1.43?cost+Math.max(0,6-gap)*.13:0
  this.checked.set(k,w)
  return w
 }
 line(a,b,weighted=false){
  const len=dist(a,b)
  if(!groundClear(a,b,this.r)||!missesLand(a,b,this.r,this.land))return Infinity
  if(!weighted)return len
  const n=Math.max(1,Math.ceil(len/1.75))
  let sum=0
  for(let i=0;i<n;i++)sum+=costAt(gridKey(mix(a,b,(i+.5)/n))).cost
  return len*sum/n
 }
 route(start,network){
  // Seed the open list with reachable grid points. Exact start/end connectors remain continuous.
  const targets=[]
  if(!network.length)targets.push({p:leadIn,id:'port'})
  else for(const e of network){
   const pt=onLine(start,e.a,e.b)
   targets.push({p:pt,id:e.id})
   if(dist(e.a,e.b)>4)for(const p of scatter([e.a,e.b],5))targets.push({p,id:e.id})
  }
  for(const t of targets)t.d=dist(start,t.p)
  targets.sort((a,b)=>a.d-b.d)
  const nearest=targets[0]
  if(nearest.d<16&&isFinite(this.line(start,nearest.p)))return {path:[start,nearest.p],parent:nearest.id}
  const heap=new RoadHeap(),scores=new Map(),prev=new Map()
  // Index every target in the cells whose 6 m neighbourhood contains it.
  const bins=new Map()
  const tile=(x,y)=>Math.floor(x/16)+Math.floor(y/16)*1024
  for(const t of targets){
   const [x,y]=t.p
   const lo=Math.floor((x-6)/16),hi=Math.floor((x+6)/16)
   for(let a=lo;a<=hi;a++)for(let b=Math.floor((y-6)/16);b<=Math.floor((y+6)/16);b++){
    const n=a+1024*b
    if(!bins.has(n))bins.set(n,[])
    bins.get(n).push(t)
   }
  }
  const goalBox=box(targets.map(t=>t.p))
  const heuristic=([x,y])=>Math.hypot(Math.max(goalBox[0]-x,0,x-goalBox[2]),Math.max(goalBox[1]-y,0,y-goalBox[3]))
  const first=gridKey(start)
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
   const k=first+x+y*512
   if(!this.weight(k))continue
   const p=cellPoint(k),g=this.line(start,p,true)
   if(!isFinite(g))continue
   scores.set(k,g);heap.push(k,g+heuristic(p),g)
  }
  let end,target,price=Infinity
  const jumps=[1,-1,512,-512,511,-511,513,-513]
  while(heap.items.length){
   const {i,f,g}=heap.pop()
   if(f>=price)break
   if(g!==scores.get(i))continue
   const p=cellPoint(i)
   if(heuristic(p)<6.5)for(const t of bins.get(tile(...p))||[]){
    if(Math.abs(t.p[0]-p[0])>6||Math.abs(t.p[1]-p[1])>6||g+dist(t.p,p)>=price)continue
    const cost=g+this.line(p,t.p,true)
    if(cost<price){price=cost;target=t;end=i}
   }
   for(let j=0;j<8;j++){
    const k=i+jumps[j],w=this.weight(k)
    if(!w)continue
    const score=g+(j<4?2:2*Math.SQRT2)*(w+this.weight(i))*.5
    if(score>=(scores.get(k)??Infinity))continue
    scores.set(k,score);prev.set(k,i)
    heap.push(k,score+heuristic(cellPoint(k)),score)
   }
  }
  if(!target)return null
  const points=[target.p]
  for(let k=end;k!==undefined;k=prev.get(k))points.unshift(cellPoint(k))
  points.unshift(start)
  const path=soften(points.filter((p,i)=>!i||dist(p,points[i-1])>.001),this)
  return secure(path,this.r,this.land)?{path,parent:target.id}:null
 }
}
function connect(e,state){
 const {parcel:p,residence:{yard}}=e
 const gate=p.accessPoint,forward=basis(p.directionIndex)
 const {land,network}=state
 const main=!network.length,kind=main?'main':'branch'
 const radius=kindSpec[kind][1],lead=plus(gate,forward,main?5.6:4.15)
 const segments=[makeSegment('private',yard.walk.map(q=>localToWorld(p,q)))]
 const near=nearbyRoad(gate,network)
 if(!main&&near.d<7.7&&dot(unit(minus(near.q,gate)),forward)>.27&&secure([gate,near.q],kindSpec.access[1],land)){
  segments.push(makeSegment('access',[gate,near.q]))
  return {segments,parent:near.edge.id,join:near.q}
 }
 if(!secure([gate,lead],kindSpec.access[1],land))return null
 const all=land.concat(p)
 if(!secure([lead,lead],radius,all))return null
 const router=new Navigator(all,radius)
 const route=router.route(lead,network)
 if(!route)return null
 segments.push(makeSegment('access',[gate,lead]))
 if(main){
  if(!secure([leadIn,harbor],radius,all,true))return null
  route.path.push(harbor)
 }
 if(length2D(route.path)>.001)segments.push(makeSegment(kind,route.path))
 return {segments,parent:route.parent,join:route.path.at(-1)}
}
function contextFor(entries){
 return {entries,index:indexLand(entries),land:entries.map(e=>e.parcel),network:networkEdges(entries)}
}
function evaluate(e,state){
 const hits=conflicts(e.parcel,state.index)
 const road=hits.length?null:connect(e,state)
 if(!hits.length&&!road)hits.push({reason:'Cổng bị chắn hoặc chưa tìm thấy đường ra cảng'})
 return {...e,road,hits}
}
function scoreSite(e,state){
 const p=e.parcel,g=p.accessPoint
 const nearest=nearbyRoad(g,state.network),v=unit(minus(nearest.q,g))
 const facing=dot(v,basis(p.directionIndex))
 const near=Math.min(35,...state.land.map(l=>polyDist(p.center,l.polygon)))
 const space=polyDist(plus(p.center,basis(p.directionIndex),-p.depth*.56),shoreLine)
 const length=e.road.segments.reduce((n,s)=>n+length2D(s.path),0)
 const fit=-length*.7-nearest.d*.32+facing*8+Math.min(near,22)*.1+clamp(-space/25)*1.7
 return {fit,art:p.directionIndex%4===2?.6:1}
}
function recommend(size,pos,state,id,allowed=dirs){
 const all=allowed.map(i=>{
  const e=evaluate(proposal(size,pos,i,id),state)
  return {...e,...(e.road?scoreSite(e,state):{fit:-Infinity,art:0})}
 })
 const top=Math.max(...all.map(e=>e.fit))
 const matches=all.filter(e=>e.fit>=top-.6).sort((a,b)=>b.art-a.art||b.fit-a.fit)
 const best=matches[0]
 best.reviewed=all.length
 return best
}
function confirmSite(e,state,built=false){
 // Never trust a stale preview when granting ownership.
 const check=evaluate(proposal(e.residence.modelId,e.parcel.center,e.parcel.directionIndex,Number(e.parcel.parcelId.slice(1)),e.parcel.ownerId),state)
 if(check.hits.length)throw Error(check.hits[0].reason)
 check.parcel.status='owned'
 check.parcel.createdAt=new Date().toISOString()
 lockParcel(check.parcel)
 check.residence.constructionStatus=built?'completed':'building'
 check.residence.startedAt=built?null:Date.now()
 delete check.hits
 return check
}
