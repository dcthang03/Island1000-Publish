import {ResidentSession} from '../resident-session.js?v=fea5b364f3234b22'
import {CharacterEntity,IdleController} from '../character.js?v=013605594ba1a8c5'
import {loadAtlas} from '../engine.js?v=072394bd5773ae48'
import {PlayerController} from './player.js?v=7882b99b4cb2134d'
import {CharacterCameraController} from './camera.js?v=f01162c313c95726'
import {NavigationController} from './navigation.js?v=a3a85b3e990ad482'
import {preferenceStore} from './preferences.js?v=e353460ef62297e5'
import {appearances,createPortrait} from './portrait.js?v=0d44c18458d4d55c'
import {createMoveMenu,paintRoutes} from './route-preview.js?v=5d5a8816e999e094'
import {OUTDOOR,RUN} from '../character.js?v=013605594ba1a8c5'
import {zone,EPS,CHARACTER_DIRECT_MOVE_RADIUS} from './rules.js?v=319cf9f418560d6a'
import {NavigationDebug} from './debug.js?v=842c4e688ea24f87'
export {CHARACTER_TURN_RADIUS,CHARACTER_DIRECT_MOVE_RADIUS} from './rules.js?v=319cf9f418560d6a'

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
  this.captain=actor
  this.spawn=[...actor.position]
  this.initialDirection=actor.direction
  this.idle=actor.controller
  this.camera=new CharacterCameraController(actor)
  this.sync()
  addEventListener('pagehide',()=>this.revoke(),{capture:true,signal:this.lifetime.signal})
 }
 enableResident(actor){
  const session=this.resident
  if(!session?.live()||actor.id!==session.member||actor.appearanceId!==session.appearance||actor.appearanceId==='NPC_001')throw Error('Unverified character')
  this.portrait=createPortrait(()=>this.focus(),option=>session.change(option),null,actor.appearanceId)
  this.menu=createMoveMenu(()=>this.confirmMove())
  this.debug=new NavigationDebug(this)
  this.player=new PlayerController()
  this.activate(actor)
 }
 hasControl(){
  if(!this.player)return false
  if(this.resident)return this.resident.confirmed&&this.resident.live()&&this.member===this.actor.id&&
   this.actor.appearanceId===this.resident.appearance&&this.actor!==this.captain
  return this.member===currentOwner()&&this.ownerUser===identity.current().record?.user_id
 }
 sync(){
  const {phase,record}=identity.current()
  const resident=shared&&phase==='ready'&&residentRole(record)&&record.user_id&&record.membership_id
  if(this.resident&&!this.resident.live())this.revoke()
  if(resident){
   if(!this.resident){
    this.revoke()
    this.member=record.membership_id
    this.resident=new ResidentSession(this,record)
   }
   if(!this.resident.confirmed)return
   if(this.actor.displayName!==record.display_name){
    this.actor.displayName=record.display_name
    invalidate()
   }
  }
  const owner=currentOwner()
  const uid=owner?identity.current().record.user_id:null
  if(!resident&&(owner!==this.member||owner&&uid!==this.ownerUser)){
   this.revoke()
   if(!owner)return
   this.member=owner
   this.activeCharacterId=this.actor.id
   this.actor.controller=this.player=new PlayerController()
   this.ownerUser=uid
   this.portrait=createPortrait(()=>this.focus(),(option,img)=>this.choose(option,img),()=>this.saveDefault())
   this.store=preferenceStore(islandData.client,owner,uid)
   this.autoAllowed=true
   this.readDefault(this.store)
   this.menu=createMoveMenu(()=>this.confirmMove())
   this.debug=new NavigationDebug(this)
   // Warm the shared grid once, away from the first movement gesture.
   const warm=()=>{if(this.member===owner&&rendered&&committed===rev)this.navigation.grid}
   if(globalThis.requestIdleCallback)requestIdleCallback(warm,{timeout:1800})
   else setTimeout(warm,350)
   this.preload()
  }
  if(!owner&&!resident)return
  this.portrait.sync(this.actor)
  if(this.restoreId&&this.canCommand())this.restoreDefault()
  if(!this.canCommand()&&this.switchTask)this.cancelSwitch()
  if(this.pending&&!this.canPreview())this.cancelPreview()
  // Remote observation suspends input but leaves an accepted journey intact.
  if(draft&&this.player.target)this.player.stop(this.actor)
  if(draft||visiting)this.camera.free()
  if(this.navigation.stale())this.revalidate()
  if(this.pending?.direct&&this.engine.movementReady)this.start(this.pending)
  if(this.approach&&buildingInteractions.target!==this.approach.site&&this.approach.site!=='port'){
   this.approach=null
   if(!this.trip)this.debug.reset()
  }
 }
 isSession(store){
  return this.store===store&&this.member===currentOwner()&&identity.current().record?.user_id===this.ownerUser
 }
 cancelRestore(){
  this.autoAllowed=false
  this.restoreId=null
  if(this.restoring)this.cancelSwitch()
 }
 async readDefault(store){
  try{
   const id=await store.read()
   if(!this.isSession(store))return
   this.portrait.preference('ready',id)
   if(!id||id===this.actor.id||!this.autoAllowed)return
   this.restoreId=id
   if(this.canCommand())this.restoreDefault()
  }catch{
   if(this.isSession(store))this.portrait.preference('offline')
  }
 }
 restoreDefault(){
  const option=appearances.find(o=>o.id===this.restoreId)
  this.restoreId=null
  if(!option||!this.autoAllowed||this.pending||this.player.target||this.trip||this.approach||this.switchTask)return
  const image=new Image()
  image.src=assetUrl(option.portrait)
  this.choose(option,image,true)
 }
 async saveDefault(){
  const store=this.store
  if(!this.canCommand()||!store||this.switchTask||this.savingDefault)return
  this.cancelRestore()
  this.savingDefault=true
  this.portrait.preference('saving')
  try{
   const saved=await store.save(this.actor.appearanceId)
   if(this.isSession(store))this.portrait.preference('ready',saved)
  }catch{
   if(this.isSession(store))this.portrait.preference('uncertain')
  }finally{
   if(this.store===store)this.savingDefault=false
  }
 }
 cancelSwitch(){
  this.restoring=false
  const prior=this.switchTask
  this.switchTask=null
  prior?.abort()
  if(prior&&this.actor!==this.captain)this.engine.homeBank.release(true)
  this.portrait?.busy(null)
 }
 activate(next){
  const old=this.actor
  next.position=[...old.position]
  next.direction=old.direction
  next.environment=old.environment
  next.preferredOutdoorMovement=old.preferredOutdoorMovement
  next.phase=0
  next.state='Idle'
  // Build the new frames before touching the old journey or its graphics.
  this.engine.switchActor(next)
  this.approach=this.trip=null
  this.debug?.reset()
  this.cancelPreview()
  this.camera.free()
  this.player.stop(old)
  old.controller=this.idle
  this.actor=next
  this.camera.actor=next
  this.activeCharacterId=next.id
  next.controller=this.player=new PlayerController()
  this.portrait.sync(next)
 }
 async choose(option,image,automatic=false){
  if(this.resident||!this.canCommand()||this.savingDefault)return
  if(!automatic)this.cancelRestore()
  this.cancelSwitch()
  const {id,name,atlas}=option
  if(id===this.actor.id)return
  this.restoring=automatic
  const member=this.member,task=this.switchTask=new AbortController()
  this.portrait.busy(id)
  try{
   const [sheet]=await Promise.all([
    id===this.captain.id?this.engine.homeBank.prepare():loadAtlas(atlas,task.signal,false,id),
    image.decode()
   ])
   if(task!==this.switchTask)return
   if(member!==currentOwner()||!this.canCommand()){this.cancelSwitch();this.sync();return}
   const next=id===this.captain.id?this.captain:
    new CharacterEntity({id,type:'resident',name,height:1.75,position:this.actor.position},new IdleController(),sheet)
   this.activate(next)
   this.switchTask=null
   this.portrait.busy(null)
   this.restoring=false
  }catch(error){
   if(this.switchTask!==task)return
   this.cancelSwitch()
   this.portrait?.error()
  }
 }
 async preload(){
  if(this.engine.movementReady||this.engine.preparing)return
  const actor=this.actor,member=this.member
  try{
   await this.engine.prepareMovement()
  }catch{
   if(this.actor!==actor||this.member!==member)return
   this.cancelPreview()
   if(this.member&&!this.lifetime.signal.aborted)notice('Chưa tải được hoạt ảnh. Chạm mặt đất để thử lại.')
  }
 }
 canCommand(){
  return this.hasControl()&&!draft&&!visiting&&
   $('#library').hidden&&!$('dialog[open]')
 }
 focus(){
  if(!this.canCommand())return
  this.cancelRestore()
  buildingInteractions.close()
  if(selected)select(null)
  hoverHouse(null)
  harbour.hover(false)
  this.camera.focus()
 }
 canPreview(){
  return this.canCommand()&&!selected&&!buildingInteractions.target&&$('#resident').hidden
 }
 groundZone(pt){return zone(dist(this.actor.position,worldAt(pt)))}
 cursor(pt){
  if(!this.canPreview())return ''
  return this.groundZone(pt)==='turn'?'alias':'crosshair'
 }
 blocked(goal){
  const pt=screen(goal),pixel=project(goal)
  return pickHouse(pt)||harbour.contains(pt)||harbour.overShip(pt)||
   this.engine.occluders.some(o=>polyDist(pixel,o.outline)<=0)
 }
 route(goal){return this.navigation.route(this.actor.position,goal)}
 halt(){
  this.cancelPreview()
  this.camera.free()
  this.player.stop(this.actor)
  this.trip=this.approach=null
  this.debug.reset()
  invalidate()
 }
 fail(){
  this.halt()
  notice('Không tìm thấy lối đi phù hợp.')
 }
 prepare(click,site=null){
  const from=this.actor.position
  const route=site?this.navigation.grid.plan(from,click,false):this.navigation.plan(from,click)
  if(!route)return null
  const distance=dist(from,click),adjusted=dist(from,route.goal)
  const run=this.actor.environment===OUTDOOR&&
   (site?Math.max(distance,adjusted,route.length)>CHARACTER_DIRECT_MOVE_RADIUS+EPS:zone(distance,adjusted,route.length)==='preview')
  return {...route,distance,adjusted,run,site,origin:[...from]}
 }
 destination(pt,target=mapTarget(pt)){
  if(!this.canPreview()||target.kind!=='ground')return
  this.cancelRestore()
  const click=worldAt(pt),distance=dist(this.actor.position,click)
  this.halt()
  if(zone(distance)==='turn'){
   if(distance>EPS)this.player.face(this.actor,click)
   this.debug.point(click)
   return
  }
  if(this.blocked(click))return this.fail()
  const route=this.prepare(click)
  if(!route)return this.fail()
  if(route.adjusted<.18)return
  this.request(route)
 }
 request(route,confirmed=false){
  this.cancelRestore()
  this.debug.point(route.click,route)
  if((!route.run||confirmed)&&this.engine.movementReady)return this.start(route)
  this.pending={...route,direct:!route.run||confirmed}
  this.preload()
  invalidate()
 }
 approachSite(site){
  if(!this.hasControl())return null
  this.cancelRestore()
  const goal=this.navigation.door(site)
  this.approach=goal?this.prepare(goal,site):null
  if(this.approach)this.debug.point(goal,this.approach)
  invalidate()
  return this.approach
 }
 visitSite(site){
  if(!this.canCommand())return
  const route=this.approach?.site===site&&!this.navigation.stale()&&dist(this.actor.position,this.approach.origin)<EPS?
   this.approach:this.approachSite(site)
  this.halt()
  if(!route)return this.fail()
  if(route.adjusted>=.18)this.request(route,true)
 }
 start(route){
  this.cancelPreview()
  this.trip=route
  // Discard any time spent waiting for input or constructing a new grid.
  this.engine.last=0
  this.player.move(route.path,this.actor,route.run)
  if(route.run)this.camera.track()
  else this.camera.free()
  invalidate()
 }
 cancelPreview(){
  if(!this.pending)return false
  this.pending=null
  this.menu.hide()
  this.debug?.reset()
  invalidate()
  return true
 }
 confirmMove(){
  if(!this.pending||this.pending.direct||this.menu.group.hidden)return
  if(!this.canPreview())return this.cancelPreview()
  if(this.navigation.stale())return this.revalidate()
  if(!this.engine.movementReady)return this.preload()
  const route=this.pending
  this.start(route)
  this.debug.point(route.click,route)
 }
 revalidate(){
  const old=this.pending||this.trip
  const running=!!this.player.target
  const waiting=this.pending&&!this.pending.direct
  const site=this.approach?.site
  this.approach=null
  this.navigation.reset()
  const grid=this.navigation.grid
  const from=this.actor.position
  const returnToLane=()=>{
   if(this.navigation.walkable(from)||!this.engine.movementReady)return
   const goal=grid.nearest(from)
   if(goal&&dist(from,goal)>.01)this.start({origin:[...from],goal,path:[goal],run:false,recover:true})
  }
  if(old&&(this.pending||running)){
   let route=null
   if(old.site){
    const next=old.site==='port'?'port':entries.find(e=>e.parcel.parcelId===old.site.parcel.parcelId)
    const door=next&&this.navigation.door(next)
    if(door)route=this.prepare(door,next)
   }else if(waiting)route=this.prepare(old.click)
   else{
    const plan=grid.plan(from,old.goal,false)
    if(plan)route={...plan,run:old.run,distance:dist(from,old.goal),adjusted:dist(from,old.goal),origin:[...from]}
   }
   if(!route){this.fail();return returnToLane()}
   if(route.adjusted<.18)return this.halt()
   this.cancelPreview()
   if(waiting||(!old.run&&route.length>CHARACTER_DIRECT_MOVE_RADIUS+EPS&&this.actor.environment===OUTDOOR)){
    this.halt()
    route.run=this.actor.environment===OUTDOOR
    return this.request(route)
   }
   this.debug.point(route.click,route)
   this.start(route)
  }else returnToLane()
  if(site)this.approachSite(site)
 }
 update(seconds){
  if(this.player&&!this.player.target&&this.trip){
   this.trip=null
   this.debug?.reset()
   this.camera.releaseFollow()
  }
  this.camera.update(seconds)
 }
 paint(ctx){
  if(!this.player)return
  this.debug.paint(ctx)
  paintRoutes(ctx,this.actor.position,this.player,this.pending||this.approach)
  if(this.pending&&!this.pending.direct)this.menu.place(this.pending.goal,!this.engine.movementReady)
 }
 revoke(){
  this.resident?.destroy()
  this.resident=null
  this.captain.visible=true
  this.store?.close()
  this.store=this.ownerUser=this.restoreId=null
  this.autoAllowed=this.savingDefault=false
  this.cancelSwitch()
  if(!this.player){this.member=null;invalidate();return}
  if(this.actor!==this.captain)this.activate(this.captain)
  this.engine.homeBank.release(true)
  this.actor.preferredOutdoorMovement=RUN
  this.actor.environment=OUTDOOR
  this.camera.free()
  this.player.stop(this.actor)
  this.actor.controller=this.idle
  this.actor.position=[...this.spawn]
  this.actor.direction=this.initialDirection
  this.cancelPreview()
  this.debug?.destroy()
  this.debug=this.approach=this.trip=null
  this.menu.group.remove()
  this.menu=null
  this.player=null
  this.member=this.activeCharacterId=null
  this.portrait.destroy()
  this.portrait=null
  this.navigation.reset()
  invalidate()
 }
 destroy(){
  this.lifetime.abort()
  this.revoke()
 }
}
