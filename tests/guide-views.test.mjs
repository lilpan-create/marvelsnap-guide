import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GUIDE_VIEW_PREFIX, createGuideViews, guideViewLabel, isGuideOpen} from '../js/guide-views.js';
const storage = (items = new Map()) => () => ({getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)});
test('canonical ID shares count across copies, reload and tabs; different guides do not overwrite',()=>{
 const map=new Map(),get=storage(map),a=createGuideViews(get),b=createGuideViews(get);
 assert.deepEqual(a.read('dc-644250'),{count:0,persistent:true});
 assert.equal(a.record('dc-644250').count,1);
 assert.equal(b.read('dc-644250').count,1);
 assert.equal(b.record('dc-644250').count,2);
 assert.equal(a.record('dc-111').count,1);
 assert.equal(createGuideViews(get).read('dc-644250').count,2);
 assert.equal(map.size,2);
 map.delete(GUIDE_VIEW_PREFIX+'dc-644250');
 assert.equal(a.read('dc-644250').count,0);
});
test('only native noncancelled primary/keyboard click or middle click count',()=>{
 for(const e of [{type:'click',button:0,isTrusted:true},{type:'auxclick',button:1,isTrusted:true}])assert.equal(isGuideOpen(e),true);
 for(const e of [{type:'click',button:0,defaultPrevented:true},{type:'click',button:0,isTrusted:false},{type:'auxclick',button:2},{type:'click',button:2},{type:'keydown',button:0}])assert.equal(isGuideOpen(e),false);
});
test('malformed counts, invalid IDs and maximum safe value cannot corrupt the keyspace',()=>{
 const map=new Map([[GUIDE_VIEW_PREFIX+'a','oops'],[GUIDE_VIEW_PREFIX+'b','-4'],[GUIDE_VIEW_PREFIX+'c',String(Number.MAX_SAFE_INTEGER)]]),v=createGuideViews(storage(map));
 assert.equal(v.record('a').count,1);assert.equal(v.read('b').count,0);
 assert.equal(v.record('c').count,Number.MAX_SAFE_INTEGER);
 assert.equal(v.record('__proto__').persistent,false);
 assert.equal(map.size,3);
});
test('blocked reads and failed writes switch to correctly labelled tab-only counts',()=>{
 const a=createGuideViews(()=>{throw new Error('blocked')});
 assert.deepEqual(a.read('dc-1'),{count:0,persistent:false});
 assert.equal(guideViewLabel(a.record('dc-1')),'이 탭 1회');
 assert.equal(guideViewLabel(a.record('dc-1')),'이 탭 2회');
 const b=createGuideViews(()=>({getItem:()=> '23',setItem:()=>{throw Error('quota')}}));
 assert.equal(guideViewLabel(b.read('dc-1')),'내 열람 23회');
 assert.equal(guideViewLabel(b.record('dc-1')),'이 탭 1회');
 assert.equal(guideViewLabel(b.read('dc-2')),'이 탭 0회');
});
test('actual guide card and all existing original-link activation paths share count, preserving preferences',()=>{
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 assert.match(app,/stats.append\(label, guideViewCount\(item.id\)\)/);
 assert.match(app,/guideViews.record\(id\);\s*syncGuideViewCounts\(\)/);
 for(const text of ['wireGuideLink(link, item.id)','wireGuideLink(link, id)','wireGuideLink(link, link.dataset.guide)','recordRecent(preferences, id)','event.key?.startsWith(GUIDE_VIEW_PREFIX)'])assert.ok(app.includes(text),text);
 assert.doesNotMatch(readFileSync(new URL('../js/guide-views.js',import.meta.url),'utf8'),/fetch\(|XMLHttpRequest|sendBeacon/);
});
