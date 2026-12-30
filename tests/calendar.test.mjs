import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scheduleTone} from '../js/tones.js';
import {calendarRange,calendarMonths,monthDays,eventsOnDay,calendarDay,monthWeeks,weekBands,eventShades,koreaDate} from '../js/calendar.js';
const season=JSON.parse(readFileSync(new URL('../data/season.json',import.meta.url)));
const events=season.events;
const item=id=>events.find(e=>e.id===id);
const ids=day=>eventsOnDay(events,day).map(e=>e.id);
test('calendar spans both months without changing source dates',()=>{
 assert.deepEqual(calendarMonths(events),['2026-12','2027-01']);
 assert.deepEqual(calendarMonths([]),[]);
 assert.equal(events.length,35);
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
test('date-only periods stay inclusive on Korean dates; one-day entries do not extend',()=>{
 assert.deepEqual(calendarRange(item('winterverse')),['2026-12-16','2027-01-11']);
 assert.ok(ids('2027-01-11').includes('winterverse'));
 assert.ok(!ids('2027-01-12').includes('winterverse'));
 assert.ok(!ids('2026-12-29').includes('release-cyclops'));
 assert.ok(ids('2026-12-30').includes('release-cyclops'));
 assert.deepEqual(calendarRange(item('release-cyclops')),['2026-12-30','2026-12-30']);
});
test('selected dates: overlap, cross-month, empty day, no mutation',()=>{
 const before=JSON.stringify(events);
 assert.deepEqual(ids('2026-12-27'),['winterverse','draft','snowbird','draft-xp-1225','sprint-1226']);
 assert.deepEqual(ids('2027-01-03'),['winterverse','draft','new-year']);
 assert.deepEqual(ids('2027-01-31'),[]);
 assert.equal(JSON.stringify(events),before);
});

test('calendar filter and color indicators use the same matched event set',()=>{
 const before=JSON.stringify(events);
 const r=calendarDay(events,'2026-12-30');
 assert.equal(r.items.length,4);
 assert.deepEqual(r.tones,['updates','modes','economy']);
 assert.deepEqual(calendarDay(events,'2026-12-30','updates').items.map(e=>e.id),['release-cyclops']);
 assert.deepEqual(calendarDay(events,'2026-12-30','updates').tones,['updates']);
 assert.equal(calendarDay(events,'2026-12-30','modes').items.length,2);
 assert.equal(calendarDay(events,'2026-12-30','economy').items.length,1);
 assert.equal(JSON.stringify(events),before);
});
test('filters persist by type across month boundaries without altering calendar coverage',()=>{
 assert.equal(calendarDay(events,'2027-01-03','modes').items.length,2);
 assert.equal(calendarDay(events,'2027-01-03','economy').items.length,1);
 assert.deepEqual(calendarDay(events,'2027-01-03','updates'),{items:[],tones:[]});
 assert.deepEqual(calendarDay(events,'2027-01-31'),{items:[],tones:[]});
 assert.deepEqual(calendarMonths(events),['2026-12','2027-01']);
});

test('KST civil day changes at 15:00 UTC; date-only unknown remains a source date',()=>{
 assert.equal(koreaDate(new Date('2026-12-29T14:59:59Z')),'2026-12-29');
 assert.equal(koreaDate(new Date('2026-12-29T15:00:00Z')),'2026-12-30');
 assert.equal(item('team-clash').startsAt,'2026-12-15T04:00:00+09:00');
 assert.equal(item('twitch').endsAt,'2026-12-24T03:59:00+09:00');
 assert.equal(item('winterverse').startsAt,undefined);
 assert.equal(events.filter(e=>e.startsAt||e.endsAt).length,31);
 assert.equal(events.filter(e=>e.timeBasis==='server-reset').length,19);
});
test('approved 5 events only; spans clip at weeks and overlap without collisions',()=>{
 assert.deepEqual(season.mainEventIds,['arena','team-clash','draft','winterverse','twitch']);
 const weeks=monthWeeks('2026-12');
 assert.equal(weeks[0][0],null);
 assert.equal(weeks.flat().filter(Boolean).length,31);
 const all=weeks.flatMap(w=>weekBands(events,w,season.mainEventIds));
 assert.deepEqual(new Set(all.map(b=>b.item.id)),new Set(season.mainEventIds));
 const overlap=weekBands(events,weeks[2],season.mainEventIds);
 assert.equal(overlap.length,4);
 for(const a of overlap)for(const b of overlap)if(a!==b&&a.lane===b.lane)assert.ok(a.to<b.from||b.to<a.from);
 assert.deepEqual(weekBands(events,weeks[0],season.mainEventIds).map(b=>[b.item.id,b.from,b.to,b.continuesAfter]),[['arena',7,7,true]]);
 const january=monthWeeks('2027-01');
 assert.ok(weekBands(events,january[0],season.mainEventIds).some(b=>b.item.id==='draft'&&b.continuesBefore&&b.continuesAfter));
 assert.equal(weekBands(events,january[2],season.mainEventIds)[0].item.id,'winterverse');
 assert.equal(weekBands(events,weeks[2],season.mainEventIds,'updates').length,0);
 assert.deepEqual(new Set(weekBands(events,weeks[2],season.mainEventIds,'economy').map(b=>b.item.id)),new Set(['winterverse','twitch']));
});

test('full event names remain visible on wide mobile bands; only compact pieces use short labels',()=>{
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
 const bands=css.slice(css.indexOf('/* One aligned seven-column grid per week'));
 assert.match(app,/const narrow=to-from<3;/);
 assert.match(app,/make\('span',item.title,'band-full'\)/);
 assert.match(bands,/\.band-compact \.band-full \{ display: none; \}/);
 assert.match(bands,/\.band-compact \.band-short \{ display: inline; \}/);
 assert.doesNotMatch(bands.slice(bands.lastIndexOf('@media'), bands.indexOf('/* Event bands open')), /band-full|band-short/);
 assert.match(bands,/\.schedule-time-source \{[\s\S]*?display: flex;[\s\S]*?margin-block-start: \.25rem;/);
});

test('event stripes are keyboard-accessible buttons sharing event selection, with return to day',()=>{
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 assert.match(app,/make\('button','','calendar-event-band'\)/);
 assert.match(app,/stripe\.addEventListener\('click',\(\)=>showEvent\(item\)\)/);
 assert.match(app,/button\.dataset\.eventId === eventId : button\.dataset\.date === date/);
 assert.match(app,/scheduleList\(\[item\], eventDate\), back/);
 assert.match(app,/showDate\(selected\);\s+grid\.querySelector/);
 assert.match(app,/stripe\.setAttribute\('aria-controls',detail.id\)/);
});

test('V.202 calendar keeps the timing disclosure and 44px mobile day controls',()=>{
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../css/site.css',import.meta.url),'utf8').split('/* V.202')[1].split('/* V.221')[0];
 assert.match(app,/KST · 점선: 시각 미확인/);
 assert.match(app,/일정 표시 및 시각 기준/);
 assert.match(app,/등록 일정은 실제 운영 상태가 아닙니다/);
 assert.match(app,/calendarGrid\.append\(header, typeFilters, calendarHint, weekdays, grid, calendarHelp\)/);
 assert.match(css,/\.calendar-day \{ min-height: 44px/);
 assert.match(css,/\.calendar-filter \{ min-height: 44px/);
 assert.doesNotMatch(css,/line-clamp|text-overflow|overflow:\s*hidden/);
});

test('OTA schedule uses approximate PST conversion on the following KST day only',()=>{
 const ota=JSON.parse(readFileSync(new URL('../data/updates.json',import.meta.url))).entries.filter(e=>e.kind==='밸런스 조정 (OTA)');
 assert.equal(events.filter(e=>e.timeBasis==='ota-schedule').length,2);
 for(const official of ota){
  const event=item(official.id);
  // The source date is the US day; the record already carries the Korean one.
  const day=koreaDate(new Date(event.startDate+'T14:00:00-08:00'));
  assert.equal(official.date,day);
  assert.equal(event.startsAt,day+'T07:00:00+09:00');
  assert.equal(event.url,official.url);
  assert.equal(event.timeBasis,'ota-schedule');
  assert.equal(event.timeSource,'https://marvelsnapzone.com/update-schedule/');
  assert.match(event.timeNote,/예정 시각.*실제 반영 시각/);
  assert.deepEqual(calendarRange(event),[day,day]);
  assert.ok(!ids(event.startDate).includes(event.id));
  assert.ok(calendarDay(events,day,'updates').items.some(e=>e.id===event.id));
  assert.ok(!calendarDay(events,day,'modes').items.some(e=>e.id===event.id));
 }
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 assert.match(app,/ota-schedule' \? '경'/);
 assert.match(app,/신규·OTA/);
});

test('V.225 season calendar uses scoped A concept surfaces without overriding semantic bands',()=>{
 const css=readFileSync(new URL('../css/site.css',import.meta.url),'utf8').split('/* V.225')[1].split('/* V.dev B')[0];
 assert.ok(css);
 assert.match(css,/#season \.calendar-day \{[\s\S]*?background:var\(--ui-card\)/);
 assert.match(css,/#season \.calendar-day\[aria-pressed="true"\] \{[\s\S]*?border-color:var\(--ui-accent\)/);
 assert.match(css,/#season \.calendar-filter\[data-tone\]\[aria-pressed="true"\] \{[\s\S]*?background:var\(--tone-surface\)/);
 assert.match(css,/#season \.schedule-row\[data-tone\] \{ border-inline-start:3px solid var\(--tone-accent\)/);
 assert.match(css,/#season \.calendar-day \{ min-height:44px/);
 assert.doesNotMatch(css,/\.calendar-event-band\s*\{|\.calendar-week\s*\{|overflow:\s*hidden|text-overflow|line-clamp/);
});

test('main events of one type never share a shade in any week, and labels stay readable',()=>{
 const shades=eventShades(season.events,season.mainEventIds);
 for(const month of calendarMonths(season.events))for(const week of monthWeeks(month)){
  const seen=weekBands(season.events,week,season.mainEventIds).map(b=>scheduleTone(b.item.kind)+shades.get(b.item.id));
  assert.equal(new Set(seen).size,seen.length);
 }
 assert.deepEqual([...eventShades([{id:'a',kind:'대회'},{id:'b',kind:'상점'},{id:'c',kind:'대회'}],['a','b','c','gone'])],[['a','0'],['b','0'],['c','1']]);
 const css=readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
 const lum=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 let count=0,ink='';
 for(const [,tone,shade,band,own] of css.matchAll(/#page-season \[data-tone="(\w+)"\](?:\[data-shade="(\d)"\])? \{ --band:(#\w{6});?(?:--band-ink:([^;]+);)? \}/g)){
  if(!shade)ink=own;const l=lum(band),text=ink==='white'?1:lum(ink);
  assert.ok((Math.max(l,text)+.05)/(Math.min(l,text)+.05)>=4.5,tone+(shade??0)+' '+band);count++;
 }
 assert.equal(count,18);
});
