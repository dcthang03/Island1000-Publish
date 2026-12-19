// One surface, including when the user explicitly chooses the HD view.
const residentPanel=(()=>{
 let panel,animation,target=null,current=null,sheet
 function state(name){
  panel.dataset.state=name
  // Keep the surface itself hit-testable while it slides past the map.
  for(const child of panel.children)child.inert=name==='switching'||name==='closing'||name==='closed'
 }
 function slide(enter,done){
  const outside={transform:sheet.mobile?'translateY(105%)':'translateX(calc(100% + 48px))',opacity:.65}
  const inside={transform:'none',opacity:1}
  const style=getComputedStyle(panel)
  const start=enter?outside:{transform:style.transform,opacity:style.opacity}
  animation?.cancel()
  if(reduceMotion.matches){done();return}
  const anim=animation=panel.animate([start,enter?inside:outside],{
   duration:enter?350:210,easing:enter?'cubic-bezier(.22,1,.36,1)':'cubic-bezier(.4,0,1,1)',fill:'both'
  })
  anim.onfinish=()=>{
   if(animation!==anim)return
   animation=null
   anim.cancel()
   done()
  }
 }
 function mount(){
  current=target
  if(!current){
   sheet.reset()
   panel.hidden=true
   stopFeed()
   $('#journal').hidden=true
   $('#stream').replaceChildren()
   document.body.classList.remove('reading')
   state('closed')
   return
  }
  panel.hidden=false
  $('#journal').hidden=false
  document.body.classList.add('reading')
  sheet.reset()
  state('opening')
  if(current.tab==='wall')islandAudio.effect('wall-open')
  renderResident(current.e,current.tab)
  slide(true,()=>state('open'))
 }
 function update(next,instant=false){
  target=next
  const exiting=['switching','closing'].includes(panel.dataset.state)
  if(instant){
   animation?.cancel();animation=null
   mount()
  }else if(!current){
   if(next)mount()
  }else{
   state(next?'switching':'closing')
   if(!exiting){
    stopFeed()
    sheet.release()
    slide(false,mount)
   }
  }
 }
 function show(e,tab){
  if(current?.e===e&&target?.e===e){
   if(current.tab!==tab){
    if(tab==='wall')islandAudio.effect('wall-open')
    current.tab=tab
    renderResident(e,tab)
   }
   return
  }
  update({e,tab})
 }
 function bind(){
  panel=$('#resident')
  sheet=mobileSheet(panel)
  $('#journalClose').onclick=hideJournal
  $('#more').onclick=()=>menu($('#houseMenu').hidden)
  $('#more').setAttribute('aria-controls','houseMenu')
  document.addEventListener('pointerdown',event=>{
   if(!$('#houseMenu').hidden&&!event.target.closest('#more,#houseMenu'))menu(false)
  })
  $('#houseMenu').onclick=()=>menu(false)
  $('#viewRoom').onclick=()=>{visit();$('#interior').click()}
  $('#openMail').onclick=()=>show(current.e,'mail')
  $('#wallBack').onclick=()=>show(current.e,'wall')
 }
 function menu(open){
  $('#houseMenu').hidden=!open
  $('#more').setAttribute('aria-expanded',String(open))
 }
 return {bind,show,menu,close:(instant=false)=>update(null,instant),
  get entry(){return current?.e},get mobile(){return sheet.mobile}}
})()

function residentUI(){
 return `<aside id="resident" class="glass" aria-labelledby="houseTitle" data-state="closed" hidden>
  <button id="grip" aria-label="Mở rộng hồ sơ" aria-expanded="false"></button>
  <div class="identity">
   <div class="eyebrow"><span id="address"></span>
    ${button('more','Tùy chọn nhà','','more')}${button('journalClose','Đóng hồ sơ','','close')}
   </div>
   <div id="houseMenu" hidden>
    ${button('visit','Xem nhà HD','Xem nhà HD','eye')}
    ${button('viewRoom','Xem nội thất','Nội thất','layers')}
    ${button('openMail','Hộp thư','Hộp thư','mail')}
    ${button('remove','Dỡ nhà và giữ đất','Dỡ nhà','trash')}
    <small id="dimensions"></small>
   </div>
   <div class="residentBio">
    <span class="portrait"></span><div><h2 id="houseTitle" aria-live="polite"></h2><p id="owner"></p></div>
   </div>
   <div id="totals"></div>
  </div>
  <div id="journal" hidden>
   <div class="wallHeading">${button('wallBack','Quay lại Wall','','left')}<h3></h3><span></span></div>
   <form id="composer">
    <label>${icon('pen')}<textarea aria-label="Nội dung" placeholder="Bạn đang nghĩ gì hôm nay?" required rows="1" maxlength="3000"></textarea></label>
    <div hidden><button type="button" id="discard">Hủy</button><button type="submit" class="primary"></button></div>
   </form>
   <div id="stream"></div>
  </div>
 </aside><div id="puffs"></div>`
}
function residentName(e){
 if(e.remote)return e.remote.demo?'Nhà mẫu · Chưa có chủ':'Nhà trên đảo chung'
 const id=e.parcel.ownerId
 return id==='visitor'?'Bạn':String(id).replace(/^islander-(\d+)$/,'Cư dân $1')
}
// A generated island vignette identifies a local owner without inventing profile photos.
function portrait(el,id){
 let seed=0
 for(const ch of String(id))seed=(seed*31+ch.codePointAt(0))>>>0
 const [sky,hill,sea]=[
  ['#f5d5ae','#9b7960','#477f89'],['#c3dfe4','#588780','#376578'],
  ['#e5d7cf','#aa7161','#536c80'],['#f6deb7','#718962','#43766d']
 ][seed%4]
 const sun=seed%2?41:20
 el.setAttribute('aria-hidden','true')
 el.innerHTML=`<svg viewBox="0 0 64 64" fill="none">
  <path fill="${sky}" d="M0 0h64v64H0z"/><circle fill="#fff5d6" cx="${sun}" cy="19" r="9"/>
  <path fill="${hill}" d="M0 22q15 0 29 13Q48 23 64 24v20H0Z"/>
  <path fill="${sea}" d="M0 37q18-2 34-1t30-2v30H0Z"/>
  <path fill="#fff9eb" d="M31 19v21H19Zm3 7 9 14h-9ZM18 42h28l-5 5H23Z"/>
  <path stroke="#fff9eb" opacity=".68" d="M11 49h12m5 3h13m4-4h8M22 56h10"/>
 </svg>`
}
function renderResident(e,tab){
 const p=e.parcel,wall=tab==='wall'
 residentPanel.menu(false)
 $('#more').hidden=!!visiting
 $('#remove').hidden=p.ownerId!=='visitor'
 $('#openMail').hidden=shared||!wall
 $('#dimensions').textContent=e.residence.modelId+' · '+axisLabel(p.directionIndex)+' · '+dimensions(p.size)
 const date=new Date(p.createdAt)
 $('#address').textContent='Nhà số '+p.parcelId.slice(1).padStart(3,'0')
   +(p.createdAt&&Number.isFinite(+date)?'  ·  Từ '+date.toLocaleDateString('vi-VN'):'')
 $('#houseTitle').textContent=nameOf(e)
 $('#owner').textContent=$('#owner').title=residentName(e)
 portrait($('.portrait'),p.ownerId)
 $('#wallBack').hidden=wall
 $('.wallHeading h3').textContent=wall?'Wall':'Hộp thư'
 $('.wallHeading span').textContent=shared?'Công khai · Chỉ đọc':'Lưu trên máy này'
 $('#composer').hidden=$('#totals').hidden=shared
 if(shared)community.configure(e)
 pressed($('#posts'),!!visiting&&wall)
 pressed($('#mail'),!!visiting&&!wall)
 channel=tab
 resetComposer()
 renderFeed()
}
function renderStats(posts){
 const stats=$('#totals')
 stats.replaceChildren()
 for(const [glyph,label,n] of [['star','Star',posts.filter(isStarred).length],
    ['shell','Shell',posts.filter(p=>p.shelled).length],['wall','bài viết',posts.length]]){
  const stat=element(stats,'span')
  stat.className=glyph
  stat.innerHTML=icon(glyph)
  element(stat,'strong',n)
  element(stat,'span',label)
 }
}
