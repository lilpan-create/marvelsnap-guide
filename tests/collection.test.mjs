import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog,applySeries} from '../js/cards.js';
import {synergyLinks,deckCode,parseDeckCode} from '../js/deck.js';
import {seriesOf,readCollection,writeCollection,parseDeckLists,deckGaps,deckShelves,nextCards,standIns} from '../js/collection.js';
const read=p=>JSON.parse(readFileSync(new URL('../data/'+p,import.meta.url),'utf8'));
const cards=applySeries(parseCatalog(read('cards.json'),{published:true}),read('card-series.json')).cards,data=read('deck-lists.json'),decks=parseDeckLists(data,cards);
const upTo=n=>new Set(cards.filter(c=>seriesOf(c)&&seriesOf(c)<=n).map(c=>c.id));

test('registered decks hold twelve known cards, a source and no duplicate list',()=>{
 assert.ok(decks.length>=20);
 for(const s of data.sources)for(const key of ['title','author','date','url'])assert.ok(s[key],s.id+' '+key);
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
test('every deck can be browsed before a card is picked, newest first',()=>{
 const shelves=deckShelves(decks);
 assert.equal(shelves.flatMap(s=>s.decks).length,decks.length);
 assert.deepEqual(shelves.map(s=>s.key),['starter','rsl','dc']);assert.equal(shelves[1].title,'루트레코드 소개 덱');assert.equal(shelves[1].decks.length,54);
 // Beginners see these first, so a card of series 4 or 5 must never slip in.
 const low=upTo(3);assert.equal(shelves[0].decks.length,20);for(const d of shelves[0].decks)assert.ok(d.cards.every(id=>low.has(id)),d.id);
 for(const s of shelves)assert.deepEqual(s.decks.map(d=>d.source.date),s.decks.map(d=>d.source.date).sort().reverse());
 assert.deepEqual(deckShelves([]),[]);
});
