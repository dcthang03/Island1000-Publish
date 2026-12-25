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
 const ctx={shared:true,identity:{current:()=>({phase:record?'ready':'visitor',record})},islandLocale:{lang:'vi',locale:'vi'},npcSystem:{control:{actor:{id:'me'}}},document:{hidden:false,body:root,createElement:t=>new Node(t),querySelector:s=>s.startsWith('.spiritEnergy')?energy:hud},setInterval:()=>1,clearInterval(){},Date,crypto:{randomUUID:()=>other},islandData:{mail:async(action,member,args)=>{calls.push({action,member,args});if(action==='resolve')return {name:'Cư dân thử',recipient:person,house:other,self:false};if(action==='send')return {id:other};return {unread:2,letters:[]}}}}
 vm.runInNewContext(source,ctx)
 return {api:ctx.islandMailbox,root,energy,calls,logout:()=>record=null}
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
 assert.match(menu,/slots=12/)
 assert.match(menu,/position\(runner\.b,6\)/)
 assert.match(menu,/position\(bubble,0\)/)
 assert.match(menu,/fixed\('Xem tường','book',1/)
 assert.match(menu,/fixed\('Gửi thư','mail',3/)
 assert.match(menu,/position\(a\.b,11\)/)
 assert.match(menu,/at\('Xem tường','book',1/)
 assert.match(menu,/at\('Gửi thư','mail',3/)
 assert.match(read('index.html'),/js\/mailbox\.js\?v=[a-f0-9]{16}/)
})
