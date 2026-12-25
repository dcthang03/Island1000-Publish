'use strict'
// CAMERA-NIGHT-01: independent of movement / encounter follow intents.
class NightCameraLock{
 actor=null
 phase=null
 level=3
 get locked(){return !!this.actor&&this.phase==='NIGHT'}
 sync(actor,phase){
  const prior=this.actor,was=this.locked
  if(phase==='DAY'||phase==='NIGHT')this.phase=phase
  this.actor=actor||null
  const changed=was!==this.locked||this.locked&&prior!==this.actor
  if(this.locked&&changed)this.level=3
  return changed
 }
 setLevel(level){
  if(!this.locked||![3,4].includes(level)||this.level===level)return false
  this.level=level
  return true
 }
 view(project,overview,levels){
  if(!this.locked)return null
  const a=this.actor,[x,y]=project(a.renderPosition||a.position)
  return {pos:[x,y-a.height*.53*a.visualScale],scale:levels[this.level-1]*overview}
 }
}
