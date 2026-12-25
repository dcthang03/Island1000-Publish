import {tokenMode,formatTokens} from './token-format.js?v=d0f3e25444b0fc28'
import {mountVessel,worldTexture} from './vessel.js?v=d95fbbee470df049'
import {watchSpirit} from './ai-live.js?v=bd5c4bb97ca05453'
import {refillPanel} from './refill.js?v=58426a1753dc1364'

const defaults={"personalWidth":42,"personalHeight":140,"personalX":0,"personalY":0,"publicWidth":42,"publicHeight":140,"publicX":0,"publicY":0,"gap":14,"linked":true,"worldWidth":12,"worldHeight":40,"x":0,"y":0,"show":true,"distance":60,"color":"#26e7ff","glow":1,"opacity":1,"refill":true,"background":false,"percent":false,"label":false,"expand":true}
const gold='#ffcf28'
const validColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
const t=(vi,en)=>islandLocale.lang==='en'?en:vi
const level=row=>row?.status==='Unlimited'?1:(row?.pct??0)/100
const percent=row=>row?.status==='Unlimited'?'∞':row?.pct==null?'—':Number(row.pct.toFixed(2))+'%'
const tokens=n=>n==null?'—':BigInt(n).toLocaleString(islandLocale.lang==='en'?'en-US':'vi-VN')
const statuses={'Not Configured':'Chưa cấu hình',Locked:'Đã khóa',Exhausted:'Đã hết',Connecting:'Đang kết nối',
 Active:'Khả dụng',Blocked:'Tạm ngưng','Budget Blocked':'Đã hết ngân sách',Unlimited:'Không giới hạn'}
function status(row,pending){
 const s=row?.status??'Connecting'
 if(pending&&s==='Exhausted')return t('Đang tạm giữ','On hold')
 return t(statuses[s]??s,s)
}
function resetTime(row){
 const when=Math.min(...[row.day,row.month].map(Date.parse).filter(Number.isFinite))
 return Number.isFinite(when)?new Date(when).toLocaleString(islandLocale.lang==='en'?'en-GB':'vi-VN',{
  timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'
 })+' GMT+7':'—'
}
let current
export function focusSpirit(id){current?.focus(id)}

function styleVessel(el,v,key,tint,row,name,pending=false){
 const h=Math.min(v[key+'Height'],v[key+'Width']/0.3)
 el.style.height=h+'px'
 el.style.width=h*.3+'px'
 el.style.setProperty('--ink',tint)
 el.style.setProperty('--glow',v.glow*4+'px')
 el.style.setProperty('--fill',100*level(row)+'%')
 el.style.opacity=v.opacity
 el.classList.toggle('withBack',v.background)
 el.classList.toggle('passive',!v.expand)
 el.tabIndex=v.expand?0:-1
 el.setAttribute('aria-disabled',String(!v.expand))
 el.setAttribute('aria-label',name+' · '+percent(row)+' · '+status(row,pending))
 el.setAttribute('aria-controls','aiSpiritInfo')
 el.setAttribute('aria-haspopup','dialog')
 const title=el.querySelector('span'),value=el.querySelector('b')
 title.textContent=name;title.hidden=!v.label
 value.textContent=percent(row);value.hidden=!v.percent
}

// This child is out of flow. Only its own pixels accept input, the nameplate still passes clicks through.
export function worldSpirit(label,actor,primary){
 const id=actor.npcId,row=!current?.data?.personal?.count&&current?.data?.npcs?.[id],v=current?.visual
 let mini=label.mini
 if(!current?.active||!v.show||!row||document.body.dataset.device==='iphone'||!primary||Math.hypot(actor.position[0]-primary.position[0],actor.position[1]-primary.position[1])>v.distance){
  if(mini&&!mini.hidden)mini.hidden=true
  return
 }
 if(!mini){
  mini=label.mini=document.createElement('button')
  mini.type='button';mini.className='aiMini aiBottle';mini.translate=false
  mini.innerHTML='<span hidden></span><i></i><b hidden></b>'
  mini.onclick=e=>{e.stopPropagation();current?.toggle(mini,mini.dataset.npc)}
  mini.onkeydown=e=>e.stopPropagation()
 }
 if(mini.parentElement!==label.node)label.node.append(mini)
 if(mini.hidden)mini.hidden=false
 if(label.spiritRow===row&&label.spiritVisual===v&&mini.dataset.npc===id)return
 label.spiritRow=row;label.spiritVisual=v;mini.dataset.npc=id
 styleVessel(mini,v,'world',v.color,row,row.name)
 mini.style.marginLeft=v.x+'px';mini.style.marginTop=v.y+'px'
}

export function aiSpirit(session){
 const {signal}=session.life
 const hud=document.createElement('aside')
 hud.id='aiSpirit';hud.translate=false;hud.hidden=true
 const info=document.createElement('aside')
 info.id='aiSpiritInfo';info.hidden=true;info.translate=false
 info.setAttribute('role','dialog');info.setAttribute('aria-labelledby','aiSpiritTitle')
 info.innerHTML='<div><span></span><strong id="aiSpiritTitle"></strong></div><output aria-live="polite"></output>'+
  '<dl></dl><small></small><em></em><button type="button" aria-haspopup="dialog">Refill</button>'
 const [head,pct,list,state,note,refill]=info.children
 let refresh,focus=null,opened,frame=0,connection='Connecting',residentColor=gold
 const purchase=refillPanel(session,()=>refresh?.())
 const ui=current={active:false,data:null,visual:defaults,toggle,focus(id){
  if(opened?.id&&(id!==focus||!id))close()
  focus=id;draw()
 }}
 function bottle(key){
  const el=document.createElement('button')
  el.type='button';el.className='aiBottle';el.dataset.vessel=key
  el.innerHTML='<span hidden></span><b hidden></b>'
  el.setAttribute('aria-expanded','false')
  hud.append(el)
  let art
  el.onclick=()=>toggle(el,key==='public'?focus:null)
  el.onkeydown=e=>e.stopPropagation()
  el.onpointerenter=()=>art?.hover(true)
  el.onpointerleave=()=>art?.hover(false)
  mountVessel(el,signal,{spiritLevel:0,screenSpace:true}).then(result=>{
   if(signal.aborted||!result)return
   art=result;draw()
  }).catch(()=>el.classList.add('aiFallback'))
  return {el,update(row,tint,name){
   styleVessel(el,ui.visual,key,tint,row,name,key==='personal'&&ui.data?.sale?.pending)
   art?.style({reservoirIncreaseMs:430,reservoirDecreaseMs:680,glowIntensity:ui.visual.glow},tint)
   art?.level(level(row))
  }}
 }
 const personal=bottle('personal'),vessels=[personal]
 let npc
 function drawVessels(row){
  const total=BigInt(row.balance.replace('.',''))
  while(vessels.length<row.count)vessels.push(bottle('personal'))
  for(const [index,{el,update}] of vessels.entries()){
   el.hidden=index>=row.count
   if(el.hidden)continue
   const n=total-BigInt(index)*10000000000n
   const amount=n<0n?0n:n>10000000000n?10000000000n:n
   const pct=Number(amount)/1e8
   const quantity=value=>tokenMode(ui.data.sale)?formatTokens(value,islandLocale.locale):value+' Spirit Units'
   update({...row,pct},residentColor,'Resident Spirit '+(index+1))
   el.style.removeProperty('width');el.style.removeProperty('height')
   el.querySelector('span').hidden=el.querySelector('b').hidden=true
   el.title=t('Bình ','Vessel ')+(index+1)+' · '+pct.toFixed(8)+'% · '+t('Tổng ','Total ')+quantity(row.balance)+
    (ui.data.sale?.pending?' · '+t('Khả dụng ','Available ')+quantity(row.available):'')
   el.setAttribute('aria-label',el.title)
   el.setAttribute('aria-controls','spiritRefill')
   el.removeAttribute('aria-expanded')
   el.setAttribute('aria-disabled','false')
   el.classList.remove('passive');el.tabIndex=0
   el.onclick=()=>{close();purchase.open()}
  }
 }
 const stage=document.getElementById('stage')
 worldTexture(signal).then(url=>{
  if(!url||signal.aborted)return
  for(const host of [stage,hud])host?.style.setProperty('--mini-glass','url("'+url+'")')
 }).catch(()=>{})
 const notice=document.createElement('button')
 notice.type='button';notice.className='aiInvitation';notice.hidden=true
 notice.onclick=()=>{close();purchase.open()}
 const gift=document.createElement('output')
 gift.className='aiGift';gift.hidden=true;gift.setAttribute('aria-live','polite')
 hud.append(notice,gift)
 let timer,seen
 const giftKey='diary.spirit.gift.'+session.member
 try{seen=localStorage.getItem(giftKey)}catch{/* Storage is optional. Keep the notification state in this session. */}
 function inbox(){
  const invitation=ui.data?.inbox?.invitation
  notice.hidden=!invitation
  notice.textContent=invitation?.quote.mode==='upgrade'?t('Đề nghị mua bình','Vessel offer'):t('Đề nghị nạp Spirit','Spirit refill offer')
  const item=ui.data?.inbox?.gift
  if(!ui.active||!item||item.id===seen)return
  seen=item.id
  try{localStorage.setItem(giftKey,item.id)}catch{/* Storage is optional. Keep the notification state in this session. */}
  gift.hidden=false
  gift.textContent=item.kind==='GIFT_VESSEL'?t('Bạn được tặng một bình trống','You received an empty vessel'):t('Bạn nhận được ','You received ')+'+'+item.added+'% Spirit'
  clearTimeout(timer)
  timer=setTimeout(()=>{gift.hidden=true},5400)
 }
 signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
 document.body.append(hud,info)
 const slot=globalThis.islandHUDLayout?.register({panel:info,anchor:hud,maxWidth:256,maxHeight:394,minHeight:185,dismiss:close,signal})

 function close(restore=false){
  if(!opened)return
  const {anchor}=opened
  anchor.setAttribute('aria-expanded','false')
  slot?.release();info.removeAttribute('data-world-anchor')
  opened=null;info.hidden=true;cancelAnimationFrame(frame)
  if(restore&&anchor.isConnected)anchor.focus({preventScroll:true})
 }
 function position(){
  cancelAnimationFrame(frame)
  if(!opened)return
  const {anchor}=opened
  if(hud.hidden||!anchor.isConnected||!anchor.getClientRects().length)return close()
  const world=anchor.classList.contains('aiMini')
  if(slot&&!world)return
  const rect=anchor.getBoundingClientRect()
  const edge=world?rect.right:Math.max(rect.right,hud.getBoundingClientRect().right)
  const left=Math.min(edge+14,innerWidth-info.offsetWidth-10)
  let top=rect.top
  if(world&&left<edge)top=rect.bottom+10
  info.style.left=Math.max(10,left)+'px'
  info.style.top=Math.max(10,Math.min(top,innerHeight-info.offsetHeight-10))+'px'
  if(world)frame=requestAnimationFrame(position)
 }
 function details(){
  if(!opened)return
  const {id}=opened,data=ui.data
  const row=id?data?.npcs?.[id]:data?.personal
  if(!ui.visual.expand||(id&&!row))return close()
  info.style.setProperty('--ink',id?ui.visual.color:residentColor)
  head.children[0].textContent=id?'Public Spirit':'Diary Island'
  head.children[1].textContent=id?row.name:'Resident Spirit'
  pct.textContent=percent(row)
  const rows=id?[
    [t('Đặt lại tiếp theo','Next reset'),resetTime(row)]
   ]:[
    [t('Token khả dụng','Available tokens'),tokens(row?.available)],
    [t('Dung lượng','Capacity'),tokens(row?.capacity)],
    [t('Đang giữ','Reserved'),tokens(row?.held)]
   ]
  list.replaceChildren()
  for(const [label,text] of rows){
   const dt=document.createElement('dt'),dd=document.createElement('dd')
   dt.textContent=label;dd.textContent=text;list.append(dt,dd)
  }
  state.hidden=!!id;state.textContent=status(row,!id&&data?.sale?.pending)
  note.textContent=connection==='Live'?'':connection
  refill.hidden=!!id||!ui.visual.refill
  refill.disabled=!!id||!data?.sale||(!data.sale.pending&&!!data.sale.fullNow)
  position()
 }
 function toggle(anchor,id){
  if(!ui.active||!ui.visual.expand)return
  if(opened?.anchor===anchor)return close()
  close()
  if(anchor.classList.contains('aiMini')){
   globalThis.islandHUDLayout?.closeAll()
   info.setAttribute('data-world-anchor','')
  }
  else if(slot&&!slot.open())return
  opened={anchor,id};info.hidden=false
  anchor.setAttribute('aria-expanded','true')
  details()
 }
 refill.onclick=()=>{
  if(!opened||opened.id||!ui.visual.refill||refill.disabled)return
  close(true);purchase.open()
 }
 function outside(e){
  if(opened&&!info.contains(e.target)&&!opened.anchor.contains(e.target))close()
 }
 for(const event of ['pointerdown','click'])document.addEventListener(event,outside,{capture:true,signal})
 addEventListener('keydown',e=>{
  if(!opened||e.key!=='Escape'||e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]'))return
  e.preventDefault();e.stopImmediatePropagation();close(true)
 },{capture:true,signal})
 addEventListener('resize',position,{signal})
 function draw(){
  const {data,visual:v}=ui
  const row=document.body.dataset.device!=='iphone'&&data?.npcs?.[focus]
  const multi=!!data?.personal?.count
  hud.toggleAttribute('data-multi',multi)
  if(multi){
   if(npc)npc.el.hidden=true
   hud.style.removeProperty('gap')
   drawVessels(data.personal)
   return
  }
  if(row)npc??=bottle('public')
  hud.style.setProperty('--personal-x',v.personalX+'px')
  hud.style.setProperty('--personal-y',v.personalY+'px')
  hud.style.gap=v.gap+'px'
  personal.update(data?.personal,residentColor,'Resident Spirit')
  if(!npc)return details()
  npc.el.hidden=!row
  npc.el.style.marginLeft=v.publicX+'px';npc.el.style.marginTop=v.publicY+'px'
  if(row)npc.update(row,v.color,row.name)
  details()
 }
 addEventListener('languagechange',draw,{signal})
 signal.addEventListener('abort',()=>{
  close();hud.remove();info.remove()
  if(current===ui){
   current=null;stage?.style.removeProperty('--mini-glass')
   for(const el of document.querySelectorAll('.aiMini'))el.hidden=true
  }
 },{once:true})
 draw()
 if(islandData.client?.channel)refresh=watchSpirit(islandData.client,signal,next=>{
  if(next.personal.id!==session.member)return
  if(ui.data&&ui.data.personal.refilled!==next.personal.refilled)void islandWallet.refresh()
  ui.data=next;ui.visual={...defaults,...next.visual}
  purchase.update(next);inbox();draw()
  if(typeof invalidate==='function')invalidate()
 },s=>{
  connection=s
  hud.classList.toggle('stale',s!=='Live')
  note.textContent=s==='Live'?'':s
 })
 const sync=enabled=>{
  if(ui.active===enabled)return
  ui.active=enabled;hud.hidden=!enabled;inbox()
  if(!enabled){close();purchase.hide()}
 }
 sync.color=value=>{const next=validColor(value)?value:gold;if(next!==residentColor){residentColor=next;draw()}}
 return sync
}
