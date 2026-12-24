import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const script=f=>readFileSync(new URL('../js/'+f+'.js',import.meta.url),'utf8')
const anchor=1700000000000
const settings={islandId:'diary',revision:1,gameAnchorMs:28800000,realAnchorAt:anchor,paused:false,
 realHoursPerGameDay:6,starts:[300,420,1020,1200],lightingMode:'AUTO',lightingOverride:null,transitionDuration:25}
function session(zone){
 let now=0
 const ctx=vm.createContext({performance:{now:()=>now},Date:class{static now(){throw Error(zone)}}})
 const {client,sample}=vm.runInContext([
  script('common').split('\n').find(line=>line.startsWith('const hours=')),script('island-clock'),
  script('day-night-controller'),'\n;({client:islandClock,sample:dayNight.sample})'
 ].join('\n'),ctx)
 return {client,sample,advance:n=>{now+=n}}
}

test('Khách và cư dân không đọc giờ Windows, bù ping, refresh và sleep',()=>{
 const a=session('Asia/Tokyo'),b=session('America/New_York')
 assert.equal(a.client.read(),null)
 a.client.sync(anchor-50,100,settings)
 b.client.sync(anchor-110,220,settings)
 a.advance(15000);b.advance(15000)
 assert.equal(a.client.read().minute,481)
 assert.equal(a.client.read().total,b.client.read().total)
 const late=session('UTC')
 late.client.sync(anchor+15000,0,settings)
 assert.equal(late.client.read().total,a.client.read().total)
 a.client.sync(anchor+15100,0)
 assert.equal(a.client.read().total,late.client.read().total+80)
 a.client.sync(anchor+86400000,0)
 assert.equal(a.client.read().day,5)
 a.advance(21600000)
 assert.equal(a.client.read().day,6)
 a.client.sync(anchor+108000000,0,{...settings,revision:2,paused:true})
 a.client.sync(anchor+108000001,0,settings)
 a.advance(21600000)
 assert.equal(a.client.read().day,1)
 assert.equal(a.client.read().minute,480)
})

test('HUD-03 · Bốn mốc, qua đêm và chuyển tiếp bỏ qua xem thử và ghi đè',()=>{
 const {sample}=session('UTC')
 const at=(m,config=settings,preview)=>sample({ms:m*60000,multiplier:4,config},preview)
 for(const [minute,key] of [[0,'moon'],[299,'moon'],[300,'dawn'],[419,'dawn'],[420,'sun'],
  [1019,'sun'],[1020,'dusk'],[1199,'dusk'],[1200,'moon'],[1439,'moon']])assert.equal(at(minute).key,key)
 const dusk=at(1020+50/60)
 assert.ok(Math.abs(dusk.power-.09)<1e-10)
 assert.equal(dusk.tint,session('Asia/Tokyo').sample({ms:61250000,config:settings,multiplier:4}).tint)
 assert.equal(at(1022).changing,false)
 const manual={...settings,lightingMode:'MANUAL',lightingOverride:'moon'}
 assert.deepEqual(at(500,manual),at(500))
 assert.deepEqual(at(500,settings,'moon'),at(500))
 const {client,advance}=session('UTC')
 client.sync(anchor,0,manual)
 assert.equal(client.read().config.lightingMode,'AUTO')
 assert.equal(client.read().config.lightingOverride,null)
 advance(21600000)
 assert.equal(client.read().day,2)
 assert.equal(client.read().multiplier,4)
 assert.equal(at(500).key,'sun')
 assert.equal(at(500,{...settings,starts:[480,600,700,800]}).key,'dawn')
})

test('Chỉ trang Đảo mẫu có bộ chọn thủ công, cả hai chế độ index đều không có',()=>{
 const code=script('app').split('\n').find(line=>line.includes("button'))b.onclick=()=>{time=b.id"))
 const buttons=['sun','moon'].map(id=>({id}))
 for(const shared of [false,true]){
  vm.runInNewContext(code,{isDemo:false,shared,$$:()=>buttons})
  assert.ok(buttons.every(b=>!b.onclick))
 }
 const ctx=vm.createContext({time:null,$$:()=>buttons,isDemo:true,shared:false,timeDisplay(){},update(){}})
 vm.runInContext(code,ctx)
 buttons[1].onclick()
 assert.equal(ctx.time,'moon')
})

test('CLOCK-02 · giờ thực 1:1 không chịu tốc độ hay tạm dừng của đảo',()=>{
 const midnight=Date.parse('2026-12-31T17:00Z')
 for(const zone of ['Pacific/Honolulu','Asia/Tokyo']){
  const {client,advance}=session(zone)
  client.sync(midnight-1000,0,{...settings,paused:true})
  const before=client.read()
  advance(1000)
  assert.equal(client.read().serverTime,midnight)
  assert.equal(client.read().total,before.total)
 }
 assert.match(script('clock-hud'),/Asia\/Ho_Chi_Minh/)
})
