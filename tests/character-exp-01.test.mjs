import test from 'node:test'
import assert from 'node:assert/strict'
import {validProgression} from '../js/characters/spirit/progression.js'
const row={level:1,maxLevel:100,total:20,xp:20,next:100,revision:1,color:'#369bc4',badgeColor:'#b58a40'}
test('safe authoritative XP snapshots',()=>{
 assert.equal(validProgression(row),true)
 for(const change of [{level:0},{xp:100},{color:'red'},{next:0},{revision:-1},{total:1},{level:101}])assert.equal(!!validProgression({...row,...change}),false)
 assert.equal(validProgression({...row,level:100,next:0,xp:0}),true)
})
