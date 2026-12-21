import {bearing} from '../character.js?v=013605594ba1a8c5'
import {journey,remainingLength} from '../motion.js?v=2f9082860faec8b6'

export class PlayerController{
 type='player'
 path=[]
 index=0
 speed=0
 get target(){return this.path.at(-1)}
 move(path,actor,run=false){
  this.run=run
  this.path=path
  this.index=0
  this.plan=null
  this.replan(actor)
 }
 replan(actor){
  this.mode=this.run&&actor.environment==='OUTDOOR'&&actor.atlas.clips.Run?'Run':'Walk'
  this.time=this.traveled=0
  this.plan=journey(actor,remainingLength(actor.position,this.path,this.index),this.mode,this.speed)
  const start=this.plan.sample(0)
  actor.state=start.clip;actor.phase=start.phase
  this.speed=start.speed
  if(this.path[this.index])actor.direction=bearing(minus(this.path[this.index],actor.position),actor.directionCount,actor.direction)
  this.remaining=this.plan.distance
 }
 stop(actor){
  this.path=[]
  this.plan=null
  this.speed=this.remaining=this.time=this.traveled=this.index=0
  actor.idle(0)
 }
 face(actor,point){
  this.stop(actor)
  actor.direction=bearing(minus(point,actor.position),actor.directionCount)
 }
 update(actor,seconds){
  if(!this.target)return actor.idle(seconds)
  if(!this.plan||this.mode==='Run'&&actor.environment!=='OUTDOOR')this.replan(actor)
  this.time+=Math.max(0,seconds)
  const at=this.plan.sample(this.time)
  const done=at.clip==='Idle'
  let delta=Math.max(0,at.distance-this.traveled)
  this.speed=at.speed
  this.traveled=at.distance
  this.remaining=this.plan.distance-at.distance
  while(this.index<this.path.length){
   const point=this.path[this.index]
   const dx=point[0]-actor.position[0],dy=point[1]-actor.position[1]
   const length=Math.hypot(dx,dy)
   if(length>1e-9){
    if(!done&&delta<=0)break
    actor.direction=bearing([dx,dy],actor.directionCount,actor.direction)
    if(!done&&delta<length){
     actor.position[0]+=dx*delta/length
     actor.position[1]+=dy*delta/length
     break
    }
   }
   delta=Math.max(0,delta-length)
   actor.position=[...point]
   this.index++
  }
  if(done||this.index===this.path.length){
   const rest=Math.max(0,this.time-this.plan.seconds)
   this.stop(actor)
   return actor.idle(rest)
  }
  actor.state=at.clip
  actor.phase=at.phase
 }
}
