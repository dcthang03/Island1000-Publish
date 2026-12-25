// PixiJS world, one original island unit = 0.25 m. Only water and temporary guides use the top canvas.
const renderer=new VillageRenderer()
let npcSystem=null
const guide=$('#guide'),g=guide.getContext('2d')
const mobileHUD=page==='index'&&document.body.dataset.device==='iphone'
// Same network, permission, chat, clock and economy features. Only the input/layout differs.
const desktopHUD=page==='index'&&(mobileHUD||matchMedia('(any-pointer: fine)').matches)
const maxCameraZoom=44
// Keep the original 400% view as the new HUD baseline at every resolution.
const baseCameraScale=4
const phi=(1+Math.sqrt(5))/2
const zoomLevels=Array.from({length:4},(_,index)=>baseCameraScale*Math.pow(phi,index))
const zoomDuration=450
const nightCamera=new NightCameraLock()
nightCamera.compact=mobileHUD
function cameraLimit(){
 // 4K needs more than 44 pixels per projected unit for the highest stop. Pan still uses the terrain bounds.
 return desktopHUD?Math.max(maxCameraZoom,cameraZoom.overview()*zoomLevels.at(-1)):maxCameraZoom
}
function gameCursor(kind='default'){
 if(!desktopHUD){
  // Trang đảo mẫu không nạp CSS dành cho HUD máy tính.
  view.style.cursor=({interact:'pointer',move:'crosshair',unavailable:'not-allowed',default:''})[kind]??kind
  return
 }
 if(view.dataset.cursor!==kind)view.dataset.cursor=kind
}
const camera={pos:[-321,-21],scale:4}
// Projected rectangle of the opaque terrain sprite, including the surrounding sea.
const terrainRect={x:-700,y:-412.5,w:1400,h:775}
let mapViewport={w:innerWidth,h:innerHeight},cameraSlide=null
// Also stamp direct source deployments, where no Pages manifest is loaded.
const harborFiles=['quay.webp?v=14051c24ac8285d6','quay-lights.webp?v=f38c9367ac362e68','ship-in.webp']
 .map(file=>'assets/models/harbor/'+file)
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
 const {x,y,w,h}=terrainRect
 c.scale(canvas.width/(4*w),canvas.height/(4*h));c.translate(-4*x,-4*y)
 c.drawImage(textures.ready(land),4*x,4*y,4*w,4*h)
 shoreKit=textures.ready(shore)
 portArt=harborFiles.map(x=>textures.ready(x))
 wildFloor()
 baseItems=[imageAt(canvas,x,y,w,h)]
 treeItems=wilderness.plants.map(o=>{
  const p=[o.x/4,o.y/4],item=packet(plant(o.type),p,o.k)
  item.flora=o.index
  const shadow=packet(plant('shade'),plus(p,[.48,-.18],o.k),o.k*item.art.w*.115)
  shadow.flora=o.index;shadow.treeShade=true
  return {p,item,shadow,id:o.index}
 })
 textures.bind('island',sharedArt.slice(0,2).concat(harborFiles))
}
function treeAlpha(item){
 if(previewTrees.has(item.flora))return .17
 const start=item.fall
 const alpha=start?Math.max(.001,1-(Date.now()-start)/2880):1
 return item.treeShade&&worldLight?alpha*(1-.55*worldLight.power):alpha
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
 const power=worldPower()>0?1:0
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
 // The square is a floor pass. Only the perimeter lamps occlude characters.
 const q=quayBox
 ground.push({...imageAt(portArt[0],q.x/4,q.y/4,q.width/4,q.height/4),stableKey:portArt[0]})
 if(power)ground.push({...imageAt(portArt[1],q.x/4,q.y/4,q.width/4,q.height/4,power),stableKey:portArt[1]})
 things.sort((a,b)=>a.z-b.z)
 const items=base.concat(ground,things)
 items.depthStart=base.length+ground.length
 return items
}
function panels(){
 const {w,h}=mapViewport,scale=camera.scale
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
// One CSS pixel of bleed on each side protects fractional device-pixel edges.
function minZoom(){
 const {w,h}=mapViewport
 return Math.max((w+2)/terrainRect.w,(h+2)/terrainRect.h)
}
function boundedCamera(pos,zoom,framing=false){
 const touch=mobileHUD&&!(typeof visiting!=='undefined'&&visiting)&&!(typeof draft!=='undefined'&&draft)
 const scale=touch?clamp(zoom,framing?minZoom():zoomLevels[nightCamera.min-1]*cameraZoom.overview(),zoomLevels[nightCamera.max-1]*cameraZoom.overview()):clamp(zoom,minZoom(),cameraLimit())
 const {x,y,w,h}=terrainRect
 const dx=Math.max(0,(w-(mapViewport.w+2)/scale)/2)
 const dy=Math.max(0,(h-(mapViewport.h+2)/scale)/2)
 const cx=x+w/2,cy=y+h/2
 return {pos:[clamp(pos[0],cx-dx,cx+dx),clamp(pos[1],cy-dy,cy+dy)],scale}
}
function stopCameraSlide(){cameraSlide=null}
// Clock phase comes from the server window; retain the last confirmed phase
// during a temporary clock fetch failure. Watch mode uses the resident too.
function configureCamera(config){
 if(!desktopHUD||JSON.stringify(config)===JSON.stringify(nightCamera.config))return
 zoomLevels.splice(0,4,...config.zoom.map(x=>x*baseCameraScale))
 nightCamera.configure(config)
 shownZoom=undefined
 invalidate()
}
function focusResident(controller,preset){
 if(!desktopHUD)return controller.focus(3)
 const locked=syncNightCamera()
 const level=nightCamera.limit(preset==='login'?nightCamera.loginLevel:nightCamera.config[preset])
 if(!locked){nightCamera.setLevel(level);return controller.focus(level)}
 nightCamera.center=null
 zoomToLevel(level)
 invalidate()
}
function syncNightCamera(){
 const v=npcSystem?.control
 const actor=desktopHUD&&v?.ready&&v.link?.online?v.actor:null
 const phase=typeof islandClock==='undefined'?null:islandClock.read()?.light?.phase
 const detail=!!((typeof visiting!=='undefined'&&visiting)||(typeof draft!=='undefined'&&draft))
 if(nightCamera.sync(actor,phase,detail)&&!detail){
  stopCameraSlide()
  if(nightCamera.locked){
   v?.camera?.free()
   v?.encounters?.manualCamera()
   v?.link?.unfollow()
  }else if(actor){
   Object.assign(camera,boundedCamera(camera.pos,zoomLevels[nightCamera.level-1]*cameraZoom.overview()))
  }
  shownZoom=undefined
  invalidate()
 }
 return nightCamera.locked
}
function applyNightCamera(){
 const locked=syncNightCamera(),jump=nightCamera.jumped()
 if(nightCamera.suspended||!locked&&!(jump&&nightCamera.config.afterTeleport))return false
 if(jump)nightCamera.center=null
 stopCameraSlide()
 const follow=nightCamera.view(project,cameraZoom.overview(),zoomLevels)
 const cinematic=mobileHUD&&nightCamera.conversation?.step(follow,performance.now())
 const target=cinematic||follow
 Object.assign(camera,boundedCamera(target.pos,target.scale,!!cinematic))
 if(nightCamera.moving)invalidate()
 return true
}
function setCamera(pos,scale=camera.scale){
 if(syncNightCamera())return false
 stopCameraSlide()
 Object.assign(camera,boundedCamera(pos,scale))
 invalidate()
 return true
}
function zoomBy(f,pt=[mapViewport.w/2,mapViewport.h/2],previousPt=pt){
 if(syncNightCamera()||nightCamera.actor)return false
 const scale=clamp(camera.scale*f,minZoom(),maxCameraZoom)
 // Keep the projected point under the moving midpoint of a pinch.
 const anchor=project(worldAt(previousPt))
 setCamera(plus(anchor,[mapViewport.w/2-pt[0],mapViewport.h/2-pt[1]],1/scale),scale)
}
function zoomLevelAt(scale){
 const ratio=scale/cameraZoom.overview()
 return zoomLevels.findIndex(value=>Math.abs(value-ratio)<1e-8)+1
}
function nextZoomLevel(direction){
 if(syncNightCamera())return nightCamera.level+direction
 if(cameraSlide?.level)return cameraSlide.level+direction
 // Find, overview and other camera presets may land between or outside the stops.
 const ratio=camera.scale/cameraZoom.overview()
 if(ratio<zoomLevels[nightCamera.min-1]&&direction>0)return nightCamera.min
 if(ratio>zoomLevels[nightCamera.max-1]&&direction<0)return nightCamera.max
 return direction>0?zoomLevels.filter(value=>value<=ratio+1e-8).length+1
  :zoomLevels.filter(value=>value<ratio-1e-8).length
}
function zoomToLevel(level){
 if(mobileHUD&&(nightCamera.conversation?.active||nightCamera.conversation?.transition))return
 if(syncNightCamera()){
  if(nightCamera.setLevel(level)){syncCameraHUD();invalidate()}
  return
 }
 if(level<nightCamera.min||level>nightCamera.max)return
 if(!zoomLevels[level-1]||cameraSlide?.level===level||!cameraSlide&&zoomLevelAt(camera.scale)===level)return
 const pos=camera.pos.slice()
 if(mobileHUD){nightCamera.setLevel(level);setCamera(pos,zoomLevels[level-1]*cameraZoom.overview());syncCameraHUD();return}
 if(!slideCamera(()=>({pos,scale:zoomLevels[level-1]*cameraZoom.overview()}),null,zoomDuration))return
 nightCamera.setLevel(level)
 cameraSlide.level=level
 syncCameraHUD()
}
let shownZoom
function syncCameraHUD(){
 if(!desktopHUD)return
 const locked=syncNightCamera()
 const goal=locked?zoomLevels[nightCamera.level-1]*cameraZoom.overview():cameraSlide?.level?cameraSlide.to.scale:camera.scale
 const ratio=goal/cameraZoom.overview()
 const stamp=ratio+'/'+locked+'/'+globalThis.islandChart?.handles('fit')
 if(stamp===shownZoom)return
 shownZoom=stamp
 const level=locked?nightCamera.level:cameraSlide?.level??zoomLevelAt(goal)
 $('#mapZoom').classList.toggle('nightLocked',locked)
 $('#mapZoom').setAttribute('aria-label',locked?(islandLocale.lang==='en'?'Following character':'Khóa theo nhân vật'):(islandLocale.lang==='en'?'Map zoom':'Thu phóng bản đồ'))
 for(const b of $$('#places button')){
  if(locked&&!globalThis.islandChart?.handles(b.id)){b.dataset.nightDisabled='true';b.setAttribute('aria-disabled','true')}
  else if(b.dataset.nightDisabled){delete b.dataset.nightDisabled;b.removeAttribute('aria-disabled')}
 }
 for(const stop of $$('#mapZoom [data-zoom-level]')){
  stop.disabled=Number(stop.dataset.zoomLevel)<nightCamera.min||Number(stop.dataset.zoomLevel)>nightCamera.max
  const active=String(Number(stop.dataset.zoomLevel)===level)
  if(stop.getAttribute('aria-pressed')!==active)stop.setAttribute('aria-pressed',active)
 }
 $('#zoomOut').disabled=locked?level===nightCamera.min:ratio<=zoomLevels[nightCamera.min-1]+1e-8
 $('#zoomIn').disabled=locked?level===nightCamera.max:ratio>=zoomLevels[nightCamera.max-1]-1e-8
}
function slideCamera(destination,done,duration=740){
 if(syncNightCamera())return false
 const {pos,scale}=destination()
 cameraSlide={from:{...camera},to:boundedCamera(pos,scale),destination,done,duration,start:performance.now()}
 invalidate()
 return true
}
function stepCamera(){
 const {from,to,start,duration,done,level}=cameraSlide
 const t=!level&&reduceMotion.matches?1:clamp((performance.now()-start)/duration)
 if(t===1){
  stopCameraSlide()
  Object.assign(camera,to)
  done?.()
  return
 }
 if(level){
  const ease=t<.5?4*t*t*t:1-4*(1-t)**3
  camera.scale=from.scale+(to.scale-from.scale)*ease
  // Only the per-frame pan clamp may shift the anchor near the terrain edge.
  camera.pos=from.pos
  invalidate()
  return
 }
 const ease=t*t*(3-2*t)
 // Interpolate the screen transform so long flights slow down as we zoom in.
 camera.scale=from.scale+(to.scale-from.scale)*ease
 camera.pos=mix(from.pos,to.pos,ease*to.scale/camera.scale)
 invalidate()
}
function mobileMap(){
 const {w,h}=mapViewport
 return w<=780||h<=500&&matchMedia('(pointer: coarse)').matches
}
const cameraZoom={
 overview(){
  const {w,h}=mapViewport
  return mobileMap()?minZoom():Math.max(minZoom(),Math.min((w-10)/1295,(h-110)/672.5))
 },
 publicBuilding(){return Math.min(mapViewport.w/239,mapViewport.h/174)},
 portOffice(){
  const {w,h}=mapViewport
  return Math.min(4.5,(w<=780?w:w-438)/230,h/168)
 },
 home(size){
  const ratio={S:1.5,M:1.42,L:1.35}
  return Math.max(minZoom(),cameraZoom.portOffice())*(ratio[size]||1.42)
 }
}
function villageView(){
 const {w,h}=mapViewport,phone=w<=780
 if(!isDemo&&entries.length){
  setCamera(project(entries.at(-1).parcel.center),phone?Math.min(w/145,h/208):Math.min(w/300,(h-90)/219))
 }else setCamera(phone?[-324,-22]:[-319,-16],phone?Math.min(w/200,h/281):Math.min(w/375,(h-90)/275))
}
function fullView(){
 const {x,y,w,h}=terrainRect
 setCamera(mobileMap()?[x+w/2,y+h/2]:[0,-22],cameraZoom.overview())
}
function portView(){
 const {w,h}=mapViewport,mobile=w<=780,scale=cameraZoom.portOffice()
 const pos=[(quayBox.x+950/2.2)/4,(quayBox.y+471/2.2)/4]
 pos[0]+=mobile?0:208/scale
 pos[1]+=mobile?Math.min(145,h*.19)/scale:0
 return {pos,scale}
}
function homeView(e,fallback){
 const {w,h}=mapViewport
 const frame=e&&houseFrame(e)
 if(!frame)return {pos:fallback,scale:cameraZoom.home()}
 const {left,right,top,bottom}=frame
 // The resident sheet is closed before measuring the remaining map controls.
 const preferred=cameraZoom.home(e.parcel.size)
 const halfWidth=(right-left)*preferred/2+8
 let upper=$('header').getBoundingClientRect().bottom
 let lower=$('#places').getBoundingClientRect().top||h
 const overlaps=box=>box.width&&box.left<w/2+halfWidth&&box.right>w/2-halfWidth
 for(const bar of $$('#hudTime,#hudTop,#mpBar,#captainTools,#mapZoom,.languagePicker')){
  const box=bar.getBoundingClientRect()
  if(overlaps(box))upper=Math.max(upper,box.bottom)
 }
 for(const bar of $$('#zoom,#work,#mpCancel')){
  const box=bar.getBoundingClientRect()
  if(overlaps(box))lower=Math.min(lower,box.top)
 }
 const scale=Math.min(preferred,(w-32)/(right-left),(lower-upper-64)/(bottom-top))
 const center=[(left+right)/2,(top+bottom)/2]
 center[1]+=(h-upper-lower)/(2*Math.max(minZoom(),scale))
 return {pos:center,scale}
}
function resizeScene(){
 const stage=$('#stage'),vv=window.visualViewport
 // Safari can update the visible area before the dynamic CSS viewport catches up.
 const visible=vv&&vv.scale===1?Math.ceil(vv.height+vv.offsetTop):0
 stage.style.minHeight=visible+'px'
 const w=stage.clientWidth,h=stage.clientHeight
 if(!w||!h||rendered&&w===mapViewport.w&&h===mapViewport.h)return
 const overview=camera.scale===minZoom()
 const level=desktopHUD&&!cameraSlide&&zoomLevelAt(camera.scale)
 mapViewport={w,h}
 const scale=level?zoomLevels[level-1]*cameraZoom.overview():overview?minZoom():camera.scale
 if(!mobileHUD||!nightCamera.conversation?.active)Object.assign(camera,boundedCamera(camera.pos,scale))
 if(cameraSlide){
  const {pos,scale}=cameraSlide.destination()
  cameraSlide.to=boundedCamera(pos,scale)
  if(cameraSlide.level){
   cameraSlide.from={...camera}
   cameraSlide.start=performance.now()
  }
 }
 guide.width=w*pixelScale;guide.height=h*pixelScale
 renderer.resize(w,h)
 draw()
}
function invalidate(){
 if(!framePending){
  framePending=true
  requestAnimationFrame(()=>{framePending=false;draw()})
 }
}
function draw(){
 if(!rendered)return
 if(!applyNightCamera()){
  if(cameraSlide)stepCamera()
  Object.assign(camera,boundedCamera(camera.pos,camera.scale))
 }
 syncCameraHUD()
 globalThis.islandChart?.update(npcSystem?.control)
 renderer.draw(panels())
 npcSystem?.control?.buildings?.layout()
 buildingInteractions.layout()
 overlay(performance.now());drawn++
}
let detailVersion=0
async function showDetail(e,hd){
 const v=++detailVersion
 if(rev!==committed)return update()
 const m=viewOf(e),lights=worldPower()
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
 npcSystem?.control?.navigation.mapChanged()
 const canPatch=incremental&&rendered&&committed===rev
 const token=++rev
 ++detailVersion
 const assets=[]
 for(const e of entries){
  const m=viewOf(e)
  if(e.residence.constructionStatus==='removed')continue
  assets.push(m.sprite)
  if(worldPower())assets.push(m.nightMap)
 }
 const scope='scene'+token
 const hd=visiting?viewOf(visiting):null
 const extra=hd?(worldPower()?[hd.hd,hd.night]:[hd.hd]):[]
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
 const t=ms*.001,night=worldLight?.night??Number(time==='moon')
 for(let i=0;i<waterPoints.length;i+=2){
  const x=waterPoints[i],y=waterPoints[i+1]
  if(ox+x*scale/4<0||oy+y*scale/4<0||ox+x*scale/4>mapViewport.w||oy+y*scale/4>mapViewport.h)continue
  const ph=i*15.27+t*(.95+i%13*.047)+x*.018+y*.07
  const k=.5+.5*Math.sin(ph)
  g.globalAlpha=k*k*k*(.45-.32*night);g.fillStyle='#e4ffff'
  g.fillRect(x+Math.sin(ph*.76)*3,y+Math.cos(ph*.6)*1.45,2+i%9*.45+k*3,1)
 }
 g.globalAlpha=1
 phase=({sun:0,dusk:1,moon:2,dawn:3})[time];c=g
 reflections(ms)
 if(night)g.filter='brightness('+(1-.44*night)+')'
 drawShip(ms)
 g.restore()
}
function overlay(ms){
 g.setTransform(pixelScale,0,0,pixelScale,0,0)
 g.clearRect(0,0,mapViewport.w,mapViewport.h)
 water(ms)
 const {ox,oy,scale}=panels()[0]
 g.save();g.translate(ox,oy);g.scale(scale,scale)
 if(selected&&!completed(selected))paint(g,selected.parcel.polygon,'#ffe8a215','#ffefbc',1.5/scale)
 for(const e of entries)if(e.residence.constructionStatus==='building')paintWork(g,e,scale)
 if(draft)paintDraft(g,draft,scale)
 npcSystem?.control?.paint(g,ms)
 g.restore()
 if(draft)measurements(g,draft)
 if(typeof nightLighting!=='undefined')nightLighting.paint(g,ms)
 positionBubbles()
}
let lastFx=0
function animate(ms){
 npcSystem?.advance(ms)
 if(rendered&&ms-lastFx>42&&!document.hidden){
  lastFx=ms
  if(entries.some(e=>e.residence.constructionStatus==='building')){progressWork();invalidate()}
  else if(!framePending)overlay(ms)
 }
 requestAnimationFrame(animate)
}

