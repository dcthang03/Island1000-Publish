const distance2D = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const lerp2D = (a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const length2D = path=>path.reduce((sum,p,i)=>i?sum+distance2D(path[i-1],p):0,0)
function projectionOn(p,a,b) {
 const x=b[0]-a[0],y=b[1]-a[1]
 const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)))
 return lerp2D(a,b,t)
}

// A* từ lối riêng tới một tập điểm trên mạng đã có. Các cạnh hướng ra xa cảng.
class RoadHeap {
 items=[]
 push(i,f,g){
  const a=this.items
  let k=a.length
  while(k>0 && a[(k-1)>>1].f>f){a[k]=a[(k-1)>>1];k=(k-1)>>1}
  a[k]={i,f,g}
 }
 pop(){
  const a=this.items,head=a[0],last=a.pop()
  if(a.length){
   let k=0
   while(k*2+1<a.length){
    let j=k*2+1
    if(j+1<a.length && a[j+1].f<a[j].f)j++
    if(a[j].f>=last.f)break
    a[k]=a[j];k=j
   }
   a[k]=last
  }
  return head
 }
}

// Loại điểm nhìn thẳng được nhưng không bỏ qua chi phí của rừng và đồi.
// Rút gọn Douglas-Peucker có ràng buộc, bo các góc bằng Bézier bậc ba.
function soften(route,nav) {
 if(route.length<3)return route
 const sight=[route[0]]
 let a=0
 while(a<route.length-1){
  let sum=0,last=a+1
  for(let b=a+1;b<route.length && b<=a+22;b++){
   sum+=nav.line(route[b-1],route[b],true)
   if(nav.line(route[a],route[b],true)<=sum*1.08)last=b
  }
  sight.push(route[last])
  a=last
 }
 function reduce(i,j) {
  if(j<=i+1)return [sight[i]]
  let max=-1,w=0
  for(let k=i+1;k<j;k++){
   const d=distance2D(sight[k],projectionOn(sight[k],sight[i],sight[j]))
   if(d>max){w=k;max=d}
  }
  if(max<1.75 && isFinite(nav.line(sight[i],sight[j])))return [sight[i]]
  return reduce(i,w).concat(reduce(w,j))
 }
 const points=reduce(0,sight.length-1).concat([sight.at(-1)])
 const path=[points[0]]
 for(let i=1;i<points.length-1;i++){
  const p=points[i],prev=points[i-1],next=points[i+1]
  let made=false
  for(const scale of [1,.63,.33,.15]){
   const before=lerp2D(p,prev,scale*Math.min(.48,15.25/distance2D(p,prev)))
   const after=lerp2D(p,next,scale*Math.min(.48,15.25/distance2D(p,next)))
   const u=lerp2D(before,p,.67),v=lerp2D(after,p,.67)
   const bend=[before]
   for(let k=1;k<=10;k++){
    const t=k/10,z=1-t
    bend.push([0,1].map(d=>before[d]*z**3+3*u[d]*t*z*z+3*v[d]*t*t*z+after[d]*t**3))
   }
   if(bend.every((p,j)=>!j||isFinite(nav.line(bend[j-1],p)))){
    path.push(...bend);made=true;break
   }
  }
  if(!made)path.push(p)
 }
 path.push(points.at(-1))
 if(path.every((p,i)=>!i||isFinite(nav.line(path[i-1],p))))return path
 if(points.every((p,i)=>!i||isFinite(nav.line(points[i-1],p))))return points
 return route
}

