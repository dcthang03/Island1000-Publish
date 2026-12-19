const tau=2*Math.PI,rad=Math.PI/180
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const unit=([x,y])=>{const d=Math.hypot(x,y)||1;return [x/d,y/d]}
const plus=([a,b],[x,y],k=1)=>[a+k*x,b+k*y]
const minus=(a,b)=>plus(a,b,-1)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]
const movePoly=(poly,p)=>poly.map(x=>plus(x,p))
const mix=(a,b,t)=>plus(a,minus(b,a),t)
const project=([x,y,z=0])=>[x-y,(x+y-2*z)*.53]
const invert=([x,y])=>[(x+y/.53)/2,(y/.53-x)/2]
const rectPoly=(x,y,w,d)=>[[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]]
const angle=v=>(Math.atan2(v[0],v[1])/rad+360)%360
const delta=(a,b)=>Math.abs((a-b+540)%360-180)
const randGen=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function onLine(p,a,b){
 const v=minus(b,a)
 return plus(a,v,clamp(dot(v,minus(p,a))/(dot(v,v)||1)))
}
function polyDist([x,y],poly) {
 let inside=false,min=Infinity
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [u,v]=poly[i],[a,b]=poly[j],dx=a-u,dy=b-v
  if((v>y)!==(b>y)&&x<u+dx*(y-v)/dy)inside=!inside
  const t=clamp(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1))
  min=Math.min(min,(x-u-dx*t)**2+(y-v-dy*t)**2)
 }
 return (inside?-1:1)*Math.sqrt(min)
}
function scatter(path,step=1){
 const result=[path[0]]
 for(let i=1;i<path.length;i++){
  const n=Math.ceil(dist(path[i-1],path[i])/step)
  for(let j=1;j<=n;j++)result.push(mix(path[i-1],path[i],j/n))
 }
 return result
}
function spline(knots,pitch=.75){
 const result=[]
 for(let i=0;i<knots.length-1;i++){
  const a=knots[i-1]||knots[i],b=knots[i],c=knots[i+1],d=knots[i+2]||c
  const n=Math.ceil(dist(b,c)/pitch)
  for(let j=0;j<n;j++){
   const t=j/n
   result.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)))
  }
 }
 return result.concat([knots.at(-1)])
}
function hull(points){
 const q=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 function half(seq){
  const out=[]
  for(const c of seq){
   while(out.length>1){
    const b=out.at(-1),a=out.at(-2)
    if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))break
    out.pop()
   }
   out.push(c)
  }
  return out.slice(0,-1)
 }
 return half(q).concat(half(q.reverse()))
}
