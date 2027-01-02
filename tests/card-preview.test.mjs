import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewCatalog,previewRecord,previewControl,IMAGE_PREF} from '../js/card-preview.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const raw=JSON.parse(read('data/cards.json')), index=JSON.parse(read('data/card-art.json'));
test('preview uses exact published IDs, existing artwork and per-card source',()=>{
  const catalog=previewCatalog(raw,index);
  assert.equal(catalog.cards.size,raw.cards.length);
  for(const id of index.cards){
    const record=previewRecord(catalog,id);
    assert.equal(record.card.id,id);assert.match(record.art.file,/^assets\/cards\/[a-z0-9-]+\.webp$/);
    assert.equal(record.art.page,'https://snapcomplete.com/cards/'+record.art.file.slice('assets/cards/'.length,-5));
  }
  assert.equal(previewRecord(catalog,'unknown-card'),null);
  assert.equal(previewRecord(previewCatalog(raw,null),'Deadpool').art,null);
  assert.equal(previewRecord(previewCatalog(raw,null),'Deadpool').card.nameKo,'데드풀');
  assert.throws(()=>previewCatalog({...raw,kind:'private-card-catalog'},index));
});
test('separate control never uses old selection data attribute and has accessible label',()=>{
  class Element{constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};}
    append(...nodes){this.children.push(...nodes);}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,v){this.events[k]=v;}}
  const before=globalThis.document;globalThis.document={createElement:t=>new Element(t)};
  try{
    const title=new Element('a'),wrap=previewControl('Deadpool','데드풀',{thumbnail:true,anchor:title}),button=wrap.children.at(-1);
    assert.equal(button.tag,'button');assert.equal(button.type,'button');
    assert.equal(button.attrs['data-cp-id'],'Deadpool');assert.equal(button.attrs['data-card'],undefined);
    assert.equal(button.attrs['aria-label'],'데드풀 카드 미리보기');
    assert.equal(button.attrs['aria-haspopup'],'dialog');assert.ok(title.events.pointerenter);
    assert.equal(wrap.children[0].className,'cp-thumb');
    assert.equal(previewControl('Deadpool','데드풀').children.length,1);
  }finally{if(before===undefined)delete globalThis.document;else globalThis.document=before;}
});
test('season image IDs are valid and the seven intended pages load the shared styles',()=>{
  const season=JSON.parse(read('data/season.json')),catalog=previewCatalog(raw,index);
  for(const item of [...season.events,...season.passCards,...season.otherCards])if(item.card)assert.ok(previewRecord(catalog,item.card),item.title);
  for(const page of ['cards','deck','my-decks','meta','index','ota','patch-notes'])assert.match(read(page+'.html'),/css\/card-preview\.css\?v=dev/);
  const css=read('css/card-preview.css');
  assert.match(css,/stat-energy\.webp\?v=dev/);assert.match(css,/stat-power\.webp\?v=dev/);
  assert.match(css,/data-card-thumbnails-off/);assert.equal(IMAGE_PREF,'marvelsnap-guide:v1:card-thumbnails');
  assert.match(read('js/updates-page.js'),/historical:true/);
});
