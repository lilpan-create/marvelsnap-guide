import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindToolTheme} from '../js/tool-theme.js';
import {STORAGE_KEY, normalizePreferences} from '../js/preferences.js';
const readFile = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
function fixture({stored = {theme:'dark',bookmarks:['a'],recent:['b']},available=true,allowWrite=true}={}) {
 const root={dataset:{}}, attrs={}, callbacks={}, click={};
 const button={hidden:true, textContent:'', setAttribute:(k,v)=>attrs[k]=v,addEventListener:(k,v)=>click[k]=v};
 const writes=[];
 bindToolTheme({root,button,read:()=>({available,state:normalizePreferences(stored)}),
  write:state=>{writes.push(state);if(allowWrite)stored=state;return allowWrite;},listen:(k,v)=>callbacks[k]=v});
 return {root,button,attrs,click,callbacks,writes,setStored:s=>stored=s};
}
test('tool theme toggle preserves the latest bookmark and recent record',()=>{
 const f=fixture(); assert.equal(f.root.dataset.theme,'dark'); assert.equal(f.button.hidden,false);
 f.setStored({theme:'dark',bookmarks:['new'],recent:['b','c']});
 f.click.click(); assert.equal(f.root.dataset.theme,'light');assert.equal(f.attrs['aria-label'],'어두운 테마');
 assert.deepEqual(f.writes,[{theme:'light',bookmarks:['new'],recent:['b','c']}]);
 f.click.click();assert.equal(f.root.dataset.theme,'dark');assert.equal(f.attrs['aria-label'],'밝은 테마');
});
test('theme listens to preference storage and pageshow changes, ignores unrelated keys',()=>{
 const f=fixture();f.setStored({theme:'light'});f.callbacks.storage({key:'other'});assert.equal(f.root.dataset.theme,'dark');
 f.callbacks.storage({key:STORAGE_KEY});assert.equal(f.root.dataset.theme,'light');
 f.setStored({theme:'dark'});f.callbacks.pageshow();assert.equal(f.root.dataset.theme,'dark');
 f.setStored({theme:'light'});f.callbacks.storage({key:null});assert.equal(f.root.dataset.theme,'light');
});
test('unavailable or write-blocked storage still allows toggling in the current tab',()=>{
 for(const f of [fixture({available:false}),fixture({allowWrite:false})]){
  f.click.click();assert.equal(f.root.dataset.theme,'light');
  f.click.click();assert.equal(f.root.dataset.theme,'dark');
 }
});
test('all tool pages share seven header destinations and five bottom tabs, category context preserved',()=>{
 for(const file of ['cards','currency','meta','ota','patch-notes','deck']) {
  const html=readFile(file+'.html');
  const header=html.match(/<nav aria-label="주 메뉴" class="page-nav">([\s\S]*?)<\/nav>/)[1];
  const tabs=html.match(/<nav class="mobile-tabs"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...header.matchAll(/<a [^>]+>([^<]+)<\/a>/g)].map(m=>m[1]),['홈','캘린더','공략','도구','내 공략','OTA','패치노트']);
  assert.deepEqual([...tabs.matchAll(/<span>([^<]+)<\/span>/g)].map(m=>m[1]),['홈','캘린더','공략','도구','내 공략']);
  assert.equal([...tabs.matchAll(/aria-current="location"/g)].length,1);
  assert.match(html,/class="guide-shell tool-shell"/);assert.match(html,/tool-theme\.js\?v=dev/);
  assert.match(html,/id="theme-toggle" hidden/);assert.match(html,/class="header-search" href="\.\/\?v=dev#guides"/);
  assert.match(html,/viewport-fit=cover/);assert.match(html,/id="main" tabindex="-1"/);
  assert.match(html,/V\.dev/);
 }
 assert.match(readFile('currency.html'),/href="\.\/#guides=economy"/);
 assert.match(readFile('meta.html'),/href="\.\/#guides=strategy"/);
});
test('shared tokens preserve A-style palette and define sticky calculator clearance',()=>{
 const css=readFile('css/site.css');for(const token of ['--ui-accent:#ffd16f','--ui-primary:#f9cf75','--ui-card:#25364e','--ui-chrome:#111c2d','--ui-control-size:44px','--ui-header-height:58px','--ui-bottom-space:67px'])assert.ok(css.includes(token),token);
 assert.match(css,/\.tool-shell \.calculator \.calc-mobile-summary\s*\{\s*inset-block-start:calc\(var\(--ui-header-height\)/);
});
