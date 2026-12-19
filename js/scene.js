// PixiJS world, one original island unit = 0.25 m. Only water and temporary guides use the top canvas.
const renderer=new VillageRenderer()
const guide=$('#guide'),g=guide.getContext('2d')
const camera={pos:[-321,-21],scale:4}
const harborFiles=['quay','quay-lights','ship-in'].map(f=>'assets/models/harbor/'+f+'.webp')
const sharedArt=[atlas,shore,land,...harborFiles]
let c,shoreKit,portArt,runTime=0,underway=false,phase=0
let baseItems,treeItems,rendered=false,drawn=0,rev=0,committed=0,framePending=false
let previewTrees=new Set()
const sceneCache=new Map()
const visibleAt=()=>true
const nearLand=()=>true
function disk(x,y,r,color,ry=r){c.beginPath();c.ellipse(x,y,r,ry,0,0,tau);c.fillStyle=color;c.fill()}
function poly(color,...pts){c.beginPath();for(const [x,y] of pts)c.lineTo(x-y,(x+y)*.53);c.closePath();c.fillStyle=color;c.fill()}
function planting(name,x,y,k){c.save();c.scale(4,4);sprite2d(c,resource(name),[x/4,y/4],k);c.restore()}
function imageAt(img,x,y,w,h,light=0){
 return {art:{source:img},x,y,w,h,z:y+h,light}
}
function landscape(){
 const canvas=board(4096,2268)
 c=canvas.getContext('2d')
 c.scale(canvas.width/5600,canvas.height/3100);c.translate(2800,1650)
 c.drawImage(textures.ready(land),-2800,-1650,5600,3100)
 shoreKit=textures.ready(shore)
 portArt=harborFiles.map(x=>textures.ready(x))
 wildFloor()
 baseItems=[imageAt(canvas,-700,-412.5,1400,775)]
 treeItems=wilderness.plants.map(o=>{
  const p=[o.x/4,o.y/4],item=packet(plant(o.type),p,o.k)
  item.flora=o.index
  const shadow=packet(plant('shade'),plus(p,[.48,-.18],o.k),o.k*item.art.w*.115)
  shadow.flora=o.index
  return {p,item,shadow,id:o.index}
 })
 textures.bind('island',sharedArt.slice(0,2).concat(harborFiles))
}
function treeAlpha(item){
 if(previewTrees.has(item.flora))return .17
 const start=item.fall
 return start?Math.max(.001,1-(Date.now()-start)/2880):1
}
function treesIn(e){
 const out=new Set(),p=e.parcel
 for(const t of treeItems){
  if(polyDist(t.p,p.polygon)<0){out.add(t.id);continue}
  if(e.road)for(const seg of e.road.segments){
   if(seg.kind==='private')continue
   if(links(seg.path).some(([a,b])=>lineDistance(t.p,a,b)<seg.width/2+.18)){out.add(t.id);break}
  }
 }
 return out
}
function gardenSurface(e,units){
 const p=e.parcel,[x,y]=project(p.center)
 const span=p.width+p.depth+12
 const canvas=board(span*units,span*.58*units),ctx=canvas.getContext('2d')
 ctx.translate(canvas.width/2,canvas.height/2);ctx.scale(units,units);ctx.translate(-x,-y)
 gardenLayer(ctx,e,true)
 return {...imageAt(canvas,x-canvas.width/units/2,y-canvas.height/units/2,canvas.width/units,canvas.height/units),yardFor:e}
}
function createSite(e){
 const p=e.parcel,m=viewOf(e),pos=houseCenter(e),things=[],ground=[]
 const slab=gardenSurface(e,8)
 addPlants(ground,things,plantList(e))
 const lanes=[]
 for(const seg of e.road.segments){
  if(seg.kind==='private')continue
  const points=scatter(seg.path,.65)
  if(points.length<2)continue
  lanes.push({mesh:ribbon(points,seg.width,wildSeed+Number(p.parcelId.slice(1)),seg.kind!=='access')})
  for(const pt of [points[0],points.at(-1)])lanes.push(packet(roundEnd,pt,seg.width*.24))
 }
 return {m,pos,things,ground,slab,lanes,cleared:treesIn(e)}
}
function dropSite(site){
 cacheSource.get(site.slab.art.source)?.destroy(true)
 if(site.closeup)cacheSource.get(site.closeup.art.source)?.destroy(true)
 for(const t of site.lanes)t.mesh?.geometry.destroy()
}
function compose(){
 const base=[...baseItems],ground=[],things=[],cleared=new Map()
 const power=hours[time][2]
 for(const e of entries){
  const {parcel:p,residence:r}=e
  const site=sceneCache.get(e)
  for(const tree of site.cleared)cleared.set(tree,r.constructionStatus==='building'?r.startedAt:0)
  if(r.constructionStatus==='building')continue
  base.push(...site.lanes)
  if(r.constructionStatus==='removed')continue
  const {m,pos}=site,hd=e===visiting
  if(hd)site.closeup??=gardenSurface(e,32)
  ground.push(hd?site.closeup:site.slab,...site.ground)
  things.push(...site.things)
  const order=m.depthSort
  const image=textures.ready(hd?m.hd:m.sprite)
  if(image)things.push({...packet(buildSprite(m,image),pos,1,order),house:e,stableKey:e})
  if(power){
   const lamps=textures.ready(hd?m.night:m.nightMap)
   if(lamps)things.push({...packet(buildSprite(m,lamps),pos,1,order+.001,power),house:e,stableKey:site})
   things.push({...packet(plant('glow'),localToWorld(p,r.yard.steps),.95,order+.04,power*.8),stableKey:r})
  }
 }
 for(const t of treeItems){
  if(cleared.get(t.id)===0)continue
  t.item.fall=t.shadow.fall=cleared.get(t.id)
  ground.push(t.shadow);things.push(t.item)
 }
 const q=quayBox
 things.push({...imageAt(portArt[0],q.x/4,q.y/4,q.width/4,q.height/4),stableKey:portArt[0]})
 if(power)things.push({...imageAt(portArt[1],q.x/4,q.y/4,q.width/4,q.height/4,power),stableKey:portArt[1]})
 things.sort((a,b)=>a.z-b.z)
 return base.concat(ground,things)
}
function panels(){
 const w=innerWidth,h=innerHeight,scale=camera.scale
 return [{x:0,y:0,w,h,ox:w/2-camera.pos[0]*scale,oy:h/2-camera.pos[1]*scale,scale}]
}
function screen(pos){
 const [u,v]=project(pos),{ox,oy,scale}=panels()[0]
 return [ox+u*scale,oy+v*scale]
}
function worldAt([x,y]){
 const {ox,oy,scale}=panels()[0]
 return invert([(x-ox)/scale,(y-oy)/scale])
}
function villageView(){
 const phone=innerWidth<=780
 if(!isDemo&&entries.length){
  const last=entries.at(-1)
  camera.pos=project(last.parcel.center)
  camera.scale=phone?Math.min(innerWidth/145,innerHeight/208):Math.min(innerWidth/300,(innerHeight-90)/219)
  invalidate();return
 }
 camera.pos=phone?[-324,-22]:[-319,-16]
 camera.scale=phone?Math.min(innerWidth/200,innerHeight/281):Math.min(innerWidth/375,(innerHeight-90)/275)
 invalidate()
}
function fullView(){
 camera.pos=[0,-22]
 camera.scale=Math.min((innerWidth-10)/1295,(innerHeight-110)/672.5)
 invalidate()
}
function zoomBy(f,pt=[innerWidth/2,innerHeight/2]){
 const before=project(worldAt(pt))
 camera.scale=clamp(camera.scale*f,Math.min(innerWidth/1390,innerHeight/775),44)
 camera.pos=plus(camera.pos,minus(before,project(worldAt(pt))))
 invalidate()
}
function resizeScene(){
 guide.width=innerWidth*pixelScale;guide.height=innerHeight*pixelScale
 renderer.resize();invalidate()
}
function invalidate(){
 if(!framePending){framePending=true;requestAnimationFrame(draw)}
}
function limitCamera([x,y]){return [clamp(x,-570,575),clamp(y,-340,305)]}
function draw(){
 framePending=false
 if(!rendered)return
 camera.pos=limitCamera(camera.pos)
 renderer.draw(panels())
 overlay(performance.now());drawn++
}
let detailVersion=0
async function showDetail(e,hd){
 const v=++detailVersion
 if(rev!==committed)return update()
 const m=viewOf(e),lights=hours[time][2]
 if(hd){
  const paths=lights?[m.hd,m.night]:[m.hd]
  await textures.reserve('detail',paths)
  if(v!==detailVersion||visiting!==e)return
 }
 const site=sceneCache.get(e)
 if(hd)site.closeup??=gardenSurface(e,32)
 for(const slot of renderer.slots){
  for(const [idx,item] of slot.items.entries()){
   if(item.yardFor===e){
    const next=slot.items[idx]=hd?site.closeup:site.slab
    if(renderer.gpu){
     const node=slot.group.children[idx]
     node.texture=tex(next.art);node.position.set(next.x,next.y)
     node.width=next.w;node.height=next.h
    }
    continue
   }
   if(item.house!==e)continue
   const image=textures.ready(item.light?(hd?m.night:m.nightMap):(hd?m.hd:m.sprite))
   if(!image)return update()
   item.art=buildSprite(m,image)
   if(renderer.gpu){
    const node=slot.group.children[idx]
    node.texture=tex(item.art);node.width=item.w;node.height=item.h
   }
  }
 }
 draw()
 if(!hd){textures.bind('detail',[]);releaseGarden(site)}
}
function releaseGarden(site){
 if(!site?.closeup)return
 cacheSource.get(site.closeup.art.source)?.destroy(true)
 site.closeup=null
}
async function refresh(incremental=false){
 const canPatch=incremental&&rendered&&committed===rev
 const token=++rev
 ++detailVersion
 const assets=[]
 for(const e of entries){
  const m=viewOf(e)
  if(e.residence.constructionStatus==='removed')continue
  assets.push(m.sprite)
  if(hours[time][2])assets.push(m.nightMap)
 }
 const scope='scene'+token
 const hd=visiting?viewOf(visiting):null
 const extra=hd?(hours[time][2]?[hd.hd,hd.night]:[hd.hd]):[]
 try{await Promise.all([textures.reserve(scope,assets),textures.reserve('detail',extra)])}catch(ex){textures.bind(scope,[]);throw ex}
 if(token!==rev){textures.bind(scope,[]);return}
 for(const e of entries)if(!sceneCache.has(e))sceneCache.set(e,createSite(e))
 if(canPatch)renderer.patchSites()
 else renderer.rebuild(panels())
 for(const [e,site] of sceneCache)if(e!==visiting)releaseGarden(site)
 const retained=new Set(entries)
 for(const [e,site] of sceneCache)if(!retained.has(e)){dropSite(site);sceneCache.delete(e)}
 if(committed)textures.bind('scene'+committed,[])
 committed=token;rendered=true;draw();stageReady()
}
function update(){return refresh().catch(fail)}
function water(ms){
 const {ox,oy,scale}=panels()[0]
 g.save();g.translate(ox,oy);g.scale(scale/4,scale/4)
 const t=ms*.001
 for(let i=0;i<waterPoints.length;i+=2){
  const x=waterPoints[i],y=waterPoints[i+1]
  if(ox+x*scale/4<0||oy+y*scale/4<0||ox+x*scale/4>innerWidth||oy+y*scale/4>innerHeight)continue
  const ph=i*15.27+t*(.95+i%13*.047)+x*.018+y*.07
  const k=.5+.5*Math.sin(ph)
  g.globalAlpha=k*k*k*(time==='moon'?.13:.45);g.fillStyle='#e4ffff'
  g.fillRect(x+Math.sin(ph*.76)*3,y+Math.cos(ph*.6)*1.45,2+i%9*.45+k*3,1)
 }
 g.globalAlpha=1
 phase=({sun:0,dusk:1,moon:2,dawn:3})[time];c=g
 reflections(ms)
 if(time==='moon')g.filter='brightness(.56)'
 drawShip(ms)
 g.restore()
}
function overlay(ms){
 g.setTransform(pixelScale,0,0,pixelScale,0,0)
 g.clearRect(0,0,innerWidth,innerHeight)
 water(ms)
 const {ox,oy,scale}=panels()[0]
 if(shared)harbour.paint()
 g.save();g.translate(ox,oy);g.scale(scale,scale)
 if(selected&&!completed(selected))paint(g,selected.parcel.polygon,'#ffe8a215','#ffefbc',1.5/scale)
 for(const e of entries)if(e.residence.constructionStatus==='building')paintWork(g,e,scale)
 if(draft)paintDraft(g,draft,scale)
 g.restore()
 if(draft)measurements(g,draft)
 positionBubbles()
}
let lastFx=0
function animate(ms){
 if(rendered&&ms-lastFx>42&&!document.hidden){
  lastFx=ms
  if(entries.some(e=>e.residence.constructionStatus==='building')){progressWork();invalidate()}
  else if(!framePending)overlay(ms)
 }
 requestAnimationFrame(animate)
}
