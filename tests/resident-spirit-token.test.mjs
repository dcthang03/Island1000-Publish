import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const source=await readFile(new URL('../js/characters/spirit/token-format.js',import.meta.url),'utf8')
const {unitsToTokens,tokensToUnits,formatTokens,tokenMode}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
test('one vessel is 1 million tokens; precision preserved',()=>{
 assert.equal(unitsToTokens('100.00000000'),'1000000')
 assert.equal(unitsToTokens('600'),'6000000')
 assert.equal(unitsToTokens('35.12345678'),'351234.5678')
 assert.equal(unitsToTokens('0.00010000'),'1')
 assert.equal(tokensToUnits('1'),'0.0001')
 assert.equal(tokensToUnits('1000000'),'100')
 assert.equal(tokensToUnits('500000'),'50')
 assert.equal(tokensToUnits('1.1'),'')
 assert.equal(formatTokens('100'),'1.000.000 Spirit Token')
 assert.equal(tokenMode({tokenCapacity:1000000}),true)
 assert.equal(tokenMode({}),false)
})
