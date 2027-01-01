import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog} from '../js/cards.js';
import {selectHomeNews,effectParts,createHomeNewsController} from '../js/home-news.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read('data/'+p+'.json'));
const news=json('home-news'),rawCards=json('cards'),art=json('card-art'),{cards}=parseCatalog(rawCards,{published:true});
const now=Date.parse('2027-01-02T00:00:00+09:00');
test('both highlights use verified catalog IDs and their own sourced card art',()=>{
  const slides=selectHomeNews(news,cards,art,now);
  assert.deepEqual(slides.map(x=>x.card.id),['CyclopsDoomsday','DoomGuard']);
  assert.deepEqual(slides.map(x=>x.art.file),['assets/cards/cyclops-doomsday.webp','assets/cards/doom-guard.webp']);
  assert.equal(slides[0].art.page,'https://snapcomplete.com/cards/cyclops-doomsday');
  const parts=effectParts(slides[0].card.effectSummary,slides[0].skillTitle);
  assert.equal(parts.length,2);assert.match(parts[0].body,/^턴 시작/);assert.match(parts[1].heading,/옵틱 블래스트.*스킬/);
  assert.equal(slides[1].code,'DOOMGUARD2026');assert.match(slides[1].note,/유효 여부/);
  assert.equal(selectHomeNews(news,cards,art,Date.parse('2026-12-30T03:59:59+09:00')).length,1);
  assert.equal(selectHomeNews(news,cards,{},now)[0].art,null);
});
test('date boundaries and disabled items, invalid schemas, duplicate IDs, invalid codes, missing cards and unsafe sources',()=>{
  const sample=structuredClone(news);sample.items[0].endsAt=new Date(now).toISOString().replace('.000','');
  assert.equal(selectHomeNews(sample,cards,art,now-1).length,2);
  assert.equal(selectHomeNews(sample,cards,art,now).length,1);
  sample.items[1].enabled=false;assert.equal(selectHomeNews(sample,cards,art,now).length,0);
  for(const patch of [{cardId:'Unknown'},{source:'javascript:alert(1)'},{startsAt:'bad'},{id:sample.items[1].id},{kind:'bad'},{enabled:1}]){
    const bad=structuredClone(news);Object.assign(bad.items[0],patch);assert.throws(()=>selectHomeNews(bad,cards,art,now));
  }
  const bad=structuredClone(news);bad.items[1].code='<script>';assert.throws(()=>selectHomeNews(bad,cards,art,now));
  assert.throws(()=>selectHomeNews({},cards,art,now));
});
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.attributes={};this.dataset={};this.style={};this.hidden=false;this.textContent='';}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,fn){this.handlers[k]=fn;}
  querySelector(k){return this.nodes[k];}
  contains(n){return this===n||this.children.some(c=>c.contains?.(n));}
  focus(){this.focused=true;}
  setPointerCapture(id){this.captured=id;}
  dispatch(k,props={}){const e={target:this,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...props};this.handlers[k]?.(e);return e;}
}
const walk=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>walk(n,tag))];
const tick=()=>new Promise(r=>setImmediate(r));
test('actual controller: home-only fetch, links, buttons, keyboard, horizontal gestures, vertical scroll, copy, expiry and navigation',async t=>{
  const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),createTextNode:str=>Object.assign(new Element('#text'),{textContent:str})};t.after(()=>{globalThis.document=original;});
  const panel=new Element('section');panel.hidden=true;panel.nodes={};
  const n={};for(const k of ['viewport','position','controls','dots','prev','next','status'])panel.nodes['[data-highlights-'+k+']']=n[k]=new Element('div');
  const data=structuredClone(news);data.items[0].endsAt='2027-01-03T00:00:00+09:00';data.items[1].endsAt='2027-01-04T00:00:00+09:00';
  let current=now,requests=0,copied='';
  const ctl=createHomeNewsController({panel,now:()=>current,copyText:async s=>{copied=s;},fetcher:async u=>{requests++;return Response.json(({ 'home-news.json':data,'cards.json':rawCards,'card-art.json':art})[u.pathname.split('/').at(-1)]);}});
  ctl.showPage('season');await ctl.refresh();assert.equal(requests,0);
  ctl.showPage('home');await ctl.refresh();assert.equal(requests,3);assert.equal(panel.hidden,false);
  const [first,second]=n.viewport.children;assert.equal(first.dataset.active,'true');assert.equal(second.inert,true);
  assert.equal(n.position.textContent,'1 / 2');assert.equal(n.prev.disabled,true);
  assert.ok(walk(first,'a').some(x=>x.href==='./cards.html?v=dev#card=CyclopsDoomsday'));
  assert.ok(walk(first,'a').some(x=>x.href==='https://snapcomplete.com/cards/cyclops-doomsday'));
  assert.ok(walk(second,'a').some(x=>x.href==='https://shop.marvelsnap.com/ko-KR'));
  assert.equal(walk(first,'strong')[0].textContent,'턴 시작: ');
  n.next.dispatch('click');assert.equal(second.dataset.active,'true');assert.equal(n.next.disabled,true);
  walk(second,'button')[0].dispatch('click');await tick();assert.equal(copied,'DOOMGUARD2026');assert.match(n.status.textContent,/복사했습니다/);
  n.dots.children[0].dispatch('click');assert.equal(first.dataset.active,'true');
  assert.equal(n.viewport.dispatch('keydown',{key:'End'}).prevented,true);assert.equal(second.dataset.active,'true');
  n.viewport.dispatch('keydown',{key:'Home'});assert.equal(first.dataset.active,'true');
  const pointer=(k,x,y,type='touch')=>n.viewport.dispatch(k,{pointerId:1,button:0,clientX:x,clientY:y,isPrimary:true,pointerType:type,cancelable:true});
  pointer('pointerdown',100,20);assert.equal(pointer('pointermove',96,80).prevented,undefined);pointer('pointerup',96,80);assert.equal(first.dataset.active,'true');
  pointer('pointerdown',150,20);assert.equal(pointer('pointermove',90,22).prevented,true);pointer('pointerup',90,22);assert.equal(second.dataset.active,'true');
  assert.equal(n.viewport.dispatch('click').prevented,true);
  pointer('pointerdown',50,20,'mouse');pointer('pointermove',110,21,'mouse');pointer('pointerup',110,21,'mouse');assert.equal(first.dataset.active,'true');
  ctl.showPage('tools');await ctl.refresh();assert.equal(requests,3);
  current=Date.parse(data.items[0].endsAt);ctl.showPage('home');await ctl.refresh();assert.equal(n.viewport.children.length,1);assert.equal(n.controls.hidden,true);
  current=Date.parse(data.items[1].endsAt);await ctl.refresh();assert.equal(panel.hidden,true);assert.equal(requests,3);
});
test('home placement and desktop grid preserve existing regions; no duplicate season video',()=>{
  const html=read('index.html'),home=html.slice(html.indexOf('id="page-home"'),html.indexOf('id="page-season"'));
  assert.match(home,/home-menu[\s\S]*id="home-urgent"[\s\S]*id="official-season-video"[\s\S]*id="home-highlights"[\s\S]*id="home-news"/);
  assert.equal((html.match(/id="official-season-video"/g)||[]).length,1);
  const css=read('css/board.css');
  for(const [c,row] of [['home-urgent',1],['home-menu',3],['home-spotlight',4],['home-news',5]])assert.match(css,new RegExp('\\.'+c+' \\{[^}]*grid-row:'+row));
  assert.match(read('css/home-news.css'),/touch-action:pan-y/);
});
