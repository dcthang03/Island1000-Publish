import {node,anchor,outdoors} from './social-ui.js?v=4732ba08501ebbf8'

const overlap=(a,b)=>a.left<b.right+6&&a.right>b.left-6&&a.top<b.bottom+5&&a.bottom>b.top-5
const now=()=>islandClock.read()?.serverTime??Date.now()

// One composer; a new meeting always starts in private mode.
export function talkMode(parent,view,onChange){
 const root=node(parent,'div','talkMode')
 const picker=node(root,'select')
 picker.setAttribute('aria-label','Chế độ hội thoại')
 for(const [value,title] of [['private','Riêng tư / Private'],['public','Chat gần / Nearby']]){
  const option=node(picker,'option','',title)
  option.value=value
 }
 const note=node(root,'small')
 note.setAttribute('aria-live','polite')
 let paired=false,last=null
 const refresh=()=>{
  const c=view.encounters?.clouds.cfg,publicOK=c?.enabled&&c.public
  picker.firstChild.disabled=!paired
  picker.lastChild.disabled=paired&&!publicOK
  picker.disabled=!paired
  if(!paired)picker.value='public'
  else if(!publicOK)picker.value='private'
  const en=islandLocale.lang==='en',pub=picker.value==='public'
  note.textContent=pub?(en?'Nearby characters can read this.':'Nhân vật xung quanh có thể đọc.'):(en?'Only your conversation partner receives this.':'Chỉ người đang trò chuyện nhận tin.')
  if(last!==picker.value){last=picker.value;onChange?.()}
 }
 picker.onchange=refresh
 refresh()
 return {root,refresh,setPair(value){paired=value;picker.value=value?'private':'public';refresh()},get value(){return picker.value}}
}

// Ground axes are metres. The projected basis has lengths √2 and .53√2.
export function footprint(width,height,scale,x,y,distance){
 const k=scale*Math.SQRT2,left=x/k,right=(width-x)/k,up=y/(.53*k),down=(height-y)/(.53*k)
 const corners=[Math.hypot(left,up),Math.hypot(right,up),Math.hypot(right,down),Math.hypot(left,down)]
 const far=Math.max(...corners)
 return {width:left+right,depth:up+down,area:(left+right)*(up+down),left,right,up,down,corners,far,range:Math.min(far,distance)}
}

export class SpeechClouds{
 entries=new Map()
 constructor(encounters){this.owner=encounters}
 configure(f){
  if(this.island===f.island&&this.revision>f.revision)return
  if(this.island!==f.island||this.revision!==f.revision)this.clear()
  this.island=f.island;this.revision=f.revision;this.cfg=f.settings
  this.owner.view.localSocial?.chat?.visibility?.refresh()
  this.last=null
  invalidate()
 }
 remove(id){
  const item=this.entries.get(id)
  if(!item)return
  clearTimeout(item.timer)
  // A removed element can otherwise stay alive on the animation timeline.
  item.animation.cancel()
  item.el.remove()
  this.entries.delete(id)
 }
 clear(){
  for(const id of this.entries.keys())this.remove(id)
  clearTimeout(this.flush);this.flush=null;this.last=null
  this.debug?.remove();this.debug=null
 }
 disconnect(){
  this.clear();this.cfg=this.revision=this.island=null
 }
 matches(f){
  const v=this.owner.view,a=v.roster.get(f.speaker)
  return this.cfg?.enabled&&this.cfg[f.visibility]&&this.island===f.island&&this.revision===f.revision&&
   (f.visibility==='public'||f.visibility==='private'&&f.participant)&&a&&v.actor&&v.player&&
   f.instance===a.instanceId&&outdoors()&&f.interior===null&&f.floor===null
 }
 prune(){
  for(const [id,{f}] of this.entries)if(!this.matches(f)||now()>=f.expiresAt)this.remove(id)
 }
 show(f){
  if(!this.matches(f)||!f.text||!Number.isFinite(f.startAt)||!Number.isFinite(f.expiresAt))return
  const id=f.speaker,prior=this.entries.get(id)?.f
  const elapsed=Math.max(0,Math.max(now(),f.serverTime)-f.startAt),duration=f.expiresAt-f.startAt
  if(duration<=elapsed||duration>30000||prior?.messageId===f.messageId||
   prior&&prior.expiresAt>now()&&(prior.startAt>f.startAt||prior.participant&&!f.participant))return
  this.owner.view.localSocial?.hear(f)
  this.remove(id)
  const c=this.cfg
  // #stage is the world layer. Adaptive HUD may independently mute the chat.
  const el=node($('#stage'),'div','ghCloud')
  el.translate=false;el.dataset.tail=c.tail;el.dataset.style=f.kind==='npc'?c.npcStyle:c.residentStyle
  el.setAttribute('aria-label',this.owner.view.roster.get(id).displayName)
  Object.assign(el.style,{backgroundColor:c.background+Math.round(c.opacity*255).toString(16).padStart(2,'0'),
   color:c.text,fontSize:c.font+'px',maxWidth:'min('+c.width+'px, calc(100vw - 16px))',
   border:c.stroke+'px solid '+c.border,borderRadius:c.radius+'px',
   boxShadow:'0 4px 14px rgba(24,38,41,'+c.shadow+')'})
  const words=node(el,'div','ghWords')
  for(const line of f.text.split('\n').slice(0,c.lines))node(words,'span','',line)
  const animation=el.animate([{opacity:0},{opacity:1,offset:c.fadeIn/duration},
   {opacity:1,offset:1-c.fadeOut/duration},{opacity:0}],{duration,fill:'both'})
  animation.currentTime=elapsed
  const timer=setTimeout(()=>{if(this.entries.get(id)?.el===el){this.remove(id);this.place()}},duration-elapsed)
  this.entries.set(id,{el,timer,f,words,animation})
  this.place()
 }
 view(){
  const v=this.owner.view,p=v.link,c=this.cfg
  if(!c||!p?.online||!v.actor)return
  const {w,h}=mapViewport,[x,y]=camera.pos
  const level=nightCamera.locked?nightCamera.level:zoomLevelAt(camera.scale)||nightCamera.level
  const free=!nightCamera.locked
  const debug=c.debug&&identity.current()?.record?.role==='owner'
  const marker=debug?screen(v.actor.renderPosition||v.actor.position):null
  const sample=debug?[camera.scale.toFixed(3),...marker.map(Math.round)].join(','):''
  const key=[w,h,level,sample,free,free&&Math.round(x*4),free&&Math.round(y*4),p.control,p.seat,p.active,p.outdoors].join('/')
  if(this.last!==key&&p.active&&p.outdoors&&p.ws?.readyState===1){
   const t=performance.now()
   if(!free&&!debug||!this.last||t-this.sentAt>=200){
    this.last=key;this.sentAt=t
    clearTimeout(this.flush);this.flush=null
    const data={op:'speechView',seat:p.seat,epoch:p.epoch,w,h,x,y,level}
    if(debug){
     const [px,py]=marker
     Object.assign(data,{px,py,scale:camera.scale})
    }
    p.post(p.ws,data)
   }else if(!this.flush)this.flush=setTimeout(()=>{this.flush=null;invalidate()},205)
  }
  if(!debug||!outdoors()){
   this.debug?.remove();this.debug=null;return
  }
  const [px,py]=screen(v.actor.renderPosition||v.actor.position)
  const d=footprint(w,h,camera.scale,px,py,c.distance)
  const fixed=n=>n.toFixed(1)
  const value='Z'+level+' · '+fixed(d.width)+' × '+fixed(d.depth)+' m · '+fixed(d.area)+' m²\n'+
   '← '+fixed(d.left)+'   ↑ '+fixed(d.up)+'   → '+fixed(d.right)+'   ↓ '+fixed(d.down)+' m\n'+
   '↖ ↗ ↘ ↙   '+d.corners.map(fixed).join(' / ')+' m\n'+
   'Xa nhất '+fixed(d.far)+' m · Public '+fixed(c.enabled&&c.public?d.range:0)+' m'
  this.debug??=node($('#stage'),'div','speechDebug')
  if(this.debug.textContent!==value)this.debug.textContent=value
 }
 place(){
  this.view()
  if(!this.entries.size)return
  const owner=this.owner,v=owner.view,c=this.cfg,used=[],items=[]
  this.prune()
  if(!this.entries.size)return
  const {w:width,h:height}=mapViewport
  const area=v.chat?.phone?.active?v.chat.phone.area:null
  const minX=area?area.left+4:8,maxX=area?area.right-7:width-8
  const minY=area?area.top+2:7,maxY=area?area.bottom-10:height-10
  const short=area&&maxY-minY<200
  if(area){
   // An active keyboard can leave no space above a nameplate. Keep the
   // two actual sprites clear when placing a bubble alongside them.
   const panel=panels()[0]
   for(const b of v.engine.order)if(b.actor===v.actor||b.actor.id===v.chat.target){
    const left=panel.ox+b.x*panel.scale,top=panel.oy+b.y*panel.scale
    used.push({left,top,right:left+b.w*panel.scale,bottom:top+b.h*panel.scale})
   }
  }
  if(document.body.dataset.hudMode!=='GAME_ONLY'){
   for(const el of [$('#localSocial:not([hidden])'),v.localSocial?.chat?.panel,owner.menu,owner.banner,v.chat?.box,$('#hudTime'),$('#minimap'),$('#mapZoom'),$('#mpBar'),
    $('#captainTools'),$('#spiritVessel'),$('#walletInfo:not([inert])'),$('#hudIdentity'),$('#resident[data-state=open]'),$('#zoom')]){
    if(!el||el.hidden||area&&getComputedStyle(el).visibility==='hidden')continue
    const r=el.getBoundingClientRect()
    if(r.width&&r.height)used.push(r)
   }
  }
  for(const label of v.engine.nameplates.labels.values())if(!label.node.hidden)used.push(label.node.getBoundingClientRect())
  for(const item of this.entries.values()){
   const {el,f}=item,a=v.roster.get(f.speaker)
   const p=a.renderPosition||a.position,[u,r]=screen(p),distance=dist(a.position,v.actor.position)
   // Always clip the ground point, even if the server frustum prefilter is off.
   const head=anchor(v,a)
   if(!head||u<0||r<0||u>width||r>height||f.visibility==='public'&&distance>c.distance+.00002){
    el.hidden=true;continue
   }
   el.hidden=false
   const room=area?Math.max(28,Math.floor(short?(maxX-minX-90)/2:maxX-minX)):width
   if(item.width!==room){
    item.width=room
    el.style.maxWidth=area?Math.min(c.width,room)+'px':'min('+c.width+'px, calc(100vw - 16px))'
    const available=item.words.clientWidth
    for(const word of item.words.children){
     const k=available/Math.max(1,word.scrollWidth)
     word.style.transform=k<1?'scaleX('+k+')':''
    }
   }
   items.push({item,x:head.x+c.offsetX,y:head.y,w:el.offsetWidth,h:el.offsetHeight,distance,
    rank:!c.priority?2:a===v.actor?0:f.participant?1:2})
  }
  items.sort((a,b)=>a.rank-b.rank||a.distance-b.distance||a.item.f.startAt-b.item.f.startAt)
  const limit=Math.min(c.maxVisible,Math.max(1,Math.floor(width*height/(c.width*c.font*c.lines*4))))
  let shown=0
  for(const {item,x,y,w,h} of items){
   const {el}=item
   let box
   if(shown<limit)for(const bias of [item.bias??.5,.5,.92,.08]){
    const left=clamp(x-w*bias,minX,maxX-w)
    let bottom=Math.min(maxY,y-14-c.offsetY)
    for(let j=0;j<5;j++){
     if(bottom-h<minY||!area&&bottom<y-135||left<minX||left+w>maxX)break
     const candidate={left,right:left+w,top:bottom-h,bottom}
     const hits=used.filter(r=>overlap(r,candidate))
     if(!hits.length){box=candidate;item.bias=bias;break}
     bottom=Math.min(...hits.map(r=>r.top))-9
    }
    if(box)break
   }
   if(!box&&area&&shown<limit&&h<=maxY-minY&&w<=maxX-minX){
    // On a shallow viewport place speech beside its speaker, as close
    // as the projected characters, labels and earlier bubbles allow.
    const top=clamp(y-h/2,minY,maxY-h)
    const sides=[minX,maxX-w]
    for(const r of used)if(r.top<top+h+5&&r.bottom>top-5)sides.push(r.left-w-8,r.right+8)
    sides.sort((a,b)=>Math.abs(a+w/2-x)-Math.abs(b+w/2-x))
    for(const left of sides){
     if(left<minX||left+w>maxX)continue
     const candidate={left,top,right:left+w,bottom:top+h}
     if(!used.some(r=>overlap(r,candidate))){box=candidate;break}
    }
   }
   if(!box){el.hidden=true;continue}
   shown++
   if(c.avoid)used.push(box)
   const pos='translate3d('+box.left.toFixed(2)+'px,'+box.top.toFixed(2)+'px,0)'
   if(el.style.transform!==pos)el.style.transform=pos
   el.style.setProperty('--tail',clamp(x-c.offsetX-box.left,12,w-12)+'px')
  }
 }
}


