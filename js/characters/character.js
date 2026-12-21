// Visual size is a multiplier. Movement speeds are in world metres per second.
export const CHARACTER_VISUAL_SCALE = 3.0
export const CHARACTER_RUN_SPEED = 3.6
export const CHARACTER_WALK_SPEED = 1.2
export const OUTDOOR='OUTDOOR',INDOOR='INDOOR'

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
 environment=OUTDOOR
 phase=0
 constructor(profile,controller,atlas){
  this.id=profile.id
  this.type=profile.type
  this.height=profile.height
  this.homeDirection=this.direction=profile.direction
  this.position=[...profile.position]
  this.controller=controller
  this.atlas=atlas
  // Convert Blender units to metres, including the mesh's original hat.
  this.metresPerUnit=profile.height/atlas.modelHeight
  this.anchor=atlas.anchor
  this.setVisualScale(CHARACTER_VISUAL_SCALE)
 }
 setEnvironment(value){
  if(value!==OUTDOOR&&value!==INDOOR)throw RangeError('Invalid character environment')
  this.environment=value
 }
 get effectiveMoveSpeed(){
  return this.environment===OUTDOOR?CHARACTER_RUN_SPEED:CHARACTER_WALK_SPEED
 }
 get movementClip(){
  return this.environment===OUTDOOR&&this.atlas.clips.Run?'Run':'Walk'
 }
 get stride(){
  // One complete cycle (two steps), converted to the rendered world size.
  const {stride,runStride=stride}=this.atlas
  const units=this.movementClip==='Run'?runStride:stride
  return units*this.metresPerUnit*this.visualScale
 }
 setVisualScale(value){
  const {atlas}=this
  if(!Number.isFinite(value)||value<=0)throw RangeError('Invalid character scale')
  this.visualScale=value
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
  const clip=this.movementClip,count=this.atlas.clips[clip]
  if(this.state!==clip){this.state=clip;this.phase=count/4}
  const metres=Math.min(length,dt*this.effectiveMoveSpeed)
  this.position[0]+=dx*metres/length
  this.position[1]+=dy*metres/length
  this.phase=(this.phase+metres*count/this.stride)%count
 }
 get frame(){
  if(this.state==='Idle')return this.direction*this.atlas.clips.Idle+Math.floor(this.phase)
  // Sheet order is Idle, Walk, then the optional Run clip.
  const {clips,directions}=this.atlas,count=clips[this.state]
  const start=directions.length*(clips.Idle+(this.state==='Run'?clips.Walk:0))
  return start+this.direction*count+Math.round(this.phase)%count
 }
}
