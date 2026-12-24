// SPIRIT-02 can supply a read-only snapshot keyed by the server instance.
// Keep previews in this session only. Never read values from URL, storage or actor metadata.
const levels=Object.freeze([100,75,50,25,10,1,0])
export const previewSteps=levels
export function spiritData(session,read=()=>null){
 let instance=null,preview=null
 const owner=()=>session.role==='owner'&&session.live()
 function current(){
  const value=instance==null?null:read(instance)
  const trusted=value?.instanceId===instance&&Number.isFinite(value?.spiritLevel)&&
   value.spiritLevel>=0&&value.spiritLevel<=1
  if(!owner())preview=null
  if(preview!==null)return {level:preview/100,source:'owner'}
  return trusted?{level:value.spiritLevel,source:'server'}:{level:1,source:'preview'}
 }
 return {
  owner,current,
  select(id){
   if(id!==instance){instance=id;preview=null}
  },
  preview(n){
   if(n===null||owner()&&levels.includes(n))preview=n
   return current()
  }
 }
}
