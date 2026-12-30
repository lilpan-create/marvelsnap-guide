import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>JSON.parse(readFileSync(new URL('../data/'+f+'.json',import.meta.url),'utf8'));
const cards=new Map(read('cards').cards.map(c=>[c.id,c])),ota=read('updates').entries.filter(e=>e.kind.includes('OTA')).sort((a,b)=>b.date.localeCompare(a.date));
test('every OTA lists its changed cards, each once and by its catalog name',()=>{
 for(const e of ota){
  assert.ok(e.changes?.length,e.id);assert.equal(new Set(e.changes.map(c=>c.name)).size,e.changes.length);
  for(const c of e.changes)if(c.card){assert.equal(cards.get(c.card)?.nameKo,c.name);if(c.from)assert.match(c.from+' '+c.to,/^\d+\/-?\d+ \d+\/-?\d+$/);}
 }
});
test('the catalog carries the latest change of each card',()=>{
 const seen=new Set();
 for(const e of ota)for(const c of e.changes){if(!c.card||!c.to||seen.has(c.card))continue;seen.add(c.card);const k=cards.get(c.card);assert.equal(k.cost+'/'+k.power,c.to,c.name);}
 assert.ok(seen.size>=20);
});
