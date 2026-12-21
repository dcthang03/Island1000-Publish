// Diary Island INFRA-1F. Logical paths remain stable. Public objects are immutable.
globalThis.DiaryAssets=(()=>{
 'use strict'
 const entries=globalThis.diaryMedia1F.entries
 const mode=new URLSearchParams(location.search).get('artSource')
 const preview=['http://127.0.0.1:4173','http://localhost:4173'].includes(location.origin)
 const live=location.origin==='https://diary.rivebase.com'
 function has(key){return Object.hasOwn(entries,key)}
 function backup(key){
  const e=entries[key]
  return e.local ? e.local+'?v='+e.localHash.slice(0,16) : ''
 }
 function url(key){
  if(!has(key))return assetUrl(key)
  const e=entries[key]
  if(mode==='local'||(!preview&&!live))return backup(key)||key
  if(preview&&mode!=='r2')return '/__media/'+e.object
  return 'https://assets.rivebase.com/'+e.object
 }
 async function image(key,signal,size){
  const first=has(key)?url(key):await resolveAsset(key)
  const second=has(key)?backup(key):''
  async function read(src){
   signal?.throwIfAborted()
   const im=new Image()
   if(src.startsWith('https://assets.rivebase.com/')||src.startsWith('/__media/'))im.crossOrigin='anonymous'
   let timer,abort
   try{
    await new Promise((ok,fail)=>{
     abort=()=>{fail(new Error('Image unavailable: '+key));im.removeAttribute('src')}
     timer=setTimeout(abort,12000)
     signal?.addEventListener('abort',abort,{once:true})
     im.onerror=abort
     im.onload=ok
     im.src=src
    })
    if(im.decode)await im.decode()
    signal?.throwIfAborted()
    if(!im.naturalWidth||!im.naturalHeight||(size&&(im.naturalWidth!==size[0]||im.naturalHeight!==size[1])))throw Error('Image size: '+key)
    return im
   }finally{
    clearTimeout(timer)
    im.onload=im.onerror=null
    signal?.removeEventListener('abort',abort)
   }
  }
  try{return await read(first)}
  catch(error){
   if(!second||second===first||signal?.aborted)throw error
   return read(second)
  }
 }
 return Object.freeze({has,url,image})
})()
