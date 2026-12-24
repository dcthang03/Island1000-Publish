'use strict'
// One audio graph per page. Only the manifest and settings are read before a gesture.
const islandAudio=(()=>{
 const revision=document.currentScript.dataset.audioRevision
 const base=new URL('assets/audio/',document.baseURI)
 const prefsKey='diary-island:audio:v1',sessionKey='diary-island:welcome:v1'
 const defaults={master:1,music:.35,ambient:.45,sfx:.7,mute:false,welcome:true}
 const options={welcomeVolume:.6,welcomeFadeIn:.5,welcomeFadeOut:2,musicFade:2.5,
   breakMin:30,breakMax:60,ambientSources:3}
 const periods={dawn:'dawn',sun:'day',dusk:'sunset',moon:'night'}
 const prefs={...defaults},tracks=new Map(),failed=new Set(),buffers=new Map()
 const layers=[],buses={},lastPlayed=new Map()
 let ctx,player,hasAmbience=false,ready=false,requested=false,welcomed=false,dialog,interval,building=false,workSound
 let nextSong=0,lastPeriod='',lastMix='',paused=false
 try{welcomed=sessionStorage.getItem(sessionKey)==='1'}catch{}
 function settings(data,target,limits={}){
  for(const key of Object.keys(target)){
   const v=data?.[key]
   if(typeof target[key]==='boolean'){if(typeof v==='boolean')target[key]=v}
   else if(Number.isFinite(v))target[key]=clamp(v,0,limits[key]??1)
  }
 }
 function restore(){
  Object.assign(prefs,defaults)
  try{settings(JSON.parse(localStorage.getItem(prefsKey)),prefs)}catch{}
 }
 restore()
 async function json(name){
  if(base.protocol==='file:')return null
  try{
   const url=new URL(assetUrl('assets/audio/'+name+'.json'),document.baseURI)
   const versioned=url.searchParams.has('v')
   if(!versioned)url.searchParams.set('v',revision)
   const r=await fetch(url,{cache:versioned?'default':'no-store'})
   if(r.ok)return await r.json()
  }catch{}
  return null
 }
 Promise.all([json('audio-config'),json('audio-manifest')]).then(([config,manifest])=>{
  settings(config,defaults)
  settings(config,options,{welcomeFadeIn:10,welcomeFadeOut:12,musicFade:12,breakMin:600,breakMax:600,ambientSources:3})
  restore()
  if(manifest?.version===1)for(const [group,rows] of Object.entries(manifest.tracks||{})){
   if(!Array.isArray(rows))continue
   const list=[]
   for(const item of rows){
    const file=item?.file
    if(typeof file!=='string'||!file.startsWith(group.split('/')[0]+'/')||!/[.](mp3|ogg|wav|m4a)$/i.test(file))continue
    const parts=file.split('/')
    if(parts.some(p=>!p||p==='.'||p==='..'||p.includes('\\')))continue
    const url=new URL(parts.map(encodeURIComponent).join('/'),base)
    url.searchParams.set('v',item.hash)
    list.push(url.href)
   }
   if(list.length)tracks.set(group,list)
  }
  hasAmbience=[...tracks.keys()].some(key=>key.startsWith('ambient/'))
  ready=true
  refresh()
 })
 const list=key=>(tracks.get(key)||[]).filter(src=>!failed.has(src))
 const random=arr=>arr[Math.floor(Math.random()*arr.length)]
 function pick(key){
  const choices=list(key)
  if(key==='welcome'||choices.length<2)return choices[0]
  return random(choices.filter(url=>url!==lastPlayed.get(key)))
 }
 function gain(to,level=0){
  const node=ctx.createGain()
  node.gain.value=level;node.connect(to)
  return node
 }
 function smooth(node,value,rate=.045){
  node.gain.setTargetAtTime(value,ctx.currentTime,rate)
 }
 function mix(){
  if(!ctx)return
  smooth(buses.master,prefs.mute?0:prefs.master,.012)
  for(const name of ['music','ambient','sfx'])smooth(buses[name],prefs[name])
  smooth(buses.welcome,prefs.welcome?options.welcomeVolume:0)
 }
 function unlock(){
  requested=true
  if(paused||document.hidden||prefs.mute||!prefs.master)return
  if(!ctx){
   const Engine=window.AudioContext||window.webkitAudioContext
   if(!Engine)return
   try{
    ctx=new Engine()
    buses.master=gain(ctx.destination)
    for(const name of ['music','welcome','ambient','sfx'])buses[name]=gain(buses.master)
    mix()
   }catch{return}
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  if(!ready)return
  if(!interval)interval=setInterval(tick,250)
  for(const slot of [player,...layers])if(slot?.blocked&&slot.url)play(slot)
  if(building&&!workSound&&enabled()){workId++;effect('construction')}
  tick()
 }
 // Streaming voices reuse their media elements and never decode an entire playlist.
 function voice(){
  const audio=new Audio()
  audio.preload='none';audio.playsInline=true
  const volume=gain(buses.master)
  const source=ctx.createMediaElementSource(audio)
  source.connect(volume)
  return {audio,volume,source,seq:0,url:'',key:'',target:0}
 }
 function clear(slot){
  slot.seq++
  slot.audio.onplaying=slot.audio.onerror=slot.audio.onended=slot.audio.ontimeupdate=null
  slot.audio.pause();slot.audio.removeAttribute('src');slot.audio.load()
  slot.volume.gain.cancelScheduledValues(ctx.currentTime)
  slot.volume.gain.value=0
  slot.url=slot.key='';slot.fading=slot.blocked=slot.started=false
  clearTimeout(slot.stop);clearTimeout(slot.timeout)
 }
 function finish(slot,error=false){
  const {key,url}=slot
  if(!url)return
  if(error)failed.add(url)
  if(slot===player){
   const [lo,hi]=[options.breakMin,options.breakMax].sort((a,b)=>a-b)
   nextSong=performance.now()+(!error&&!slot.fading&&key!=='welcome'?(lo+Math.random()*(hi-lo))*1000:0)
  }
  clear(slot);lastMix=''
 }
 function play(slot){
  const id=slot.seq
  slot.blocked=false
  slot.audio.play().catch(err=>{
   if(slot.seq!==id)return
   if(err.name==='NotAllowedError'||err.name==='AbortError')slot.blocked=true
   else finish(slot,true)
  })
 }
 function fade(slot,seconds){
  if(!slot?.url||slot.fading)return
  if(!slot.started||!seconds){clear(slot);return}
  slot.fading=true
  const param=slot.volume.gain,now=ctx.currentTime,value=param.value
  param.cancelScheduledValues(now)
  param.setValueAtTime(value,now);param.linearRampToValueAtTime(0,now+seconds)
  slot.stop=setTimeout(()=>{clear(slot);lastMix=''},seconds*1000+30)
 }
 function stream(slot,key,url,target){
  const {audio,volume}=slot
  const ambient=key.startsWith('ambient/'),intro=key==='welcome'
  slot.key=key;slot.url=url;slot.target=target
  volume.disconnect();volume.connect(buses[ambient?'ambient':intro?'welcome':'music'])
  audio.loop=ambient
  audio.onerror=()=>finish(slot,true)
  audio.onended=()=>finish(slot)
  audio.onplaying=()=>{
   if(slot.started)return
   clearTimeout(slot.timeout)
   slot.started=true;lastPlayed.set(key,url)
   if(intro){
    welcomed=true
    try{sessionStorage.setItem(sessionKey,'1')}catch{}
   }
   if(ambient)smooth(volume,slot.target,.4)
   else{
    const duration=audio.duration||Infinity
    const fadeIn=Math.min(intro?options.welcomeFadeIn:options.musicFade,duration/3)
    volume.gain.setValueAtTime(0,ctx.currentTime)
    volume.gain.linearRampToValueAtTime(1,ctx.currentTime+fadeIn)
   }
  }
  audio.ontimeupdate=()=>{
   if(ambient||slot.fading||!slot.started||slot.ending||!Number.isFinite(audio.duration))return
   const left=audio.duration-audio.currentTime,out=Math.min(intro?options.welcomeFadeOut:options.musicFade,audio.duration/2)
   if(out>0&&left<=out+.35){
    slot.ending=true
    volume.gain.setValueAtTime(1,ctx.currentTime+Math.max(0,left-out))
    volume.gain.linearRampToValueAtTime(0,ctx.currentTime+Math.max(.01,left))
   }
  }
  slot.ending=false
  slot.timeout=setTimeout(()=>{if(!slot.started&&!slot.blocked&&!paused)finish(slot,true)},25000)
  audio.src=url
  play(slot)
 }
 function soundtrack(){
  const key='music/'+periods[time]
  if(lastPeriod!==key){lastPeriod=key;nextSong=0}
  if(player?.url){
   if(player.key==='welcome'){
    if(!prefs.welcome)fade(player,.25)
   }else if(player.key!==key||!prefs.music)fade(player,Math.min(1.5,options.musicFade))
   return
  }
  const welcome=!welcomed&&prefs.welcome&&options.welcomeVolume&&pick('welcome')
  if(!welcome&&(!prefs.music||performance.now()<nextSong))return
  const url=welcome||pick(key)
  if(url)stream(player??=voice(),welcome?'welcome':key,url,1)
 }
 // Distances use the same projected camera, metre geometry and actual parcels as placement.
 function environment(){
  if(!prefs.ambient||!options.ambientSources)return []
  const p=invert(camera.pos),zoom=clamp(camera.scale/5,.12,1)
  const near=(d,r)=>clamp(1-Math.max(0,d)/r)**2
  const shore=polyDist(p,shoreLine),land=near(shore,70),night=time==='moon'
  const forest=habitat(p[0]*4,p[1]*4).forest
  let nearest=Infinity
  for(const e of entries)if(completed(e))nearest=Math.min(nearest,dist(p,e.parcel.center))
  const levels={
   ocean:near(Math.abs(shore),150)*.86,harbor:near(polyDist(p,apron),110),
   wind:.23+.15*(1-zoom),birds:night?0:land*clamp((forest-.24)*1.6)*(time==='dawn'?1:.75),
   village:near(nearest,100)*(night?.38:.86),night:night?land*.85:0
  }
  return Object.entries(levels).map(([name,n])=>['ambient/'+name,n*(.24+.76*zoom)])
   .filter(([key,n])=>n>.04&&list(key).length).sort((a,b)=>b[1]-a[1])
   .slice(0,Math.min(Math.floor(options.ambientSources),matchMedia('(pointer: coarse)').matches?2:3))
 }
 function ambience(){
  const mark=[...camera.pos,camera.scale,entries.length,time,prefs.ambient,failed.size].join('|')
  if(mark===lastMix)return
  lastMix=mark
  const desired=environment()
  for(const slot of layers){
   if(!slot.url||slot.fading)continue
   const hit=desired.find(([key])=>key===slot.key)
   if(!hit)fade(slot,.9)
   else if(slot.target!==hit[1]){
    slot.target=hit[1]
    if(slot.started)smooth(slot.volume,slot.target,.32)
   }
  }
  for(const [key,target] of desired){
   if(layers.some(v=>v.key===key))continue
   let slot=layers.find(v=>!v.url)
   if(!slot&&layers.length<desired.length){slot=voice();layers.push(slot)}
   if(slot)stream(slot,key,pick(key),target)
  }
 }
 function tick(){
  if(!ready||paused||!ctx||prefs.mute||!prefs.master)return
  try{
   if(building&&!entries.some(e=>e.residence.constructionStatus==='building'))work(false,false)
   soundtrack()
   if(hasAmbience)ambience()
  }catch{/* A browser without media graph support can still use the island. */}
 }
 // Effects are fetched only when requested. Keep a small decoded cache for repeats.
 async function sample(key){
  for(const url of list('sfx/'+key)){
   if(!buffers.has(url)){
    const task=(async()=>{
     const res=await fetch(url)
     if(!res.ok)throw Error('Missing audio')
     return ctx.decodeAudioData(await res.arrayBuffer())
    })()
    buffers.set(url,task)
    if(buffers.size>8)buffers.delete(buffers.keys().next().value)
   }
   try{return await buffers.get(url)}catch{failed.add(url);buffers.delete(url)}
  }
 }
 let workId=0
 const enabled=()=>ctx&&ready&&!paused&&prefs.sfx&&!prefs.mute&&prefs.master
 async function effect(key,scale=1){
  if(!enabled()||!tracks.has('sfx/'+key))return
  const loop=key==='construction',id=workId,at=performance.now()
  try{
   const data=await sample(key)
   if(!data||!enabled()||(loop?!building||id!==workId:performance.now()-at>1800))return
   const node=ctx.createBufferSource()
   node.buffer=data;node.loop=loop
   if(loop){
    const level=gain(buses.sfx,1)
    node.connect(level)
    node.onended=()=>{node.disconnect();level.disconnect()}
    workSound={node,level}
   }else{
    const level=gain(buses.sfx,Math.max(0,Math.min(1,scale)))
    node.connect(level)
    node.onended=()=>{node.disconnect();level.disconnect()}
   }
   node.start()
  }catch{}
 }
 function work(active,done){
  if(active!==building){
   building=active;workId++
   if(active)effect('construction')
   else if(workSound){
    smooth(workSound.level,0,.012)
    workSound.node.stop(ctx.currentTime+.07)
    workSound=null
   }
  }
  if(done){
   lastMix=''
   effect('construction-complete')
  }
 }
 function suspend(){
  if(!requested||paused)return
  paused=true
  clearInterval(interval);interval=0
  for(const slot of [player,...layers])if(slot?.url)slot.audio.pause()
  ctx?.suspend().catch(()=>{})
 }
 function resume(){
  if(!requested||document.hidden||prefs.mute||!prefs.master)return
  const wasPaused=paused
  paused=false
  if(wasPaused)for(const slot of [player,...layers])if(slot?.url)play(slot)
  unlock()
 }
 function refresh(){
  mix()
  if(dialog){
   for(const field of dialog.querySelectorAll('input')){
    if(field.type==='range'){
     const percent=Math.round(prefs[field.name]*100)
     field.value=percent;field.style.setProperty('--fill',percent+'%')
     field.parentNode.querySelector('output').textContent=percent+'%'
    }else field.checked=prefs[field.name]
   }
   const level=prefs.mute?0:Math.round(prefs.master*100)
   const trigger=$('#audio')
   const glyph=level===0?'quiet':level<50?'softSound':'sound'
   if(desktopHUD){
    trigger.querySelector('path').setAttribute('d',icons[glyph])
    $('#masterLevel').textContent=level+'%'
    trigger.title='Cài đặt âm thanh · '+(prefs.mute?'Đã tắt tiếng':level+'%')
    trigger.setAttribute('aria-label',trigger.title)
    $('#minus').disabled=level===0
    $('#plus').disabled=level===100
   }else trigger.innerHTML=icon(level?'sound':'quiet')
  }
  if(prefs.mute||!prefs.master||document.hidden){if(ctx&&!paused)suspend()}
  else if(requested)resume()
 }
 function bind(){
  const trigger=$('#audio')
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','soundPanel')
  dialog=document.createElement('dialog');dialog.id='soundPanel'
  dialog.setAttribute('aria-labelledby','soundTitle')
  const sliders=[['master','Âm lượng tổng'],['music','Nhạc nền'],['ambient','Môi trường'],['sfx','Hiệu ứng']]
  dialog.innerHTML='<div class="title"><h2 id="soundTitle">Âm thanh</h2>'+button('soundClose','Đóng cài đặt âm thanh','','close')+'</div>'+
    sliders.map(([key,label])=>'<label class="volume">'+label+'<output></output><input type="range" min="0" max="100" name="'+key+'" aria-label="'+label+'"></label>').join('')+
    '<div class="soundSwitches"><label>Nhạc chào<input type="checkbox" role="switch" name="welcome"></label>'+
    '<label>Tắt mọi âm thanh<input type="checkbox" role="switch" name="mute"></label></div>'
  document.body.append(dialog)
  function saveMix(){
   try{localStorage.setItem(prefsKey,JSON.stringify(prefs))}catch{}
   refresh()
  }
  if(desktopHUD){
   icons.softSound='M11 4 6 9H3v6h3l5 5zM15 8q4 4 0 8'
   const adjust=delta=>{
    if(prefs.mute&&delta>0){
     prefs.mute=false
     if(!prefs.master)prefs.master=.05
    }else prefs.master=clamp(Math.round(prefs.master*100)+delta,0,100)/100
    saveMix()
   }
   $('#minus').onclick=()=>adjust(-5)
   $('#plus').onclick=()=>adjust(5)
  }
  trigger.onclick=()=>dialog.showModal()
  $('#soundClose').onclick=()=>dialog.close()
  dialog.onclick=e=>{
   if(e.target!==dialog)return
   const r=dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
  dialog.oninput=e=>{
   const field=e.target
   if(!Object.hasOwn(prefs,field.name))return
   prefs[field.name]=field.type==='range'?field.valueAsNumber/100:field.checked
   saveMix()
  }
  refresh()
  for(const type of ['pointerdown','pointerup','touchend','click','keydown']){
   document.addEventListener(type,e=>{
    if(!e.isTrusted||e.repeat||e.isComposing||e.type==='pointerdown'&&e.pointerType!=='mouse')return
    if(!requested||ctx?.state!=='running'||player?.blocked||layers.some(v=>v.blocked))unlock()
   },{capture:true,passive:true})
  }
  document.addEventListener('click',e=>{
   const b=e.target.closest('button,a')
   if(!e.isTrusted||!b||b.disabled||b.matches('.orbit,[data-dir],#left,#right,.wallGift,.thread button[type=submit],.thread form button,#posts,#wallBack,#homeMarker,.thought'))return
   effect('ui-click')
  },true)
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume())
  addEventListener('pagehide',suspend)
  addEventListener('pageshow',e=>{if(e.persisted)resume()})
  addEventListener('storage',e=>{if(e.key===prefsKey){restore();refresh()}})
 }
 return {bind,effect,work}
})()
