import {test} from 'node:test'
import assert from 'node:assert/strict'
import '../js/money.js'
const {money,units,balance,walletBalance,decimal}=globalThis.islandMoney
test('FIN-01 · exact money input and rendering',()=>{
 for(const s of ['',' 1','0.001000000','1,000.50','-1','NaN','Infinity','3e-4','1 000','+1','1.'])assert.equal(units(s),null)
 assert.equal(money(null),'—')
 assert.equal(money('0.00000001'),'$0.00000001')
 assert.equal(balance('0.1'),'$0.10000000')
 assert.equal(balance(1e-8),'$0.00000001')
 assert.equal(money('9999999999999999.99999999'),'$9999999999999999.99999999')
 assert.equal(money('1.23450000'),'$1.2345')
 assert.equal(money('10'),'$10.00')
 assert.equal(units('0,25'),units('0.25'))
 assert.equal(balance(units('1.23456789')-units('0,25')),'$0.98456789')
})
test('FIN-UI-01 · resident balances are grouped, padded and truncated to cents only for display',()=>{
 for(const [raw,shown] of [
  ['0.00000000','$000.00'],['0.00000001','$000.00'],['0.00999999','$000.00'],
  ['0.01000000','$000.01'],['0.29000000','$000.29'],['1.23999999','$001.23'],
  ['12.34567890','$012.34'],['100.00000000','$100.00'],['999.99999999','$999.99'],
  ['1000.00000000','$1,000.00'],['1234567.89999999','$1,234,567.89'],
  ['9999999999999999.99999999','$9,999,999,999,999,999.99']
 ]){
  const n=units(raw)
  assert.equal(walletBalance(n),shown)
  assert.equal(walletBalance(raw),shown)
  assert.equal(decimal(n),raw)
  assert.equal(balance(n),'$'+raw)
 }
 assert.equal(walletBalance(units('1.23456789')-units('0,245')),'$000.98')
 for(const v of [null,undefined,'','bad',-1n])assert.equal(walletBalance(v),'—')
})
