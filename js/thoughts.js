'use strict'
// The map never requests a feed while drawing. A single broadcast subscription
// refreshes at most one public excerpt per house, separately from this layout.
const thoughts=(()=>{
 const key='diary-island:thoughts',peaks=new WeakMap(),shown=new Map(),restUntil=new Map()
 const measure=board(8,8).getContext('2d')
 let enabled=true,items=new Map(),localTime=0,timer,version=0,quiet=0,toggle,marker,pending,loading=false
 const capacity=()=>innerWidth>=2200?5:innerWidth>=1200?4:innerWidth>=768?3:2
 function excerpt(text){
  const clean=text.replace(/\s+/gu,' ').trim()
  measure.font='13px "Be Vietnam Pro",sans-serif'
  const chars=Array.from(clean).slice(0,76)
  let line='',cut=0,lines=[]
  for(let i=0;i<chars.length;i++){
   if(measure.measureText(line+chars[i]).width>193){
    const pos=Math.max(line.lastIndexOf(' '),line.lastIndexOf(',')+1,line.lastIndexOf('.')+1)
    if(pos>line.length*.58)line=line.slice(0,pos)
    lines.push(line.trim());cut+=line.length
    if(lines.length===2)break
    line=clean.slice(cut,chars.slice(0,i).join('').length)
   }
   line+=chars[i]
  }
  if(lines.length<2){lines.push(line.trim());cut+=line.length}
  if(cut<clean.length){
   let tail=Array.from(lines.pop())
   while(tail.length&&measure.measureText(tail.join('')+'…').width>193)tail.pop()
   lines.push(tail.join('').trimEnd()+'…')
  }
  return lines.join('\n')
 }
 // Sample only the upper silhouette once per loaded directional sprite.
 function roof(item){
  const image=item.art.source
  if(!peaks.has(image)){
   const mask=houseMask(image)
   let x=.5,y=mask?.t??.15
   if(mask){
    let total=0,n=0
    for(let j=Math.floor(y*mask.h);j<Math.min(mask.h,Math.ceil((y+.035)*mask.h));j++)
     for(let i=0;i<mask.w;i++)if(mask.alpha[j*mask.w+i]){total+=i;n++}
    if(n)x=total/n/mask.w
   }
   peaks.set(image,[x,y])
  }
  const [x,y]=peaks.get(image),{ox,oy,scale}=panels()[0]
  return [Math.round(ox+(item.x+x*item.w)*scale),Math.round(oy+(item.y+y*item.h)*scale)]
 }
 function forget(id){
  const val=shown.get(id)
  val?.node.remove();shown.delete(id)
 }
 function sync(){
  if(!marker)return
  const ids=new Set(entries.map(e=>e.remote.id))
  for(const [id,val] of shown)if(!ids.has(id)||!items.has(id)||items.get(id).id!==val.post)forget(id)
  invalidate()
 }
 async function fetchLatest(){
  timer=0
  if(!enabled||loading)return
  const seq=version,house=pending||null
  pending=undefined;loading=true
  try{
   const data=await islandData.community('previews',house)
   if(seq!==version||!enabled)return
   localTime=Date.parse(data.now)-Date.now()
   if(house)items.delete(house)
   else items.clear()
   for(const row of data.items)items.set(row.house_id,{...row,ts:Date.parse(row.created_at)})
   for(const [id,val] of shown){
    const row=items.get(id)
    if(row?.id===val.post)val.node.querySelector('span').textContent=excerpt(row.excerpt)
   }
   for(const [id,t] of restUntil)if(t<Date.now()+localTime)restUntil.delete(id)
   sync()
  }catch{
   if(seq===version){items.clear();sync();pending=null;timer=setTimeout(fetchLatest,8000)}
  }finally{
   loading=false
   if(enabled&&pending!==undefined&&!timer)timer=setTimeout(fetchLatest,140)
  }
 }
 function change(house=null){
  if(!enabled){clearTimeout(timer);timer=0;pending=undefined;version++;return}
  pending=pending===undefined||pending===house?house:null
  if(!timer&&!loading)timer=setTimeout(fetchLatest,140)
 }
 function moving(){quiet=performance.now()+170}
 const intersects=(a,b)=>a.left<b.right+7&&a.right>b.left-7&&a.top<b.bottom+7&&a.bottom>b.top-7
 function layout(){
  if(!marker)return
  const own=identity.current().record?.house_id
  const hide=draft||visiting||office.isOpen()||!$('#library').hidden||!!$('dialog[open]')
  const available=enabled&&!hide&&!selected&&$('#resident').hidden&&items.size
  const bounds=[],sprites=new Map(),frame=renderer.slots[0]?.houses||[]
  if(!hide&&(own||available)){
   for(const item of frame)if(item.house?.remote&&completed(item.house))sprites.set(item.house.remote.id,item)
   for(const el of $$('header .glass,#captainTools,#mapZoom,#walletInfo:not([inert]),#tools>.glass,#toast,#portKey,#buildingMenu')){
    if(!el.hidden&&el.offsetWidth)bounds.push(el.getBoundingClientRect())
   }
  }
  const fits=box=>box.left>=6&&box.top>=6&&box.right<=innerWidth-6&&box.bottom<=innerHeight-6&&!bounds.some(b=>intersects(box,b))
  let pinned=false
  if(own&&sprites.has(own)&&!selected){
   const [x,y]=roof(sprites.get(own)),box={left:x-16,top:y-46,right:x+16,bottom:y-6}
   if(fits(box)){
    marker.style.transform='translate3d('+(x-15)+'px,'+(y-42)+'px,0)'
    pinned=true;bounds.push(box)
   }
  }
  marker.hidden=!pinned
  const now=Date.now()+localTime
  const candidates=[]
  if(available){
   for(const [id,row] of items){
    if(id===buildingInteractions.target?.remote.id)continue
    const age=now-row.ts,item=sprites.get(id)
    if(!item||age<0||age>=86400000||restUntil.get(row.id)>now)continue
    const state=shown.get(id)
    if(state&&state.until<=now){
     restUntil.set(row.id,now+(age<3600000?18000:80000))
     continue
    }
    const priority=(age<30000?4:0)+(state?2:0)+(age<3600000?1:0)
    candidates.push({id,row,item,state,priority})
   }
  }
  candidates.sort((a,b)=>b.priority-a.priority||b.row.ts-a.row.ts)
  const visible=new Set(),roofs=[]
  // Prefer clear air instead of masking the roof of a neighbouring parcel.
  if(candidates.length){
   const {ox,oy,scale}=panels()[0]
   for(const item of sprites.values()){
    const e=item.house
    const [x,y]=screen(houseCenter(e)),w=item.w*scale*.32
    if(x+w<0||x-w>innerWidth||y<0||oy+item.y*scale>innerHeight)continue
    roofs.push({id:e.remote.id,left:x-w,right:x+w,top:y-viewOf(e).height*scale*1.22,bottom:y+9})
   }
  }
  $('#puffs').classList.toggle('travelling',performance.now()<quiet)
  for(const {id,row,item,state} of candidates){
   if(visible.size>=capacity())break
   const {ox,oy,scale}=panels()[0]
   if(ox+(item.x+item.w)*scale<0||ox+item.x*scale>innerWidth||oy+(item.y+item.h)*scale<0||oy+item.y*scale>innerHeight)continue
   const [x,peak]=roof(item),tip=peak-(id===own&&pinned?56:5)
   if(x<14||x>innerWidth-14)continue
   const top=tip-88
   let box,score=Infinity
   for(const dx of [0,-88,88,-162,162,-207,207]){
    const left=clamp(x+dx-112,9,innerWidth-233)
    const slot={left,right:left+224,top:top-4,bottom:tip}
    if(!fits(slot))continue
    let penalty=Math.abs(dx)
    for(const h of roofs)if(h.id!==id&&intersects(slot,h)){
     penalty+=Math.max(0,Math.min(h.right,slot.right)-Math.max(h.left,slot.left))*Math.max(0,Math.min(h.bottom,top+62)-Math.max(h.top,top))
    }
    if(penalty<score){box=slot;score=penalty}
    if(score===0)break
   }
   if(!box)continue
   const {left}=box
   let val=state
   if(!val){
    const node=element($('#puffs'),'button')
    node.className='thought';node.dataset.house=id
    node.innerHTML='<span></span><i></i><i></i><i></i>'
    node.querySelector('span').textContent=excerpt(row.excerpt)
    node.onclick=()=>{
     const e=entries.find(e=>e.remote.id===id)
     if(e&&items.get(id)?.id===row.id)community.openPost(e,row.id)
    }
    val={node,post:row.id,until:now+12000};shown.set(id,val)
   }
   const attach=clamp(x-left,14,210)
   val.node.style.setProperty('--tail',attach+'px')
   val.node.style.setProperty('--drift',clamp(x-left-attach,-100,100)+'px')
   val.node.style.transform='translate3d('+left+'px,'+top+'px,0)'
   val.node.classList.toggle('leaving',now>val.until-410)
   bounds.push(box);visible.add(id)
  }
  for(const id of shown.keys())if(!visible.has(id))forget(id)
 }
 function bind(){
  try{enabled=localStorage.getItem(key)!=='off'}catch{}
  marker=$('#homeMarker')
  icons.clouds='M6 16a4 4 0 0 1-1-8 6 6 0 0 1 11-2 5 5 0 0 1 1 10H6ZM9 19h.1M6 22h.1'
  $('#zoom').insertAdjacentHTML('afterbegin',button('clouds','Đám mây bài viết'))
  toggle=$('#clouds');pressed(toggle,enabled)
  toggle.onclick=()=>{
   enabled=!enabled;pressed(toggle,enabled)
   try{localStorage.setItem(key,enabled?'on':'off')}catch{}
   if(!enabled){items.clear();sync()}
   change();notice(enabled?'Đã bật đám mây bài viết.':'Đã ẩn đám mây bài viết.')
  }
  addEventListener('pagehide',()=>{clearTimeout(timer);timer=0;pending=undefined;version++})
 }
 return {bind,sync,layout,change,moving}
})()
