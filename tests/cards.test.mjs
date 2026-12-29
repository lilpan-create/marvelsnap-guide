import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog,parseLocal,selectCards,filterOptions,displayValue,paginateCards} from '../js/cards.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fixture={schemaVersion:1,kind:'private-card-catalog',cards:[
{id:'zero',nameKo:'테스트 A',nameEn:'Test A',aliases:['별칭'],cost:0,power:-2,series:'5',tags:['출현'],roles:['tech'],effectSummary:'테스트 효과'},
{id:'blank',nameKo:'테스트 B',cost:null,power:null},
{id:'two',nameKo:'테스트 C',cost:2,power:0}]};
test('blank stats preserve zero and negative values',()=>{
 const {cards}=parseLocal(fixture);assert.deepEqual(cards.map(c=>[c.cost,c.power]),[[0,-2],[null,null],[2,0]]);
 assert.equal(displayValue(null),'');assert.equal(displayValue(0),'0');assert.equal(displayValue(-2),'-2');
});
test('search, exact filters, missing values sorted last',()=>{
 const {cards}=parseLocal(fixture);
 for(const query of ['테스트 A','test a','별칭','효과','테크'])assert.equal(selectCards(cards,{query})[0].id,'zero');
 assert.deepEqual(selectCards(cards,{cost:'0'}).map(c=>c.id),['zero']);
 assert.deepEqual(selectCards(cards,{power:'0'}).map(c=>c.id),['two']);
 assert.equal(selectCards(cards,{tag:'출현',role:'tech',series:'5'}).length,1);
 assert.deepEqual(selectCards(cards,{sort:'power'}).map(c=>c.id),['zero','two','blank']);
 assert.deepEqual(filterOptions(cards).cost,['0','2']);assert.deepEqual(filterOptions(cards).power,['-2','0']);
});
test('reject malformed, duplicate, unlicensed public cards',()=>{
 assert.throws(()=>parseLocal({...fixture,cards:[{...fixture.cards[0],cost:'0'}]}));
 assert.throws(()=>parseLocal({...fixture,cards:[fixture.cards[0],{...fixture.cards[0],id:'ZERO'}]}));
 const input={...fixture,kind:'published-card-catalog'};
 assert.throws(()=>parseCatalog(input,{published:true}));
 const approved={...fixture.cards[0],source:'test source',observedDate:'2026-12-27',rights:{basis:'own',evidence:'test evidence',verifiedAt:'2026-12-27'}};
 assert.equal(parseCatalog({...input,cards:[approved]},{published:true}).cards.length,1);
 assert.throws(()=>parseCatalog({...input,cards:[{...approved,rights:{...approved.rights,basis:'unknown'}}]},{published:true}));
});
test('conflicting reconciliation values remain blank',()=>{
 const input={status:'private_reconciliation_not_publishable',cards:[{cardId:'test',baselineRows:[{fields:{'비용':0}},{fields:{'비용':2}}]}]};
 assert.equal(parseLocal(input).cards[0].cost,null);
});
test('public data contains no private card material; page and home link exist',()=>{
 assert.equal(parseCatalog(JSON.parse(read('data/cards.json')),{published:true}).cards.length,0);
 const page=read('cards.html');assert.match(page,/V\.231/);assert.doesNotMatch(page,/미완성|진척도/);
 assert.match(read('index.html'),/href="\.\/cards\.html\?v=231" data-tone="tools"/);
 assert.match(read('tests/cards-viewport.html'),/width="320"/);assert.match(read('tests/cards-viewport.html'),/width="390"/);
});

test('520-card pagination preserves order and includes every item exactly once',()=>{
 const {cards}=parseLocal({schemaVersion:1,kind:'private-card-catalog',cards:Array.from({length:520},(_,i)=>({id:'qa-'+String(i).padStart(3,'0'),nameKo:'검사용 카드 '+String(i).padStart(3,'0'),cost:i%7,power:i%13-2}))});
 const sorted=selectCards(cards,{sort:'name'});
 const pages=Array.from({length:18},(_,i)=>paginateCards(sorted,i+1));
 assert.ok(pages.every(x=>x.pages===18));
 assert.deepEqual(pages.map(x=>x.items.length),[...Array(17).fill(30),10]);
 assert.deepEqual(pages.flatMap(x=>x.items.map(c=>c.id)),sorted.map(c=>c.id));
 assert.equal(new Set(pages.flatMap(x=>x.items.map(c=>c.id))).size,520);
});
test('pagination clamps valid boundaries and resets to one page when filtering removes results',()=>{
 const all=Array.from({length:61},(_,i)=>({id:String(i)}));
 assert.deepEqual(paginateCards(all,0),paginateCards(all,1));
 assert.deepEqual(paginateCards(all,999),{page:3,pages:3,items:[all[60]]});
 assert.deepEqual(paginateCards(all,NaN),paginateCards(all,1));
 assert.deepEqual(paginateCards([],3),{page:1,pages:1,items:[]});
 assert.deepEqual(paginateCards(all.slice(0,30),3),{page:1,pages:1,items:all.slice(0,30)});
});
test('both pagination bars are wired together and only page actions move result focus',()=>{
 const page=read('cards.html'),app=read('js/cards-page.js'),css=read('css/cards.css');
 for(const suffix of ['', '-top']){
  for(const name of ['book-pagination','book-prev','book-next','book-page-number'])assert.ok(page.includes('id="'+name+suffix+'"'));
 }
 assert.match(page,/id="book-result-head" tabindex="-1" role="group" aria-label="카드 검색 결과"/);
 assert.match(page,/id="book-pagination-top"[^>]*hidden/);assert.match(page,/id="book-pagination"[^>]*hidden/);
 assert.match(page,/카드 목록 위 페이지 이동/);assert.match(page,/카드 목록 아래 페이지 이동/);
 assert.ok(app.includes("for(const suffix of ['', '-top'])"));
 assert.ok(app.includes("if(page===previous)return;"));
 assert.ok(app.includes("start.focus({preventScroll:true});"));
 assert.ok(app.includes("start.scrollIntoView({block:'start',behavior:'auto'});"));
 assert.ok(app.includes("$('book-query').addEventListener('input',()=>{page=1;render();});"));
 assert.ok(app.includes("$('book-prev'+suffix).addEventListener('click',()=>changePage(-1));"));
 assert.ok(app.includes("$('book-next'+suffix).addEventListener('click',()=>changePage(1));"));
 assert.ok(css.includes('.book-result-head { scroll-margin-block-start: .65rem; }'));
});

test('V.227 scoped A concept preserves card stat semantics and 44px controls',()=>{
 const css=read('css/cards.css').split('/* V.227')[1];
 assert.match(css,/\.book-page \.book-card \{[\s\S]*?background:var\(--ui-card\)/);
 assert.match(css,/\.book-page \.book-effect \{[\s\S]*?background:var\(--surface-inset\)/);
 assert.match(css,/scroll-margin-block-start:calc\(var\(--ui-header-height\)/);
 assert.match(css,/min-height:var\(--ui-control-size\)/);
 assert.doesNotMatch(css,/\.book-(cost|power) strong|line-clamp|text-overflow|overflow:\s*hidden/);
});

test('V.231 saves only on request and guides an empty catalog',()=>{
 const page=read('cards.html'),app=read('js/cards-page.js');
 assert.match(page,/id="book-start"[^>]*hidden/);assert.match(page,/id="book-save" hidden/);
 assert.match(page,/https:\/\/snap\.untapped\.gg\/ko\/cards/);
 assert.equal(app.match(/localStorage\.setItem/g).length,1);
 assert.ok(app.includes("$('book-save').addEventListener('click',toggleSaved);"));
 const {cards}=parseLocal(fixture);
 assert.deepEqual(parseCatalog(JSON.parse(JSON.stringify({schemaVersion:1,kind:'private-card-catalog',cards}))).cards,cards);
});
