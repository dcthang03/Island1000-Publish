import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
const source=readFileSync(new URL('../js/light-sources.js',import.meta.url),'utf8')
const base={enabled:true,radius:6,softness:85,brightness:80,color:'#ffd18a',dx:0,dy:0}
const cfg={revision:1,enabled:true,profiles:Object.fromEntries(['house','lamp','public','ship'].map(k=>[k,base])),overrides:{'lamp:01':{...base,radius:12},'lamp:02':{...base,enabled:false}},points:{'point:1':{kind:'public',x:2,y:3}}}
const env={entries:[{remote:{id:'a'},residence:{constructionStatus:'completed',yard:{steps:[5,6]}},parcel:{}}],localToWorld:(_,p)=>p,quayBox:{x:-1908,y:-17},invert:([u,v])=>[(u+v/.53)/2,(v/.53-u)/2],shipPose:()=>({u:-1000,v:0}),runTime:0,screen:([x,y])=>[x,y],camera:{scale:4}}
const light=vm.runInContext(source+'\nlightSources',vm.createContext(env))
test('source inventory and independent overrides',()=>{assert.equal(light.valid(cfg),true);assert.equal(light.lamps.length,9);assert.equal(light.sources(cfg).length,11);assert.equal(light.resolve(cfg,'lamp:01','lamp',[0,0]).radius,12);assert.equal(light.resolve(cfg,'lamp:02','lamp',[0,0]),null);assert.equal(light.resolve(cfg,'lamp:03','lamp',[0,0]).radius,6);assert.equal(light.valid({...cfg,profiles:{...cfg.profiles,lamp:{...base,brightness:101}}}),false)})
test('projected radius, offscreen culling and monotone fade',()=>{const p=light.projected({...base,pos:[100,100]},400,300);assert.ok(Math.abs(p.ry/p.rx-.53)<1e-9);assert.equal(light.projected({...base,pos:[-1000,100]},400,300),null);const stops=[];const ctx={save(){},restore(){},translate(){},scale(){},createRadialGradient(){return{addColorStop:(x,y)=>stops.push([x,y])}},fillRect(){}};light.gradient(ctx,p,.8,x=>x);assert.equal(stops[0][1],.8);assert.equal(stops.at(-1)[1],0);assert.ok(stops.every((v,i)=>!i||v[0]>=stops[i-1][0]&&v[1]<=stops[i-1][1]))})
