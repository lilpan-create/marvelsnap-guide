import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siteMatches,SITE_SEARCH_LIMIT} from '../js/site-search.js';
import {seasonAt,eventState} from '../js/calendar.js';
const read=f=>JSON.parse(readFileSync(new URL('../data/'+f+'.json',import.meta.url),'utf8'));
const now=Date.parse('2026-12-30T22:00:00+09:00');
const data={cards:read('cards').cards,decks:read('deck-lists').decks,modes:read('modes').modes,events:seasonAt(read('season'),now).events};
const find=(q,options={})=>Object.fromEntries(siteMatches(q,data,{now,...options}).map(g=>[g.title,g]));
test('a card name brings the card first, then the decks that hold it',()=>{
  const r=find('헬라');assert.equal(r.카드.items[0].nameEn,'Hela');
  const id=r.카드.items[0].id;assert.ok(!r.덱||r.덱.items.every(d=>d.cards.includes(id)||d.name.includes('헬라')));
  assert.equal(find('onslaught').카드.items[0].nameKo,'온슬로트');assert.equal(find('사이클롭스둠스데이').카드.items[0].id,'CyclopsDoomsday');
});
test('modes and all distinct recurring event occurrences are found',()=>{
  const r=find('드래프트');assert.equal(r.모드.items[0].id,'draft');
  assert.ok(find('드래프트',{limit:Infinity}).일정.items.some(e=>e.id==='draft'));
  const rush=find('hyper cube',{limit:Infinity}).일정.items.filter(e=>e.title==='하이퍼큐브 러시');
  assert.deepEqual(rush.map(e=>e.id),['rush-0103','rush-1216','rush-1207']);
  assert.ok(find('하이퍼큐브').일정&&find('드랍스').일정&&find('twitch').일정);
});
test('active Draft XP first, then upcoming, then recent past; title never removes a date',()=>{
  const events=find('드래프트 XP 수집 이벤트',{limit:Infinity}).일정.items;
  assert.deepEqual(events.map(e=>e.id),['draft-xp-1228','draft-xp-1230','draft-xp-1225','draft-xp-1220']);
  assert.deepEqual(events.map(e=>eventState(e,now)),['active','upcoming','ended','ended']);
  const later=find('드래프트 XP 수집 이벤트',{now:Date.parse('2026-12-31T05:00:00+09:00'),limit:Infinity}).일정.items;
  assert.equal(later[0].id,'draft-xp-1230');
  const duplicate=[...events,events[0]];
  assert.equal(siteMatches('드래프트 XP',{events:duplicate},{now,limit:Infinity})[0].total,4);
});
test('short or unknown queries stay empty; initial preview and total expansion agree',()=>{
  assert.deepEqual(siteMatches('헬',data),[]);assert.deepEqual(siteMatches('  ',data),[]);assert.deepEqual(siteMatches('없는이름입니다',data),[]);
  for(const g of siteMatches('스파이더',data,{now})){
    assert.ok(g.items.length<=SITE_SEARCH_LIMIT);
    const all=find('스파이더',{limit:Infinity})[g.title];assert.equal(all.items.length,g.total);
    assert.deepEqual(g.items,all.items.slice(0,SITE_SEARCH_LIMIT));
  }
  const z=find('자부',{limit:Infinity}).덱;assert.ok(z.total>SITE_SEARCH_LIMIT);assert.equal(z.items.length,z.total);
});
