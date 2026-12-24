import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Motion,defaults} from '../js/characters/spirit/vessel.js'
import {spiritData,previewSteps} from '../js/characters/spirit/data.js'

test('Nautilus · 144 phase intervals at cruise, fixed front when disabled',()=>{
 assert.equal(defaults.rotationSpeed,60)
 for(const fps of [24,60,144]){
  const motion=new Motion()
  motion.hover=true
  for(let i=0;i<fps*3;i++)motion.step(1/fps)
  const start=motion.angle
  for(let i=0;i<fps*6;i++)motion.step(1/fps)
  assert.ok(Math.abs(motion.angle-start)<.0001)
  motion.params.hoverRotationEnabled=false
  for(let i=0;i<fps*2;i++)motion.step(1/fps)
  assert.equal(motion.angle,0)
  assert.equal(motion.speed,0)
 }
})
test('Nautilus · short return and interrupted hover',()=>{
 for(const a of [0,4,87,179,180,181,269,358]){
  const m=new Motion()
  m.hover=true;m.step(.1);m.angle=a;m.hover=false;m.step(.01)
  assert.equal(m.returning.x,a>=180?a-360:a)
  m.hover=true;m.step(.05);assert.equal(m.returning,null)
  m.hover=false
  for(let j=0;j<72;j++)m.step(1/24)
  assert.equal(m.angle,0)
 }
})
test('Nautilus · clamps and settles exactly, always monotone',()=>{
 const m=new Motion()
 for(const target of [1,.75,.5,.25,.1,.01,-.1,1.2]){
  m.params.spiritLevel=target
  const final=Math.max(0,Math.min(1,target))
  for(let i=0;i<50;i++){
   const old=m.level
   m.step(1/24)
   assert.ok(m.level>=Math.min(old,final)&&m.level<=Math.max(old,final))
  }
  assert.equal(m.level,final)
 }
})
test('Preview · no access for residents or managers and no cross-instance state',()=>{
 for(const role of ['resident','manager','owner']){
  let live=true
  const row=Object.freeze({instanceId:'a',spiritLevel:.42})
  const d=spiritData({role,live:()=>live},()=>row)
  assert.deepEqual(d.current(),{level:1,source:'preview'})
  d.select('a')
  assert.deepEqual(d.current(),{level:.42,source:'server'})
  for(const n of previewSteps)assert.equal(d.preview(n).level,role==='owner'?n/100:.42)
  assert.equal(d.preview(null).level,.42)
  assert.equal(d.preview(93).level,.42)
  d.preview(10);d.select('b')
  assert.deepEqual(d.current(),{level:1,source:'preview'})
  d.preview(0);live=false
  assert.deepEqual(d.current(),{level:1,source:'preview'})
 }
})
