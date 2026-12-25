const fade=(actor,to,valid)=>new Promise(resolve=>{
 const start=performance.now(),from=actor.carAlpha??1
 function tick(now){
  if(!valid())return resolve(false)
  const k=Math.min(1,Math.max(0,(now-start)/125))
  actor.carAlpha=from+(to-from)*k
  invalidate()
  if(k===1)resolve(true)
  else requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
})

// Mỗi thực thể giữ nguyên bộ ảnh cũ cho tới khi nhận đủ gói mới và khung tin có thẩm quyền.
export class CharacterAssets{
 constructor(view,car){Object.assign(this,{view,car});this.states=new Map()}
 async prepare(c,own,quality){
  const pack=await this.car.prepare(c,quality)
  if(own&&c.avatarUrl)pack.avatar=await this.car.avatar(c).catch(()=>null)
  return pack
 }
 sync(actor,id,version,name,scale,own){
  if(!id){
   this.drop(actor)
   actor.displayName=name
   return
  }
  const state=this.states.get(actor)
  const current=this.car.getCharacter(id)
  const quality=actor.renderLOD??16
  const target=id+'@'+Math.max(version,current?.assetVersion??0)+'@'+quality
  if(state?.target===target){
   state.scale=scale;state.name=name
   if(state.done)actor.displayName=name
   if(state.done&&scale>0&&actor.visualScale!==scale)actor.setVisualScale(scale)
   if(!state.retry||Date.now()<state.retry)return
  }
  const next={target,id,version,name,scale,own,quality}
  clearTimeout(state?.timer)
  this.states.set(actor,next)
  actor.carAlpha=1
  this.apply(actor,next)
 }
 async apply(actor,state){
  const {id,version,own,quality}=state
  const valid=()=>this.states.get(actor)===state
  let pack
  try{
   if((this.car.getCharacter(id)?.assetVersion??0)<version)await this.car.refreshCharacterAssets()
   if(!valid())return
   const c=this.car.getCharacter(id)
   if(!c||c.assetVersion<version||!this.car.renderable(c))throw Error('Chưa đồng bộ')
   pack=await this.prepare(c,own,quality)
   if(!valid())return
   const changing=!!actor.carPack&&actor.characterId!==id
   if(changing&&!(await fade(actor,0,valid)))return
   this.car.drop(actor)
   actor.carPack?.release()
   actor.characterId=id
   actor.carPack=pack
   pack=null
   actor.displayName=state.name
   if(state.scale>0)actor.setVisualScale(state.scale)
   if(own)this.view.portrait.sync(actor)
   state.done=true
   invalidate()
   if(changing)await fade(actor,1,valid)

  }catch{
   if(!valid())return
   actor.carAlpha=1
   state.retry=Date.now()+10000
   state.timer=setTimeout(()=>{if(valid())this.sync(actor,id,version,state.name,state.scale,own)},10100)
  }finally{pack?.release()}
 }
 refresh(){
  this.view.portrait?.refresh?.()
  for(const [a,s] of this.states){
   const c=this.car.getCharacter(s.id)
   if(s.done&&(!c||!this.car.renderable(c))){
    this.drop(a)
    a.displayName=s.name
   }else if(c?.assetVersion>s.version)this.sync(a,s.id,s.version,s.name,s.scale,s.own)
  }
 }
 drop(actor){
  const state=this.states.get(actor)
  if(!state)return
  clearTimeout(state.timer)
  this.states.delete(actor)
  actor.carPack?.release()
  actor.carPack=actor.characterId=null
  actor.carAlpha=1
  actor.setVisualScale(actor.motion.visualScale)
 }
 retain(roster){
  for(const a of this.states.keys())if(roster.get(a.id)!==a)this.drop(a)
 }
 reset(){
  for(const a of this.states.keys())this.drop(a)
 }
}
