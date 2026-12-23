import {CharacterAssetLoader} from '../car.js'
import {loadAtlas,FrameBank} from '../engine.js?v=072394bd5773ae48'
import {captain,foreground,makeCaptain} from '../captain.js?v=54806c9308f7bb0a'
import {CharacterCameraController} from '../owner/camera.js?v=f01162c313c95726'
import {NavigationController} from '../owner/navigation.js?v=a3a85b3e990ad482'
import {zone} from '../owner/rules.js?v=319cf9f418560d6a'
import {createPortrait,appearances} from '../owner/portrait.js?v=0d44c18458d4d55c'
import {paintRoutes,trail} from '../owner/route-preview.js?v=5d5a8816e999e094'
import {CrowdRenderer} from './renderer.js?v=ee412267a1b26885'
import {CharacterEntity,IdleController} from '../character.js?v=013605594ba1a8c5'
import {ResidentSession} from '../resident-session.js?v=fea5b364f3234b22'
import {preferenceStore} from '../owner/preferences.js?v=e353460ef62297e5'
import {inspect as inspectCaptain} from '../preview.js?v=ce18a763c87001aa'
import {Encounters} from './meet.js?v=b2ba7b25679ba300'
import {Link} from './link.js?v=a6c78b98b11d2756'

class RoomView{
 navigation=new NavigationController()
 filter='all'
 roster=new Map()
 constructor(engine,home){
  this.engine=engine
  this.captain=makeCaptain(0,home)
  this.captain.bank=engine.homeBank
  this.camera=new CharacterCameraController(null)
  this.diag=mpInfo
  this.encounters=new Encounters(this)
  $('#mpTake').onclick=()=>this.link?.send('take')
  $('#mpCancel').onclick=()=>this.halt()
  document.addEventListener('visibilitychange',()=>{
   this.engine.last=0
   if(!document.hidden)this.link?.resume()
  })
  addEventListener('pagehide',()=>this.reset())
  addEventListener('pageshow',e=>{
   if(!e.persisted)return
   this.sync()
   this.link?.resume()
  })
 }
 get player(){return this.link?.online&&this.link.active&&this.ready?this.actor:null}
 hasControl(){return !!this.player}
 loginTime(start){this.diag.duration('loginMs',start)}
 reset(){
  this.engine.car?.dispose()
  this.engine.car=null
  this.link?.dispose()
  this.link=null
  this.empty()
  this.resident?.destroy()
  this.store?.close()
  this.portrait?.destroy()
  this.portrait=this.resident=this.store=this.key=this.choice=null
  this.guest=false
  this.focusOnJoin=false
  this.saving=false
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
  if(!eligible){
   this.diag.values.loginMs=null
   // The original, non-controllable harbour NPC is visible only to visitors.
   if(phase==='visitor'){
    this.guest=true
    this.engine.entities=[this.captain]
    invalidate()
   }
   return
  }
  if(islandData.client?.channel){
   this.engine.car=new CharacterAssetLoader(islandData.client,{changed:()=>invalidate()}).start()
  }
  const owner=r.role==='owner'
  this.diag.joining()
  if(!owner){
   this.resident=new ResidentSession(this,r)
   return
  }
  const store=this.store=preferenceStore(islandData.client,r.membership_id,r.user_id)
  this.portrait=createPortrait(()=>this.focus(),opt=>{
   if(this.store!==store||!this.canCommand()||this.saving)return
   this.choice=opt.id
   this.portrait.sync({appearanceId:opt.id})
   notice('Chọn Đặt làm mặc định để áp dụng nhân vật trên đảo.')
  },()=>this.saveDefault(store))
  this.portrait.group.hidden=true
  store.read().then(id=>{
   if(this.store===store)this.portrait.preference('ready',id)
  },()=>{if(this.store===store)this.portrait.preference('offline')})
  this.join(r)
 }
 async saveDefault(store){
  if(this.store!==store||!this.canCommand()||this.saving)return
  const selectedId=this.choice||this.actor.appearanceId
  this.saving=true
  this.portrait.preference('saving')
  try{
   const id=await trackWrite(()=>store.save(selectedId))
   if(this.store!==store)return
   this.choice=null
   this.portrait.preference('ready',id)
   this.portrait.close()
   this.link.reverify()
  }catch{
   if(this.store===store){
    this.portrait.preference('uncertain')
   }
  }finally{if(this.store===store)this.saving=false}
 }
 enableResident(actor){
  if(!this.resident?.live()||actor.appearanceId!==this.resident.appearance||actor.appearanceId==='NPC_001')throw Error('character')
  this.portrait=createPortrait(()=>this.focus(),opt=>this.resident?.change(opt),null,actor.appearanceId)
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
  for(const [id,rank,model,name,x,y,dir,clip,phase,wait,command,rev,status,run,event,k,fps,walkSpeed,runSpeed] of f.people){
   let a=this.roster.get(id)
   if(!a||first){
    a=new CharacterEntity({id,displayName:name,type:model==='NPC_001'?'npc':'resident',height:1.75,position:[x,y],direction:dir},new IdleController(),this.engine.banks.get(model).atlas)
    a.rank=rank
   }
   if(!a.bank||model!==a.appearanceId)this.model(a,model)
   a.displayName=name
   const position=[x,y]
   // Animate each authoritative physics substep. Never extrapolate or cut across bends.
   const samples=f.tracks[id]
   if(f.full||!samples?.length||clip==='Idle'){
    a.samples=null;a.renderPosition=position
   }else{
    a.samples=[a.position,...samples];a.start=now
    a.renderPosition=a.position
   }
   a.position=position;a.direction=dir;a.state=clip;a.phase=phase
   // Chỉ nội suy hình ảnh. Tọa độ và pha bắt đầu luôn lấy từ máy chủ.
   a.playbackFps=Number.isFinite(fps)&&fps>=a.atlas.fps*.25&&fps<=a.atlas.fps*3?fps:0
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
  this.roster=next
  if(!next.has(this.watch?.id))this.watch=null
  if(!next.has(this.hover?.id))this.hover=null
  this.world={...f,people}
  this.engine.entities=people
  if(this.actor!==next.get(f.own)){
   this.actor=next.get(f.own);this.camera.free()
   this.camera=new CharacterCameraController(this.actor)
   if(this.focusOnJoin&&f.active&&!draft&&!visiting&&!$('dialog[open]'))this.camera.focus()
   this.focusOnJoin=false
  }
  if(!this.choice)this.portrait.sync(this.actor)
  if(!f.active)this.camera.free()
  this.ready=true
  this.encounters.frame(f)
  this.renderControls();invalidate()
 }
 renderControls(){
  const online=this.ready&&this.link?.online
  if(this.portrait)this.portrait.group.hidden=!online||!this.link.active
  $('#mpTake').hidden=!online||this.link.active
  $('#mpCancel').hidden=!online||!this.player||!(this.player.trip||this.link.intent.pending)
  this.encounters.controls()
 }
 empty(){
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
 inspect(a){
  this.watch=this.watch===a?null:a
  this.sync();invalidate()
 }
 highlight(a){if(this.hover!==a){this.hover=a;invalidate()}}
 focus(){
  if(!this.canCommand())return
  buildingInteractions.close();if(selected)select(null)
  hoverHouse(null);this.camera.focus()
 }
 canCommand(){return !!this.player&&!this.encounters.locked&&!draft&&!visiting&&$('#library').hidden&&!$('dialog[open]')}
 groundZone(pt){return this.actor?zone(dist(worldAt(pt),this.actor.position)):''}
 cursor(pt){return this.canCommand()?this.groundZone(pt)==='turn'?'alias':'crosshair':''}
 release(){
  this.link?.unfollow();this.camera?.free();this.approach=null;this.watch=null
 }
 halt(){
  if(!this.player||this.encounters.halt())return
  this.release()
  this.link.intent.halt()
 }
 cancelPreview(){return false}
 destination(pt){
  if(!this.canCommand())return
  const p=worldAt(pt)
  if(this.groundZone(pt)!=='turn'&&(harbour.overShip(pt)||this.engine.occluders.some(o=>polyDist(project(p),o.outline)<=0))){
   this.halt();return notice('Không tìm thấy lối đi phù hợp.')
  }
  this.release();this.link.intent.push('point',{goal:p})
 }
 approachSite(site){
  const p=this.navigation.door(site)
  const plan=p&&this.navigation.grid.plan(this.actor.position,p,false)
  this.approach=plan?{...plan,run:plan.length>12,site}:null
  invalidate();return this.approach
 }
 visitSite(site){
  if(!this.canCommand()||(site!=='port'&&!site?.parcel))return
  this.release()
  if(site==='port')this.link.intent.push('point',{goal:this.navigation.door('port')})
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
  this.encounters.scene()
  if(draft||visiting)this.camera.free()
  if(this.choice&&this.portrait.group.querySelector('#characterChoices').hidden&&!this.saving){
   this.choice=null
   this.portrait.sync(this.actor)
  }
  if(this.approach&&buildingInteractions.target!==this.approach.site&&this.approach.site!=='port')this.approach=null
  for(const a of this.world.people)if(a.playbackFps){
   const frame=a.frame
   a.phase=(a.phase+dt*a.playbackFps)%a.atlas.clips[a.state]
   if(a.frame!==frame)invalidate()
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

 destroy(){this.reset();this.encounters.destroy()}
}

export async function start(){
 const home=await loadAtlas(captain.atlas,AbortSignal.timeout(30000),true)
 const engine=new CrowdRenderer(home,[],foreground,actor=>{
  if(engine.control.encounters.inspect(actor))return
  if(actor?.appearanceId==='NPC_001')inspectCaptain(actor)
  else engine.control.inspect(actor)
 })
 const view=engine.control=new RoomView(engine,home)
 npcSystem=engine
 view.sync()
}
