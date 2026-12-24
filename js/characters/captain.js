import { CharacterEntity, IdleController } from './character.js?v=013605594ba1a8c5'

export const captain={
 id:'NPC_001',type:'npc',name:'Captain Arthur Whitmore',age:80,
 nationality:'British',hometown:'Falmouth, Cornwall, England',
 occupation:'Retired Merchant Ship Captain',
 height:1.75,direction:'SW',atlas:'assets/characters/captain'
}

// Calibrated against the 1848 x 1100 quay pass. Convert its deck plane to
// the same world metres as the rest of the island. Do not move the map.
const unit=quayBox.width/1848/4
const point=([x,y])=>[quayBox.x/4+x*unit,quayBox.y/4+y*unit]
const origin=invert(point([932.8,571]))
export const onDeck=([x,y])=>plus(origin,[x,y],.25)
export const spawn=onDeck([22,65])
export function makeCaptain(index,atlas){
 const actor=new CharacterEntity({...captain,position:spawn,
  id:index?captain.id+'-'+index:captain.id},new IdleController(),atlas)
 if(index)actor.update(index*17.37%76)
 return actor
}

// PORT-01. Only the nine real perimeter lamp silhouettes can occlude a walker.
// Compare projected foot depth, including remote interpolation, to the lamp base.
export const foreground=[
 [638,250],[336,411],[594,538],[988,748],[1527,723],
 [651,651],[223,551],[320,827],[1228,881]
].map(([u,v])=>{
 const outline=[[-7,-51],[0,-57],[7,-51],[4,-42],[1.4,-39],[1.4,-9],
  [3,-8],[3,0],[-3,0],[-3,-8],[-1.4,-9],[-1.4,-39],[-4,-42]]
 const depth=point([u,v])[1]
 return {outline:outline.map(([x,y])=>point([u+x,v+y])),
  behind:actor=>project(actor.renderPosition||actor.position)[1]<depth}
})
