import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog,applySeries} from '../js/cards.js';
import {synergyLinks,deckCode,parseDeckCode} from '../js/deck.js';
import {seriesOf,readCollection,writeCollection,parseDeckLists,deckGaps,deckShelves,championDecks,starterDecks,lowDecks,rootrecordDecks,searchDecks,nextCards,standIns} from '../js/collection.js';
const read=p=>JSON.parse(readFileSync(new URL('../data/'+p,import.meta.url),'utf8'));
const cards=applySeries(parseCatalog(read('cards.json'),{published:true}),read('card-series.json')).cards,data=read('deck-lists.json'),decks=parseDeckLists(data,cards);
const upTo=n=>new Set(cards.filter(c=>seriesOf(c)&&seriesOf(c)<=n).map(c=>c.id));

test('registered decks hold twelve known cards, a source and no duplicate list',()=>{
 assert.ok(decks.length>=20);
 for(const s of data.sources)for(const key of ['title','author','date',...(s.author==='lilpan'?[]:['url'])])assert.ok(s[key],s.id+' '+key);
 assert.equal(new Set(decks.map(d=>[...d.cards].sort().join())).size,decks.length);
 for(const d of decks)assert.deepEqual(new Set(parseDeckCode(deckCode(d.cards),cards).ids),new Set(d.cards),d.id);
 assert.throws(()=>parseDeckLists({sources:data.sources,decks:[{...data.decks[0],cards:data.decks[0].cards.slice(1)}]},cards));
 assert.throws(()=>parseDeckLists({sources:data.sources,decks:[{...data.decks[0],cards:[...data.decks[0].cards.slice(1),'Nobody']}]},cards));
});
test('a summary is one short line, never a copied post',()=>{
 const said=decks.filter(d=>d.summary);assert.ok(said.length>=66);
 for(const d of said)assert.ok(d.summary.length<=80&&!d.summary.includes('\n'),d.name);
});
test('decks written for series 1 to 3 need nothing beyond them',()=>{
 const gaps=deckGaps(decks,upTo(3));
 assert.ok(gaps.filter(g=>g.deck.source.author==='냥꾼유저').every(g=>!g.missing.length));
 assert.ok(gaps.some(g=>g.missing.length>2));
 assert.deepEqual(gaps.map(g=>g.missing.length),gaps.map(g=>g.missing.length).sort((a,b)=>a-b));
});
test('a card that finishes more decks comes first, and stand-ins are owned',()=>{
 const owned=upTo(3);owned.delete('Cosmo');const gaps=deckGaps(decks,owned),next=nextCards(gaps);
 assert.equal(next[0].id,'Cosmo');assert.ok(next[0].decks.length>1);
 const {deck}=gaps.find(g=>g.missing.length===1),other=standIns(deck,owned,cards,synergyLinks(cards));
 assert.ok(other.length);for(const c of other)assert.ok(owned.has(c.id)&&!deck.cards.includes(c.id));
});
test('the saved collection survives bad data and drops unknown cards',()=>{
 assert.equal(readCollection('oops',cards).size,0);assert.equal(readCollection(null,cards).size,0);
 assert.deepEqual(readCollection('{"cards":["Cosmo","Nobody","Cosmo",3]}',cards),new Set(['Cosmo']));
 assert.deepEqual(readCollection(writeCollection(upTo(2)),cards),upTo(2));
});
test('every deck sits in exactly one archetype, current tiers first',()=>{
 const shelves=deckShelves(decks,data.archetypes);
 assert.deepEqual(shelves.map(s=>s.key),data.archetypes);assert.equal(shelves.flatMap(s=>s.decks).length,decks.length);
 for(const s of shelves){const ranks=s.decks.map(d=>d.tier?.week==='2026-12-27'?d.tier.rank:9);assert.deepEqual(ranks,[...ranks].sort());}
 for(const d of decks)assert.ok(d.summary&&(!d.tier||[1,2,3].includes(d.tier.rank)),d.name);
 assert.deepEqual(deckShelves([]),[]);assert.equal(rootrecordDecks(decks).length,54);
 // Beginners rely on this list, so a card of series 4 or 5 must never slip in.
 const low=upTo(3),starter=starterDecks(decks);assert.equal(starter.length,20);for(const d of starter)assert.ok(d.cards.every(id=>low.has(id)),d.id);
});
test('decks are found by name, card and archetype together',()=>{
 const find=q=>searchDecks(decks,q,cards);
 assert.equal(find('').length,decks.length);assert.equal(find('없는이름').length,0);
 assert.ok(find('세라').length&&find('Sera').some(d=>d.cards.includes('Sera')));
 const surfer=find('서퍼').map(d=>/서퍼/.test(d.name+d.archetype));assert.ok(surfer[0]);assert.deepEqual(surfer,[...surfer].sort((a,b)=>b-a));
 const both=find('서퍼 브루드');assert.ok(both.length);for(const d of both)assert.ok(d.cards.includes('Brood')||d.summary.includes('브루드'));
 assert.ok(find('닥터둠').every(d=>JSON.stringify(d).includes('Doom')||/닥터 ?둠/.test(d.summary+d.name)));
});
test('champion decks name the event and the winner, newest first',()=>{
 const list=championDecks(decks);assert.ok(list.length>=6);
 assert.ok(list.every(d=>/우승$/.test(d.source.title)&&d.source.author&&d.source.url.startsWith('https://')));
 assert.deepEqual(list.map(d=>d.source.date),list.map(d=>d.source.date).sort().reverse());
});

test('the newest tier list has every deck with its cards, best tier first',async()=>{
  const {tierDecks}=await import('../js/collection.js'),lists=JSON.parse(readFileSync(new URL('../data/deck-lists.json',import.meta.url),'utf8'));
  const {week,tiers}=tierDecks(lists.decks);
  assert.ok(week);assert.deepEqual(tiers.map(t=>t.rank),[...tiers.map(t=>t.rank)].sort());
  assert.ok(tiers.every(t=>t.decks.length&&t.decks.every(d=>d.tier.week===week&&d.cards.length===12)));
  assert.deepEqual(tierDecks([]),{week:'',tiers:[]});
});

test('every past tier week holds named decks of twelve known cards',async()=>{
 const {weekTiers}=await import('../js/collection.js'),file=read('tier-weeks.json'),known=new Set(cards.map(c=>c.id));
 assert.equal(new Set(file.weeks.map(w=>w.week)).size,file.weeks.length);assert.ok(file.weeks.length>=13);
 for(const w of file.weeks){
  assert.match(w.week,/^\d{4}-\d\d-\d\d$/);assert.match(w.url,/^https:\/\/marvelsnapzone\.com\//);
  for(const d of w.decks){assert.ok(d.name,w.week);assert.ok([0,1,2,3].includes(d.rank),d.name);assert.equal(new Set(d.cards).size,12,d.name);assert.ok(d.cards.every(c=>known.has(c)),d.name);assert.deepEqual(Object.keys(d),['name','rank','cards']);}
  const tiers=weekTiers(w,decks);assert.equal(tiers.reduce((n,t)=>n+t.decks.length,0),w.decks.length);
 }
 // A trending deck has no rank and comes last.
 assert.deepEqual(weekTiers({decks:[{name:'가',rank:0,cards:[]},{name:'나',rank:2,cards:[]}]}).map(t=>t.rank),[2,0]);
});

test('unregistered tier decks join the finder once, under their newest week',async()=>{
 const {weekDecks}=await import('../js/collection.js'),file=read('tier-weeks.json'),extra=weekDecks(file,decks,cards),all=[...decks,...extra];
 assert.ok(extra.length);assert.equal(new Set(all.map(d=>d.id)).size,all.length);
 assert.equal(new Set(all.map(d=>[...d.cards].sort().join())).size,all.length);
 const every=new Set(all.map(d=>[...d.cards].sort().join()));for(const w of file.weeks)for(const d of w.decks)assert.ok(every.has([...d.cards].sort().join()),d.name);
 for(const d of extra){assert.match(d.source.title,/^\d+월 \d+일 티어표 ([123]티어|주목할 덱)$/);assert.equal(d.tier,null);}
 const at=key=>[...key].sort().join();for(const d of extra)assert.equal(d.source.date,file.weeks.filter(w=>w.decks.some(x=>at(x.cards)===at(d.cards))).map(w=>w.week).sort().at(-1));
 const shelves=deckShelves(all,data.archetypes);assert.equal(shelves.at(-1).title,'주차별 티어 덱');assert.equal(shelves.at(-1).decks.length,extra.length);
 assert.deepEqual(weekDecks(null,decks,cards),[]);
});

test('a tier label only sits on the exact twelve cards of that week',()=>{
 const key=list=>[...list].sort().join(),weeks=new Map(read('tier-weeks.json').weeks.map(w=>[w.week,w.decks]));
 for(const d of decks)if(d.tier)assert.equal(weeks.get(d.tier.week)?.find(x=>key(x.cards)===key(d.cards))?.rank,d.tier.rank,d.name);
 const newest=[...weeks.keys()].sort().at(-1);assert.equal(decks.filter(d=>d.tier?.week===newest).length,weeks.get(newest).length);
});

test('low-collection decks sit in two shelves, and the first leans on series 1',()=>{
 const one=lowDecks(decks,1),two=lowDecks(decks,2),first=id=>seriesOf(cards.find(c=>c.id===id))==='1';
 assert.ok(one.length&&two.length);for(const d of [...one,...two])assert.equal(d.source.author,'lilpan');
 const share=list=>list.flatMap(d=>d.cards).filter(first).length/list.flatMap(d=>d.cards).length;assert.ok(share(one)>.7&&share(one)>share(two));
});
