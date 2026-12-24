import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import vm from 'node:vm'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const script=read('js/release.js')
const current='111111111111', next='222222222222'
test('UPDATE-01: source HTML, manifest and script fingerprint agree',()=>{
 const html=read('index.html'),version=JSON.parse(read('version.json'))
 assert.equal(html.match(/data-build="([^"]+)"/)?.[1],version.buildId)
 assert.equal(Number(html.match(/data-release-run="([^"]+)"/)?.[1]),version.sequence)
 assert.match(version.buildId,/^[a-f0-9]{7,16}$/)
 const fingerprint=createHash('sha256').update(script.replace(/\r\n/g,'\n')).digest('hex').slice(0,16)
 assert.equal(html.match(/js\/release\.js\?v=([a-f0-9]+)/)?.[1],fingerprint)
})

function browser({href='https://diary.rivebase.com/?entry=play#map',build=current,remote=next,run=0,sequence=0,active=false,busy=false,storage=new Map()}={}){
 const events={},globalEvents={},navigations=[],requests=[],historyUpdates=[]
 const button={textContent:''},later={},span={}
 let notice
 const doc={documentElement:{dataset:{build,releaseRun:String(run)}},hidden:false,
  addEventListener:(name,fn)=>events[name]=fn,
  querySelector:()=>busy?{}:null,querySelectorAll:()=>[],
  createElement:()=>({querySelector:s=>s==='span'?span:s==='button'?button:later}),
  body:{append:node=>notice=node}}
 const loc={href,protocol:'https:',pathname:new URL(href).pathname,replace:url=>navigations.push(url),reload:()=>{throw Error('Must not reload stale URL')}}
 const env={document:doc,location:loc,URL,AbortController,navigator:{onLine:true,userActivation:{hasBeenActive:active}},
  sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  history:{state:null,replaceState:(_a,_b,url)=>historyUpdates.push(String(url))},
  performance:{now:()=>0},window:{},addEventListener:(name,fn)=>globalEvents[name]=fn,
  setTimeout:()=>1,clearTimeout(){},setInterval:()=>2,clearInterval(){},
  fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>({buildId:remote,sequence})}}}
 vm.runInNewContext(script,env)
 return {start:async()=>{events['island:ready']?.();await new Promise(r=>setImmediate(r))},navigations,requests,historyUpdates,storage,button,later,span,notice:()=>notice}
}

test('UPDATE-01: fresh client does not prompt or reload and clears update markers',async()=>{
 const b=browser({build:next,href:'https://diary.rivebase.com/?entry=play&diary_release='+next+'&diary_retry=old#map'})
 await b.start()
 assert.deepEqual(b.navigations,[])
 assert.equal(b.notice(),undefined)
 assert.deepEqual(b.historyUpdates,['https://diary.rivebase.com/?entry=play#map'])
 assert.match(b.requests[0].url,/^\/version\.json\?check=/)
 assert.equal(b.requests[0].options.cache,'no-store')
})
test('UPDATE-01: stale update reports failure and retry changes URL without losing auth storage',async()=>{
 const storage=new Map([['sb-session','keep-me']])
 const src='https://diary.rivebase.com/?entry=play&diary_release='+next+'&diary_retry=old#map'
 const b=browser({href:src,storage})
 await b.start()
 assert.equal(b.navigations.length,0)
 assert.match(b.span.textContent,/Chưa tải được phiên bản mới/)
 assert.equal(b.button.textContent,'Thử lại')
 b.button.onclick()
 const url=new URL(b.navigations[0])
 assert.equal(url.searchParams.get('diary_release'),next)
 assert.notEqual(url.searchParams.get('diary_retry'),'old')
 assert.equal(url.searchParams.get('entry'),'play')
 assert.equal(url.hash,'#map')
 assert.equal(storage.get('sb-session'),'keep-me')
 const again=browser({href:url.href,storage})
 await again.start()
 assert.equal(again.navigations.length,0)
 again.button.onclick()
 assert.notEqual(again.navigations[0],url.href)
})
test('UPDATE-01: active session requires click, busy operation blocks navigation',async()=>{
 const b=browser({active:true,busy:true})
 await b.start()
 assert.equal(b.notice().hidden,false)
 b.button.onclick()
 assert.equal(b.navigations.length,0)
 assert.match(b.span.textContent,/hoàn tất thao tác/)
})
test('UPDATE-01: automatic update occurs only once and respects authentication callback',async()=>{
 const b=browser()
 await b.start()
 assert.equal(b.navigations.length,1)
 assert.equal(new URL(b.navigations[0]).searchParams.get('diary_release'),next)
 const second=browser({storage:b.storage})
 await second.start()
 assert.equal(second.navigations.length,0)
 const callback=browser({href:'https://diary.rivebase.com/?code=example'})
 await callback.start()
 assert.equal(callback.requests.length,0)
 assert.equal(callback.navigations.length,0)
})
test('UPDATE-01: stale older manifest does not prompt newer sequenced build',async()=>{
 const b=browser({run:10,sequence:9})
 await b.start()
 assert.equal(b.notice(),undefined)
 assert.equal(b.navigations.length,0)
})
