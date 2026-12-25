'use strict'
// CAMERA-MAP-03. One cached cartographic plate in the world's projected
// coordinates. Both canvases share the same transform and navigation grid.
globalThis.islandChart=(()=>{
 const defaults={"minimap":true,"full":true,"size":216,"position":"top-right","insetX":24,"insetY":20,"opacity":1,"zoom":1,"background":"parchment","orientation":"north","player":true,"playerSize":13,"direction":true,"waypoint":true,"route":true,"publicBuildings":true,"port":true,"residential":true,"home":true,"connection":true,"hotkey":"Tab"}
 const icons={anchor:'⚓︎',star:'★',flag:'⚑',tower:'♜',home:'⌂',diamond:'◆'}
 const sea=[0,-25],{w,h}=terrainRect
 let cfg=defaults,markers=[],member,version=0,request,retry,backoff=2000,again=false
 let dock,mini,atlas,large,info,enabled=false,folded=false,source,actor,position,heading=0
 let plate,revision,homes,sites=[],pin,path,origin,focus=sea,magnify=1,drag,hit=[]
 let stamp=0,obs,drawnAt=0,control=false,lastDebug
 const layers=new WeakMap()
 const body=()=>document.body
 const visible=()=>enabled&&body().dataset.hudMode!=='GAME_ONLY'
 function session(id){
  if(id===member||!desktopHUD)return
  request?.abort();clearTimeout(retry);request=null;again=false
  member=id;version=0;backoff=2000
  markers=[];cfg=defaults;pin=position=actor=path=null;folded=false
  atlas?.close()
  configureCamera(cameraDefaults)
  if(mobileHUD)nightCamera.phoneSettings=null
  layout()
  if(member)refresh()
 }
 async function refresh(rev){
  if(!member||!islandData.client||rev&&rev<=version)return
  if(request){again=true;return}
  const token=request=new AbortController()
  clearTimeout(retry)
  try{
   const {data,error}=await islandData.client.rpc('island_chart').abortSignal(
    AbortSignal.any([token.signal,AbortSignal.timeout(11000)]))
   if(request!==token)return
   if(error?.code==='42501'){markers=[];pin=null;atlas?.close();layout()}
   if(error||data?.member!==member||data.revision<version)throw Error('chart')
   backoff=2000
   cfg=data.map;version=data.revision;markers=data.markers
   configureCamera(data.camera)
   if(mobileHUD){
    nightCamera.phoneSettings=data.mobileConversation
    if(nightCamera.conversation?.chat)nightCamera.conversation.configure(data.mobileConversation)
   }
   if(!cfg.full)atlas?.close()
   // Revoke a selected private marker together with its label and route.
   if(!cfg.waypoint||pin?.id&&!markers.some(m=>m.id===pin.id&&m.target!=='mini'))pin=null
   else if(pin?.id)pin=custom(markers.find(m=>m.id===pin.id))
   layout()
  }catch{
   if(request!==token)return
   retry=setTimeout(refresh,backoff)
   backoff=Math.min(60000,backoff*2)
  }finally{
   if(request===token){
    request=null
    if(again){again=false;refresh()}
   }
  }
 }
 function layout(){
  plate=null
  if(!dock)return
  const style=body().style
  const width=folded||!cfg.minimap?128:cfg.size
  const height=folded||!cfg.minimap?0:Math.round(width*.74)
  for(const [name,value] of Object.entries({width,height,x:cfg.insetX,y:cfg.insetY,reserve:height+cfg.insetY+90}))
   style.setProperty('--chart-'+name,value+'px')
  dock.style.opacity=cfg.opacity
  const compact=body().dataset.device==='iphone'
  dock.hidden=compact||!enabled||!cfg.minimap&&!cfg.full&&!cfg.connection
  body().toggleAttribute('data-chart',!dock.hidden)
  body().toggleAttribute('data-chart-bottom',cfg.position==='bottom-right')
  body().toggleAttribute('data-chart-icon',!compact&&cfg.connection)
  details(false)
  mini.hidden=compact||!height
  $('#chartFold').hidden=!cfg.minimap
  $('#chartFold').textContent=folded?'＋':'−'
  $('#chartFold').setAttribute('aria-expanded',String(!folded))
  $('#chartOpen').hidden=!cfg.full
  $('#chartStatus').hidden=!cfg.connection
  $('#chartNav').hidden=!cfg.waypoint
  if(!enabled){atlas.close();layers.delete(large);layers.delete(mini)}
  if(!member&&!position){
   sites=[];hit=[];$('#chartSites').replaceChildren()
   for(const canvas of [mini,large]){canvas.width=0;layers.delete(canvas)}
  }
  if(enabled)invalidate()
 }
 function details(open){
  body().toggleAttribute('data-chart-details',open)
  $('#chartStatus').setAttribute('aria-expanded',String(open))
 }
 function line(ctx,points,fill,stroke,width=1){
  if(!points?.length)return
  ctx.beginPath()
  for(const p of points)ctx.lineTo(...project(p))
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
 }
 function custom(m){return {...m,p:[m.x,m.y]}}
 function rebuild(){
  revision=committed;homes=entries
  plate=document.createElement('canvas');plate.width=w;plate.height=h
  const ctx=plate.getContext('2d'),dark=cfg.background==='ocean'
  ctx.translate(w/2,h/2-sea[1])
  ctx.fillStyle=dark?'#153f4b':'#a2c4ba'
  ctx.fillRect(-700,-412.5,w,h)
  if(cfg.background==='terrain')ctx.drawImage(textures.ready(land),-700,-412.5,w,h)
  else{
   line(ctx,shoreLine,null,'#fffbdd50',27)
   line(ctx,shoreLine,null,'#fffde6a6',12)
   line(ctx,shoreLine,dark?'#a69f76':'#ecd5a1','#8d724a',3)
   line(ctx,reserve,'#98a87d','#748561',2)
   line(ctx,lake,dark?'#245661':'#8ab5ae','#628f86',2)
   line(ctx,apron,'#bc9667','#765438',2)
  }
  ctx.lineCap='round';ctx.lineJoin='round'
  for(const e of homes){
   line(ctx,e.parcel.polygon,'#ac804533','#543e3199',1.6)
   for(const seg of e.road?.segments||[])if(seg.kind!=='private'){
    line(ctx,seg.path,null,'#785034',5)
    line(ctx,seg.path,null,'#fff2bd',2.8)
   }
  }
  ctx.strokeStyle='#4d382421'
  ctx.beginPath()
  for(let i=-700;i<=700;i+=100){ctx.moveTo(i,-413);ctx.lineTo(i,363)}
  for(let i=-400;i<=400;i+=100){ctx.moveTo(-700,i);ctx.lineTo(700,i)}
  ctx.stroke()
  sites=[]
  if(cfg.port)sites.push({p:harbor,name:'Bến cảng',icon:'anchor',site:'port'})
  const own=identity.current()?.record?.house_id
  for(const e of homes){
   const p=e.parcel.center
   if(own&&e.remote?.id===own&&cfg.home)sites.push({p,site:e,name:'Nhà của tôi',icon:'home',color:'#a33325'})
   else if(e.remote?.demo&&cfg.publicBuildings)sites.push({p,site:e,name:'Nhà mẫu',icon:'tower'})
   else if(cfg.residential)sites.push({p,icon:'diamond',size:6,color:'#705333'})
  }
  if(cfg.publicBuildings)sites.push({p:invert([(quayBox.x+950/2.2)/4,(quayBox.y+471/2.2)/4]),site:'port',name:'Văn phòng cảng',icon:'tower'})
  sites.push(...markers.map(custom))
  const list=$('#chartSites')
  list.replaceChildren()
  for(const item of sites){
   if(!item.name||item.target==='mini')continue
   const b=document.createElement('button')
   b.type='button';b.textContent=icons[item.icon]+'  '+item.name
   b.onclick=()=>{focus=project(item.p);magnify=Math.max(magnify,2);choose(item)}
   list.append(b)
  }
  if(pin?.site&&pin.site!=='port'){
   const site=homes.find(e=>e===pin.site||e.remote?.id&&e.remote.id===pin.site.remote?.id)
   pin=site?{...pin,p:site.parcel.center,site}:null
  }
  route()
 }
 function route(){
  origin=actor?.position
  path=null
  const nav=source?.navigation
  if(pin&&origin&&nav&&!nav.stale()){
   const goal=pin.site?nav.door(pin.site):pin.p
   if(goal)path=nav.plan(origin,goal)
  }
  info.textContent=pin?(pin.name||'Điểm hẹn')+' · '+(path?Math.round(path.length)+' m':'Chưa có đường đi'):'Chọn điểm trên bản đồ'
  $('#chartClear').disabled=!pin
  $('#chartGo').disabled=!path||!source?.player
 }
 function choose(item){
  if(cfg.waypoint){pin=item;route()}
  redraw()
 }
 function go(){
  if(!pin||!cfg.waypoint||!source?.player)return
  route()
  if(!path)return
  atlas.close()
  if(!source.canCommand()||source.player.action?.interruptible===false)return
  if(pin.site)source.visitSite(pin.site)
  else{source.release();source.link.intent.push('point',{goal:path.goal})}
 }
 function transform(canvas){
  const full=canvas===large,width=canvas.clientWidth,height=canvas.clientHeight
  const angle=!full&&cfg.orientation==='heading'?-heading-Math.PI/2:0
  const zoom=full?magnify:cfg.zoom
  const scale=(angle?Math.min(width,height)/Math.hypot(w,h):Math.min(width/w,height/h))*zoom
  const center=full?focus:zoom>1?project(position):sea
  const matrix=new DOMMatrix().translate(width/2,height/2).rotate(angle*180/Math.PI).scale(scale).translate(-center[0],-center[1])
  const at=p=>matrix.transformPoint(new DOMPoint(...project(p)))
  return {width,height,matrix,at,scale}
 }
 function paint(canvas){
  const full=canvas===large
  if(canvas.hidden||full&&!atlas.open||!full&&dock.hidden)return
  const {width,height,matrix,at}=transform(canvas)
  if(!width||!height)return
  const dpr=Math.min(devicePixelRatio||1,2,2200/width)
  const cw=Math.round(width*dpr),ch=Math.round(height*dpr)
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  // Reuse the screen-space plate, including fixed symbols, while only
  // the resident moves. Changing zoom, heading, pan or layout invalidates it.
  const key=[cw,ch,dpr,matrix.a,matrix.b,matrix.e,matrix.f].join('/')
  let layer=layers.get(canvas)
  if(!layer){
   layer={canvas:document.createElement('canvas')}
   layers.set(canvas,layer)
  }
  let ctx=layer.canvas.getContext('2d',{alpha:false})
  const dirty=layer.key!==key||layer.source!==plate
  if(dirty){
   layer.key=key;layer.source=plate
   if(layer.canvas.width!==cw||layer.canvas.height!==ch){
    layer.canvas.width=cw;layer.canvas.height=ch
   }
   ctx.setTransform(dpr,0,0,dpr,0,0)
   ctx.fillStyle=cfg.background==='ocean'?'#153f4b':'#a2c4ba';ctx.fillRect(0,0,width,height)
   ctx.save();ctx.transform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f)
   ctx.drawImage(plate,-700,-412.5);ctx.restore()
   if(full)hit=[]
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
  function mark(item){
   const {x,y}=at(item.p)
   const size=(item.size||21)*(full?1:.64)
   if(full&&item.name)hit.push({x,y,item,r:Math.max(10,size*.65)})
   ctx.font='bold '+size+'px "Segoe UI Symbol",sans-serif'
   ctx.strokeStyle='#fff3d2';ctx.lineWidth=2.5;ctx.fillStyle=item.color||'#253d46'
   ctx.strokeText(icons[item.icon],x,y);ctx.fillText(icons[item.icon],x,y)
   if(full&&item.name&&(magnify>1.8||!item.site||item.icon!=='tower')){
    ctx.font='bold 13px system-ui';ctx.lineWidth=3
    ctx.strokeText(item.name,x,y+size/2+9);ctx.fillText(item.name,x,y+size/2+9)
   }
  }
  if(dirty)for(const s of sites)if(s.target!==(full?'mini':'full'))mark(s)
  ctx=canvas.getContext('2d',{alpha:false})
  ctx.resetTransform();ctx.drawImage(layer.canvas,0,0)
  ctx.setTransform(dpr,0,0,dpr,0,0)
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
  if(pin&&cfg.waypoint){
   if(path&&cfg.route){
    ctx.beginPath()
    for(const p of [position,...path.path]){const {x,y}=at(p);ctx.lineTo(x,y)}
    ctx.strokeStyle='#903b28';ctx.lineWidth=full?3:1.5;ctx.setLineDash([5,3]);ctx.stroke();ctx.setLineDash([])
   }
   mark({p:pin.p,color:'#bd3927',icon:'flag',size:29})
  }
  const speech=source?.encounters?.clouds?.cfg
  if(speech?.debug&&identity.current()?.record?.role==='owner'){
   const {w,h}=mapViewport
   ctx.save()
   ctx.strokeStyle='#8c3224';ctx.lineWidth=full?2:1
   ctx.beginPath()
   for(const pt of [[0,0],[w,0],[w,h],[0,h]]){
    const p=at(worldAt(pt));ctx.lineTo(p.x,p.y)
   }
   ctx.closePath();ctx.stroke()
   if(speech.enabled&&speech.public){
    ctx.clip();ctx.fillStyle='#b597363b';ctx.strokeStyle='#216c49';ctx.beginPath()
    for(let j=0;j<=80;j++){
     const t=j*Math.PI/40,p=at(plus(position,[Math.cos(t),Math.sin(t)],speech.distance))
     ctx.lineTo(p.x,p.y)
    }
    ctx.fill();ctx.stroke()
   }
   ctx.restore()
  }
  if(cfg.player){
   const {x,y}=at(position),r=cfg.playerSize*(full?.68:.5)
   ctx.save();ctx.translate(x,y);ctx.rotate(heading+Math.atan2(matrix.b,matrix.a))
   ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2)
   ctx.fillStyle='#11626b';ctx.strokeStyle='#fffbe3';ctx.lineWidth=2;ctx.fill();ctx.stroke()
   if(cfg.direction){
    ctx.beginPath();ctx.moveTo(2*r,0);ctx.lineTo(-r*.35,-r*.56);ctx.lineTo(-r*.35,r*.56)
    ctx.closePath();ctx.fillStyle='#ffdf8b';ctx.fill();ctx.lineWidth=1;ctx.stroke()
   }
   ctx.restore()
  }
  ctx.save();ctx.translate(20,21);ctx.rotate(Math.atan2(matrix.b,matrix.a))
  ctx.fillStyle=cfg.background==='ocean'?'#fff2c8':'#392f24';ctx.font='bold 13px Georgia'
  ctx.fillText('N',0,-7);ctx.fillText('✧',0,6);ctx.restore()
 }
 function redraw(){
  if(!visible()||!plate||!position)return
  paint(mini);paint(large)
 }
 function update(v){
  if(!dock)return
  const next=v?.ready&&v.link?.online?v.actor:null
  const show=!!next&&!visiting&&!draft
  if(enabled!==show){enabled=show;layout()}
  if(!visible())return
  source=v
  if(!plate||revision!==committed||homes!==entries){actor=next;rebuild();stamp++}
  const debug=v.encounters?.clouds?.cfg?.debug?[camera.scale,...camera.pos,mapViewport.w,mapViewport.h,v.encounters.clouds.revision].join('/'):null
  if(debug!==lastDebug){lastDebug=debug;stamp++}
  if(control!==!!v.player){control=!!v.player;route()}
  const p=next.renderPosition||next.position
  if(position&&p[0]===position[0]&&p[1]===position[1]&&drawnAt===stamp&&actor===next)return
  if(actor!==next||!position){
   const bearing=(next.direction||0)*2*Math.PI/(next.atlas?.directions?.length||16)
   heading=Math.atan2(-.53*Math.cos(bearing),Math.sin(bearing))
  }else if(dist(p,position)>.001){
   const [dx,dy]=project(minus(p,position))
   heading=Math.atan2(dy,dx)
  }
  actor=next;position=p.slice();drawnAt=stamp
  if(pin&&(!origin||dist(origin,actor.position)>3))route()
  redraw()
 }
 function open(home=false){
  if(!visible()||!cfg.full||!position||$('dialog[open]'))return
  const house=home&&sites.find(s=>s.icon==='home'&&s.site)
  focus=house?project(house.p):sea;magnify=house?3:1
  details(false);route();atlas.showModal();redraw()
 }
 function zoom(factor,x=0,y=0){
  const old=transform(large).scale
  magnify=clamp(magnify*factor,1,10)
  const diff=1/old-1/transform(large).scale
  pan(focus,x*diff,y*diff)
 }
 function pan(center,dx,dy){
  const u=1-1/magnify
  focus=[clamp(center[0]+dx,-700*u,700*u),clamp(center[1]+dy,-25-387.5*u,-25+387.5*u)]
  redraw()
 }
 function bind(){
  if(!desktopHUD)return
  body().insertAdjacentHTML('beforeend',`
   <aside id="minimap" hidden aria-label="Hải đồ thu nhỏ">
    <canvas aria-label="Vị trí trên đảo"></canvas>
    <nav>
     <button id="chartStatus" title="Trạng thái kết nối" aria-controls="mpBar">◉</button>
     <button id="chartFold" title="Thu gọn hoặc hiện bản đồ">−</button>
     <button id="chartOpen" title="Mở bản đồ đảo">⤢</button>
    </nav>
   </aside>
   <dialog id="islandAtlas" aria-label="Bản đồ đảo">
    <div class="chartBar">
     <strong>Diary Island</strong>
     <button id="chartLess" title="Thu nhỏ">−</button><button id="chartReset">Toàn đảo</button>
     <button id="chartMore" title="Phóng to">＋</button><button id="chartClose" title="Đóng bản đồ" autofocus>×</button>
    </div>
    <canvas aria-label="Kéo để di chuyển, cuộn để phóng to, bấm để đặt ghim"></canvas>
    <div id="chartSites"></div>
    <div id="chartNav" class="chartBar">
     <span role="status"></span><button id="chartClear">Xóa ghim</button><button id="chartGo">Đi tới</button>
    </div>
   </dialog>`)
  dock=$('#minimap');atlas=$('#islandAtlas');mini=$('#minimap canvas');large=$('#islandAtlas canvas')
  info=$('#chartNav span')
  layout()
  $('#chartOpen').onclick=()=>open()
  $('#chartFold').onclick=()=>{folded=!folded;layout()}
  $('#chartStatus').onclick=()=>details(!body().hasAttribute('data-chart-details'))
  $('#chartClose').onclick=()=>atlas.close()
  $('#chartMore').onclick=()=>zoom(1.5)
  $('#chartLess').onclick=()=>zoom(1/1.5)
  $('#chartReset').onclick=()=>{magnify=1;focus=sea;redraw()}
  $('#chartClear').onclick=()=>choose(null)
  $('#chartGo').onclick=go
  atlas.onclose=()=>{if(!atlas.open){drag=null;hit=[];layers.delete(large)}}
  large.onwheel=e=>{
   e.preventDefault()
   zoom(e.deltaY<0?1.16:1/1.16,e.offsetX-large.clientWidth/2,e.offsetY-large.clientHeight/2)
  }
  large.onpointerdown=e=>{
   if(e.button||drag)return
   large.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,focus}
  }
  large.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return
   const x=drag.x-e.clientX,y=drag.y-e.clientY
   if(Math.hypot(x,y)>4)drag.moved=true
   if(drag.moved){
    const {scale}=transform(large)
    pan(drag.focus,x/scale,y/scale)
   }
  }
  large.onlostpointercapture=()=>{drag=null}
  large.onpointerup=e=>{
   if(e.pointerId!==drag?.id||drag.moved||!cfg.waypoint)return
   const x=e.offsetX,y=e.offsetY
   const near=hit.find(m=>Math.hypot(x-m.x,y-m.y)<=m.r)
   const pt=transform(large).matrix.inverse().transformPoint(new DOMPoint(x,y))
   if(near)choose(near.item)
   else if(Math.abs(pt.x)<=700&&Math.abs(pt.y+25)<=387.5)choose({p:invert([pt.x,pt.y])})
  }
  document.addEventListener('pointerdown',e=>{
   if(body().hasAttribute('data-chart-details')&&!e.target.closest('#mpBar,#chartStatus'))details(false)
  },true)
  window.addEventListener('keydown',e=>{
   if(!visible()||e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
   if(e.key==='Escape')details(false)
   if(!cfg.full||cfg.hotkey==='None'||e.key.toLowerCase()!==cfg.hotkey.toLowerCase()||
    e.target.closest('form,input,textarea,select,[contenteditable],[role=textbox]')||$('dialog[open]:not(#islandAtlas)'))return
   e.preventDefault();e.stopImmediatePropagation()
   if(atlas.open)atlas.close()
   else open()
  },true)
  obs=new ResizeObserver(redraw)
  // The world can keep moving while the HUD is inert. Refresh on restore,
  // including cases where no new simulation frame is due.
  const hud=new MutationObserver(()=>{if(visible()){stamp++;invalidate()}})
  hud.observe(body(),{attributes:true,attributeFilter:['data-hud-mode']})
  obs.observe(mini);obs.observe(large)
  window.addEventListener('online',()=>refresh())
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
  window.addEventListener('pagehide',e=>{
   if(!e.persisted){obs.disconnect();hud.disconnect();clearTimeout(retry);const r=request;request=null;r?.abort()}
  })
  invalidate()
 }
 document.addEventListener('island:ready',bind,{once:true})
 function handles(id){return id==='port'?shared:cfg.full&&['fit','village'].includes(id)}
 return {update,session,refresh,open,handles}
})()
