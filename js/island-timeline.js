// CLOCK-04A/B. Coordinates are real milliseconds throughout. Never advance room time here.
const rulerSpan=424*60000
const rulerPosition=(t,center)=>50+100*(t-center)/rulerSpan
const rulerIcons={
 ship:'M12 2v4M5 11V6h14v5M8 18l-5-6 9-3 9 3-5 6M12 9v7M2 20q2 2 5 0t5 0 5 0 5 0',
 market:'M4 3h16l2 8q-2 4-5 0-2 4-5 0-2 4-5 0-3 4-5 0zM5 13v8h14v-8M10 21v-5h4v5M9 4l-2 7m8-7 2 7',
 lantern:'M8 5V2h8v3M5 6h14M6 6q-6 6 0 12h12q6-6 0-12M10 6q-4 6 0 12m4-12q4 6 0 12M12 18v4',
 fish:'M6 12Q12 1 22 12 12 23 6 12L2 8v8l4-4M15 6q-5 6 0 12M17 11v1',
 fire:'M11 2c7 4 1 8 6 6 8 9-1 14-5 14S-1 16 7 9q4-4 4-7M12 13q-6 5 0 9 5-3 0-9',
 star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
 music:'M9 17V5l11-2v13M9 9l11-2M9 17a3 3 0 1 1-3-3h3M20 16a3 3 0 1 1-3-3h3',
 flag:'M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0'
}
function rulerGlyph(icon){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24')
 svg.setAttribute('aria-hidden','true')
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',rulerIcons[icon]||rulerIcons.star)
 svg.append(path)
 return svg
}
function rulerClusters(events,width){
 const groups=[]
 const gap=35*rulerSpan/width
 for(const item of events){
  const last=groups.at(-1)
  if(last&&item.startMs-last[0].startMs<gap)last.push(item)
  else groups.push([item])
 }
 return groups
}

// One overlapping two-day page covers both edges, even while gliding between requests.
class TimelinePage{
 reset(){
  this.pending?.abort()
  this.pending=this.data=this.bounds=null
  this.after=this.retry=0
  this.scope=null
 }
 update(state,center,expanded,redraw){
  const id=state?.config.islandId
  const scope=id+'|'+(typeof identity==='undefined'?'':identity.current()?.record?.membership_id||'guest')
  if(this.scope!==scope){this.reset();this.scope=scope}
  if(!id||!Number.isFinite(center)||!islandClock.api||document.hidden)return
  const now=performance.now(),hour=3600000
  const moved=!this.bounds||center<this.bounds.from+5*hour||center>this.bounds.to-5*hour
  if(!navigator.onLine){
   if(this.data?.available)this.data={...this.data,available:false,events:[]}
   return
  }
  if(this.pending&&!moved||now<this.after||now<this.retry||!moved&&now<this.refresh)return
  if(!moved&&!expanded&&this.data&&this.data.throughMs>center+rulerSpan/2)return
  this.pending?.abort()
  const job=this.pending=new AbortController()
  const anchor=Math.floor(center/(6*hour))*6*hour
  const {from,to}=this.bounds={from:anchor-18*hour,to:anchor+30*hour}
  this.after=now+350
  const url=new URL('/island-timeline',islandClock.api)
  url.search=new URLSearchParams({islandId:id,fromMs:from,toMs:to})
  globalThis.islandProtectedFetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([job.signal,AbortSignal.timeout(9500)])})
   .then(res=>{if(!res.ok)throw Error();return res.json()})
   .then(data=>{
    if(this.pending!==job)return
    if(data.version!==1||data.islandId!==id||!Array.isArray(data.phases)||!Array.isArray(data.events)||
       ![data.firstMs,data.throughMs,data.fromMs,data.toMs,data.serverTime].every(Number.isSafeInteger)||
       data.fromMs<data.firstMs||data.toMs>data.throughMs||data.toMs<data.fromMs||
       data.serverTime<(this.data?.serverTime||0)||data.available&&(!Number.isSafeInteger(data.revision)||
       data.revision<(this.data?.revision??0)))throw Error()
    let prev
    for(const p of data.phases){
     if(!Number.isSafeInteger(p.startMs)||!Number.isSafeInteger(p.endMs)||!['DAY','NIGHT'].includes(p.phase)||
        p.endMs-p.startMs<9000000||p.endMs-p.startMs>11700000||!Number.isSafeInteger(p.cycleNumber)||p.cycleNumber<=0||
        prev&&(p.startMs!==prev.endMs||p.phase===prev.phase||p.cycleNumber!==prev.cycleNumber+Number(p.phase==='DAY')))throw Error()
     prev=p
    }
    const unique=new Map()
    if(data.available)for(const e of data.events){
     if(typeof e.id!=='string'||!Object.hasOwn(rulerIcons,e.icon)||!Number.isSafeInteger(e.startMs)||
        !Number.isSafeInteger(e.endMs)||e.endMs<=e.startMs||!(e.cycleNumber>0&&Number.isSafeInteger(e.cycleNumber))||
        !['title','description','location'].every(k=>typeof e[k]==='string'))continue
     unique.set(e.id,e)
    }
    this.data={...data,events:[...unique.values()].sort((a,b)=>a.startMs-b.startMs||a.id.localeCompare(b.id))}
    this.refresh=performance.now()+20000
   }).catch(()=>{
    if(this.pending!==job)return
    if(this.data)this.data={...this.data,available:false,events:[]}
    this.retry=performance.now()+30000
    this.refresh=0
   }).finally(()=>{
    if(this.pending===job){this.pending=null;redraw()}
   })
 }
}

// Paint only the visible 424 minutes. Positions remain fractional through dawn.
function drawRuler(canvas,segments,center,expanded){
 const width=canvas.clientWidth,height=canvas.clientHeight
 if(!width||!height)return
 const scale=Math.min(3,devicePixelRatio||1)
 const w=Math.round(width*scale),h=Math.round(height*scale)
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const ctx=canvas.getContext('2d')
 ctx.setTransform(w/width,0,0,h/height,0,0)
 ctx.clearRect(0,0,width,height)
 for(const p of segments){
  const x=rulerPosition(p.startMs,center)*width/100,length=(p.endMs-p.startMs)*width/rulerSpan
  if(x>width||x+length<0)continue
  const daylight=p.phase==='DAY',fill=ctx.createLinearGradient(x,0,x+length,0)
  fill.addColorStop(0,daylight?'#f2ab46':'#4568a5')
  fill.addColorStop(.5,daylight?'#ffdc89':'#283e71')
  fill.addColorStop(1,daylight?'#f0a546':'#4568a5')
  ctx.fillStyle=fill;ctx.fillRect(x,0,length+.6,height)
  ctx.fillStyle=daylight?'#82491899':'#d1defd99'
  for(let i=1;i<12;i++){
   const tick=(i%3?2.8:5)*(expanded?1:.7),left=x+i*length/12
   ctx.fillRect(left,0,1,tick);ctx.fillRect(left,height-tick,1,tick)
  }
  if(daylight){
   ctx.fillStyle='#fff';ctx.fillRect(x,0,expanded?2:1.3,height)
  }
  // A room can join mid-night before the previous daylight is available.
  const nightOnly=!expanded&&!daylight&&p.startMs===center&&!segments.some(q=>q.phase==='DAY'&&q.endMs===center)
  if(p.cycleNumber&&(daylight||nightOnly)){
   const size=Math.min(expanded?14:11,(length/2-13)/(String(p.cycleNumber).length*.61))
   ctx.font='bold '+size+'px Arial'
   const label=x+(expanded?7:3)
   ctx.globalAlpha=Math.min(1,Math.max(0,Math.min(label,width-label-ctx.measureText(p.cycleNumber).width)/4))
   ctx.fillStyle=daylight?'#633506':'#fff5c8';ctx.textBaseline='middle';ctx.fillText(p.cycleNumber,label,height/2+1)
   ctx.globalAlpha=1
  }
  ctx.save()
  ctx.translate(x+length/2,height/2)
  if(expanded)ctx.scale(1.4,1.4)
  if(daylight){
   ctx.strokeStyle='#714312';ctx.fillStyle='#fff1ab';ctx.lineCap='round';ctx.lineWidth=1.4
   ctx.beginPath();ctx.arc(0,0,3.25,0,Math.PI*2);ctx.fill();ctx.stroke()
   for(let i=0;i<8;i++){
    ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(5,0);ctx.lineTo(6.6,0);ctx.stroke()
   }
  }else{
   ctx.fillStyle='#ffedbb'
   ctx.fill(new Path2D('M.7-6.2a6.25 6.25 0 1 0 5.3 8A6.25 6.25 0 0 1 .7-6.2Z M4-6.5l.65 1.9L6.5-4l-1.85.65L4-1.5l-.65-1.85L1.5-4l1.85-.6Z'))
  }
  ctx.restore()
 }
}
function bindIslandRuler(panel){
 const hud=panel.parentElement,tip=document.getElementById('clockDetails')
 const page=new TimelinePage()
 const el=(tag,cls,text)=>{
  const item=document.createElement(tag)
  item.className=cls
  if(text!=null)item.textContent=text
  return item
 }
 // Static UI only. Every field received from ICC goes through textContent.
 panel.innerHTML='<div class="rulerHead"><time></time><span class="rulerWait"></span><button type="button" class="toLive"></button></div>'+
  '<div class="rulerTrack"><canvas aria-hidden="true"></canvas><div class="rulerGuide" hidden></div>'+
  '<div class="rulerNow"><span></span></div><button type="button" class="rulerEdge" hidden></button><div class="rulerPins"></div></div>'
 const detail=el('section','rulerAgenda')
 detail.id='clockEvents'
 detail.hidden=true
 detail.translate=false
 detail.innerHTML='<div class="rulerStatus"><div><strong></strong><small></small></div><button class="rulerFold"></button></div>'+
  '<div class="rulerList"><div class="rulerToolbar"><b></b><button class="previous">‹</button><button class="following">›</button></div>'+
  '<div class="rulerCards"></div><p class="rulerEmpty"></p><article hidden></article></div>'
 hud.append(detail)
 const get=selector=>hud.querySelector(selector)
 const track=get('.rulerTrack'),canvas=track.querySelector('canvas'),pins=get('.rulerPins')
 const marker=get('.rulerNow'),guide=get('.rulerGuide'),edge=get('.rulerEdge')
 const clock=get('.rulerHead time'),timer=get('.rulerWait'),home=get('.toLive')
 const status=get('.rulerStatus strong'),sub=get('.rulerStatus small'),fold=get('.rulerFold')
 const list=get('.rulerCards'),empty=get('.rulerEmpty'),article=get('.rulerAgenda article')
 const previous=get('.previous'),following=get('.following')
 panel.setAttribute('aria-controls',detail.id)
 panel.setAttribute('aria-expanded','false')
 let expanded=false,viewCenterMs=null,drag,selected,cluster,animation,scope,seen,cardKey,pinKey,lang,ignoreClick=false
 const en=()=>islandLocale.lang==='en'
 const tr=(vi,english)=>en()?english:vi
 const cycle=n=>tr('Chu kỳ ','Cycle ')+(n??'—')
 const live=()=>islandClock.read()?.serverTime
 const text=(node,value)=>{if(node.textContent!==value)node.textContent=value}
 const field=(e,k)=>en()&&e[k+'En']||e[k]||e[k+'En']||''
 const format=ms=>{
  const c=clockCivil(ms,en())
  return c.date.split(', ').at(-1)+' · '+c.time
 }
 const delta=ms=>{
  const n=Math.ceil(Math.abs(ms)/60000),h=Math.floor(n/60),m=n%60
  return [h?h+tr('g','h'):'',m?m+tr('p','m'):''].filter(Boolean).join(' ')||'0'
 }
 const relative=(e,t)=>t>=e.endMs?tr('Đã qua','Ended'):t>=e.startMs?tr('Đang diễn ra','In progress'):
  tr('Còn ','In ')+delta(e.startMs-t)
 const limit=t=>page.data?Math.min(page.data.throughMs-1,Math.max(page.data.firstMs,t)):t
 function stop(){cancelAnimationFrame(animation);animation=0}
 function release(){
  const id=drag?.id
  drag=null
  hud.classList.remove('rulerDragging')
  if(id!=null&&track.hasPointerCapture(id))track.releasePointerCapture(id)
 }
 let releasePanel
 function expand(value){
  if(value&&!expanded)releasePanel=globalThis.islandHUDLayout?.claim(hud,()=>expand(false))
  if(!value){releasePanel?.();releasePanel=null}
  expanded=value
  hud.classList.toggle('rulerOpen',value)
  panel.setAttribute('aria-expanded',String(value))
  if(value)panel.removeAttribute('aria-describedby')
  else panel.setAttribute('aria-describedby',tip.id)
  tip.hidden=true
  detail.hidden=!value
  if(!value){release();stop();selected=cluster=viewCenterMs=null}
  cardKey=pinKey=null
  if(value)panel.focus({preventScroll:true})
  redraw()
 }
 function reset(){
  const start=viewCenterMs
  stop();release()
  selected=cluster=null
  if(start==null||!live()||matchMedia('(prefers-reduced-motion: reduce)').matches){
   viewCenterMs=null;redraw();return
  }
  const at=performance.now()
  function frame(t){
   const f=Math.min(1,Math.max(0,(t-at)/190))
   viewCenterMs=f<1?live()+(start-live())*(1-f)**3:null
   if(f<1)animation=requestAnimationFrame(frame)
   else animation=0
   redraw()
  }
  animation=requestAnimationFrame(frame)
 }
 function pick(e){
  if(!e)return
  stop()
  selected=e.id;cluster=null
  viewCenterMs=limit(e.startMs)
  panel.focus({preventScroll:true})
  redraw()
 }
 function step(dir){
  const events=page.data?.events||[]
  const at=selected?events.findIndex(e=>e.id===selected):-1
  const center=viewCenterMs??live()
  const e=at>=0?events[at+dir]:dir>0?events.find(e=>e.startMs>center):events.findLast(e=>e.startMs<center)
  if(e)pick(e)
  else if(page.data){
   stop();selected=cluster=null
   viewCenterMs=limit(center+dir*12*3600000)
   redraw()
  }
 }
 previous.onclick=()=>step(-1)
 following.onclick=()=>step(1)
 edge.onclick=home.onclick=reset
 fold.onclick=()=>expand(false)
 const isInput=e=>e.target.closest?.('input,textarea,select,[contenteditable=true],.languagePicker,dialog')
 window.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||isInput(e))return
  if(!expanded){
   if(e.target!==panel||e.key!=='Enter')return
   expand(true)
  }else if(e.key==='Escape'){
   if(viewCenterMs!=null||drag)reset()
   else expand(false)
  }else if(!hud.contains(e.target))return
  else if(e.key==='Home')reset()
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')step(e.key==='ArrowLeft'?-1:1)
  else return
  e.stopImmediatePropagation();e.preventDefault()
 },true)
 let closing=false
 for(const type of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu']){
  window.addEventListener(type,e=>{
   if(type==='pointerdown'){
    closing=false
    if(expanded&&!drag&&!hud.contains(e.target)&&!e.target.closest('.languagePicker')){
     expand(false)
     closing=!isInput(e)&&!e.target.closest('#walletCluster,#aiSpirit,#characterSwitch,.spiritGlass')
    }
   }
   if(!closing)return
   e.preventDefault();e.stopImmediatePropagation()
   if(type==='click'||type==='contextmenu')closing=false
  },true)
 }
 track.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||drag||!live()||e.target.closest('.rulerEdge'))return
  stop();tip.hidden=true
  // A drag still requests a time relative to "now", even with an off-centre live marker.
  drag={id:e.pointerId,x:e.clientX,center:viewCenterMs??live(),origin:compactCenter,width:track.clientWidth,
   pin:e.target.closest('.rulerPin')?.dataset.event,active:false}
  track.setPointerCapture(e.pointerId)
  e.preventDefault()
 })
 track.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const distance=e.clientX-drag.x
  if(!drag.active&&Math.abs(distance)<4)return
  drag.active=true
  hud.classList.add('rulerDragging')
  selected=cluster=null
  viewCenterMs=limit(Math.round(drag.center-distance*rulerSpan/drag.width))
  redraw()
 })
 track.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {active,pin}=drag
  release()
  ignoreClick=true
  setTimeout(()=>{ignoreClick=false},0)
  if(!expanded)expand(true)
  if(active){
   const center=viewCenterMs
   if(Math.abs(center-live())<6*60000)reset()
   else{
    const closest=page.data?.events.filter(x=>Math.abs(x.startMs-center)<8*60000)
     .sort((a,b)=>Math.abs(a.startMs-center)-Math.abs(b.startMs-center))[0]
    if(closest)pick(closest)
   }
  }else if(pin)selectPin(pin)
  redraw()
 })
 function cancelDrag(){
  release()
  if(!expanded)viewCenterMs=null
 }
 for(const type of ['pointercancel','lostpointercapture'])track.addEventListener(type,e=>{if(drag?.id===e.pointerId)cancelDrag()})
 window.addEventListener('blur',cancelDrag)
 panel.addEventListener('click',e=>{
  if(ignoreClick)return
  if(!expanded)expand(true)
  else if(e.target.closest('.rulerPin'))selectPin(e.target.closest('.rulerPin').dataset.event)
 })
 function selectPin(id){
  const group=rulerClusters(page.data?.events||[],track.clientWidth).find(g=>g[0].id===id)
  if(!group)return
  if(group.length===1){pick(group[0]);return}
  selected=null;cluster=group.map(e=>e.id);viewCenterMs=group[0].startMs
  redraw()
 }
 function paintPins(events,t,center){
  const width=track.clientWidth
  const visible=rulerClusters(events,width).filter(g=>g.some(e=>Math.abs(e.startMs-center)<=rulerSpan/2))
  const key=[en(),selected,...visible.map(g=>g.map(e=>e.id).join(','))].join('|')
  if(pinKey!==key){
   pinKey=key
   pins.replaceChildren(...visible.map(g=>{
    const b=el('button','rulerPin')
    b.type='button';b.dataset.event=g[0].id
    b.setAttribute('aria-label',g.map(e=>field(e,'title')).join(', '))
    if(g.length>1)b.textContent=String(g.length)
    else b.append(rulerGlyph(g[0].icon))
    b.setAttribute('aria-pressed',String(g.some(e=>e.id===selected)))
    return b
   }))
  }
  visible.forEach((g,i)=>{
   const pin=pins.children[i],item=g.find(e=>e.id===selected)||g[0]
   const pos=rulerPosition(item.startMs,center)*width/100
   const x=Math.max(0,Math.min(width,pos))
   pin.style.left=x+'px'
   pin.dataset.state=g.some(e=>e.startMs<=t&&t<e.endMs)?'now':g.every(e=>e.endMs<=t)?'past':'next'
  })
 }
 function paintAgenda(events,t,center,phase){
  const viewing=viewCenterMs!=null
  const chosen=events.find(e=>e.id===selected)
  const available=page.data?.available&&center>=page.data.fromMs&&center<page.data.toMs
  const boundary=page.data&&(center<=page.data.firstMs||center>=page.data.throughMs-1)
  const mode=!viewing?tr('Hiện tại','Now'):center>t?tr('Xem trước','Preview'):tr('Xem lại','Looking back')
  text(status,mode+' · '+cycle(phase?.cycleNumber))
  text(sub,format(center)+(viewing?' · '+(center>t?'+':'−')+delta(center-t):''))
  text(fold,tr('Thu gọn','Collapse'))
  text(get('.rulerToolbar b'),boundary?tr('Giới hạn lịch','Schedule limit'):cluster?tr('Sự kiện cùng lúc','Nearby events'):
   viewing?tr('Quanh mốc đã chọn','Around this time'):tr('Đang và sắp diễn ra','Live & upcoming'))
  previous.setAttribute('aria-label',tr('Mốc trước','Previous event'))
  following.setAttribute('aria-label',tr('Mốc tiếp','Next event'))
  const nearest=cluster?events.filter(e=>cluster.includes(e.id)):viewing?
   events.filter(e=>e.endMs>center-rulerSpan/2&&e.startMs<=center+rulerSpan/2)
    .sort((a,b)=>Math.abs(a.startMs-center)-Math.abs(b.startMs-center)).slice(0,3).sort((a,b)=>a.startMs-b.startMs):
   events.filter(e=>e.endMs>t).slice(0,3)
  if(chosen&&!nearest.includes(chosen))nearest.unshift(chosen)
  const cards=available?nearest:[]
  const key=[en(),selected,...cards.map(x=>x.id)].join('/')
  if(key!==cardKey){
   cardKey=key
   list.replaceChildren(...cards.map(e=>{
    const b=el('button','rulerCard')
    b.setAttribute('aria-pressed',String(selected===e.id))
    const head=el('div',''),when=el('div','')
    const civil=clockCivil(e.startMs,en())
    when.append(el('b','',civil.time.slice(0,5)+' · '+cycle(e.cycleNumber)),el('small',''))
    head.append(rulerGlyph(e.icon),when)
    b.append(head,el('strong','',field(e,'title')),el('small','',field(e,'location')))
    b.onclick=()=>pick(e)
    return b
   }))
   article.hidden=!chosen||!available
   article.replaceChildren()
   if(!article.hidden)article.append(el('strong','',field(chosen,'title')+' · '+field(chosen,'location')),
    el('small','',format(chosen.startMs)+' · '+cycle(chosen.cycleNumber)),el('p','',field(chosen,'description')))
  }
  cards.forEach((e,i)=>{
   const full=format(e.startMs).split(' · ')[0]
   const sameYear=full.slice(-4)===format(t).split(' · ')[0].slice(-4)
   const date=sameYear?(en()?full.slice(0,-5).replace(/[A-Za-z]{4,}/,month=>month.slice(0,3)):full.slice(0,-5)):full
   text(list.children[i].querySelector('small'),date+' · '+relative(e,t))
  })
  empty.hidden=!!cards.length
  if(!cards.length)text(empty,available?tr('Chưa có sự kiện công khai trong khoảng này','No public events in this range'):
   tr('Chưa đồng bộ được lịch sự kiện','Event schedule unavailable'))
 }
 // The compact scale spans 424 real minutes around the server's sunset.
 // Keeping that origin through nightfall lets "now" travel along the bar.
 // At dawn glide to the new cycle locally, without polling or changing room time.
 let compactCenter,glide,glideFrame
 function stopGlide(){
  cancelAnimationFrame(glideFrame)
  glide=null
 }
 function compact(state,segments){
  const light=state.light
  const dusk=light.phase==='DAY'?light.endMs:light.startMs
  const t=state.serverTime
  const width=track.clientWidth
  marker.style.left='0px'
  const place=(center,now,animate)=>{
   const x=width*rulerPosition(now,center)/100
   marker.classList.toggle('flowing',animate)
   marker.style.transform='translate3d(calc('+x+'px - 50%),0,0)'
  }
  if(compactCenter!=null&&compactCenter!==dusk&&!reduceMotion.matches&&
     Math.abs(t-compactCenter)<rulerSpan/2&&glide?.to!==dusk){
   stopGlide()
   glide={start:performance.now(),from:compactCenter,to:dusk}
   const frame=stamp=>{
    const f=Math.min(1,Math.max(0,(stamp-glide.start)/650))
    compactCenter=glide.from+(glide.to-glide.from)*f*f*(3-2*f)
    place(compactCenter,live()??t,false)
    drawRuler(canvas,segments,compactCenter,false)
    if(f<1)glideFrame=requestAnimationFrame(frame)
    else{compactCenter=dusk;glide=null}
   }
   glideFrame=requestAnimationFrame(frame)
  }
  if(glide)return
  place(dusk,t,compactCenter===dusk)
  compactCenter=dusk
  drawRuler(canvas,segments,dusk,false)
 }
 function redraw(state=islandClock.read()){
  const t=state?.serverTime,light=state?.light
  const site=(state?.config.islandId||'')+'|'+(typeof identity==='undefined'?'':identity.current()?.record?.membership_id||'guest')
  if(scope!==site){
   scope=site
   stopGlide();compactCenter=null
   release();stop();page.reset();viewCenterMs=cluster=selected=null
   pins.replaceChildren();list.replaceChildren();article.replaceChildren()
   cardKey=pinKey=null
  }
  let center=viewCenterMs??t
  if(!animation&&state?.light)page.update(state,center,expanded,redraw)
  if(page.data!==seen||lang!==en()){
   seen=page.data;lang=en()
   cardKey=pinKey=null
   if(!seen?.events.some(e=>e.id===selected))selected=null
   if(cluster&&!seen?.events.some(e=>cluster.includes(e.id)))cluster=null
  }
  if(viewCenterMs!=null&&page.data)center=viewCenterMs=limit(viewCenterMs)
  const wait=lightCountdown(light,en()),time=clockCivil(t,en()).time
  clock.hidden=!Number.isFinite(t)
  text(clock,time)
  text(timer,wait)
  const label=clock.hidden?wait:time+' · '+wait
  if(panel.getAttribute('aria-label')!==label)panel.setAttribute('aria-label',label)
  text(home,tr('↶  Về hiện tại','↶  Back to now'))
  home.disabled=viewCenterMs==null&&!cluster
  const segments=page.data?.phases.slice()||[]
  // Fall back to the validated current window and its declared edges on older servers.
  if(islandClock.light){
   const l=islandClock.light
   for(const start of [l.startMs,l.endMs,...l.next]){
    const part=currentLight(l,start)
    if(!part)break
    if(!segments.some(p=>p.startMs===start))segments.push(part)
   }
  }
  canvas.hidden=!light&&viewCenterMs==null
  if(!expanded&&viewCenterMs==null&&light){
   marker.hidden=false
   guide.hidden=edge.hidden=true
   compact(state,segments)
   return
  }
  // Keep the strip under the pointer until the expanded calendar takes over.
  if(!expanded&&drag?.active&&drag.origin!=null)center+=drag.origin-drag.center
  stopGlide();compactCenter=null
  marker.classList.remove('flowing')
  marker.style.transform=''
  const pos=light?rulerPosition(t,center):50
  const outside=pos<0||pos>100
  marker.hidden=!light||outside
  marker.style.left=pos+'%'
  marker.firstElementChild.style.left=(Math.max(36,Math.min(track.clientWidth-36,pos*track.clientWidth/100))-pos*track.clientWidth/100)+'px'
  text(marker.firstElementChild,tr('Hiện tại','Now'))
  edge.hidden=!outside||!expanded
  edge.dataset.side=pos<0?'left':'right'
  text(edge,(pos<0?'← ':'')+tr('Hiện tại','Now')+(pos>100?' →':''))
  guide.hidden=viewCenterMs==null||Math.abs(pos-50)<.1
  drawRuler(canvas,Number.isFinite(center)?segments:[],center,expanded)
  if(expanded){
   const events=page.data?.events||[]
   const phase=viewCenterMs==null?light:segments.find(p=>p.startMs<=center&&p.endMs>center)
   paintPins(events,t,center)
   paintAgenda(events,t,center,phase)
  }
 }
 const wake=()=>{page.bounds=null;page.after=page.retry=page.refresh=0;redraw()}
 addEventListener('online',wake)
 addEventListener('offline',wake)
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)wake()
  else{cancelDrag();stopGlide();compactCenter=null}
 })
 return redraw
}

