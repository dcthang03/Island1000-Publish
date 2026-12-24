import {test} from 'node:test'
import assert from 'node:assert/strict'
import '../js/money.js'
const {money,units,balance}=globalThis.islandMoney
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
