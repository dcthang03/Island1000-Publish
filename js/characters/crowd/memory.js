// Chỉ chủ thể được gọi RPC cá nhân. Không đưa dữ liệu này vào khung hình, lịch sử trình duyệt hoặc localStorage.
export function memoryPanel(npc,title){
 if(!npc||!islandData.client)return
 const box=document.createElement('dialog')
 box.className='di-memory'
 box.setAttribute('aria-label','Ký ức với '+title)
 const el=(tag,value,parent=box)=>{
  const node=document.createElement(tag)
  if(value!=null)node.textContent=value
  parent.append(node)
  return node
 }
 const button=(label,fn,parent)=>{
  const b=el('button',label,parent)
  b.type='button';b.onclick=fn
  return b
 }
 const head=el('header')
 el('strong','Ký ức với '+title,head)
 button('Đóng',()=>box.close(),head)
 const status=el('small','Đang đọc…')
 status.setAttribute('role','status')
 const area=el('section')
 const client=islandData.client
 let state,busy=false
 async function update(op='read',data={}){
  if(!box.open||busy)return
  busy=true;area.inert=true
  status.textContent='Đang cập nhật…'
  try{
   const res=await client.rpc('npc_my_memory',{p_npc:npc,p_op:op,p_data:{epoch:state?.epoch,...data}}).abortSignal(AbortSignal.timeout(12000))
   if(!box.open)return
   if(res.error)throw Error()
   state=res.data
   render()
   status.textContent=op==='read'?'Chỉ mình bạn xem được nội dung ở đây.':'Đã cập nhật.'
  }catch{
   status.textContent='Chưa cập nhật được. Kiểm tra tên gọi hoặc tải lại dữ liệu. Bạn vẫn có thể trò chuyện.'
  }finally{busy=false;area.inert=false}
 }
 function render(){
  const s=state
  area.replaceChildren()
  el('p','Khi bạn đồng ý, NPC có thể nhớ tên gọi, quan hệ và một số lời kể. AI có thể đọc lại các câu đã chọn để trích xuất sau phiên. Ký ức lưu tối đa '+s.days+' ngày từ lần cập nhật, riêng cho NPC này. Tắt ghi nhớ sẽ dừng lưu và sử dụng. Lịch sử chat được quản lý riêng.',area)
  const controls=el('div',null,area)
  el('b',s.consent?(s.available?'Đã đồng ý ghi nhớ':'NPC đang tạm dừng ghi nhớ'):'Chưa bật ghi nhớ',controls)
  button(s.consent?'Tắt ghi nhớ':'Đồng ý ghi nhớ',()=>update('consent',{enabled:!s.consent}),controls).disabled=!s.consent&&!s.available
  if(s.consent&&s.available){
   for(const [op,text] of [['name','Tên muốn được gọi'],['address','Cách xưng hô']]){
    const row=el('div',null,area),label=el('label',text,row)
    const input=el('input',null,label)
    input.maxLength=40;input.autocomplete='off';input.value=s[op]||''
    input.placeholder='Không bắt buộc'
    button('Lưu',()=>update(op,{value:input.value.trim()}),row)
    if(s[op])button('Xóa',()=>update(op,{value:''}),row)
   }
   el('small','Bạn có thể nói “Cứ gọi tôi là Thăng.” Đừng gửi mật khẩu, khóa hoặc thông tin riêng của người khác.',area)
  }
  el('h3','Đã lưu · '+s.items.length,area)
  for(const m of s.items){
   const row=el('article',null,area)
   el('small',(m.source==='resident'?'Bạn đã đặt':'Lời bạn kể')+' · '+(m.status==='archived'?'Đã lưu trữ · ':'')+
    'Đến '+new Date(m.expires).toLocaleDateString('vi-VN'),row)
   const line=el('div',null,row)
   el('span',m.text,line)
   button('Quên',()=>{if(confirm('Xóa ký ức này?'))update('forget',{id:m.id})},line)
  }
  if(s.items.length||s.consent||s.level)button('Xóa mọi ký ức và quan hệ với NPC này',()=>{
   if(confirm('Xóa tên, ký ức, trạng thái quan hệ và tắt ghi nhớ với NPC này? Lịch sử hội thoại vẫn được giữ.'))update('erase',{confirm:'erase'})
  },area).className='di-erase'
 }
 button('Tải lại',()=>update())
 for(const event of ['keydown','keyup','pointerdown','pointerup','click','wheel','contextmenu'])box.addEventListener(event,e=>e.stopPropagation())
 document.body.append(box)
 const auth=client.auth.onAuthStateChange(event=>{if(['SIGNED_OUT','SIGNED_IN'].includes(event))box.close()})
 const close=()=>box.close()
 window.addEventListener('pagehide',close)
 box.onclose=()=>{auth.data.subscription.unsubscribe();window.removeEventListener('pagehide',close);box.replaceChildren();box.remove();state=null}
 box.showModal()
 void update()
}
