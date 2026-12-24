// ICC-LIGHT-01: soft visual vignette around the locally controlled character.
// Isolated from CLOCK-03 decisions, navigation, entity visibility and UI.
const nightLighting=(()=>{
 const defaults={revision:0,mode:'off',darkness:96,radius:12,softness:75,brightness:85}
 const modes=['off','night','always']
 const between=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
 function valid(c){
  return c&&Number.isSafeInteger(c.revision)&&c.revision>0&&modes.includes(c.mode)&&
   between(c.darkness,0,100)&&between(c.radius,2,40)&&between(c.softness,10,100)&&between(c.brightness,0,100)
 }
 function stops(outer,brightness,softness){
  const inner=outer*(1-brightness/100),start=1-softness/100
  const values=[[0,inner]]
  for(let i=0;i<=12;i++){
   const t=i/12,at=start+(1-start)*t
   if(at<=0)continue
   values.push([at,inner+(outer-inner)*t*t*(3-2*t)])
  }
  return values
 }
 let config={...defaults},island,loading=false,nextPoll=0,lastGood=0,last=0,amount=0,radius=12,softness=75,brightness=85
 async function sync(ms){
  const id=globalThis.islandClock?.islandId,api=islandData.client
  if(!id||!api||!islandData.enabled)return
  if(id!==island){
   island=id;config={...defaults};nextPoll=0;lastGood=0;amount=0
  }
  if(loading||ms<nextPoll)return
  loading=true;nextPoll=ms+10000
  try{
   const {data,error}=await api.rpc('icc_night_lighting_read',{p_island:id}).abortSignal(AbortSignal.timeout(6000))
   if(error||!valid(data)||data.revision<config.revision||island!==id)return
   config=data;lastGood=performance.now()
  }catch{}finally{loading=false}
 }
 function paint(ctx,ms){
  if(!shared||document.hidden)return
  void sync(ms)
  if(typeof lightSources!=='undefined')void lightSources.sync(ms)
  const actor=npcSystem?.control?.player,p=actor?.renderPosition||actor?.position
  // Do not black out guests, interiors or build/placement previews.
  if(!Array.isArray(p)||p.length<2||!p.slice(0,2).every(Number.isFinite)||visiting||draft){
   amount=0;last=ms;return
  }
  const dt=Math.min(150,Math.max(0,ms-(last||ms)));last=ms
  const blend=1-Math.exp(-dt/260)
  const strength=config.mode==='always'?1:config.mode==='night'?(worldLight?.night??0):0
  // Fail open if the first fetch or extended connectivity loss prevents fresh settings.
  const target=ms-lastGood<120000?config.darkness/100*strength:0
  amount+=(target-amount)*blend
  radius+=(config.radius-radius)*blend
  softness+=(config.softness-softness)*blend
  brightness+=(config.brightness-brightness)*blend
  if(amount<.001)return
  if(typeof lightSources!=='undefined'&&lightSources.paint(ctx,ms,amount,{pos:p,radius,softness,brightness},strength))return
  const [x,y]=screen(p),scale=camera.scale
  // Projection [x-y,(x+y)*.53] maps a ground-space circle into an ellipse.
  const rx=Math.max(1,Math.SQRT2*radius*scale),ry=rx*.53
  ctx.save()
  try{
   ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'
   ctx.translate(x,y);ctx.scale(rx,ry)
   const gradient=ctx.createRadialGradient(0,0,0,0,0,1)
   for(const [at,alpha] of stops(amount,brightness,softness))gradient.addColorStop(at,'rgba(0,2,6,'+alpha+')')
   ctx.fillStyle=gradient
   ctx.fillRect(-x/rx,-y/ry,mapViewport.w/rx,mapViewport.h/ry)
  }finally{ctx.restore()}
 }
 return {paint,valid,stops}
})()

