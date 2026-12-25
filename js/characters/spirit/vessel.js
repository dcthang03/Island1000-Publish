// SPIRIT-01B · Nautilus A. Same camera, projection and layered optics as the approved Web PC preview.
const tau=Math.PI*2, clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),
 mod=(a,b)=>(a%b+b)%b;
export const defaults=Object.freeze({spiritLevel:1,rotationSpeed:60,glowIntensity:1,
 particleIntensity:1,liquidAnimationSpeed:1,hoverRotationEnabled:true});
export class Motion {
  constructor(settings={}){
    this.params={...defaults,...settings};
    this.level=clamp(this.params.spiritLevel);this.phase=0;this.angle=0;
    this.speed=0;this.hover=false;this.returning=null;this.active=false;
  }
  step(dt){
    dt=clamp(dt,0,.1);
    const p=this.params,active=!!(this.hover&&p.hoverRotationEnabled);
    this.phase=mod(this.phase+clamp(p.liquidAnimationSpeed,0,3)*dt*tau/6,tau);
    const target=clamp(p.spiritLevel);
    const duration=target>this.level?p.increaseMs:p.decreaseMs;
    if(duration==null)this.level+=(target-this.level)*(-Math.expm1(-dt/.15));
    else if(target!==this.level){
      if(this.target!==target){this.target=target;this.startLevel=this.level;this.elapsed=0}
      this.elapsed+=dt*1000
      const q=duration===0?1:clamp(this.elapsed/duration)
      this.level=this.startLevel+(target-this.startLevel)*q*q*(3-2*q)
    }
    if(Math.abs(target-this.level)<.0001)this.level=target;
    if(active) {
      this.returning=null;
      const v=clamp(p.rotationSpeed,0,240), k=.115;
      const change=(v-this.speed)*(-Math.expm1(-dt/k));
      this.angle=mod(this.angle+v*dt-k*change,360);
      this.speed+=change;
    } else {
      if(this.active) {
        const x=mod(this.angle+180,360)-180;
        this.returning={x,v:this.speed,t:0,d:.33+Math.abs(x)/145};
      }
      const b=this.returning;
      if(b){
        b.t+=dt;
        const s=clamp(b.t/b.d),u=1-s;
        this.angle=mod((1+2*s)*u*u*b.x+s*u*u*b.d*b.v,360);
        this.speed=-6*s*u*b.x/b.d+u*(1-3*s)*b.v;
        if(s===1){this.returning=null;this.angle=this.speed=0}
      }
    }
    this.active=active;
  }
}
const motes=[[1,26.476,.742,.4195],[3,22.42,1.027,.4807],[5,23.557,.662,.4258],[7,36.847,.981,.6144],[9,36.45,.553,.5548],[11,28.854,.587,.2775],[13,31.506,.466,.3835],[15,40.754,.577,.5889],[17,40.65,.981,.0953],[19,27.123,.698,.4835],[21,15.125,.918,.2073]];

const prefix='spirit-vessel/nautilus-a/v1/'
const textures={
  'Nautilus_caps.webp':[2304,3072], 'glass.png':[384,1280],
  'liquid.png':[384,1280], 'surface.png':[384,1280],
  'glow.png':null,'particle.png':null
}
export const localFile=name=>assetUrl('assets/'+prefix+name)
async function texture(name,signal,remote){
  const url=remote?'https://assets.rivebase.com/'+prefix+name:localFile(name)
  const response=await fetch(url,{credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(remote?6500:15000)])})
  if(!response.ok)throw Error('Nautilus '+response.status)
  const bitmap=await createImageBitmap(await response.blob())
  const size=textures[name]
  if(signal.aborted||size&&(size[0]!==bitmap.width||size[1]!==bitmap.height)){
    bitmap.close()
    throw Error('Nautilus texture')
  }
  return bitmap
}
async function load(signal) {
  const images={}
  const live=location.origin==='https://diary.rivebase.com'&&new URLSearchParams(location.search).get('artSource')!=='local'
  const close=()=>{for(const bitmap of Object.values(images))bitmap.close()}
  const tasks=Object.keys(textures).map(async name=>{
    const key=name.split('.')[0]
    if(live){
      try{images[key]=await texture(name,signal,true);return}
      catch{signal.throwIfAborted()}
    }
    images[key]=await texture(name,signal,false)
  })
  const result=await Promise.allSettled(tasks)
  if(signal.aborted||result.some(t=>t.status==='rejected')){
    close()
    throw Error('Nautilus unavailable')
  }
  return {images,close}
}
function create(images,settings={}) {
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=640;
  const ctx=canvas.getContext('2d'), motion=new Motion(settings);
  const scratch=document.createElement('canvas');scratch.width=192;scratch.height=256;
  const sc=scratch.getContext('2d');
  const metal=images.Nautilus_caps;
  let lastFrame=-1;
  function caps(frame){
    if(frame!==lastFrame){
      const n=Math.floor(frame),f=frame-n;
      sc.clearRect(0,0,192,256);sc.globalCompositeOperation='lighter';
      for(let i=0;i<2;i++){
        const k=(n+i)%144;
        sc.globalAlpha=i?f:1-f;
        if(sc.globalAlpha>0)sc.drawImage(metal,k%12*192,Math.floor(k/12)*256,192,256,0,0,192,256);
      }
      if(motion.params.capColor){
        sc.globalCompositeOperation='source-atop'
        sc.globalAlpha=.52
        sc.fillStyle=motion.params.capColor
        sc.fillRect(0,0,192,128)
        sc.fillStyle=motion.params.baseColor
        sc.fillRect(0,128,192,128)
      }
      lastFrame=frame;
    }
    ctx.drawImage(scratch,0,0,192,128,0,0,192,128);
    ctx.drawImage(scratch,0,128,192,128,0,512,192,128);
  }
  function paint(){
    const l=motion.level,t=motion.phase,w=motion.angle*tau/360;
    const g=clamp(motion.params.glowIntensity,0,2),p=clamp(motion.params.particleIntensity,0,2);
    ctx.clearRect(0,0,192,640);
    const bottom=518.3,height=l*396.4,top=bottom-height;
    const pulse=.945+.055*Math.sin(t);
    if(l>0){
      ctx.save();
      const a=clamp(Math.min(l,1-l)*19);
      const dy=a*(.73*Math.cos(w)*Math.sin(t+.65)+.63*Math.sin(w)*Math.sin(2*t+1.78));
      const tilt=a*.019*Math.sin(t+w+.6);
      ctx.beginPath();ctx.moveTo(40,bottom);
      ctx.lineTo(40,top+dy-tilt*56);
      ctx.quadraticCurveTo(96,top+dy-1,152,top+dy+tilt*56);
      ctx.lineTo(152,bottom);ctx.quadraticCurveTo(96,bottom+3.7,40,bottom);ctx.clip();
      ctx.drawImage(images.liquid,0,251,384,789,0,top-4,192,height+7);
      ctx.globalCompositeOperation='source-atop';
      if(motion.params.tint){
        ctx.globalAlpha=.89;ctx.fillStyle=motion.params.tint;ctx.fillRect(38,top-5,116,height+10);ctx.globalAlpha=1;
      }
      ctx.fillStyle='rgba(0,27,42,'+clamp((1-g)*.75+(1-l)*.115)+')';
      ctx.fillRect(38,top-5,116,height+10);
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=clamp(.21*g*pulse);
      ctx.drawImage(images.glow,29+5*Math.sin(t),top-height*.27,134,height*1.54);
      for(const [i,radius,size,onset] of motes){
        const q=i*2.39996, h=(i+.5)/23+.014*Math.sin(t+q);
        const e=clamp((l-onset)*20)*clamp(l*2.65)*p*g;
        if(!e)continue;
        const th=q+w+.22*Math.sin(t+q);
        const x=96+radius*Math.cos(th),y=bottom-height*h+radius*Math.sin(th)*.056;
        const r=1.13*size*(.82+.18*Math.cos(t+q))*Math.sqrt(e);
        ctx.globalAlpha=clamp(e*.95);
        ctx.drawImage(images.particle,x-4*r,y-4*r,8*r,8*r);
      }
      ctx.restore();
      ctx.save();ctx.translate(96,top+dy);ctx.rotate(tilt);
      ctx.globalAlpha=clamp(.52+.46*g)*clamp(height);
      const sy=Math.min(1,height/7);
      ctx.drawImage(images.surface,0,624,384,26,-96,-7*sy,192,13*sy);
      if(motion.params.tint){
        ctx.fillStyle=motion.params.tint
        ctx.beginPath();ctx.ellipse(0,0,56,4*sy,0,0,tau);ctx.fill()
      }
      ctx.restore();
    }
    ctx.save()
    ctx.globalAlpha=motion.params.glassOpacity??1
    ctx.drawImage(images.glass,0,0,192,640)
    ctx.restore()
    caps(motion.angle/2.5);
    if(l>0&&g>0){
      // Vị trí và pháp tuyến của tâm khắc được chiếu qua camera trực giao.
      const face=Math.cos(w),dotX=96+71.5*Math.sin(w);
      const dotY=320-(235.3-.056*71.5*face)/Math.sqrt(1+.056*.056);
      if(face>.135){
        ctx.save();ctx.globalAlpha=clamp((face-.135)*6)*clamp(l*25)*clamp(g);
        ctx.fillStyle='#71FBFF';ctx.beginPath();
        ctx.ellipse(dotX,dotY,1.48*face,1.465,0,0,tau);ctx.fill();
        ctx.globalCompositeOperation='lighter';ctx.globalAlpha*=.23;
        ctx.drawImage(images.glow,dotX-6*face,dotY-6,12*face,12);ctx.restore();
      }
      ctx.save();ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=clamp(.085*g*clamp(l*12)*pulse);
      ctx.drawImage(images.glow,22,top-36,148,72);
      ctx.drawImage(images.glow,16,bottom-30,160,60);ctx.restore();
    }
  }
  paint();
  return {canvas,motion,paint,style(v,tint){
    if(v.capColor!==motion.params.capColor||v.baseColor!==motion.params.baseColor)lastFrame=-1
    if(v.glowIntensity!=null)motion.params.glowIntensity=v.glowIntensity
    Object.assign(motion.params,{tint,capColor:v.capColor,baseColor:v.baseColor,glassOpacity:v.glassOpacity,
     increaseMs:v.reservoirIncreaseMs,decreaseMs:v.reservoirDecreaseMs})
  },release(){canvas.remove();canvas.width=scratch.width=0}};
}

// Share decoded Nautilus textures across Home and AI gauges for one session.
const banks=new WeakMap()
function texturesFor(signal){
  if(!banks.has(signal)){
    const promise=load(signal).then(bank=>{
      if(signal.aborted){bank.close();return}
      signal.addEventListener('abort',()=>bank.close(),{once:true})
      return bank
    })
    banks.set(signal,promise)
  }
  return banks.get(signal)
}
// One transparent Nautilus silhouette for all NPCs. Only the liquid mask changes.
export async function worldTexture(signal){
  const bank=await texturesFor(signal)
  if(!bank||signal.aborted)return
  const v=create(bank.images,{spiritLevel:0})
  const url=v.canvas.toDataURL()
  v.release()
  return url
}
export async function mountVessel(host,signal,settings={}) {
  const bank=await texturesFor(signal)
  if(!bank||signal.aborted)return
  const vessel=create(bank.images,settings)
  const {motion,canvas}=vessel
  host.querySelector('img')?.remove()
  host.append(canvas)
  if(settings.screenSpace){
    // Only change the backing store. The asset has a 192 by 640 logical canvas.
    const sharpen=()=>{
      if(!host.clientHeight)return
      const h=clamp(Math.ceil(host.clientHeight*Math.max(2,devicePixelRatio)/10)*10,320,1280)
      if(canvas.height===h)return
      canvas.height=h;canvas.width=h*3/10
      canvas.getContext('2d').setTransform(h/640,0,0,h/640,0,0)
      vessel.paint()
    }
    const size=new ResizeObserver(sharpen)
    size.observe(host)
    addEventListener('resize',sharpen,{signal})
    signal.addEventListener('abort',()=>size.disconnect(),{once:true})
  }
  let raf=0,previous=0,visible=false,next=0
  function tick(now){
    raf=0
    if(!visible||document.hidden||signal.aborted)return
    if(now>=next){
      const dt=previous?(now-previous)/1000:0
      previous=now
      next=now+1000/24-(next?Math.min(now-next,1000/24):0)
      motion.step(dt)
      vessel.paint()
    }
    if(motion.level>0||motion.params.spiritLevel>0||motion.hover||motion.active||motion.returning)wake()
  }
  function wake(){
    if(!raf&&visible&&!document.hidden&&!signal.aborted)raf=requestAnimationFrame(tick)
  }
  function schedule(){
    cancelAnimationFrame(raf)
    raf=previous=next=0
    motion.hover=visible&&!document.hidden&&host.matches(':hover')
    wake()
  }
  // This observer tracks a single host. Several changes can arrive together.
  const observer=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;schedule()})
  observer.observe(host)
  document.addEventListener('visibilitychange',schedule,{signal})
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(raf)
    observer.disconnect()
    vessel.release()
  },{once:true})
  return {
    hover(value){motion.hover=value;wake()},
    style(v,tint){vessel.style(v,tint);wake()},
    level(value){motion.params.spiritLevel=clamp(value);wake()}
  }
}
