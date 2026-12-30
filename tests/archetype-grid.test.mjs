import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {weekShelves} from '../js/collection.js';
import {ART,rowEnd} from '../js/archetype-grid.js';
test('every archetype in the deck data has its own picture',()=>{
  const {archetypes}=JSON.parse(readFileSync(new URL('../data/deck-lists.json',import.meta.url)));
  assert.deepEqual([...ART].sort(),[...archetypes].sort());assert.ok(existsSync(new URL('../assets/archetypes.webp',import.meta.url)));
  assert.match(readFileSync(new URL('../css/my-decks.css',import.meta.url),'utf8'),new RegExp('100% / '+(ART.length-1)+'\\).*'+ART.length*100+'%'));
});
test('a list opens after the last tile of its row',()=>{
  assert.deepEqual([0,3,4,17,18].map(i=>rowEnd(i,19)),[3,3,7,18,18]);
});
test('weekly decks split by week, newest first, and none is lost',()=>{
  const decks=['2026-12-13','2026-12-27','2026-12-13'].map((date,i)=>({id:i,source:{date}})),shelves=weekShelves(decks);
  assert.deepEqual(shelves.map(s=>[s.title,s.decks.length]),[['12월 27일 티어표',1],['12월 13일 티어표',2]]);
});
