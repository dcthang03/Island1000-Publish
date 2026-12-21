'use strict'
// Run after audio.cjs --pages. Only the disposable Pages artifact is rewritten.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {digest,publicFile}=require('./audio.cjs')
const entries=['index.html','demo.html','catalog.html']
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
  function version(file){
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
    const html=read(file)
    assert(html.includes('<script defer ')&&html.includes('<html '),'Missing entry point in '+file)
    const next=html.replace('<html ','<html data-build="'+buildId+'" data-release-run="'+sequence+'" ')
      .replace('<script defer ','<script defer src="asset-manifest.js"></script>\n<script defer src="js/release.js"></script>\n<script defer ')
    write(file,rewrite(next,htmlLinks,file))
  }
  write('version.json',JSON.stringify({buildId,sequence,builtAt:new Date().toISOString(),assetManifest:manifest})+'\n')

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
        assert.equal(files[file]??parts.get(dir)?.[file.slice(dir.length)],id,file)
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
  return {buildId,assets:versions.size,files:final.length,bytes,manifestBytes,manifest,groups}
}
module.exports={build,inventory}
if(require.main===module)console.log('Validated Pages build',build(path.resolve(__dirname,'../../_site')))
