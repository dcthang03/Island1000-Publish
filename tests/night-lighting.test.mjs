import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
const source=readFileSync(new URL('../js/night-lighting.js',import.meta.url),'utf8')
function setup(){
 const cfg={revision:1,mode:'always',darkness:98,radius:12,softness:75,brightness:85}
 const ctx=vm.createContext({
  islandClock:{islandId:'diary'},islandData:{enabled:true,client:{rpc:()=>({abortSignal:async()=>({data:cfg})})}},
  shared:true,document:{hidden:false},performance:{now:()=>1000},AbortSignal,
  npcSystem:{control:{player:{position:[2,3]}}},visiting:null,draft:null,camera:{scale:4},
  screen:()=>[200,100],mapViewport:{w:1000,h:800},worldLight:{night:0}
 })
 return {ctx,lighting:vm.runInContext(source+'\nnightLighting',ctx),cfg}
}
test('smooth gradient has no hard edge, is monotone, and reaches full outside darkness',()=>{
 const {lighting}=setup()
 assert.equal(lighting.valid({revision:1,mode:'night',darkness:100,radius:40,softness:100,brightness:100}),true)
 assert.equal(lighting.valid({revision:1,mode:'night',darkness:101,radius:40,softness:100,brightness:100}),false)
 const s=lighting.stops(.98,85,75)
 assert.ok(Math.abs(s[0][1]-.147)<1e-8);assert.ok(s.every(([at,a],i)=>!i||at>s[i-1][0]&&a>=s[i-1][1]))
 assert.equal(s.at(-1)[0],1);assert.equal(s.at(-1)[1],.98)
})
test('overlay follows character projection and disappears without player or in interior',async()=>{
 const {ctx,lighting}=setup();let fills=0,transform,gradientStops=[]
 const g={save(){},restore(){},translate(x,y){transform=[x,y]},scale(x,y){transform.push(x,y)},createRadialGradient(){return {addColorStop(...v){gradientStops.push(v)}}},fillRect(){fills++}}
 lighting.paint(g,1000)
 await new Promise(resolve=>setImmediate(resolve))
 lighting.paint(g,1042);lighting.paint(g,1084)
 assert.ok(fills>0);assert.equal(transform[0],200);assert.equal(transform[1],100);assert.ok(Math.abs(transform[3]/transform[2]-.53)<1e-9)
 assert.ok(gradientStops.length>0)
 const before=fills;ctx.visiting={};lighting.paint(g,1126);assert.equal(fills,before)
 ctx.visiting=null;ctx.npcSystem.control.player=null;lighting.paint(g,1168);assert.equal(fills,before)
})
