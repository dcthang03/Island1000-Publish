// Server-derived XP. No local counters, no wallet mutation.
export function validProgression(s){
 return s&&Number.isSafeInteger(s.level)&&s.level>=1&&Number.isSafeInteger(s.maxLevel)&&s.maxLevel>=s.level&&
 [s.total,s.xp,s.next,s.revision].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 s.xp<=s.total&&(s.level===s.maxLevel?s.next===0:s.next>0&&s.xp<s.next)&&
 /^#[0-9a-f]{6}$/i.test(s.color)&&/^#[0-9a-f]{6}$/i.test(s.badgeColor)
}
export function mountProgression(group,session,deps={}){
 const {signal}=session.life
 const client=deps.client??islandData.client
 const lang=deps.lang??(()=>islandLocale.lang)
 const notify=deps.notice??(message=>notice(message))
 const level=group.querySelector('#characterLevel')
 const outer=document.createElement('section')
 outer.id='spiritVessel';outer.dataset.live='true';outer.hidden=true
 outer.innerHTML='<div class="spiritEnergy characterEXP" hidden><div class="spiritHeading"><b>EXP</b><span></span><strong></strong></div><div class="spiritTrack" role="progressbar" aria-label="EXP" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>'
 const panel=outer.firstElementChild,head=panel.firstElementChild,track=panel.lastElementChild
 group.append(outer)
 let active=false,previous=null,channel,timer,reading=false,visit=true,generation=0,failed=false,seenRevision=-1
 const t=(vi,en)=>lang()==='en'?en:vi
 const fmt=n=>n.toLocaleString(lang()==='en'?'en-US':'vi-VN')
 function paint(s){
  if(s.revision<seenRevision)return
  seenRevision=s.revision
  const full=s.level===s.maxLevel
  const pct=full?100:100*s.xp/s.next
  level.hidden=false;level.textContent='Lv. '+s.level;level.style.backgroundColor=s.badgeColor
  level.title=t('Cấp độ','Level')+' '+s.level
  head.children[1].textContent=full?'MAX':''
  head.lastElementChild.textContent=full?'100%':Math.floor(pct)+'%'
  track.firstElementChild.style.width=pct+'%';track.firstElementChild.style.backgroundColor=s.color
  const label=full?t('Đã đạt cấp tối đa','Maximum level'):fmt(s.xp)+' / '+fmt(s.next)+' EXP'
  panel.title=label+' · '+t('Tổng','Total')+' '+fmt(s.total)
  track.setAttribute('aria-valuenow',String(pct))
  track.setAttribute('aria-valuetext',label)
  if(previous!==null&&s.level>previous){
   panel.classList.remove('xpLevelUp');void panel.offsetWidth;panel.classList.add('xpLevelUp')
   notify(t('Lên cấp!','Level Up!')+' Lv. '+s.level)
  }
  previous=s.level
  outer.hidden=panel.hidden=false
 }
 function subscribe(s){
  if(channel||!active)return
  channel=client.channel('xp-'+crypto.randomUUID()).on('postgres_changes',{event:'UPDATE',schema:'public',table:'progression_revision01',filter:'island=eq.'+s.island},()=>void refresh()).subscribe()
 }
 async function refresh(){
  if(!active||reading||signal.aborted)return
  reading=true
  const v=generation
  try{
   const {data,error}=await client.rpc('character_xp01',{p_visit:visit}).abortSignal(AbortSignal.timeout(10000))
   if(v!==generation||!active||signal.aborted)return
   if(error||!validProgression(data)||data.member!==session.member)throw error||Error('progression')
   visit=false;failed=false;paint(data);subscribe(data)
  }catch{
   if(v===generation&&active&&!signal.aborted&&!failed){failed=true;panel.title=t('Chưa đồng bộ EXP · đang thử lại','EXP not synced · retrying')}
  }finally{reading=false;if(active&&!signal.aborted&&v!==generation)void refresh()}
 }
 function sync(enabled){
  if(enabled===active)return
  active=enabled;generation++
  if(!enabled){clearInterval(timer);if(channel)client.removeChannel(channel);channel=null;outer.hidden=panel.hidden=level.hidden=true;return}
  void refresh();timer=setInterval(refresh,15000)
 }
 addEventListener('languagechange',()=>void refresh(),{signal})
 signal.addEventListener('abort',()=>{sync(false);outer.remove();level.hidden=true},{once:true})
 return {sync}
}
