import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const script=name=>readFileSync(new URL('../js/'+name+'.js',import.meta.url),'utf8')
const step=180*60000,t=Date.parse('2026-12-31T14:00Z')
const {Client,civil}=vm.runInNewContext(script('island-clock')+'\n'+script('clock-hud')+'\n;({Client:IslandClockClient,civil:clockCivil})')
function packet(startMs,phase,cycleNumber){
 const endMs=startMs+step,next=[2,3,4,5].map(n=>startMs+n*step)
 return {islandId:'diary',revision:1,serverTime:startMs,realAnchorAt:t,gameAnchorMs:0,
  realHoursPerGameDay:6,paused:false,lightingMode:'AUTO',lightingOverride:null,starts:[300,420,1020,1200],transitionDuration:25,
  light:{phase,startMs,endMs,cycleNumber,next,windowId:[1,startMs,next.at(-1)].join('/'),version:1}}
}

test('CLOCK-04 · both window origins, repeated reads, overlap, reconnect, duplicates and island switch',()=>{
 for(const [phase,cycles] of [['DAY',[30,30,31,31,32]],['NIGHT',[30,31,31,32,32]]]){
  let now=0
  const a=new Client(()=>now),b=new Client(()=>now)
  const c=packet(t,phase,30)
  for(const client of [a,b])client.sync(t,0,c)
  for(const [i,cycle] of cycles.entries()){
   const light=(phase==='DAY')===(i%2===0)?'DAY':'NIGHT'
   now=i*step
   const fresh=packet(t+now,light,cycle)
   for(let j=0;j<2;j++)b.sync(t+now,0,fresh)
   b.sync(t+now,0,packet(t+now,light,cycle+1))
   b.sync(t+now,0,{...fresh,light:{...fresh.light,next:[fresh.light.next[0]+60000,...fresh.light.next.slice(1)]}})
   assert.equal(b.light.next[0],fresh.light.next[0])
   b.sync(t+now,0,packet(t+now,light,undefined))
   for(const delta of [0,1,step-1]){
    now=i*step+delta
    for(const client of [a,b]){
     assert.equal(client.read().light.cycleNumber,cycle)
     assert.equal(client.read().light.phase,light)
    }
   }
  }
  now=5*step
  assert.equal(a.read().light,null)
  const tail=packet(t+now,phase==='DAY'?'NIGHT':'DAY',cycles.at(-1)+(phase==='NIGHT'?1:0))
  a.sync(t+now,0,{...tail,light:{...tail.light,cycleNumber:777}})
  assert.equal(a.read().light,null)
  a.sync(t+now,0,tail)
  assert.equal(a.read().light.cycleNumber,tail.light.cycleNumber)
  a.sync(t,0,c)
  assert.equal(a.read().light.cycleNumber,tail.light.cycleNumber)
  a.identify('other','Other')
  a.sync(t,0,c)
  assert.equal(a.read(),null)
  a.sync(t,0,{...c,islandId:'other',light:{...c.light,cycleNumber:1}})
  assert.equal(a.read().light.cycleNumber,1)
 }
})
test('CLOCK-04 · legacy and unsafe cycle values keep the countdown, never guess after sleep',()=>{
 for(const n of [0,-1,null,undefined,'3',1.5,Number.MAX_SAFE_INTEGER+1]){
  const a=new Client(()=>0)
  a.sync(t,0,packet(t,'NIGHT',n))
  assert.equal(a.read().light.remaining,step)
  assert.equal(a.read().light.cycleNumber,undefined)
 }
 let ms=0
 const a=new Client(()=>ms)
 a.sync(t,0,packet(t,'NIGHT',Number.MAX_SAFE_INTEGER))
 ms=step
 assert.equal(a.read().light.cycleNumber,undefined)
})
test('CLOCK-04 · GMT+7 regardless of localDate, New Year, leap day, Monday, midnight at dawn',()=>{
 for(const [iso,vi,en] of [
  ['2026-12-31T17:00Z','Thứ Sáu, 01/01/2027','Friday, 1 January 2027'],
  ['2027-01-03T17:00Z','Thứ Hai, 04/01/2027','Monday, 4 January 2027'],
  ['2028-02-28T17:00Z','Thứ Ba, 29/02/2028','Tuesday, 29 February 2028'],
  ['2028-02-29T17:00Z','Thứ Tư, 01/03/2028','Wednesday, 1 March 2028']
 ]){
  const midnight=Date.parse(iso)
  for(const [span,expected] of [[step,51],[60000,50]]){
   let now=0
   const c=new Client(()=>now)
   c.sync(midnight-1,0,{...packet(midnight-span,'NIGHT',50),serverTime:midnight-1,localDate:'1900-01-01'})
   assert.equal(civil(c.read().serverTime,false).time,'23:59 · GMT+7')
   assert.equal(c.read().light.cycleNumber,50)
   now++
   assert.equal(civil(c.read().serverTime,true).time,'00:00 · GMT+7')
   assert.equal(civil(c.read().serverTime,false).date,vi)
   assert.equal(civil(c.read().serverTime,true).date,en)
   assert.equal(c.read().light.cycleNumber,expected)
  }
 }
})
