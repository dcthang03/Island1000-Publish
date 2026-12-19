let draft=null,token=0,autoTimer,shiftDown=false
const magnet=new Magnet()
function blueprintUI(){
 return '<section id="blueprint" class="glass card" hidden><div class="title"><small>ĐẶT NHÀ</small>'+button('cancel','Hủy · Esc','Hủy','close')+'</div>'+
 '<div class="which">'+sizeTabs()+'<strong id="stock"></strong></div><h2 id="model"></h2><div id="area"></div>'+
 '<div class="wheel">'+compass()+'</div><div class="row">'+button('snap','Bật hoặc tắt hút cạnh','Hút cạnh','pin')+
 button('suggest','Tự đề xuất hướng','Gợi ý','compass')+'</div><p id="condition" role="status"></p><button class="primary" id="accept">Xác nhận xây</button></section>'
}
function bindBlueprint(){
 bindDial(()=>draft.dir,rotateDraft,changeModel)
 $('#cancel').onclick=cancelDraft
 $('#snap').onclick=()=>{draft.snap=!draft.snap;moveDraft(draft.raw,true)}
 $('#suggest').onclick=()=>{draft.manual=false;moveDraft(draft.raw,true)}
 $('#accept').onclick=accept
}
function draftLabel(){
 if(!draft)return
 const {dir,size,pending,hits,snapped,locked,snap,manual}=draft
 syncDial(dir,size[0])
 $('#model').textContent=models[size].name
 $('#model').title=size
 $('#area').textContent=dimensions(size[0])
 pressed($('#snap'),snap&&!shiftDown)
 pressed($('#suggest'),!manual)
 $('#condition').className=pending?'pending':hits.length?'danger':'ok'
 $('#condition').textContent=pending?'Đang tìm đường…':hits.length?hits[0].reason:
   (snapped.type||'Đất hợp lệ')+' · '+num(draft.road.segments.reduce((a,s)=>a+length2D(s.path),0))+' m đường'
 $('#accept').disabled=!!(pending||hits.length)
 $('#accept').textContent=locked?'Xác nhận xây':'Chọn vị trí'
 $('#view').style.cursor=locked?'grab':'crosshair'
}
function changeModel(size){
 const d=draft
 size=modelKey(size)
 if(pendingImport&&pendingImport.code!==size)pendingImport=null
 d.size=size
 magnet.clear()
 $('#stock').textContent='0 / 16'
 textures.directions(size,d.dir,n=>{
  if(draft!==d||draft.size!==size)return
  $('#stock').textContent=n+' / 16'
  invalidate()
 }).catch(fail)
 moveDraft(d.raw,true)
}
function startDraft(size,point){
 if(visiting)leave()
 if(draft)cancelDraft()
 select(null)
 $('#library').hidden=$('#detail').hidden=true
 document.body.classList.add('placing')
 $('#blueprint').hidden=false
 const raw=point||worldAt([innerWidth*(innerWidth<781?.5:.41),innerHeight*(innerWidth<781?.35:.5)])
 draft={raw,size,dir:10,manual:false,snap:true,locked:false,id:entries.length+1}
 changeModel(size)
}
function cancelDraft(){
 clearTimeout(autoTimer);token++;pendingImport=null
 draft=null;previewTrees.clear();magnet.clear();textures.stop()
 $('#blueprint').hidden=true
 document.body.classList.remove('placing')
 view.style.cursor=''
 invalidate()
}
function rotateDraft(i){
 draft.dir=i;draft.manual=true;magnet.clear()
 moveDraft(draft.raw,true)
}
function planAt(d){
 const tentative=proposal(d.size,d.raw,d.dir,d.id)
 const snapped=magnet.apply(tentative,state,d.snap&&!shiftDown)
 const e=proposal(d.size,snapped.center,d.dir,d.id)
 Object.assign(d,e,{snapped,road:null,hits:conflicts(e.parcel,state.index),pending:true})
 previewTrees=treesIn(d)
 draftLabel();invalidate()
}
function moveDraft(raw,instant=false){
 const d=draft
 if(!d)return
 clearTimeout(autoTimer)
 const current=++token
 d.raw=raw
 planAt(d)
 const finish=()=>{
  if(token!==current)return
  if(!d.manual){
   const best=recommend(d.size,d.raw,state,d.id)
   if(best.road&&d.dir!==best.parcel.directionIndex){
    d.dir=best.parcel.directionIndex;magnet.clear();planAt(d)
   }
  }
  const ev=evaluate({parcel:d.parcel,residence:d.residence},state)
  Object.assign(d,ev,{pending:false})
  previewTrees=treesIn(d)
  draftLabel();invalidate()
 }
 if(instant)finish()
 else autoTimer=setTimeout(finish,125)
}
function pin(raw){
 draft.locked=true
 moveDraft(raw,true)
}
function accept(){
 if(!draft||draft.pending||draft.hits.length)return
 if(!draft.locked){pin(draft.raw);return}
 let e
 try{e=confirmSite(draft,state)}catch(error){notice(error.message);return}
 commitImport(e)
 soundStart()
 cancelDraft()
 entries.push(e)
 state=contextFor(entries)
 save();update()
 workPanel(e)
}
function paintDraft(ctx,e,k){
 const p=e.parcel,m=viewOf(e),y=e.residence.yard
 const ok=!e.hits.length
 if(e.road)for(const seg of e.road.segments){
  if(seg.kind==='private')continue
  ctx.save();ctx.transform(1,.53,-1,.53,0,0)
  ctx.beginPath();for(const [i,pt] of seg.path.entries())ctx[i?'lineTo':'moveTo'](...pt)
  ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=seg.width
  ctx.strokeStyle='#f1ce91a9';ctx.stroke()
  ctx.lineWidth=1.75/k;ctx.strokeStyle='#fff9d0';ctx.setLineDash([6/k,4/k]);ctx.stroke();ctx.restore()
 }
 paint(ctx,p.polygon,ok?'#58ebc32c':'#ffd1940b')
 for(const hit of e.hits){
  if(!hit.polygon&&!hit.outside){
   const at=p.accessPoint
   ctx.beginPath();ctx.arc(...project(at),8/k,0,tau)
   ctx.fillStyle='#ac3329';ctx.fill()
   ctx.fillStyle='white';ctx.font='bold '+12/k+'px "Be Vietnam Pro"';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.fillText('!',...project(at))
   continue
  }
  ctx.save();ctx.beginPath();contour(ctx,p.polygon);ctx.clip()
  if(hit.outside){
   ctx.beginPath();contour(ctx,p.polygon);contour(ctx,hit.outside);ctx.clip('evenodd')
  }else{
   const clip=intersectPolygon(hit.polygon,p.polygon)
   if(!clip.length){ctx.restore();continue}
   ctx.beginPath();contour(ctx,clip);ctx.clip()
  }
  paint(ctx,p.polygon,'#ed57456e')
  const [u,v]=project(p.center)
  for(let j=-66;j<68;j+=7/k){
   ctx.beginPath();ctx.moveTo(u+j-32,v+32);ctx.lineTo(u+j+32,v-32)
   ctx.strokeStyle='#ffcfb8bc';ctx.lineWidth=1.4/k;ctx.stroke()
  }
  ctx.restore()
 }
 ctx.save();ctx.globalAlpha=.7;gardenLayer(ctx,e,false);ctx.restore()
 const pic=textures.ready(m.sprite)
 paintHouse(ctx,e,pic,plantList(e),null,.7,true)
 plotLines(ctx,e,k,ok,true)
 if(e.snapped.guide){
  ctx.save();ctx.shadowColor='#fff1a1';ctx.shadowBlur=14
  for(const edge of e.snapped.guides||[e.snapped.guide]){
   streetPath(ctx,edge,4/k,'#ffdf82')
   for(const pt of edge){ctx.beginPath();ctx.arc(...project(pt),4/k,0,tau);ctx.fillStyle='#fff9cc';ctx.fill()}
  }
  ctx.restore()
 }
}
function measurements(ctx,e){
 const p=e.parcel,v=p.polygon,center=screen(p.center)
 function tag(x,y,text){
  ctx.save();ctx.font='bold 11px "Be Vietnam Pro", sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle'
  const w=ctx.measureText(text).width+15
  ctx.fillStyle='#103f47e8';ctx.beginPath();ctx.roundRect(x-w/2,y-10,w,20,8);ctx.fill()
  ctx.fillStyle='#fff9db';ctx.fillText(text,x,y);ctx.restore()
 }
 for(const i of [0,1]){
  let q=screen(mid(v[i],v[i+1]))
  if(q[1]>center[1])q=screen(mid(v[i+2],v[(i+3)%4]))
  const [x,y]=plus(q,unit(minus(q,center)),19)
  tag(x,y,num(i?p.depth:p.width)+' m')
 }
 tag(center[0],Math.max(...v.map(pt=>screen(pt)[1]))+22,winds[p.directionIndex]+' · '+num(p.width*p.depth)+' m²')
}
