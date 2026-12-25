// HOUSE-ENTER-01. Occupancy comes from the same ordered room frames as motion.
// The client announces visible parcels, never a character position or permission.
export class BuildingView {
 constructor(view){this.view=view;this.rows=new Map();this.reset()}
 reset(){
  clearTimeout(this.timer);this.timer=null
  document.body.removeAttribute('data-in-house')
  this.hidden=new Set()
  this.keys=null;this.requested=null;this.visible=null;this.own=null
  this.allowed=new Set();this.people=new Map()
  for(const row of this.rows.values())row.remove()
  this.rows.clear();this.leave?.remove();this.leave=null
 }
 canEnter(e){
  const v=this.view
  return !this.own&&this.allowed.has(e.parcel.parcelId)&&v.canCommand()&&v.link.outdoors&&!v.chat.session&&!v.player.action
 }
 send(e){
  const v=this.view
  if(!v.player)return
  if(this.own?.state==='INSIDE_BUILDING'){
   if(!e||this.own.key===e.parcel.parcelId)v.link.send('building',{task:'exit'})
  }else if(e&&this.canEnter(e)){
   v.link.intent.clear();v.release()
   v.link.send('building',{task:'enter',house:e.parcel.parcelId})
  }
 }
 frame(f){
  const v=this.view
  if(f.full){this.requested=null;this.keys=null}
  if(f.entry)this.allowed=new Set(f.entry)
  if(f.sheltered)this.hidden=new Set(f.sheltered)
  if(f.occupants)this.people=new Map(f.occupants.map(x=>[x.id,x]))
  if(f.full&&!f.entry){this.reset();return}
  if(!this.keys&&!f.entry)return
  this.keys=true
  const time=performance.now()
  for(const a of v.world.people){
   const group=this.people.get(a.id)
   const state=group?.state??(this.hidden.has(a.id)?'INSIDE_BUILDING':'OUTSIDE')
   if(a.occupancy!==state||f.full){
    a.occupancy=state
    a.buildingFade=group?.duration?{at:time-Math.max(0,f.time-group.start),ms:group.duration}:null
    a.houseAlpha=state==='INSIDE_BUILDING'?0:1
    if(state!=='OUTSIDE')v.encounters.clouds?.remove(a.id)
   }
  }
  const prior=this.own
  this.own=this.people.get(f.own)
  document.body.toggleAttribute('data-in-house',!!this.own)
  if(this.own&&!prior){
   v.release();mapMenu.close(true);buildingInteractions.close()
   if(!nightCamera.locked)nightCamera.setLevel(nightCamera.limit(zoomLevelAt(camera.scale)||3))
  }
  const site=this.own&&entries.find(e=>e.parcel.parcelId===this.own.key)
  if(v.actor)v.actor.buildingFocus=site
  if(prior&&!this.own&&v.actor)nightCamera.center=null
  if(this.own?.state==='INSIDE_BUILDING'&&f.active){
   if(!this.leave){
    const b=this.leave=document.createElement('button')
    b.type='button';b.id='houseLeave'
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M11 3H4v18h7M10 12h11m-5-5 5 5-5 5"/></svg><span></span>'
    b.onclick=()=>this.send()
    document.body.append(b)
   }
   const label=islandLocale.text('Ra khỏi nhà')
   if(this.leave.lastChild.textContent!==label)this.leave.lastChild.textContent=label
  }else{this.leave?.remove();this.leave=null}
  if(f.occupants||f.full)this.badges()
  this.animate(time)
 }
 animate(time){
  for(const row of this.people.values()){
   const a=this.view.roster.get(row.id),fade=a?.buildingFade
   if(!fade||row.state==='INSIDE_BUILDING')continue
   const delta=Math.min(1,Math.max(0,(time-fade.at)/fade.ms))
   a.houseAlpha=row.state==='ENTERING_BUILDING'?1-delta:delta
   if(delta===1)a.buildingFade=null
   invalidate()
  }
 }
 badges(){
  const groups=new Map()
  for(const {id,key,badge} of this.people.values()){
   const actor=this.view.roster.get(id)
   if(!actor||!badge||!key)continue
   if(!groups.has(key))groups.set(key,{badge,actors:[]})
   groups.get(key).actors.push(actor)
  }
  for(const [key,el] of this.rows)if(!groups.has(key)){el.remove();this.rows.delete(key)}
  for(const [key,{actors,badge}] of groups){
   const [size,x,y,limit,names]=badge
   const row=this.rows.get(key)??document.createElement('div')
   row.className='houseGuests';row.replaceChildren()
   row.style.setProperty('--badge',size+'px')
   row.shift=[x,y];row.hidden=true
   for(const actor of actors.slice(0,limit)){
    const b=document.createElement('button'),img=new Image()
    b.type='button';img.alt=''
    const car=this.view.engine.car,model=car?.getCharacter(actor.assetId)
    const fallback=this.view.portraitURL(actor)
    if(fallback)img.src=fallback
    if(model?.avatarUrl)car.avatar(model).then(url=>{if(url&&img.isConnected)img.src=url},()=>{})
    b.append(img);b.setAttribute('aria-label',names?actor.displayName:islandLocale.text('Đang ở trong nhà'))
    if(names){
     const name=document.createElement('span')
     name.textContent=actor.displayName;b.append(name)
     b.onclick=()=>{for(const el of row.children)if(el!==b)el.removeAttribute('data-open');b.toggleAttribute('data-open')}
    }else b.disabled=true
    row.append(b)
   }
   if(actors.length>limit){
    const n=document.createElement('strong');n.textContent='+'+(actors.length-limit);row.append(n)
   }
   if(!row.isConnected)document.querySelector('#stage').append(row)
   this.rows.set(key,row)
  }
 }
 layout(){
  const v=this.view
  if(!this.keys||!v.link.online)return
  const {ox,oy,scale,w,h}=panels()[0],keys=[]
  const map=renderer.slots[0]?.houseMap
  if(!map)return
  for(const row of this.rows.values())if(!row.hidden&&!map.has(row.site))row.hidden=true
  for(const [e,item] of map){
   const key=e.parcel.parcelId,row=this.rows.get(key)
   const left=ox+item.x*scale,top=oy+item.y*scale
   const shown=!visiting&&!draft&&left<w&&left+item.w*scale>=0&&top<h&&top+item.h*scale>=0
   if(shown)keys.push(key)
   if(!row)continue
   row.site=e;row.hidden=!shown
   if(!shown)continue
   const frame=houseFrame(e)
   const x=ox+(frame.left+frame.right)*scale/2+row.shift[0]
   const y=oy+frame.top*scale+row.shift[1]
   row.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)'
  }
  const next=keys.slice(0,56).join(',')
  if(next===this.requested)return
  this.requested=next
  if(!this.timer)this.timer=setTimeout(()=>{
   this.timer=null
   const l=v.link
   if(l.online&&this.keys)l.post(l.ws,{op:'buildingView',epoch:l.epoch,seat:l.seat,keys:this.requested?this.requested.split(','):[]})
  },120)
 }
}
