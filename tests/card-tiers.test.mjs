import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('the new card tier list names its writer and holds each 2026 card once',()=>{
 const cards=new Map(JSON.parse(read('data/cards.json')).cards.map(c=>[c.id,c]));
 for(const list of JSON.parse(read('data/card-tiers.json')).lists){
  assert.ok(list.title&&list.author);assert.match(list.date,/^\d{4}-\d\d-\d\d$/);assert.match(list.url,/^https:\/\/gall\.dcinside\.com\//);
  const ids=list.tiers.flatMap(t=>t.cards);assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual(list.tiers.map(t=>t.tier),['S','A','B','C','D']);
  for(const id of ids)assert.match(cards.get(id)?.releasedDate??'',/^2026-/,id);
 }
});
test('the tier list says it is one opinion and the card page leads to it',()=>{
 assert.match(read('meta.html'),/id="card-tiers"[\s\S]*?개인 평가/);assert.match(read('js/card-tiers-page.js'),/승률 통계나 공식 순위가 아닙니다/);
 assert.match(read('cards.html'),/href="\.\/meta\.html\?v=dev#card-tiers"/);
});
