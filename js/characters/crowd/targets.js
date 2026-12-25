// Vùng dò nằm trong hệ tọa độ CSS của bản đồ. Không đọc khung hình từ GPU.
const reach=10,center=reach+1,size=center*2
const samples=[]
// Lấy mẫu đối xứng qua con trỏ. Đo đến cạnh pixel để hai phía có cùng ngưỡng khi hòa.
for(let j=0;j<size;j++)for(let i=0;i<size;i++){
 const x=i+.5-center,y=j+.5-center
 const d=(Math.abs(x)-.5)**2+(Math.abs(y)-.5)**2
 if(d<=reach*reach)samples.push({x,y,d,alpha:4*(j*size+i)+3})
}
samples.sort((a,b)=>a.d-b.d)

export function canHighlight(v,a){
 if(!a||!v?.player||a===v.actor||!v.link?.online||!v.link.outdoors||v.roster.get(a.id)!==a||
    a.visible===false||a.carAlpha===0||a.action||v.chat.session||v.chat.starting)return false
 if(a.npcId)return !a.talkBusy&&v.chat.availability(a)[0]==='available'
 const contact=v.encounters.contacts.get(a.id)
 return a.controllerMode==='Human'&&!!contact?.ticket&&v.encounters.greeting(a,contact.ticket)[0]==='available'
}

// A directly picked character remains inspectable even when conversation is busy.
export function canOutline(v,a){
 return !!(a&&v?.player&&v.link?.online&&v.link.outdoors&&
  (a===v.actor||v.roster.get(a.id)===a)&&a.visible!==false&&a.carAlpha!==0)
}

function stamp(ctx,item,x,y,k){
 const {source,crop}=item.art
 const left=center+(item.x-x)*k,top=center+(item.y-y)*k,w=item.w*k,h=item.h*k
 if(left>=size||top>=size||left+w<=0||top+h<=0)return
 // Khi phóng to, tránh tính cả quầng alpha do nội suy ngoài biên của texel.
 ctx.imageSmoothingEnabled=false
 if(crop)ctx.drawImage(source,...crop,left,top,w,h)
 else ctx.drawImage(source,left,top,w,h)
}

// Thứ tự của order trùng với các lớp Pixi, từ xa tới gần. Chỉ xét phần cơ thể còn nhìn thấy.
export class SmartTargets {
 constructor(engine){this.engine=engine}
 distance(i,x,y,k,fromLabel=false){
  const {order}=this.engine,item=order[i]
  const ctx=this.probe??=board(size,size).getContext('2d',{willReadFrequently:true})
  ctx.clearRect(0,0,size,size)
  stamp(ctx,item,x,y,k)
  ctx.save()
  ctx.globalCompositeOperation='destination-out'
  for(const cover of item.cover)stamp(ctx,cover,x,y,k)
  for(const mask of item.masks){
   ctx.beginPath()
   for(const [u,v] of mask.outline)ctx.lineTo(center+(u-x)*k,center+(v-y)*k)
   ctx.fill()
  }
  if(!fromLabel)for(let j=i+1;j<order.length;j++){
   const front=order[j]
   if(front.actor.carAlpha!==0)stamp(ctx,front,x,y,k)
  }
  ctx.restore()
  const alpha=ctx.getImageData(0,0,size,size).data
  for(const s of samples){
   if(alpha[s.alpha]<40)continue
   if(item.masks.some(o=>polyDist([x+s.x/k,y+s.y/k],o.outline)<=0))continue
   return s.d
  }
  return Infinity
 }
 pick(pt){
  const {control:v,order,nameplates}=this.engine
  const {ox,oy,scale:k}=panels()[0]
  const x=(pt[0]-ox)/k,y=(pt[1]-oy)/k,r=reach/k
  let best=Infinity,near,self,covered=false
  // Tên được đặt trên bản đồ. Dùng đúng khung chữ thay vì mở rộng vùng chữ theo sprite.
  for(let i=order.length-1;i>=0;i--){
   const item=order[i],{actor:a}=item,label=nameplates.labels.get(a)
   if(!label||label.node.hidden||a.carAlpha===0||pt[1]>label.y||pt[1]<label.y-26)continue
   const rect=label.node.getBoundingClientRect()
   if(pt[0]<rect.left||pt[0]>rect.right||pt[1]<rect.top||pt[1]>rect.bottom)continue
   // Tên có thể còn trên tán cây. Kiểm tra phần thân còn lộ trong cùng bộ đệm nhỏ.
   if(item.cover.length||item.masks.length){
    const {x,y,w,h}=item
    if(this.distance(i,x+w/2,y+h/2,2*reach/Math.hypot(w,h),true)===Infinity)continue
   }
   if(a!==v.actor)return a
   self=a
  }
  for(let i=order.length-1;i>=0;i--){
   const item=order[i],a=item.actor
   if(x<item.x-r||x>item.x+item.w+r||y<item.y-r||y>item.y+item.h+r||a.carAlpha===0)continue
   if(item.cover.some(o=>this.engine.opaque(o,x,y))||item.masks.some(o=>polyDist([x,y],o.outline)<=0))continue
   if(!covered&&this.engine.opaque(item,x,y)){
    if(a!==v.actor)return a
    self=a;covered=true
   }
   if(a===v.actor||!canHighlight(v,a))continue
   const d=this.distance(i,x,y,k)
   if(d<best){near=a;best=d}
  }
  return near??self??null
 }
 move(pt){
  this.pointer=pt
  const a=this.pick(pt)
  this.engine.control.highlight(a)
  return a
 }
 clear(){
  this.pointer=this.press=null
  this.engine.control?.highlight(null)
 }
 begin(pt){
  const v=this.engine.control,a=this.pick(pt)
  this.pointer=null
  this.press={actor:a,instance:a?.instanceId,mode:a?.controllerMode,version:a?.npcVersion,
    ticket:v.encounters.contacts.get(a?.id)?.ticket,epoch:v.link?.epoch}
  v.highlight(a)
  return this.press
 }
 matches(lock){
  const {actor:a}=lock,v=this.engine.control
  if(lock!==this.press||lock.epoch!==v.link?.epoch)return false
  if(!a)return true
  return this.engine.displayed.has(a)&&this.engine.entities.includes(a)&&a.visible!==false&&
    (!v.player||v.roster.get(a.id)===a)&&a.instanceId===lock.instance&&
    a.controllerMode===lock.mode&&a.npcVersion===lock.version&&a.carAlpha!==0&&
    v.encounters.contacts.get(a.id)?.ticket===lock.ticket
 }
 // Không đổi sang người đứng sau khi người đang nhấn rời phòng.
 finish(lock){
  const valid=this.matches(lock)
  this.clear()
  return valid
 }
 selected(){
  const v=this.engine.control
  if(!desktopHUD||!v?.player||draft||visiting||!$('#library').hidden||$('dialog[open]'))return null
  let a
  if(mapMenu.active)a=mapMenu.selectedActor
  else if(this.press){
   if(!this.matches(this.press))this.press=null
   else a=this.press.actor
  }else if(this.pointer){
   a=this.pick(this.pointer)
   v.hover=a
  }
  return canOutline(v,a)?a:null
 }
}
