export function createPortrait(name,toggle,focus){
 const group=document.createElement('div')
 group.id='captainTools'
 const button=document.createElement('button')
 button.id='captainControl'
 button.type='button'
 button.setAttribute('aria-label','Điều khiển '+name)
 button.setAttribute('aria-pressed','false')
 button.title=name
 const portrait=new Image()
 portrait.alt=''
 portrait.draggable=false
 portrait.src=assetUrl('assets/characters/captain-portrait.webp')
 button.append(portrait)
 button.onclick=toggle
 const find=document.createElement('button')
 find.type='button'
 find.id='findCharacter'
 find.className='glass'
 find.title='Tìm nhân vật'
 find.setAttribute('aria-label',find.title)
 find.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>'
 find.onclick=focus
 find.hidden=true
 group.append(button,find)
 document.body.append(group)
 return {
  group,
  select(active){
   pressed(button,active)
   find.hidden=!active
  }
 }
}
