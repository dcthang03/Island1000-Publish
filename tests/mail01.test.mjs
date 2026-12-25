import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const source=read('js/mailbox.js')
const home='11111111-1111-1111-1111-111111111111',person='22222222-2222-2222-2222-222222222222',other='33333333-3333-3333-3333-333333333333'
function setup(){
 const calls=[]
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.open=false;this.value='';this.className='';this.classList={toggle(){}}}
  append(n){n.remove();this.children.push(n);n.parentElement=this}
  remove(){if(this.parentElement){const a=this.parentElement.children;a.splice(a.indexOf(this),1);this.parentElement=null}}
  replaceChildren(){for(const n of [...this.children])n.remove()}
  setAttribute(){}
  querySelector(sel){return this.children.find(x=>'.'+x.className===sel)}
  focus(){}
  showModal(){this.open=true}
  close(){this.open=false;this.onclose?.()}
 }
 const root=new Node('body'),energy=new Node('div'),hud=new Node('div')
 root.append(energy);root.append(hud)
 let record={membership_id:home,house_id:home}
 const house={remote:{id:other}};let near=true
 const ctx={shared:true,entries:[house],buildingInteractions:{near:e=>e===house&&near,rangeLabel:()=> 'Đến trong phạm vi 25 m quanh nhà'},notice:()=>{},identity:{current:()=>({phase:record?'ready':'visitor',record})},islandLocale:{lang:'vi',locale:'vi'},npcSystem:{control:{actor:{id:'me'}}},document:{hidden:false,body:root,createElement:t=>new Node(t),querySelector:s=>s.startsWith('.spiritEnergy')?energy:hud},setInterval:()=>1,clearInterval(){},Date,crypto:{randomUUID:()=>other},islandData:{mail:async(action,member,args)=>{calls.push({action,member,args});if(action==='resolve')return {name:'Cư dân thử',recipient:person,house:other,self:false};if(action==='send')return {id:other};return {unread:2,letters:[]}}}}
 vm.runInNewContext(source,ctx)
 return {api:ctx.islandMailbox,root,energy,calls,logout:()=>record=null,far:()=>near=false}
}
test('MAIL-01: one mailbox under energy, house and CAR route to authenticated RPC',async()=>{
 const {api,root,energy,calls}=setup();api.sync()
 assert.equal(energy.children[0].id,'residentMailbox')
 assert.equal(api.house({remote:{id:home}}),null)
 assert.equal(api.house({remote:{id:other,demo:true}}),null)
 assert.equal(api.actor({instanceId:person,npcId:'npc'}),null)
 const targets=[api.house({remote:{id:other}}),api.actor({instanceId:person})]
 for(const to of targets){
  await api.compose(to)
  const dialog=root.children.find(x=>x.id==='residentMailDialog')
  const form=dialog.children[1].children.find(x=>x.tag==='form')
  form.children.find(x=>x.tag==='textarea').value='test'
  await form.onsubmit({preventDefault(){}})
  dialog.close()
 }
 const sent=calls.filter(x=>x.action==='send')
 assert.deepEqual(sent.map(x=>x.args.p_kind),['house','instance'])
 assert.ok(sent.every(x=>x.member===home&&x.args.p_expected===person&&x.args.p_body==='test'))
})
test('MAIL-01: logout removes mailbox and clears private dialog',async()=>{
 const {api,root,energy,logout}=setup();api.sync();await api.inbox()
 const d=root.children.find(x=>x.id==='residentMailDialog')
 assert.equal(d.open,true);logout();api.sync();assert.equal(d.open,false);assert.equal(energy.children.length,0)
})
test('INTERACT-02: reserved slots and shared source versioning',()=>{
 const menu=read('js/context-menu.js')
 assert.match(menu,/slots=8,scale=1\.07/)
 assert.match(menu,/position\(runner\.b,4\)/)
 assert.match(menu,/position\(bubble,0\)/)
 assert.match(menu,/fixed\('Xem tường','book',1/)
 assert.match(menu,/fixed\('Gửi thư','mail',2/)
 assert.match(menu,/position\(a\.b,7\)/)
 assert.match(menu,/at\('Xem tường','book',1/)
 assert.match(menu,/at\('Gửi thư','mail',2/)
 assert.match(menu,/'Ra khỏi nhà':'Vào nhà','door',3/)
 assert.match(menu,/for\(const slot of \[5,6\]\)vacant/)
 assert.doesNotMatch(menu,/Ghé thăm/)
 assert.match(read('index.html'),/js\/mailbox\.js\?v=[a-f0-9]{16}/)
})

test('INTERACT-02: house actions need an active outdoor player within a 25 m circle in world space',()=>{
 const e={parcel:{parcelId:'P001'}},calls=[],ctx={shared:true,houseCenter:()=>[100,200],community:{ownerName:()=>''},entries:[e],completed:()=>true,npcSystem:{},draft:false,visiting:false,$:()=>null,select:()=>calls.push('wall'),notice:()=>calls.push('blocked'),islandLocale:{lang:'vi'}}
 vm.createContext(ctx)
 vm.runInContext(read('js/building-interactions.js')+';globalThis.interactions=buildingInteractions',ctx)
 const api=ctx.interactions
 const view={player:{position:[125.01,200]},link:{outdoors:true},navigation:{door:()=>{throw Error('Must not use entrance or path')}}}
 ctx.npcSystem.control=view
 assert.equal(api.near(e),false)
 const action=api.describe(e).actions.find(x=>x.id==='VIEW_WALL')
 api.run(e,action);assert.deepEqual(calls,['blocked'])
 view.player.position=[125,200];assert.equal(api.near(e),true)
 api.run(e,action);assert.deepEqual(calls,['blocked','wall'])
 for(const p of [[75,200],[100,175],[100,225],[115,220]]){view.player.position=p;assert.equal(api.near(e),true)}
 view.player.position=[118,218];assert.equal(api.near(e),false)
 assert.match(api.rangeLabel(),/25 m/)
 view.player.position=[100,200];view.link.outdoors=false;assert.equal(api.near(e),false)
 view.link.outdoors=true;view.player=null;assert.equal(api.near(e),false)
 assert.ok(!api.describe(e).actions.some(x=>x.id==='VISIT'))
})
test('MAIL-01: distant house cannot open composer or submit after leaving range; street mail stays available',async()=>{
 const {api,root,calls,far}=setup();api.sync()
 const to=api.house({remote:{id:other}})
 await api.compose(to)
 const d=root.children.find(x=>x.id==='residentMailDialog')
 const form=d.children[1].children.find(x=>x.tag==='form')
 form.children.find(x=>x.tag==='textarea').value='test'
 far();await form.onsubmit({preventDefault(){}})
 assert.equal(calls.filter(x=>x.action==='send').length,0)
 d.close();await api.compose(to);assert.equal(d.open,false)
 await api.compose(api.actor({instanceId:person}));assert.equal(d.open,true)
})
