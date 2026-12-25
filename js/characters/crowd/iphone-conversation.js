// The camera consumes projected world units. Layout and all framing margins
// are CSS pixels, independent of the render resolution and devicePixelRatio.
const defaults={"enabled":true,"zoom":4,"restore":3,"dual":true,"autoOffset":true,"offsetY":0,"duration":450,"opacity":55,"autoFit":true,"padding":12,"layout":"Horizontal","horizontalWidth":90,"height":35,"hideHistory":true,"hideHud":true}
const bound=(x,min,max)=>Math.min(max,Math.max(min,x))
const blend=(a,b,t)=>a+(b-a)*t
const interpolate=(from,to,t)=>({pos:from.pos.map((x,i)=>blend(x,to.pos[i],t)),scale:blend(from.scale,to.scale,t)})

export function frameConversation(bodies,area,viewport,settings,preferred,headroom){
 const {left,right,top,bottom}=area
 const pad=Math.min(settings.padding,(right-left)*.18,(bottom-top)*.12)
 const x0=left+pad,x1=right-pad,y0=top+pad+headroom,y1=bottom-pad
 const l=Math.min(...bodies.map(b=>b.x)),r=Math.max(...bodies.map(b=>b.x+b.w))
 const t=Math.min(...bodies.map(b=>b.y)),b=Math.max(...bodies.map(b=>b.y+b.h))
 const a=bodies[0],other=bodies.at(-1)
 const midpoint=[(a.cx+other.cx)/2,(a.cy+other.cy)/2]
 const scale=settings.autoFit?Math.min(preferred,(x1-x0)/Math.max(.01,r-l),(y1-y0)/Math.max(.01,b-t)):preferred
 const axis=(size,start,end,lo,hi,center,adjust)=>{
  const wanted=(settings.autoOffset?(start+end)/2:size/2)-adjust
  const min=start+(center-lo)*scale,max=end-(hi-center)*scale
  const pixel=settings.autoOffset&&min<=max+.001?bound(wanted,min,max):wanted
  return center+(size/2-pixel)/scale
 }
 return {pos:[axis(viewport.w,x0,x1,l,r,midpoint[0],0),
  axis(viewport.h,y0,y1,t,b,midpoint[1],settings.offsetY)],scale}
}

function body(engine,actor){
 const [x,y]=project(actor.renderPosition||actor.position)
 // Use the rendered CAR frame, including its pivot, without touching the actor.
 const art=engine.order?.find(p=>p.actor===actor)?.art
 const sprite=engine.packet(actor,art)
 return {...sprite,cx:x,cy:y-actor.height*actor.visualScale*.53}
}

export class PhoneConversation{
 constructor(chat){
  this.chat=chat
  this.box=chat.box
  this.life=new AbortController()
  this.inset=document.getElementById('touchSafeArea')
  // A tap on Send must not move focus from the textarea to the button.
  chat.send.addEventListener('pointerdown',e=>{
   if(document.activeElement===chat.input)e.preventDefault()
  },{signal:this.life.signal})
  this.queued=0
  const {signal}=this.life
  const schedule=()=>{
   if(!this.queued)this.queued=requestAnimationFrame(()=>{this.queued=0;this.layout()})
  }
  this.size=new ResizeObserver(schedule)
  for(const el of [this.inset,this.box])if(el)this.size.observe(el)
  for(const event of ['resize','scroll'])window.visualViewport?.addEventListener(event,schedule,{signal})
  addEventListener('resize',schedule,{signal})
  for(const event of ['focusin','focusout'])this.box.addEventListener(event,schedule,{signal})
  nightCamera.conversation=this
  this.configure(nightCamera.phoneSettings)
 }
 configure(settings){
  this.settings={...defaults,...settings}
  this.box.style.setProperty('--chat-alpha',this.settings.opacity/100)
  this.sync()
 }
 sync(){
  const open=!this.box.classList.contains('compact')
  const active=open&&this.chat.phase==='CONVERSATION_ACTIVE'&&this.settings.enabled
  document.body.toggleAttribute('data-phone-chat',open&&this.settings.hideHud)
  this.layout()
  this.focus(active)
 }
 layout(){
  const region=this.inset&&getComputedStyle(this.inset)
  const vv=window.visualViewport,w=vv?.width||innerWidth,h=vv?.height||innerHeight
  const x=vv?.offsetLeft||0,y=vv?.offsetTop||0
  const left=x+(parseFloat(region?.left)||8),right=x+w-(parseFloat(region?.right)||8)
  const c=this.settings,box=this.box,log=this.chat.transcript
  const open=!box.classList.contains('compact')
  // Some WebViews resize innerHeight along with visualViewport. Remember the
  // unobscured height for this orientation, even if focus survives dismissal.
  const typing=open&&document.activeElement===this.chat.input
  if(!typing||this.fullWidth!==innerWidth){
   this.fullWidth=innerWidth
   this.fullHeight=innerHeight
  }
  const keyboard=typing&&h<Math.max(innerHeight,this.fullHeight)*.85
  const composer=keyboard&&c.hideHistory
  const top=y+(parseFloat(region?.top)||8)
  // The keyboard already covers the home indicator.
  const bottom=y+h-(keyboard?4:parseFloat(region?.bottom)||8)
  const available=Math.max(1,right-left),height=Math.max(1,bottom-top)
  const width=Math.min(open?available:280,available*c.horizontalWidth/100)
  const sheet=composer?Math.min(48,height):Math.min(height,Math.max(96,Math.min(height*.5,h*c.height/100)))
  const hidden=box.hasAttribute('data-composer')||box.hasAttribute('data-minimized')
  if(!hidden&&log.clientHeight){
   this.reading=log.scrollHeight-log.scrollTop-log.clientHeight<4?null:log.scrollTop
  }
  box.toggleAttribute('data-minimized',!open)
  box.toggleAttribute('data-short',sheet<165)
  box.toggleAttribute('data-keyboard',keyboard)
  box.toggleAttribute('data-composer',composer)
  Object.assign(box.style,{left:left+(available-width)/2+'px',width:width+'px',height:sheet+'px'})
  box.style.top=bottom-(open?sheet:box.getBoundingClientRect().height)+'px'
  this.area={left,right,top,bottom:Math.max(top+1,box.getBoundingClientRect().top)}
  if(open&&!composer){
   if(this.reading==null)this.chat.scroll()
   else log.scrollTop=this.reading
  }
  invalidate()
 }
 focus(next){
  if(next===!!this.active)return
  this.active=next
  this.from={pos:[...camera.pos],scale:camera.scale}
  this.start=performance.now()
  this.previous=null
  this.transition=true
  nightCamera.setLevel(nightCamera.limit(next?this.settings.zoom:this.settings.restore))
  invalidate()
 }
 close(){
  this.life.abort()
  cancelAnimationFrame(this.queued)
  this.size.disconnect()
  this.focus(false)
  document.body.removeAttribute('data-phone-chat')
  this.box=this.inset=this.chat=null
  if(!this.transition||!nightCamera.locked)nightCamera.conversation=null
 }
 step(follow,now){
  if(!this.active&&!this.transition)return null
  const c=this.settings
  let target=follow
  if(this.active){
   const v=this.chat.view,me=v.player,npc=v.roster.get(this.chat.target)
   if(!me||!npc)return null
   const bodies=[body(v.engine,me)]
   if(c.dual)bodies.push(body(v.engine,npc))
   const area=this.area
   const level=nightCamera.limit(c.zoom)
   nightCamera.setLevel(level)
   // Keep space for nameplates. Speech can sit beside the actors when
   // the keyboard leaves too little room above their heads.
   const headroom=Math.min(46,(area.bottom-area.top)*.23)
   target=frameConversation(bodies,area,mapViewport,c,zoomLevels[level-1]*cameraZoom.overview(),headroom)
   if(this.previous){
    const dt=bound(now-this.time,0,40)
    const smoothed=interpolate(this.previous,target,1-Math.exp(-dt/75))
    const error=Math.max(Math.abs(target.scale-smoothed.scale)*10,
     ...target.pos.map((p,i)=>Math.abs(p-smoothed.pos[i])*target.scale))
    if(error>.08){target=smoothed;invalidate()}
   }
   this.time=now;this.previous=target
  }
  if(this.transition){
   const t=c.duration?bound((now-this.start)/c.duration,0,1):1
   if(t<1){invalidate();return interpolate(this.from,target,t*t*(3-2*t))}
   this.transition=false
   if(!this.chat)nightCamera.conversation=null
  }
  return target
 }
}
