import {movementIcon} from './portrait.js?v=ced259840ccd1661'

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
function trail(ctx,from,path,index,color){
 const {scale,ox,oy,w,h}=panels()[0]
 const point=p=>{const [x,y]=project(p);return [x*scale,y*scale]}
 const goal=point(path.at(-1))
 const size=clamp(3+scale*.16,3.5,5.5),spacing=size*4
 let ahead=goal,offset=spacing
 ctx.beginPath()
 // Measure backwards from the destination, carrying the remainder across
 // bends. Advancing the player only removes marks from the near end.
 for(let i=path.length-1;i>=index;i--){
  const start=point(i===index?from:path[i-1])
  const dx=ahead[0]-start[0],dy=ahead[1]-start[1],length=Math.hypot(dx,dy)
  if(!length)continue
  // Leave room for one small chevron on short, foreshortened approaches.
  const short=i===index&&i===path.length-1&&length<=spacing+12
  if(short)offset=Math.min(spacing,Math.max(9,length-12))
  const k=(short?Math.min(size,length*.15):size)/Math.hypot(dx,dy/.53),u=dx*k,v=dy*k/.53
  for(;offset<length;offset+=spacing){
   if(i===index&&length-offset<(short?4:12))continue
   const x=ahead[0]-dx*offset/length,y=ahead[1]-dy*offset/length
   if(x+ox< -10||x+ox>w+10||y+oy< -10||y+oy>h+10)continue
   // Orient in the uncompressed ground plane, then foreshorten vertically.
   ctx.moveTo(x-u*.7-v,y+(-v*.7+u)*.53)
   ctx.lineTo(x+u*.85,y+v*.85*.53)
   ctx.lineTo(x-u*.7+v,y+(-v*.7-u)*.53)
  }
  offset-=length
  ahead=start
 }
 outline(ctx,color,2.6)
 ctx.beginPath()
 ctx.ellipse(...goal,11,11*.53,0,0,tau)
 outline(ctx,color,2.3)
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
 const obstacles=$$('header .glass,#captainTools,#tools>.bar,#releaseNotice')
  .map(el=>el.getBoundingClientRect()).filter(rect=>rect.width)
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

export function createMoveMenu(confirm,cancel){
 const group=document.createElement('div')
 group.id='moveMenu'
 group.className='glass'
 group.hidden=true
 group.setAttribute('role','group')
 group.setAttribute('aria-label','Di chuyển')
 group.innerHTML='<button type="button" id="moveConfirm" class="primary"><span></span>Đi đến</button>'+
  '<button type="button" id="moveCancel" aria-label="Hủy" title="Hủy">'+icon('close')+'</button>'
 const go=group.firstElementChild
 go.onclick=confirm
 group.lastElementChild.onclick=cancel
 $('#tools').append(group)
 let gait,last
 return {
  group,
  hide(){if(!group.hidden)group.hidden=true;last=null},
  place(goal,running,loading){
   const [x,y]=screen(goal),{w,h}=mapViewport
   if(x<0||x>w||y<0||y>h)return this.hide()
   if(running!==gait){
    go.firstElementChild.innerHTML=movementIcon(running)
    gait=running
   }
   if(go.disabled!==loading)go.disabled=loading
   if(last&&last.x===x&&last.y===y&&last.w===w&&last.h===h)return
   last={x,y,w,h}
   group.hidden=false
   const [left,top]=positionMenu(group,last)
   group.style.transform='translate3d('+left+'px,'+top+'px,0)'
  }
 }
}
