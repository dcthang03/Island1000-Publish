const workAge=e=>(Date.now()-e.residence.startedAt)/1000
function workPanel(e){
 $('#work').hidden=false
 $('#work').dataset.id=e.parcel.parcelId
}
function progressWork(){
 let done=false,open=false
 for(const e of entries)if(e.residence.constructionStatus==='building'){
  const t=workAge(e)
  if(t>=15){
   e.residence.constructionStatus='completed'
   done=true
   continue
  }
  open=true
  $('#work').hidden=false
  $('#progress').value=clamp(t/15)
  $('#work span').textContent=(t<3?'Dọn mặt bằng':t<7?'Mở đường và làm móng':t<13?'Dựng nhà':'Hoàn thiện vườn')+' · '+Math.ceil(15-t)+' s'
 }
 islandAudio.work(open,done)
 if(done){save();update();syncBubbles();notice('Đã xây xong nhà')}
 if(!open)$('#work').hidden=true
}
function drawPathPart(ctx,points,width,fraction){
 let remaining=length2D(points)*fraction
 ctx.save();ctx.transform(1,.53,-1,.53,0,0)
 ctx.beginPath();ctx.moveTo(...points[0])
 for(const [a,b] of links(points)){
  ctx.lineTo(...mix(a,b,clamp(remaining/dist(a,b))))
  remaining-=dist(a,b)
  if(remaining<=0)break
 }
 ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=width;ctx.strokeStyle='#debb88';ctx.stroke();ctx.restore()
}
function paintWork(ctx,e,k){
 const t=workAge(e),m=viewOf(e),pos=houseCenter(e),pic=textures.ready(m.sprite)
 ctx.save()
 if(t<3){
  paintHouse(ctx,e,pic,[],null,.56,true)
  plotLines(ctx,e,k)
 }else{
  for(const seg of e.road.segments)drawPathPart(ctx,seg.path.slice().reverse(),seg.width,clamp((t-3)/4))
  for(const q of m.footprint)paint(ctx,movePoly(q,pos),'#b89974','#f5d9ac',.29)
  if(t>=7){
   if(t>=13){
    ctx.save();ctx.globalAlpha=clamp((t-13)*.85)
    gardenLayer(ctx,e);ctx.restore()
   }
   paintHouse(ctx,e,pic,t>=13?plantList(e):[],null,clamp((t-7)/6))
   if(t<13)for(const q of m.footprint){
    const h=clamp((t-7)/5)*m.height*.69+.6
    for(const [a,b] of links(scatter(movePoly(q.concat([q[0]]),pos),2.8))){
     streetPath(ctx,[a,[...a,h],[...b,h],a],.1,'#794727')
     streetPath(ctx,[[...a,h*.56],[...b,h*.56]],.22,'#ddb07a')
    }
   }
  }
 }
 if(t<13){
  const r=randGen(91)
  for(let j=0;j<54;j++){
   const a=r()*tau,age=(r()+t*.72)%1
   const p=project(plus(pos,[Math.cos(a),Math.sin(a)],(4+r()*3+age)*e.parcel.width/22))
   ctx.beginPath();ctx.arc(p[0],p[1]-age*3,.31+age*1.4,0,tau)
   ctx.fillStyle='rgba(227,203,164,'+(.27*(1-age))+')';ctx.fill()
  }
 }
 ctx.restore()
}
