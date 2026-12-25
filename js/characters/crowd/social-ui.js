import {appearances} from '../owner/portrait.js?v=b6a7c599f5c02315'

export const disclosure='Chọn Public Talk hoặc Private Talk trước khi gửi. Chỉ tin công khai mới hiển thị cho người xung quanh.'
export const desktop=()=>matchMedia('(any-pointer: fine)').matches
export const outdoors=()=>!visiting&&!draft&&!interiorActive()

export function node(parent,tag,css='',text=''){
 const el=document.createElement(tag)
 el.className=css
 el.textContent=text
 parent.append(el)
 return el
}
export function button(parent,text,onClick,css=''){
 const el=node(parent,'button',css,text)
 el.type='button'
 el.onclick=onClick
 return el
}
export function portrait(parent,id){
 const img=node(parent,'img','ghPortrait')
 img.alt='';img.draggable=false
 const asset=appearances.find(item=>item.id===id)
 if(asset)img.src=assetUrl(asset.portrait)
 return img
}
export function anchor(view,actor){
 const plate=view.engine.nameplates.labels.get(actor)
 if(!plate||plate.node.hidden||!view.engine.displayed.has(actor))return null
 return {x:plate.x,y:plate.y-plate.node.offsetHeight}
}
