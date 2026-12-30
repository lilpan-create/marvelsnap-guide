import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {updateType,selectUpdates,updateSourceLinks} from '../js/update-records.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(read('data/updates.json'));
test('OTA and client patch form disjoint complete subsets in descending date order',()=>{
 const before=JSON.stringify(data);
 const ota=selectUpdates(data,'ota'),patch=selectUpdates(data,'patch');
 assert.deepEqual(ota.map(x=>x.id),['ota-2026-12-17','ota-2026-12-03']);
 assert.deepEqual(patch.map(x=>x.id),['patch-2026-12-15']);
 assert.deepEqual(new Set([...ota,...patch].map(x=>x.id)),new Set(data.entries.map(x=>x.id)));
 assert.equal(JSON.stringify(data),before);
});
test('older/newer unsorted entries, empty list and legacy OTA alias',()=>{
 assert.equal(updateType('OTA'),'ota');
 assert.equal(updateType('other'),null);
 const newer={...data.entries[0],id:'new',date:'2027-01-02'};
 assert.equal(selectUpdates({entries:[...data.entries].reverse().concat(newer)},'ota')[0],newer);
 assert.deepEqual(selectUpdates({entries:[]},'patch'),[]);
 assert.throws(()=>selectUpdates({},'ota'));
 assert.throws(()=>selectUpdates(data,'other'));
});
test('OTA source links are preserved, patch page contains official links only',()=>{
 assert.deepEqual(updateSourceLinks(data,'ota'),data.links);
 assert.deepEqual(updateSourceLinks(data,'patch'),data.links.filter(x=>x.title!=='갤러리 OTA 기록'));
});
test('home navigation and notice panel provide separate destinations, pages cross-link',()=>{
 const home=read('index.html');
 const menu=home.match(/<nav aria-label="주 메뉴" class="page-nav">([\s\S]*?)<\/nav>/)[1];
 const tools=home.match(/<nav class="tool-update-links"[^>]*>([\s\S]*?)<\/nav>/)[1];
 for(const section of [menu,tools]){
  assert.equal([...section.matchAll(/href="\.\/ota\.html\?v=dev"/g)].length,1);
  assert.equal([...section.matchAll(/href="\.\/patch-notes\.html\?v=dev"/g)].length,1);
 }
 for(const [file,type] of [['ota.html','ota'],['patch-notes.html','patch']]){
  const html=read(file);
  assert.match(html,new RegExp('data-update-type="'+type+'"'));
  assert.match(html,/href="\.\/ota\.html\?v=dev"/);
  assert.match(html,/href="\.\/patch-notes\.html\?v=dev"/);
  assert.equal([...html.matchAll(/aria-current="page"/g)].length,2);
  assert.match(html,/href="\.\/\?v=dev#updates"/);
 }
 // The news list links the latest notice of each kind; #updates still lands on it.
 assert.match(home,/id="updates"/);const app=read('js/app.js');assert.match(app,/'OTA','\.\/ota\.html\?v=dev'/);assert.match(app,/'패치','\.\/patch-notes\.html\?v=dev'/);
});
test('page uses same local data and preserves date, notes and exact source URL',()=>{
 const js=read('js/updates-page.js');
 for (const code of ["new URL('../data/updates.json'","selectUpdates(data, type)","item.date","item.note","link.href = item.url","data.verifiedAt","등록된 기록이 없습니다.","업데이트 기록을 불러오지 못했습니다."]) assert.ok(js.includes(code),code);
 assert.doesNotMatch(js,/fetch\(['"]https?:/);
});
test('desktop preserves OTA/patch destinations; mobile uses the five-tab navigation',()=>{
 const home=read('index.html');
 const menu=home.match(/<nav aria-label="주 메뉴" class="page-nav">([\s\S]*?)<\/nav>/)[1];
 const labels=[...menu.matchAll(/<a [^>]+>([^<]+)<\/a>/g)].map(x=>x[1]);
 assert.deepEqual(labels,['홈','캘린더','공략','도구','내 저장','OTA','패치노트']);
 assert.match(read('css/site.css'),/\.bar \.page-nav \{ display:grid; grid-template-columns:repeat\(3,minmax\(0,1fr\)\); \}/);
});

test('OTA and patch use scoped B comic styles without changing the shared schedule logic',()=>{
 const style=read('css/updates.css');
 for(const file of ['ota.html','patch-notes.html']) assert.match(read(file),/href="\.\/css\/updates\.css\?v=dev"/);
 assert.doesNotMatch(read('index.html'),/css\/updates\.css/);
 for(const token of ['--comic-surface','--comic-panel-border','--comic-panel-shadow','--comic-title','--comic-yellow','--comic-red']) assert.ok(style.includes('var('+token+')'),token);
 assert.match(style,/\.update-page \.schedule-row/);
 assert.match(style,/\.update-page a:focus-visible/);
 assert.match(style,/@media\(max-width:38rem\)/);
 assert.match(style,/--update-small-title:23px/);
 assert.match(style,/--update-small-title:20px/);
 assert.match(style,/\.update-page \.update-destinations a\[aria-current="page"\] \{[^}]*background:var\(--comic-yellow\)/);
});
