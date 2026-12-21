import {PlayerController} from './player.js?v=7c821e5a1fdba46f'
import {CharacterCameraController} from './camera.js?v=44a9b2e0bc843e01'
import {NavigationController} from './navigation.js?v=3c3d7d750aab2739'
import {createPortrait} from './portrait.js?v=ced259840ccd1661'
import {createMoveMenu,paintRoutes} from './route-preview.js?v=2e857acc95bf84a7'
import {OUTDOOR,RUN,WALK} from '../character.js?v=de267b99f98f0a0e'

// Ground distances in metres. Only the visibility guard uses CSS pixels.
export const CHARACTER_TURN_RADIUS = 1.5
export const CHARACTER_DIRECT_MOVE_RADIUS = 6.0
const MIN_TURN_HEIGHT = 32
const epsilon=1e-8 // project/invert round-off at the two inclusive boundaries
function zone(distance){
 if(distance<=CHARACTER_TURN_RADIUS+epsilon)return 'turn'
 return distance<=CHARACTER_DIRECT_MOVE_RADIUS+epsilon?'direct':'preview'
}

// identity publishes a ready profile only after active island membership
// and my_residence have both been checked by the existing auth flow.
function currentOwner(){
 if(!shared)return null
 const {phase,record}=identity.current()
 return phase==='ready'&&record?.role==='owner'?record.membership_id||null:null
}

export class CharacterModeManager{
 activeCharacterId=null
 player=null
 pending=null
 get pendingPath(){return this.pending?.path??null}
 get pendingDestination(){return this.pendingPath?this.pending.goal:null}
 member=null
 navigation=new NavigationController()
 lifetime=new AbortController()
 constructor(engine,actor){
  this.engine=engine
  this.actor=actor
  this.idle=actor.controller
  this.camera=new CharacterCameraController(actor)
  this.sync()
  addEventListener('pagehide',()=>this.revoke(),{capture:true,signal:this.lifetime.signal})
 }
 sync(){
  const owner=currentOwner()
  if(owner!==this.member){
   this.revoke()
   if(!owner)return
   this.member=owner
   this.activeCharacterId=this.actor.id
   this.actor.controller=this.player=new PlayerController()
   this.portrait=createPortrait(()=>this.focus(),()=>this.toggleMovement())
   this.menu=createMoveMenu(()=>this.confirmMove(),()=>this.cancelPreview())
   this.preload()
  }
  if(!owner)return
  this.portrait.sync(this.actor)
  if(this.pending&&!this.canPreview())this.cancelPreview()
  // Remote observation suspends input but leaves an accepted journey intact.
  if(draft&&this.player.target)this.player.stop(this.actor)
  if(draft||visiting)this.camera.free()
  if(this.navigation.stale()){
   if(this.player.target)this.player.stop(this.actor)
   this.navigation.reset()
   if(this.pending?.direct)this.cancelPreview()
   else if(this.pendingPath)this.preview(this.pending.goal)
  }
  // An early short tap can arrive while the movement sheets are decoding.
  if(this.pending?.direct&&this.engine.movementReady)this.startPath(this.pendingPath)
 }
 async preload(){
  if(this.engine.movementReady||this.engine.preparing)return
  try{
   await this.engine.prepareMovement()
  }catch{
   this.cancelPreview()
   if(this.member&&!this.lifetime.signal.aborted)notice('Chưa tải được hoạt ảnh. Chạm mặt đất để thử lại.')
  }
 }
 canCommand(){
  return !!this.player&&this.member===currentOwner()&&!draft&&!visiting&&
   $('#library').hidden&&!$('dialog[open]')
 }
 focus(){
  if(!this.canCommand())return
  buildingInteractions.close()
  if(selected)select(null)
  hoverHouse(null)
  harbour.hover(false)
  this.camera.focus()
 }
 toggleMovement(){
  if(!this.canCommand()||this.actor.environment!==OUTDOOR)return
  this.actor.setOutdoorMovement(this.actor.preferredOutdoorMovement===RUN?WALK:RUN)
  this.portrait.sync(this.actor)
 }
 canPreview(){
  return this.canCommand()&&!selected&&!buildingInteractions.target&&$('#resident').hidden
 }
 groundZone(pt){
  return zone(dist(this.actor.position,worldAt(pt)))
 }
 turnVisible(){
  return this.engine.packet(this.actor).h*camera.scale>=MIN_TURN_HEIGHT
 }
 cursor(pt){
  if(!this.canPreview())return ''
  const area=this.groundZone(pt)
  if(area==='turn')return this.turnVisible()?'alias':''
  return area==='direct'?'crosshair':''
 }
 destination(pt,target=mapTarget(pt)){
  if(!this.canPreview()||target.kind!=='ground')return
  const goal=worldAt(pt),from=this.actor.position,distance=dist(from,goal)
  const area=zone(distance)
  if(area==='turn'){
   if(distance<epsilon||!this.turnVisible())return
   if(this.blocked(goal)||!this.navigation.walkable(goal))return this.preview(goal,null)
   this.cancelPreview()
   this.player.face(this.actor,goal)
   invalidate()
   return
  }
  const path=this.route(goal)
  if(!path||area==='preview'||length2D([from,...path])>CHARACTER_DIRECT_MOVE_RADIUS+epsilon)
   return this.preview(goal,path)
  if(!this.engine.movementReady)return this.preview(goal,path,true)
  this.startPath(path)
 }
 blocked(goal){
  const pt=screen(goal),pixel=project(goal)
  return pickHouse(pt)||harbour.contains(pt)||harbour.overShip(pt)||
   this.engine.occluders.some(o=>polyDist(pixel,o.outline)<=0)
 }
 route(goal){
  return this.blocked(goal)?null:this.navigation.route(this.actor.position,goal)
 }
 startPath(path){
  this.cancelPreview()
  this.player.move(path)
  invalidate()
 }
 preview(goal,path=this.route(goal),direct=false){
  this.pending={goal,path,direct,origin:[...this.actor.position],journey:this.player.path,index:this.player.index}
  this.menu.hide()
  if(path)this.preload()
  invalidate()
 }
 cancelPreview(){
  if(!this.pending)return false
  this.pending=null
  this.menu.hide()
  invalidate()
  return true
 }
 confirmMove(){
  if(!this.pendingPath||this.menu.group.hidden)return
  if(!this.canPreview())return this.cancelPreview()
  if(!this.engine.movementReady)return this.preload()
  const {goal,path}=this.pending
  const next=this.route(goal)
  if(!next)return this.preview(goal,null)
  // A different turn, or a bend shifted by more than a navigation cell,
  // needs a fresh decision. Never silently replace the advertised route.
  if(path.length!==next.length||next.some((p,i)=>dist(p,path[i])>.5)){
   this.preview(goal,next)
   notice('Đường đi đã thay đổi. Hãy kiểm tra và bấm Đi đến lần nữa.')
   return
  }
  const valid=path.every((p,i)=>this.navigation.direct(i?path[i-1]:this.actor.position,p))
  this.startPath(valid?path:next)
 }
 trackPreview(){
  const pending=this.pending,from=this.actor.position
  if(!pending?.path||!pending.journey.length||!dist(from,pending.origin))return
  const {path,origin,journey,index}=pending
  const end=this.player.path===journey?this.player.index:journey.length
  // As A advances, connect the moving start to B using only line-of-sight
  // tests. If a corner intervenes, retrace the validated legs just crossed.
  if(!this.navigation.direct(from,path[0])){
   path.unshift(...journey.slice(index,end).reverse(),origin)
  }
  while(path.length>1&&this.navigation.direct(from,path[1]))path.shift()
  pending.origin=[...from]
  pending.index=end
 }
 update(seconds){
  this.trackPreview()
  this.camera.update(seconds)
 }
 paint(ctx){
  if(!this.player)return
  paintRoutes(ctx,this.actor.position,this.player,this.pending)
  if(this.pendingPath&&!this.pending.direct)this.menu.place(this.pending.goal,this.actor.effectiveMovement===RUN,!this.engine.movementReady)
 }
 revoke(){
  if(!this.player)return
  this.camera.free()
  this.player.stop(this.actor)
  this.actor.controller=this.idle
  this.cancelPreview()
  this.menu.group.remove()
  this.menu=null
  this.player=null
  this.member=this.activeCharacterId=null
  this.portrait.group.remove()
  this.portrait=null
  this.navigation.reset()
  invalidate()
 }
 destroy(){
  this.lifetime.abort()
  this.revoke()
 }
}
