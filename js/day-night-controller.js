// CLOCK-03 · Blend from the absolute transition instant, including late arrivals.
const dayNight=(()=>{
 function sample({light,serverTime}){
  if(!light)return null
  const key=light.phase==='DAY'?'sun':'moon',prev=key==='sun'?'moon':'sun'
  const x=Math.min(1,Math.max(0,(serverTime-light.startMs)/25000))
  const blend=x*x*(3-2*x)
  const mix=(a,b)=>a+(b-a)*blend
  const a=hours[prev],b=hours[key]
  let tint=0
  for(const bit of [0,8,16])tint|=Math.round(mix(a[1]>>bit&255,b[1]>>bit&255))<<bit
  return {key,tint,power:mix(a[2],b[2]),night:mix(+(prev==='moon'),+(key==='moon')),
   ship:mix(+(prev==='moon'),+(key==='moon')),changing:x<1}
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
 function apply(state){
  const value=sample(state)
  if(!value)return false
  if(time!==value.key){time=value.key;timeDisplay()}
  // At the exact edge the new phase still has the previous phase's colors.
  if(!worldLight||worldLight.key!==value.key||worldLight.changing!==value.changing||
     worldLight.tint!==value.tint||worldLight.power!==value.power||worldLight.night!==value.night){
   worldLight={...value,usingLamps:worldLight?.usingLamps}
   invalidate()
  }
  void lamps()
  return value.changing
 }
 return {sample,apply}
})()
