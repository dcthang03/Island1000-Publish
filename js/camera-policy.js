'use strict'
// The server owns settings and grants. The view, manual zoom and follow lag belong to this tab.
const cameraDefaults=Object.freeze({
 "mode": "MMORPG",
 "level": 3,
 "zoom": 262,
 "lock": true,
 "follow": true,
 "smoothing": 75,
 "deadZone": 5,
 "offsetX": 0,
 "offsetY": 0,
 "speed": 100,
 "boundary": "Terrain",
 "freeMin": 25,
 "freeMax": 500,
 "enabled": true,
 "width": 220,
 "height": 220,
 "position": "Top Right",
 "opacity": 96,
 "border": true,
 "radius": 9,
 "mapScale": 100,
 "expanded": true,
 "tab": true,
 "size": 80,
 "name": true,
 "compass": true,
 "viewport": true,
 "player": true,
 "residents": true,
 "npcs": true,
 "house": true,
 "publicBuildings": true,
 "harbour": true,
 "waypoint": true,
 "roads": true,
 "markerSize": 100,
 "playerColor": "#ffda65",
 "residentsColor": "#ffffff",
 "npcsColor": "#59afff",
 "houseColor": "#ffead0",
 "publicColor": "#a9f4d1",
 "harbourColor": "#8ceaff",
 "waypointColor": "#ffd234",
 "hz": 30,
 "connection": true,
 "warning": 200
})
function levelScale(cfg,viewport){
 // Preserve the original 1080p overview and exact golden-ratio stops. Use the larger
 // dimension to bound BOTH world spans, even for extreme browser aspect ratios.
 const nominal=[100,162,262,424][cfg.level-1]
 const ratio=nominal===cfg.zoom?((1+Math.sqrt(5))/2)**(cfg.level-1):cfg.zoom/100
 return cameraUnit(viewport)*ratio
}
function cameraUnit({w,h}){
 return 4*(970/672.5)*Math.max(w/1920,h/1080)
}
function followPosition(pos,target,scale,dt,cfg,snap){
 const x=target[0]-pos[0],y=target[1]-pos[1],gap=Math.hypot(x,y)
 if(snap||gap>22)return target
 const zone=cfg.deadZone/scale
 if(gap<=zone+.03/scale)return pos
 // 75 gives a 90 ms time constant. Limit the residual error while sprinting.
 const lag=cfg.smoothing*.0012*100/cfg.speed
 const keep=lag?Math.exp(-Math.max(0,dt)/lag):0
 const left=Math.min(zone+(gap-zone)*keep,zone+48/scale)
 const f=1-left/gap
 return [pos[0]+x*f,pos[1]+y*f]
}
class ResidentCamera{
 config=cameraDefaults
 revision=0
 free=false
 allowed=false
 snap=true
 member=null
 island=null
 manual=0
 get actor(){
  const v=npcSystem?.control
  return desktopHUD&&v?.ready&&v.link?.online?v.actor:null
 }
 get managed(){return !!(desktopHUD&&(this.member||this.actor))}
 get locked(){return this.managed&&!this.free}
 get canFree(){return !!(this.allowed&&npcSystem?.control?.player&&this.member)}
 identify(record){
  const member=record?.membership_id??null
  if(this.member===member&&this.role===record?.role)return
  this.member=member;this.role=record?.role;this.island=globalThis.islandClock?.islandId
  this.request?.abort();clearTimeout(this.timer);clearTimeout(this.hintTimer)
  this.hintTimer=null;this.nextHint=0
  this.revision=0;this.allowed=false;this.config=cameraDefaults
  this.defaultPending=true
  this.find()
  this.changed?.()
  if(member)this.schedule()
 }
 hint(p){
  if(!this.member||p?.island_id!==this.island||!Number.isSafeInteger(p.revision)||p.revision<=this.revision||this.hintTimer)return
  // Untrusted broadcast hints cannot reset a pending read or carry permission data.
  this.hintTimer=setTimeout(()=>{
   this.hintTimer=null;this.nextHint=performance.now()+1500
   this.refresh()
  },Math.max(100,(this.nextHint||0)-performance.now()))
 }
 schedule(delay=100){
  if(!this.member)return
  clearTimeout(this.timer)
  this.timer=setTimeout(()=>this.refresh(),delay)
 }
 async refresh(){
  const {member,island}=this
  if(!member||!island)return false
  this.request?.abort()
  const task=this.request=new AbortController()
  try{
   const {data,error}=await islandData.client.rpc('icc_camera_map',{p_op:'runtime',p_island:island})
    .abortSignal(AbortSignal.any([task.signal,AbortSignal.timeout(8000)]))
   if(task.signal.aborted)return false
   if(error||data?.member!==member||data.island!==island||!Number.isSafeInteger(data.revision)||
      data.revision<this.revision||!Number.isFinite(data.config?.zoom))throw Error()
   if(data.revision===this.revision&&this.revision>0&&this.allowed===(data.free===true))return this.allowed
   const next={...cameraDefaults,...data.config}
   this.allowed=data.free===true
   if(this.free&&!this.allowed)this.find()
   if(next.zoom!==this.config.zoom||next.lock!==this.config.lock||next.level!==this.config.level)this.manual=0
   this.config=next;this.revision=data.revision
   this.changed?.()
   invalidate()
   return this.allowed
  }catch{
   if(!task.signal.aborted){
    // A failed permission check can never leave a planning session unlocked.
    this.allowed=false
    if(this.free)this.find()
    this.changed?.()
   }
   return false
  }finally{if(!task.signal.aborted)this.schedule(45000)}
 }
 async toggle(){
  if(this.free)return this.find()
  if(!this.canFree||this.checking)return
  const intent=this.intent={}
  this.checking=true
  try{
   if(await this.refresh()&&this.canFree&&this.intent===intent){
    this.free=true;this.defaultPending=false;stopCameraSlide();invalidate()
   }
  }finally{this.checking=false}
 }
 find(){
  this.intent=null
  this.free=false;this.snap=true;this.manual=0
  stopCameraSlide();invalidate()
 }
 scale(value){
  const cfg=this.config,unit=cameraUnit(mapViewport)
  if(this.free)return clamp(value,unit*cfg.freeMin/100,unit*cfg.freeMax/100)
  return !cfg.lock&&this.manual?this.manual*unit:levelScale(cfg,mapViewport)
 }
 wheel(f,point){
  if(!this.managed||!this.actor)return
  if(this.free){
   const scale=this.scale(camera.scale*f)
   setCamera(plus(project(worldAt(point)),[mapViewport.w/2-point[0],mapViewport.h/2-point[1]],1/scale),scale)
  }else if(!this.config.lock){
   this.manual=clamp(camera.scale*f/cameraUnit(mapViewport),.5,6)
   invalidate()
  }
 }
 apply(now){
  const actor=this.actor,cfg=this.config
  if(this.free&&!this.canFree)this.find()
  if(!this.managed){this.lastActor=null;return false}
  if(!actor)return true
  const initial=actor!==this.lastActor
  if(initial||this.snap)stopCameraSlide()
  const dt=(now-(this.lastTime??now))/1000
  this.lastTime=now;this.lastActor=actor
  if(this.free&&!initial)return false
  const scale=this.scale(camera.scale)
  if((cfg.follow&&!this.free)||initial||this.snap){
   const [x,y]=project(actor.renderPosition||actor.position)
   const target=boundedCamera([x+cfg.offsetX/scale,y-actor.height*.53*actor.visualScale+cfg.offsetY/scale],scale)
   const pos=followPosition(camera.pos,target.pos,scale,dt,cfg,initial||this.snap||dt>.35)
   if(pos!==camera.pos&&pos!==target.pos)invalidate()
   camera.pos=pos
  }
  camera.scale=scale
  this.snap=false
  if(this.defaultPending&&this.revision&&npcSystem.control.player){
   this.defaultPending=false
   if(this.canFree&&cfg.mode==='Free'){this.free=true;invalidate()}
  }
  return true
 }
}
const residentCamera=new ResidentCamera()
