'use strict'
// North is the negative diagonal of the ground axes. Undo the game's foreshortening
// once, for geography, viewport, actor bearings, dragging and cursor-anchored zoom.
function mapPoint([x,y]){return [x-y,x+y]}
function mapProjection(w,h,bounds,zoom,center){
 const [l,t,r,b]=bounds,k=Math.min(w/(r-l),h/(b-t))*zoom
 const [cx,cy]=center??[(l+r)/2,(t+b)/2],ox=w/2-cx*k,oy=h/2-cy*k
 const at=([u,v])=>[ox+u*k,oy+v*k]
 return {k,ox,oy,at,world:p=>at(mapPoint(p)),inverse:([x,y])=>[(x-ox)/k,(y-oy)/k]}
}
function mapMarkers(v,diag,options,now){
 const result={residents:[],npcs:[],player:[]}
 if(!v?.ready||!v.link?.online||!v.actor)return result
 if(options.player)result.player.push(v.actor)
 if(options.npcs)for(const a of v.roster.values()){
  if(a!==v.actor&&a.npcId&&a.visible!==false&&a.carAlpha!==0)result.npcs.push(a)
 }
 // Presence is authoritative. Room frames can retain a disconnected actor during grace.
 if(options.residents&&diag.measured&&now-diag.measured<6500)for(const [id] of diag.roster??[]){
  const a=v.roster.get(id)
  if(a&&a!==v.actor&&!a.npcId&&a.visible!==false&&a.carAlpha!==0)result.residents.push(a)
 }
 return result
}
function atlasTerrain(bounds,roads){
 const [l,t,r,b]=bounds,k=1536/Math.max(r-l,b-t)
 const image=board(Math.ceil((r-l)*k),Math.ceil((b-t)*k)),ctx=image.getContext('2d')
 ctx.scale(k,k);ctx.translate(-l,-t)
 ctx.lineCap=ctx.lineJoin='round'
 function path(points,closed=true){
  ctx.beginPath()
  for(const p of points)ctx.lineTo(...mapPoint(p))
  if(closed)ctx.closePath()
 }
 function fill(color){ctx.fillStyle=color;ctx.fill()}
 function stroke(color,width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 path(shoreLine)
 stroke('#48b5b539',40);stroke('#6ad7cd65',22);stroke('#e8cb8f',11);fill('#648965')
 ctx.save();ctx.clip()
 path(reserve);fill('#477859')
 for(const [x,y,w,h] of knolls){
  for(const scale of [1,.7,.4]){
   ctx.beginPath();ctx.ellipse(...mapPoint([x/4,y/4]),w*scale*.35,h*scale*.35,Math.PI/4,0,tau)
   fill('#e3d68b26');stroke('#f1dc9536',1.1)
  }
 }
 ctx.beginPath()
 for(const tree of wilderness.plants){
  const [x,y]=mapPoint([tree.x/4,tree.y/4])
  ctx.moveTo(x+5,y);ctx.arc(x,y,5,0,tau)
 }
 fill('#144b3e66');ctx.restore()
 path(lake);stroke('#c0c282',6);fill('#1d6773')
 path(apron);fill('#b29770');stroke('#efda9f',3)
 for(const e of entries){
  if(roads)for(const seg of e.road.segments){
   if(seg.kind==='private')continue
   path(seg.path,false);stroke('#5d604a',seg.width*1.42+3);stroke('#f0dba4',Math.max(3,seg.width*1.42))
  }
  if(e.residence.constructionStatus==='removed')continue
  path(e.parcel.polygon);fill('#50462e');stroke('#e1be8c',2)
  const [x,y]=mapPoint(houseCenter(e))
  ctx.fillStyle='#e1ad79';ctx.fillRect(x-6,y-5,12,10)
 }
 return image
}

const islandMap=(()=>{
 const settings=()=>residentCamera.config
 const t=(vi,en)=>islandLocale.lang==='en'?en:vi
 const projectCamera=([x,y])=>[x,y/.53]
 const shapes={
  player:'M0 -9 L7 7 L0 4 L-7 7Z',
  house:'M-8 0L0 -7L8 0H6V7H2V2H-2V7H-6V0Z',
  publicBuildings:'M-8 -3L0 -8L8 -3ZM-6 -2V5M0 -2V5M6 -2V5M-8 7H8',
  harbour:'M0 -3a3 3 0 1 0 0 -6a3 3 0 1 0 0 6M0 -3V8M-5 -1H5M-8 2Q0 14 8 2M-8 5V2H-5M8 5V2H5',
  waypoint:'M0 -9L6 0L0 9L-6 0Z'
 }
 const paths=Object.fromEntries(Object.entries(shapes).map(([key,d])=>[key,new Path2D(d)]))
 const colorKey=key=>(key==='publicBuildings'?'public':key)+'Color'
 const pos=a=>a.renderPosition||a.position
 const layers='<canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas>'
 const compass='<span class="atlasNorth"><b>N</b><i></i></span>'
 let bounds,image,signature,mini,large,panel,expand,dock,wifi,freeButton,legend,previousFocus
 let zoom=1,center,drag,last=-Infinity,nextStatus=0,closeTimer,waypoint=null
 const view=el=>({el,base:el.firstElementChild,ink:el.children[1]})
 function terrainChanged(){
  const key=entries.map(e=>e.parcel.parcelId+'_'+e.parcel.polygon+'_'+e.road.segments.map(s=>[s.kind,s.width,s.path])+'_'+e.residence.constructionStatus).join('|')
  if(key===signature)return
  signature=key;image=null;configure()
 }
 function paintBase(layer){
  const big=layer===large,cfg=settings(),w=layer.el.clientWidth,h=layer.el.clientHeight
  if(!w||!h)return false
  const dpr=Math.min(devicePixelRatio||1,2,3200/Math.max(w,h))
  const scale=big?zoom:cfg.mapScale/100
  const map=mapProjection(w,h,bounds,scale,big?center:null)
  const stamp=[w,h,dpr,map.ox,map.oy,map.k].join('/')
  if(layer.image===image&&stamp===layer.stamp)return true
  for(const canvas of [layer.base,layer.ink]){
   const width=Math.round(w*dpr),height=Math.round(h*dpr)
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   canvas.getContext('2d').setTransform(dpr,0,0,dpr,0,0)
  }
  Object.assign(layer,{w,h,map,image,stamp,last:null})
  const ctx=layer.base.getContext('2d'),[l,u,r,b]=bounds
  ctx.clearRect(0,0,w,h)
  ctx.drawImage(image,...map.at([l,u]),(r-l)*map.k,(b-u)*map.k)
  return true
 }
 function paint(layer,groups,home){
  if(!paintBase(layer))return
  const cfg=settings(),big=layer===large,{map,w,h}=layer
  const people=[...groups.npcs,...groups.residents,...groups.player]
  const stamp=[residentCamera.revision,home?.remote?.id,waypoint,cfg.viewport&&camera.pos,cfg.viewport&&camera.scale,
   mapViewport.w,mapViewport.h,groups.npcs.length,groups.residents.length,groups.player.length]
  for(const a of people)stamp.push(a.id,...pos(a),a.direction)
  const key=stamp.join('|')
  if(key===layer.last)return
  layer.last=key
  const ctx=layer.ink.getContext('2d'),size=(big?1.25:.83)*cfg.markerSize/100
  ctx.clearRect(0,0,w,h)
  if(cfg.viewport){
   const [x,y]=map.at(projectCamera(camera.pos)),a=mapViewport.w*map.k/camera.scale,b=mapViewport.h*map.k/(camera.scale*.53)
   ctx.fillStyle='#fff8bd1c';ctx.strokeStyle='#ffedbece';ctx.lineWidth=1.25
   ctx.fillRect(x-a/2,y-b/2,a,b);ctx.strokeRect(x-a/2,y-b/2,a,b)
  }
  function mark(kind,p,label,angle=0){
   const [x,y]=map.world(p)
   if(x< -20||x>w+20||y< -20||y>h+20)return
   const color=cfg[colorKey(kind)],shape=paths[kind]
   ctx.save();ctx.translate(x,y);ctx.scale(size,size);ctx.rotate(angle)
   if(kind==='player'){
    ctx.beginPath();ctx.arc(0,0,11,0,tau);ctx.fillStyle='#0b1e2bde';ctx.fill()
    ctx.lineWidth=1.25;ctx.strokeStyle=color;ctx.stroke()
   }
   ctx.fillStyle=color;ctx.strokeStyle='#0a1d27';ctx.lineJoin=ctx.lineCap='round'
   const outline=kind==='harbour'||kind==='publicBuildings'
   ctx.lineWidth=outline?5:3;ctx.stroke(shape)
   if(outline){ctx.lineWidth=2.2;ctx.strokeStyle=color;ctx.stroke(shape)}
   else ctx.fill(shape)
   ctx.restore()
   if(big&&label){
    ctx.font='600 13px system-ui';ctx.textAlign='center';ctx.lineJoin='round'
    ctx.lineWidth=4;ctx.strokeStyle='#0c222c';ctx.fillStyle='#fff1c9'
    const tx=clamp(x,65,w-65),ty=y+(kind==='harbour'?28:-19)
    ctx.strokeText(label,tx,ty,150);ctx.fillText(label,tx,ty,150)
   }
  }
  if(cfg.publicBuildings){
   mark('publicBuildings',harbor,t('Quảng trường cảng','Harbour Square'))
   for(const site of mapMenu.landmarks())mark('publicBuildings',site.position,site.name)
  }
  if(cfg.harbour)mark('harbour',invert([wharfU/4,wharfV/4]),t('Thương cảng','Harbour'))
  if(home)mark('house',houseCenter(home),t('Nhà của tôi','My home'))
  if(cfg.waypoint&&waypoint)mark('waypoint',waypoint)
  for(const kind of ['residents','npcs']){
   ctx.beginPath()
   const radius=size*3.3
   for(const a of groups[kind]){
    const [x,y]=map.world(pos(a))
    if(x<0||x>w||y<0||y>h)continue
    ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,tau)
   }
   ctx.lineWidth=2;ctx.strokeStyle='#0b2733';ctx.stroke()
   ctx.fillStyle=cfg[colorKey(kind)];ctx.fill()
  }
  for(const a of groups.player)mark('player',pos(a),null,a.direction*tau/a.directionCount)
 }
 function mode(){
  if(!dock)return
  const enabled=residentCamera.canFree
  if(freeButton.hidden===enabled)freeButton.hidden=!enabled
  const text=residentCamera.free?'↩ MMORPG':'Free Camera'
  if(freeButton.textContent!==text)freeButton.textContent=text
  document.body.classList.toggle('cameraLocked',residentCamera.locked)
 }
 function status(){
  const d=mpInfo,link=d.link,ws=link?.ws?.readyState,state=$('#mpBar').dataset.state
  const down=!navigator.onLine||state==='offline'||!!link&&ws===3||!!link&&!link.online&&ws!==0
  const retry=state==='retry'||!!link?.retry
  const quality=down?'lost':!link?.online||ws!==1||d.ping==null||d.ping>=settings().warning||d.islandKey!=='live'?'warn':'good'
  if(wifi.dataset.quality!==quality)wifi.dataset.quality=quality
  wifi.classList.toggle('retry',retry)
  const fields=d.fields()
  const title=[fields.character,'Ping · '+fields.rtt,'WebSocket · '+fields.ws,
   t('Máy chủ','Server')+' · '+fields.server,t('Kết nối lại','Reconnecting')+' · '+(retry?t('Có','Yes'):t('Không','No'))].join('\n')
  if(wifi.title!==title){wifi.title=title;wifi.setAttribute('aria-label',title)}
 }
 function tick(ms){
  if(!dock)return
  if(ms>=nextStatus){nextStatus=ms+500;status();mode()}
  const cfg=settings()
  if(!rendered||ms-last<1000/cfg.hz-.5||(!cfg.enabled&&panel.hidden))return
  last=ms
  if(!bounds){
   const [l,u,r,b]=box([...shoreLine,...apron].map(mapPoint))
   bounds=[l-55,u-50,r+55,b+50]
  }
  image??=atlasTerrain(bounds,cfg.roads)
  const groups=mapMarkers(npcSystem?.control,mpInfo,cfg,ms)
  const id=cfg.house&&identity.current().record?.house_id
  const home=id&&entries.find(e=>e.remote?.id===id)
  if(cfg.enabled)paint(mini,groups,home)
  if(!panel.hidden)paint(large,groups,home)
 }
 function repaint(){last=-Infinity;tick(performance.now())}
 function close(){
  if(panel.hidden)return
  drag=null;panel.hidden=true
  previousFocus?.focus?.({preventScroll:true})
  previousFocus=null
  clearTimeout(closeTimer)
  closeTimer=setTimeout(()=>{
   if(!panel.hidden)return
   large.image=null
   large.base.width=large.ink.width=1
  },400)
 }
 function open(){
  if(!settings().expanded||!panel.hidden||$('dialog[open]')||!rendered)return
  clearTimeout(closeTimer);mapMenu.close(true);globalThis.islandHUDLayout?.closeAll()
  previousFocus=document.activeElement;panel.hidden=false
  zoom=1;center=null
  $('#atlasClose').focus({preventScroll:true});repaint()
 }
 function shift(at,dx=0,dy=0){
  const [l,u,r,b]=bounds
  center=[clamp(at[0]+dx,l,r),clamp(at[1]+dy,u,b)]
  repaint()
 }
 function bind(){
  const field=large.el
  expand.onclick=open
  freeButton.onclick=()=>residentCamera.toggle()
  wifi.onclick=()=>mpInfo.show()
  $('#atlasClose').onclick=close
  $('#atlasHome').onclick=()=>{
   const a=residentCamera.actor
   if(a){zoom=Math.max(zoom,2);shift(mapPoint(pos(a)))}
  }
  $('#atlasReset').onclick=()=>{zoom=1;center=null;repaint()}
  panel.onpointerdown=e=>{if(e.target===panel)close()}
  panel.oncontextmenu=e=>e.preventDefault()
  for(const type of ['click','dblclick','pointerdown','pointerup','pointermove','contextmenu','wheel']){
   panel.addEventListener(type,e=>{e.stopPropagation();if(type==='wheel')e.preventDefault()},{passive:false})
  }
  field.onwheel=e=>{
   const rect=field.getBoundingClientRect(),p=[e.clientX-rect.left,e.clientY-rect.top]
   const at=large.map.inverse(p)
   zoom=clamp(zoom*Math.exp(-e.deltaY*.0016),1,12)
   const k=mapProjection(large.w,large.h,bounds,zoom).k
   shift(at,(large.w/2-p[0])/k,(large.h/2-p[1])/k)
  }
  field.onpointerdown=e=>{
   if(e.button!==0)return
   field.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,at:large.map.inverse([large.w/2,large.h/2])}
  }
  field.onpointermove=e=>{
   if(drag?.id===e.pointerId)shift(drag.at,(drag.x-e.clientX)/large.map.k,(drag.y-e.clientY)/large.map.k)
  }
  field.onlostpointercapture=field.onpointercancel=field.onpointerup=()=>{drag=null}
  window.addEventListener('keydown',e=>{
   const tab=e.key==='Tab'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey
   if(panel.hidden){
    if(!tab||!settings().tab||!settings().expanded||!rendered||e.isComposing||e.defaultPrevented||
     e.target.isContentEditable||e.target.closest?.('input,textarea,select,form,[role=textbox],.languagePicker')||$('dialog[open]'))return
   }else if(!tab&&e.key!=='Escape'){e.stopImmediatePropagation();if(e.key==='Tab')e.preventDefault();return}
   e.preventDefault();e.stopImmediatePropagation()
   if(!e.repeat){if(panel.hidden)open();else close()}
  },true)
  window.addEventListener('languagechange',configure)
  window.addEventListener('resize',()=>{last=-Infinity})
 }
 function configure(){
  const cfg=settings(),bottom=cfg.position==='Bottom Right'
  for(const [key,value] of Object.entries({'--map-w':cfg.width+'px','--map-h':cfg.height+'px',
   '--map-radius':cfg.radius+'px','--map-opacity':cfg.opacity/100,'--atlas-size':cfg.size})){
   document.body.style.setProperty(key,value)
  }
  document.body.classList.toggle('atlasBottom',bottom)
  dock.classList.toggle('noMini',!cfg.enabled)
  mini.el.hidden=!cfg.enabled
  mini.el.classList.toggle('noRim',!cfg.border)
  expand.hidden=!cfg.expanded
  wifi.hidden=!cfg.connection||!shared
  for(const n of document.querySelectorAll('.atlasTitle')){
   n.textContent=islandClock.islandName||'Diary Island';n.hidden=!cfg.name
  }
  for(const n of document.querySelectorAll('.atlasNorth'))n.hidden=!cfg.compass
  $('#atlasTab').hidden=!cfg.expanded||!cfg.tab
  if(!cfg.expanded)close()
  $('#atlasHome').textContent=t('Tìm nhân vật','Find character')
  $('#atlasReset').textContent=t('Toàn đảo','Whole island')
  legend.replaceChildren()
  for(const [key,label] of Object.entries({player:t('Bạn','You'),residents:t('Online','Online'),npcs:'NPC',
   house:t('Nhà của tôi','My home'),publicBuildings:t('Công trình','Landmark'),harbour:t('Cảng','Harbour'),waypoint:'Waypoint'})){
   if(!cfg[key])continue
   const item=document.createElement('span'),dot=document.createElement('b')
   dot.textContent=({player:'▲',house:'⌂',publicBuildings:'▥',harbour:'⚓︎',waypoint:'◆'})[key]||'●'
   dot.style.color=cfg[colorKey(key)];item.append(dot,label);legend.append(item)
  }
  if(cfg.roads!==islandMap.showRoads){islandMap.showRoads=cfg.roads;image=null}
  mini.last=large.last=null
  mode();last=-Infinity;nextStatus=0
 }
 function mount(column){
  dock=column
  column.insertAdjacentHTML('beforeend','<div id="miniMap">'+layers+compass+'<strong class="atlasTitle"></strong><kbd id="atlasTab">TAB</kbd></div>'+
   '<button id="atlasExpand" aria-label="Mở bản đồ" title="World Map"><svg viewBox="0 0 24 24"><path d="M14 4H20V10M20 4L13 11M10 20H4V14M4 20L11 13"/></svg></button>'+
   '<button id="atlasWifi"><svg viewBox="0 0 24 24"><path d="M2 8Q12 0 22 8M5 12Q12 6 19 12M8 16Q12 12 16 16M12 20h.1"/></svg></button>'+
   '<button id="atlasFree" hidden></button>')
  mini=view($('#miniMap'));wifi=$('#atlasWifi');expand=$('#atlasExpand');freeButton=$('#atlasFree')
  panel=document.createElement('div');panel.id='worldAtlas';panel.hidden=true
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','World Map')
  panel.innerHTML='<section><div class="atlasHead"><strong class="atlasTitle"></strong><button id="atlasReset"></button><button id="atlasHome"></button>'+
   '<button id="atlasClose" aria-label="Đóng bản đồ">×</button></div><div class="atlasField">'+layers+compass+
   '</div><div class="atlasLegend"></div></section>'
  document.body.append(panel)
  large=view(panel.querySelector('.atlasField'));legend=panel.querySelector('.atlasLegend')
  residentCamera.changed=configure
  bind();configure()
 }
 return {mount,tick,terrainChanged,mode,configure,close}
})()
