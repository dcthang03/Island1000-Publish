import {OUTDOOR,RUN} from '../character.js?v=de267b99f98f0a0e'

const run='<circle cx="16" cy="4" r="1.65"/><path d="m5 10 3-4 6 2 2 4 5-1M14 8l-4 6 5 2 2 5M10 14l-4 4-4-1"/>'
const walk='<circle cx="13" cy="4" r="1.65"/><path d="m5 13 2-4 5-2 3 5 4 1M12 7l-1 7 4 3 1 4M11 14l-2 4-3 3"/>'

export function movementIcon(running){
 return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(running?run:walk)+'</svg>'
}

export function createPortrait(focus,toggleMovement){
 const group=document.createElement('div')
 group.id='captainTools'
 const button=document.createElement('button')
 button.id='captainControl'
 button.type='button'
 button.title='Tìm nhân vật'
 button.setAttribute('aria-label',button.title)
 const portrait=new Image()
 portrait.alt=''
 portrait.draggable=false
 portrait.src=assetUrl('assets/characters/captain-portrait.webp')
 button.append(portrait)
 button.onclick=focus
 const movement=document.createElement('button')
 movement.type='button'
 movement.id='captainMovement'
 movement.className='glass'
 movement.onclick=toggleMovement
 movement.hidden=true
 group.append(button,movement)
 $('header').append(group)
 let running
 return {
  group,
  sync(actor){
   const show=actor.environment===OUTDOOR
   if(movement.hidden===show)movement.hidden=!show
   const isRun=actor.preferredOutdoorMovement===RUN
   if(!show||running===isRun)return
   running=isRun
   pressed(movement,running)
   movement.title=running?'Đang chạy · Bấm để đi bộ.':'Đang đi bộ · Bấm để chạy.'
   movement.setAttribute('aria-label',movement.title)
   movement.innerHTML=movementIcon(running)
  }
 }
}
