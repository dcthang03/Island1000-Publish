import {runIcon} from './portrait.js?v=b6a7c599f5c02315'

const cream='#ffe6a1',ivory='#fffdf1'
function outline(ctx,color,weight){
 ctx.lineWidth=weight+2
 ctx.strokeStyle='#372818aa'
 ctx.stroke()
 ctx.lineWidth=weight
 ctx.strokeStyle=color
 ctx.stroke()
}

// The guide already carries the map transform. Work in CSS pixels relative
// to that origin so the marks remain small and legible at every zoom level.
export function trail(ctx,from,path,index,color,remote=false,draft=false,hot=false){
 const {scale,ox,oy,w,h}=panels()[0]
 const point=p=>{const [x,y]=project(p);return [x*scale,y*scale]}
 const goal=point(path.at(-1))
 const [fx,fy]=point(from)
 const size=clamp(3+scale*.16,3.5,5.5),spacing=size*(draft?7:4)
 if(draft){
  ctx.beginPath()
  ctx.moveTo(fx,fy)
  for(let i=index;i<path.length;i++)ctx.lineTo(...point(path[i]))
  ctx.setLineDash([4,8])
  outline(ctx,color,1.15)
  ctx.setLineDash([])
 }
 let ahead=goal,offset=spacing
 ctx.beginPath()
 // Measure backwards from the destination, carrying the remainder across
 // bends. Advancing the player only removes marks from the near end.
 for(let i=path.length-1;i>=index;i--){
  const start=point(i===index?from:path[i-1])
  const dx=ahead[0]-start[0],dy=ahead[1]-start[1],length=Math.hypot(dx,dy)
  if(!length)continue
  // Leave room for one small chevron on short, foreshortened approaches.
  if(length<1e-8){ahead=start;continue}
  const short=i===index&&i===path.length-1&&length<=spacing+12
  if(short)offset=Math.min(spacing,Math.max(9,length-12))
  const k=(short?Math.min(size,length*.15):size)/Math.hypot(dx,dy/.53),u=dx*k,v=dy*k/.53
  for(;offset<length;offset+=spacing){
   if(i===index&&length-offset<(short?4:12))continue
   const x=ahead[0]-dx*offset/length,y=ahead[1]-dy*offset/length
   if(x+ox< -10||x+ox>w+10||y+oy< -10||y+oy>h+10)continue
   // Orient in the uncompressed ground plane, then foreshorten vertically.
   if(Math.hypot(x-fx,y-fy)<Math.max(12,scale*.95))continue
   ctx.moveTo(x-u*.7-v,y+(-v*.7+u)*.53)
   ctx.lineTo(x+u*.85,y+v*.85*.53)
   ctx.lineTo(x-u*.7+v,y+(-v*.7-u)*.53)
  }
  offset-=length
  ahead=start
 }
 outline(ctx,color,remote?(hot?2.3:draft?1.65:2.05):2.6)
 ctx.beginPath()
 ctx.ellipse(...goal,11,11*.53,0,0,tau)
 outline(ctx,color,remote&&!hot?1.7:2.3)
 if(draft)return
 ctx.fillStyle=color
 ctx.beginPath()
 ctx.ellipse(...goal,3,3*.53,0,0,tau)
 ctx.fill()
}

export function paintRoutes(ctx,from,player,pending){
 if(!player.target&&!pending)return
 ctx.save()
 ctx.scale(1/camera.scale,1/camera.scale)
 ctx.lineJoin=ctx.lineCap='round'
 if(player.target){
  ctx.globalAlpha=pending?.path ? .34 : .82
  trail(ctx,from,player.path,player.index,ivory)
 }
 ctx.globalAlpha=1
 if(pending?.path)trail(ctx,from,pending.path,0,cream)
 else if(pending){
  const [x,y]=project(pending.goal)
  ctx.translate(x*camera.scale,y*camera.scale)
  ctx.beginPath()
  ctx.moveTo(-6,-6);ctx.lineTo(6,6)
  ctx.moveTo(-6,6);ctx.lineTo(6,-6)
  outline(ctx,'#ff9385',3)
 }
 ctx.restore()
}

// Try the two rows adjacent to the pin before moving past a toolbar.
// Keep a gap even at the edges: repeating a ground tap must not confirm.
function positionMenu(group,{x,y,w,h}){
 const width=group.offsetWidth,height=group.offsetHeight,margin=6
 const style=getComputedStyle(group)
 const inset=side=>margin+(parseFloat(style.getPropertyValue('--safe-'+side))||0)
 const l=inset('left'),r=w-width-inset('right'),t=inset('top'),b=h-height-inset('bottom')
 const left=clamp(x-width/2,l,r),above=y-height-16,below=y+16
 const obstacles=$$('header .glass,#hudTop,#mapZoom,.languagePicker,#mpBar,#clouds,#archive,#mpDebug,#captainTools,#spiritVessel,#walletInfo:not([inert]),#tools>.bar,#releaseNotice')
  .map(el=>el.getBoundingClientRect()).filter(rect=>rect.width)
 for(const item of npcSystem.order){
  const {ox,oy,scale}=panels()[0]
  obstacles.push({left:ox+item.x*scale,right:ox+(item.x+item.w)*scale,
   top:oy+item.y*scale-24,bottom:oy+(item.y+item.h)*scale})
 }
 for(const item of renderer.slots[0].houses){
  const rect=houseBounds(item.house)
  if(rect&&rect.left<x+width+20&&rect.right>x-width-20&&rect.top<y+height+32&&rect.bottom>y-height-32)
   obstacles.push(rect)
 }
 const columns=[left,...obstacles.flatMap(rect=>[rect.right+margin,rect.left-width-margin])]
  .filter(u=>u===left||u>=l&&u<=r&&u<=x+margin&&u+width>=x-margin)
  .sort((a,b)=>Math.abs(a-left)-Math.abs(b-left))
 const otherRows=obstacles.flatMap(rect=>[rect.bottom+margin,rect.top-height-margin])
  .filter(v=>v<=above||v>=below).sort((a,b)=>Math.abs(a+height/2-y)-Math.abs(b+height/2-y))
 for(const v of [above,below,...otherRows]){
  if(v<t||v>b)continue
  const u=columns.find(u=>!obstacles.some(rect=>u<rect.right+margin&&u+width>rect.left-margin&&
    v<rect.bottom+margin&&v+height>rect.top-margin))
  if(u!==undefined)return [u,v]
 }
 return [left,clamp(above<t?below:above,t,b)]
}

export function createMoveMenu(confirm){
 const group=document.createElement('div')
 group.id='moveMenu'
 group.className='glass'
 group.hidden=true
 group.innerHTML='<button type="button" id="moveConfirm" class="primary"><span>'+runIcon+'</span>CHẠY ĐẾN</button>'
 const go=group.firstElementChild
 go.onclick=confirm
 for(const type of ['pointerdown','pointerup','click','wheel','dblclick'])
  group.addEventListener(type,e=>e.stopPropagation())
 $('#tools').append(group)
 let last
 return {
  group,
  hide(){if(!group.hidden)group.hidden=true;last=null},
  place(goal,loading){
   const [x,y]=screen(goal),{w,h}=mapViewport
   if(x<0||x>w||y<0||y>h)return this.hide()
   if(go.disabled!==loading)go.disabled=loading
   if(last&&last.x===x&&last.y===y&&last.w===w&&last.h===h)return
   group.hidden=false
   last={x,y,w,h}
   const [left,top]=positionMenu(group,last)
   group.style.transform='translate3d('+left+'px,'+top+'px,0)'
  }
 }
}
