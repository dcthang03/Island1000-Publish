// Node.js built-ins only. Paths are relative to the publishable website.
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const deviceRoutes=['login','register','game','play','auth/callback'].map(route=>route+'/index.html')
const root=path.resolve(__dirname,'../..')
const audio=path.join(root,'assets/audio')
const name='audio-manifest.json'
const ext=/\.(mp3|ogg|wav|m4a)$/i
const effects=new Set(['ui-click','house-click','land-click','house-rotate','construction',
  'construction-complete','wall-open','star','shell','comment'])
function digest(file,length=20){
  const hash=createHash('sha256'),chunk=Buffer.allocUnsafe(128*1024)
  const fd=fs.openSync(file,'r')
  try{
    for(let n;(n=fs.readSync(fd,chunk))>0;)hash.update(chunk.subarray(0,n))
    return hash.digest('hex').slice(0,length)
  }finally{fs.closeSync(fd)}
}
function group(file){
  const [family,kind,...tail]=file.split('/')
  if(!kind||!ext.test(file))return
  const stem=kind.replace(ext,'')
  if(!tail.length){
    if(family==='welcome'&&stem==='welcome')return 'welcome'
    if(family==='sfx'&&effects.has(stem))return 'sfx/'+stem
  }else if((family==='music'&&['dawn','day','sunset','night'].includes(kind))||
           (family==='ambient'&&['ocean','birds','wind','harbor','village','night'].includes(kind))){
    return family+'/'+kind
  }
}
function scan(base=audio){
  const tracks={}
  function visit(dir){
    const items=fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
    for(const item of items){
      if(item.isSymbolicLink()||item.name.startsWith('._'))continue
      const full=path.join(dir,item.name)
      if(item.isDirectory()){visit(full);continue}
      if(!item.isFile())continue
      const file=path.relative(base,full).split(path.sep).join('/'),key=group(file)
      if(!key||fs.statSync(full).size===0)continue
      const row={file,hash:digest(full)}
      const list=tracks[key]??=[]
      if(file.endsWith('.mp3')&&!key.startsWith('music/')&&!key.startsWith('ambient/'))list.unshift(row)
      else list.push(row)
    }
  }
  visit(base)
  return {version:1,tracks}
}
function generate(folder=audio){
  const data=scan(folder),dest=path.join(folder,name)
  fs.writeFileSync(dest,JSON.stringify(data,null,2)+'\n')
  return digest(dest)+'-'+digest(path.join(folder,'audio-config.json'))
}
function publicFile(src){
  const info=fs.lstatSync(src),file=path.basename(src)
  if(info.isSymbolicLink()||file.startsWith('.')||/(^|[._-])(backups?|bak|private|secrets?|credentials|env|node_modules)([._-]|$)/i.test(file))return false
  if(!ext.test(file)&&/(^|[._-])(dev|development|tests?|spec)([._-]|$)/i.test(file))return false
  return info.isDirectory()||info.isFile()&&(/\.(html|css|js|json|webp|png|jpe?g|svg|woff2?|mp3|ogg|wav|m4a)$/i.test(file)||/^(OFL.*\.txt|supabase-LICENSE\.txt|LICENSES\.md)$/.test(file))
}
function stage(output,source=root){
  // Build in a fresh directory. Only public files belong in the Pages artifact.
  fs.mkdirSync(output)
  // A local checkout may still have ignored HD originals.
  function publish(src){
    const key=path.relative(source,src).split(path.sep).join('/')
    if(/^assets\/(?:houses\/[SML]\/|lighting\/)[^/]+\.webp$/i.test(key))return false
    return publicFile(src)
  }
  for(const file of ['assets','css','data','js','vendor','index.html','demo.html','catalog.html',...deviceRoutes]){
    fs.cpSync(path.join(source,file),path.join(output,file),{recursive:true,filter:publish})
  }
  const cname=path.join(source,'CNAME')
  if(fs.existsSync(cname)&&fs.lstatSync(cname).isFile())fs.copyFileSync(cname,path.join(output,'CNAME'))
  const revision=generate(path.join(output,'assets/audio'))
  for(const file of ['index.html','demo.html']){
    const target=path.join(output,file),html=fs.readFileSync(target,'utf8')
    if(!html.includes('data-audio-revision="local"'))throw Error('Missing audio entry point in '+file)
    fs.writeFileSync(target,html.replace('data-audio-revision="local"','data-audio-revision="'+revision+'"'))
  }
  return revision
}
module.exports={scan,generate,stage,group,digest,publicFile,deviceRoutes}
if(require.main===module){
  const pages=process.argv[2]==='--pages'
  console.log('Audio revision',pages?stage(path.join(root,'_site')):generate())
}
