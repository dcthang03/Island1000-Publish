// Đồng hồ UTC do phòng chơi cấp. Chỉ dùng performance.now() giữa hai mẫu mạng.
// Only the server publishes boundaries. CLOCK-01 continues independently.
function validLight(l,stamp){
 if(!l||l.version!==1||!['DAY','NIGHT'].includes(l.phase)||!Array.isArray(l.next)||l.next.length>4||
    l.windowId!==[l.version,l.startMs,l.next.at(-1)??l.endMs].join('/')||stamp<l.startMs||stamp>=l.endMs)return false
 const times=[l.startMs,l.endMs,...l.next]
 return times.every((v,i)=>Number.isSafeInteger(v)&&v>0&&v%60000===0&&(!i||v-times[i-1]>=9000000&&v-times[i-1]<=11700000))
}
function currentLight(l,ms){
 if(!l||ms<l.startMs)return null
 let {phase,startMs,endMs}=l
 for(const next of l.next){
  if(ms<endMs)break
  startMs=endMs;endMs=next;phase=phase==='DAY'?'NIGHT':'DAY'
 }
 if(ms>=endMs)return null
 const p=Math.min(1,Math.max(0,(ms-startMs)/(endMs-startMs)))
 return {phase,startMs,endMs,remaining:endMs-ms,position:(phase==='DAY'?0:50)+50*p}
}
class IslandClockClient {
 identify(id){
  this.islandId=id
  if(this.config&&this.config.islandId!==id){
   this.config=this.light=this.lastStamp=this.offset=undefined
   this.retryAt=0
  }
 }
 async request(force=false){
  const now=this.now()
  if(!this.api||this.requesting||navigator.onLine===false||document.hidden||
    now<(force?this.notBefore:this.retryAt))return
  this.requesting=true
  this.notBefore=now+3000
  this.retryAt=now+(this.delay??5000)
  try{
   const response=await fetch(this.api+'/clock-config',{cache:'no-store',credentials:'omit',
    redirect:'error',signal:AbortSignal.timeout(9000)})
   if(!response.ok)throw Error()
   const c=await response.json()
   this.sync(c.serverTime,this.now()-now,c)
   if(!this.read()?.light)throw Error()
   this.delay=5000
  }catch{
   this.delay=Math.min(120000,(this.delay??5000)*2)
   this.retryAt=this.now()+this.delay
  }finally{this.requesting=false}
 }
 constructor(now=()=>performance.now()){this.now=now}
 accept(c){
  return typeof c?.islandId==='string'&&c.islandId&&(!this.islandId||c.islandId===this.islandId)&&(!this.config||this.config.islandId===c.islandId)&&
   Number.isSafeInteger(c.revision)&&c.revision>0&&c.revision>=(this.config?.revision??0)&&
   Number.isSafeInteger(c.realAnchorAt)&&c.realAnchorAt>0&&Number.isSafeInteger(c.gameAnchorMs)&&c.gameAnchorMs>=0&&
   [1,2,3,4,5,6,8,12,24].includes(c.realHoursPerGameDay)&&typeof c.paused==='boolean'&&
   (c.lightingMode==='AUTO'&&c.lightingOverride===null||c.lightingMode==='MANUAL'&&['dawn','sun','dusk','moon'].includes(c.lightingOverride))&&
   Array.isArray(c.starts)&&c.starts.length===4&&c.starts.every((n,i)=>Number.isInteger(n)&&n>=0&&n<1440&&(!i||c.starts[i-1]<n))&&
   Number.isInteger(c.transitionDuration)&&c.transitionDuration>=0&&c.transitionDuration<=30
 }
 sync(stamp,ping,config){
  if(!Number.isSafeInteger(stamp)||stamp<=0||config&&!this.accept(config))return
  const now=this.now(),changed=config&&config.revision!==(this.config?.revision??0)
  if(stamp<this.lastStamp||config?.serverTime!=null&&config.serverTime!==stamp)return
  if(config?.light!=null){
   const l=config.light
   if(!validLight(l,stamp)||this.light&&l.startMs<this.light.startMs)return
   // A later packet may extend the window but must agree with every shared boundary.
   if(this.light){
    const prior=currentLight(this.light,stamp)
    if(prior&&(prior.phase!==l.phase||prior.startMs!==l.startMs||prior.endMs!==l.endMs))return
    const future=[this.light.endMs,...this.light.next].filter(t=>t>l.endMs)
    if(future.some((t,i)=>l.next[i]!==t))return
   }
   this.light={...l,next:l.next.slice()}
   this.delay=5000
  }
  if(config)this.config={...config,lightingMode:'AUTO',lightingOverride:null}
  if(!this.config)return
  const lag=Number.isFinite(ping)?Math.min(2000,Math.max(0,ping/2)):0
  const offset=stamp+lag-now,delta=offset-this.offset
  // Bù nhẹ độ trễ. Sau sleep hoặc khi đổi mốc, dùng ngay thời điểm vừa nhận.
  if(changed||!Number.isFinite(delta)||Math.abs(delta)>1200||now-this.lastSample>60000)this.offset=offset
  else if(Math.abs(delta)>2)this.offset+=Math.sign(delta)*Math.min(Math.abs(delta)*.2,(now-this.lastSample)*.05)
  this.lastSample=now
  this.lastStamp=stamp
 }
 read(){
  const c=this.config
  if(!c)return null
  const serverTime=this.now()+this.offset,multiplier=24/c.realHoursPerGameDay
  const total=Math.max(0,c.gameAnchorMs+(c.paused?0:Math.floor((serverTime-c.realAnchorAt)*24/c.realHoursPerGameDay)))
  const ms=total%86400000
  return {config:c,serverTime,light:currentLight(this.light,serverTime),total,ms,day:Math.floor(total/86400000)+1,minute:Math.floor(ms/60000),multiplier}
 }
}
globalThis.islandClock=new IslandClockClient()
