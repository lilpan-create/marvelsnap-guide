import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { guideDisplay } from '../js/presentation.js';
import { matches, searchContext, filterGuideResults, searchRecovery } from '../js/search.js';

const catalog=JSON.parse(readFileSync(new URL('../data/guides.json', import.meta.url)));
const categories=JSON.parse(readFileSync(new URL('../data/categories.json', import.meta.url)));
const names=new Map(categories.map(c=>[c.id,c.name]));
const search=q=>catalog.guides.filter(g=>matches(g,catalog.placements.filter(p=>p.id===g.id),names,q));

test('42 guides have unique, nonempty display labels and temporal/source context',()=>{
  assert.equal(catalog.guides.length,72);
  assert.equal(catalog.placements.length,73);
  assert.equal(new Set(catalog.guides.map(g=>g.display.title)).size,72);
  for(const g of catalog.guides) for(const key of ['title','description','context']) assert.ok(g.display[key].trim(),g.id+' '+key);
});
test('all placements use canonical display labels without changing original titles or links',()=>{
  const before=JSON.stringify(catalog);
  for(const p of catalog.placements){
    const g=catalog.guides.find(g=>g.id===p.id);
    const view=guideDisplay(g,p);
    assert.equal(view.title,g.display.title);
    assert.equal(view.originalTitle,p.title);
    assert.equal(p.url,g.url);
  }
  assert.equal(JSON.stringify(catalog),before);
  assert.equal(catalog.placements.filter(p=>p.id==='dc-644250').length,2);
});
test('legacy records retain original placement labels, missing records are safe',()=>{
  assert.deepEqual(guideDisplay({title:'원문',description:'원문 설명'},{title:'배치',description:'배치 설명'}),
    {title:'배치',description:'배치 설명',context:'',preview:'',originalTitle:'배치'});
  assert.deepEqual(guideDisplay(undefined),{title:'',description:'',context:'',preview:'',originalTitle:''});
});
test('blank display values use legacy values',()=>{
  assert.deepEqual(guideDisplay({title:'원문',description:'원문 설명',display:{title:' ',description:null,context:''}}),
    {title:'원문',description:'원문 설명',context:'',preview:'',originalTitle:'원문'});
});
test('both source and new labels find the same canonical record',()=>{
  const g=catalog.guides.find(g=>g.id==='dc-666454');
  assert.ok(search(g.title).some(x=>x.id===g.id));
  assert.deepEqual(search('첫 시작 체크리스트').map(x=>x.id),[g.id]);
});
test('existing aliases and duplicate guide identity are preserved in search',()=>{
  assert.deepEqual(search('TFF').map(x=>x.id),['dc-663005']);
  assert.deepEqual(search('3풀 이하 추천 덱').map(x=>x.id),['dc-644250']);
});
test('past and undated sources have explicit context without inventing publication dates',()=>{
  assert.match(catalog.guides.find(g=>g.id==='dc-630891').display.context,/2026\.02.*과거/);
  const official=catalog.guides.find(g=>g.id==='helpshift-551');
  assert.equal(official.display.context,'공식 한글 FAQ');
  assert.equal(official.publishedAt,null);
});

test('spacing and punctuation variations still find the same guide',()=>{
  for(const q of ['T.F.F','T F F','T-F-F','ＴＦＦ']) assert.deepEqual(search(q).map(g=>g.id),['dc-663005'],q);
  assert.deepEqual(search('스냅 컴 플 리 트').map(g=>g.id),['dc-665878','dc-663656']);
  assert.ok(search('데드풀-식당').some(g=>g.id==='dc-637055'));
  assert.ok(search('시즌패스XP').some(g=>g.id==='dc-644309'));
  assert.ok(search('덱 짜는 법').some(g=>g.id==='dc-665234'));
  assert.ok(search('T.F.F 운영').some(g=>g.id==='dc-663005'));
  assert.equal(search('실재하지않는카드명XYZ').length,0);
});
test('compact fallback does not join unrelated fields or exhaustively match punctuation',()=>{
 const g={title:'foo',description:'bar',tags:[],categories:[]};
 assert.equal(matches(g,[],new Map(),'foobar'),false);
 assert.equal(matches(g,[],new Map(),'...'),false);
 assert.equal(matches(g,[],new Map(),'foo bar'),true);
});

test('narrow home typography uses scoped word wrapping',()=>{
  const css = readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
  const home = readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const mobile = css.slice(css.indexOf('/* Home only:'));
  assert.match(mobile,/@media \(max-width: 38rem\)/);
  assert.match(mobile,/\.hero-copy h1,\s*\.hero-copy p,\s*\.primary-shortcuts a,\s*\.more-shortcuts a\s*\{\s*word-break: keep-all;/);
  assert.match(mobile,/\.hero-art\s*\{\s*inset-inline-start: 64%;/);
  assert.match(home,/site\.css\?v=dev/);
});

test('active result conditions distinguish query, category, both and cleared state',()=>{
  assert.equal(searchContext('  T.F.F  ',undefined),'검색어: T.F.F');
  assert.equal(searchContext('', '덱·메타·전략'),'분류: 덱·메타·전략');
  assert.equal(searchContext('T.F.F','덱·메타·전략'),'검색어: T.F.F · 분류: 덱·메타·전략');
  assert.equal(searchContext('  ',undefined),'');
});
test('result reset is initially hidden and clears both query and category',()=>{
  const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
  assert.match(home,/id="reset-search" type="button" aria-controls="results" hidden/);
  assert.match(home,/id="guides-title" tabindex="-1"/);
  assert.match(app,/byId\('search-context'\)\.textContent = context/);
  assert.match(app,/byId\('reset-search'\)\.hidden = !context/);
  const action=app.slice(app.indexOf("byId('reset-search').addEventListener"),app.indexOf("search.addEventListener('input'"));
  for(const snippet of ["search.value = ''","location.hash = 'guides'","render()","focus({ preventScroll: true })"]) assert.ok(action.includes(snippet),snippet);
});

test('search context preserves Korean word boundaries on narrow screens',()=>{
  const css=readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
  assert.match(css,/#search-context\s*\{[^}]*word-break: keep-all;[^}]*overflow-wrap: anywhere;/);
});

const placementMap=new Map(catalog.guides.map(g=>[g.id,catalog.placements.filter(p=>p.id===g.id)]));
const filter=(q,selected='')=>filterGuideResults(catalog,placementMap,names,q,selected);
test('filter counts retain 72 placements and the eight category totals when cleared',()=>{
  const {shown,counts}=filter('');
  assert.deepEqual(shown,catalog.placements);
  assert.deepEqual([...counts.entries()],[['',73],['beginner',7],['economy',8],['tools',3],['strategy',10],['archetype',30],['updates',4],['modes',9],['lore',2]]);
  assert.equal(filter('','modes').shown.length,9);
});
test('search counts and results agree, independently of selected category',()=>{
  const all=filter('T.F.F'), archetype=filter('T.F.F','archetype'), modes=filter('T.F.F','modes');
  assert.deepEqual(all.shown.map(x=>x.id),['dc-663005']);
  assert.deepEqual(archetype.shown.map(x=>x.id),['dc-663005']);
  assert.equal(modes.shown.length,0);
  assert.deepEqual([...all.counts],[['',1],['archetype',1]]);
  assert.deepEqual([...archetype.counts],[...all.counts]);
  assert.deepEqual([...modes.counts],[...all.counts]);
});
test('a guide in two categories remains one global search result and one in each category',()=>{
  const r=filter('3풀 이하 추천 덱');
  assert.deepEqual(r.shown.map(x=>x.id),['dc-644250']);
  assert.deepEqual([...r.counts],[['',1],['beginner',1],['strategy',1]]);
  for (const id of ['beginner','strategy']) assert.equal(filter('3풀 이하 추천 덱',id).shown.length,1);
});
test('empty search results and clearing restore correct counts',()=>{
  const r=filter('실재하지않는카드명XYZ','strategy');
  assert.deepEqual(r.shown,[]);
  assert.deepEqual([...r.counts],[['',0]]);
  assert.equal(filter(' ').counts.get(''),73);
});

test('mobile guide filters use a two-column equal-row grid with full label/count and 48px hit area', () => {
  const css = readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
  const rule = css.slice(css.indexOf('/* Mobile guide filters:'), css.indexOf('/* V.221'));
  assert.match(rule, /@media \(max-width: 38rem\)/);
  assert.match(rule, /#filters \{[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[\s\S]*?grid-auto-rows: 1fr/);
  assert.match(rule, /#filters \.category-filter \{[\s\S]*?min-height: 48px/);
  assert.match(rule, /word-break: keep-all/);
  assert.match(rule, /overflow-wrap: anywhere/);
  assert.match(rule, /\.filter-count \{[\s\S]*?white-space: nowrap/);
  assert.doesNotMatch(rule, /text-overflow|line-clamp|overflow:\s*hidden/);
});

test('V.201 guide titles span both desktop columns and descriptions retain readable hierarchy',()=>{
  const css=readFileSync(new URL('../css/site.css',import.meta.url),'utf8').split('/* V.201')[1];
  assert.match(css,/#page-guides \.card > h3 \{ grid-column: 1 \/ -1; \}/);
  assert.match(css,/--reading-leading: 1\.7/);
  assert.match(css,/\.guide-original-title \{[\s\S]*?font-size: \.875rem/);
  assert.match(css,/\.eval-attribution \{ font-size: \.8rem/);
  const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
  assert.match(app,/node\.append\(heading\);\s*if \(preview\) node\.append\(preview\);\s*if \(context\) node\.append\(context\);\s*node\.append\(meta\);/);
});

test('all 42 original guides have bounded topic previews, including the shared placement',()=>{
 for(const g of catalog.guides) {
   assert.ok(g.display.preview.trim(),g.id);
   assert.ok(g.display.preview.length<=58,g.id);
   assert.equal(guideDisplay(g).preview,g.display.preview);
 }
 assert.equal(new Set(catalog.guides.map(g=>g.display.preview)).size,72);
 assert.deepEqual(search('4·5풀 없이 구성한 덱').map(g=>g.id),['dc-644250']);
});
test('preview display is optional and independent of detail disclosure',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 assert.match(html,/id="guide-preview-toggle" type="checkbox">/);
 assert.match(html,/id="page-guides"[^>]*data-summary="hidden"/);
 assert.match(app,/preview\.hidden = !previewToggle\.checked/);
 assert.match(app,/detail\.hidden = true/);
 assert.match(app,/bindDescription\(node, link, button, detail, view\.title\)/);
});

test('data tools separate local tool destinations from external service links without changing destinations', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const local = html.match(/<ul class="shortcuts tool-destinations">([\s\S]*?)<\/ul>/)?.[1];
  const external = html.match(/<ul class="shortcuts service-destinations">([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(local && external);
  assert.deepEqual([...local.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
    ['./my-decks.html?v=dev', './deck.html?v=dev', './cards.html?v=dev', './modes.html?v=dev', './meta.html?v=dev', './currency.html?v=dev']);
  assert.equal([...local.matchAll(/<small>[^<]+<\/small>/g)].length, 6);
  assert.deepEqual([...external.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
    ['https://shop.marvelsnap.com/ko-KR', 'https://marvelsnap.com/infiniteleaderboard/']);
  const statistics=html.slice(html.indexOf('<section id="external"'),html.indexOf('<section id="feedback"'));
  assert.match(statistics,/href="https:\/\/snapcomplete\.com\/leaderboard\/global\/alliances"/);
  assert.doesNotMatch(external,/snapcomplete\.com/);
  assert.match(html, /id="external-sites"/);
  assert.match(html, /id="tool-shortcuts"/);
  assert.match(html, /id="external-links"/);
  assert.match(html, /aria-controls="external-body"/);
  // The statistics section follows directly, so no jump link sits between them.
  assert.match(html, /id="external-sites"><\/ul>\s*<\/div><\/section>\s*<section id="external"/);
});

test('detailed public descriptions explain the guide without internal audit notes',()=>{
  const audit=/미확인|미검증|재확인|확인 요망|별도 확인 필요|변경 가능|일부 교차 확인|일부 검토/;
  for (const guide of catalog.guides) {
    const view=guideDisplay(guide);
    assert.ok(view.description.length>view.preview.length,guide.id);
    assert.doesNotMatch(view.description,audit,guide.id);
    assert.doesNotMatch(view.context,audit,guide.id);
  }
  assert.equal(catalog.guides.find(g=>g.id==='dc-644950').display.context.includes('미확정 자료'),true);
  assert.match(catalog.guides.find(g=>g.id==='dc-630891').freshnessNote,/재계산 필요/);
  assert.deepEqual(search('컬렉션 레벨').map(g=>g.id),['dc-665549']);
});

test('V.210 guide titles use exactly the approved eight icon types and stable guide IDs', async()=>{
 const {TITLE_ICONS,GUIDE_TITLE_ICONS,guideTitleIcon,categoryTitleIcon,scheduleTitleIcon,serviceTitleIcon,withTitleIcon}=await import('../js/title-icons.js');
 assert.deepEqual(Object.values(TITLE_ICONS),['🌱','🃏','💰','📊','🛠️','📅','🎮','📚']);
 assert.deepEqual(Object.keys(GUIDE_TITLE_ICONS).sort(),catalog.guides.map(g=>g.id).sort());
 for(const g of catalog.guides){
  const key=guideTitleIcon(g);
  assert.ok(Object.hasOwn(TITLE_ICONS,key),g.id);
  for(const p of catalog.placements.filter(p=>p.id===g.id))assert.equal(guideTitleIcon({...g,categories:[p.category]}),key);
 }
 assert.equal(guideTitleIcon({id:'dc-644250',categories:['beginner']}),'cards');
 assert.equal(guideTitleIcon({id:'dc-644250',categories:['strategy']}),'cards');
 assert.equal(guideTitleIcon({id:'new-guide',categories:['modes']}),'modes');
 assert.equal(categoryTitleIcon('strategy'),'cards');
 const element={textContent:'기존 제목',dataset:{}};
 assert.equal(withTitleIcon(element,'stats'),element);
 assert.equal(element.textContent,'기존 제목');assert.equal(element.dataset.titleIcon,'stats');
 withTitleIcon(element,'invalid');assert.equal(element.dataset.titleIcon,'stats');
 for(const k of ['게임 모드','미니 이벤트','대회'])assert.equal(scheduleTitleIcon(k),'modes');
 for(const k of ['상점','앨범·상점','이벤트 상점','출석 보상','보상'])assert.equal(scheduleTitleIcon(k),'economy');
 assert.equal(scheduleTitleIcon('신규 카드'),'cards');
 assert.equal(scheduleTitleIcon('구역'),'calendar');
 assert.equal(scheduleTitleIcon('밸런스 조정 (OTA)'),'calendar');
 assert.equal(serviceTitleIcon('tool-shortcuts','https://snapcomplete.com/play/decks'),'stats');
 assert.equal(serviceTitleIcon('external-sites','https://snap.fan/cards/'),'cards');
 assert.equal(serviceTitleIcon('external-links','https://snapcomplete.com/'),'tools');
});
test('V.210 icon decoration stays separate from title data, compact calendar strips and actions',async()=>{
 const {TITLE_ICONS}=await import('../js/title-icons.js');
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const css=read('css/site.css');
 const keys=[...css.matchAll(/\[data-title-icon="([^"]+)"\]::before/g)].map(m=>m[1]);
 assert.deepEqual(keys,Object.keys(TITLE_ICONS));
 for(const [key,emoji] of Object.entries(TITLE_ICONS)){
  assert.ok(css.includes('[data-title-icon="'+key+'"]::before { content: "'+emoji+'\\2060"; content: "'+emoji+'\\2060" / ""; }'));
 }
 for(const file of ['index.html','cards.html','currency.html','meta.html','deck.html','modes.html','my-decks.html']){
  const html=read(file);
  const found=[...html.matchAll(/data-title-icon="([^"]+)"/g)].map(x=>x[1]);
  assert.ok(found.length,file);
  for(const key of found)assert.ok(Object.hasOwn(TITLE_ICONS,key),file+': '+key);
  assert.doesNotMatch(html,/<button\b[^>]*data-title-icon/);
 }
 const app=read('js/app.js');
 assert.match(app,/make\('span', view.title, 'guide-title-text'\), guideTitleIcon\(guides.get\(item.id\)\)/);
 assert.match(app,/make\('a', view.title\), guideTitleIcon\(guide\)/);
 assert.match(app,/guideDisplay\(guides.get\(item.id\), item\)/);
 assert.match(app,/link.setAttribute\('aria-label', view.title \+ ' \(원문, 새 탭\)'\)/);
 assert.doesNotMatch(app,/withTitleIcon\(make\('button'/);
 assert.match(read('js/meta-page.js'),/guideTitleIcon\(g\)/);
});

test('search recovery preserves the query and distinguishes category misses from global misses',()=>{
  const mode=filter('T.F.F','modes');
  assert.deepEqual(searchRecovery('T.F.F','modes',mode.shown.length,mode.counts.get('')),{action:'all',count:'선택한 분류에 맞는 공략이 없습니다.',label:'전체 분류에서 1건 보기'});
  const duplicate=filter('3풀 이하 추천 덱','modes');
  assert.equal(searchRecovery('3풀 이하 추천 덱','modes',duplicate.shown.length,duplicate.counts.get('')).label,'전체 분류에서 1건 보기');
  const miss=filter('실재하지않는카드명XYZ','strategy');
  assert.deepEqual(searchRecovery('실재하지않는카드명XYZ','strategy',0,miss.counts.get('')),{action:'edit',count:'검색어에 맞는 공략이 없습니다.',label:'검색어 수정'});
  assert.equal(searchRecovery('XYZ','',0,0).action,'edit');
  assert.equal(searchRecovery('T.F.F','archetype',1,1),null);
  assert.equal(searchRecovery('  ','',35,35),null);
});
test('recovery action is conditional and neither category recovery nor query editing clears input',()=>{
  const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
  assert.match(home,/id="search-recovery" type="button" aria-controls="results" hidden/);
  assert.match(app,/recoveryButton.hidden = !recovery/);
  assert.match(app,/recoveryButton.textContent = recovery\?\.label/);
  const action=app.slice(app.indexOf("byId('search-recovery').addEventListener"),app.indexOf("search.addEventListener('input'"));
  assert.match(action,/location.hash = 'guides'/);
  assert.match(action,/search.focus\(/);
  assert.doesNotMatch(action,/search.value\s*=/);
});

test('V.223 directory uses nine unified cards with icons and explicit destination arrows', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const directory=html.slice(html.indexOf('<div id="page-tools"'),html.indexOf('<section id="feedback"'));
  assert.equal([...directory.matchAll(/class="ui-card directory-card"/g)].length,9);
  assert.equal([...directory.matchAll(/class="directory-icon"/g)].length,9);
  assert.equal([...directory.matchAll(/class="directory-arrow" aria-hidden="true">›/g)].length,6);
  assert.equal([...directory.matchAll(/class="directory-arrow" aria-hidden="true">↗/g)].length,3);
  assert.match(directory,/data-fold-key="external"[^>]*aria-controls="external-body"/);
  assert.match(directory,/id="tool-shortcuts"/);
  assert.match(directory,/id="external-links"/);
});
test('V.223 dynamic external references remain separated from local tool navigation',()=>{
 const ext=JSON.parse(readFileSync(new URL('../data/external-links.json',import.meta.url),'utf8'));
 assert.deepEqual(ext.links.map(x=>x.url),['https://snapcomplete.com/','https://marvelsnapzone.com/','https://snap.untapped.gg/']);
 assert.deepEqual(ext.shortcuts.map(x=>x.url),['https://snap.untapped.gg/ko/cards','https://snapcomplete.com/play/decks']);
 assert.deepEqual(ext.externalSites.map(x=>x.url),['https://snap.fan/','https://snap.fan/cards/']);
 assert.ok([...ext.links,...ext.shortcuts,...ext.externalSites].every(x=>x.title.endsWith('↗')));
 assert.equal(new Set([...ext.links,...ext.shortcuts,...ext.externalSites].map(x=>x.url)).size,7);
});
test('B comic tools directory uses scoped panel, semantic colors and responsive rules',()=>{
 const source=readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
 const css=source.split('/* V.dev B — data & tools directory only.')[1].split('/* V.225')[0];
 assert.ok(css);
 assert.match(css,/#page-tools #tools-title \{ margin-block:0; padding-top:8px; \}/);
 assert.match(css,/#page-tools \.service-destinations a\.directory-card \{[\s\S]*?background:var\(--comic-surface\); color:var\(--comic-ink\)/);
 assert.match(css,/border:var\(--comic-panel-border\); border-inline-start:6px solid var\(--tone-accent\)/);
 assert.match(css,/#page-tools \.directory-icon \{[\s\S]*?background:var\(--category\); color:var\(--comic-white\)/);
 assert.match(css,/#page-tools \.directory-more \{[\s\S]*?min-height:44px;[\s\S]*?background:var\(--comic-yellow\)/);
 assert.match(css,/#page-tools \.tool-destinations \{ grid-template-columns:minmax\(0,1fr\); \}/);
 assert.match(css,/#page-tools #external-links \{ grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,10rem\),1fr\)\); \}/);
 assert.match(source,/\.guide-shell:has\(#page-tools:not\(\[hidden\]\)\)/);
 assert.doesNotMatch(css,/text-overflow|line-clamp|overflow:\s*hidden/);
});

test('B comic guide library preserves scoped panels, semantic category colors and full text',()=>{
 const source=readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
 const css=source.split('/* V.dev B — guide library:')[1].split('/* V.dev B — comic shell')[0];
 assert.ok(css);
 assert.match(css,/#page-guides \.card \{[\s\S]*?display:flex; flex-direction:column;[\s\S]*?background:var\(--comic-surface\)/);
 assert.match(css,/#page-guides \.card \.guide-preview \{[\s\S]*?background:var\(--comic-paper\)/);
 assert.match(css,/#page-guides #filters \.category-filter\[data-tone\]\[aria-pressed="true"\] \{[\s\S]*?background:var\(--category\); color:var\(--comic-white\)/);
 assert.match(css,/#page-guides \.guide-group \.group-heading \{[\s\S]*?background:var\(--category\)/);
 assert.match(css,/#page-guides :is\(\.summary-switch:has\(input:checked\),\.description-toggle\[aria-expanded="true"\],\.bookmark-toggle\[aria-pressed="true"\],#search-recovery\)/);
 assert.match(css,/#page-guides #filters \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/);
 assert.match(css,/#page-guides #filters \.category-filter \{ min-height:48px;/);
 assert.match(source,/\.guide-shell:has\(#page-guides:not\(\[hidden\]\)\)/);
 assert.doesNotMatch(css,/text-overflow|line-clamp|overflow:\s*hidden/);
});

test('every page has an icon, a description and a share preview that exists',()=>{
 const site='https://snapguide-kr.pages.dev/';
 for(const file of ['index.html','cards.html','deck.html','currency.html','meta.html','ota.html','patch-notes.html','modes.html','my-decks.html','move.html']){
  const page=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.match(page,/<meta name="description" content="[^"]{10,}">/,file);
  assert.ok(page.includes('property="og:url" content="'+site+(file==='index.html'?'':file)+'"'),file);
  const image=page.match(/property="og:image" content="([^"]+)"/)[1];assert.ok(image.startsWith(site),file);
  for(const path of [image.slice(site.length),...[...page.matchAll(/rel="(?:icon|apple-touch-icon)"[^>]*href="\.\/([^"?]+)/g)].map(m=>m[1])])assert.ok(readFileSync(new URL('../'+path,import.meta.url)).length>500,path);
 }
});

test('webshop is one native link immediately after the season and before the home navigation',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const home=html.slice(html.indexOf('<div id="page-home"'),html.indexOf('<div id="page-season"'));
 const banner=home.match(/<\/section>\s*(<a class="home-webshop" [\s\S]*?<\/a>)\s*<nav class="home-menu"/)?.[1];
 assert.ok(banner);
 assert.match(banner,/href="https:\/\/shop\.marvelsnap\.com\/ko-KR"/);
 assert.match(banner,/<strong>무료 보상 받기<\/strong><small>공식 웹상점<\/small>/);
 assert.equal([...banner.matchAll(/<a /g)].length,1);
 assert.doesNotMatch(banner,/매일|\d+ 크레딧/);
 const css=readFileSync(new URL('../css/board.css',import.meta.url),'utf8');
 assert.match(css,/#page-home > \.season-hero \{ grid-column:1; grid-row:1; \}/);
 assert.match(css,/#page-home > \.home-urgent \{ grid-column:2; grid-row:1; \}/);
 assert.match(css,/#page-home > \.home-webshop \{ grid-column:1 \/ -1; grid-row:2; \}/);
 assert.match(css,/#page-home > \.home-menu \{ grid-column:1 \/ -1; grid-row:3; \}/);
 assert.match(css,/#page-home > \.home-news \{ grid-column:1 \/ -1; grid-row:4; \}/);
 assert.match(css,/\.home-webshop:focus-visible \{ outline:3px solid/);
 assert.match(css,/min-height:76px/);
 assert.match(css,/@media\(max-width:340px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 // Text and action contrast on their declared color surfaces in both themes.
 const lum=hex=>{const rgb=hex.match(/.{2}/g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const [ink,bg] of [['FFD02E','17283F'],['F4F6FA','17283F'],['111111','FFD02E']])assert.ok(contrast(ink,bg)>=4.5);
});
test('supplementary links load into the correct category and each list reports a fetch error', async()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const external=html.slice(html.indexOf('<div class="tool-links"'),html.indexOf('<section id="external"'));
 const stats=html.slice(html.indexOf('<section id="external"'),html.indexOf('<section id="feedback"'));
 assert.match(external,/>외부 사이트<\/h2>/);
 assert.match(external,/id="external-sites"/);
 assert.doesNotMatch(external,/id="(?:external-links|tool-shortcuts)"/);
 assert.match(stats,/>통계 사이트<\/h2>/);
 assert.match(stats,/id="external-links"/); assert.match(stats,/id="tool-shortcuts"/);
 assert.doesNotMatch(stats,/id="external-sites"/);
 const data=JSON.parse(readFileSync(new URL('../data/external-links.json',import.meta.url),'utf8'));
 const source=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf('function loadSupplementary()'),source.indexOf('window.setInterval(refreshSeasonClock'));
 for(const fail of [false,true]){
   const lists=new Map();
   const loadData=async name=>{if(name==='external-links'){if(fail)throw Error('offline');return data;}return {};};
   const context={loadData,showLinks:(id,links)=>lists.set(id,links),byId:id=>({replaceChildren:(message)=>lists.set(id,message)}),make:(tag,text)=>text,showSeason:()=>{},showUpdates:()=>{},showWeeklySummary:()=>{},showTierNews:()=>{},supplementaryFailure:()=>{}};
   await runInNewContext(fn+'\nloadSupplementary()',context);
   for(const [id,key] of [['external-links','links'],['tool-shortcuts','shortcuts'],['external-sites','externalSites']]){
     assert.equal(lists.get(id),fail?'링크를 불러오지 못했습니다.':data[key]);
   }
 }
});
