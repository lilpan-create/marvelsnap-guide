import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateMeta,compareRecord,sortRecords} from '../js/meta.js';
const filters={rank:'fixture rank',collection:'fixture collection',region:'fixture region',population:'fixture matches',archetypeDefinition:'fixture definition'};
const cards=Array.from({length:12},(_,i)=>'SyntheticCard'+(i+1));
// Synthetic test data only; never loaded by the public archive.
const record=(over={})=>({
  id:'test-week-2',sourceId:'synthetic',sourceName:'Synthetic test fixture',sourceUrl:null,
  rights:{basis:'own',evidence:'SYNTHETIC TEST FIXTURE, NOT ACTUAL GAME STATISTICS',verifiedAt:'2026-12-20'},
  periodStart:'2026-12-14',periodEnd:'2026-12-20',mode:'ranked',filters:{...filters},patch:'test-patch',
  archetypeId:'synthetic-deck',archetype:'Synthetic deck',tier:'A',sampleSize:100,
  winRate:53,averageCubes:0.25,playRate:10,cards:[...cards],deckCode:null,observations:null,analysis:null,...over
});
const prior=(over={})=>record({id:'test-week-1',periodStart:'2026-12-07',periodEnd:'2026-12-13',winRate:50,averageCubes:0.1,playRate:12,tier:'B',cards:[...cards.slice(0,11),'SyntheticOldCard'],...over});
const data=(...records)=>({schemaVersion:1,records});
const validate=(...r)=>validateMeta(data(...r),'2026-12-27');
test('empty catalog and checked-in authorized catalog are valid',()=>{
 const d=JSON.parse(readFileSync(new URL('../data/meta.json',import.meta.url)));assert.deepEqual(validateMeta(data()),[]);assert.deepEqual(validateMeta(d),[]);
});
test('complete authorized record and optional null metrics validate',()=>{
 assert.deepEqual(validate(record(),prior()),[]);
 assert.deepEqual(validate(record({sampleSize:null,winRate:null,averageCubes:null,playRate:null,cards:null,tier:null})),[]);
});
test('rights declaration requires basis, evidence and verification date; licensed records require source',()=>{
 for(const rights of [null,{basis:'unknown',evidence:'x',verifiedAt:'2026-12-20'},{basis:'own',evidence:'',verifiedAt:'2026-12-20'},{basis:'own',evidence:'x',verifiedAt:'2026-12-28'}])assert.ok(validate(record({rights})).length);
 assert.ok(validate(record({rights:{basis:'licensed',evidence:'x',verifiedAt:'2026-12-20'}})).length);
 assert.deepEqual(validate(record({rights:{basis:'licensed',evidence:'x',verifiedAt:'2026-12-20'},sourceUrl:'https://example.com/source'})),[]);
});
test('duplicates and unsupported fields rejected',()=>{
 assert.ok(validate(record(),record({id:'different'})).length);
 assert.ok(validate(record(),prior({id:'test-week-2'})).length);
 assert.ok(validate(record({additional:'bad'})).length);
});
test('invalid dates, long periods, future records, and reversed ranges rejected',()=>{
 for(const over of [{periodStart:'2026-02-30'},{periodStart:'2026-12-06'},{periodEnd:'2026-12-28'},{periodEnd:'2026-12-27',periodStart:'2026-12-21'},{periodStart:'2026-12-21'}])assert.ok(validate(record(over)).length);
});
test('unsafe URLs, out-of-range numeric values and invalid card counts rejected',()=>{
 for(const over of [{sourceUrl:'javascript:alert(1)'},{sourceUrl:'http://example.com'},{sourceUrl:'https://a:b@example.com'},{winRate:101},{sampleSize:0},{averageCubes:Infinity},{playRate:'3'},{cards:cards.slice(0,11)},{cards:[...cards.slice(0,11),cards[0].toUpperCase()]}])assert.ok(validate(record(over)).length);
});
test('matching preceding period computes deltas, displays tier independently, identifies cards and patch',()=>{
 const c=compareRecord(record({patch:'new'}),[prior(),record()]);
 assert.deepEqual(c.delta,{winRate:3,averageCubes:0.15,playRate:-2});
 assert.deepEqual(c.deck,{added:['SyntheticCard12'],removed:['SyntheticOldCard']});assert.equal(c.patchChanged,true);assert.equal(c.previous.tier,'B');
});
test('different sources, mode, rank, definition or nonadjacent interval never compared',()=>{
 for(const p of [prior({sourceId:'other'}),prior({sourceName:'other'}),prior({mode:'conquest'}),prior({filters:{...filters,rank:'other'}}),prior({filters:{...filters,archetypeDefinition:'other'}}),prior({periodStart:'2026-12-08'}),prior({periodStart:'2026-11-30',periodEnd:'2026-12-06'}),prior({archetypeId:'other'})])assert.ok(compareRecord(record(),[p]).reason);
});
test('unknown filters block comparisons and missing sample or metrics do not turn into zero',()=>{
 assert.ok(compareRecord(record({filters:{...filters,rank:null}}),[prior({filters:{...filters,rank:null}})]).reason);
 const x=compareRecord(record({sampleSize:null,cards:null}),[prior()]);assert.deepEqual(x.delta,{winRate:null,averageCubes:null,playRate:null});assert.equal(x.deck,null);
 assert.equal(compareRecord(record({winRate:0}),[prior()]).delta.winRate,-50);
});
test('sort returns newest first without mutating input',()=>{
 const a=[prior(),record()];assert.deepEqual(sortRecords(a).map(x=>x.id),['test-week-2','test-week-1']);assert.equal(a[0].id,'test-week-1');
});
test('home link, semantic tone, separate preview and references present',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
 assert.match(read('../index.html'),/href="\.\/meta\.html\?v=dev" data-tone="strategy"/);
 const page=read('../meta.html');for(const k of ['meta-records','meta-references','meta-input','preview-apply','preview-reset'])assert.match(page,new RegExp('id="'+k+'"'));
 const guide=JSON.parse(read('../data/guides.json'));for(const id of ['dc-659445','dc-644938','dc-663005','dc-665234'])assert.ok(guide.guides.some(g=>g.id===id));
});

test('weekly deck archive is distinct from public statistics and author evaluations',()=>{
 const html=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 const section=html.split('<section id="weekly-decks"')[1].split('</section>')[0];
 assert.match(section,/id="weekly-report"/);
 assert.match(section,/id="weekly-content"/);
 // Readers get the week's decks first; input tools wait behind #operator.
 assert.ok(html.indexOf('id="weekly-decks"')<html.indexOf('evaluation-panel'));
 for(const part of [/<details class="eval-editor" data-operator>/,/aria-labelledby="preview-title" data-operator>/]) assert.match(html,part);
 assert.match(html,/weekly-decks-page\.js\?v=dev/);
 assert.doesNotMatch(section,/data-deck-code|data-win-rate|data-cube-average/);
});

test('B comic presentation keeps public records, tier changes, and draft controls separately styled',()=>{
 const html=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../css/meta.css',import.meta.url),'utf8');
 assert.match(html,/meta\.css\?v=dev/);
 for(const id of ['eval-public','eval-save','eval-drafts','eval-leave-dialog','weekly-report','meta-records','meta-import']) assert.match(html,new RegExp('id="'+id+'"'));
 for(const item of ['.meta-panel','.weekly-tier','.eval-tier','.eval-attribution','.meta-metric','.eval-draft-tools','#eval-leave-dialog','var(--comic-yellow)','var(--comic-paper)','var(--comic-panel-border)','var(--comic-panel-shadow)']) assert.ok(css.includes(item),item);
 assert.match(css,/weekly-change\[data-change="rise"\]\s*\{ color:var\(--meta-rise\)/);
 assert.match(css,/weekly-change\[data-change="fall"\]\s*\{ color:var\(--meta-fall\)/);
 assert.match(css,/\.eval-attribution\s*\{ font-size:\.8rem/);
 assert.match(css,/:root\[data-theme="light"\] \.meta-page/);
 assert.match(css,/--meta-small-title:23px/);
 assert.match(css,/--meta-small-title:20px/);
 assert.match(css,/\.meta-page details\[open\] > summary \{[^}]*background:var\(--comic-yellow\)/);
 assert.match(css,/\.meta-page #meta-import\[open\] > summary \{[^}]*background:var\(--comic-yellow\)/);
 assert.match(css,/\.meta-page \.meta-error \{[^}]*color:var\(--meta-alert\)/);
});
