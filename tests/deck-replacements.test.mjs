import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deckKey} from '../js/deck-guide.js';
import {deckRow} from '../js/deck-row.js';
import {parseReplacements,replacementLines} from '../js/deck-replacements.js';
const read=n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url),'utf8'));
const data=read('deck-replacements'),cards=read('cards').cards,decks=read('deck-lists').decks,weekly=read('tier-weeks').weeks.flatMap(w=>w.decks);
const existing=[...decks,...weekly],map=parseReplacements(data,cards);
test('replacements refer to registered twelve-card sets and do not change the reference deck',()=>{
  assert.ok(map.size>=6);
  assert.equal([...map.values()].flat().length,data.replacements.length);
  for(const r of data.replacements){
    assert.ok(existing.some(d=>d.name===r.name&&deckKey(d.cards)===deckKey(r.cards)),r.name);
    assert.ok(map.get(deckKey([...r.cards].reverse())).includes(r));
    const result=[...r.cards.filter(id=>!r.out.includes(id)),...r.in];
    assert.equal(new Set(result).size,12);
    assert.equal(result.filter(id=>r.cards.includes(id)).length,12-r.out.length);
    assert.equal(r.out.length,r.in.length);
    assert.ok(!existing.some(d=>deckKey(d.cards)===deckKey(result)),r.name+' already registered');
  }
});
test('unknown, mismatched, unsafe or repeated swap records cannot create notes',()=>{
  const r=data.replacements[0],bad=[{...r,out:['Nobody']},{...r,in:[r.cards[0]]},{...r,out:[]},{...r,source:{url:'javascript:alert(1)'}},{...r,cards:r.cards.slice(1)}];
  assert.equal(parseReplacements({schemaVersion:1,replacements:bad},cards).size,0);
  assert.equal(parseReplacements({schemaVersion:1,replacements:[r,r]},cards).get(deckKey(r.cards)).length,1);
  assert.equal(parseReplacements(null,cards).size,0);
  assert.deepEqual(replacementLines('missing',undefined,cards,'summary'),[]);
});

test('finder and tier rows show grouped swaps and keep the original card list and description',()=>{
  class Element{
    constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.text='';}
    set textContent(value){this.text=String(value);this.children=[];}
    get textContent(){return this.text+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
    append(...nodes){this.children.push(...nodes);}
    setAttribute(key,value){this.attributes[key]=value;}
    addEventListener(){}
  }
  const previous=globalThis.document;
  globalThis.document={createElement:tag=>new Element(tag)};
  try{
    const names=new Map(cards.map(c=>[c.id,c.nameKo])),label=ids=>ids.map(id=>names.get(id)).join(' · ');
    for(const r of data.replacements){
      const found=existing.find(d=>d.name===r.name&&deckKey(d.cards)===deckKey(r.cards));
      const notes=map.get(deckKey(found.cards));
      const finder=replacementLines(found.name,notes,cards,'my-deck-summary')[0];
      assert.equal(finder.className,'my-deck-summary');
      assert.equal(finder.textContent,'대체 카드'+(r.out.length===2?' (2장 함께)':'')+': '+label(r.out)+' → '+label(r.in)+' 원문 ↗');
      assert.equal(finder.children[0].href,r.source.url);
      assert.equal(finder.children[0].rel,'noopener noreferrer');
      const row=deckRow({...found,summary:'기존 설명'},cards,false,null,notes),box=row.children[0];
      assert.equal(box.children.find(c=>c.className==='tier-summary').textContent,'기존 설명');
      const tier=box.children.find(c=>c.className==='tier-summary'&&c.textContent.startsWith('대체 카드'));
      assert.equal(tier.textContent,finder.textContent);
      assert.equal(tier.children[0].href,r.source.url);
      assert.equal(box.children.find(c=>c.className==='tier-cards').children.length,12);
      assert.equal(deckKey(found.cards),deckKey(r.cards));
    }
    const unrelated=existing.find(d=>!map.has(deckKey(d.cards))),row=deckRow(unrelated,cards);
    assert.ok(!row.children[0].children.some(c=>c.textContent.startsWith('대체 카드')));
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
