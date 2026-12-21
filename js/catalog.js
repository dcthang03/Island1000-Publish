const ctx=view.getContext('2d')
const query=new URLSearchParams(location.search)
const inspection={size:'S01',dir:query.has('direction')?step(Math.trunc(Number(query.get('direction'))||0)):10,yard:true,plot:false,anchor:false,hd:false}
let cycle=null,revision=0,shown=0,current
$('#tools').innerHTML='<div class="title"><small>KIẾN TRÚC</small><span id="counter"></span></div><h1>Thư viện nhà</h1>'+
 '<input type="search" placeholder="Tìm tên hoặc mã mẫu" aria-label="Tìm nhà" id="find">'+
 '<div id="filter">'+['','S','M','L'].map(a=>'<button data-filter="'+a+'">'+(a||'Tất cả')+'</button>').join('')+'</div><div id="shelf"></div>'
$('#compass').innerHTML=compass()+button('play','Xoay tự động','Xoay tự động')
$('#variants').innerHTML=button('yard','Sân vườn','Sân vườn','sprout')+button('plot','Ranh đất','Ranh đất','ruler')+button('anchor','Tâm xoay','Tâm xoay','pin')+button('hd','Độ phân giải cao','HD','eye')
let filter=''
function normalized(s){return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d')}
function showList(){
 const term=normalized($('#find').value.trim())
 const rows=Object.values(models).filter(o=>(!filter||filter===o.size)&&normalized(o.name+' '+o.modelId+' '+o.legacyId).includes(term))
 $('#counter').textContent=rows.length+' / '+Object.keys(models).length
 $('#shelf').innerHTML=rows.map(o=>'<button data-home="'+o.modelId+'"><img loading="lazy" alt="" src="'+assetUrl(o.thumb)+'"><span>'+o.name+'<small>'+o.modelId+' · '+num(sizes[o.size][0]*sizes[o.size][1])+' m²</small></span></button>').join('')||'<p>Không tìm thấy mẫu nhà.</p>'
 for(const b of $$('[data-home]')){
  pressed(b,b.dataset.home===inspection.size)
  b.onclick=()=>{play(false);chooseSize(b.dataset.home)}
 }
 for(const b of $$('[data-filter]'))pressed(b,b.dataset.filter===filter)
}
$('#find').oninput=showList
for(const b of $$('[data-filter]'))b.onclick=()=>{filter=b.dataset.filter;showList()}
// Cross-origin href alone may open a tab instead of downloading the original.
for(const id of ['#source','#nightFile'])$(id).addEventListener('click',async event=>{
 const a=event.currentTarget
 if(!a.hasAttribute('href')||a.origin!=='https://assets.rivebase.com'||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
 event.preventDefault()
 const href=a.href
 try{
  const r=await fetch(href,{credentials:'omit',signal:AbortSignal.timeout(15000)})
  if(!r.ok||!/^image\/webp/i.test(r.headers.get('Content-Type')||''))throw Error()
  const download=document.createElement('a')
  download.href=URL.createObjectURL(await r.blob())
  download.download=new URL(href).pathname.split('/').pop()
  document.body.append(download);download.click();download.remove()
  setTimeout(()=>URL.revokeObjectURL(download.href),60000)
 }catch{notice('Chưa tải được ảnh. Vui lòng thử lại.')}
})
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('#source').getAttribute('href'));notice('Đã sao chép đường dẫn ảnh')}
 catch{notice($('#source').getAttribute('href'))}
}
async function metadata(e,token){
 const m=viewOf(e),i=inspection.dir,hd=inspection.hd
 $('#title').textContent=m.name
 $('#code').textContent=m.modelId+'   /   '+winds[i]+'   /   '+angleText(i)
 $('#lot').textContent=dimensions(m.size)
 const shownArt=textures.ready(hd?m.hd:m.sprite)
 $('#source').href=shownArt.currentSrc||shownArt.src
 const full=hd&&shownArt.naturalWidth===m.frame[0]
 $('#source').textContent=(full?'HD':hd?'Map (dự phòng)':'Map')+' · '+shownArt.naturalWidth+' × '+shownArt.naturalHeight
 $('#json').removeAttribute('href');$('#nightFile').removeAttribute('href')
 $('#place').href='index.html?mode=local&build='+m.modelId+'&direction='+i
 $('#origin').textContent=inspection.anchor?'Tâm lô xanh · Neo cam '+m.anchor.x.toFixed(3)+' / '+m.anchor.y.toFixed(3):'Kéo ngang hoặc nhấn Q / E'
 const [json,night]=await Promise.all([resolveAsset('data/views/'+m.modelId+'_'+String(i).padStart(2,'0')+'.json'),islandArt.link(hd?m.night:m.nightMap)])
 if(token===revision){$('#json').href=json;$('#nightFile').href=night}
}
function inspectFrame(e,img,light){
 const p=e.parcel,m=viewOf(e)
 const w=view.clientWidth,h=view.clientHeight,phone=w<=780
 view.width=Math.round(w*pixelScale);view.height=Math.round(h*pixelScale)
 const wide=inspection.plot||inspection.yard||inspection.anchor
 const span=wide?2*Math.SQRT1_2*Math.hypot(p.width,p.depth)+7:m.frame[0]/48+5
 const depth=wide?span*.53+8:m.frame[1]/48+6
 const top=0,base=0
 const scale=Math.min((w-18)/span,Math.max(h-top-base,100)/depth)
 ctx.setTransform(pixelScale*scale,0,0,pixelScale*scale,pixelScale*w/2,pixelScale*((h+top-base)/2+(wide?1:m.height*.26)*scale))
 if(inspection.yard){
  ctx.save();ctx.beginPath();contour(ctx,p.polygon);ctx.clip()
  // Crop the meadow on the existing island. Only its boundary rotates.
  ctx.drawImage(textures.ready(land),-700-165,-412.5-48,1400,775)
  ctx.restore()
  gardenLayer(ctx,e)
 }else cast(ctx,m,houseCenter(e))
 if(inspection.plot)paint(ctx,p.polygon,null,time==='moon'?'#f7c777':'#b69255',1.6/scale)
 paintHouse(ctx,e,img,inspection.yard?plantList(e):[])
 if(time==='moon'){
  ctx.save();ctx.globalCompositeOperation='source-atop';ctx.fillStyle='#11264fb0';ctx.fillRect(-80,-80,160,160);ctx.restore()
  if(light)sprite2d(ctx,buildSprite(m,light),houseCenter(e))
  sprite2d(ctx,extras.glow,localToWorld(p,e.residence.yard.steps),.85)
 }
 if(inspection.anchor){
  const n=houseCenter(e)
  const mark=(pos,color,r)=>{
   const [x,y]=project(pos);ctx.beginPath()
   ctx.arc(x,y,r/scale,0,tau);ctx.fillStyle=color;ctx.fill()
   ctx.strokeStyle='#fffcee';ctx.lineWidth=1.8/scale;ctx.stroke()
  }
  streetPath(ctx,[p.center,n],1.5/scale,'#fffce3')
  mark(p.center,'#19aeb2',7);mark(n,'#de7653',5)
  plotLines(ctx,e,scale,false,false,true)
  for(const q of m.footprint)paint(ctx,movePoly(q,n),null,'#8dffec',1.4/scale)
 }
}

async function display(){
 const token=++revision,{size,dir,hd,yard}=inspection
 const e=proposal(size,[0,0],dir,1),m=viewOf(e)
 syncDial(dir,size[0])
 for(const b of $$('#variants button'))pressed(b,inspection[b.id])
 const urls=[hd?m.hd:m.sprite]
 if(time==='moon')urls.push(hd?m.night:m.nightMap)
 if(yard)urls.push(land,atlas,shore)
 const loaded=await textures.reserve('inspection',urls)
 if(token!==revision)return
 inspectFrame(e,loaded[0],time==='moon'?loaded[1]:null)
 current=e;shown=token
 metadata(e,token)
 stageReady()
}
function refresh(){return display().catch(fail)}
function chooseSize(s){
 inspection.size=s
 for(const b of $$('[data-home]'))pressed(b,b.dataset.home===s)
 textures.directions(s,inspection.dir,()=>{}).catch(fail)
 refresh()
}
function turn(i){inspection.dir=step(i);refresh()}
function play(on){
 clearInterval(cycle);cycle=null
 if(on)cycle=setInterval(()=>{if(revision===shown&&!document.hidden)turn(inspection.dir+1)},640)
 const b=$('#play')
 b.innerHTML=icon(on?'pause':'play')+(on?'Tạm dừng':'Xoay tự động')
 b.title=b.textContent;b.setAttribute('aria-label',b.title)
}
$('#play').onclick=()=>play(!cycle)
bindDial(()=>inspection.dir,i=>{play(false);turn(i)},chooseSize)
for(const b of $$('#variants button'))b.onclick=()=>{inspection[b.id]=!inspection[b.id];refresh()}
for(const b of $$('#time button'))b.onclick=()=>{time=b.id;timeDisplay();refresh()}
let origin
view.onpointerdown=e=>{play(false);view.setPointerCapture(e.pointerId);origin=e.clientX}
view.onpointermove=e=>{
 if(origin==null)return
 const d=clamp(innerWidth/26,16,48),n=Math.trunc((e.clientX-origin)/d)
 if(n){turn(inspection.dir+n);origin+=n*d}
}
view.onpointerup=view.onpointercancel=()=>{origin=null}
window.addEventListener('keydown',e=>{
 if(e.target.matches('input'))return
 if(e.code==='KeyQ'||e.code==='KeyE'){play(false);turn(inspection.dir+(e.code==='KeyE'?1:-1))}
})
window.addEventListener('resize',refresh)
showList()
chooseSize(Object.hasOwn(models,query.get('model'))?query.get('model'):'S01')
