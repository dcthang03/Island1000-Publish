function stoneOrBloom(i,x,y,w){
 if(!shoreKit.naturalWidth)return
 c.drawImage(shoreKit,i%4*256,i<4?0:256,256,256,x-y-w*.5,(x+y)*.53-w*.67,w,w)
}
function stain(x,y,rx,ry,color) {
 c.save()
 c.translate(x-y,(x+y)*.53)
 c.scale(rx,ry)
 const grad=c.createRadialGradient(0,0,.1,0,0,1)
 grad.addColorStop(0,color);grad.addColorStop(1,color.slice(0,7)+'00')
 c.fillStyle=grad
 c.fillRect(-1,-1,2,2)
 c.restore()
}
function waterHole(){
 if(!visibleAt(10,-115,350))return
 const r=wildRandom(1881)
 const ring=(k,w=0)=>poolShape.map(([x,y])=>[k*(x+94)-94+w,k*(y+112)-112+w])
 stain(-94,-112,274,150,'#245646bd')
 for(const [k,tint] of [[1.09,'#66863d'],[1.057,'#928442'],[1.038,'#d5c384'],[1.017,'#badda1'],[1,'#75b9a1']])poly(tint,...ring(k))
 const grad=c.createLinearGradient(-50,-218,35,-31)
 grad.addColorStop(0,'#174e58');grad.addColorStop(.46,'#217783');grad.addColorStop(.86,'#51a99c');grad.addColorStop(1,'#8ac4a0')
 for(let j=0;j<20;j++){
  c.globalAlpha=.15
  poly(grad,...ring(.998-j*.008,j*.2))
 }
 c.globalAlpha=1
 c.beginPath()
 for(const [x,y] of poolShape)c.lineTo(x-y,(x+y)*.53)
 c.closePath()
 c.save()
 c.clip()
 for(let i=0;i<150;i++){
  const x=-94+r()*250-125,y=-112+r()*200-100
  stain(x,y,16+r()*60,7+r()*23,i%3?'#1454532e':'#bcfff02d')
 }
 for(const [x,y] of poolShape){
  if(x+y<-217)stain(x+9,y+10,24+r()*17,14+r()*18,'#183f3957')
  for(let j=0;j<6;j++){
   disk(x-y+r()*16-8,(x+y)*.53+r()*13-6,1+r()*2.4,j%2?'#34796961':'#def7c756')
  }
 }
 for(let i=0;i<500;i++){
  c.fillStyle=i%5?'#baf8dd33':'#daffec83'
  c.fillRect(r()*390-175,r()*212-218,r()*12+1,.35+r()*.77)
 }
 c.restore()
 let j=0
 for(const [x,y] of ring(1.067)){
  if(j++%13<8){
   const w=9+21*r()
   disk(x-y,(x+y)*.53,w*.32,'#163a3558')
   stoneOrBloom(j%4,x,y,w)
  }
  if(j%8<5)planting('saltbush',x+3,y+4,.43+r()*.45)
  if(j%19<9)for(let i=0;i<13;i++){
   const u=x-y+11*r()-5,v=(x+y)*.53+r()*8-3,h=4+8*r()
   c.strokeStyle=i%2?'#6f973d':'#a9ac52';c.lineWidth=1.25
   c.beginPath();c.moveTo(u,v);c.lineTo(u+r()*3-2,v-h);c.stroke()
   if(i%4===0)disk(u,v-h,1,'#a06e38',2)
  }
  if(j%12<5)stoneOrBloom(4+j%3,x-5,y-3,13+r()*9)
 }
}
function wildFloor(){
 const r=wildRandom(61722)
 for(let i=0;i<1060;i++){
  const x=r()*3200-1600,y=r()*3100-1560,w=r()*113+47
  if(!visibleAt(x-y,(x+y)*.53,w)||marginAt(x,y,coast)<w*.45)continue
  const {forest}=habitat(x,y)
  stain(x,y,w,w*.55,forest>.57?'#225b3543':forest<.42?'#ecd7733e':'#c5d57238')
 }
 for(const [x,y,w,h] of knolls){
  if(!visibleAt(x-y,(x+y)*.53,w*2))continue
  stain(x+29,y+8,w*1.29,h*.89,'#38573593')
  stain(x-28,y+18,w*1.19,h*.85,'#ebda7d8b')
  stain(x-42,y+7,w*.94,h*.64,'#d1df83a3')
 }
 for(const {x,y,n,t} of wilderness.flowers){
  if(!visibleAt(x-y,(x+y)*.53,45))continue
  const rand=wildRandom(Math.floor(t*1e7))
  const col=t>.65?'#f5e8c6':t>.35?'#eacf53':'#d7afc2'
  for(let i=0;i<n;i++){
   const u=x-y+(rand()-.5)*39,v=(x+y)*.53+(rand()-.5)*17
   c.fillStyle='#62772ea1';c.fillRect(u,v,.92,2.6)
   c.fillStyle=col;c.fillRect(u-.5,v,1.73,1.34)
  }
  if(t<.46)stoneOrBloom(4+n%4,x,y,14+t*14)
 }
 waterHole()
 for(const [i,p] of wilderness.stones.entries())if(nearLand(p)){
  const {x,y,k}=p
  disk(x-y,(x+y)*.53,k*.81,'#273b2869')
  stoneOrBloom(i%4,x,y,k*2.53)
 }
}
