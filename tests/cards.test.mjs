import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog,parseLocal,selectCards,filterOptions,displayValue} from '../js/cards.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fixture={schemaVersion:1,kind:'private-card-catalog',cards:[
{id:'zero',nameKo:'테스트 A',nameEn:'Test A',aliases:['별칭'],cost:0,power:-2,series:'5',tags:['출현'],roles:['tech'],effectSummary:'테스트 효과'},
{id:'blank',nameKo:'테스트 B',cost:null,power:null},
{id:'two',nameKo:'테스트 C',cost:2,power:0}]};
test('blank stats preserve zero and negative values',()=>{
 const {cards}=parseLocal(fixture);assert.deepEqual(cards.map(c=>[c.cost,c.power]),[[0,-2],[null,null],[2,0]]);
 assert.equal(displayValue(null),'');assert.equal(displayValue(0),'0');assert.equal(displayValue(-2),'-2');
});
test('search, exact filters, missing values sorted last',()=>{
 const {cards}=parseLocal(fixture);
 for(const query of ['테스트 A','test a','별칭','효과','테크'])assert.equal(selectCards(cards,{query})[0].id,'zero');
 assert.deepEqual(selectCards(cards,{cost:'0'}).map(c=>c.id),['zero']);
 assert.deepEqual(selectCards(cards,{power:'0'}).map(c=>c.id),['two']);
 assert.equal(selectCards(cards,{tag:'출현',role:'tech',series:'5'}).length,1);
 assert.deepEqual(selectCards(cards,{sort:'power'}).map(c=>c.id),['zero','two','blank']);
 assert.deepEqual(filterOptions(cards).cost,['0','2']);assert.deepEqual(filterOptions(cards).power,['-2','0']);
});
test('reject malformed, duplicate, unlicensed public cards',()=>{
 assert.throws(()=>parseLocal({...fixture,cards:[{...fixture.cards[0],cost:'0'}]}));
 assert.throws(()=>parseLocal({...fixture,cards:[fixture.cards[0],{...fixture.cards[0],id:'ZERO'}]}));
 const input={...fixture,kind:'published-card-catalog'};
 assert.throws(()=>parseCatalog(input,{published:true}));
 const approved={...fixture.cards[0],source:'test source',observedDate:'2026-12-27',rights:{basis:'own',evidence:'test evidence',verifiedAt:'2026-12-27'}};
 assert.equal(parseCatalog({...input,cards:[approved]},{published:true}).cards.length,1);
 assert.throws(()=>parseCatalog({...input,cards:[{...approved,rights:{...approved.rights,basis:'unknown'}}]},{published:true}));
});
test('conflicting reconciliation values remain blank',()=>{
 const input={status:'private_reconciliation_not_publishable',cards:[{cardId:'test',baselineRows:[{fields:{'비용':0}},{fields:{'비용':2}}]}]};
 assert.equal(parseLocal(input).cards[0].cost,null);
});
test('public data contains no private card material; page and home link exist',()=>{
 assert.equal(parseCatalog(JSON.parse(read('data/cards.json')),{published:true}).cards.length,0);
 const page=read('cards.html');assert.match(page,/V\.202/);assert.doesNotMatch(page,/미완성|진척도/);
 assert.match(read('index.html'),/href="\.\/cards\.html\?v=202" data-tone="tools"/);
 assert.match(read('tests/cards-viewport.html'),/width="320"/);assert.match(read('tests/cards-viewport.html'),/width="390"/);
});
