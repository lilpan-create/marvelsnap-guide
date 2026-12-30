import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {turnDirection} from '../js/navigation.js';

test('screens slide in the order of the bottom tabs',()=>{
 assert.equal(turnDirection('','#season'),'next');
 assert.equal(turnDirection('#tools','#guides=archetype'),'prev');
 assert.equal(turnDirection('#tools','#personal'),'next');
 assert.equal(turnDirection('#personal','#home'),'prev');
});
test('moving inside one screen does not slide',()=>{
 assert.equal(turnDirection('','#home'),null);
 // 내 저장 is its own screen, even though it shares the guide panel.
 assert.equal(turnDirection('#guides','#personal'),'next');assert.equal(turnDirection('#personal','#guides=beginner'),'prev');
 assert.equal(turnDirection('#guides','#guides=beginner'),null);
 assert.equal(turnDirection('#season','#season=2026-12-30'),null);
});
test('the slide has a fallback and a reduced-motion version',()=>{
 const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../css/unify.css',import.meta.url),'utf8');
 assert.match(app,/!document\.startViewTransition\) \{ navigate\(\); return; \}/);
 assert.match(css,/prefers-reduced-motion:reduce\) \{\s+::view-transition-old\(root\) \{ animation-name:none/);
});
test('every page opts in to sliding between files',()=>{
 const root=new URL('../',import.meta.url);
 for(const f of readdirSync(root).filter(f=>f.endsWith('.html'))) assert.match(readFileSync(new URL(f,root),'utf8'),/<style>@view-transition \{ navigation:auto; \}<\/style>/,f);
});
