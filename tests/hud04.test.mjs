import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=readFileSync(new URL('../js/adaptive-hud.js',import.meta.url),'utf8')
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height})

// Execute the actual controller, including registration, resize scheduling,
// reservation invalidation, and mode transitions. Geometry is synthetic CSS
// pixels; the separate Playwright suite exercises real game DOM.
function fixture(){
 const listeners=new Map(),frames=new Map(),nodes=[]
 let serial=0,width=1920,height=1080
 const add=(name,fn)=>listeners.set(name,fn)
 const node=(selector,geometry,parent=null)=>{
  const attrs=new Map()
  return {
   selector,id:selector.startsWith('#')?selector.slice(1):'',parent,hidden:false,inert:false,
   style:{getPropertyValue(){return ''},setProperty(){}},
   matches(s){return s.split(',').some(x=>x===selector)},
   contains(other){for(let p=other;p;p=p.parent)if(p===this)return true;return false},
   getBoundingClientRect(){return this.hidden?rect(0,0,0,0):geometry()},
   toggleAttribute(n,value){value?attrs.set(n,''):attrs.delete(n)},
   hasAttribute:n=>attrs.has(n),setAttribute:(n,v)=>attrs.set(n,v),removeAttribute:n=>attrs.delete(n),
   getAttribute:n=>attrs.get(n),querySelector:()=>null,querySelectorAll:()=>[],
   getAnimations:()=>[],closest(s){for(let p=this;p;p=p.parent)if(p.matches(s))return p;return null},isConnected:true
  }
 }
 const body={dataset:{},classList:{contains:()=>true},closest:()=>null}
 const stage=node('#stage',()=>rect(0,0,width,height))
 const captain=node('#captainTools',()=>rect(24,20,230,60))
 const wallet=node('#walletCluster',()=>rect(96,20,158,60),captain)
 const clock=node('#hudTime',()=>rect(width/2-182,60,364,54))
 let identityY=14
 const identity=node('#hudIdentity',()=>rect(width/2-120,identityY,240,40))
 let connectionGap=130
 const mail=node('#residentMailbox',()=>rect(width/2-50,17,95,34),identity)
 const connection=node('#mpBar',()=>rect(clock.getBoundingClientRect().right+connectionGap,60,228,60))
 const energy=node('.spiritEnergy',()=>rect(24,84,230,30))
 const places=node('#places',()=>rect(24,height-58,250,40))
 const zoom=node('#zoom',()=>rect(width-240,height-58,216,40))
 const panel=node('#walletInfo',()=>rect(0,0,300,350))
 nodes.push(captain,wallet,clock,identity,mail,connection,energy,places,zoom)
 const doc={body,activeElement:body,addEventListener:add,
  querySelector(s){if(s==='#stage')return stage
   if(s==='#walletCluster:not([hidden])')return wallet
   return null},
  querySelectorAll(s){return s==='[data-hud-layer]'||s.startsWith('body >')?nodes:nodes},
  getElementById:id=>nodes.find(n=>n.id===id)
 }
 class Observer{observe(){}disconnect(){}unobserve(){}}
 const env={document:doc,AbortController,ResizeObserver:Observer,MutationObserver:Observer,
  addEventListener:add,requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial},
  cancelAnimationFrame:id=>frames.delete(id),window:{}}
 runInNewContext(source,env)
 const settle=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn()}}
 listeners.get('island:ready')();settle()
 const resize=(w,h)=>{width=w;height=h;listeners.get('resize')();settle()}
 const gap=value=>{connectionGap=value;resize(width,height)}
 const mode=()=>body.dataset.hudMode
 let closed=0
 const slot=env.islandHUDLayout.register({panel,anchor:wallet,maxWidth:300,maxHeight:350,minWidth:200,minHeight:160,dismiss:()=>closed++})
 return {resize,gap,mode,slot,panel,closed:()=>closed,identityAt:y=>{identityY=y;resize(width,height)},wallet}
}

test('HUD-04 signed-in resident hides when space is unsafe, then restores with hysteresis',()=>{
 const f=fixture()
 assert.equal(f.mode(),'FULL_HUD')
 assert.ok(f.slot.open())
 f.gap(24)
 assert.equal(f.mode(),'GAME_ONLY')
 assert.equal(f.closed(),1)
 assert.equal(f.panel.hasAttribute('data-hud-slot'),false)
 assert.equal(f.slot.open(),false)
 for(const g of [25,30,47]){f.gap(g);assert.equal(f.mode(),'GAME_ONLY')}
 f.gap(48)
 assert.equal(f.mode(),'FULL_HUD')
 assert.equal(f.closed(),1)
 assert.equal(f.panel.hasAttribute('data-hud-slot'),true)
 assert.ok(f.slot.open())
 f.resize(680,540)
 assert.equal(f.mode(),'GAME_ONLY')
 assert.equal(f.closed(),2)
 f.resize(1920,1080)
 assert.equal(f.mode(),'FULL_HUD')
 assert.equal(f.closed(),2)
})

test('HUD-04 catches actual intersection within a dock without treating parent and child as a collision',()=>{
 const f=fixture()
 assert.equal(f.mode(),'FULL_HUD')
 f.identityAt(50)
 assert.equal(f.mode(),'GAME_ONLY')
 f.identityAt(14)
 assert.equal(f.mode(),'FULL_HUD')
})
