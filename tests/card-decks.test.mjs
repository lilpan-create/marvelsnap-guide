import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decksWith,partners,SHOWN} from '../js/card-decks.js';
const deck=(id,cards,date,tier=null)=>({id,cards,tier,source:{date}});
test('a card shows three decks: the latest tier list by rank, then the newest',()=>{
  const week='2026-12-27',decks=[deck('old',['a'],'2026-06-01'),deck('new',['a'],'2026-12-31'),deck('two',['a'],week,{week,rank:2}),deck('one',['a'],week,{week,rank:1}),deck('spare',['a'],week,{week,rank:1,alternateOf:'one'}),deck('other',['b'],week,{week,rank:1})];
  assert.deepEqual(decksWith(decks,'a').map(d=>d.id),['one','two','new','spare','old']);assert.equal(SHOWN,3);
});
test('partners share at least two decks, and a card found everywhere counts less',()=>{
  const decks=[['a','b','x'],['a','b','x'],['a','c'],['d','x'],['e','x'],['f','x']].map((cards,i)=>deck(i,cards,'2026-12-01'));
  assert.deepEqual(partners(decks,'a'),[{id:'b',count:2},{id:'x',count:2}]);assert.deepEqual(partners(decks,'d'),[]);
});
test('both pages that draw deck rows load their styles',()=>{
  for(const page of ['meta','cards'])assert.match(readFileSync(new URL('../'+page+'.html',import.meta.url),'utf8'),/css\/deck-row\.css/);
});
