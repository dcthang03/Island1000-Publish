// ICC-LIGHT-02. Mask compositing on a separate canvas preserves other guide art.
const lightSources=(()=>{
 const kinds=['house','lamp','public','ship']
 const lamps=[[290,112],[152,185],[101,248],[270,244],[296,296],[145,376],[449,340],[558,400],[694,329]]
 const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b
 const range=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
 function profile(p){return object(p)&&typeof p.enabled==='boolean'&&integer(p.radius,2,40)&&integer(p.softness,10,100)&&integer(p.brightness,0,100)&&/^#[0-9a-f]{6}$/i.test(p.color)&&range(p.dx,-100,100)&&range(p.dy,-100,100)}
 function valid(c){return object(c)&&Number.isSafeInteger(c.revision)&&c.revision>0&&typeof c.enabled==='boolean'&&object(c.profiles)&&kinds.every(k=>profile(c.profiles[k]))&&object(c.overrides)&&Object.keys(c.overrides).length<=1000&&Object.values(c.overrides).every(profile)&&object(c.points)&&Object.keys(c.points).length<=100&&Object.values(c.points).every(p=>object(p)&&kinds.includes(p.kind)&&range(p.x,-2000,2000)&&range(p.y,-2000,2000))}
 let cfg=null,island,next=0,busy=false,good=0,canvas,mask
 async function sync(ms){
  const id=globalThis.islandClock?.islandId,api=islandData.client
  if(!id||!api||!islandData.enabled)return
  if(id!==island){island=id;cfg=null;next=good=0}
  if(busy||ms<next)return
  busy=true;next=ms+10000
  try{
   const {data,error}=await api.rpc('icc_light_sources_read',{p_island:id}).abortSignal(AbortSignal.timeout(6000))
   if(!error&&valid(data)&&island===id&&(!cfg||data.revision>=cfg.revision)){cfg=data;good=performance.now()}
  }catch{}finally{busy=false}
 }
 function resolve(c,id,kind,pos){
  const p=c.overrides[id]??c.profiles[kind]
  if(!p?.enabled||!p.brightness||!Array.isArray(pos)||!pos.every(Number.isFinite))return null
  return {...p,pos:[pos[0]+p.dx,pos[1]+p.dy]}
 }
 function sources(c){
  const list=[]
  const add=(id,kind,p)=>{const s=resolve(c,id,kind,p);if(s)list.push(s)}
  for(const e of entries){
   if(!e.remote?.id||e.residence.constructionStatus!=='completed')continue
   const pos=e.residence.yard?.steps?localToWorld(e.parcel,e.residence.yard.steps):houseCenter(e)
   add('house:'+e.remote.id,'house',pos)
  }
  lamps.forEach(([x,y],i)=>add('lamp:'+String(i+1).padStart(2,'0'),'lamp',invert([(quayBox.x+x)/4,(quayBox.y+y)/4])))
  const ship=shipPose(runTime)
  if(ship.u>-2900)add('ship:01','ship',invert([ship.u/4,ship.v/4]))
  for(const [id,p] of Object.entries(c.points))add(id,p.kind,[p.x,p.y])
  return list
 }
 function projected(s,w,h){
  const [x,y]=screen(s.pos),rx=Math.max(1,Math.SQRT2*s.radius*camera.scale),ry=rx*.53
  return x+rx<0||x-rx>w||y+ry<0||y-ry>h?null:{...s,x,y,rx,ry}
 }
 function gradient(context,s,alpha,color){
  context.save()
  context.translate(s.x,s.y);context.scale(s.rx,s.ry)
  const g=context.createRadialGradient(0,0,0,0,0,1),start=1-s.softness/100
  g.addColorStop(0,color(alpha))
  for(let i=0;i<=12;i++){
   const t=i/12,x=start+(1-start)*t
   if(x>0)g.addColorStop(x,color(alpha*(1-t*t*(3-2*t))))
  }
  context.fillStyle=g;context.fillRect(-1,-1,2,2);context.restore()
 }
 function paint(ctx,ms,amount,actor,strength){
  if(!cfg?.enabled||ms-good>=120000)return false
  const w=Math.ceil(mapViewport.w),h=Math.ceil(mapViewport.h)
  if(w<1||h<1)return false
  if(!canvas){canvas=document.createElement('canvas');mask=canvas.getContext('2d')}
  if(!mask)return false
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  // At most one visible source per actual object; screen culling before gradients.
  const live=sources(cfg).map(s=>projected(s,w,h)).filter(Boolean)
  const player=projected(actor,w,h)
  mask.globalCompositeOperation='source-over';mask.clearRect(0,0,w,h);mask.fillStyle='rgba(0,2,6,'+amount+')';mask.fillRect(0,0,w,h)
  mask.globalCompositeOperation='destination-out'
  const black=a=>'rgba(0,0,0,'+a+')'
  if(player)gradient(mask,player,player.brightness/100,black)
  for(const s of live)gradient(mask,s,s.brightness/100*strength,black)
  mask.globalCompositeOperation='source-over'
  ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(canvas,0,0)
  // Subtle additive color over revealed ground; avoid a hard luminous disc.
  ctx.globalCompositeOperation='screen'
  for(const s of live){
   const rgb=s.color.slice(1).match(/../g).map(x=>parseInt(x,16)).join(',')
   gradient(ctx,s,.11*s.brightness/100*strength*amount,a=>'rgba('+rgb+','+a+')')
  }
  ctx.restore()
  return true
 }
 return {sync,paint,valid,resolve,projected,lamps,gradient,sources}
})()
