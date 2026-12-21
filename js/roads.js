function dirtMaterial(){
 const c=board(256,1024),ctx=c.getContext('2d'),rng=randGen(wildSeed)
 const pixels=ctx.createImageData(c.width,c.height)
 for(let y=0;y<c.height;y++){
  const wobble=Math.sin(y*.0184)*.037
  for(let x=0;x<c.width;x++){
   const i=(y*c.width+x)*4,t=(x-128)/128
   const rut=-11*Math.exp(-(((Math.abs(t+wobble)-.35)*9)**2))
   const n=(rng()-.5)*20+rut+4*Math.sin(y*.035)+2*Math.cos(y*.058+x*.06)
   pixels.data[i]=227+n
   pixels.data[i+1]=190+n
   pixels.data[i+2]=138+n
   pixels.data[i+3]=255*clamp((1-Math.abs(t)) * 5-rng()*.34)
  }
 }
 ctx.putImageData(pixels,0,0)
 for(let i=0;i<3800;i++){
  const edge=i%3===0
  const x=edge?(rng()<.5?1:-1)*(99+rng()*27)+128:rng()*240+8,y=rng()*1024
  ctx.fillStyle=edge?(rng()>.4?'#a9a7518c':'#67864861'):rng()>.42?'#fcf1ca87':'#875e4047'
  ctx.beginPath();ctx.ellipse(x,y,.35+rng()*2.2,.58+rng()*1.52,rng()*tau,0,tau);ctx.fill()
 }
 return {source:c}
}
const soil=dirtMaterial()
function ribbonEdges(points,width,seed,main){
 const random=randGen(seed)
 const edges=[]
 let variation=0
 for(const [i,p] of points.entries()){
  const delta=minus(points[i+1]||p,points[i-1]||p)
  const n=unit([-delta[1],delta[0]])
  variation=variation*.69+(random()-.5)*.064
  const half=width*(main?.57:.507)*(1+variation)
  const pair=[plus(p,n,-half),plus(p,n,half)]
  edges.push(pair)
 }
 return edges
}
function ribbon(points,width,seed,main){
 const edges=ribbonEdges(points,width,seed,main)
 const pos=[],uv=[],idx=[]
 let length=0
 for(const [i,pair] of edges.entries()){
  if(i)length+=dist(points[i-1],points[i])
  pos.push(...project(pair[0]),...project(pair[1]))
  uv.push(0,length/(4*width),1,length/(4*width))
  if(i){
   const j=i*2
   idx.push(j-2,j-1,j,j-1,j+1,j)
  }
 }
 const geometry=new PIXI.MeshGeometry({positions:new Float32Array(pos),uvs:new Float32Array(uv),indices:new Uint32Array(idx)})
 return {geometry,edges,width}
}
function clearing(){
 const c=board(256,136),ctx=c.getContext('2d'),rng=randGen(wildSeed)
 ctx.scale(1,.53)
 const g=ctx.createRadialGradient(128,128,24,128,128,128)
 g.addColorStop(0,'#e4c18f');g.addColorStop(.51,'#e3be8afd');g.addColorStop(1,'#dfbb8100')
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256)
 ctx.globalCompositeOperation='source-atop'
 for(let i=0;i<2400;i++){
  ctx.fillStyle=rng()<.55?'#ffe8b537':'#95744f30'
  ctx.fillRect(rng()*256,rng()*256,1+rng()*3,1+rng()*3)
 }
 return {source:c,w:10,h:5.3,ax:5,ay:2.65}
}
const roundEnd=clearing()
function drawRibbon(ctx,r){
 // Local-file fallback for browsers that disallow uploading file URLs to WebGL.
 const pts=r.edges.map(([a,b])=>mix(a,b,.5))
 ctx.save()
 ctx.transform(1,.53,-1,.53,0,0)
 ctx.lineCap=ctx.lineJoin='round'
 ctx.beginPath()
 for(const [i,p] of pts.entries())ctx[i?'lineTo':'moveTo'](...p)
 for(const [k,col] of [[1.09,'#cfad7688'],[.96,'#dfb881'],[.79,'#e6c495']]){
  ctx.lineWidth=k*r.width;ctx.strokeStyle=col;ctx.stroke()
 }
 const random=randGen(wildSeed)
 for(const [a,b] of r.edges)for(let j=0;j<22;j++){
  const t=random()
  const [x,y]=mix(a,b,t)
  ctx.fillStyle=Math.abs(t-.5)>.42?'#9997449c':random()<.5?'#b58c685e':'#f2e0baaa'
  ctx.fillRect(x+random()*.35,y+random()*.26,.1,.09)
 }
 ctx.restore()
}
