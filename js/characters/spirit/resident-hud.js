import {aiSpirit} from './ai.js?v=0d3df5f8b2341bbf'
import {mountProgression} from './progression.js?v=b94cd517b31a4875'

// Only the authenticated local resident gets a progression HUD.
// The retired health simulation can still deliver legacy packets during rollout;
// only the independent Resident Spirit vessel tint is used.
export function ResidentHUD(group,session){
 const {signal}=session.life
 group.classList.add('residentHUD')
 islandWallet.mount(group)
 const syncAI=aiSpirit(session)
 const xp=mountProgression(group,session)
 let name
 signal.addEventListener('abort',()=>islandWallet.unmount(group),{once:true})
 return {
  expectSpirit(){},
  spirit(p){if(p?.snapshot?.config?.visual?.liquidColor)syncAI.color(p.snapshot.config.visual.liquidColor)},
  sync(actor,enabled){
   syncAI(enabled)
   xp.sync(!!enabled)
   if(enabled&&actor&&name!==actor.displayName){name=actor.displayName;islandWallet.characterName(name)}
  }
 }
}
