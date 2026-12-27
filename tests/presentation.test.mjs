import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideDisplay } from '../js/presentation.js';
import { matches } from '../js/search.js';

const catalog=JSON.parse(readFileSync(new URL('../data/guides.json', import.meta.url)));
const categories=JSON.parse(readFileSync(new URL('../data/categories.json', import.meta.url)));
const names=new Map(categories.map(c=>[c.id,c.name]));
const search=q=>catalog.guides.filter(g=>matches(g,catalog.placements.filter(p=>p.id===g.id),names,q));

test('34 guides have unique, nonempty display labels and temporal/source context',()=>{
  assert.equal(catalog.guides.length,34);
  assert.equal(catalog.placements.length,35);
  assert.equal(new Set(catalog.guides.map(g=>g.display.title)).size,34);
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
    {title:'배치',description:'배치 설명',context:'',originalTitle:'배치'});
  assert.deepEqual(guideDisplay(undefined),{title:'',description:'',context:'',originalTitle:''});
});
test('blank display values use legacy values',()=>{
  assert.deepEqual(guideDisplay({title:'원문',description:'원문 설명',display:{title:' ',description:null,context:''}}),
    {title:'원문',description:'원문 설명',context:'',originalTitle:'원문'});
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
  assert.match(catalog.guides.find(g=>g.id==='helpshift-551').display.context,/게시일 미확인/);
});

test('spacing and punctuation variations still find the same guide',()=>{
  for(const q of ['T.F.F','T F F','T-F-F','ＴＦＦ']) assert.deepEqual(search(q).map(g=>g.id),['dc-663005'],q);
  assert.deepEqual(search('스냅 컴 플 리 트').map(g=>g.id),['dc-665878']);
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

test('narrow home typography uses scoped word wrapping and nonshrinking link indicator',()=>{
  const css = readFileSync(new URL('../css/site.css',import.meta.url),'utf8');
  const home = readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const mobile = css.slice(css.indexOf('/* Home only:'));
  assert.match(mobile,/@media \(max-width: 38rem\)/);
  assert.match(mobile,/\.hero-copy h1,\s*\.hero-copy p,\s*\.primary-shortcuts a,\s*\.more-shortcuts a\s*\{\s*word-break: keep-all;/);
  assert.match(mobile,/\.hero-art\s*\{\s*inset-inline-start: 64%;/);
  assert.match(mobile,/\.primary-shortcuts a > span\[aria-hidden="true"\]\s*\{\s*flex: none;/);
  assert.match(home,/site\.css\?v=122/);
});
