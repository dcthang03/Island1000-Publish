// Chỉ đọc danh mục đã có trong bộ nhớ. Một khóa cần cả quyền từ phòng và bộ xử lý tương ứng.
const locomotion=new Set(['idle','walk','run'])
export class ActionRegistry{
 handlers=new Map()
 allowed=new Set()
 register(actionKey,run){
  if(typeof run==='function')this.handlers.set(actionKey,run)
 }
 update(frame){
  if(frame.full)this.allowed=new Set(Array.isArray(frame.actionKeys)?frame.actionKeys:[])
 }
 list(car,actor){
  const id=actor?.assetId??actor?.characterId
  const model=car?.getCharacter(id)
  if(!model||model.status!=='published'||model.enabled===false)return []
  const rows=[]
  for(const clip of car.getAvailableAnimations(id)){
   const key=clip.animationKey
   if(!key||locomotion.has(key.toLowerCase())||!clip.enabled||clip.status!=='published'||
      !clip.pages?.length||!car.hasAnimation(id,key))continue
   const meta=clip.metadata?.action??clip.metadata??{}
   const actionKey=meta.actionKey??clip.actionKey??key
   if(meta.enabled===false||!this.allowed.has(actionKey)||!this.handlers.has(actionKey))continue
   rows.push({actionKey,animationKey:key,displayName:meta.displayName??clip.displayName??clip.animationName??key,
    icon:meta.icon??clip.icon,category:meta.category??clip.category??'action',
    sortOrder:meta.sortOrder??clip.sortOrder??100,duration:meta.duration??clip.duration,
    loop:meta.loop??clip.loop??false,interruptible:meta.interruptible??clip.interruptible??true})
  }
  return rows.sort((a,b)=>a.sortOrder-b.sortOrder||a.displayName.localeCompare(b.displayName,'vi'))
 }
 invoke(view,key){
  if(!view.canCommand())return
  const action=this.list(view.engine.car,view.player).find(a=>a.actionKey===key)
  if(action)this.handlers.get(key)(view,action)
 }
}
