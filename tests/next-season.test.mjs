import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seasonAt,eventState,eventStatus,activeEvents} from '../js/calendar.js';
import {homeSeason,activeMainEvent} from '../js/home-summary.js';
const season=JSON.parse(readFileSync(new URL('../data/season.json',import.meta.url),'utf8'));
const at=t=>Date.parse(t+'+09:00');

test('the next season is listed early and takes over at its own start',()=>{
 const before=seasonAt(season,at('2027-01-06T03:59:59')),after=seasonAt(season,at('2027-01-06T04:00:00'));
 assert.equal(before.title,season.title);assert.equal(after.title,season.next.title);
 assert.equal(before.events.length,season.events.length+season.next.events.length);
 assert.equal(homeSeason(after).label,'2027년 1월 시즌');assert.equal(homeSeason(after).theme,'doomsday');
 assert.equal(before.events.find(e=>e.kind==='시즌').id,'season-end');
 assert.equal(after.events.find(e=>e.kind==='시즌').id,'season-end-0202');
 // Only what is still running is carried over.
 assert.deepEqual(after.events.filter(e=>!season.next.events.includes(e)).map(e=>e.id),['winterverse']);
 for(const s of [before,after]) assert.ok(s.mainEventIds.every(id=>s.events.some(e=>e.id===id)));
 assert.equal(seasonAt({title:'x',events:[]}).title,'x');
});
test('dates from before the official notice never read as confirmed',()=>{
 // Patch and OTA dates were announced; everything else is still a forecast.
 const fixed=season.next.events.filter(e=>e.timeBasis==='ota-schedule');
 assert.deepEqual(fixed.map(e=>e.startsAt.slice(0,10)).sort(),['2027-01-13','2027-01-15','2027-01-29']);assert.ok(fixed.every(e=>!e.forecast));
 const rows=season.next.events.filter(e=>e.kind!=='시즌'&&!fixed.includes(e));
 assert.ok(rows.every(e=>e.forecast===true));
 const sanctum=rows.find(e=>e.id==='sanctum'),mid=at('2027-01-16T12:00:00');
 assert.equal(eventStatus(sanctum,at('2027-01-10T12:00:00')).label,'예상');
 assert.equal(eventState(sanctum,mid),'unknown');assert.equal(eventStatus(sanctum,mid).label,'예상일 지남 · 공식 확인 전');
 assert.equal(activeEvents(rows,mid).length,0);assert.equal(activeMainEvent(seasonAt(season,mid),mid),null);
});
