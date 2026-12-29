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
    ['href="./ota.html?v=dev"','updates'],['href="./patch-notes.html?v=dev"','updates'],['href="#season"','updates'],['href="#guides=modes"','modes'],
    ['href="https://shop.marvelsnap.com/ko-KR"','economy'],['href="./currency.html?v=dev"','economy'],['href="./meta.html?v=dev"','strategy'],['href="./cards.html?v=dev"','tools'],['href="./deck.html?v=dev"','strategy'],['href="./modes.html?v=dev"','modes'],['href="./my-decks.html?v=dev"','strategy'],
    ['class="tool-links"','tools'],['aria-labelledby="starter-title"','beginner'],
    ['id="season"','updates'],['id="updates"','updates'],['id="external"','tools']
  ];
  for(const [part,tone] of mappings) assert.ok(home.includes(part+' data-tone="'+tone+'"'),part);
  assert.equal([...home.matchAll(/<a [^>]+data-tone="/g)].length,26);
  assert.match(home,/href="#season" data-page-link="season" data-tone="updates"/);
  assert.match(home,/href="#personal" data-page-link="personal" data-tone="beginner"/);
  assert.ok(currency.includes('class="wrap calculator" data-tone="economy"'));
});
test('season row tones preserve event, shop/reward and new-content distinctions',()=>{
  const expected={
    '게임 모드':'modes','미니 이벤트':'modes','대회':'modes',
    '상점':'economy','앨범·상점':'economy','이벤트 상점':'economy','출석 보상':'economy','보상':'economy',
    '신규 카드':'updates','구역':'updates','밸런스 조정 (OTA)':'updates','시즌':'updates'
  };
  assert.equal(season.events.length,35);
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
    {theme:'dark',panel:'#24334b',raised:'#3a4a63',fg:'#edf2ff',muted:'#c6d1e7',base:'#fff',mixBase:'#ffffff',accent:50,ink:37,surface:25,hover:33,label:24,card:7},
    {theme:'light',panel:'#ffffff',raised:'#e3ebf6',fg:'#20283b',muted:'#45556c',base:'#000',mixBase:'#000000',accent:83,ink:72,surface:12,hover:18,label:15,card:5}
  ];
  for(const m of modes){
    // Pin the CSS formula to the same percentages used in the calculations.
    for(const name of ['accent','ink']) assert.ok(css.includes('--tone-'+name+': color-mix(in srgb, var(--category) '+m[name]+'%, '+m.base+');'));
    for(const name of ['surface','hover','label','card']) assert.ok(css.includes('--tone-'+name+': color-mix(in srgb, var(--category) '+m[name]+'%, var(--'+(name==='card'?'surface-raised':'panel')+'));'));
    for(const {id,color} of categories){
      const cr=rgb(color),panel=rgb(m.panel),base=rgb(m.mixBase);
      const tint=name=>mix(cr,name==='card'?rgb(m.raised):panel,m[name]/100);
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


// Design targets for distinct surface layers; text and interactive control
// borders separately use contrast thresholds, not a claim of full WCAG audit.
test('surface hierarchy uses distinguishable canvas, panel, card and controls in both themes',()=>{
 const dark=css.match(/^:root\{[^}]+\}/m)?.[0], light=css.match(/:root\[data-theme='light'\]\s*\{[^}]+\}/)?.[0];
 assert.ok(dark&&light);
 for(const [mode,rule,fg,minimum] of [['dark',dark,'#edf2ff',1.5],['light',light,'#20283b',1.35]]){
  const readToken=k=>{const m=rule.match(new RegExp('--'+k+':\\s*(#[0-9a-f]{6})(?:;|})','i'));assert.ok(m,mode+' '+k);return rgb(m[1]);};
  const canvas=readToken('canvas'),panel=readToken('panel'),raised=readToken('surface-raised'),inset=readToken('surface-inset'),guide=readToken('guide-surface'),muted=readToken('muted'),line=readToken('control-line');
  assert.ok(contrast(canvas,panel)>=minimum,mode+' canvas/panel');
  assert.ok(contrast(canvas,guide)>=minimum,mode+' canvas/guide');
  assert.ok(contrast(panel,raised)>=(mode==='dark'?1.4:1.18),mode+' panel/card');
  assert.ok(contrast(line,inset)>=3,mode+' control boundary');
  for(const surface of [canvas,panel,raised,inset,guide]){
    assert.ok(contrast(rgb(fg),surface)>=4.5,mode+' text');
    assert.ok(contrast(muted,surface)>=4.5,mode+' muted');
  }
 }
});
