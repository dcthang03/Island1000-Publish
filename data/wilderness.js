// Vùng cao ráo, đo trên bản đồ gốc ở kích thước tham chiếu 1265 × 700.
// Đổi điểm trên ảnh sang mặt bằng, cùng phép chiếu với các nhà.
const wildSeed = 103729
const coast = [
 [197,309],[251,284],[288,265],[345,226],[395,233],[457,222],[484,204],
 [530,229],[566,210],[613,256],[642,221],[697,219],[758,188],[798,204],
 [830,173],[895,198],[946,241],[979,274],[1040,304],[1024,338],[946,369],
 [984,428],[1024,411],[1090,447],[1014,475],[960,478],[903,519],[848,502],
 [787,525],[740,529],[684,566],[625,579],[555,596],[468,565],[409,538],
 [318,491],[374,456],[331,429],[253,395],[285,374]
].map(([x,y])=>{
  const u=x*5600/1265-2800,v=(y*3100/700-1650)/.53
  return [(v+u)/2,(v-u)/2]
})
const sanctuary = {
 landType:'RESERVED',
 boundary:[[-502,-166],[-433,-244],[-292,-298],[-230,-424],[-115,-490],
  [18,-458],[149,-482],[246,-424],[291,-304],[431,-233],[456,-122],
  [513,3],[458,131],[481,223],[460,401],[383,450],[227,433],[128,494],
  [-19,444],[-162,491],[-267,422],[-328,297],[-446,231],[-473,128],[-447,6]]
}
const quayGate = [-504,856]
const quayApron = {a:-729,b:856,w:451,d:409}
const outcrops = [
 // Cụm cây có sẵn trên nền và các mỏm đá.
 [602,413,61],[-721,-413,33],[168,-564,29],[836,-215,30],
 [-913,121,29],[368,868,26],[-85,697,31],[503,-663,32],
 [-297,-87,26],[258,214,34],[-340,124,31],[134,-274,22]
]
function wildRandom(i=wildSeed) {
 return ()=>((i=Math.imul(1664525,i)+1013904223>>>0)/4294967296)
}
function polygonArea(p) {
 let sum=0
 for(let i=0,j=p.length-1;i<p.length;j=i++) sum+=p[j][0]*p[i][1]-p[i][0]*p[j][1]
 return Math.abs(sum)/2
}
// Khoảng cách có dấu, dương nếu ở bên trong.
function marginAt(x,y,p) {
 let inside=false, best=Infinity
 for(let i=0,j=p.length-1;i<p.length;j=i++) {
  const a=p[j],b=p[i],u=b[0]-a[0],v=b[1]-a[1],dx=x-a[0],dy=y-a[1]
  if((a[1]>y)!==(b[1]>y) && dx<dy*u/v) inside=!inside
  const t=Math.min(1,Math.max(0,(dx*u+dy*v)/(u*u+v*v)))
  best=Math.min(best,(dx-t*u)**2+(dy-t*v)**2)
 }
 return Math.sqrt(best)*(inside?1:-1)
}
function boxDistance(x,y,r) {
 const u=Math.max(r.a-x,0,x-r.a-r.w),v=Math.max(r.b-y,0,y-r.b-r.d)
 return Math.sqrt(u*u+v*v)
}
function wildClearance(x,y) {
 let d=Math.min(marginAt(x,y,coast),-marginAt(x,y,sanctuary.boundary),boxDistance(x,y,quayApron))
 for (const [a,b,r] of outcrops) d=Math.min(d,Math.sqrt((x-a)**2+(y-b)**2)-r)
 return d
}
