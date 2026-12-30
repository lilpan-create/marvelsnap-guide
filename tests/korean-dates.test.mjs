import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calendarRange} from '../js/calendar.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const season=JSON.parse(read('data/season.json')),updates=JSON.parse(read('data/updates.json'));
const all=[...season.events,...season.next.events];
test('every event shows a Korean date, never only the date of a US notice',()=>{
 for(const e of all) assert.ok(e.startsAt||e.endsAt||e.kstStartDate,e.id);
 for(const e of all) if(e.endDate) assert.ok(e.endsAt||e.kstEndDate,e.id);
 assert.deepEqual(calendarRange(all.find(e=>e.id==='winterverse')),['2026-12-16','2027-01-11']);
 for(const e of all) assert.doesNotMatch([e.title,e.note,e.timeNote].join(' '),/\bP[SD]?T\b|UTC/,e.id);
});
test('a season always changes on Wednesday at 04:00',()=>{
 for(const at of [season.next.startsAt,...all.filter(e=>e.kind==='시즌').map(e=>e.endsAt)]){
  assert.equal(new Date(at.slice(0,10)+'T00:00:00Z').getUTCDay(),3,at);assert.match(at,/T04:00:00\+09:00$/);
 }
});
test('OTA records and the calendar name the same day',()=>{
 for(const u of updates.entries){const e=all.find(x=>x.id===u.id);if(e)assert.equal(u.date,e.startsAt.slice(0,10));}
});
