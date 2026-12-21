import {CHARACTER_TURN_RADIUS,CHARACTER_DIRECT_MOVE_RADIUS,pedestrian} from './rules.js?v=319cf9f418560d6a'
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const colors=['#fc425d69','#00000000','#14beb188','#d8ef4385','#ff8912d9','#1bbdc44f']
// Build only while inspecting. The regular game never allocates this layer.
function layer(grid){
 const img=board(1536,1536),ctx=img.getContext('2d')
 const pixels=ctx.createImageData(1536,1536)
 for(let i=0;i<grid.terrain.length;i++)if(!grid.terrain[i]){
  const o=i*4
  pixels.data[o]=230;pixels.data[o+1]=44;pixels.data[o+2]=66;pixels.data[o+3]=65
 }
 ctx.putImageData(pixels,0,0)
 const tiles=[]
 for(const t of grid.tiles)if(t){
  const c=board(32,32),p=c.getContext('2d')
  for(let k=0;k<1024;k++){
   const x=k&31,y=k>>5,i=t.indices[k]
   if(!i&&grid.safe([t.x+(x+.5)*pedestrian.cell,t.y+(y+.5)*pedestrian.cell]))continue
   p.fillStyle=colors[grid.types[i]]
   p.fillRect(x,y,1,1)
  }
  tiles.push({c,x:t.x,y:t.y})
 }
 return {grid,img,tiles}
}
export class NavigationDebug{
 constructor(control){
  if(!local)return
  this.control=control
  this.life=new AbortController()
  this.enabled=new URLSearchParams(location.search).get('navDebug')==='1'
  const panel=this.panel=document.createElement('aside')
  panel.id='navDebug'
  panel.className='glass'
  panel.innerHTML='<button type="button" title="Bật hoặc tắt lớp kiểm tra (N)">Tuyến đường · N</button>'+
   '<div><i></i>Đường <i></i>Mép cỏ <i></i>Cắt góc <i></i>Vật cản</div>'+
   '<div>Vòng 3 m / 12 m · × Điểm bấm · ◎ Đích</div>'+
   '<div>Nét đứt · Gốc &nbsp; Nét liền · Đã làm mượt</div><output></output>'
  this.dedicated=this.enabled
  const toggle=()=>{
   this.enabled=!this.enabled
   this.sync()
   invalidate()
  }
  panel.firstChild.onclick=toggle
  document.body.append(panel)
  this.sync()
  addEventListener('keydown',e=>{
   if(e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.code!=='KeyN'||!this.control.canCommand()||
      e.target.closest('input,textarea,select,[contenteditable=true]'))return
   toggle()
  },{signal:this.life.signal})
 }
 sync(){
  this.panel.hidden=!this.enabled&&!this.dedicated
  this.panel.firstChild.setAttribute('aria-pressed',String(this.enabled))
  this.panel.classList.toggle('collapsed',!this.enabled)
  if(!this.enabled)this.layer=null
 }
 point(click,route){
  if(!local)return
  this.click=click;this.route=route
  const metres=v=>v.toFixed(2).replace('.',',')+' m'
  this.panel.lastChild.textContent=route?'Bấm '+metres(route.distance)+' · Đích '+metres(route.adjusted)+' · Tuyến '+metres(route.length):'Quay tại chỗ'
 }
 reset(){
  this.click=this.route=null
  if(this.panel)this.panel.lastChild.textContent=''
 }
 paint(ctx){
  if(!this.enabled)return
  const {navigation,actor}=this.control
  if(navigation.stale())return
  const grid=navigation.grid
  if(this.layer?.grid!==grid)this.layer=layer(grid)
  const scale=camera.scale
  ctx.save()
  ctx.transform(1,.53,-1,.53,0,0)
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(this.layer.img,-384,-384,768,768)
  for(const t of this.layer.tiles){
   const [x,y]=screen([t.x+4,t.y+4])
   if(x>-9*scale&&x<mapViewport.w+9*scale&&y>-5*scale&&y<mapViewport.h+5*scale)
    ctx.drawImage(t.c,t.x,t.y,8,8)
  }
  const ring=(p,r,color)=>{
   ctx.strokeStyle=color;ctx.lineWidth=1.8/scale
   ctx.beginPath();ctx.arc(...p,r,0,2*Math.PI);ctx.stroke()
  }
  ring(actor.position,CHARACTER_TURN_RADIUS,'#fff7bb')
  ring(actor.position,CHARACTER_DIRECT_MOVE_RADIUS,'#ffffff')
  const path=(a,col,w,dash)=>{
   ctx.strokeStyle=col;ctx.lineWidth=w/scale;ctx.setLineDash(dash)
   ctx.beginPath()
   for(const p of a)ctx.lineTo(...p)
   ctx.stroke();ctx.setLineDash([])
  }
  const route=this.route
  if(route){
   path([route.origin,...route.path],'#174aff',3.8,[])
   path(route.raw,'#ffdaed',1.45,[4/scale,4/scale])
   ring(route.goal,11/scale,'#ffffff')
  }
  ctx.restore()
  if(this.click){
   const [x,y]=project(this.click)
   ctx.save();ctx.translate(x,y);ctx.scale(1/scale,1/scale)
   ctx.beginPath();ctx.moveTo(-6,-6);ctx.lineTo(6,6);ctx.moveTo(6,-6);ctx.lineTo(-6,6)
   ctx.lineWidth=5;ctx.strokeStyle='#fff';ctx.stroke()
   ctx.lineWidth=2.5;ctx.strokeStyle='#c72c5c';ctx.stroke();ctx.restore()
  }
 }
 destroy(){this.life?.abort();this.panel?.remove();this.layer=null}
}
