import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewCatalog,previewRecord,previewControl,previewStats,selectedDeckCard,IMAGE_PREF} from '../js/card-preview.js';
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
  class Element{constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.textContent='';this.dataset={};}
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
    const compact=previewControl('Deadpool','데드풀',{thumbnail:true,textButton:true});
    assert.equal(compact.children[0].className,'cp-thumb');
    assert.equal(compact.children[1].className,'cp-open cp-title-open');
    assert.equal(compact.children[1].textContent,'데드풀');
    assert.equal(compact.children[1].attrs['data-card'],undefined);
    const values=previewStats({cost:0,power:2,type:'character'},{compact:true});
    assert.equal(values.className,'cp-stats cp-stats-compact');
    assert.deepEqual(values.children.map(n=>n.children.map(c=>c.textContent)),[['에너지','0'],['파워','2']]);
    assert.equal(previewStats({cost:1,type:'skill'},{compact:true}).children[1].textContent,'스킬');
    const selected=selectedDeckCard({id:'Deadpool',nameKo:'데드풀',cost:1});
    assert.equal(selected.button.tag,'button');
    assert.equal(selected.button.dataset.card,'Deadpool');
    assert.equal(selected.button.children[0].className,'cp-thumb cp-slot-image');
    assert.match(selected.button.attrs['aria-label'],/덱에서 빼기$/);
    assert.equal(selected.arrow.tag,'a');
    assert.equal(selected.arrow.textContent,'↗');
    assert.equal(selected.arrow.dataset.card,undefined);
    assert.equal(selected.arrow.hidden,true);
    assert.ok(!selected.button.children.includes(selected.arrow));
    assert.equal(selected.button.children[1].className,'cp-slot-fallback');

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

test('compact deck search and recommendations keep card info separate from selection',()=>{
  const page=read('js/deck-page.js');
  assert.match(page,/previewControl\(card.id,nameOf\(card\),\{thumbnail:true,textButton:true\}\)/);
  assert.match(page,/previewStats\(card,\{compact:true\}\)/);
  assert.match(page,/button.dataset.card=card.id/);
  assert.match(page,/li.append\(preview,body,button\)/);
  assert.match(read('css/card-preview.css'),/grid-template-areas:"art title action" "art body body"/);
});

test('editable deck slot uses the removal image and independent attribution arrow',()=>{
  const page=read('js/deck-page.js'),css=read('css/card-preview.css'),shared=read('js/card-preview.js');
  assert.match(page,/const \{button,arrow\}=selectedDeckCard\(card\);li.append\(button,arrow\)/);
  assert.match(page,/const button=event.target.closest\('\[data-card\]'\)/);
  assert.match(shared,/arrow.href=info.art.page/);
  assert.match(css,/data-cp-ready[^\n]*\.cp-slot-fallback \{ display:none/);
  assert.match(css,/\.deck-page \.deck-slots \{ grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(read('deck.html'),/카드 그림 출처: SnapComplete/);
});

test('per-card source links show arrows only and retain destination and accessible attribution',()=>{
 const shared=read('js/card-preview.js'),book=read('js/cards-page.js'),news=read('js/home-news.js');
 assert.match(shared,/credit=el\('small','cp-source-arrow','↗'\)/);assert.match(shared,/a\.href=art\.page/);
 assert.match(book,/arrow=el\('span','','↗'\)/);assert.match(book,/a\.href=page/);
 assert.match(news,/arrow=el\('small','↗'\)/);assert.match(news,/link\('',item\.art\.page,'highlights-art'\)/);
 for(const p of ['index','meta','ota','patch-notes','cards','deck','deck-compare','my-decks'])assert.match(read(p+'.html'),/SnapComplete/);
 assert.doesNotMatch(shared,/credit\.append\('Snap'/);
});
