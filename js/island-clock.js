// Đồng hồ UTC do phòng chơi cấp. Chỉ dùng performance.now() giữa hai mẫu mạng.
class IslandClockClient {
 constructor(now=()=>performance.now()){this.now=now}
 accept(c){
  return typeof c?.islandId==='string'&&c.islandId&&(!this.config||this.config.islandId===c.islandId)&&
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
  if(!changed&&stamp<this.lastStamp)return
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
  return {config:c,serverTime,total,ms,day:Math.floor(total/86400000)+1,minute:Math.floor(ms/60000),multiplier}
 }
}
globalThis.islandClock=new IslandClockClient()
