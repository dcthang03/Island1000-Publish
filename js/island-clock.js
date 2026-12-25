// Đồng hồ UTC do phòng chơi cấp. Chỉ dùng performance.now() giữa hai mẫu mạng.
// Only the server publishes boundaries. CLOCK-01 continues independently.
function validLight(l,stamp){
 if(!l||l.version!==1||!['DAY','NIGHT'].includes(l.phase)||!Array.isArray(l.next)||l.next.length>4||
    l.windowId!==[l.version,l.startMs,l.next.at(-1)??l.endMs].join('/')||stamp<l.startMs||stamp>=l.endMs)return false
 const times=[l.startMs,l.endMs,...l.next]
 return times.every((v,i)=>Number.isSafeInteger(v)&&v>0&&v%60000===0&&(!i||v-times[i-1]>=9000000&&v-times[i-1]<=11700000))
}
function cycleAfter(l,n){
 const base=l.cycleNumber
 if(typeof base!=='number'||!Number.isSafeInteger(base)||base<=0)return undefined
 const current=base+Math.floor((n+(l.phase==='NIGHT'?1:0))/2)
 return Number.isSafeInteger(current)?current:undefined
}

// Only merge an overlapping window at an exact edge, including the last known end.
function mergeLight(old,l){
 const next={...l,next:l.next.slice(),cycleNumber:cycleAfter(l,0)}
 if(!old)return next
 const edges=[old.startMs,old.endMs,...old.next],last=edges[edges.length-1]
 if(l.startMs>last){
  // Do not extrapolate across a gap. Reject physically impossible server claims.
  const distance=l.startMs-last,base=cycleAfter(old,edges.length-1)
  if(distance<9000000)return null
  if(base!==undefined&&next.cycleNumber!==undefined){
   const night=(old.phase==='NIGHT')!==((edges.length-1)%2===1)
   const steps=2*(next.cycleNumber-base)+Number(l.phase==='NIGHT')-Number(night)
   if(steps*9000000>distance||steps*11700000<distance)return null
  }
  return next
 }
 const n=edges.indexOf(l.startMs)
 if(n<0||(l.phase===old.phase)!==(n%2===0))return null
 const times=[l.endMs,...l.next]
 if(edges.slice(n+1).some((t,i)=>times[i]!==t))return null
 const known=cycleAfter(old,n)
 if(known!==undefined&&next.cycleNumber!==undefined&&known!==next.cycleNumber)return null
 next.cycleNumber=known??next.cycleNumber
 return next
}

function currentLight(l,ms){
 if(!l||!Number.isFinite(ms)||ms<l.startMs)return null
 let n=0
 let {phase,startMs,endMs}=l
 for(const next of l.next){
  if(ms<endMs)break
  n++
  startMs=endMs;endMs=next;phase=phase==='DAY'?'NIGHT':'DAY'
 }
 if(ms>=endMs)return null
 const p=Math.min(1,Math.max(0,(ms-startMs)/(endMs-startMs)))
 return {phase,startMs,endMs,cycleNumber:cycleAfter(l,n),remaining:endMs-ms,position:(phase==='DAY'?0:50)+50*p}
}
class IslandClockClient {
 identify(id,name){
  this.islandName=name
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
   const response=await globalThis.islandProtectedFetch(this.api+'/clock-config',{cache:'no-store',credentials:'omit',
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
   if(!validLight(l,stamp))return
   const merged=mergeLight(this.light,l)
   if(!merged)return
   this.light=merged
   this.delay=5000
  }
  if(config)this.config={...config,light:this.light,lightingMode:'AUTO',lightingOverride:null}
  if(!this.config)return
  const lag=Number.isFinite(ping)?Math.min(2000,Math.max(0,ping/2)):0
  const offset=stamp+lag-now,delta=offset-this.offset
  // Bù nhẹ độ trễ. Sau sleep hoặc khi đổi mốc, dùng ngay thời điểm vừa nhận.
  if(changed||this.light&&now+this.offset<this.light.startMs||!Number.isFinite(delta)||Math.abs(delta)>1200||now-this.lastSample>60000)this.offset=offset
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

