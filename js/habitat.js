function fieldNoise(x,y) {
 const a=Math.floor(x),b=Math.floor(y)
 const smooth=t=>t*t*(3-2*t)
 const u=smooth(x-a),v=smooth(y-b)
 function hash(i,j) {
  let v=Math.imul(i,374761393)+Math.imul(j,668265263)+wildSeed
  v=Math.imul(v^v>>>13,1274126177)
  return ((v^v>>>16)>>>0)/4294967296
 }
 return ((1-u)*hash(a,b)+u*hash(a+1,b))*(1-v)+((1-u)*hash(a,b+1)+u*hash(a+1,b+1))*v
}
const knolls=[[-330,-178,173,115],[-75,338,209,102],[319,70,164,129],
 [-1068,223,126,84],[487,-198,131,82],[981,-392,148,89],[62,679,98,74],[-1058,511,105,98]]
function habitat(x,y) {
 const forest=fieldNoise(x/272,y/246)*.53+fieldNoise(x/127+9,y/113)*.32+fieldNoise(x/46,y/51)*.15
 let hill=0
 for (const [a,b,w,h] of knolls) hill=Math.max(hill,1-((x-a)/w)**2-((y-b)/h)**2)
 return {forest,hill}
}
const poolShape=Array.from({length:72},(_,i)=>{
 const a=i*Math.PI/36, k=1+.13*Math.cos(a*3)+.074*Math.cos(a*5+1)+.052*Math.sin(9*a)
 return [-94+k*(151*Math.cos(a)+46*Math.sin(a)), -112+k*99*Math.sin(a)]
})
const wilderness = {plants:[],patches:new Map(),flowers:[],stones:[]}
function seedFlora() {
 const r=wildRandom(), scatter=(a,b)=>a+(b-a)*r()
 const {plants,patches,stones,flowers}=wilderness
 function insert(x,y,type,k) {
  const id=Math.floor(x/80)+':'+Math.floor(y/80)
  if(!patches.has(id)) patches.set(id,[])
  const p={x,y,u:x-y,v:(x+y)*.53,type,k,large:k>.88,index:plants.length}
  plants.push(p)
  patches.get(id).push(p)
 }
 for(let i=0;i<15800;i++){
  const x=scatter(-1600,1600), y=scatter(-1660,1600)
  if(marginAt(x,y,coast)<-14||boxDistance(x,y,quayApron)<12||Math.hypot(x-602,y-413)<53) continue
  const reserve=marginAt(x,y,sanctuary.boundary)>0
  const water=reserve?marginAt(x,y,poolShape):-Infinity
  if(water>-7)continue
  const {forest,hill}=habitat(x,y)
  const hollow=reserve && Math.hypot(x-145,y-47)<131
  const density=hollow?.006:Math.max(.018,Math.min(.95,(forest-.38)*1.9+(reserve?.105:0)+hill*.18))
  if(r()<density) {
   const choices=hill>.2||forest>.67?['pine','pine','elm','cypress','lime']:['lime','elm','pine','lime','jacaranda','elm','cypress']
   const tree=choices[Math.floor(r()*choices.length)]
   const scale=scatter(.54,1.09)*(reserve?(r()<.28?1.58:1.09):1)
   insert(x,y,tree,scale)
  } else if(r()<.09) insert(x,y,'saltbush',scatter(.44,1.04))
  else if(r()<.18)flowers.push({x,y,t:r(),n:Math.floor(scatter(3,14))})
 }
 for(const [x,y,radius] of outcrops.slice(1)){
  for(let i=0;i<17;i++){
   const a=r()*Math.PI*2,d=r()**.55*radius*.9
   stones.push({x:x+d*Math.cos(a),y:y+d*Math.sin(a),k:scatter(.4,1)*(radius-d*.78)})
  }
 }
 stones.sort((a,b)=>a.x+a.y-b.x-b.y)
 plants.sort((a,b)=>a.v-b.v)
}
seedFlora()
