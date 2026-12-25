const run='<circle cx="16" cy="4" r="1.65"/><path d="m5 10 3-4 6 2 2 4 5-1M14 8l-4 6 5 2 2 5M10 14l-4 4-4-1"/>'
export const runIcon='<svg viewBox="0 0 24 24" aria-hidden="true">'+run+'</svg>'

export const appearances=[
 {id:'NPC_001',name:'Captain Arthur Whitmore',portrait:'assets/characters/captain-portrait.webp'},
 ...['RES_F001','RES_M001'].map((id,i)=>({
  id,name:i?'Cư dân nam':'Cư dân nữ',
  portrait:'assets/characters/'+id+'/'+id+'-portrait.webp',
  atlas:'assets/characters/'+id+'/atlas'
 }))
]

export const switchIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9a9.5 9.5 0 0 1 16-3l2 2m0-5v5h-5M21 15a9.5 9.5 0 0 1-16 3l-2-2m0 5v-5h5"/><circle cx="12" cy="10" r="2.35"/><path d="M8 16a4.5 4.5 0 0 1 8 0"/></svg>'
export function createPortrait(focus,choose,saveDefault,initial){
 const choices=saveDefault||!choose?appearances:appearances.slice(1)
 const lifetime=new AbortController()
 const {signal}=lifetime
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
 portrait.src=assetUrl((choices.find(o=>o.id===initial)||choices[0]).portrait)
 button.append(portrait)
 button.onclick=focus
 if(!choose){
  group.append(button)
  $('header').append(group)
  for(const type of ['pointerdown','pointerup','click','wheel','dblclick','contextmenu'])
   group.addEventListener(type,e=>e.stopPropagation(),{signal})
  return {group,portrait,destroy(){lifetime.abort();group.remove()},sync(actor){
   portrait.alt=actor.displayName
   portrait.hidden=!!actor.assetId&&!choices.some(o=>o.id===actor.assetId)&&!actor.carPack?.avatar
   if(actor.carPack?.avatar){if(portrait.src!==actor.carPack.avatar)portrait.src=actor.carPack.avatar;initial=null;return}
   const option=choices.find(o=>o.id===actor.appearanceId)
   if(option&&initial!==option.id){initial=option.id;portrait.src=assetUrl(option.portrait)}
  }}
 }
 const change=document.createElement('button')
 change.type='button'
 change.id='characterSwitch'
 change.className='glass'
 change.title='Đổi nhân vật'
 change.setAttribute('aria-label',change.title)
 change.setAttribute('aria-expanded','false')
 change.setAttribute('aria-controls','characterChoices')
 change.innerHTML=switchIcon
 const panel=document.createElement('div')
 panel.id='characterChoices'
 panel.className='glass'
 panel.hidden=true
 panel.setAttribute('role','group')
 panel.setAttribute('aria-label',change.title)
 const heading=document.createElement('div')
 heading.textContent=change.title
 const status=document.createElement('small')
 status.setAttribute('role','status')
 const rows=new Map()
 let current=initial||choices[0].id
 const save=document.createElement('button')
 save.id='characterSave'
 save.type='button'
 save.onclick=()=>{if(!save.disabled)saveDefault()}
 let saved=null,loading=false,phase='reading'
 function paint(){
  for(const [key,row] of rows){
   row.toggleAttribute('data-default',key===saved)
   const label=appearances.find(a=>a.id===key).name
   row.setAttribute('aria-label',label+(key===saved?', mặc định':''))
   row.disabled=phase==='saving'||(!saveDefault&&loading)
  }
  save.disabled=loading||phase==='reading'||phase==='saving'||current===saved
  save.textContent=phase==='reading'?'Đang đọc lựa chọn…':phase==='saving'?'Đang lưu…':
   current===saved?'Đã đặt làm mặc định':'Đặt làm mặc định'
 }
 function preference(next,value){
  phase=next
  if(next==='ready')saved=value
  if(next==='uncertain')saved=null
  paint()
  if(!loading)status.textContent=next==='offline'?'Chưa đọc được lựa chọn. Bạn vẫn có thể đổi nhân vật.':
   next==='uncertain'?'Chưa xác nhận được. Bấm lưu để thử lại.':''
 }
 const slot=globalThis.islandHUDLayout?.register({panel,anchor:group,container:group,
  maxWidth:272,maxHeight:416,minHeight:174,offset:120,dismiss:close,signal})
 function close(){
  slot?.release()
  panel.hidden=true
  change.setAttribute('aria-expanded','false')
 }
 function open(){
  if(!rows.size){
   panel.append(heading)
   for(const option of choices){
    const row=document.createElement('button'),img=new Image(),label=document.createElement('span')
    row.type='button'
    row.dataset.id=option.id
    row.setAttribute('aria-pressed',String(current===option.id))
    img.alt=''
    img.draggable=false
    img.src=assetUrl(option.portrait)
    label.textContent=option.name
    row.append(img,label)
    row.onclick=()=>{
     if(img.complete&&!img.naturalWidth)img.src=assetUrl(option.portrait)
     choose(option,img)
    }
    rows.set(option.id,row)
    panel.append(row)
   }
   if(saveDefault)panel.append(save)
   panel.append(status)
   paint()
  }
  if(slot&&!slot.open())return
  panel.hidden=false
  change.setAttribute('aria-expanded','true')
 }
 change.onclick=()=>panel.hidden?open():close()
 document.addEventListener('pointerdown',e=>{if(!group.contains(e.target))close()},{signal,capture:true})
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.hidden){
   e.stopPropagation()
   close()
   change.focus({preventScroll:true})
  }
 },{capture:true,signal})
 for(const type of ['pointerdown','pointerup','click','wheel','dblclick','contextmenu'])
  group.addEventListener(type,event=>event.stopPropagation(),{signal})
 group.append(button,change,panel)
 $('header').append(group)
 return {
  group,
  close,
  preference,
  busy(id){
   loading=!!id
   paint()
   for(const [key,row] of rows)row.toggleAttribute('data-loading',key===id)
   status.textContent=id?(saveDefault?'Đang tải nhân vật…':'Đang đổi ngoại hình…'):''
  },
  error(){
   this.busy(null)
   status.textContent='Chưa tải được. Chọn lại để thử.'
  },
  destroy(){lifetime.abort();group.remove()},
  sync(actor){
   if(current!==actor.appearanceId){
    current=actor.appearanceId
    paint()
    portrait.src=assetUrl(appearances.find(o=>o.id===current).portrait)
    for(const [key,row] of rows)row.setAttribute('aria-pressed',String(key===current))
   }
  }
 }
}
