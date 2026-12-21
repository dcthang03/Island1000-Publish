import {onDeck} from '../captain.js?v=c1be6374de17cee0'

// Bounds in the original quay artwork's deck units (4 per metre). The dock
// is one image, so leave a margin inside its edges and around the equipment.
const surfaces=[[-198,-117,203,69],[-34,66,7,248],[-171,66,-144,155]]
const freight=[
 [-112,-47,97,26],[-22,24,22,29], // office and entrance
 [-198,-64,-132,-17],[-197,-1,-136,30],[-138,33,-115,57],[-94,32,-60,56],
 [-49,34,-30,49],[-94,60,-90,64],[30,35,47,53],[58,31,81,53],[84,60,90,66],
 [197,-73,203,-67],[199,64,203,69],[-171,151,-168,155],[-32,246,-28,248],
 [99,-19,120,0],[101,-76,107,-69],[121,-82,189,-19],[116,10,151,39],
 [155,0,206,63],[-170,72,-142,103],[-172,118,-148,142],
 [-33,79,-5,99],[-35,111,-2,141],[-29,146,-7,167],[-27,180,-4,205],[-37,225,-15,245]
]

const width=1536,step=.5,radius=.35
const axis=x=>Math.floor(x/step+width/2)
const key=([x,y])=>axis(y)*width+axis(x)
const center=k=>[(k%width-width/2+.5)*step,(Math.floor(k/width)-width/2+.5)*step]
const neighbors=[1,-1,width,-width,width+1,width-1,1-width,-width-1]

function buildWalkableMask(){
 // Rasterize once on the first target, in ground coordinates. Only the one
 // byte per cell mask survives. Partial edge cells are never walkable.
 const canvas=board(width,width),ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.translate(width/2,width/2)
 ctx.scale(1/step,1/step)
 ctx.lineWidth=2*radius
 ctx.lineJoin='round'
 function polygon(points){
  ctx.beginPath()
  for(const p of points)ctx.lineTo(...p)
  ctx.closePath()
  ctx.fill()
 }
 function box([a,b,x,y]){
  const [l,t]=onDeck([a,b])
  ctx.beginPath()
  ctx.rect(l,t,(x-a)/4,(y-b)/4)
  ctx.fill()
 }
 function block([x,y],r){
  ctx.beginPath()
  ctx.arc(x,y,r+radius,0,tau)
  ctx.fill()
 }
 polygon(shoreLine)
 ctx.globalCompositeOperation='destination-out'
 ctx.stroke()
 ctx.globalCompositeOperation='source-over'
 for(const surface of surfaces)box(surface)
 ctx.globalCompositeOperation='destination-out'
 polygon(lake);ctx.stroke()
 for(const area of freight){box(area);ctx.stroke()}
 for(const rock of rocks)block(rock,rock[2])
 for(const {x,y,k} of wilderness.stones)block([x/4,y/4],k*.18)
 for(const e of entries){polygon(e.parcel.polygon);ctx.stroke()}
 // Use only standing trees, excluding the ones cleared for homes and roads.
 for(const item of renderer.slots[0].items){
  if(item.flora===undefined||item.art===plant('shade')||item.fall)continue
  block(invert([item.x+item.w*item.art.ax/item.art.w,item.z]),.45)
 }
 const data=ctx.getImageData(0,0,width,width).data
 const cells=new Uint8Array(width*width)
 for(let i=0;i<cells.length;i++)cells[i]=data[4*i+3]===255
 canvas.width=canvas.height=1
 return cells
}

// Supercover traversal. Check both adjacent cells on an exact corner hit.
function clear(cells,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],sx=Math.sign(dx),sy=Math.sign(dy)
 let x=axis(a[0]),y=axis(a[1])
 const endX=axis(b[0]),endY=axis(b[1])
 const edge=(v,s)=>(v-width/2+(s>0?1:0))*step
 let tx=sx?(edge(x,sx)-a[0])/dx:Infinity
 let ty=sy?(edge(y,sy)-a[1])/dy:Infinity
 while(x!==endX||y!==endY){
  const crossX=x!==endX&&(y===endY||tx<=ty+1e-10)
  const crossY=y!==endY&&(x===endX||ty<=tx+1e-10)
  const i=y*width+x
  if(crossX&&!cells[i+sx]||crossY&&!cells[i+sy*width])return false
  if(crossX){x+=sx;tx+=step/Math.abs(dx)}
  if(crossY){y+=sy;ty+=step/Math.abs(dy)}
  if(!cells[y*width+x])return false
 }
 return true
}

function simplify(cells,visited,start,end,from,to){
 const points=[to]
 for(let i=end;i!==start;i=visited.get(i).parent)points.push(center(i))
 points.push(center(start))
 const path=[]
 let a=from
 for(let i=points.length-1;i>=0;){
  let j=i
  while(j>0&&clear(cells,a,points[j-1]))j--
  if(!clear(cells,a,points[j]))return null
  a=points[j]
  path.push(a)
  i=j-1
 }
 return path
}

export class NavigationController{
 stale(){return this.cells&&this.layout!==entries}
 reset(){this.cells=this.layout=null}
 // Check just one preview segment against the existing mask, without a search.
 direct(from,to){return !!this.cells&&!this.stale()&&clear(this.cells,from,to)}
 walkable(point){
  if(!point.every(v=>Number.isFinite(v)&&Math.abs(v)<width*step/2))return false
  if(!this.cells||this.stale()){
   this.cells=buildWalkableMask()
   this.layout=entries
  }
  return !!this.cells[key(point)]
 }
 route(from,to){
  if(!this.walkable(from)||!this.walkable(to))return null
  const {cells}=this,start=key(from),end=key(to)
  if(clear(cells,from,to))return [to]
  // Reuse the island road search's min-heap. Search only on a new order.
  const heap=new RoadHeap(),visited=new Map([[start,{g:0}]])
  const gx=end%width,gy=Math.floor(end/width)
  heap.push(start,0,0)
  while(heap.items.length&&visited.size<60000){
   const {i,g}=heap.pop()
   if(i===end)return simplify(cells,visited,start,end,from,to)
   if(g!==visited.get(i).g)continue
   for(const delta of neighbors){
    const n=i+delta
    if(!cells[n])continue
    const diagonal=Math.abs(delta)%width!==0&&Math.abs(delta)!==1
    if(diagonal){
     const row=Math.sign(delta)*width
     if(!cells[i+row]||!cells[n-row])continue
    }
    const cost=g+(diagonal?Math.SQRT2:1)
    if(cost>=(visited.get(n)?.g??Infinity))continue
    const dx=Math.abs(gx-n%width),dy=Math.abs(gy-Math.floor(n/width))
    const h=Math.max(dx,dy)+(Math.SQRT2-1)*Math.min(dx,dy)
    visited.set(n,{g:cost,parent:i})
    heap.push(n,cost+h,cost)
   }
  }
  return null
 }
}
