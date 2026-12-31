import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGuides,deckKey,isOldGuide} from '../js/deck-guide.js';
const read=n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url),'utf8'));
const data=read('deck-operations'),decks=read('deck-lists').decks;
test('every write-up belongs to one registered deck',()=>{
  const names=new Map(decks.map(d=>[deckKey(d.cards),d.name]));
  assert.equal(parseGuides(data).size,data.operations.length);
  for(const g of data.operations)assert.equal(names.get(deckKey(g.cards)),g.name);
});
test('a write-up has steps, a dated source and the same ending as deck summaries',()=>{
  for(const g of data.operations){
    assert.ok(g.steps.length>=1&&g.steps.length<=5,g.name);
    for(const s of [...g.steps,...(g.caution?[g.caution]:[])])assert.match(s,/(?<!니)다\.$/,g.name+': '+s);
    assert.match(g.source.url,/^https:\/\/gall\.dcinside\.com\//);assert.match(g.source.date,/^\d{4}-\d\d-\d\d$/);assert.ok(g.source.author);
  }
});
test('a write-up over ninety days old is marked, and a broken file shows none',()=>{
  const now=new Date('2026-12-31T12:00:00+09:00');
  assert.equal(isOldGuide('2026-06-29',now),true);assert.equal(isOldGuide('2026-12-01',now),false);
  assert.equal(parseGuides(null).size,0);assert.equal(parseGuides({operations:[{cards:['a'],steps:[]}]}).size,0);
});
