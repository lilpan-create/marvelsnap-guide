import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=f=>readFileSync(new URL(f,root),'utf8');

test('every page loads the shared touches and still opts in to sliding',()=>{
 for(const f of readdirSync(root).filter(f=>f.endsWith('.html'))) assert.match(read(f),/src="\.\/js\/motion\.js\?v=dev"/,f);
});
test('a copied button shows the result and returns to its own label, even when tapped twice',async()=>{
 globalThis.matchMedia=()=>({matches:false});globalThis.document={addEventListener(){}};
 const {showDone}=await import('../js/motion.js');
 const b={textContent:'코드 복사',offsetWidth:100,style:{minWidth:''},dataset:{}};
 showDone(b);showDone(b);assert.equal(b.textContent,'✓ 복사됨');assert.equal(b.style.minWidth,'100px');
 await new Promise(r=>setTimeout(r,1500));
 assert.equal(b.textContent,'코드 복사');assert.equal(b.style.minWidth,'');assert.equal('done' in b.dataset,false);
});
test('a press never uses the selected color, and calms down with reduced motion',()=>{
 for(const f of ['meta','updates','site','unify']) assert.doesNotMatch(read(`css/${f}.css`),/:active[^{}]*\{[^}]*background:var\(--comic-yellow\)/,f);
 assert.match(read('css/unify.css'),/prefers-reduced-motion:reduce\) \{\s+\.guide-shell #main :is\(a,button:not\(:disabled\),summary\):active \{ transform:none/);
});
