import {createPortrait,switchIcon} from '../owner/portrait.js?v=1db774875349e898'

// Ảnh chân dung và tên đều đến từ CAR. Chỉ tạo bộ chọn trong phiên Owner.
export function ownerPortrait(view){
 const base=createPortrait(()=>view.focus(),null,null,view.captain.appearanceId)
 const {group,portrait}=base,life=new AbortController(),{signal}=life
 const button=document.createElement('button'),panel=document.createElement('div')
 const title=document.createElement('div'),status=document.createElement('small')
 button.type='button';button.className=panel.className='glass'
 button.id='characterSwitch';panel.id='characterChoices'
 button.title=title.textContent='Đổi nhân vật'
 button.setAttribute('aria-label',button.title)
 button.setAttribute('aria-controls',panel.id)
 button.innerHTML=switchIcon
 panel.setAttribute('role','group')
 panel.setAttribute('aria-label',button.title)
 status.setAttribute('role','status')
 group.append(button,panel)
 group.hidden=true
 let active,enabled=false,busy=false,signature
 const close=()=>{panel.hidden=true;button.setAttribute('aria-expanded','false')}
 close()
 const paint=()=>{
  button.disabled=!enabled||busy
  panel.setAttribute('aria-busy',String(busy))
  for(const row of panel.querySelectorAll('button')){
   row.setAttribute('aria-pressed',String(row.dataset.id===active))
   row.disabled=busy||!enabled||row.dataset.id===active
  }
 }
 function refresh(){
  const car=view.engine.car
  if(panel.hidden||!car||signal.aborted)return
  const choices=car.choices()
  const current=JSON.stringify(choices.map(c=>[c.characterId,c.assetVersion]))
  if(current===signature)return
  signature=current
  panel.replaceChildren(title)
  for(const c of choices){
   const row=document.createElement('button'),img=new Image(),label=document.createElement('span')
   row.type='button';row.dataset.id=c.characterId
   img.alt='';img.draggable=false
   label.textContent=c.characterName
   row.append(img,label)
   panel.append(row)
   car.avatar(c).then(url=>{if(row.isConnected)img.src=url},()=>{
    if(row.isConnected){img.hidden=true;row.title='Chưa tải được ảnh. Chọn để thử lại.';signature=null}
   })
   row.onclick=()=>view.switcher.choose(c)
  }
  panel.append(status)
  if(!busy)status.textContent=choices.length?'':'Chưa có nhân vật đủ điều kiện.'
  paint()
 }
 button.onclick=()=>{
  if(!panel.hidden)return close()
  panel.hidden=false;button.setAttribute('aria-expanded','true')
  refresh()
  view.engine.car?.refresh()
 }
 document.addEventListener('pointerdown',e=>{if(!group.contains(e.target))close()},{capture:true,signal})
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();close();button.focus({preventScroll:true})}
 },{capture:true,signal})
 paint()
 return {group,refresh,close,
  available(value){if(enabled===value)return;enabled=value;if(!enabled)close();paint()},
  busy(value,message=''){busy=value;status.textContent=message;paint()},
  sync(a){
   if(!a.carPack||active===a.characterId&&portrait.src===a.carPack.avatar)return
   active=a.characterId
   portrait.src=a.carPack.avatar
   portrait.alt=a.displayName
   paint()
  },
  destroy(){life.abort();base.destroy()}
 }
}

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
export class CharacterSwitch{
 constructor(view,car,owner){
  Object.assign(this,{view,car,owner})
  this.states=new Map()
 }
 get busy(){return !!this.pending}
 async prepare(c,own){
  const avatar=own&&this.owner?await this.car.avatar(c):null
  const pack=await this.car.prepare(c)
  pack.avatar=avatar
  return pack
 }
 async choose(c){
  const v=this.view,l=v.link
  if(!this.owner||this.busy||!this.enabled||!v.canCommand()||c.characterId===v.actor.characterId)return
  const request=this.pending={seat:l.seat,actor:v.actor,id:c.characterId}
  v.release()
  l.intent.halt()
  v.portrait.busy(true,'Đang tải '+c.characterName+'…')
  try{
   const pack=await this.prepare(c,true)
   if(request!==this.pending){pack.release();return}
   request.pack=pack
   if(v.player!==request.actor||l.seat!==request.seat||!l.online||v.encounters.locked)throw Error('Phiên thay đổi')
   request.seq=l.send('carSwitch',{characterId:pack.id,assetVersion:pack.version})
   if(!request.seq)throw Error('Mất kết nối')
   request.timer=setTimeout(()=>{if(request===this.pending)this.finish(false)},15000)
  }catch{if(this.pending===request)this.finish(false)}
 }
 result(f){
  const r=this.pending
  if(!r||r.seq!==f.seq)return false
  if(!f.ok)this.finish(false)
  else if(r.rendered)this.finish(true)
  else r.confirmed=true
  return true
 }
 finish(ok){
  const r=this.pending
  if(!r)return
  clearTimeout(r.timer)
  r.pack?.release()
  this.pending=null
  this.view.portrait?.busy(false,ok?'':'Chưa đổi được nhân vật. Hãy thử lại.')
  if(ok)this.view.portrait?.close()
 }
 control(f){
  if(!this.owner)return
  if(f.full)this.enabled=f.carSwitch===true
  if(this.pending&&(!f.active||this.pending.seat!==f.seat))this.finish(false)
  this.view.portrait.available(this.enabled&&f.active)
 }
 sync(actor,id,version,name,scale,own){
  if(!id){
   this.drop(actor)
   actor.displayName=name
   return
  }
  const state=this.states.get(actor)
  const current=this.car.getCharacter(id)
  const target=id+'@'+Math.max(version,current?.assetVersion??0)
  if(state?.target===target){
   state.scale=scale;state.name=name
   if(state.done&&scale>0&&actor.visualScale!==scale)actor.setVisualScale(scale)
   if(!state.retry||Date.now()<state.retry)return
  }
  const next={target,id,version,name,scale,own}
  clearTimeout(state?.timer)
  this.states.set(actor,next)
  actor.carAlpha=1
  this.apply(actor,next)
 }
 async apply(actor,state){
  const {id,version,own}=state
  const valid=()=>this.states.get(actor)===state
  let pack
  try{
   if((this.car.getCharacter(id)?.assetVersion??0)<version)await this.car.refreshCharacterAssets()
   if(!valid())return
   const c=this.car.getCharacter(id)
   if(!c||c.assetVersion<version||!this.car.choices().includes(c))throw Error('Chưa đồng bộ')
   const r=this.pending
   if(own&&r?.id===id&&r.pack?.version===c.assetVersion){pack=r.pack;r.pack=null}
   else pack=await this.prepare(c,own)
   if(!valid())return
   const changing=!!actor.carPack&&actor.characterId!==id
   if(changing&&!(await fade(actor,0,valid)))return
   this.car.drop(actor)
   actor.carPack?.release()
   actor.characterId=id
   actor.carPack=pack
   pack=null
   actor.displayName=c.characterName
   if(state.scale>0)actor.setVisualScale(state.scale)
   if(own&&this.owner)this.view.portrait.sync(actor)
   state.done=true
   invalidate()
   if(changing)await fade(actor,1,valid)
   if(valid()&&own&&r&&r===this.pending&&id===r.id){
    r.rendered=true
    if(r.confirmed)this.finish(true)
   }
  }catch{
   if(!valid())return
   actor.carAlpha=1
   state.retry=Date.now()+10000
   if(own&&this.pending?.id===id)this.finish(false)
   state.timer=setTimeout(()=>{if(valid())this.sync(actor,id,version,state.name,state.scale,own)},10100)
  }finally{pack?.release()}
 }
 refresh(){
  this.view.portrait?.refresh?.()
  for(const [a,s] of this.states){
   const c=this.car.getCharacter(s.id)
   if(s.done&&(!c||!this.car.choices().includes(c))){
    this.drop(a)
    a.displayName=this.view.captain.displayName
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
  this.finish(false)
  for(const a of this.states.keys())this.drop(a)
 }
}
