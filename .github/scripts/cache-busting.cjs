'use strict'
// Run after audio.cjs --pages. Only the disposable Pages artifact is rewritten.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {digest,publicFile,deviceRoutes}=require('./audio.cjs')
const phase='RESIDENT-SPIRIT-TOKEN-01'
const entries=['index.html','demo.html','catalog.html',...deviceRoutes]
const gameTemplate='<template data-device id="gameplay">'
const prefix='https://diary.rivebase.com/'
const cssLinks=/(@import\s+["']|url\(\s*["']?)([^"')\r\n]+?)(["']?\s*\)|["'])/gi
// Relative module imports do not inherit the importing script's URL query.
const moduleLinks=/(\b(?:from\s+|import\s*(?:\(\s*)?)["'])(\.\.?\/[^"'\r\n]+\.js(?:\?[^"'\r\n]*)?)(["'])/g
const moduleSource=file=>file==='js/app.js'||file.startsWith('js/characters/')&&file.endsWith('.js')
const htmlLinks=/(<(?:script|link|img|source)\b[^>]*?\s(?:href|src)\s*=\s*["']|<meta\s+property="og:image"\s+content=")([^"']+)(["'])/gi
const assets=/\.(?:js|css|json|webp|png|jpe?g|svg|woff2?|mp3|wav|ogg|m4a)$/i
const audio=/\.(?:mp3|wav|ogg|m4a)$/i

function inventory(root){
  const files=[]
  function walk(dir){
    for(const name of fs.readdirSync(path.join(root,dir))){
      const file=path.posix.join(dir,name),full=path.join(root,file)
      const info=fs.lstatSync(full)
      assert(!info.isSymbolicLink()&&(file==='CNAME'||publicFile(full)),'Unexpected file '+file)
      if(info.isDirectory())walk(file)
      else{
        assert(info.isFile()&&info.nlink===1,'Non-regular file '+file)
        assert(entries.includes(file)||!file.endsWith('.html'),'Unknown HTML entry '+file)
        files.push(file)
      }
    }
  }
  walk('')
  return files.sort()
}

function build(root,{sha=process.env.GITHUB_SHA,run=process.env.GITHUB_RUN_NUMBER}={}){
  const disk=file=>path.join(root,file)
  const read=file=>fs.readFileSync(disk(file),'utf8')
  const write=(file,text)=>fs.writeFileSync(disk(file),text)
  const initial=inventory(root)
  assert(!initial.includes('version.json'),'Use a fresh _site directory')
  assert(initial.includes('js/release.js'),'Missing update checker')
  const versions=new Map(),seen=new Map(),visiting=new Set()
  function fingerprint(file){
    const full=digest(disk(file),64)
    // Preserve the existing 20 hex characters for audio URLs.
    const id=full.slice(0,audio.test(file)?20:16)
    assert(!seen.has(id)||seen.get(id)===full,'Hash collision at '+file)
    seen.set(id,full)
    versions.set(file,id)
    return id
  }
  const initialSet=new Set(initial.filter(f=>assets.test(f)))
  const known=new Set(initialSet)
  // Only the exact pinned R2 groups can supply a missing HD image.
  const artGroups={
  "assets/houses/L/": "data/r2-1e/houses-L.json?v=b801674d1e0a5d1e",
  "assets/houses/M/": "data/r2-1e/houses-M.json?v=7699b1b9f9dd1598",
  "assets/houses/S/": "data/r2-1e/houses-S.json?v=6637799731cf38be",
  "assets/houses/map/": "data/r2-1e/houses-map.json?v=cfda53f6af716ed5",
  "assets/lighting/": "data/r2-1e/lighting.json?v=e48edde80a0ce753",
  "assets/lighting/map/": "data/r2-1e/lighting-map.json?v=64973a562cc2ccd7"
}
  const remote=new Map()
  for(const [dir,ref] of Object.entries(artGroups)){
    const [index,id]=ref.split('?v=')
    assert(initialSet.has(index)&&digest(disk(index),16)===id,'Missing or changed R2 index '+index)
    const rows=JSON.parse(read(index))
    for(const [file,hash] of Object.entries(rows)){
      assert(/^[SML]\d{2}_(?:0\d|1[0-5])\.webp$/.test(file)&&/^[a-f0-9]{16}$/.test(hash),'Bad R2 entry')
      const key=dir+file
      if(dir.endsWith('/map/')){
        assert(initialSet.has(key)&&digest(disk(key),16)===hash,'Bad fallback '+key)
      }else{
        const fallback=(dir.startsWith('assets/houses/')?'assets/houses/map/':'assets/lighting/map/')+file
        assert(!initialSet.has(key)&&initialSet.has(fallback),'Bad HD mapping '+key)
        remote.set(key,hash)
      }
    }
  }
  // INFRA-1F. A published asset needs a valid immutable key and any declared local fallback.
  assert(initialSet.has('data/r2-1f.js')&&initialSet.has('js/r2-1f.js'),'1F runtime missing')
  const code=read('data/r2-1f.js').trim()
  assert(code.startsWith('globalThis.diaryMedia1F=')&&code.endsWith(';'),'Invalid media manifest')
  const media=JSON.parse(code.slice('globalThis.diaryMedia1F='.length,-1))
  assert.equal(media.schema,1)
  for(const [name,e] of Object.entries(media.entries)){
    assert(/^assets\/[a-z0-9_/-]+\.(?:webp|png|jpg|jpeg)$/i.test(name)&&/^[a-f0-9]{64}$/.test(e.sha),'Invalid media entry')
    assert.equal(e.object,'assets/v1/'+e.sha+'/'+name.slice(7))
    if(e.local)assert(initialSet.has(e.local)&&digest(disk(e.local),64)===e.localHash,'Missing fallback '+e.local)
    if(remote.has(name))assert.equal(remote.get(name),e.sha.slice(0,16))
    if(!initialSet.has(name))remote.set(name,e.sha.slice(0,16))
  }
  assert(remote.size>=3200,'Missing existing HD groups')
  function version(file){
    if(remote.has(file))return remote.get(file)
    assert(known.has(file),'Missing static resource '+file)
    if(versions.has(file))return versions.get(file)
    assert(!visiting.has(file),'Circular import at '+file)
    if(file.endsWith('.css')||moduleSource(file)){
      visiting.add(file)
      const source=read(file)
      const next=rewrite(source,moduleSource(file)?moduleLinks:cssLinks,file)
      if(source!==next)write(file,next)
      visiting.delete(file)
    }
    return fingerprint(file)
  }
  function rewrite(text,pattern,from){
    return text.replace(pattern,(whole,before,raw,after)=>{
      // Only the project's canonical Open Graph image uses an absolute URL.
      const og=before.startsWith('<meta')&&raw.startsWith(prefix+'assets/')
      if(!og&&/^(?:[a-z][\w+.-]*:|\/|#|\?)/i.test(raw))return whole
      const [base,query,fragment]=splitUrl(raw)
      if(!assets.test(base))return whole
      const file=og?base.slice(prefix.length):path.posix.join(path.posix.dirname(from),decodeURIComponent(base))
      const params=query.split(pattern===htmlLinks?/&(?:amp;)?/:/&/).filter(p=>p&&p.split('=')[0]!=='v')
      params.push('v='+version(file))
      return before+base+'?'+params.join(pattern===htmlLinks?'&amp;':'&')+fragment+after
    })
  }
  function splitUrl(raw){
    const [,base,query='',fragment='']=/^([^?#]*)(?:\?([^#]*))?(#.*)?$/.exec(raw)
    return [base,query,fragment]
  }
  for(const file of known)version(file)

  // Split large sprite and metadata directories. A visit without houses
  // needs only the small index, never a request per house or per texture.
  const files={},groups={},parts=new Map()
  for(const file of known){
    const dir=path.posix.dirname(file)+'/'
    if(/^(assets\/(houses|lighting)|data\/views)\//.test(dir)){
      if(!parts.has(dir))parts.set(dir,{})
      parts.get(dir)[file.slice(dir.length)]=versions.get(file)
    }else files[file]=versions.get(file)
  }
  function generated(file,content){
    assert(!fs.existsSync(disk(file)),'Reserved filename '+file)
    write(file,content)
    known.add(file)
    return file+'?v='+fingerprint(file)
  }
  for(const [dir,ref] of Object.entries(artGroups)){
    if(parts.has(dir)){
      assert.deepEqual(parts.get(dir),JSON.parse(read(ref.split('?')[0])),'Map group mismatch '+dir)
      parts.delete(dir)
    }
    groups[dir]=ref
  }
  for(const [dir,rows] of parts){
    const file='manifest-'+dir.slice(0,-1).replaceAll('/','-')+'.json'
    groups[dir]=generated(file,JSON.stringify(rows))
  }
  const manifest=generated('asset-manifest.js','globalThis.diaryManifest='+JSON.stringify({files,groups})+';\n')
  const buildId=sha?sha.slice(0,12):digest(disk('asset-manifest.js'),12)
  assert(/^[a-f0-9]{7,16}$/.test(buildId),'Invalid Git SHA')
  const sequence=Number(run||0)
  assert(Number.isSafeInteger(sequence)&&sequence>=0)
  for(const file of entries){
    const html=read(file).replace(/ data-build="[^"]*" data-release-run="\d+"/,'')
      .replace(/<script defer src="js\/release\.js(?:\?v=[0-9a-f]+)?"><\/script>\s*/,'')
    assert(html.includes('<script defer ')&&html.includes('<html '),'Missing entry point in '+file)
    const entry=html.replace('<html ','<html data-build="'+buildId+'" data-release-run="'+sequence+'" ')
    // Manifest and release polling are gameplay dependencies. The preload scanner must not see them.
    if(!deviceRoutes.includes(file))assert(entry.includes(gameTemplate),'Missing gameplay template in '+file)
    const next=entry.replace(gameTemplate,gameTemplate+'\n<script defer src="asset-manifest.js"></script>\n<script defer src="js/release.js"></script>')
    const early=next.split(gameTemplate)[0]
    assert.deepEqual([...early.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m=>path.basename(m[1].split('?')[0])),
      ['device-access.js','device-entry.js'],'Unexpected eager script on '+file)
    write(file,rewrite(next,htmlLinks,file))
  }
  write('version.json',JSON.stringify({buildId,sequence,phase,builtAt:new Date().toISOString(),assetManifest:manifest})+'\n')

  // Verify the files on disk, including the rewritten CSS dependencies.
  const final=inventory(root)
  let bytes=0,manifestBytes=0
  for(const file of final){
    const size=fs.statSync(disk(file)).size
    bytes+=size
    if(file==='asset-manifest.js'||file.startsWith('manifest-'))manifestBytes+=size
    if(known.has(file)){
      const id=versions.get(file)
      assert.equal(digest(disk(file),id.length),id,file)
      if(initialSet.has(file)){
        const dir=path.posix.dirname(file)+'/'
        if(artGroups[dir])assert(dir.endsWith('/map/')&&initialSet.has(file),'Unexpected HD file '+file)
        else assert.equal(files[file]??parts.get(dir)?.[file.slice(dir.length)],id,file)
      }
    }
    if(file.endsWith('.css')||file.endsWith('.html')||moduleSource(file)){
      const text=read(file)
      const pattern=moduleSource(file)?moduleLinks:file.endsWith('.css')?cssLinks:htmlLinks
      assert(rewrite(text,pattern,file)===text,'Unversioned link in '+file)
    }
    if(/\.(?:js|html|json|css)$/i.test(file)){
      const text=read(file)
      assert(!/sb_secret_[\w-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?:\/\/[^/:\s]+:[^@\s]+@/i.test(text),'Private credential in '+file)
      if(file.endsWith('.json'))JSON.parse(text)
    }
  }
  assert(bytes<1_000_000_000,'GitHub Pages size limit reached')
  const models=JSON.parse(read('data/models.js').trim().replace(/^const models\s*=\s*/,'').replace(/;$/,''))
  for(const m of Object.values(models)){
    version(m.thumb)
    for(let i=0;i<16;i++){
      const key=m.modelId+'_'+String(i).padStart(2,'0')
      for(const dir of ['houses/map','houses/'+m.size,'lighting','lighting/map'])version('assets/'+dir+'/'+key+'.webp')
      version('data/views/'+key+'.json')
    }
  }
  for(const file of ['js/data-provider.js','js/textures.js','js/scene.js']){
    for(const [,url] of read(file).matchAll(/['"]((?:vendor|assets)\/[^'"]+\.(?:js|png|webp))['"]/g))version(url)
  }
  for(const name of ['quay','quay-lights','ship-in'])version('assets/models/harbor/'+name+'.webp')
  version('css/captain.css')
  const characterDir='assets/characters/'
  version(characterDir+'captain.json')
  version(characterDir+'captain-portrait.webp')
  const captain=JSON.parse(read(characterDir+'captain.json'))
  const sheets=captain.pages||[captain]
  for(const page of sheets){
    assert(/^[a-z0-9-]+\.webp$/.test(page.image),'Invalid NPC atlas path')
    version(characterDir+page.image)
  }
  version('assets/audio/audio-config.json')
  const tracks=JSON.parse(read('assets/audio/audio-manifest.json')).tracks
  for(const row of Object.values(tracks).flat())assert.equal(version('assets/audio/'+row.file),row.hash)
  return {buildId,assets:versions.size,remoteHD:remote.size,files:final.length,bytes,manifestBytes,manifest,groups}
}
// Direct Pages and the Actions artifact share the same on-page update checker.
// Run with --source before submitting a new revision of the main island.
function source(root){
 const {createHash}=require('node:crypto')
 const text=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n')
 const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
 const write=(file,s)=>{if(!fs.existsSync(path.join(root,file))||text(file)!==s)fs.writeFileSync(path.join(root,file),s)}
 const cache=new Map(),stack=new Set()
 function stamp(file){
  if(cache.has(file))return cache.get(file)
  assert(!stack.has(file),'Circular import at '+file)
  stack.add(file)
  let data=text(file)
  if(file==='js/scene.js'){
   data=data.replace(/'(quay(?:-lights)?\.webp)(?:\?v=[a-f0-9]+)?'/g,(_,name)=>
    "'"+name+'?v='+hash(fs.readFileSync(path.join(root,'assets/models/harbor',name)))+"'")
   write(file,data)
  }
  if(moduleSource(file)){
   data=data.replace(moduleLinks,(all,pre,ref,end)=>{
    const rel=ref.split('?')[0]
    return pre+rel+'?v='+stamp(path.posix.join(path.posix.dirname(file),rel))+end
   })
   write(file,data)
  }
  stack.delete(file)
  const id=hash(data)
  cache.set(file,id)
  return id
 }
 let buildId
 for(const entry of entries){
  let html=text(entry).replace(/ data-build="[^"]*" data-release-run="\d+"/,'')
  html=html.replace(htmlLinks,(all,pre,ref,end)=>{
   const rel=ref.split('?')[0]
   const file=path.posix.join(path.posix.dirname(entry),rel)
   if(!/^(js\/|css\/|data\/|vendor\/)[\w./-]+\.(js|css)$/.test(file))return all
   return pre+rel+'?v='+stamp(file)+end
  })
  if(entry==='index.html'){
   html=html.replace(/ data-phase="[^"]*"/,' data-phase="'+phase+'"')
   buildId=hash(html).slice(0,12)
   html=html.replace('<html ','<html data-build="'+buildId+'" data-release-run="0" ')
  }
  write(entry,html)
 }
 const record={buildId,sequence:0,phase}
 write('version.json',JSON.stringify(record)+'\n')
 return record
}

module.exports={build,inventory,source}
if(require.main===module&&process.argv.includes('--source'))console.log(source(path.resolve(__dirname,'../..')))
else
if(require.main===module)console.log('Validated Pages build',build(path.resolve(__dirname,'../../_site')))
