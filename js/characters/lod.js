// CAR-LOD-01: visual quality only; never mutate authoritative facing or phase.
export const defaults=Object.freeze({pc:16,mobile:8,weak:4,automatic:true,near:35,far:100,caps:{}})
const valid=n=>[4,8,16].includes(n)
export function normalize(raw={}){
 const c={...defaults,...raw}
 const near=Number.isFinite(c.near)&&c.near>=10&&c.near<=200?c.near:35
 return {pc:valid(c.pc)?c.pc:16,mobile:valid(c.mobile)?c.mobile:8,weak:valid(c.weak)?c.weak:4,
 automatic:c.automatic!==false,near,
 far:Number.isFinite(c.far)&&c.far>=near+15&&c.far<=400?c.far:Math.max(100,near+15),
 caps:Object.fromEntries(Object.entries(c.caps??{}).filter(([k,v])=>k.length<=100&&valid(v)))}
}
export function facing(direction,count=16,quality=16){
 const step=Math.max(1,count/Math.min(count,quality))
 return ((Math.round(direction/step)*step)%count+count)%count
}
export function selectedPages(frames,frameCount,directions,quality){
 return new Set(frames.flatMap((rect,i)=>facing(Math.floor(i/frameCount),directions,quality)===Math.floor(i/frameCount)?[rect[0]]:[]))
}
export function choose(config,{mobile=false,weak=false,distance=0,own=false,previous=0,id='' }={}){
 const max=Math.min(mobile?config.mobile:config.pc,weak?config.weak:16,Object.hasOwn(config.caps,id)?config.caps[id]:16)
 if(own||!config.automatic)return max
 const h=6
 const near=config.near+(previous===16?h:previous===8||previous===4?-h:0)
 const far=config.far+(previous>=8?h:previous===4?-h:0)
 return Math.min(max,distance<=near?16:distance<=far?8:4)
}
export class CharacterLOD{
 config=defaults
 constructor(changed=()=>{}){this.changed=changed;this.generation=0}
 quality(actor,own=false,position,origin){
  const nav=globalThis.navigator??{}
  const mobile=typeof mobileHUD!=='undefined'?!!mobileHUD:!!globalThis.matchMedia?.('(pointer: coarse)').matches
  const weak=(nav.deviceMemory>0&&nav.deviceMemory<=2)||(nav.hardwareConcurrency>0&&nav.hardwareConcurrency<=2)
  const p=position??actor.renderPosition??actor.position
  const distance=p&&origin?Math.hypot(p[0]-origin[0],p[1]-origin[1]):0
  const id=actor.assetId??actor.characterId??actor.appearanceId??''
  return choose(this.config,{mobile,weak,distance,own,previous:actor.renderLOD,id})
 }
 start(client){
  this.stop();const g=this.generation
  const refresh=async()=>{try{
   const {data,error}=await client.rpc('car_render_settings',{p_action:'read'})
   if(!error&&data?.config&&g===this.generation){this.config=normalize(data.config);this.changed()}
  }catch{}}
  refresh();this.timer=setInterval(refresh,30000)
 }
 stop(){this.generation++;clearInterval(this.timer);this.config=defaults}
}
