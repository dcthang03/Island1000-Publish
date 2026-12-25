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

const minute=60000
function windowAt(startMs,phase='DAY',length=175){
 const endMs=startMs+length*minute,next=[endMs+150*minute,endMs+345*minute]
 return {version:1,phase,startMs,endMs,next,windowId:[1,startMs,next.at(-1)].join('/')}
}
const stamp=Date.parse('2026-12-21T20:00:00+07:00')
const fixture=windowAt(stamp-10*minute)
const clientConfig={...settings,lightingMode:'MANUAL',lightingOverride:'moon',light:fixture}
test('CLOCK-03 · two zones, four legacy marks, pause and manual lights cannot override the server',()=>{
 const a=session('Pacific/Honolulu'),b=session('Asia/Tokyo')
 a.client.sync(stamp-25,50,clientConfig)
 b.client.sync(stamp-125,250,{...clientConfig,paused:true,starts:[0,1,2,3]})
 assert.equal(a.client.read().config.lightingMode,'AUTO')
 assert.equal(a.client.read().config.lightingOverride,null)
 assert.equal(a.client.read().multiplier,4)
 assert.equal(a.client.read().light.remaining,165*minute)
 assert.equal(b.client.read().light.remaining,165*minute)
 assert.equal(b.sample(b.client.read()).key,'sun')
 for(const n of [165*minute-1,1,1,11999,13000,150*minute-25001,1]){
  a.advance(n);b.advance(n)
  const l=a.client.read(),s=a.sample(l)
  assert.equal(l.light.position,b.client.read().light.position)
  assert.equal(s.power,b.sample(b.client.read()).power)
  if(l.serverTime===fixture.endMs-1)assert.equal(l.light.remaining,1)
  if(l.serverTime===fixture.endMs){
   assert.equal(s.key,'moon');assert.equal(s.power,0);assert.equal(l.light.position,50)
  }
  if(l.serverTime===fixture.endMs+1)assert.ok(s.power>0&&s.power<1)
  if(l.serverTime===fixture.endMs+12000){
   const late=session('UTC')
   late.client.sync(l.serverTime,0,{...settings,light:windowAt(fixture.endMs,'NIGHT',150)})
   const fresh=late.sample(late.client.read())
   assert.equal(s.tint,fresh.tint)
   assert.equal(s.power,.48*.48*(3-2*.48))
   for(const k of ['power','night','ship'])assert.equal(s[k],fresh[k])
  }
  if(l.serverTime===fixture.endMs+25000)assert.equal(s.changing,false)
 }
 assert.equal(a.client.read().light.position,0)
 assert.equal(a.client.read().light.phase,'DAY')
 assert.equal(a.sample(a.client.read()).power,1)
 a.advance(195*minute)
 assert.equal(a.client.read().light,null)
 assert.equal(a.sample(a.client.read()),null)
})
test('CLOCK-03 · stale, cross-island, conflicting and malformed windows, reconnect and legacy server',()=>{
 const {client}=session('GMT')
 client.sync(stamp,0,settings)
 assert.equal(client.read().light,null)
 client.identify('diary')
 client.sync(stamp,0,clientConfig)
 for(const c of [{islandId:'elsewhere'},{light:{...fixture,phase:'NIGHT'}},{light:{...fixture,version:9}},
  {light:windowAt(stamp-10*minute,'DAY',149)},{light:{...fixture,next:[1]}},{light:{...fixture,windowId:'bad'}}]){
  client.sync(stamp+dayMs,0,{...clientConfig,...c})
  assert.equal(client.read().serverTime,stamp)
 }
 client.sync(stamp+100,0,{...clientConfig,light:windowAt(stamp-10*minute,'NIGHT')})
 assert.equal(client.read().light.phase,'DAY')
 client.sync(stamp-1000,0,{...clientConfig,revision:2})
 assert.equal(client.read().config.revision,1)
 const later=stamp+dayMs
 client.sync(later,0,{...settings,light:windowAt(later,'NIGHT',195)})
 assert.equal(client.read().light.phase,'NIGHT')
 assert.equal(client.read().light.remaining,195*minute)
 client.identify('other')
 assert.equal(client.read(),null)
})
const dayMs=86400000

test('CLOCK-03 · failed refresh backs off and a wake uses only the room clock',async()=>{
 let now=0,requests=0,online=false
 const ctx={performance:{now:()=>now},document:{hidden:false},navigator:{onLine:true},AbortSignal,
  islandProtectedFetch:async url=>{
   assert.equal(url,'http://localhost/clock-config')
   requests++
   if(!online)throw Error('timeout')
   return {ok:true,json:async()=>({...clientConfig,serverTime:stamp})}
  }}
 const client=vm.runInNewContext(script('island-clock')+'\n;islandClock',ctx)
 client.api='http://localhost'
 await Promise.all([client.request(),client.request()])
 for(now=500;now<10000;now+=500)await client.request()
 assert.equal(requests,1)
 await client.request()
 assert.equal(requests,2)
 assert.equal(client.read(),null)
 online=true;now+=3001
 await client.request(true)
 assert.equal(requests,3)
 assert.equal(client.read().light.phase,'DAY')
 ctx.document.hidden=true
 now+=2*dayMs
 await client.request(true)
 assert.equal(requests,3)
 assert.equal(client.read().light,null)
})
test('CLOCK-03 · reference Mondays at 20:00, seconds, rounded minutes and languages',()=>{
 const {text,at}=vm.runInNewContext(script('island-clock')+'\n'+script('clock-hud')+'\n;({text:lightCountdown,at:currentLight})')
 const a=at(fixture,stamp)
 assert.equal(text(a,false),'2 giờ 45 phút nữa là trời tối')
 assert.equal(text(a,true),'Nightfall in 2 hours 45 minutes')
 assert.equal(fixture.endMs,Date.parse('2026-12-21T22:45:00+07:00'))
 const week2=stamp+7*dayMs
 assert.equal(text(at(windowAt(week2-55*minute),week2),false),'2 giờ nữa là trời tối')
 const night=n=>({phase:'NIGHT',remaining:n})
 assert.equal(text(night(47*minute),false),'47 phút nữa là trời sáng')
 assert.equal(text(night(46*minute+1),true),'Sunrise in 47 minutes')
 assert.equal(text(night(35*minute),true),'Sunrise in 35 minutes')
 assert.equal(text(night(135*minute),true),'Sunrise in 2 hours 15 minutes')
 assert.equal(text({phase:'DAY',remaining:105*minute},true),'Nightfall in 1 hour 45 minutes')
 assert.equal(text({phase:'DAY',remaining:5*minute},true),'Nightfall in 5 minutes')
 assert.equal(text(night(minute),false),'1 phút nữa là trời sáng')
 assert.equal(text(night(minute-1),true),'Sunrise in 60 seconds')
 assert.equal(text(night(1),false),'1 giây nữa là trời sáng')
 assert.equal(text(null,true),'Syncing…')
 assert.equal(text(null,false),'Đang đồng bộ…')
 const midnight=Date.parse('2026-12-31T17:00Z'),crossing=windowAt(midnight-100*minute,'NIGHT')
 assert.ok(at(crossing,midnight).position>at(crossing,midnight-1).position)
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
 const civil=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
 assert.equal(civil.format(midnight-1),'2026-12-31')
 assert.equal(civil.format(midnight),'2027-01-01')
 assert.doesNotMatch(script('clock-hud'),/hhmm|realHoursPerGameDay|lightingOverride|\.starts\b/)
})
