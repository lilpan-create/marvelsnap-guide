import test from 'node:test';
import assert from 'node:assert/strict';
import {eventState, eventDDay, ddayLabel, timeLeft, activeEvents, sortByEventState, dayCount, weekDates, koreaDate, knownInstant, monthShift} from '../js/calendar.js';
import { activeMainEvent, latestWeekly } from '../js/home-summary.js';
import { seasonDateFromHash, pageRoute } from '../js/navigation.js';
import {readFileSync} from 'node:fs';
const ms=s=>Date.parse(s);
const event={id:'draft',title:'드래프트',startDate:'2026-12-17',endDate:'2027-01-02',startsAt:'2026-12-18T05:00:00+09:00',endsAt:'2027-01-03T04:59:00+09:00'};
test('KST D-day is a civil day difference across December/January',()=>{
  assert.equal(eventDDay(event,ms('2026-12-29T00:00:00+09:00')),5);
  assert.equal(ddayLabel(event,ms('2026-12-31T23:59:59+09:00')),'D-3');
  assert.equal(ddayLabel(event,ms('2027-01-01T00:00:00+09:00')),'D-2');
});
test('same-day deadline shows 오늘 종료 just before instant',()=>{
  const before=ms(event.endsAt)-1;
  assert.equal(eventState(event,before),'active');
  assert.equal(eventDDay(event,before),0);
  assert.equal(ddayLabel(event,before),'오늘 종료');
  assert.ok(timeLeft(event,before).soon);
});
test('at and after exact timestamp no longer active or deadline label',()=>{
  for(const now of [ms(event.endsAt),ms(event.endsAt)+1]){
    assert.equal(eventState(event,now),'ended');
    assert.equal(eventDDay(event,now),null);
    assert.equal(ddayLabel(event,now),'');
    assert.deepEqual(activeEvents([event],now),[]);
    assert.equal(timeLeft(event,now),null);
  }
});
test('date-only and missing boundary does not invent an active instant',()=>{
  const e={id:'w',startDate:'2026-12-15',endDate:'2027-01-10'};
  const now=ms('2026-12-29T20:00:00+09:00');
  assert.equal(eventState(e,now),'unknown');assert.equal(eventDDay(e,now),null);
  assert.equal(timeLeft(e,now),null);assert.equal(knownInstant('2026-12-29T05:00'),null);
  assert.equal(eventState({...e,startsAt:'2026-12-15T05:00:00+09:00'},now),'unknown');
  assert.equal(eventState(e,ms('2027-01-11T00:00:00+09:00')),'ended');
});
test('active events earliest-end first, main ids only for burst, empty returns null',()=>{
  const now=ms('2026-12-29T20:00:00+09:00');
  const other={...event,id:'xp',endsAt:'2026-12-31T04:00:00+09:00'};
  const unknown={id:'unknown',startDate:'2026-12-01',endDate:'2027-01-10'};
  assert.deepEqual(activeEvents([unknown,event,other],now).map(e=>e.id),['xp','draft']);
  assert.equal(activeMainEvent({mainEventIds:['draft'],events:[other,event]},now).id,'draft');
  assert.equal(activeMainEvent({mainEventIds:['unknown'],events:[unknown]},now),null);
  assert.deepEqual(activeEvents([],now),[]);
});
test('start boundary and event ordering',()=>{
  const upcoming={...event,id:'future',startsAt:'2027-01-05T00:00:00+09:00',endsAt:'2027-01-06T00:00:00+09:00'};
  const past={...event,id:'past',endsAt:'2026-12-20T00:00:00+09:00'};
  const unknown={id:'unknown',startDate:'2026-12-15',endDate:'2027-01-10'};
  assert.equal(eventState(event,ms(event.startsAt)-1),'upcoming');
  assert.equal(eventState(event,ms(event.startsAt)),'active');
  assert.deepEqual(sortByEventState([past,unknown,upcoming,event],ms('2026-12-29T12:00:00+09:00')).map(e=>e.id),['draft','future','unknown','past']);
});
test('today counts only unfinished events, other days keep the full record',()=>{
  const now=ms('2026-12-29T20:00:00+09:00');
  const over={...event,id:'over',endsAt:'2026-12-29T04:00:00+09:00'};
  const unknown={id:'unknown',startDate:'2026-12-15',endDate:'2027-01-10'};
  assert.deepEqual(dayCount([event,over,unknown],'2026-12-29',now),{count:2,ended:1,label:'2건 · 종료 1건'});
  assert.equal(dayCount([event,over],'2026-12-29',ms(over.endsAt)-1).label,'2건');
  assert.equal(dayCount([event,over],'2026-12-28',now).label,'2건');
  assert.equal(dayCount([],'2026-12-29',now).label,'0건');
});
test('KST Sunday-Saturday week and deep link date selection cross year',()=>{
  assert.equal(koreaDate(new Date('2026-12-31T15:00:00Z')),'2027-01-01');
  assert.deepEqual(weekDates('2027-01-01'),['2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02']);
  assert.equal(monthShift('2026-12',1),'2027-01');
  assert.equal(monthShift('2027-01',-1),'2026-12');
  assert.equal(pageRoute('#season=2027-01-03'),'season');
  assert.equal(seasonDateFromHash('#season=2027-01-03'),'2027-01-03');
  assert.equal(seasonDateFromHash('#season=2027-02-30'),null);
  assert.equal(pageRoute('#personal'),'guides');
});
test('latest ranked home tier 1 retains individual original URLs, never relabels tier 2',()=>{
  const data=JSON.parse(readFileSync(new URL('../data/weekly-decks.json',import.meta.url),'utf8'));
  const summary=latestWeekly(data);
  assert.deepEqual(summary.tierOne,data.reports[0].decks.filter(d=>d.tier===1).slice(0,2));
  const onlyTierTwo={reports:[{...data.reports[0],decks:[{name:'T2',tier:2,url:'https://example.com'}]}]};
  assert.deepEqual(latestWeekly(onlyTierTwo).tierOne,[]);
});

test('the gauge shows time left on one scale, so what ends sooner is always shorter',()=>{
  const now=Date.parse('2026-12-30T14:46:00+09:00');
  const short={startsAt:'2026-12-29T04:00:00+09:00',endsAt:'2026-12-31T04:00:00+09:00'},long={startsAt:'2026-12-18T05:00:00+09:00',endsAt:'2027-01-03T04:59:00+09:00'};
  const a=timeLeft(short,now),b=timeLeft(long,now);
  assert.ok(a.value<b.value);assert.equal(a.label,'13시간 남음');assert.equal(a.soon,true);
  assert.equal(b.label,'D-4');assert.equal(b.soon,false);assert.equal(Math.round(b.value),51);
  assert.equal(timeLeft({endsAt:'2027-01-30T04:00:00+09:00'},now).value,100);
  assert.equal(timeLeft(short,Date.parse('2026-12-31T03:59:30+09:00')).label,'1분 남음');
});
