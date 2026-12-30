import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog,parseLocal,selectCards,filterOptions,displayValue,paginateCards,facetOptions,TYPE_LABELS,powerGroup,applySeries,viewHash,readView,synergyRows} from '../js/cards.js';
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
test('public data is credited, holds only permitted fields; page and home link exist',()=>{
 const raw=JSON.parse(read('data/cards.json')),{cards}=parseCatalog(raw,{published:true});
 assert.ok(cards.length>=523);assert.ok(cards.every(c=>c.cost!==null&&(c.power!==null||c.type==='skill')));
 const allowed=new Set(['id','nameKo','nameEn','aliases','cost','power','type','keywords','abilities','effectSummary','synergies','constraints','counter','releasedDate','observedDate','source','rights']);
 for(const r of raw.cards){
  assert.deepEqual(Object.keys(r).filter(k=>!allowed.has(k)),[],r.id);
  assert.equal(r.source,'https://snapcomplete.com');assert.doesNotMatch(r.synergies??'',/[1-3]티어|덱에서 자주/);
 }
 assert.match(read('cards.html'),/class="book-credit">[^\n]*<a href="https:\/\/snapcomplete\.com">SnapComplete<\/a>/);
 const page=read('cards.html');assert.match(page,/V\.dev/);assert.doesNotMatch(page,/미완성|진척도/);
 assert.match(read('index.html'),/href="\.\/cards\.html\?v=dev" data-tone="tools"/);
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

test('operator filter groups, skill power and release sorting',()=>{
 const make=(id,over)=>({id,nameKo:id,nameEn:id,cost:1,power:1,type:'character',...over});
 const {cards}=parseLocal({schemaVersion:1,kind:'private-card-catalog',cards:[
  make('neg',{power:-8,keywords:['출현'],abilities:['이동'],releasedDate:'2026-12-01'}),make('zero',{power:0,cost:9}),
  make('ten',{power:10,keywords:['출현','지속'],abilities:['이동','파괴'],releasedDate:'2026-12-15'}),make('skill',{power:null,type:'skill',abilities:['제외']}),make('unknown',{power:null})]});
 const ids=f=>selectCards(cards,{sort:'name',facets:f}).map(c=>c.id);
 assert.deepEqual(ids({powerGroup:['0 이하']}),['neg','zero']);assert.deepEqual(ids({powerGroup:['10 이상','없음']}),['skill','ten']);
 assert.deepEqual(ids({keywords:['출현','지속']}),['ten']);assert.deepEqual(ids({abilities:['이동'],keywords:['출현']}),['neg','ten']);
 assert.deepEqual(ids({energy:['9'],type:['character']}),['zero']);assert.equal(powerGroup(cards.find(c=>c.id==='unknown')),null);
 assert.deepEqual(selectCards(cards,{sort:'release-new'}).slice(0,2).map(c=>c.id),['ten','neg']);
 assert.deepEqual(selectCards(cards,{sort:'release-old'}).slice(0,2).map(c=>c.id),['neg','ten']);
 assert.deepEqual(facetOptions(cards).powerGroup.map(x=>x.value),['0 이하','10 이상','없음']);
 assert.throws(()=>parseLocal({schemaVersion:1,kind:'private-card-catalog',cards:[make('bad',{type:'token'})]}));
});

test('characters and skills are switched at the top and skills are labelled',()=>{
 const page=read('cards.html'),app=read('js/cards-page.js');
 assert.match(page,/id="book-types" role="group" aria-label="카드 유형"/);assert.doesNotMatch(page,/id="facet-type"/);
 assert.equal(TYPE_LABELS.skill,'스킬');assert.match(app,/book-skill-mark/);
});

test('every public card has one series, kept in its own dated file',()=>{
 const base=parseCatalog(JSON.parse(read('data/cards.json')),{published:true}),file=JSON.parse(read('data/card-series.json'));
 const out=applySeries(base,file);
 assert.equal(out.seriesDate,file.observedDate);assert.ok(out.cards.every(c=>/^시리즈 [1-5]$/.test(c.acquisition[0])&&c.acquisition.length===1));
 assert.deepEqual(facetOptions(out.cards).acquisition.map(o=>o.value),['시리즈 1','시리즈 2','시리즈 3','시리즈 4','시리즈 5']);
 assert.equal(selectCards(out.cards,{facets:{acquisition:['시리즈 1','시리즈 2']}}).length,file.series[1].length+file.series[2].length);
 assert.ok(base.cards.every(c=>!c.acquisition.length));
 for(const series of [{6:[]},{1:['NoSuchCard']},{1:['AntMan'],2:['AntMan']},{1:'AntMan'}])assert.throws(()=>applySeries(base,{...file,series}));
 assert.throws(()=>applySeries(base,{...file,observedDate:'2026-13-01'}));
});

test('a filter link restores the same view and drops anything unknown',()=>{
 const {cards}=applySeries(parseCatalog(JSON.parse(read('data/cards.json')),{published:true}),JSON.parse(read('data/card-series.json')));
 const view={query:'베놈 & 카니지',sort:'power-high',chosen:{energy:['2','3'],type:['character'],keywords:['출현'],acquisition:['시리즈 5']},card:''};
 assert.deepEqual(readView(viewHash(view),cards),view);
 assert.equal(viewHash(),'');assert.equal(viewHash({card:'Venom',query:'무시'}),'#card=Venom');
 assert.equal(readView('#card=venom',cards).card,'Venom');assert.equal(readView('#card=Nope',cards).card,'');
 for(const hash of ['','#main','#book-query',undefined])assert.equal(readView(hash,cards),null);
 assert.deepEqual(readView('#energy=99&sort=bad&type=character&type=skill&x=1',cards),{card:'',query:'',sort:'cost',chosen:{type:['character']}});
});
test('every public synergy name links to a card, and notes without names stay text',()=>{
 const {cards}=parseCatalog(JSON.parse(read('data/cards.json')),{published:true});
 for(const c of cards)for(const row of synergyRows(c.synergies,cards)){assert.ok(row.reason,c.id);for(const n of row.names)assert.ok(n.id&&n.id!==c.id,c.id+': '+n.name);}
 assert.deepEqual(synergyRows('설명만 있는 줄\n이유: 베놈, 없는 카드',cards),[{reason:'',names:[{name:'설명만 있는 줄',id:''}]},{reason:'이유',names:[{name:'베놈',id:'Venom'},{name:'없는 카드',id:''}]}]);
});

test('every public counter names another catalog card and says how it works',()=>{
 const {cards}=parseCatalog(JSON.parse(read('data/cards.json')),{published:true}),names=new Set(cards.map(c=>c.nameKo));
 for(const c of cards)for(const line of c.counter.split('\n').filter(Boolean)){
  const at=line.indexOf(': ');assert.ok(at>0&&names.has(line.slice(0,at))&&line.slice(0,at)!==c.nameKo,c.id+': '+line);assert.ok(line.length>at+6);
 }
 assert.ok(cards.filter(c=>c.constraints).length>=500);
 // A card that only blocks reveal effects cannot counter a card without one.
 for(const [name,word] of [['고스트','턴 종료'],['슈퍼 어댑토이드','활성화']])for(const c of cards)if(c.counter.includes(name+': '))assert.ok(c.effectSummary.includes(word),c.id);
});

test('art links follow the card page addresses of SnapComplete',async()=>{
 const {artUrl}=await import('../js/cards.js'),{cards}=JSON.parse(read('data/cards.json')),url=id=>artUrl(cards.find(c=>c.id===id)).split('/cards/')[1];
 // Checked against the site's own list on 2026-12-30.
 for(const [id,slug] of Object.entries({Modok:'m-o-d-o-k',MBaku:'mbaku',Arana:'arana',Herbie:'h-e-r-b-i-e',USAgent:'u-s-agent',KnightsVow:'knights-vow',JJonahJameson:'j-jonah-jameson',MobiusMMobius:'mobius-m-mobius',DraxAvatarOfLife:'drax-avatar-of-life',JeffTheBabyDolphin:'jeff-the-baby-dolphin',GambitAndShangChi:'gambit-shang-chi-doomsday',DrDoom:'doctor-doom',X23:'x-23',ThePhoenixForce:'phoenix-force',AntiPolarMagneto:'anti-polar-magneto'}))assert.equal(url(id),slug);
 const all=cards.map(artUrl);assert.equal(new Set(all).size,cards.length);assert.ok(all.every(u=>/\/cards\/[a-z0-9]+(-[a-z0-9]+)*$/.test(u)));
 assert.equal(artUrl({nameEn:''}),'');
 assert.doesNotMatch(read('js/cards-page.js'),/createElement\('img'\)|el\('img'/);
});
