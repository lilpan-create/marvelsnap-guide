import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {eventStatus,upcomingEvents} from '../js/calendar.js';
import {orderModes} from '../js/modes-page.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {modes,verifiedAt}=JSON.parse(read('data/modes.json')),{events}=JSON.parse(read('data/season.json'));
const cards=new Set(JSON.parse(read('data/cards.json')).cards.map(c=>c.id));
const event=id=>events.find(e=>e.id===id),at=s=>Date.parse(s+'+09:00');

test('every mode summary is short, dated and sourced',()=>{
 assert.match(verifiedAt,/^\d{4}-\d{2}-\d{2}$/);
 assert.equal(new Set(modes.map(m=>m.id)).size,modes.length);
 for(const m of modes){
  for(const key of ['id','name','nameEn','summary','basis'])assert.ok(m[key]?.trim(),m.id+' '+key);
  assert.ok(m.facts.length>=4&&m.facts.length<=6&&m.tips.length>=2&&m.tips.length<=4,m.id);
  for(const f of m.facts)assert.ok(f.label&&f.value&&f.value.length<=60,m.id+' '+f.label);
  assert.ok(m.sources.length);for(const s of m.sources)assert.match(s.url,/^https:\/\/(marvelsnap\.com|marvelsnap\.helpshift\.com|gall\.dcinside\.com)\//);
  assert.match(m.basis,/20\d{2}년/,m.id);
 }
});
test('calendar links lead to an existing mode summary and catalog card',()=>{
 for(const e of events){if(e.mode)assert.ok(modes.some(m=>m.id===e.mode),e.id);if(e.card)assert.ok(cards.has(e.card),e.id);}
 for(const e of events.filter(e=>e.kind==='게임 모드'))assert.ok(e.mode,e.id);
});
test('a mode that is on now comes first',()=>{
 assert.equal(orderModes(modes,events,at('2026-12-06T12:00:00'))[0].id,'arena');
 assert.equal(orderModes(modes,events,at('2026-12-30T12:00:00'))[0].id,'draft');
 assert.deepEqual(orderModes(modes,events,at('2027-02-01T12:00:00')).map(m=>m.id),modes.map(m=>m.id));
});
test('releases are not called unconfirmed or ended',()=>{
 const label=(id,t)=>eventStatus(event(id),at(t)).label;
 assert.equal(label('release-cyclops','2026-12-29T12:00:00'),'예정');
 assert.equal(label('release-cyclops','2026-12-30T07:00:00'),'출시됨');
 assert.equal(label('release-cyclops','2027-01-02T07:00:00'),'출시됨');
 assert.equal(label('ota-2026-12-17','2026-12-18T09:00:00'),'오늘 적용 예정');
 assert.equal(label('ota-2026-12-17','2026-12-19T09:00:00'),'적용됨');
 assert.equal(label('draft','2026-12-30T07:00:00'),'진행 중 · D-4');
 assert.equal(label('draft','2027-01-04T07:00:00'),'종료');
 assert.equal(label('winterverse','2026-12-30T07:00:00'),'기간 중 · 시각 미확인');
 assert.equal(label('winterverse','2026-12-15T07:00:00'),'예정');
 assert.equal(label('winterverse','2026-12-16T07:00:00'),'시각 미확인');
 assert.equal(label('season-end','2026-12-30T07:00:00'),'D-7');
 assert.equal(label('season-end','2027-01-06T02:00:00'),'오늘 종료');
 assert.equal(label('season-end','2027-01-06T05:00:00'),'종료');
});
test('next events are the nearest ones not started yet',()=>{
 assert.deepEqual(upcomingEvents(events,at('2026-12-30T07:00:00')).map(e=>e.id),['draft-xp-1230','new-year','rush-0103']);
});
