import {bearing} from '../character.js?v=de267b99f98f0a0e'

export class PlayerController{
 type='player'
 path=[]
 get target(){return this.path.at(-1)}
 move(path){
  this.path=path
  this.index=0
 }
 stop(actor){
  this.move([])
  actor.idle(0)
 }
 face(actor,point){
  this.stop(actor)
  actor.direction=bearing(minus(point,actor.position),actor.directionCount)
 }
 update(actor,seconds){
  while(this.target){
   const point=this.path[this.index]
   const dx=point[0]-actor.position[0],dy=point[1]-actor.position[1]
   const length=Math.hypot(dx,dy)
   if(length>0){
    actor.direction=bearing([dx,dy],actor.directionCount,actor.direction)
    const duration=length/actor.effectiveMoveSpeed
    actor.walk(dx,dy,Math.min(seconds,duration),length)
    if(seconds<duration)return
    seconds-=duration
   }
   // Consume any remaining time along the next leg, preserving the walk cycle.
   actor.position=[...point]
   if(++this.index===this.path.length)this.stop(actor)
  }
  actor.idle(seconds)
 }
}
