import {PlayerController} from './player.js'
import {CharacterCameraController} from './camera.js'
import {NavigationController} from './navigation.js'
import {createPortrait} from './portrait.js'

export const ISLAND_MODE='island',CHARACTER_SELECTED='character'

// identity publishes a ready profile only after active island membership
// and my_residence have both been checked by the existing auth flow.
function currentOwner(){
 if(!shared)return null
 const {phase,record}=identity.current()
 return phase==='ready'&&record?.role==='owner'?record.membership_id||null:null
}

export class CharacterModeManager{
 mode=ISLAND_MODE
 player=null
 member=null
 navigation=new NavigationController()
 lifetime=new AbortController()
 constructor(actor,name){
  this.actor=actor
  this.name=name
  this.idle=actor.controller
  this.camera=new CharacterCameraController(actor)
  this.sync()
  addEventListener('pagehide',()=>this.leave(),{capture:true,signal:this.lifetime.signal})
 }
 sync(){
  const owner=currentOwner()
  if(owner!==this.member){
   this.leave()
   this.portrait?.group.remove()
   this.member=owner
   this.portrait=owner?createPortrait(this.name,()=>this.toggle(),()=>{
    if(this.canCommand())this.camera.focus()
   }):null
  }
  if(!owner)return
  const busy=!!(visiting||draft)
  if(busy)this.leave()
  if(this.portrait.group.hidden!==busy)this.portrait.group.hidden=busy
  if(this.navigation.stale()){
   this.player?.stop(this.actor)
   this.marker=null
   this.navigation.reset()
  }
 }
 available(){
  return this.member&&currentOwner()===this.member&&!draft&&!visiting&&!$('dialog[open]')
 }
 canCommand(){return this.mode===CHARACTER_SELECTED&&this.available()}
 toggle(){
  if(this.mode===CHARACTER_SELECTED)return this.leave()
  if(!this.available())return
  if(selected)select(null)
  else stopCameraSlide()
  $('#library').hidden=true
  hoverHouse(null)
  harbour.hover(false)
  this.mode=CHARACTER_SELECTED
  this.player=new PlayerController()
  this.actor.controller=this.player
  this.portrait.select(true)
  document.body.classList.add('characterMode')
 }
 destination(pt){
  if(!this.canCommand())return
  if(harbour.contains(pt)||harbour.overShip(pt)||pickHouse(pt))return
  const goal=worldAt(pt),pixel=project(goal)
  if(npcSystem.occluders.some(o=>polyDist(pixel,o.outline)<=0))return
  const path=this.navigation.route(this.actor.position,goal)
  if(!path)return
  this.player.move(path)
  this.marker={goal,start:performance.now()}
  invalidate()
 }
 update(seconds){
  this.camera.update(seconds)
 }
 paint(ctx,ms){
  if(!this.marker)return
  const t=clamp((ms-this.marker.start)/500)
  if(t===1){this.marker=null;return}
  ctx.save()
  ctx.globalAlpha=.95*(1-t*t)
  ctx.strokeStyle='#fff2bf'
  ctx.lineWidth=2/camera.scale
  const r=(10+8*(1-t)**3)/camera.scale
  ctx.beginPath()
  ctx.ellipse(...project(this.marker.goal),r,r*.53,0,0,tau)
  ctx.stroke()
  ctx.restore()
 }
 leave(){
  if(this.mode===ISLAND_MODE)return
  this.player.stop(this.actor)
  this.actor.controller=this.idle
  this.player=this.marker=null
  this.mode=ISLAND_MODE
  this.portrait.select(false)
  document.body.classList.remove('characterMode')
  this.camera.free()
  invalidate()
 }
 destroy(){
  this.leave()
  this.lifetime.abort()
  this.portrait?.group.remove()
  this.navigation.reset()
 }
}
