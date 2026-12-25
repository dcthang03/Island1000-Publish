// Ledger atoms remain exact (10^-8 of an old Unit). At the fixed rate,
// one whole token = 10,000 atoms, one vessel = 1,000,000 tokens.
export const TOKENS_PER_VESSEL=1000000
export const tokenMode=sale=>sale?.tokenCapacity===TOKENS_PER_VESSEL
export function unitsToTokens(value){
 if(value==null)return '—'
 const match=/^(\d+)(?:\.(\d+))?$/.exec(String(value))
 if(!match)return '—'
 const digits=match[1]+(match[2]??'').padEnd(4,'0')
 const whole=(digits.slice(0,match[1].length+4).replace(/^0+(?=\d)/,'')||'0')
 const fraction=digits.slice(match[1].length+4).replace(/0+$/,'')
 return whole+(fraction?'.'+fraction:'')
}
export function tokensToUnits(value){
 if(!/^\d{1,16}$/.test(String(value)))return ''
 const n=String(value).padStart(5,'0')
 return (n.slice(0,-4).replace(/^0+(?=\d)/,'')||'0')+(n.slice(-4).replace(/0+$/,'')?'.'+n.slice(-4).replace(/0+$/,''):'')
}
export function formatTokens(value,locale='vi-VN'){
 const token=unitsToTokens(value)
 if(token==='—')return token
 const [whole,frac]=token.split('.')
 return BigInt(whole).toLocaleString(locale)+(frac?(locale==='vi-VN'?',':'.')+frac:'')+' Spirit Token'
}
