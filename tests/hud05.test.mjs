import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Link} from '../js/characters/crowd/link.js'

function room(){
 const messages=[]
 const view={diag:{reset(){}},empty(){},encounters:{}}
 const link=new Link(view,'user')
 link.status=()=>{}
 const Original=globalThis.WebSocket
 globalThis.WebSocket=class {
  readyState=1
  send(value){messages.push(JSON.parse(value))}
  close(){this.readyState=3}
 }
 try{link.token='fixture';link.open()}finally{globalThis.WebSocket=Original}
 Object.assign(link,{characterExit:true,active:true,online:true,own:'r1',seat:'s',epoch:'e',map:'island'})
 const ws=link.ws
 const reply=msg=>ws.onmessage({data:JSON.stringify({type:'characterExit',seat:'s',seq:link.seq,...msg})})
 return {link,ws,messages,reply}
}

test('HUD-05: one in-flight exit, ignore stale receipts, retry after rejection, close only after success',async()=>{
 const {link,ws,messages,reply}=room()
 const first=link.saveAndLeave()
 assert.equal(link.saveAndLeave(),first)
 assert.deepEqual(messages,[{op:'characterExit',id:'r1',epoch:'e',map:'island',seat:'s',seq:1}])
 reply({saved:true,seat:'old'})
 reply({saved:true,seq:0})
 assert.equal(link.exit.promise,first)
 assert.equal(ws.readyState,1)
 reply({saved:false})
 await assert.rejects(first)
 assert.ok(link.active)
 const retry=link.saveAndLeave()
 reply({saved:true,seq:1})
 assert.equal(link.exit.promise,retry)
 reply({saved:true})
 await retry
 assert.equal(ws.readyState,3)
 assert.ok(link.parked)
 assert.equal(messages.length,2)
})
test('HUD-05: loss is not a save receipt, spectators and legacy servers cannot exit the actor',async()=>{
 const {link}=room()
 link.characterExit=false
 await assert.rejects(link.saveAndLeave())
 link.characterExit=true;link.active=false
 await assert.rejects(link.saveAndLeave())
 link.active=true
 const result=link.saveAndLeave()
 link.disconnect()
 await assert.rejects(result)
 assert.ok(!link.parked)
})
