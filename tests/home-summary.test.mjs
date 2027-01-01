import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {homeSeason,newsRows,latestWeekly,latestNotice,activeMainEvent,shortDate} from '../js/home-summary.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const season=JSON.parse(read('data/season.json')), weekly=JSON.parse(read('data/weekly-decks.json')), notices=JSON.parse(read('data/updates.json'));
test('hero reads the registered season title; switches art for any other season',()=>{
 assert.deepEqual(homeSeason(season),{label:'2026년 12월 시즌',title:'Doomsday: Unleashed',poster:true,theme:'doomsday'});
 // The page starts in the registered season's look, so it does not flash another color.
 assert.ok(read('index.html').includes('data-season="'+homeSeason(season).theme+'"'));
 const look=read('css/season-doomsday.css');
 assert.ok([...look.matchAll(/^[#.][^{]+\{/gm)].every(m=>m[0].includes('[data-season="doomsday"]')));
 assert.match(look,/prefers-reduced-motion:reduce/);assert.doesNotMatch(look,/infinite/);
 assert.equal(homeSeason({title:'2027년 1월 · Next Season'}).poster,false);
 assert.equal(homeSeason({title:'2027년 1월 · Next Season'}).theme,'');
 assert.equal(homeSeason({title:'2027년 1월 · Doomsday: Reckoning'}).theme,'doomsday');
 assert.equal(homeSeason(null).title,'마블스냅 통합 가이드');
 assert.ok(existsSync(new URL('../assets/banners/season-doomsday.jpg',import.meta.url)));
});
test('weekly preview is derived from the ranked archive, newest report and first tier only',()=>{
 const summary=latestWeekly(weekly); const report=weekly.reports.find(r=>r.date==='2026-12-28');
 assert.equal(summary.date,report.date); assert.equal(summary.season,report.season); assert.equal(summary.source,report.sourceName);
 assert.deepEqual(summary.decks,report.decks.filter(d=>d.tier===1).slice(0,2).map(d=>d.name));
 assert.equal(latestWeekly(null),null);
});
test('latest notice dates derive from each notice type, no fallback made-up date',()=>{
 assert.equal(latestNotice(notices,'밸런스 조정 (OTA)'),'2026-12-18');
 assert.equal(latestNotice(notices,'클라이언트 패치'),'2026-12-16');
 assert.equal(latestNotice(notices,'other'),null); assert.equal(shortDate('2026-12-17'),'12.17');
});
test('event preview only uses explicit active scheduled timestamps; never date-only estimates',()=>{
 assert.equal(activeMainEvent(season,Date.parse('2026-12-28T12:00:00+09:00')).id,'draft');
 assert.equal(activeMainEvent(season,Date.parse('2027-01-03T04:00:00+09:00')),null);
 assert.equal(activeMainEvent({mainEventIds:['fake'],events:[{id:'fake',startDate:'2026-12-01',endDate:'2027-01-01'}]},Date.parse('2026-12-28')),null);
});
test('home layout preserves core controls and five bottom destinations',()=>{
 const html=read('index.html'); const app=read('js/app.js'); const css=read('css/site.css');
 assert.match(html,/id="page-home"[^>]*>\s*<section class="hero season-hero"/);
 for(const id of ['hero-image','hero-season','home-title','home-event','home-news-list','updates','season-content','season-links','query','personal']) assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 // Existing blocks remain in order; the season player and highlights sit before dated news.
 const home=html.slice(html.indexOf('id="page-home"'),html.indexOf('id="page-season"'));
 assert.deepEqual([...home.matchAll(/^<(?:section|nav|details)[^>]*class="([^" ]+)/gm)].map(m=>m[1]),['hero','home-menu','comic-panel','official-video','comic-panel','comic-panel']);
 assert.deepEqual([...home.matchAll(/<li><a href="([^"]+)"/g)].map(m=>m[1]),['./my-decks.html?v=dev','./deck.html?v=dev','./cards.html?v=dev','#guides=beginner']);
 assert.match(html,/class="header-search" href="#guides" aria-label="공략 검색"/);
 assert.match(app,/data-bottom-link/);assert.match(app,/loadData\('weekly-decks'\)/);
 // The tier line on the home page comes from the list the tier page shows.
 assert.match(app,/loadData\('deck-lists'\)\.then\(showTierNews\)/);
 assert.match(css,/\.mobile-tabs \{[\s\S]*?grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
});

test('news keeps every notice and fills the rest with the newest guides',()=>{
 const updates=[{tag:'OTA',date:'2026-12-17'},{tag:'패치',date:'2026-12-15'}],weekly=[{tag:'덱',date:'2026-12-28'}],guides=['2026-12-01','2026-12-29','2026-12-20','2026-12-25'].map(date=>({tag:'공략',date}));
 assert.deepEqual(newsRows({updates,weekly,guides},5).map(r=>r.date),['2026-12-29','2026-12-28','2026-12-25','2026-12-17','2026-12-15']);
 assert.deepEqual(newsRows({}),[]);
});
