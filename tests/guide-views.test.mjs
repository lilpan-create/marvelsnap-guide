import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isGuideOpen} from '../js/guide-views.js';
test('only native noncancelled primary/keyboard click or middle click count',()=>{
 for(const e of [{type:'click',button:0,isTrusted:true},{type:'auxclick',button:1,isTrusted:true}])assert.equal(isGuideOpen(e),true);
 for(const e of [{type:'click',button:0,defaultPrevented:true},{type:'click',button:0,isTrusted:false},{type:'auxclick',button:2},{type:'click',button:2},{type:'keydown',button:0}])assert.equal(isGuideOpen(e),false);
});
test('every guide link shares one count, and the page shows only the shared total',()=>{
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 for(const text of ['wireGuideLink(link, item.id)','wireGuideLink(link, id)','wireGuideLink(link, link.dataset.guide)','recordRecent(preferences, id)','countGuide(id).then','누적\\u00a0조회'])assert.ok(app.includes(text),text);
 assert.doesNotMatch(app,/내 열람|guideViewCount/);
});
