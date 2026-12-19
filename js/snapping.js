// Translate only. The compass owns rotation. One latch per gesture.
class Magnet{
 constructor(){this.clear()}
 clear(){this.latch=null}
 apply(e,state,enabled=true){
  const p=e.parcel,raw=p.center,choices=[],normal=basis(p.directionIndex)
  const key=p.size+':'+p.directionIndex
  const add=(shift,type,guide,priority,limit=2,axis=null)=>{
   const size=dist(shift,[0,0])
   if(size>limit+EPS)return
   choices.push({shift,type,guide,priority,size,axis,key,at:plus(raw,shift)})
  }
  if(!enabled){this.clear();return {center:raw}}
  if(this.latch?.key===key){
   const latch=this.latch
   let shift=minus(latch.at,raw)
   if(latch.axis)shift=plus([0,0],latch.axis,dot(shift,latch.axis))
   if(Math.hypot(...shift)<3){
    if(!latch.axis)return {...latch,center:latch.at}
    add(shift,latch.type,latch.guide,3,3,latch.axis)
   }
  }
  for(const item of state.index.query(p.polygon,5)){
   if(!item.parcel)continue
   const other=item.parcel
   for(const a of p.polygon)for(const b of other.polygon)
    add(minus(b,a),'Góc đất',[b,b],7,1.5)
   const pe=edges(p.polygon)
   for(const [c,d] of edges(other.polygon)){
    const tangent=unit(minus(d,c)),axis=[-tangent[1],tangent[0]]
    for(const [a,b] of pe){
     if(Math.abs(dot(unit(minus(b,a)),axis))>1e-7)continue
     const gap=dot(minus(c,a),axis)
     if(Math.abs(gap)>2)continue
     const lo=Math.min(dot(minus(a,c),tangent),dot(minus(b,c),tangent))
     const hi=lo+dist(a,b)
     const contact=Math.min(hi,dist(c,d))-Math.max(lo,0)
     const shift=plus([0,0],axis,gap)
     if(contact>.01){
      const guide=[plus(c,tangent,Math.max(0,lo)),plus(c,tangent,Math.min(hi,dist(c,d)))]
      add(shift,'Cạnh chung',guide,4,2,axis)
      for(const diff of [-lo,dist(c,d)-hi,dot(minus(other.center,p.center),tangent)]){
       if(Math.abs(diff)<=1.5)add(plus(shift,tangent,diff),'Ghép cạnh',guide,6,2.5)
      }
     }else add(shift,'Thẳng hàng',[c,d],1,2,axis)
    }
    const align=dot(minus(other.center,raw),axis)
    add(plus([0,0],axis,align),'Thẳng trục',[other.center,plus(raw,axis,align)],1,2,axis)
   }
  }
  const near=nearbyRoad(p.accessPoint,state.network)
  if(near.edge&&dot(unit(minus(near.q,p.accessPoint)),normal)>.78){
   const axis=unit(minus(near.q,p.accessPoint))
   add(plus([0,0],axis,near.d-near.edge.radius-1.15),'Gần đường',[near.edge.a,near.edge.b],2,2,axis)
  }
  const valid=choices.filter(t=>!conflicts({...p,polygon:movePoly(p.polygon,t.shift)},state.index).length)
  for(const t of valid){
   const moved=movePoly(p.polygon,t.shift)
   const guides=[]
   for(const o of state.index.query(moved,.01))if(o.parcel){
    for(const [a,b] of edges(moved))for(const [c,d] of edges(o.polygon)){
     const u=unit(minus(d,c)),v=[u[1],-u[0]]
     if(Math.abs(dot(v,minus(a,c)))>EPS||Math.abs(dot(v,minus(b,c)))>EPS)continue
     const x=dot(minus(a,c),u),y=dot(minus(b,c),u)
     const lo=Math.max(0,Math.min(x,y)),hi=Math.min(dist(c,d),Math.max(x,y))
     if(hi-lo>EPS)guides.push([plus(c,u,lo),plus(c,u,hi)])
    }
   }
   if(guides.length)t.guides=guides
   if(guides.length>1){t.priority+=7;t.type='Ghép nhiều lô'}
  }
  valid.sort((a,b)=>b.priority-a.priority||a.size-b.size)
  this.latch=valid[0]||null
  return this.latch?{...this.latch,center:this.latch.at}:{center:raw}
 }
}
