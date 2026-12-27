import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calendarRange,calendarMonths,monthDays,eventsOnDay} from '../js/calendar.js';
const season=JSON.parse(readFileSync(new URL('../data/season.json',import.meta.url)));
const events=season.events;
const item=id=>events.find(e=>e.id===id);
const ids=day=>eventsOnDay(events,day).map(e=>e.id);
test('calendar spans both months without changing source dates',()=>{
 assert.deepEqual(calendarMonths(events),['2026-12','2027-01']);
 assert.deepEqual(calendarMonths([]),[]);
 assert.equal(events.length,32);
});
test('month grid uses Sunday first, handles leap years and year transitions',()=>{
 assert.equal(monthDays('2026-12').blanks,2);
 assert.equal(monthDays('2026-12').days.length,31);
 assert.equal(monthDays('2027-01').blanks,5);
 assert.equal(monthDays('2024-02').days.length,29);
 assert.equal(monthDays('2027-02').days.length,28);
});
test('explicit KST timestamps and only known single boundary days take precedence',()=>{
 assert.deepEqual(calendarRange(item('draft')),['2026-12-18','2027-01-03']);
 assert.deepEqual(calendarRange(item('arena-shop')),['2026-12-14','2026-12-14']);
 assert.deepEqual(calendarRange(item('draft-shop')),['2027-01-05','2027-01-05']);
 assert.ok(!ids('2026-12-17').includes('draft'));
 assert.ok(ids('2027-01-03').includes('draft'));
 assert.ok(!ids('2027-01-04').includes('draft'));
});
test('date-only periods stay inclusive on published dates; one-day entries do not extend',()=>{
 assert.deepEqual(calendarRange(item('winterverse')),['2026-12-15','2027-01-10']);
 assert.ok(ids('2027-01-10').includes('winterverse'));
 assert.ok(!ids('2027-01-11').includes('winterverse'));
 assert.ok(ids('2026-12-29').includes('release-cyclops'));
 assert.ok(!ids('2026-12-30').includes('release-cyclops'));
});
test('selected dates: overlap, cross-month, empty day, no mutation',()=>{
 const before=JSON.stringify(events);
 assert.deepEqual(ids('2026-12-27'),['winterverse','draft','snowbird','sprint-1226']);
 assert.deepEqual(ids('2027-01-03'),['winterverse','draft','new-year','rush-0103']);
 assert.deepEqual(ids('2027-01-31'),[]);
 assert.equal(JSON.stringify(events),before);
});
