import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const code=readFileSync(new URL('../js/island-map.js',import.meta.url),'utf8')
const env={Path2D:class{}}
vm.runInNewContext(code,env)
test('North-up atlas matches game ground coordinates, viewport and cursor inverse',()=>{
 for(const z of [1,4,12]){
  const m=env.mapProjection(220,220,[-100,-100,100,100],z,[20,12])
  const [x,y]=m.inverse(m.world([16,-4]))
  assert.ok(Math.hypot(x-20,y-12)<1e-9)
  assert.ok(m.world([-1,-1])[1]<m.world([0,0])[1])
  assert.equal(m.world([-1,-1])[0],m.world([0,0])[0])
 }
})
test('Only visible live room members with current presence, NPC and self use distinct groups',()=>{
 const actor={id:'a'},b={id:'b'},npc={id:'n',npcId:'n'},hidden={id:'hidden',visible:false}
 const v={actor,link:{online:true},ready:true,roster:new Map([actor,b,npc,hidden].map(a=>[a.id,a]))}
 const opt={residents:true,npcs:true,player:true}
 const diag={roster:[['a'],['b'],['hidden'],['other']],measured:10}
 let result=env.mapMarkers(v,diag,opt,50)
 assert.deepEqual([...result.residents],[b])
 assert.deepEqual([...result.player],[actor])
 assert.deepEqual([...result.npcs],[npc])
 assert.equal(env.mapMarkers(v,diag,opt,6600).residents.length,0)
 diag.roster=[['a']]
 assert.equal(env.mapMarkers(v,diag,opt,500).residents.length,0)
 assert.equal(env.mapMarkers(v,diag,{...opt,npcs:false},500).npcs.length,0)
 v.link.online=false
 assert.ok(Object.values(env.mapMarkers(v,diag,opt,500)).every(g=>!g.length))
})
