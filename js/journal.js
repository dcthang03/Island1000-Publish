Object.assign(icons,{
 wall:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
 mail:'M2 5h20v14H2zM3 6l9 7 9-7',
 gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C4 8 5 0 9 3l3 5 3-5c4-3 5 5-3 5',
 comment:'M21 11a9 8 0 0 1-12 7.55L3 21l1.65-5.4A9 8 0 1 1 21 11Z',
 more:'M5 12a.8.8 0 1 0 0 .1M12 12a.8.8 0 1 0 0 .1M19 12a.8.8 0 1 0 0 .1',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 pen:'M16 4l4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z'
})
let channel='wall',bubbles=[],puffTimer
const journalUI=()=>residentUI()
function element(parent,tag,text=''){
 const el=document.createElement(tag)
 el.textContent=text;parent.append(el);return el
}
function resetComposer(){
 const field=$('#composer textarea')
 field.blur()
 field.value=''
 field.placeholder=channel==='wall'?'Bạn đang nghĩ gì hôm nay?':'Để lại thư cho căn nhà này…'
 $('#composer .primary').textContent=channel==='wall'?'Đăng bài':'Lưu thư'
 $('#composer div').hidden=true
 $('#composer').classList.remove('writing')
}
function journalControls(){
 residentPanel.bind()
 $('#posts').onclick=()=>showJournal('wall')
 $('#mail').onclick=()=>{
  if(!shared)return showJournal('mail')
  if(!visiting)return
  const to=islandMailbox.house(visiting)
  if(to)islandMailbox.compose(to)
  else if(identity.current().record?.house_id===visiting.remote?.id)islandMailbox.inbox()
 }
 $('#discard').onclick=resetComposer
 $('#composer textarea').onfocus=()=>{
  $('#composer').classList.add('writing')
  $('#composer div').hidden=false
 }
 $('#composer').onsubmit=ev=>{
  ev.preventDefault()
  const e=residentPanel.entry,text=$('#composer textarea').value.trim()
  if(!text||!e||e!==(selected||visiting))return
  if(shared){community.publish(e,text);return}
  const rec=stories[e.parcel.parcelId]??={wall:[],mail:[]}
  const msg={text,ts:Date.now(),comments:[]}
  // Preserve the local author when posting on another resident's Wall.
  if(channel==='wall'&&e.parcel.ownerId!=='visitor')msg.authorId='visitor'
  rec[channel].unshift(msg)
  resetComposer();save();renderFeed();syncBubbles()
 }
 window.addEventListener('pagehide',()=>clearTimeout(puffTimer))
}
function hideJournal(){
 if(visiting)residentPanel.close(true)
 else select(null)
 pressed($('#posts'),false);pressed($('#mail'),false)
}
function showJournal(tab){
 if(!visiting)return
 hideFloor()
 residentPanel.show(visiting,tab)
}
let pendingPosts
function stopFeed(){
 pendingPosts?.disconnect()
 pendingPosts=null
}
function renderFeed(){
 stopFeed()
 const e=residentPanel.entry,feed=$('#stream'),journal=$('#journal')
 journal.scrollTop=0
 feed.replaceChildren()
 if(shared)return community.show(e,feed)
 function failure(){
  stopFeed()
  feed.replaceChildren()
  element(feed,'p','Không thể đọc nội dung trên máy này.')
  element(feed,'button','Thử lại').onclick=renderFeed
 }
 try{
  const record=stories[e.parcel.parcelId]
  const wall=record?.wall??[]
  renderStats(wall)
  const posts=[...(record?.[channel]??[])].sort((a,b)=>b.ts-a.ts)
  if(!posts.length){
   const empty=element(feed,'div')
   empty.className='empty'
   empty.innerHTML=icon(channel)
   element(empty,'p',channel==='wall'?'Chưa có bài viết nào.':'Hộp thư trống.')
   return
  }
  // v5 is synchronous. Keep long archives cheap by hydrating one page ahead.
  let start=0
  function batch(){
   const end=Math.min(posts.length,start+16)
   for(;start<end;start++)postItem(feed,e,posts[start],wall)
   if(start===posts.length)return
   const placeholder=element(feed,'div')
   placeholder.className='skeleton'
   placeholder.setAttribute('aria-label','Đang tải thêm')
   const observer=pendingPosts=new IntersectionObserver(records=>{
    if(pendingPosts!==observer||!records.some(v=>v.isIntersecting))return
    stopFeed()
    placeholder.remove()
    try{batch()}catch{failure()}
   },{root:journal,rootMargin:'320px'})
   observer.observe(placeholder)
  }
  batch()
 }catch{failure()}
}
const postDate={format:d=>d.toLocaleDateString(islandLocale.locale,{day:'numeric',month:'short',year:'numeric'})}
const postTime={format:d=>d.toLocaleTimeString(islandLocale.locale,{hour:'2-digit',minute:'2-digit'})}
function postItem(feed,e,msg,wall){
 const post=element(feed,'article')
 const byline=element(post,'div')
 byline.className='byline'
 const fromMe=msg.authorId==='visitor'||channel==='mail'
 const avatar=element(byline,'span')
 portrait(avatar,fromMe?'visitor':e.parcel.ownerId)
 const author=element(byline,'div')
 element(author,'strong',typeof msg.author==='string'?msg.author:fromMe?'Bạn':residentName(e))
 const date=new Date(msg.ts)
 if(Number.isFinite(+date))element(author,'time',postTime.format(date)+' · '+postDate.format(date)).dateTime=date.toISOString()
 const text=element(post,'p',msg.text)
 text.dir='auto'
 if(typeof msg.image==='string'&&/^(?:data:image\/(?:png|jpeg|webp|gif);base64,|assets\/[\w/-]+\.(?:webp|jpe?g|png|gif)$)/i.test(msg.image)){
  const image=element(post,'img')
  image.loading='lazy';image.alt='Ảnh trong bài viết';image.src=msg.image
 }
 if(channel==='mail')return
 const bar=element(post,'section')
 const reply=element(bar,'button')
 reply.innerHTML=icon('comment')
 const count=element(reply,'span',msg.comments?.length||0)
 reply.title='Bình luận'
 const thread=element(post,'div')
 thread.className='thread';thread.hidden=true
 const replies=element(thread,'div')
 const form=element(thread,'form'),input=element(form,'input')
 input.maxLength=800;input.placeholder='Viết bình luận…';input.required=true
 input.setAttribute('aria-label','Bình luận')
 element(form,'button','Gửi')
 function reflect(){
  count.textContent=msg.comments?.length||0
  reply.setAttribute('aria-label','Bình luận · '+count.textContent)
  reply.setAttribute('aria-expanded',String(!thread.hidden))
 }
 reply.onclick=()=>{
  thread.hidden=!thread.hidden
  if(!thread.hidden){
   if(!replies.childElementCount)for(const r of msg.comments||[])element(replies,'p',r.text)
   thread.scrollIntoView({block:'nearest'})
  }
  reflect()
 }
 reflect()
 form.onsubmit=ev=>{
  ev.preventDefault()
  const text=input.value.trim()
  if(!text)return
  msg.comments??=[]
  msg.comments.push({text,ts:Date.now()})
  input.value=''
  element(replies,'p',text)
  reflect();save()
  islandAudio.effect('comment')
  form.scrollIntoView({block:'nearest'})
 }
}
function syncBubbles(){
 if(shared){thoughts.sync();return}
 const container=$('#puffs')
 container.replaceChildren();clearTimeout(puffTimer)
 const now=Date.now()
 bubbles=entries.filter(completed).map(e=>({e,msg:e.remote?e.remote.preview:stories[e.parcel.parcelId]?.wall?.[0]}))
   .filter(v=>v.msg&&now-v.msg.ts<86400000)
   .sort((a,b)=>b.msg.ts-a.msg.ts)
 for(const item of bubbles){
  const {e,msg}=item
  const b=item.b=element(container,'button',msg.text)
  b.title=nameOf(e)+' · Wall'
  b.onclick=()=>select(e)
 }
 if(bubbles.length)puffTimer=setTimeout(syncBubbles,Math.max(60,Math.min(86400005,bubbles.at(-1).msg.ts+86400004-now)))
 positionBubbles()
}
function positionBubbles(){
 if(shared){thoughts.layout();return}
 const placed=[]
 for(const {e,b} of bubbles){
  const [x,y]=screen(houseCenter(e)),v=y-camera.scale*viewOf(e).height*1.25-18
  const hide=visiting||draft||selected||buildingInteractions.target===e||x<72||v<115||x>innerWidth-72||v>innerHeight-80||placed.some(([a,c])=>Math.abs(x-a)<164&&Math.abs(c-v)<56)
  b.hidden=!!hide
  if(!hide){
   placed.push([x,v])
   b.style.transform='translate('+x+'px,'+v+'px) translate(-50%,-100%)'
  }
 }
}
