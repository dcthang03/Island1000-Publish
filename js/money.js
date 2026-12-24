'use strict'
globalThis.islandMoney=(()=>{
// Parse decimal strings before any arithmetic. Legacy provider RPCs may return JSON numbers.
function units(value){
 if(typeof value!=='string'||!/^[0-9]{1,16}([.,][0-9]{1,8})?$/.test(value))return null
 const [a,b='']=value.split(/[.,]/)
 return BigInt(a)*100000000n+BigInt(b.padEnd(8,'0'))
}
function decimal(n){
 return String(n/100000000n)+'.'+String(n%100000000n).padStart(8,'0')
}
function valueOfMoney(v){
 if(typeof v==='bigint')return v
 if(typeof v==='number'&&Number.isFinite(v)){
  const s=String(v)
  if(/e-/.test(s)){
   const [m,e]=s.split('e-')
   return units('0.'+'0'.repeat(Number(e)-1)+m.replace('.',''))
  }
  return units(s)
 }
 return units(v)
}
function money(v,fixed=false){
 const n=valueOfMoney(v)
 if(n==null||n<0n)return '—'
 const s=decimal(n)
 return '$'+(fixed?s:s.replace(/(\.\d\d\d*?)0+$/,'$1'))
}
const balance=(v)=>money(v,true)
return {units,decimal,money,balance}
})()
