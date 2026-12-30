import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFoldState, bindFold, bindDescription } from '../js/disclosures.js';

function node() {
  const events = new Map(), classes = new Set();
  return {
    hidden: false, textContent: '', attrs: {}, keyboard: false,
    setAttribute(key, value) { this.attrs[key] = value; },
    addEventListener(name, fn) { events.set(name, fn); },
    emit(name, event = {}) { events.get(name)?.(event); },
    matches(selector) { return selector === ':focus-visible' && this.keyboard; },
    classList: {
      toggle(name, value) { if (value) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    }
  };
}
function preview() {
  const card=node(), link=node(), button=node(), detail=node();
  const control=bindDescription(card,link,button,detail,'테스트 공략');
  return {card,link,button,detail,control};
}
test('major section headings default to open; closing only hides the controlled body', () => {
  const state=createFoldState(), a=node(), b=node(), pa=node(), pb=node();
  bindFold(a,pa,state,'personal','내 공략'); bindFold(b,pb,state,'season','시즌');
  assert.equal(pa.hidden,false); assert.equal(a.attrs['aria-expanded'],'true');
  a.emit('click'); assert.equal(pa.hidden,true); assert.equal(a.textContent,'펼치기');
  assert.equal(a.attrs['aria-expanded'],'false'); assert.equal(pb.hidden,false);
  assert.equal(b.attrs['aria-label'],'시즌 접기');
  a.emit('click'); assert.equal(pa.hidden,false); assert.equal(a.textContent,'접기');
});
test('category collapse survives re-render; new category and major section remain independent', () => {
  const state=createFoldState(), a=node(), p=node();
  bindFold(a,p,state,'category:beginner','뉴비 공략'); a.emit('click');
  const replacement=node(), body=node(); bindFold(replacement,body,state,'category:beginner','뉴비 공략');
  assert.equal(body.hidden,true); assert.equal(replacement.attrs['aria-expanded'],'false');
  assert.equal(state.isClosed('category:economy'),false);
  assert.equal(state.isClosed('guides'),false); assert.equal(createFoldState().isClosed('category:beginner'),false);
});
test('search or direct anchor can force a target section open without affecting other groups', () => {
  const state=createFoldState(), a=node(), p=node(), other=node(), body=node();
  const controller=bindFold(a,p,state,'guides','전체 공략'); bindFold(other,body,state,'personal','내 공략');
  a.emit('click'); other.emit('click'); controller.setClosed(false);
  assert.equal(p.hidden,false); assert.equal(a.attrs['aria-expanded'],'true'); assert.equal(body.hidden,true);
});
test('details initially hidden; mouse preview appears without pinning and closes on leave', () => {
  const {card,button,detail}=preview();
  assert.equal(detail.hidden,true); assert.equal(button.attrs['aria-expanded'],'false');
  card.emit('pointerenter',{pointerType:'mouse'});
  assert.equal(detail.hidden,false); assert.equal(detail.classList.contains('description-preview'),true);
  assert.equal(detail.classList.contains('description-pinned'),false); assert.equal(button.textContent,'고정');
  card.emit('pointerleave',{pointerType:'mouse'});
  assert.equal(detail.hidden,true); assert.equal(card.classList.contains('has-description-preview'),false);
});
test('touch or pen pointer does not trigger mouse hover preview', () => {
  const {card,detail}=preview();
  card.emit('pointerenter',{pointerType:'touch'}); assert.equal(detail.hidden,true);
  card.emit('pointerenter',{pointerType:'pen'}); assert.equal(detail.hidden,true);
});
test('explicit description button opens inline, stays open outside pointer, and closes', () => {
  const {card,button,detail}=preview();
  button.emit('click'); assert.equal(detail.hidden,false); assert.equal(detail.classList.contains('description-pinned'),true);
  assert.equal(button.attrs['aria-expanded'],'true'); assert.equal(button.textContent,'접기');
  card.emit('pointerenter',{pointerType:'mouse'}); card.emit('pointerleave',{pointerType:'mouse'});
  assert.equal(detail.hidden,false);
  button.emit('click'); assert.equal(detail.hidden,true); assert.equal(button.attrs['aria-expanded'],'false');
});
test('clicking a mouse preview pins it; closing suppresses the preview until leaving and returning', () => {
  const {card,button,detail}=preview();
  card.emit('pointerenter',{pointerType:'mouse'}); button.emit('click');
  assert.equal(detail.classList.contains('description-preview'),false);
  assert.equal(detail.classList.contains('description-pinned'),true);
  button.emit('click'); assert.equal(detail.hidden,true);
  card.emit('pointerleave',{pointerType:'mouse'}); card.emit('pointerenter',{pointerType:'mouse'}); assert.equal(detail.hidden,false);
});
test('keyboard focus previews a linked title; blur hides it; Escape dismisses', () => {
  const {card,link,button,detail}=preview();
  link.keyboard=true; link.emit('focus'); assert.equal(detail.hidden,false);
  link.emit('blur'); assert.equal(detail.hidden,true);
  link.emit('focus'); let prevented=false;
  card.emit('keydown',{key:'Escape',preventDefault(){prevented=true;}});
  assert.equal(detail.hidden,true); assert.equal(prevented,true); assert.equal(button.attrs['aria-expanded'],'false');
});
test('Escape dismisses hover even when focus is elsewhere without changing other cards', () => {
  const a=preview(), b=preview(); a.card.emit('pointerenter',{pointerType:'mouse'}); b.button.emit('click');
  a.control.dismiss(); assert.equal(a.detail.hidden,true); assert.equal(b.detail.hidden,false);
});
test('main controls have five distinct existing section targets and preserve all category placement counts', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const matches=[...html.matchAll(/data-fold-key="([^"]+)"[^>]*aria-controls="([^"]+)"/g)];
  assert.equal(matches.length,5);
  assert.deepEqual(matches.map(m=>m[1]),['season','guides','personal','external','feedback']);
  for(const m of matches) assert.equal([...html.matchAll(new RegExp('id="'+m[2]+'"','g'))].length,1);
  const catalog=JSON.parse(readFileSync(new URL('../data/guides.json',import.meta.url),'utf8'));
  const categories=JSON.parse(readFileSync(new URL('../data/categories.json',import.meta.url),'utf8'));
  assert.deepEqual(categories.map(c=>catalog.placements.filter(i=>i.category===c.id).length),[8,8,3,10,28,4,9,2]);
  assert.equal(catalog.guides.length,71); assert.equal(catalog.placements.length,72);
});

test('guide categories start closed and remember what was opened',()=>{
  const state=createFoldState(key=>key.startsWith('category:'));
  assert.equal(state.isClosed('category:beginner'),true); assert.equal(state.isClosed('guides'),false);
  state.setClosed('category:beginner',false);
  assert.equal(state.isClosed('category:beginner'),false); assert.equal(state.isClosed('category:economy'),true);
});

test('only a tap that opens plays the reveal; closing, first paint and forced opening do not', () => {
  const before=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:false});
  let plays=0;const state=createFoldState(), a=node(), p=node();p.animate=()=>{plays++;};
  const control=bindFold(a,p,state,'guides','전체 공략');assert.equal(plays,0);
  a.emit('click');assert.equal(plays,0);a.emit('click');assert.equal(plays,1);
  a.emit('click');control.setClosed(false);assert.equal(plays,1);
  globalThis.matchMedia=before;
});
