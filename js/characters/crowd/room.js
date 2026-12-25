import {BuildingView} from './buildings.js?v=bcd37970f8860d42'
import {LocalSocialUI} from './local-social.js?v=87084c4f0cdddc9a'
import {CharacterLOD} from '../lod.js?v=ee83cedb73aa3aec'
import {characterMenu} from '../owner/menu.js?v=eb139a4e3989cefa'
import {ResidentHUD} from '../spirit/resident-hud.js?v=27f554746224b2b8'
import {NpcDialog} from './npc-dialog.js?v=722f90d5466594b2'
import {ActionRegistry} from '../action-registry.js?v=43fb94f33f051ea6'
import {CharacterAssetLoader} from '../car.js?v=7036ddeb49c0b71b'
import {loadAtlas,FrameBank} from '../engine.js?v=0328b6efe46da226'
import {captain,foreground,makeCaptain} from '../captain.js?v=99126ab917f7e6c7'
import {CharacterCameraController} from '../owner/camera.js?v=711290f330411deb'
import {NavigationController} from '../owner/navigation.js?v=dfefd613cea8fbfa'
import {groundPace} from '../owner/rules.js?v=b4a4556dd647c5d0'
import {createPortrait,appearances} from '../owner/portrait.js?v=b6a7c599f5c02315'
import {paintRoutes,trail} from '../owner/route-preview.js?v=d522d246c66d73a3'
import {CrowdRenderer} from './renderer.js?v=0d607b1ddcf5612a'
import {CharacterEntity,IdleController} from '../character.js?v=013605594ba1a8c5'
import {ResidentSession} from '../resident-session.js?v=07da77ff05174c96'
import {CharacterAssets} from './switch.js?v=f96aa53bb75f2b22'
import {inspect as inspectCaptain} from '../preview.js?v=2b8f9667f5029f14'
import {Encounters} from './meet.js?v=35bbe51e78aadd9b'
import {Link} from './link.js?v=52e895f485609e69'

class RoomView{
 actions=new ActionRegistry()
 navigation=new NavigationController()
 filter='all'
 roster=new Map()
 constructor(engine,home){
  this.engine=engine
  this.lod=new CharacterLOD(()=>invalidate())
  this.captain=makeCaptain(0,home)
  this.captain.bank=engine.homeBank
  this.camera=new CharacterCameraController(null)
  this.diag=mpInfo
  this.encounters=new Encounters(this)
  this.chat=new NpcDialog(this)
  this.buildings=new BuildingView(this)
  this.localSocial=new LocalSocialUI(this)
  if(mobileHUD)this.quick=mapMenu.touchControls(this)
  $('#mpTake').onclick=()=>this.link?.send('take')
  $('#mpCancel').onclick=()=>this.halt()
  document.addEventListener('visibilitychange',()=>{
   this.engine.last=0
   if(!document.hidden&&!document.documentElement.hasAttribute('data-session-locked'))this.link?.resume()
  })
  document.addEventListener('island:session-verified',()=>this.link?.resume())
  addEventListener('pagehide',()=>this.reset())
  addEventListener('pageshow',e=>{
   if(!e.persisted||document.documentElement.hasAttribute('data-session-locked'))return
   this.sync()
   this.link?.resume()
  })
 }
 get player(){return this.link?.online&&this.link.active&&this.ready?this.actor:null}
 hasControl(){return !!this.player}
 loginTime(start){this.diag.duration('loginMs',start)}
 reset(){
  this.lod.stop()
  this.switcher?.reset()
  this.switcher=null
  this.engine.car?.dispose()
  this.engine.car=null
  this.link?.dispose()
  this.link=null
  this.empty()
  this.resident?.destroy()
  this.portrait?.destroy()
  this.characterMenu=this.hud=this.portrait=this.resident=this.key=null
  this.guest=false
  this.focusOnJoin=false
  this.diag.reset()
  Object.assign(this.diag.values,{auth:'Chưa đăng nhập',error:'Không có',attempts:0,gaps:0,mapMs:null,reconnectMs:null})
  this.diag.values.grid=null
  this.diag.guest()
 }
 sync(){
  const {phase,record:r}=identity.current()
  const eligible=phase==='ready'&&r?.membership_id&&r.user_id&&(residentRole(r)||r.role==='owner')
  const key=eligible?JSON.stringify([r.user_id,r.membership_id,r.role]):phase
  if(this.key===key)return
  this.reset()
  this.key=key
  globalThis.islandChart?.session(eligible?r.membership_id:null)
  if(!eligible){
   this.diag.values.loginMs=null
   // Khách chưa đăng nhập chỉ xem hình ảnh công khai tại cảng.
   if(phase==='visitor'){
    this.guest=true
    this.engine.entities=[this.captain]
    invalidate()
   }
   return
  }
  if(islandData.client?.channel){
   this.lod.start(islandData.client)
   this.engine.car=new CharacterAssetLoader(islandData.client,{banks:this.engine.banks,changed:()=>{this.switcher?.refresh();this.quick?.sync(true);mapMenu.refresh();invalidate()}}).start()
  }
  if(this.engine.car)this.switcher=new CharacterAssets(this,this.engine.car)
  this.diag.joining()
  this.resident=new ResidentSession(this,r)
 }
 enableResident(actor){
  if(!this.resident?.live()||actor.appearanceId!==this.resident.appearance||actor.appearanceId==='NPC_001')throw Error('character')
  this.portrait=createPortrait(()=>this.focus(),null,null,actor.appearanceId)
  if(desktopHUD){
   this.hud=ResidentHUD(this.portrait.group,this.resident,b=>this.link?.send('spirit',b))
   this.characterMenu=characterMenu(this,this.resident)
  }
  this.portrait.group.hidden=true
 }
 connectResident(){
  if(!this.resident?.confirmed||!this.resident.live())return
  this.focusOnJoin=true
  this.join(identity.current().record)
 }
 activate(){this.link?.reverify()}
 join(record){
  this.link=new Link(this,record.user_id)
  this.link.start()
 }
 async loadBanks(){
  if(this.engine.banks.size===appearances.length&&this.engine.homeBank.ready)return
  if(this.loading)return this.loading
  const prepare=async()=>{
   const signal=AbortSignal.timeout(45000)
   const sheets=await Promise.all(appearances.slice(1).map(o=>loadAtlas(o.atlas,signal,false,o.id)))
   await this.engine.prepareMovement()
   for(const sheet of sheets)if(!this.engine.banks.has(sheet.appearanceId))
    this.engine.banks.set(sheet.appearanceId,new FrameBank(sheet))
  }
  this.loading=prepare().finally(()=>{this.loading=null})
  return this.loading
 }
 async verifyMap(map){
  if(!Array.isArray(map?.houses)||!map.version||!Array.isArray(map.signature)||map.signature.length!==5)throw Error('map')
  const g=this.navigation.grid
  const hex=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('')
  const signature=await Promise.all([g.keys,g.links,g.types,g.owners,g.component].map(hex))
  if(this.navigation.stale())throw Error('stale')
  const fields=['ô','liên kết','loại','chủ','vùng']
  const mismatch=fields.filter((_,i)=>signature[i]!==map.signature[i])
  this.diag.values.grid=mismatch.length?'Lệch '+mismatch.join(', '):'Khớp 5/5'
  if(mismatch.length)throw Error('grid')
 }
 get pending(){return this.player?.trip?.pending?this.actor.trip:null}
 model(a,id){
  a.bank=this.engine.banks.get(id);a.atlas=a.bank.atlas;a.offsets=a.atlas.offsets
  a.appearanceId=id;a.motion=a.atlas.motion??a.motion
  a.metresPerUnit=a.height/a.atlas.modelHeight;a.setVisualScale(a.motion.visualScale)
 }

 frame(f){
  const now=performance.now(),first=!this.ready||this.world?.epoch!==f.epoch
  const people=[],next=new Map()
  const ownRow=f.people.find(row=>row[0]===f.own)
  const origin=ownRow?[ownRow[4],ownRow[5]]:null
  this.actions.update(f,this.diag.ping,now)
  if(f.full||f.npcAccess){
   this.talkAllowed=f.npcTalk===true
   this.npcOffers=f.active?f.npcAccess??null:null
  }
  if(!f.active)this.chat.reset()
  for(const [id,rank,model,name,x,y,dir,clip,phase,wait,command,rev,status,run,event,k,fps,walkSpeed,runSpeed,carId,version,scale] of f.people){
   let a=this.roster.get(id)
   if(!a||first){
    a=new CharacterEntity({id,displayName:name,type:'character',height:1.75,position:[x,y],direction:dir},new IdleController(),this.engine.banks.get(model).atlas)
    a.rank=rank
   }
   if(!a.bank||model!==a.appearanceId)this.model(a,model)
   // Giao thức cũ chỉ có mã phòng. ID cá thể mới do máy chủ cấp và không phải ID tài khoản.
   const instance=f.instances?.[id]
   // Nhận dạng cá thể theo máy chủ, cho phép nhiều NPC dùng cùng một mẫu CAR.
   a.npcId=instance?.npcId??null
   a.npcMode=instance?.controlMode??null
   a.occupation=instance?.occupation??''
   a.npcVersion=instance?.version
   a.talkReady=instance?.talkReady;a.talkBusy=instance?.talkBusy
   if(f.npcProfiles||first)a.npcProfile=f.npcProfiles?.[id]
   a.instanceId=instance?.instanceId??id
   a.controllerMode=instance?.controller??(id===f.own&&f.active?'Human':'None')
   a.assetId=instance?.characterId??carId??model
   this.actions.bind(a,this.engine.car)
   a.renderLOD=this.lod.quality(a,id===f.own,[x,y],origin)
   if(this.switcher)this.switcher.sync(a,carId,version,name,scale,id===f.own)
   else a.displayName=name
   const position=[x,y]
   // Animate each authoritative physics substep. Never extrapolate or cut across bends.
   const samples=f.tracks[id]
   if(f.full||!samples?.length||clip==='Idle'||a.position&&dist(a.position,position)>12){
    a.samples=null;a.renderPosition=position
   }else{
    a.samples=[a.position,...samples];a.start=now
    a.renderPosition=a.position
   }
   a.position=position;a.direction=dir;a.state=clip;a.phase=phase
   // Chỉ nội suy hình ảnh. Tọa độ và pha bắt đầu luôn lấy từ máy chủ.
   a.playbackFps=Number.isFinite(fps)&&fps>0&&fps<=(carId?360:a.atlas.fps*3)?fps:0
   if(Number.isFinite(walkSpeed)&&Number.isFinite(runSpeed)&&walkSpeed>0&&runSpeed>0&&
      (a.motion.walkSpeed!==walkSpeed||a.motion.runSpeed!==runSpeed)){
    a.motion={...a.motion,walkSpeed,runSpeed}
   }
   a.wait=wait;a.command=command;a.rev=rev;a.lastEvent={kind:event}
   if(status==='idle')a.trip=null
   else{
    const path=f.routes[id]||(a.pathKey===k&&a.trip?.path)
    if(!path?.length)throw Error('route')
    a.trip={path,run,pending:status==='preview',bay:status==='yield'}
   }
   a.pathKey=k;people.push(a);next.set(id,a)
  }
  this.switcher?.retain(next)
  this.roster=next
  if(f.npcAccess)this.chat.billing()
  if(!next.has(this.watch?.id))this.watch=null
  if(!next.has(this.hover?.id))this.hover=null
  this.world={...f,people}
  this.engine.entities=people
  if(this.actor!==next.get(f.own)){
   this.actor=next.get(f.own);this.camera.free()
   this.camera=new CharacterCameraController(this.actor)
  }
  this.ready=true
  // Apply the login preset once, when this session first controls its resident.
  if(this.focusOnJoin&&f.active&&this.actor){
   if(!draft&&!visiting&&!$('dialog[open]')){
    focusResident(this.camera,'login')
   }
   this.focusOnJoin=false
  }
  this.portrait.sync(this.actor)
  if(!f.active)this.camera.free()
  this.buildings.frame(f)
  this.encounters.frame(f)
  mapMenu.refresh()
  this.renderControls();invalidate()
 }
 renderControls(){
  const online=this.ready&&this.link?.online
  const show=!!(online&&this.link.active)
  if(this.portrait&&this.portrait.group.hidden===show)this.portrait.group.hidden=!show
  this.characterMenu?.sync(show)
  this.hud?.sync(this.actor,show)
  $('#mpTake').hidden=!online||this.link.active||!!(this.world?.instances&&this.actor?.controllerMode!=='Human')
  $('#mpCancel').hidden=!online||!this.player||!(this.player.trip||this.link.intent.pending)
  this.quick?.sync()
  this.encounters.controls()
  this.localSocial.sync()
  if(!this.player&&!this.guest&&!mapMenu.isHouse)mapMenu.close(true)
 }
 empty(){
  this.buildings.reset()
  this.chat.reset();this.localSocial.reset();this.talkAllowed=false;this.npcOffers=null
  this.quick?.reset()
  this.actions.reset()
  mapMenu.close(true)
  this.switcher?.reset()
  this.encounters.reset()
  this.release()
  this.ready=false
  this.actor=this.world=this.hover=this.watch=null
  this.roster.clear()
  this.engine.car?.retain(new Set())
  this.engine.entities=[]
  this.engine.resetViews()
  this.renderControls()
  invalidate()
 }
 portraitURL(a){
  const model=this.engine.car?.getCharacter(a.assetId)
  if(model&&model.metadata?.format!=='diary-atlas-v1'&&!model.metadata?.appearanceId)return
  const asset=appearances.find(o=>o.id===a.appearanceId)
  return asset&&assetUrl(asset.portrait)
 }
 showCaptain(a){inspectCaptain(a)}
 inspect(a){
  this.watch=this.watch===a?null:a
  this.sync();invalidate()
 }
 highlight(a){if(this.hover!==a){this.hover=a;invalidate()}}
 focus(){
  if(!this.canCommand())return
  buildingInteractions.close();if(selected)select(null)
  hoverHouse(null)
  this.encounters.manualCamera();this.link?.unfollow()
  focusResident(this.camera,'find')
 }
 canCommand(){return !this.buildings.own&&!!this.player&&!this.encounters.locked&&!draft&&!visiting&&$('#library').hidden&&!$('dialog[open]')}
 cursor(pt){
  if(!this.canCommand()||this.player.action?.interruptible===false)return 'unavailable'
  const p=worldAt(pt)
  if(groundPace(dist(p,this.actor.position))==='idle')return 'default'
  if(harbour.overShip(pt)||this.engine.occluders.some(o=>polyDist(project(p),o.outline)<=0))return 'unavailable'
  return !this.navigation.stale()&&this.navigation.walkable(p)?'move':'unavailable'
 }
 release(){
  this.link?.unfollow();this.camera?.free();this.approach=null;this.watch=null
 }
 halt(){
  if(!this.player||this.encounters.halt())return
  if(this.player.action)return this.actions.stop(this)
  this.release()
  this.link.intent.halt()
 }
 cancelPreview(){
  if(!this.canCommand()||!this.player.action)return false
  if(this.player.action.interruptible)this.actions.stop(this)
  return true
 }
 destination(pt){
  if(!this.canCommand()||this.player.action?.interruptible===false)return
  const p=worldAt(pt)
  if(groundPace(dist(p,this.actor.position))!=='idle'&&(harbour.overShip(pt)||this.engine.occluders.some(o=>polyDist(project(p),o.outline)<=0))){
   if(!this.player.action)this.halt()
   return notice('Không tìm thấy lối đi phù hợp.')
  }
  if(this.quick&&this.link.pointNow&&this.canRun(null,p)){
   this.release();this.link.intent.push('pointNow',{goal:p,pace:this.quick.pace})
   return
  }
  this.release();this.link.intent.push('point',{goal:p})
 }
 canRun(target,goal){
  if(!this.canCommand()||!this.link.pace||!this.link.pointer||!this.link.outdoors||interiorActive()||
   this.chat.session||this.chat.starting||this.encounters.current||this.encounters.pending||
   this.player.action?.interruptible===false)return false
  if(target)return target!==this.player&&!!target.instanceId&&this.roster.get(target.id)===target
  return !!goal&&!this.navigation.stale()&&this.navigation.walkable(goal)&&groundPace(dist(goal,this.actor.position))!=='idle'
 }
 runTo(target,goal){
  if(!this.canRun(target,goal))return
  this.release()
  const destination=target?{target:target.id,targetInstance:target.instanceId}:{goal}
  this.link.intent.push('pointNow',{...destination,pace:'run'})
 }
 approachSite(site){
  const p=this.navigation.door(site)
  const plan=p&&this.navigation.grid.plan(this.actor.position,p,false)
  this.approach=plan?{...plan,run:false,site}:null
  invalidate();return this.approach
 }
 visitSite(site){
  if(!this.canCommand()||this.player.action?.interruptible===false||(site!=='port'&&!site?.parcel))return
  this.release()
  if(site==='port'&&this.link.pointer)this.link.intent.push('door',{house:'port'})
  else if(site==='port')this.link.intent.push('point',{goal:this.navigation.door('port')})
  else this.link.intent.push('door',{house:site.parcel.parcelId})
 }

 update(dt){
  if(this.guest){
   const before=this.captain.frame
   this.captain.update(dt)
   if(before!==this.captain.frame)invalidate()
   return
  }
  if(!this.ready||!this.link?.online)return
  if(this.navigation.stale()){this.link.restart(false,'STALE');return}
  this.buildings.animate(performance.now())
  this.encounters.scene()
  if(draft||visiting)this.camera.free()
  if(this.approach&&buildingInteractions.target!==this.approach.site&&this.approach.site!=='port')this.approach=null
  const now=performance.now()
  for(const a of this.engine.displayed)if(this.actions.tick(a,now))invalidate()
  for(const a of this.world.people)if(a.playbackFps&&!a.actionArt){
   const frame=a.frame
   a.phase=(a.phase+dt*a.playbackFps)%a.atlas.clips[a.state]
   if(this.engine.displayed.has(a)&&(a.carPack||a.frame!==frame))invalidate()
  }
  for(const a of this.world.people)if(a.samples){
   const step=(performance.now()-a.start)*.03,i=Math.floor(step)
   if(i>=a.samples.length-1){a.samples=null;a.renderPosition=a.position}
   else a.renderPosition=mix(a.samples[i],a.samples[i+1],step-i)
   invalidate()
  }
  if(!(this.camera.mode==='FOLLOW_CHARACTER'&&this.actor?.trip&&this.actor.state==='Idle'))this.camera.update(dt)
 }
 paint(ctx){
  if(!this.ready||this.closed||visiting||draft)return
  const a=this.actor,hot=this.hover||this.watch
  ctx.save()
  ctx.scale(1/camera.scale,1/camera.scale)
  ctx.lineJoin=ctx.lineCap='round'
  const pin=(p,r,color,wait=false)=>{
   const [x,y]=project(p).map(n=>n*camera.scale)
   ctx.beginPath();ctx.ellipse(x,y,r,r*.53,0,0,tau)
   ctx.lineWidth=1.7;ctx.strokeStyle=color;ctx.stroke()
   ctx.fillStyle=color
   if(wait){ctx.fillRect(x-4,y-4,2.5,8);ctx.fillRect(x+1.5,y-4,2.5,8)}
  }

  const remote=b=>{
   if(!b?.trip||b===a||this.filter==='own'||this.filter==='watch'&&hot!==b)return
   const t=b.trip
   ctx.globalAlpha=hot&&hot!==b ? .2 : hot===b?1:.85
   trail(ctx,b.renderPosition||b.position,t.path,0,hot===b?'#83fff3':'#36edda',true,t.pending,hot===b)
   if(b.wait)pin(b.position,13,'#ffac60',true)
  }
  for(const b of this.world.people)if(b!==hot)remote(b)
  remote(hot)
  ctx.restore()
  if(!a)return
  const t=a.trip
  paintRoutes(ctx,a.renderPosition||a.position,t&&!t.pending?{target:t.path.at(-1),path:t.path,index:0}:{},this.pending||this.approach)
  if(a.wait){ctx.save();ctx.scale(1/camera.scale,1/camera.scale);pin(a.position,13,'#ffae4e',true);ctx.restore()}
 }

 destroy(){this.reset();this.quick?.destroy();this.localSocial.destroy();this.encounters.destroy()}
}

export async function start(){
 const home=await loadAtlas(captain.atlas,AbortSignal.timeout(30000),true)
 const engine=new CrowdRenderer(home,[],foreground,actor=>{
  if((actor?.npcId&&engine.control.player||engine.control.encounters.enabled)&&engine.control.actor!==actor)return mapMenu.open(screen(actor.position),{kind:'character',actor})
  if(actor?.npcId||actor?.id==='NPC_001'&&!actor.characterId)inspectCaptain(actor)
  else engine.control.inspect(actor)
 })
 const view=engine.control=new RoomView(engine,home)
 npcSystem=engine
 view.sync()
}

