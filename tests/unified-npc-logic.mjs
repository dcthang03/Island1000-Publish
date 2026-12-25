// Offline integration test with lightweight DOM and mock WebSocket; no API usage.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve(specifier,context,next){
 if(specifier.startsWith('../spirit/ai.js'))return {url:'data:text/javascript,export function focusSpirit(id){globalThis.spiritFocus=id}',shortCircuit:true}
 return next(specifier,context)
}})
class El {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.style={setProperty(){}};this.value='';this.hidden=false;this.disabled=false;this.scrollHeight=this.scrollTop=this.clientHeight=0;this._text='';this.classList={contains:x=>this.className?.split(' ').includes(x),toggle:(x,b)=>{const c=new Set((this.className||'').split(' '));b?c.add(x):c.delete(x);this.className=[...c].join(' ')},add:x=>this.classList.toggle(x,true),remove:x=>this.classList.toggle(x,false)}}
 append(...xs){for(const x of xs){x.parent=this;this.children.push(x)}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null}}
 replaceChildren(...xs){this.children=[];this._text='';this.append(...xs)}
 get firstElementChild(){return this.children[0]}
 get firstChild(){return this.children[0]}
 get lastChild(){return this.children.at(-1)}
 get childElementCount(){return this.children.length}
 get isConnected(){return this===document.body||!!this.parent?.isConnected}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}
 set textContent(x){this._text=x;this.children=[]}
 set innerHTML(x){this._text='';this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 addEventListener(){}
 focus(){document.activeElement=this}
 matches(s){return s.startsWith('.')?this.classList.contains(s.slice(1)):s.startsWith('[data-scope')?this.dataset.scope===s.match(/=\s*["']?([^"'\]]+)/)?.[1]:false}
 closest(s){return this.matches(s)?this:this.parent?.closest(s)}
 querySelectorAll(s){return this.children.flatMap(x=>[...(x.matches(s)?[x]:[]),...x.querySelectorAll(s)])}
}
globalThis.document={body:new El('body'),createElement:t=>new El(t),createTextNode:t=>Object.assign(new El(),{textContent:t})}
Object.assign(globalThis,{window:globalThis,addEventListener(){},$:()=>null,visiting:null,draft:null,interiorActive:()=>false,
 islandLocale:{lang:'en'},assetUrl:x=>x,notice(){},mobileHUD:false,identity:{current:()=>({record:{membership_id:'test'}})},islandMoney:{}})
const root='../js/characters/crowd/'
const {LocalSocialUI}=await import(root+'local-social.js')
const {NpcDialog}=await import(root+'npc-dialog.js')
const {Conversation}=await import(root+'conversation.js')
const npc={id:'npc',npcId:'npc_001',displayName:'Arthur',model:'NPC_001',talkReady:true},peer={id:'peer',displayName:'Resident',npcId:'fixture'}
const packets=[]
const view={player:{},actor:{id:'me'},roster:new Map([['npc',npc],['peer',peer]]),engine:{},portraitURL:()=>'',talkAllowed:true,npcOffers:{npc_001:{allowed:true,billing:'FREE'}},camera:{releaseFollow(){}},link:{seq:0,online:true,active:true,outdoors:true,ws:{readyState:1},packet(op,fields,seq){return {op,seq,...fields}},send(op,fields){packets.push({op,...fields});return ++this.seq}},encounters:{current:null,enabled:true,clouds:{cfg:{enabled:true,public:true,distance:18}}}}
view.encounters.view=view;view.encounters.link=view.link
view.chat=new NpcDialog(view);view.localSocial=new LocalSocialUI(view)
const loc=view.localSocial,n=view.chat,e=view.encounters
const panels=()=>document.body.children.filter(x=>x.classList.contains('ghChat'))
loc.configure({enabled:true,aiEnabled:true});loc.open()
const shared=loc.chat,log=shared.log,input=shared.input
loc.add({name:'Resident',text:'Nearby message',visibility:'public'})
loc.chat.input.value='near draft'
n.receive({phase:'APPROACHING',session:'session',target:'npc'});n.receive({phase:'CONVERSATION_ACTIVE',session:'session',greeting:'Hello'})
assert.equal(panels().length,1);assert.equal(panels()[0].dataset.channel,'npc');assert.equal(n.input.value,'');assert.equal(n.shared,shared);assert.equal(n.input,input);assert.equal(n.transcript,log);assert.equal(globalThis.spiritFocus,'npc_001')
n.input.value='private question';await n.shared.send()
const sent=packets.at(-1);assert.equal(sent.op,'npcTalk');assert.equal(sent.text,'private question')
n.receive({event:'delta',session:'session',request:sent.request,delta:'Private reply'});n.receive({event:'done',session:'session',request:sent.request})
assert.match(n.transcript.textContent,/Private reply/)
n.receive({event:'restore',session:'session',target:'npc',phase:'CONVERSATION_ACTIVE',history:[{side:'npc',text:'Restored private'}]})
assert.match(log.textContent,/Nearby message/);assert.match(log.textContent,/Restored private/)
const quotes=[]
globalThis.islandMoney={units:Number,balance:String,walletBalance:String}
globalThis.islandData={wallet:async(task,member,fields)=>{quotes.push(fields);return {mode:'charge',request:fields.p_request,session:fields.p_session,total:2,maximum:1,pct:50}}}
view.npcOffers.npc_001={allowed:true,billing:'PAID'}
globalThis.confirm=()=>false
n.input.value='Paid question';await shared.send()
assert.equal(quotes.length,1);assert.equal(packets.length,1);assert.equal(input.value,'Paid question')
globalThis.confirm=()=>true
await shared.send()
assert.equal(quotes.length,3);assert.equal(quotes.at(-1).p_accept.mode,'charge');assert.equal(packets.at(-1).op,'npcTalk')
const paid=packets.at(-1)
n.cancel.onclick();assert.equal(packets.at(-1).task,'cancel')
n.receive({event:'failure',session:'session',request:paid.request,message:'Retry',retryable:true})
assert.equal(n.retryBtn.hidden,false)
await n.submit(n.retry)
assert.equal(packets.at(-1).request,paid.request);assert.equal(packets.at(-1).retry,1)
n.receive({event:'done',session:'session',request:paid.request})
n.receive({phase:'IDLE',session:'session'});assert.equal(panels().length,1);assert.equal(loc.chat.input.value,'');assert.equal(loc.chat,shared);assert.equal(globalThis.spiritFocus,null);assert.match(log.textContent,/Nearby message/);assert.doesNotMatch(loc.chat.log.textContent,/Private reply|private question|Restored private|Paid question/)
loc.chat.input.value='near draft';loc.chat.send();assert.equal(packets.at(-1).op,'localChat');loc.receive({code:'sent',seq:view.link.seq});assert.match(loc.chat.log.textContent,/near draft/)
e.current={phase:'chat',meeting:'meet',target:'peer'};e.chatting=true;e.chat=loc.startPair({meeting:'meet',name:'Resident',target:'peer',model:'fixture'})
assert.equal(panels().length,1);assert.equal(panels()[0].dataset.channel,'pair');e.chat.input.value='private resident';e.chat.send();assert.equal(packets.at(-1).op,'say');assert.equal(packets.at(-1).visibility,'private')
e.chat.settle(view.link.seq);const old=e.chat;e.chat=null;e.current=null;e.chatting=false;loc.endPair(old);loc.sync();assert.equal(loc.chat,shared)
assert.equal(panels().length,1);assert.equal(panels()[0].dataset.channel,'nearby');assert.doesNotMatch(loc.chat.log.textContent,/private resident|private question/)
loc.clear()
console.log('PASS: one chat visible; NPC, nearby and direct routing; private history and draft isolation')
