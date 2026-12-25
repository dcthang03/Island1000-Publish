import {test} from 'node:test'
import assert from 'node:assert/strict'
import '../js/money.js'
import {NpcDialog,servicePrice} from '../js/characters/crowd/npc-dialog.js'
test('05 · Talk visibility, busy, private balances and consent before paid start',()=>{
 const sent=[],npc={id:'Arthur',npcId:'n',talkReady:true}
 const view={talkAllowed:true,player:{},encounters:{},npcOffers:{},roster:new Map([[npc.id,npc]]),
  link:{intent:{clear(){}},online:true,outdoors:true,send:(_,x)=>sent.push(x)},camera:{releaseFollow(){}}}
 const ui=new NpcDialog(view)
 assert.equal(ui.availability(npc)[0],'disabled')
 view.npcOffers.n={allowed:true,billing:'SPONSORED'}
 assert.equal(ui.availability(npc)[0],'available')
 npc.talkBusy=true
 assert.equal(ui.availability(npc)[0],'busy')
 npc.talkBusy=false
 globalThis.islandLocale={lang:'vi'}
 const price={method:'FIXED_REQUEST_PRICE',version:17,fixed:'0.00000005'}
 view.npcOffers.n={allowed:true,billing:'PAID',price,available:'0.01000000',maximum:'0.00500000'}
 globalThis.confirm=text=>{
  assert.match(text,/\$0\.00000005/)
  assert.match(text,/\$0\.00500000/)
  assert.match(text,/Khả dụng · \$000\.01\n/)
  return false
 }
 ui.start(npc)
 assert.equal(sent.length,0)
 globalThis.confirm=()=>true
 ui.start(npc)
 assert.equal(sent[0].offer,17)
 assert.equal(sent[0].available,undefined)
 const label={}
 ui.target=npc.id
 ui.box={querySelector:()=>label}
 Object.assign(view.npcOffers.n,{paid:'0.00000005',available:'1234.56999999'})
 ui.billing()
 assert.equal(label.textContent,'Phiên $0.00000005 · Khả dụng $1,234.56')
 assert.doesNotMatch(servicePrice({method:'METERED',markup:'150'},true),/150/)
})

test('07 · older diagnostics stay private and access notices retain their meaning',()=>{
 const ui=new NpcDialog({})
 const seen=[]
 ui.turn={}
 ui.finish=message=>seen.push(message)
 for(const lang of ['vi','en']){
  globalThis.islandLocale={lang}
  for(const code of ['npc_pause','connection','provider','api_key','pricing','global_budget','model','parameters']){
   ui.receive({event:'problem',code,message:'private'})
   assert.equal(seen.pop(),lang==='en'?"Let's talk later.":'Chúng ta nói chuyện tiếp sau nhé.')
  }
  ui.receive({event:'problem',code:'access',message:'access'})
  assert.equal(seen.pop(),'access')
 }
})

test('DIALOGUE-01 · empty open unlocks input, private greeting delivered once, no restart on restore',()=>{
 const ui=new NpcDialog({}),rows=[]
 Object.assign(ui,{session:'captain',box:{classList:{contains:()=>true}},input:{disabled:true},finish(){},add(text){rows.push(text)}})
 ui.receive({session:'captain',phase:'CONVERSATION_ACTIVE',greeting:''})
 assert.equal(ui.input.disabled,false)
 assert.deepEqual(rows,[])
 const greeting={session:'captain',event:'greeting',greeting:'Ahoy!'}
 ui.receive({...greeting,session:'stale'})
 ui.receive(greeting);ui.receive(greeting)
 assert.deepEqual(rows,['Ahoy!'])
 ui.receive({session:'captain',phase:'CONVERSATION_ACTIVE',greeting:''})
 ui.receive(greeting)
 assert.deepEqual(rows,['Ahoy!'])
 ui.greetingPending=true;ui.turn={request:'sent'}
 ui.receive(greeting)
 assert.deepEqual(rows,['Ahoy!'])
})
