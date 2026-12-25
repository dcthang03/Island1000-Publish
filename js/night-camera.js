'use strict'
// Keep the original lock as the single authority for both clock phases.
// All positions here are projected world coordinates. Offsets are CSS pixels.
const cameraDefaults={"lock":true,"dayLock":true,"nightLock":true,"login":3,"find":3,"smooth":true,"speed":14,"damping":1,"offsetX":0,"offsetY":0,"manualPan":true,"afterTeleport":true,"dayDefault":3,"dayMin":2,"dayMax":4,"nightDefault":3,"nightMin":3,"nightMax":4,"zoom":[1,1.618033988749895,2.618033988749895,4.23606797749979]}
class NightCameraLock{
 config=cameraDefaults
 actor=null
 phase=null
 level=3
 suspended=false
 compact=false
 get period(){return this.phase==='NIGHT'?'night':'day'}
 get locked(){return !!this.actor&&!this.suspended&&(!!this.actor.buildingFocus||this.compact||this.config.lock&&this.config[this.period+'Lock'])}
 get min(){return Math.max(2,this.actor?this.config[this.period+'Min']:2)}
 get max(){return Math.max(this.min,this.actor?this.config[this.period+'Max']:4)}
 get canPan(){return !this.locked&&(!this.actor||this.config.manualPan)}
 get loginLevel(){return this.compact?3:this.config.login}
 limit(n){return Math.max(this.min,Math.min(this.max,n))}
 configure(config){
  this.config=config
  this.changed=true
 }
 sync(actor,phase,suspended=false){
  const prior=this.actor,period=this.period,was=this.locked
  if(phase==='DAY'||phase==='NIGHT')this.phase=phase
  this.actor=actor||null
  this.suspended=suspended
  const login=prior!==this.actor
  const transition=period!==this.period
  const changed=was!==this.locked||login||transition||this.changed
  if(changed){
   this.changed=false
   this.center=null
   if(login)this.last=null
   this.level=this.limit(login?this.loginLevel:transition?this.config[this.period+'Default']:this.level)
  }
  return changed&&!!(prior||actor)
 }
 setLevel(level){
  if(!Number.isInteger(level)||this.limit(level)!==level||this.level===level)return false
  this.level=level
  return true
 }
 // Detect discontinuities in authoritative motion, not frame-to-frame camera lag.
 jumped(){
  const p=this.actor?.position,prev=this.last
  this.last=p
  return p&&prev&&Math.hypot(p[0]-prev[0],p[1]-prev[1])>12
 }
 view(project,overview,levels,now=performance.now()){
  if(!this.actor)return null
  const a=this.actor,c=this.config,scale=levels[this.level-1]*overview
  const [x,y]=project(a.renderPosition||a.position)
  const goal=[x+c.offsetX/scale,y-a.height*.53*a.visualScale+c.offsetY/scale]
  if(a.buildingFocus){
   const b=houseFrame(a.buildingFocus)
   goal[0]=(b.left+b.right)/2
   goal[1]=(b.top+b.bottom)/2
  }
  const prev=this.center,dt=Math.max(0,now-this.time)/1000
  this.time=now
  this.moving=false
  if(prev&&c.smooth&&dt<.5){
   const dx=goal[0]-prev[0],dy=goal[1]-prev[1],distance=Math.hypot(dx,dy)
   if(distance<12&&distance*scale>.15){
    const lag=Math.min(Math.exp(-dt*c.speed/c.damping),80/(distance*scale))
    goal[0]-=dx*lag;goal[1]-=dy*lag
    this.moving=true
   }
  }
  this.center=goal
  return {pos:goal,scale}
 }
}
