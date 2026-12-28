import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scheduleTone } from '../js/tones.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url),'utf8');
const categories = JSON.parse(read('data/categories.json'));
const catalogue = JSON.parse(read('data/guides.json'));
const season = JSON.parse(read('data/season.json'));
const updates = JSON.parse(read('data/updates.json'));
const css = read('css/site.css');
const home = read('index.html');
const currency = read('currency.html');

test('semantic CSS tokens match all seven authoritative category base colors',()=>{
  assert.equal(categories.length,7);
  for(const {id,color} of categories) {
    assert.match(css,new RegExp('--tone-'+id+': '+color+';','i'));
    assert.ok(css.includes('[data-tone="'+id+'"] { --category: var(--tone-'+id+'); }'));
  }
});
test('home direct guide shortcuts follow the existing placement category',()=>{
  const direct=[...home.matchAll(/data-guide="([^"]+)" data-tone="([^"]+)"/g)];
  assert.equal(direct.length,3);
  for(const [,id,tone] of direct) {
    assert.equal(tone,catalogue.placements.find(p=>p.id===id)?.category,id);
  }
});
test('primary and secondary function shortcuts, external tools and calendar share semantic tone mapping',()=>{
  const mappings=[
    ['href="#guides=beginner"','beginner'],['href="https://snap-deck-maker.longberyl1.chatgpt.site/"','strategy'],
    ['href="./ota.html?v=218"','updates'],['href="./patch-notes.html?v=218"','updates'],['href="#season"','updates'],['href="#guides=modes"','modes'],
    ['href="https://shop.marvelsnap.com/ko-KR"','economy'],['href="./currency.html?v=218"','economy'],['href="./meta.html?v=218"','strategy'],['href="./cards.html?v=218"','tools'],
    ['class="tool-links"','tools'],['aria-labelledby="starter-title"','beginner'],
    ['id="season"','updates'],['id="updates"','updates'],['id="external"','tools']
  ];
  for(const [part,tone] of mappings) assert.ok(home.includes(part+' data-tone="'+tone+'"'),part);
  assert.equal([...home.matchAll(/<a [^>]+data-tone="/g)].length,19);
  assert.ok(currency.includes('class="wrap calculator" data-tone="economy"'));
});
test('season row tones preserve event, shop/reward and new-content distinctions',()=>{
  const expected={
    '게임 모드':'modes','미니 이벤트':'modes','대회':'modes',
    '상점':'economy','앨범·상점':'economy','이벤트 상점':'economy','출석 보상':'economy','보상':'economy',
    '신규 카드':'updates','구역':'updates','밸런스 조정 (OTA)':'updates'
  };
  assert.equal(season.events.length,34);
  for(const item of season.events) assert.equal(scheduleTone(item.kind),expected[item.kind],item.kind);
  assert.equal(updates.entries.length,3);
  for(const item of updates.entries) assert.equal(scheduleTone(item.kind),'updates');
  assert.equal(scheduleTone('미분류'),'updates');
});
const rgb = hex => hex.match(/[a-f\d]{2}/gi).map(n=>parseInt(n,16));
const mix = (a,b,p) => a.map((v,i)=>v*p+b[i]*(1-p));
const luminance = c => c.map(v=>v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4)
  .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
test('all seven category tints meet the chosen 4.5:1 text and 3:1 accent contrast thresholds',()=>{
  const modes = [
    {theme:'dark',panel:'#1a2138',fg:'#edf2ff',muted:'#bac5df',base:'#fff',mixBase:'#ffffff',accent:58,ink:46,surface:25,hover:33,label:24,card:7},
    {theme:'light',panel:'#ffffff',fg:'#20283b',muted:'#4d5d75',base:'#000',mixBase:'#000000',accent:83,ink:72,surface:12,hover:18,label:15,card:5}
  ];
  for(const m of modes){
    // Pin the CSS formula to the same percentages used in the calculations.
    for(const name of ['accent','ink']) assert.ok(css.includes('--tone-'+name+': color-mix(in srgb, var(--category) '+m[name]+'%, '+m.base+');'));
    for(const name of ['surface','hover','label','card']) assert.ok(css.includes('--tone-'+name+': color-mix(in srgb, var(--category) '+m[name]+'%, var(--panel));'));
    for(const {id,color} of categories){
      const cr=rgb(color),panel=rgb(m.panel),base=rgb(m.mixBase);
      const tint=name=>mix(cr,panel,m[name]/100);
      const ink=mix(cr,base,m.ink/100),accent=mix(cr,base,m.accent/100);
      for(const b of [tint('surface'),tint('hover'),tint('label'),tint('card')]){
        assert.ok(contrast(rgb(m.fg),b)>=4.5,m.theme+' '+id+' foreground');
        assert.ok(contrast(rgb(m.muted),b)>=4.5,m.theme+' '+id+' secondary');
      }
      assert.ok(contrast(ink,tint('label'))>=4.5,m.theme+' '+id+' label');
      assert.ok(contrast(ink,tint('surface'))>=4.5,m.theme+' '+id+' group title');
      assert.ok(contrast(ink,tint('card'))>=4.5,m.theme+' '+id+' schedule kind');
      assert.ok(contrast(accent,tint('hover'))>=3,m.theme+' '+id+' selected border');
      assert.ok(contrast(accent,tint('card'))>=3,m.theme+' '+id+' card border');
    }
  }
});
