// Trộn các preset gốc. Tiến độ lấy từ giờ đảo, kể cả khi vào phòng giữa buổi chiều.
const dayNight=(()=>{
 const keys=['dawn','sun','dusk','moon']
 function sample({config:c,ms,multiplier},preview){
  const manual=preview||c.lightingOverride
  const idx=c.starts.findLastIndex(m=>m*60000<=ms)
  const i=idx<0?3:idx
  const key=manual||keys[i],prev=manual||keys[(i+3)%4]
  const elapsed=ms-c.starts[i]*60000+(idx<0?86400000:0)
  const length=((c.starts[(i+1)%4]-c.starts[i]+1440)%1440)*60000
  const duration=Math.min(length,c.transitionDuration*1000*multiplier)
  const x=manual||!duration?1:Math.min(1,elapsed/duration)
  const blend=x*x*(3-2*x)
  const mix=(a,b)=>a+(b-a)*blend
  const a=hours[prev],b=hours[key]
  let tint=0
  for(const bit of [0,8,16])tint|=Math.round(mix(a[1]>>bit&255,b[1]>>bit&255))<<bit
  return {key,tint,power:mix(a[2],b[2]),night:mix(+(prev==='moon'),+(key==='moon')),
   ship:mix(+['moon','dawn'].includes(prev),+['moon','dawn'].includes(key)),
   changing:!c.paused&&x<1}
 }

 let pending=false,retryAt=0,lastScene=-1
 // Chỉ thêm hoặc gỡ lớp đèn trên các sprite đang dùng. Không dựng lại địa hình hay đổi tuyến đi.
 async function lamps(){
  if(!rendered||pending||rev!==committed||performance.now()<retryAt)return
  const version=committed,home=visiting,lit=worldPower()>0
  if(lastScene===version&&worldLight.usingLamps===lit)return
  pending=true
  const scope='islandLight'
  try{
   const maps=lit?entries.filter(e=>completed(e)).map(e=>viewOf(e).nightMap):[]
   const paths=[...maps]
   if(lit&&home)paths.push(viewOf(home).night)
   if(lit)await textures.reserve(scope,paths)
   if(committed!==version||rev!==version||home!==visiting||lit!==(worldPower()>0))return
   const slot=renderer.slots[0]
   const present=slot.items.some(item=>item.light&&item.stableKey===portArt[1])
   const illuminated=new Set(slot.items.filter(v=>v.light&&v.house).map(v=>v.house))
   if(lit!==present||lit&&slot.houses.some(item=>!illuminated.has(item.house))){
    renderer.patchSites()
    invalidate()
   }
   const used=entries.filter(e=>e.residence.constructionStatus!=='removed').map(e=>viewOf(e).sprite)
   textures.bind('scene'+version,used.concat(maps))
   if(home)textures.bind('detail',lit?[viewOf(home).hd,viewOf(home).night]:[viewOf(home).hd])
   lastScene=version
   worldLight.usingLamps=lit
  }catch{retryAt=performance.now()+15000}
  finally{textures.bind(scope,[]);pending=false}
 }
 function apply(state,preview){
  const value=sample(state,preview)
  if(time!==value.key){time=value.key;timeDisplay()}
  if(!worldLight||worldLight.tint!==value.tint||worldLight.power!==value.power||worldLight.night!==value.night){
   worldLight={...value,usingLamps:worldLight?.usingLamps}
   invalidate()
  }
  void lamps()
  return value.changing
 }
 return {keys,sample,apply}
})()
