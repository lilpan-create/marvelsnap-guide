import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog} from '../js/cards.js';
import {deckCode,longDeckCode,synergyLinks} from '../js/deck.js';
import {validComparisonDeck,pastedComparisonDeck,compareDecks,comparisonHash,readComparisonHash,compareHref} from '../js/deck-compare.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {cards}=parseCatalog(JSON.parse(read('data/cards.json')),{published:true});
const a=['AntMan','Agent13','Quinjet','Angela','Okoye','Armor','Falcon','Mystique','Lockjaw','KaZar','DevilDinosaur','Thanos'];
const b=[...a.slice(0,10),'Deadpool','Carnage'];
test('composition ignores order and deck titles, unique IDs are counted once',()=>{
 const same=compareDecks(a,[...a].reverse(),cards);
 assert.equal(same.common.length,12);assert.equal(same.aOnly.length,0);assert.equal(same.bOnly.length,0);
 const diff=compareDecks(a,b,cards);
 assert.equal(diff.common.length,10);
 assert.deepEqual(new Set(diff.aOnly.map(c=>c.id)),new Set(a.slice(10)));
 assert.deepEqual(new Set(diff.bOnly.map(c=>c.id)),new Set(b.slice(10)));
 assert.equal(diff.a.curve.reduce((s,n)=>s+n,0),12);assert.equal(diff.b.curve.reduce((s,n)=>s+n,0),12);
 assert.equal(diff.a.average,a.reduce((s,id)=>s+cards.find(c=>c.id===id).cost,0)/12);
 assert.deepEqual(compareDecks(b,a,cards).aOnly,diff.bOnly);
});
test('strict validation rejects unknown, duplicate, short and oversized decks',()=>{
 for(const ids of [a.slice(1),[...a,'Deadpool'],[...a.slice(1),'UNKNOWN'],[...a.slice(1),a[1]],null])assert.throws(()=>validComparisonDeck(ids,cards));
 assert.deepEqual(validComparisonDeck(a.map(v=>v.toLowerCase()),cards),a);
 for(const text of ['nonsense',btoa('Thns6'),longDeckCode(a,'same').slice(0,-20),'#deck='+a.slice(1).join('.'),'#deck='+[...a,'Deadpool'].join('.'),btoa(JSON.stringify({Cards:[...a,'Deadpool'].map(CardDefId=>({CardDefId}))}))])assert.throws(()=>pastedComparisonDeck(text,cards));
 assert.deepEqual(pastedComparisonDeck(deckCode(a),cards),a);
 assert.deepEqual(pastedComparisonDeck(longDeckCode(b,'same'),cards),b);
});
test('exact two-sided share including identical titles and selected source IDs',()=>{
 const hash=comparisonHash({name:'같은 덱',cards:a,sourceId:'one'},{name:'같은 덱',cards:b,sourceId:'two'});
 const [x,y]=readComparisonHash(hash,cards);assert.deepEqual(x,{cards:a,name:'같은 덱',sourceId:'one'});assert.deepEqual(y,{cards:b,name:'같은 덱',sourceId:'two'});
 assert.equal(readComparisonHash('#a=Unknown',cards)[0].error.length>0,true);
 assert.equal(readComparisonHash(compareHref(a,'덱').split('#')[1],cards)[1],null);
});
test('only recorded within-deck synergy pairs that actually change are shown',()=>{
 const links=synergyLinks(cards),result=compareDecks(a,b,cards,links);
 for(const [rows,own,other] of [[result.synergyA,a,b],[result.synergyB,b,a]]){
   assert.equal(new Set(rows.map(r=>r.ids.join('.'))).size,rows.length);
   for(const row of rows){const [x,y]=row.ids;assert.ok(own.includes(x)&&own.includes(y));assert.ok(!other.includes(x)||!other.includes(y));assert.ok(links.get(x)?.has(y)||links.get(y)?.has(x));}
 }
 assert.deepEqual(compareDecks(a,a,cards,links).synergyA,[]);
});
test('all five entry points use the existing shared preview and version convention',()=>{
 assert.match(read('index.html'),/deck-compare\.html\?v=dev/);
 for(const p of ['deck-page','deck-row','app','my-decks-page'])assert.match(read('js/'+p+'.js'),/compareHref/);
 const page=read('js/deck-compare-page.js');assert.match(page,/selectedDeckCard\(card,\{comparison:true\}\)/);
 assert.doesNotMatch(page,/localStorage\.setItem|fetch\([^)]*method:/);
 assert.match(read('deck-compare.html'),/card-preview\.css\?v=dev/);
 assert.match(read('css/deck-compare.css'),/\.compare-page \.deck-panel \{ position:static;max-height:none;overflow:visible;/);
 assert.match(read('css/deck-compare.css'),/:root\[data-theme="light"\] \.compare-page \.compare-check input\[type="checkbox"\]/);
});
