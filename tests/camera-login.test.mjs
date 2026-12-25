import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const read=p=>readFileSync(new URL('../js/'+p,import.meta.url),'utf8')
function setup(){
 const actor={position:[20,30],renderPosition:[20,30],height:2,visualScale:1}
 const control={ready:true,actor,player:actor,link:{online:true}}
 const cfg={desktopHUD:true,npcSystem:{control},camera:{pos:[0,0],scale:4},cameraSlide:null,
  boundedCamera:(pos,scale)=>({pos,scale}),mapViewport:{w:1920,h:1080},invalidate(){},islandClock:{islandId:'island'},
  AbortSignal,AbortController,clearTimeout,setTimeout:()=>1,islandData:{}}
 vm.createContext(cfg)
 const scene=read('scene.js')
 vm.runInContext(read('geometry.js')+read('camera-policy.js')+'\n'+scene.slice(scene.indexOf('function stopCameraSlide()'),scene.indexOf('function stepCamera()'))+
  '\nglobalThis.policy=residentCamera',cfg)
 return cfg
}
test('Level 3 stays at original 262% and caps both world dimensions at all desktop ratios',()=>{
 const s=setup(),p=s.policy
 p.apply(0)
 const reference=s.camera.scale
 assert.equal(Math.round(reference/(4*970/672.5)*100),262)
 for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[3840,2160],[3440,1440],[7200,640],[1100,2600]]){
  s.mapViewport={w,h};p.apply(20)
  assert.ok(w/s.camera.scale<=1920/reference+1e-9)
  assert.ok(h/s.camera.scale<=1080/reference+1e-9)
 }
})
test('Locked on both sides of clock transitions, including direct presets, gestures and Find',()=>{
 const s=setup(),p=s.policy
 p.apply(0)
 for(const phase of ['DAY','NIGHT','DAY']){
  s.islandClock.read=()=>({light:{phase}})
  const before=JSON.stringify(s.camera)
  assert.equal(s.setCamera([50,100],2),false)
  assert.equal(s.zoomBy(4),false)
  assert.equal(s.slideCamera(()=>({pos:[2,3],scale:40})),false)
  p.wheel(1.4,[100,200]);p.apply(10)
  assert.equal(JSON.stringify(s.camera),before)
  assert.equal(p.locked,true)
 }
 const v=s.npcSystem.control
 v.watch={position:[-500,-500]};v.actor.renderPosition=[21,30]
 p.apply(27);assert.ok(s.camera.pos[0]>-10&&s.camera.pos[0]<-9)
 p.find();p.apply(30)
 assert.equal(s.camera.pos[0],-9)
 assert.equal(s.camera.pos[1],51*.53-1.06)
 assert.doesNotMatch(read('app.js'),/data-zoom-level/)
})
test('Dead zone, reversals, sprint lag and authoritative teleports',()=>{
 const s=setup(),p=s.policy,a=p.actor
 p.apply(0)
 a.renderPosition=[20.05,30];p.apply(16)
 assert.equal(s.camera.pos[0],-10)
 for(let i=1;i<=80;i++){
  a.renderPosition=[20+(i<=40?i:80-i)*.6,30]
  p.apply(16+i*16)
  assert.ok(Math.abs(s.camera.pos[0]-(a.renderPosition[0]-30))*s.camera.scale<=53)
 }
 a.renderPosition=[200,250];p.apply(1400)
 assert.equal(s.camera.pos[0],-50)
})
test('Recheck permission on entry, reject stale grants, retain safe configuration on failure',async()=>{
 const s=setup(),p=s.policy
 p.identify({membership_id:'m',role:'manager'})
 let data={island:'island',member:'m',revision:2,free:true,config:{zoom:300}}
 s.islandData.client={rpc:()=>({abortSignal:async()=>({data})})}
 await p.refresh();assert.equal(p.canFree,true)
 data={...data,free:false,revision:3}
 await p.toggle();assert.equal(p.free,false)
 data={...data,free:true,revision:4}
 await p.refresh();await p.toggle();assert.equal(p.free,true)
 data=null
 await p.refresh()
 assert.equal(p.free,false);assert.equal(p.config.zoom,300)
 p.identify(null);assert.equal(p.allowed,false);assert.equal(p.config.zoom,262)
})


test('Use one houses channel, ignore foreign hints and detach on logout',async()=>{
 const id='00000000-0000-4000-8000-000000000004'
 const calls=[],handlers=new Map()
 const channel={on(type,options,cb){handlers.set(options.event,cb);return this},subscribe(){}}
 const api={
  from(table){assert.equal(table,'islands');return this},select(){return this},eq(){return this},single(){return this},
  async abortSignal(){return {data:{id,map_key:'wilderness',map_version:13,world_config:{
   unit:'m',wild_seed:1,rotation_step:22.5,rotation_zero:'N',clockwise:true,origin:'parcel.center'
  }}}},
  channel(topic){calls.push(topic);return channel},
  removeChannel(c){assert.equal(c,channel);calls.push('dispose')}
 }
 const env={wildSeed:1,URLSearchParams,location:{search:'?mode=supabase'},AbortSignal,clearTimeout,
  diaryCloud:{url:'https://'+'a'.repeat(20)+'.supabase.co',publishableKey:'sb_publishable_fixture'},
  window:{supabase:{createClient:()=>api}},addEventListener(){},removeEventListener(){},
  residentCamera:{hint(p){calls.push(p.revision)}}}
 vm.runInNewContext(read('data-provider.js')+'\nglobalThis.api=islandData',env)
 await env.api.open()
 const stop=env.api.watch(()=>{},()=>{},()=>{})
 const send=(island_id,revision)=>handlers.get('camera_map_changed')({payload:{island_id,revision}})
 send('another',3);send(id,2);stop();send(id,4)
 assert.deepEqual(calls,['houses:'+id,2,'dispose'])
})
