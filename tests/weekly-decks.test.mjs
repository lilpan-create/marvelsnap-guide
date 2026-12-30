import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateWeekly,sortedReports,compareWeekly} from '../js/weekly-decks.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const archive=JSON.parse(read('data/weekly-decks.json'));
const baseline=archive.reports.find(r=>r.id==='msz-den-ranked-2026-12-28');
const data=(...reports)=>({schemaVersion:1,reports});
test('existing 21 source references retain original publication and tier distribution',()=>{
 assert.deepEqual(validateWeekly(archive),[]);
 assert.equal(baseline.date,'2026-12-28');assert.equal(baseline.season,'둠스데이 4주차');
 assert.equal(baseline.sourceName,'Marvel Snap Zone');assert.equal(baseline.author,'den');
 assert.deepEqual([1,2,3].map(t=>baseline.decks.filter(d=>d.tier===t).length),[2,9,10]);
 assert.equal(new Set(baseline.decks.map(x=>x.url)).size,21);
 assert.ok(baseline.decks.some(d=>d.name==='좀비 갤럭티'&&d.tier===3));
 assert.deepEqual(validateWeekly(data()),[]);
});
const mk=(over={})=>({id:'synthetic-current',date:'2027-01-04',season:'합성 테스트',sourceId:'test',sourceName:'Synthetic fixture',author:'test',mode:'ranked',tierSystem:'test-tiers',sourceUrl:'https://example.com/current',decks:[
 {archetypeId:'a',name:'A new label',tier:1,url:'https://example.com/a-current'},
 {archetypeId:'b',name:'B',tier:3,url:'https://example.com/b-current'},
 {archetypeId:'c',name:'C',tier:2,url:'https://example.com/c-current'},
 {archetypeId:'d',name:'D',tier:2,url:'https://example.com/d-current'}
],...over});
const previous=(over={})=>mk({id:'synthetic-prior',date:'2026-12-28',sourceUrl:'https://example.com/prior',decks:[
 {archetypeId:'a',name:'A',tier:2,url:'https://example.com/a-prior'},
 {archetypeId:'b',name:'B',tier:1,url:'https://example.com/b-prior'},
 {archetypeId:'c',name:'C',tier:2,url:'https://example.com/c-prior'},
 {archetypeId:'e',name:'E',tier:3,url:'https://example.com/e-prior'}
],...over});
test('same source, adjacent publication, stable ID: changed, unchanged and one-sided inclusion',()=>{
 const now=mk(),prior=previous(),reports=[prior,now],before=JSON.stringify(reports);
 assert.deepEqual(validateWeekly(data(...reports)),[]);
 assert.deepEqual(sortedReports(reports),[now,prior]);
 const cmp=compareWeekly(now,reports);
 assert.equal(cmp.previous,prior);
 assert.deepEqual([...cmp.changes.entries()],[['a',{type:'changed',from:2,to:1}],['b',{type:'changed',from:1,to:3}],['c',{type:'same',from:2,to:2}],['d',{type:'current-only',to:2}]]);
 assert.deepEqual(cmp.previousOnly.map(d=>d.archetypeId),['e']);assert.equal(JSON.stringify(reports),before);
});
test('do not compare nonadjacent or unlike source, author, mode, tier scale',()=>{
 for(const p of [previous({date:'2026-12-21'}),previous({date:'2026-12-29'}),previous({sourceId:'other'}),previous({sourceName:'other'}),previous({author:'other'}),previous({mode:'conquest'}),previous({tierSystem:'other'})]){
  const cmp=compareWeekly(mk(),[p]);assert.equal(cmp.previous,null);assert.equal(cmp.changes.size,0);assert.deepEqual(cmp.previousOnly,[]);
 }
 assert.equal(compareWeekly(baseline,[baseline]).previous,null);
});
test('reject invalid and duplicate report metadata',()=>{
 for(const r of [mk({date:'2026-02-30'}),mk({id:''}),mk({sourceUrl:'javascript:alert(1)'}),mk({mode:'unknown'}),mk({sourceUrl:'https://a:b@example.com'}),mk({extra:'invalid'})])assert.ok(validateWeekly(data(r)).length);
 assert.ok(validateWeekly(data(mk(),mk({id:'other'}))).length);
 assert.ok(validateWeekly(data(mk(),previous({id:'synthetic-current'}))).length);
});
test('reject empty, duplicate, unsupported tiers and private/extra deck fields',()=>{
 const d=mk().decks[0];
 for(const decks of [[],[d,d],[d,{...d,archetypeId:'other'}],[{...d,tier:4}],[{...d,url:'http://example.com'}],[{...d,deckCode:'not allowed'}]])assert.ok(validateWeekly(data(mk({decks}))).length);
});
test('archive page loads only local JSON, preserves links and renders selector and tier details',()=>{
 const p=read('js/weekly-decks-page.js');
 for(const v of ['data/weekly-decks.json','sortedReports(data.reports)','compareWeekly(report,reports)','target=\'_blank\'','noopener noreferrer','weekly-tier-grid','직전 기록에만 포함','비교할 직전 주차 기록이 없습니다.'])assert.ok(p.includes(v),v);
 assert.doesNotMatch(p,/fetch\(['"]https?:/);
});

// Exercise the actual renderer and selector events in a mock DOM. No synthetic report
// is loaded in the published archive or sent to an external service.
test('actual page renderer selects latest, switches to older week, and renders only comparable changes',async()=>{
 class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.value='';this.events={};this._text='';}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set textContent(t){this._text=String(t);this.children=[];}
  append(...c){this.children.push(...c);}
  replaceChildren(...c){this._text='';this.children=c;if(this.tagName==='select')this.value=c[0]?.value??'';}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,fn){this.events[k]=fn;}
 }
 const ids=Object.fromEntries(['weekly-content','weekly-report','weekly-controls','weekly-report-count'].map(id=>[id,new Element(id==='weekly-report'?'select':'div')]));
 const descendants=e=>[e,...e.children.flatMap(descendants)];
 const originals={document:globalThis.document,Option:globalThis.Option,fetch:globalThis.fetch};
 try{
  globalThis.document={getElementById:id=>ids[id],createElement:tag=>new Element(tag),createTextNode:t=>{const e=new Element('#text');e.textContent=t;return e;}};
  globalThis.Option=class extends Element{constructor(text,value){super('option');this.textContent=text;this.value=value;}};
  globalThis.fetch=async()=>({ok:true,json:async()=>data(previous(),mk())});
  await import('../js/weekly-decks-page.js?renderer-test');
  const root=ids['weekly-content'],select=ids['weekly-report'];
  assert.equal(select.value,'synthetic-current');
  assert.deepEqual(select.children.map(e=>e.value),['synthetic-current','synthetic-prior']);
  assert.equal(root.children[0].dataset.week,'2027-01-04');
  assert.match(root.textContent,/티어 변경 2개 · 이번에만 1개 · 직전에만 1개/);
  assert.match(root.textContent,/Tier 2 → 1/);
  assert.match(root.textContent,/Tier 1 → 3/);
  assert.match(root.textContent,/직전 기록에만 포함 · 1개/);
  assert.equal(descendants(root).filter(e=>e.dataset.change==='current-only').length,1);
  const links=descendants(root).filter(e=>e.tagName==='a');
  assert.ok(links.every(a=>a.target==='_blank'&&a.rel==='noopener noreferrer'));
  select.value='synthetic-prior';select.events.change();
  assert.equal(root.children[0].dataset.week,'2026-12-28');
  assert.match(root.textContent,/비교할 직전 주차 기록이 없습니다/);
  assert.doesNotMatch(root.textContent,/Tier 2 → 1|이번 기록에만 포함|직전 기록에만 포함/);
  select.value='synthetic-current';select.events.change();
  assert.equal(root.children[0].dataset.week,'2027-01-04');
  assert.equal(root.attributes['aria-busy'],'false');
 }finally{
  for(const [k,v] of Object.entries(originals)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
 }
});

test('real adjacent weeks preserve original 4th-week references and compare reviewed archetype IDs',()=>{
 const prior=archive.reports.find(r=>r.id==='msz-den-ranked-2026-12-21');
 assert.equal(archive.reports.length,3);
 assert.deepEqual([1,2,3].map(t=>prior.decks.filter(d=>d.tier===t).length),[2,5,8]);
 assert.deepEqual(sortedReports(archive.reports).map(r=>r.date),['2026-12-28','2026-12-21','2026-12-13']);
 const cmp=compareWeekly(baseline,archive.reports);
 assert.equal(cmp.previous,prior);
 assert.deepEqual([...cmp.changes].filter(([id,x])=>x.type==='changed').map(([id,x])=>[id,x.from,x.to]),[
  ['4costs-2099',3,1],['big-4cost-cards',1,2],['buffs',3,2],['kazootriot',2,3],['galactus',2,3],['buff-surfer',2,3]
 ]);
 assert.equal([...cmp.changes.values()].filter(x=>x.type==='same').length,2);
 assert.equal([...cmp.changes.values()].filter(x=>x.type==='current-only').length,13);
 assert.equal(cmp.previousOnly.length,7);
 assert.ok(cmp.previousOnly.some(d=>d.archetypeId==='big-cards'));
 assert.equal(compareWeekly(prior,archive.reports).previous,null);
});

test('second-week source references use actual title date, and 8-day gap does not compare',()=>{
 const older=archive.reports.find(r=>r.id==='msz-den-ranked-2026-12-13');
 const prior=archive.reports.find(r=>r.id==='msz-den-ranked-2026-12-21');
 assert.equal(older.date,'2026-12-13');assert.equal(older.season,'둠스데이 2주차');
 assert.deepEqual([1,2,3].map(t=>older.decks.filter(d=>d.tier===t).length),[2,8,8]);
 assert.equal(new Set(older.decks.map(d=>d.url)).size,18);
 assert.equal(compareWeekly(prior,archive.reports).previous,null);
 assert.equal(compareWeekly(older,archive.reports).previous,null);
});

test('stored weekly card lists name real decks and hold twelve known cards',()=>{
 const lists=JSON.parse(read('data/weekly-cards.json')).reports,known=new Set(JSON.parse(read('data/cards.json')).cards.map(c=>c.id));
 for(const [id,decks] of Object.entries(lists)){
  const names=new Set(archive.reports.find(r=>r.id===id).decks.map(d=>d.archetypeId));
  for(const [deck,ids] of Object.entries(decks)){assert.ok(names.has(deck),deck);assert.equal(new Set(ids).size,12,deck);assert.ok(ids.every(c=>known.has(c)),deck);}
 }
 assert.deepEqual(Object.values(lists).map(v=>Object.keys(v).length),[20,15,18]);
});
