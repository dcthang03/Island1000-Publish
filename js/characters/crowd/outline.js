// Chỉ gắn bộ lọc vào sprite thân người. Bóng chân và vật che phía trước vẫn ở lớp riêng.
export function characterOutline(){
 const fragment=`
 in vec2 vTextureCoord;
 out vec4 finalColor;
 uniform sampler2D uTexture;
 uniform highp vec4 uInputSize;
 uniform vec4 uInputClamp;
 float sampleBody(vec2 delta){
  return texture(uTexture,clamp(vTextureCoord+delta,uInputClamp.xy,uInputClamp.zw)).a;
 }
 void main(){
  vec4 body=texture(uTexture,vTextureCoord);
  float edge=0.0;
  float halo=0.0;
  if(body.a<0.999){
   for(int i=0;i<16;i++){
    float angle=float(i)*0.3926990817;
    vec2 stepUV=vec2(cos(angle),sin(angle))*uInputSize.zw;
    edge=max(edge,max(sampleBody(stepUV),sampleBody(stepUV*2.0)));
    halo+=sampleBody(stepUV*3.2)+sampleBody(stepUV*4.7);
   }
  }
  float alpha=(1.0-body.a)*min(1.0,edge+halo*0.023);
  finalColor=body+vec4(161.0/255.0,1.0,188.0/255.0,1.0)*alpha;
 }`
 return new PIXI.Filter({
  glProgram:PIXI.GlProgram.from({vertex:PIXI.defaultFilterVert,fragment}),
  padding:6,resolution:'inherit'
 })
}

// Dự phòng cho Canvas 2D. Dùng lại cùng một canvas nhỏ, chỉ tăng khi kích thước vượt bộ đệm.
export function paintOutline(ctx,item,buffer,k){
 const {art,x,y,w,h}=item,pad=6
 const width=Math.ceil(w*k)+2*pad,height=Math.ceil(h*k)+2*pad
 if(buffer.width<width)buffer.width=Math.ceil(width/64)*64
 if(buffer.height<height)buffer.height=Math.ceil(height/64)*64
 const g=buffer.getContext('2d')
 g.clearRect(0,0,width,height)
 g.save()
 g.imageSmoothingEnabled=false
 const stamp=(u,v)=>g.drawImage(art.source,...(art.crop||[0,0,art.source.width,art.source.height]),pad+u,pad+v,w*k,h*k)
 for(const radius of [4.5,3,2,1]){
  g.globalAlpha=radius>2 ? .045 : 1
  for(let j=0;j<16;j++){
   const angle=j*Math.PI/8
   stamp(radius*Math.cos(angle),radius*Math.sin(angle))
  }
 }
 g.globalAlpha=1
 g.globalCompositeOperation='source-in'
 g.fillStyle='#A1FFBC'
 g.fillRect(0,0,width,height)
 g.globalCompositeOperation='destination-out'
 stamp(0,0)
 g.restore()
 ctx.drawImage(buffer,0,0,width,height,x-pad/k,y-pad/k,width/k,height/k)
}
