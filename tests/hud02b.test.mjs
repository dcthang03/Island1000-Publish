import test from 'node:test'
import assert from 'node:assert/strict'
import {groundPace} from '../js/characters/owner/rules.js'
import {SmartTargets,canHighlight,canOutline} from '../js/characters/crowd/targets.js'

test('HUD-03 · Bấm đất chỉ dừng trong dung sai, đi bộ ở mọi khoảng cách',()=>{
 for(const d of [0,.1,.179])assert.equal(groundPace(d),'idle')
 for(const d of [.18,.3,.5,2.99,3,3.01,12,12.01,58,300])assert.equal(groundPace(d),'walk')
})

// Mô phỏng vùng alpha đặc hình chữ nhật, trong suốt ở phần còn lại của khung.
function board(w,h){
 const data=new Uint8ClampedArray(w*h*4)
 const context={
  clearRect(){data.fill(0)},save(){},restore(){this.globalCompositeOperation='source-over'},
  drawImage(source,x,y,width,height){
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    if(source((i+.5-x)/width,(j+.5-y)/height))
     data[4*(j*w+i)+3]=this.globalCompositeOperation==='destination-out'?0:255
   }
  },
  getImageData(){return {data}}
 }
 return {getContext:()=>context}
}
function scene(){
 const body=(id,x=0)=>({
  x,y:0,w:80,h:80,cover:[],masks:[],
  actor:{id,instanceId:id,controllerMode:'Human',visible:true},
  art:{source:(u,v)=>u>=.375&&u<.625&&v>=.125&&v<.875}
 })
 const a=body('a'),b=body('b',26),me=body('me')
 const entities=[me.actor,a.actor,b.actor]
 const encounters={contacts:new Map([['a',{ticket:1}],['b',{ticket:2}]]),greeting:()=>['available']}
 const v={actor:me.actor,player:me.actor,roster:new Map(entities.map(a=>[a.id,a])),encounters,
  link:{online:true,outdoors:true,epoch:1},chat:{availability:a=>[a.talkReady?'available':'disabled']},
  highlight(a){this.hover=a}}
 const engine={entities,control:v,order:[a],displayed:new Set(entities),nameplates:{labels:new Map()},
  opaque:(o,x,y)=>o.art.source((x-o.x)/o.w,(y-o.y)/o.h)}
 const camera={scale:1,ox:0,oy:0}
 Object.assign(globalThis,{board,panels:()=>[camera],desktopHUD:true,draft:null,visiting:null,
  mapMenu:{active:false},$:s=>s==='#library'?{hidden:true}:null})
 return {a,b,me,engine,v,camera,t:new SmartTargets(engine)}
}

test('Vùng 10 px theo CSS bám phần đặc, bỏ qua nền và phần sau nhà',()=>{
 const {a,b,t,camera,engine}=scene()
 for(const k of [.5,1,2,5,12,44]){
  camera.scale=k
  assert.equal(t.pick([30*k-10,40*k]),a.actor)
  assert.equal(t.pick([30*k-11,40*k]),null)
  assert.equal(t.pick([40*k,70*k+9]),a.actor)
  assert.equal(t.pick([40*k,70*k+11]),null)
 }
 camera.scale=1
 b.x=0
 a.cover=[b]
 assert.equal(t.pick([40,40]),null)
 assert.equal(t.pick([26,40]),null)
 engine.nameplates.labels.set(a.actor,{y:8,node:{getBoundingClientRect:()=>({left:20,right:60,top:0,bottom:8})}})
 assert.equal(t.pick([42,4]),null)
 b.x=10
 assert.equal(t.pick([35,40]),a.actor)
 assert.equal(t.pick([43,40]),null)
})

test('Ưu tiên tên, điểm chạm trực tiếp, khoảng cách, thứ tự vẽ và bản thân',()=>{
 const {a,b,me,t,engine}=scene()
 engine.order=[a,b]
 assert.equal(t.pick([52,30]),a.actor)
 assert.equal(t.pick([53,30]),b.actor)
 engine.order.reverse()
 assert.equal(t.pick([53,30]),a.actor)
 assert.equal(t.pick([55,30]),b.actor)
 engine.nameplates.labels.set(b.actor,{y:35,node:{getBoundingClientRect:()=>({left:32,right:56,top:21,bottom:35})}})
 assert.equal(t.pick([40,30]),b.actor)
 engine.nameplates.labels.clear()
 engine.order=[b,me]
 assert.equal(t.pick([49,30]),b.actor)
 assert.equal(t.pick([36,30]),me.actor)
 engine.order=[a,me]
 assert.equal(t.pick([40,30]),me.actor)
})

test('Vùng hỗ trợ chỉ chọn người có thể nói chuyện',()=>{
 const {v,a,me}=scene()
 const person=a.actor
 assert.equal(canHighlight(v,me.actor),false)
 assert.equal(canHighlight(v,person),true)
 person.action={key:'wave'}
 assert.equal(canHighlight(v,person),false)
 person.action=null
 person.controllerMode='None'
 assert.equal(canHighlight(v,person),false)
 person.npcId='npc'
 assert.equal(canHighlight(v,person),false)
 person.talkReady=true
 assert.equal(canHighlight(v,person),true)
 person.talkBusy=true
 assert.equal(canHighlight(v,person),false)
})

test('Theo người đang chạy, giữ mục tiêu lúc nhấn, hủy nếu mất người hoặc đổi phiên',()=>{
 const {a,b,t,engine,v}=scene()
 t.move([26,30])
 assert.equal(t.selected(),a.actor)
 a.x=18
 assert.equal(t.selected(),null)
 a.x=1
 const lock=t.begin([26,30])
 b.x=-9
 engine.order=[a,b]
 assert.equal(t.selected(),a.actor)
 v.roster.delete('a')
 assert.equal(t.selected(),null)
 assert.equal(t.finish(lock),false)
 const next=t.begin([26,30])
 v.encounters.contacts.delete('b')
 assert.equal(t.finish(next),false)
 const ground=t.begin([230,80])
 v.link.epoch++
 assert.equal(t.finish(ground),false)
})

test('INTERACT-01 · Viền mục tiêu trực tiếp còn có hành động khác khi bận nói chuyện',()=>{
 const {v,a,me,engine,t}=scene()
 a.actor.action={key:'wave'}
 assert.equal(canHighlight(v,a.actor),false)
 assert.equal(canOutline(v,a.actor),true)
 t.move([40,40])
 assert.equal(t.selected(),a.actor)
 a.actor.visible=false
 assert.equal(t.selected(),null)
 a.actor.visible=true
 engine.order=[me]
 t.move([40,40])
 assert.equal(t.selected(),me.actor)
 v.link.online=false
 assert.equal(t.selected(),null)
})
