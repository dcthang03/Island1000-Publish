const lab=document.body.classList.contains('blueprint-preview')
const growth=document.body.classList.contains('growth-preview')
const page=document.body.className
document.body.classList.toggle('simple-glass',navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2)
// iPhone retains sharp sprites without rendering a full 3x framebuffer.
const pixelScale=Math.min(document.body.dataset.device==='iphone'?1.5:2,devicePixelRatio)
Object.assign(icons,{
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0m-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 sprout:'M12 21v-7C12 8 6 8 3 8c0 5 2 8 9 8m0-3c0-8 5-9 10-9-1 7-4 9-10 9',
 anchor:'M12 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6m0 0v14M7 11h10M2 15l3 2m17-2-3 2M2 15q2 6 10 7 8-1 10-7',
 compass:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M16 7l-2 7-6 3 2-7z',
 sound:'M11 4 6 9H3v6h3l5 5zM15 8q4 4 0 8m3-11q7 7 0 14',
 quiet:'M11 4 6 9H3v6h3l5 5zM16 9l6 6m0-6-6 6',
 ruler:'m3 16 13-13 5 5-13 13zM6 13l2 2m1-5 3 3m0-6 2 2',
 eye:'M1 12q11-16 22 0-11 16-22 0m14 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0'
})
const nav=[['index','home','Đảo của tôi'],['demo','anchor','Đảo mẫu'],['catalog','layers','Thư viện']]
const brandArt='<svg viewBox="0 0 40 40" aria-hidden="true"><circle fill="#376578" stroke="none" cx="20" cy="20" r="19"/><g stroke="#fff"><path d="M8 25q5-3 12 0t12 0M12 30q4-2 8 0t8 0"/><path fill="#fff" d="M9 21q8-5 10-13v13z"/><path fill="#d5a642" stroke="#eab768" d="M22 11v10h8z"/></g></svg><span>Diary Island</span>'
const brand=page==='index'&&islandData.enabled
 ?'<button class="glass" id="brand" type="button" aria-label="Diary Island · Tài khoản" aria-haspopup="dialog" aria-controls="office" disabled>'+brandArt+'</button>'
 :'<a class="glass" id="brand" href="index.html" aria-label="Diary Island">'+brandArt+'</a>'
$('header').innerHTML=brand+'<nav class="glass">'+nav.map(([key,g,label])=>'<a href="'+key+'.html" title="'+label+'" aria-label="'+label+'" '+(page===key?'aria-current="page"':'')+'>'+icon(g)+'<span>'+label+'</span></a>').join('')+'</nav>'+(page==='index'?'':'<div id="time" class="glass">'+Object.entries(hours).filter(([id])=>!preview||['sun','moon'].includes(id)).map(([id,[label]])=>button(id,label)).join('')+'</div>')
$('nav a').href='index.html?mode=local'
$('nav a[href="catalog.html"]').href='catalog.html?mode=local'
timeDisplay()
const angleText=i=>bearing(i).toLocaleString(islandLocale.locale,{minimumFractionDigits:1})+'°'
const axisLabel=i=>winds[i]+' · '+angleText(i)
const sizeTabs=()=>'<div class="tabs" id="sizes">'+Object.keys(sizes).map(s=>button('size'+s,"Cỡ "+s,s,null)).join('')+'</div>'
function compass(){
 const point=(a,r)=>[120+Math.sin(a*rad)*r,120-Math.cos(a*rad)*r]
 const rose=dirs.map(i=>{
  const a=bearing(i),b=i%4===0?72:i%2===0?59:47,w=i%4===0?10:6
  return [-1,1].map(side=>'<path d="M120 120 L'+point(a+side*90,w)+' L'+point(a,b)+' Z" fill="'+(side===1?i%4?'#aac4c9':'#d5a642':i%4?'#74a29a':'#376578')+'"/>').join('')
 }).join('')
 const ticks=Array.from({length:64},(_,i)=>'<path d="M'+point(i*360/64,79)+' L'+point(i*360/64,i%4?82:86)+'"/>').join('')
 return '<div class="dial"><svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="78" fill="#f8fbfc" stroke="#a5bdc4"/><g stroke="#74969e">'+ticks+'</g><g stroke="#fff8e5" stroke-width=".8">'+rose+'</g><path id="needle" d="M120 32l-6 10 6 65 6-65z" stroke="#fbf4cf" fill="#c88170"/><circle cx="120" cy="120" r="7" stroke="#cb9754" fill="#155261"/></svg>'+
 dirs.map(i=>{const [x,y]=point(bearing(i),104);return '<button class="'+(i%4?'':'major')+'" data-dir="'+i+'" style="left:'+x/2.4+'%;top:'+y/2.4+'%" title="'+axisLabel(i)+'">'+winds[i]+'</button>'}).join('')+
 '</div><div class="bearing">'+button('left','Xoay trái · Q')+'<output></output>'+button('right','Xoay phải · E')+'</div>'
}
function syncDial(i,size){
 for(const b of $$('[data-dir]'))pressed(b,Number(b.dataset.dir)===i)
 $('#needle').setAttribute('transform','rotate('+bearing(i)+' 120 120)')
 $('.bearing output').textContent=axisLabel(i)
 for(const b of $$('#sizes button'))pressed(b,b.id==='size'+size)
}
function bindDial(current,setDir,setSize){
 for(const b of $$('[data-dir]'))b.onclick=()=>setDir(Number(b.dataset.dir))
 $('#left').onclick=()=>setDir(step(current()-1))
 $('#right').onclick=()=>setDir(step(current()+1))
 for(const b of $$('#sizes button'))b.onclick=()=>setSize(b.id.slice(-1))
}
let toastTime
function notice(msg,duration=2800){
 clearTimeout(toastTime)
 const box=$('#toast')
 box.textContent=msg;box.hidden=false
 toastTime=setTimeout(()=>box.hidden=true,duration)
}
function dimensions(s){const [w,d]=sizes[s];return num(w)+' × '+num(d)+' m · '+num(w*d)+' m²'}
function focusFrame(){
 return {small:innerWidth<=780,dpr:pixelScale}
}
