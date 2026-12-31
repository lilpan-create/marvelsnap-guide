import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {parseArt,cardSlug} from '../js/cards.js';
const root=new URL('../',import.meta.url),read=n=>JSON.parse(readFileSync(new URL(n,root),'utf8'));
const data=read('data/card-art.json'),cards=read('data/cards.json').cards,art=parseArt(data,cards);
test('the page address comes from the English name',()=>{
  // Addresses seen on SnapComplete on 2026-12-31.
  for(const [name,slug] of [['Wasp','wasp'],["M'Baku",'mbaku'],['U.S. Agent','u-s-agent'],['Araña','arana'],['Jeff the Baby Dolphin!?','jeff-the-baby-dolphin'],['Gambit & Shang-Chi Doomsday','gambit-shang-chi-doomsday'],['H.E.R.B.I.E.','h-e-r-b-i-e'],['Mobius M. Mobius','mobius-m-mobius'],['X-23','x-23'],['Miles Morales Spider-Man','miles-morales-spider-man']])assert.equal(cardSlug(name),slug);
  assert.equal(new Set(cards.map(c=>cardSlug(c.nameEn))).size,cards.length);
});
test('every listed card is known, and its picture is small and present',()=>{
  assert.equal(art.size,data.cards.length);
  const files=[...art.values()].map(v=>v.file);
  for(const f of files)assert.ok(statSync(new URL(f,root)).size<30_000,f);
  assert.deepEqual(readdirSync(new URL('assets/cards/',root)).map(f=>'assets/cards/'+f).sort(),files.sort());
});
test('a missing or broken list shows no pictures',()=>{
  for(const bad of [null,{},{cards:{}},{cards:['Nobody']}])assert.equal(parseArt(bad,cards).size,0);
});
test('all approved zero-, one-, two-, three-, four- and six-plus-cost cards have pictures',()=>{
  // SnapComplete supplied data still marks CyclopsDoomsday as unreleased.
  const withheld=new Set(['CyclopsDoomsday']);
  const approved=cards.filter(c=>(c.cost<=4||c.cost>=6)&&!withheld.has(c.id)).map(c=>c.id).sort();
  assert.deepEqual([...data.cards].sort(),approved);
  assert.equal(art.size,new Set(data.cards).size);
});
