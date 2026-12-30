import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siteMatches} from '../js/site-search.js';
const read=f=>JSON.parse(readFileSync(new URL('../data/'+f+'.json',import.meta.url),'utf8'));
const data={cards:read('cards').cards,decks:read('deck-lists').decks,modes:read('modes').modes,events:read('season').events};
const find=q=>Object.fromEntries(siteMatches(q,data).map(g=>[g.title,g]));
test('a card name brings the card first, then the decks that hold it',()=>{
  const r=find('헬라');assert.equal(r.카드.items[0].nameEn,'Hela');
  const id=r.카드.items[0].id;assert.ok(!r.덱||r.덱.items.every(d=>d.cards.includes(id)||d.name.includes('헬라')));
  assert.equal(find('onslaught').카드.items[0].nameKo,'온슬로트');assert.equal(find('사이클롭스둠스데이').카드.items[0].id,'CyclopsDoomsday');
});
test('modes and events are found, repeats of one event once',()=>{
  const r=find('드래프트');assert.equal(r.모드.items[0].id,'draft');assert.ok(r.일정.items.some(e=>e.id==='draft'));
  assert.equal(find('hyper cube').일정.items.filter(e=>e.title==='하이퍼큐브 러시').length,1);
  // Both names find the event.
  assert.ok(find('하이퍼큐브').일정&&find('드랍스').일정&&find('twitch').일정);
});
test('short or unknown queries stay empty and lists are capped',()=>{
  assert.deepEqual(siteMatches('헬',data),[]);assert.deepEqual(siteMatches('  ',data),[]);assert.deepEqual(siteMatches('없는이름입니다',data),[]);
  assert.ok(siteMatches('스파이더',data).every(g=>g.items.length<=5));
});
