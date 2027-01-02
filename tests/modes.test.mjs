import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {eventStatus,upcomingEvents} from '../js/calendar.js';
import {orderModes,modeCard} from '../js/modes-page.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {modes,verifiedAt}=JSON.parse(read('data/modes.json')),{events}=JSON.parse(read('data/season.json'));
const cards=new Set(JSON.parse(read('data/cards.json')).cards.map(c=>c.id));
const event=id=>events.find(e=>e.id===id),at=s=>Date.parse(s+'+09:00');

test('every mode summary is short, dated and sourced',()=>{
 assert.match(verifiedAt,/^\d{4}-\d{2}-\d{2}$/);
 assert.equal(new Set(modes.map(m=>m.id)).size,modes.length);
 for(const m of modes){
  for(const key of ['id','name','nameEn','summary','basis'])assert.ok(m[key]?.trim(),m.id+' '+key);
  assert.ok(m.facts.length>=4&&m.facts.length<=6&&m.tips.length>=2&&m.tips.length<=4,m.id);
  for(const f of m.facts)assert.ok(f.label&&f.value&&f.value.length<=60,m.id+' '+f.label);
  assert.ok(m.sources.length);for(const s of m.sources)assert.match(s.url,/^https:\/\/(marvelsnap\.com|marvelsnap\.helpshift\.com|gall\.dcinside\.com)\//);
  assert.match(m.basis,/20\d{2}년/,m.id);
 }
});
test('calendar links lead to an existing mode summary and catalog card',()=>{
 for(const e of events){if(e.mode)assert.ok(modes.some(m=>m.id===e.mode),e.id);if(e.card)assert.ok(cards.has(e.card),e.id);}
 for(const e of events.filter(e=>e.kind==='게임 모드'))assert.ok(e.mode,e.id);
});
test('a mode that is on now comes first',()=>{
 assert.equal(orderModes(modes,events,at('2026-12-06T12:00:00'))[0].id,'arena');
 assert.equal(orderModes(modes,events,at('2026-12-30T12:00:00'))[0].id,'draft');
 assert.deepEqual(orderModes(modes,events,at('2027-02-01T12:00:00')).map(m=>m.id),modes.map(m=>m.id));
});
test('releases are not called unconfirmed or ended',()=>{
 const label=(id,t)=>eventStatus(event(id),at(t)).label;
 assert.equal(label('release-cyclops','2026-12-29T12:00:00'),'예정');
 assert.equal(label('release-cyclops','2026-12-30T07:00:00'),'출시됨');
 assert.equal(label('release-cyclops','2027-01-02T07:00:00'),'출시됨');
 assert.equal(label('ota-2026-12-17','2026-12-18T09:00:00'),'오늘 적용 예정');
 assert.equal(label('ota-2026-12-17','2026-12-19T09:00:00'),'적용됨');
 assert.equal(label('draft','2026-12-30T07:00:00'),'진행 중 · D-4');
 assert.equal(label('draft','2027-01-04T07:00:00'),'종료');
 assert.equal(label('winterverse','2026-12-30T07:00:00'),'기간 중 · 시각 미확인');
 assert.equal(label('winterverse','2026-12-15T07:00:00'),'예정');
 assert.equal(label('winterverse','2026-12-16T07:00:00'),'시각 미확인');
 assert.equal(label('season-end','2026-12-30T07:00:00'),'D-7');
 assert.equal(label('season-end','2027-01-06T02:00:00'),'오늘 종료');
 assert.equal(label('season-end','2027-01-06T05:00:00'),'종료');
});
test('next events are the nearest ones not started yet',()=>{
 assert.deepEqual(upcomingEvents(events,at('2026-12-30T07:00:00')).map(e=>e.id),['draft-xp-1230','new-year','rush-0103']);
});

// Original user-supplied PNGs, identified by logo and byte-for-byte source digest.
const bannerHashes={
 'arena':'dbb8581e655f369a3cb8961e9a73355f81989d7aa199c780d1592149ecb8a50f',
 'diner':'39c9f6bdc5db4e6700737f0e95ff39d959564e6fac89d702e1f85f894f85afd5',
 'draft':'30d0d6eef4a2601fd1e05db457cccbe55347ef7ec6a030b835f02e145eff084c',
 'high-voltage':'5f4f6366cd0e23a51b5316df7c5fb47272477edb6b9351ea0b2ba434a1d90d90',
 'sanctum-surge':'04a2cf337c2455d63348062084c707b707abe9f6870bed15239497a04a0357d6',
 'team-clash':'b7f9b32d7d1d08e93b1c9d769dfefa8d132ad4bcc3cca8c0743e7269a832ac5c'
};
test('six supplied mode PNGs retain exact bytes and 850 by 283 dimensions',()=>{
 const dir=new URL('../assets/modes/',import.meta.url);
 assert.deepEqual(readdirSync(dir).sort(),Object.keys(bannerHashes).sort().map(id=>id+'.png'));
 for(const [id,digest] of Object.entries(bannerHashes)){
  const bytes=readFileSync(new URL(id+'.png',dir));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),850);assert.equal(bytes.readUInt32BE(20),283);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,id);
 }
});
test('mode cards attach the correct optional image before existing content and recover from image failure',()=>{
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.listeners={};}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,v){this.listeners[k]=v;}
  remove(){this.parent.children=this.parent.children.filter(child=>child!==this);}
 }
 const original=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag)};
 try{
  for(const mode of modes){
   const card=modeCard(mode);
   const expected=Object.hasOwn(bannerHashes,mode.id);
   assert.equal(card.id,mode.id);
   assert.equal(card.attributes['aria-labelledby'],mode.id+'-title');
   const imgs=card.children.filter(n=>n.tag==='img');
   assert.equal(imgs.length,Number(expected),mode.id);
   if(expected){
    const [img]=imgs;assert.equal(card.children[0],img);
    assert.equal(img.src,'./assets/modes/'+mode.id+'.png?v=dev');
    assert.equal(img.alt,'');assert.equal(img.loading,'lazy');assert.equal(img.width,850);assert.equal(img.height,283);
    img.listeners.error();assert.equal(card.children.some(n=>n.tag==='img'),false);
   }
   const [head,summary,facts,tipTitle,tips,foot]=card.children;
   assert.equal(head.children[0].textContent,mode.name);
   assert.equal(summary.textContent,mode.summary);
   assert.deepEqual(facts.children.map(r=>r.children.map(n=>n.textContent)),mode.facts.map(f=>[f.label,f.value]));
   assert.equal(tipTitle.textContent,'알아 두기');
   assert.deepEqual(tips.children.map(n=>n.textContent),mode.tips);
   assert.deepEqual(foot.children[1].children.map(a=>a.href),mode.sources.map(s=>s.url));
  }
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});
