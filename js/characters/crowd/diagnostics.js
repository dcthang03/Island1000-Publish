import {mpConfig} from './network.js?v=c1b14c822094164b'
const labels={
 client:'Bản giao diện',mode:'Chế độ',api:'Máy chủ',socket:'WebSocket',version:'Phiên bản máy chủ',
 status:'Kết nối',auth:'Xác thực',map:'Bản đồ',grid:'Đối chiếu lưới',online:'Trực tuyến',rtt:'RTT',
 age:'Khung gần nhất',rate:'Tần suất khung',seq:'Số thứ tự',gaps:'Số thứ tự bị bỏ qua',
 attempts:'Lần kết nối lại',loginMs:'Đăng nhập',mapMs:'Dựng và đối chiếu lưới',
 connectMs:'Mở WebSocket',authMs:'Xác minh tại phòng',reconnectMs:'Kết nối lại',error:'Lỗi gần nhất'
}
export class Diagnostics{
 constructor(){
  this.panel=$('#mpDebug')
  this.values={client:document.documentElement.dataset.build||'—',mode:mpConfig.mode,api:mpConfig.api,socket:mpConfig.socket,
   version:'Chưa kiểm tra',auth:'Chưa đăng nhập',rtt:'Chưa đo',gaps:0,attempts:0,error:'Không có'}
  this.nodes={}
  for(const [key,label] of Object.entries(labels)){
   const title=document.createElement('dt'),value=document.createElement('dd')
   title.textContent=label
   this.nodes[key]=value
   this.panel.querySelector('dl').append(title,value)
  }
  $('#mpMode').textContent=mpConfig.mode
  this.reset()
  this.panel.ontoggle=()=>this.paint()
  setInterval(()=>{if(this.panel.open&&!document.hidden)this.paint()},400)
  this.version()
 }
 version(){this.values.version=mpConfig.version+' · cấu hình'}
 set(status,fields={}){
  this.panel.dataset.state=status
  Object.assign(this.values,{status},fields)
  if(this.panel.open&&this.lastStatus!==status)this.paint()
  this.lastStatus=status
  return status
 }
 reset(){
  this.times=[]
  this.lastTime=null
  Object.assign(this.values,{seq:null,online:null,map:null,authMs:null,connectMs:null})
 }
 duration(key,since){
  if(since!=null)this.values[key]=Math.round(performance.now()-since)+' ms'
 }
 frame(f,last){
  const now=performance.now()
  if(last&&f.no>last+1)this.values.gaps+=f.no-last-1
  this.lastTime=now
  this.times.push(now)
  this.values.seq=f.no
  this.values.online=f.online
  this.values.map=f.map
  this.trim(now)
 }
 trim(now){while(this.times.length&&this.times[0]<=now-5000)this.times.shift()}
 paint(){
  const now=performance.now()
  this.trim(now)
  this.values.age=this.lastTime==null?null:((now-this.lastTime)/1000).toFixed(1)+' s'
  this.values.rate=this.lastTime==null?null:(this.times.length/5).toFixed(1)+' Hz · 5 s'
  for(const [key,node] of Object.entries(this.nodes)){
   const value=String(this.values[key]??'—')
   if(node.textContent!==value)node.textContent=value
  }
 }
}
