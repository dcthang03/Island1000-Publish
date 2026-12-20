// Absolute multiplier of the original, metre-calibrated character size.
export const CHARACTER_VISUAL_SCALE = 4.5

// Directions in the rendered sheets are screen compass bearings. Work in
// metres before the island's vertical foreshortening, so diagonals stay exact.
export function bearing([dx,dy]){
 return (Math.round(Math.atan2(dx-dy,-dx-dy)*4/Math.PI)+8)%8
}

export class IdleController{
 type='idle'
 update(actor,seconds){actor.idle(seconds)}
}

export class WaypointController{
 type='waypoint'
 constructor(route,random=Math.random){
  this.route=route
  this.random=random
  this.index=0
  this.wait=this.rest()
 }
 rest(){return 3+this.random()*5}
 update(actor,seconds){
  while(seconds>0){
   const target=this.route[(this.index+1)%this.route.length]
   if(this.wait>0){
    const dt=Math.min(this.wait,seconds)
    this.wait-=dt
    actor.idle(dt)
    seconds-=dt
    if(this.wait>0)break
   }
   // Turn by at most one view per beat, without moving the ground pivot.
   const dx=target[0]-actor.position[0],dy=target[1]-actor.position[1]
   const turn=(bearing([dx,dy])-actor.direction+8)%8
   if(turn){
    actor.direction=(actor.direction+(turn<=4?1:7))%8
    this.wait=.12
    continue
   }
   const distance=Math.hypot(dx,dy)
   const travelTime=distance/actor.effectiveMoveSpeed
   if(seconds<travelTime){
    actor.walk(dx,dy,seconds,distance)
    break
   }
   seconds-=travelTime
   actor.position=[...target]
   actor.idle(0)
   this.index=(this.index+1)%this.route.length
   if(this.index===0)actor.direction=actor.homeDirection
   this.wait=this.rest()
  }
 }
}

export class CharacterEntity{
 visible=true
 state='Idle'
 phase=0
 constructor(profile,controller,atlas){
  this.id=profile.id
  this.type=profile.type
  this.baseMoveSpeed=profile.speed
  this.height=profile.height
  this.homeDirection=this.direction=profile.direction
  this.position=[...profile.position]
  this.controller=controller
  this.atlas=atlas
  // Convert Blender units to metres, including the mesh's original hat.
  this.metresPerUnit=profile.height/atlas.modelHeight
  // A full Walk cycle is two steps. Calibrate once in unscaled metres.
  this.baseStride=atlas.stride*this.metresPerUnit
  this.walkFrames=atlas.clips.Walk
  this.walkStart=atlas.directions.length*atlas.clips.Idle
  this.walkFPS=this.walkFrames*this.baseMoveSpeed/this.baseStride
  this.anchor=atlas.anchor
  this.setVisualScale(CHARACTER_VISUAL_SCALE)
 }
 setVisualScale(value){
  const {atlas}=this
  if(!Number.isFinite(value)||value<=0)throw RangeError('Invalid character scale')
  this.visualScale=value
  this.effectiveMoveSpeed=this.baseMoveSpeed*this.visualScale
  this.stride=this.baseStride*this.visualScale
  const factor=this.metresPerUnit*value
  const k=Math.SQRT2*factor*atlas.orthoScale/atlas.source
  this.scale=[k,k*.53*Math.sqrt(3)]
 }
 update(seconds){this.controller.update(this,seconds)}
 idle(dt){
  if(this.state!=='Idle'){this.state='Idle';this.phase=0}
  this.phase=(this.phase+dt*this.atlas.fps)%this.atlas.clips.Idle
 }
 walk(dx,dy,dt,length){
  const count=this.walkFrames
  if(this.state!=='Walk'){this.state='Walk';this.phase=count/4}
  const metres=dt*this.effectiveMoveSpeed
  this.position[0]+=dx*metres/length
  this.position[1]+=dy*metres/length
  // The ground distance per frame scales with the sprite. Cadence stays fixed.
  this.phase=(this.phase+dt*this.walkFPS)%count
 }
 get frame(){
  if(this.state==='Idle')return this.direction*this.atlas.clips.Idle+Math.floor(this.phase)
  return this.walkStart+this.direction*this.walkFrames+Math.round(this.phase)%this.walkFrames
 }
}
