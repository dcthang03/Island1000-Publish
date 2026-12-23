// Bảo vệ cả khóa bí danh lẫn khóa clip. Talk là ô giao tiếp của hệ thống.
const reserved=/^(?:idle|walk|run|talk|movement|locomotion|automatic|group|paired|object|building)(?:_|$)|(?:^|_)(?:internal|system|transition)(?:_|$)/
const personal=item=>item.enabled&&[item.actionKey,item.animationKey].every(k=>
 typeof k==='string'&&/^[a-z][a-z0-9_]{0,95}$/.test(k)&&!reserved.test(k))&&!reserved.test(item.category??'')
// Thời gian nguồn tính bằng giây. Mốc từ máy chủ tính bằng mili giây, độc lập đồng hồ hệ điều hành.
export class ActionRegistry{
 constructor(){this.reset()}
 reset(){
  this.catalog=this.epoch=this.offset=null
  this.allowed=new Map()
  this.states=new Map()
  this.enabled=false
 }
 calibrate(time,ping,now=performance.now()){
  if(!this.enabled||!Number.isFinite(time))return
  const sample=time+Math.min(1000,Math.max(0,ping||0)/2)-now
  if(this.offset==null||Math.abs(sample-this.offset)>1000)this.offset=sample
  else this.offset+=Math.max(-8,Math.min(8,(sample-this.offset)*.25))
 }
 update(f,ping,now=performance.now()){
  if(this.epoch!==f.epoch){this.reset();this.epoch=f.epoch}
  if(f.full)this.enabled=f.actionProtocol===1
  if(!this.enabled){this.reset();return}
  this.calibrate(f.time,ping,now)
  if(f.full||f.actionKeys){
   const keys=new Set(f.actionKeys)
   this.catalog=f.actionCatalog
   this.allowed=new Map((f.actionOptions??[]).filter(a=>personal(a)&&keys.has(a.actionKey)).map(a=>[a.actionKey,a]))
  }
  if(!f.actions&&!f.full)return
  const next=new Map()
  for(const [id,s] of Object.entries(f.actions??{})){
   if(s.actorId!==id||s.state==='CANCELLED'||!s.actionInstanceId||!(s.duration>0&&s.playbackSpeed>0&&s.sourceFps>0))continue
   const old=this.states.get(id)
   // Giữ tham chiếu, bộ nhớ tải lỗi và tiến độ qua các snapshot cùng phiên.
   const item=old?.actionInstanceId===s.actionInstanceId?old:{}
   if(!item.revision||s.revision>item.revision)Object.assign(item,s)
   next.set(id,item)
  }
  this.states=next
 }
 bind(actor,loader){
  const s=this.states.get(actor.id)
  const next=s&&s.characterInstanceId===actor.instanceId&&s.characterId===actor.assetId?s:null
  if(next!==actor.action){
   loader?.dropAction(actor)
   actor.action=next
  }
  if(next)this.tick(actor)
 }
 tick(actor,now=performance.now()){
  const s=actor.action
  if(!s)return false
  const time=now+this.offset
  const pos=s.offset+(time-s.anchorAt)*s.playbackSpeed/1000
  s.seconds=Math.max(s.seconds??-Infinity,pos)
  const end=s.endsAt!=null&&time>=s.endsAt||s.limit!=null&&s.seconds>=s.limit
  s.ended=end
  const frame=end||s.seconds<0?-1:Math.floor((s.seconds%s.duration)*s.sourceFps)
  const changed=s.frame!==frame
  s.frame=frame
  return changed
 }
 list(car,actor){
  if(!actor||!car)return []
  const id=actor.assetId,model=car.getCharacter(id)
  if(!this.catalog||model?.status!=='published'||model.enabled===false||model.characterId!==id)return []
  const clips=new Map(car.getAvailableAnimations(id).map(a=>[a.animationKey,a]))
  const rows=[]
  for(const item of this.allowed.values()){
   const clip=clips.get(item.animationKey)
   if(clip?.enabled&&clip.status==='published'&&clip.characterId===id&&clip.directions===16&&
      clip.metadata?.format==='car-atlas-v1'&&clip.pages?.length&&clip.metadata.action!==false&&
      !clip.metadata.system&&!clip.metadata.internal&&clip.metadata.action?.enabled!==false&&
      !clip.metadata.action?.system&&!clip.metadata.action?.internal&&!reserved.test(clip.animationCategory??'')&&
      clip.assetVersion===item.assetVersion&&clip.checksum===item.checksum&&car.hasAnimation(id,item.animationKey))rows.push(item)
  }
  return rows.sort((a,b)=>(a.sortOrder??100)-(b.sortOrder??100)||(a.actionKey<b.actionKey?-1:a.actionKey>b.actionKey?1:0))
 }
 available(v,item){
  const s=v.player?.action
  return v.canCommand()&&v.link.outdoors&&!v.chat?.session&&!v.chat?.starting&&!v.encounters.current&&!v.encounters.pending&&
   (!s||s.interruptible&&item.actionKey!==s.actionKey)
 }
 invoke(v,key,catalog,target){
  const item=this.list(v.engine.car,v.player).find(a=>a.actionKey===key)
  if(catalog!==this.catalog||!item||!this.available(v,item))return
  const request={actionKey:key,catalog}
  if(target&&target!==v.player){
   if(v.roster.get(target.id)!==target)return
   // Máy chủ lấy tọa độ mới nhất khi bắt đầu động tác, kể cả khi đích đã di chuyển.
   if(v.link.hud===2)request.look=[target.id,target.instanceId,target.assetId]
   else v.link.face(target.position)
  }
  v.link.intent.clear()
  v.link.send('actionStart',request)
 }
 stop(v){
  const s=v.player?.action
  if(!s||v.switcher?.busy||!s.interruptible&&(!s.loop||s.limit!=null))return false
  v.link.send('actionStop',{actionInstanceId:s.actionInstanceId})
  return true
 }
}
