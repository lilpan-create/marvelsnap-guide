import {compareHref} from './deck-compare.js?v=dev';
import {previewControl} from './card-preview.js?v=dev';
import {currentDeckLists,liveDetails} from './live-decks.js?v=dev';
import {decksWith} from './card-decks.js?v=dev';
import {parseCatalog,applySeries,selectCards} from './cards.js?v=dev';
import {nameOf,sortDeck,synergyLinks,deckCode,deckHash} from './deck.js?v=dev';
import {COLLECTION_KEY,seriesOf,readCollection,writeCollection,parseDeckLists,deckGaps,deckShelves,starterDecks,lowDecks,championDecks,rootrecordDecks,searchDecks,latestWeek,weekDecks,weekShelves,WEEK_KIND,nextCards,standIns} from './collection.js?v=dev';
import {setupPaste} from './deck-paste.js?v=dev';
import {parseGuides,deckKey,guideBox} from './deck-guide.js?v=dev';
import {parseReplacements,replacementLines} from './deck-replacements.js?v=dev';
import {archetypeGrid} from './archetype-grid.js?v=dev';
import {reveal,revealSummaries} from './disclosures.js?v=dev';
revealSummaries();
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const button=(cls,txt,run)=>{const b=el('button',cls,txt);b.type='button';b.addEventListener('click',run);return b;};
let cards=[],byId=new Map(),links=new Map(),decks=[],kinds=[],openKind='',asked='',only='',owned=new Set(),pasted=null,bySeries=new Map(),timer=0,guides=new Map(),replacements=new Map();
const shown=new Set();
// A deck this many cards short is still worth finding.
const NEAR=3;

function status(message,action,run){
  clearTimeout(timer);if(message&&!action)timer=setTimeout(()=>status(''),6000);
  const box=$('deck-status');box.replaceChildren(message);box.hidden=!message;
  if(action)box.append(' ',button('',action,run));
}
function save(){try{localStorage.setItem(COLLECTION_KEY,writeCollection(owned));return true;}catch{return false;}}
function change(next,message){
  const before=owned;owned=next;const kept=save();render();
  // One tap can change a hundred cards, so the way back stays on screen.
  if(message)status(message+(kept?'':' 이 브라우저에는 저장되지 않습니다.'),'되돌리기',()=>{owned=before;save();render();status('');});
  else status(kept?'':'이 브라우저에는 저장되지 않습니다. 창을 닫으면 사라집니다.');
}
function toggle(id){const next=new Set(owned);if(!next.delete(id))next.add(id);change(next);}
function chip(card){
  const b=button('my-chip','',()=>toggle(card.id)),cost=el('span','my-cost',card.cost??'');
  cost.setAttribute('aria-hidden','true');b.dataset.card=card.id;
  b.append(cost,el('span','',nameOf(card)));b.setAttribute('aria-pressed',String(owned.has(card.id)));return b;
}
function setupSeries(){
  $('my-series').replaceChildren(...[...bySeries].map(([n,list])=>{
    const li=el('li'),all=button('my-all','',()=>{
      const full=list.every(c=>owned.has(c.id)),next=new Set(owned);
      for(const c of list)if(full)next.delete(c.id);else next.add(c.id);
      change(next,'시리즈 '+n+(full?' 카드를 모두 뺐습니다.':' 카드를 모두 넣었습니다.'));
    });
    const box=el('details'),sum=el('summary'),chips=el('div','my-chips');
    li.dataset.series=n;sum.append(el('strong','','시리즈 '+n),el('span','my-number'));
    chips.setAttribute('role','group');chips.setAttribute('aria-label','시리즈 '+n+' 카드');
    // Up to two hundred buttons each, so they are made when first opened.
    box.addEventListener('toggle',()=>{if(box.open&&!chips.children.length)chips.append(...list.map(chip));});
    box.append(sum,chips);li.append(box,all);return li;
  }));
}
function renderCards(){
  $('my-count').textContent=owned.size+'/'+cards.length;$('my-clear').disabled=!owned.size;
  for(const li of $('my-series').children){
    const list=bySeries.get(li.dataset.series),have=list.filter(c=>owned.has(c.id)).length,all=li.querySelector('.my-all'),full=have===list.length;
    li.querySelector('.my-number').textContent=have+'/'+list.length;
    all.textContent=full?'모두 빼기':'모두 넣기';all.setAttribute('aria-label','시리즈 '+li.dataset.series+' '+all.textContent);
    li.dataset.full=String(full);
  }
  for(const b of document.querySelectorAll('.my-chip'))b.setAttribute('aria-pressed',String(owned.has(b.dataset.card)));
}
function search(){
  const query=$('my-query').value.trim(),found=query?selectCards(cards,{query}):[],shown=found.slice(0,24);
  $('my-found').replaceChildren(...shown.map(chip));$('my-found').hidden=!shown.length;
  $('my-found-note').textContent=!query?'':!found.length?'맞는 카드가 없습니다. 다른 이름으로 찾아보세요.':found.length>shown.length?found.length+'장 중 '+shown.length+'장을 보여줍니다. 이름을 더 적어 보세요.':'';
}
async function copyCode(deck){
  const code=deckCode(sortDeck(deck.cards,cards).map(c=>c.id));
  try{await navigator.clipboard.writeText(code);status(deck.name+' 덱 코드를 복사했습니다. 게임의 덱 편집 화면에서 붙여넣으세요.');}
  catch{
    const field=el('textarea','deck-copy');field.readOnly=true;field.value=code;field.rows=3;field.setAttribute('aria-label','복사할 덱 코드');
    status('복사하지 못했습니다. 아래 코드를 길게 눌러 복사하세요.');clearTimeout(timer);$('deck-status').append(field);field.select();
  }
}
function deckRow({deck,missing,grouped=false},shelf='',level='h4'){
  const li=el('li','my-deck'),head=el('div','my-deck-head');
  head.append(el(level,'my-deck-name',deck.name));if(deck.tier?.week===latestWeek(decks))head.append(el('span','my-tier','티어 '+deck.tier.rank));if(deck.source?.shelf==='champion'&&shelf!=='champion-')head.append(el('span','my-tier','대회 우승'));if(missing.length)head.append(el('span','my-gap',missing.length+'장 모자람'));
  li.append(head);
  if(deck.warning){const p=el('p','my-deck-warning',deck.warning);p.setAttribute('role','alert');li.append(p);}
  if(deck.summary)li.append(el('p','my-deck-summary',deck.summary));
  li.append(...liveDetails(deck,cards,'my-deck-summary'));
  li.append(...replacementLines(deck.name,replacements.get(deckKey(deck.cards)),cards,'my-deck-summary'));
  if(deck.source)li.append(el('p','my-help',deck.source.shelf==='week'?deck.source.title+' · '+deck.source.author:(deck.archetype&&!grouped?deck.archetype+' · ':'')+(deck.source.shelf==='champion'?deck.source.title+' · ':'')+deck.source.author.replace(/^루트레코드 \((.+)\)$/,'$1')+' · '+deck.source.date.replaceAll('-','.')+(deck.tier?' · '+Number(deck.tier.week.slice(5,7))+'월 '+Number(deck.tier.week.slice(8))+'일 티어표':'')));
  // A low-collection deck may still hold cards from codes or attendance, so name the rare ones.
  if(deck.source?.shelf?.startsWith('low')){const rare=sortDeck(deck.cards,cards).filter(c=>seriesOf(c)>3);if(rare.length)li.append(el('p','my-help','4·5풀 카드 '+rare.length+'장: '+rare.map(nameOf).join(', ')));}
  if(missing.length&&missing.length<=4){
    const gone=el('ul','my-missing');gone.setAttribute('aria-label','없는 카드');
    gone.append(...sortDeck(missing,cards).map(c=>{const item=el('li');const title=el('span','',nameOf(c));item.append(el('span','my-cost',c.cost??''),title,previewControl(c.id,nameOf(c),{anchor:title}));return item;}));
    li.append(el('p','my-help','없는 카드'),gone);
    const other=standIns(deck,owned,cards,links,Math.max(3,missing.length));
    if(other.length){const p=el('p','my-help','대신 넣어 볼 카드: ');other.forEach((c,i)=>{if(i)p.append(', ');const title=el('span','',nameOf(c));p.append(title,previewControl(c.id,nameOf(c),{anchor:title}));});li.append(p);}
  }
  const box=el('div','my-deck-cards'),list=el('ul','my-list-cards');
  const key=shelf+deck.id;box.id='cards-'+key;box.hidden=!shown.has(key);
  for(const c of sortDeck(deck.cards,cards)){
    const has=!owned.size||owned.has(c.id),item=el('li',has?'':'is-missing'),cost=el('span','my-cost',c.cost??'');
    const title=el('span','',nameOf(c));item.append(cost,title);if(!has)item.append(el('small','','없음'));item.append(previewControl(c.id,nameOf(c),{thumbnail:true,anchor:title}));list.append(item);
  }
  box.append(list);
  // The operator's own decks have no post to open.
  if(deck.source?.url){
    const source=el('p','my-help'),a=el('a','',deck.source.title+' ↗');
    a.href=deck.source.url;a.target='_blank';a.rel='noopener noreferrer';source.append(a,' '+deck.source.author+', '+deck.source.date.replaceAll('-','.'));box.append(source);
  }
  const view=button('','카드 보기',()=>{
    box.hidden=!box.hidden;view.setAttribute('aria-expanded',String(!box.hidden));
    if(box.hidden)shown.delete(key);else{shown.add(key);reveal(box);}
  });
  view.setAttribute('aria-expanded',String(!box.hidden));view.setAttribute('aria-controls',box.id);view.setAttribute('aria-label',deck.name+' 카드 '+deck.cards.length+'장 보기');
  const actions=el('div','my-actions'),open=el('a','my-open','덱 열기');
  open.href='./deck.html?v=dev'+deckHash(sortDeck(deck.cards,cards).map(c=>c.id));open.setAttribute('aria-label',deck.name+' 덱 만들기에서 열기');
  const code=button('','코드 복사',()=>copyCode(deck));code.setAttribute('aria-label',deck.name+' 덱 코드 복사');
  actions.append(view,open);if(deck.cards.length===12){const c=el('a','my-open','비교하기');c.href=compareHref(deck.cards,deck.name,deck.id);c.setAttribute('aria-label',deck.name+' 덱 비교');actions.append(code,c);}li.append(actions,box);
  const guide=guides.get(deckKey(deck.cards));if(guide)actions.before(guideBox(deck.name,guide));
  return li;
}
// A link from the card catalog shows exactly that card's decks; typing starts an ordinary search.
const hits=()=>only?decksWith(decks,only):searchDecks(decks,asked,cards);
function renderDecks(){
  const opened=new Set([...$('my-list').querySelectorAll('details[data-key][open]')].map(d=>d.dataset.key));
  $('my-bar-count').textContent=deckGaps(decks,owned).filter(g=>!g.missing.length).length+'개';$('my-bar').hidden=!owned.size;
  const next=nextCards(deckGaps(decks,owned));$('my-next').hidden=!owned.size||!next.length;
  $('my-next-list').replaceChildren(...next.map(({id,decks:list})=>{
    const c=byId.get(id),li=el('li'),body=el('div','deck-row-body'),cost=el('span','deck-cost',c.cost??''),add=button('deck-toggle','보유 추가',()=>toggle(id));
    cost.setAttribute('aria-hidden','true');add.setAttribute('aria-label',nameOf(c)+' 보유 카드로 추가');
    const title=el('strong','',nameOf(c));body.append(previewControl(c.id,nameOf(c),{anchor:title}),title,el('small','','시리즈 '+seriesOf(c)),el('p','',list.map(d=>d.name).join(', ')+' 완성'));li.append(cost,body,add);return li;
  }));
  if(!owned.size&&asked){
    const rows=only?hits():searchDecks(deckShelves(decks,kinds).flatMap(s=>s.decks),asked,cards),list=el('ul','my-decks-list');
    $('my-results-title').textContent='등록된 덱';$('my-summary').textContent=rows.length?(only?asked+' 카드가 든 덱 ':'찾은 덱 ')+rows.length+'개':'맞는 덱이 없습니다. 카드나 덱 이름을 바꿔 보세요.';
    list.append(...rows.map(deck=>deckRow({deck,missing:[]},'','h3')));$('my-list').replaceChildren(list);return;
  }
  const name=title=>title.replace(/ 덱$/,'');
  if(!owned.size){
    $('my-results-title').textContent='등록된 덱';
    $('my-summary').textContent='모두 '+decks.length+'개입니다. 가진 카드를 고르면 만들 수 있는 덱부터 보여줍니다.';
    const shelf=({key,title,decks:rows},level='h3')=>{
      const box=el('details','my-far my-shelf'),list=el('ul','my-decks-list');box.dataset.key=key;box.open=opened.has(key);if(key==='starter')box.id='starter-decks';
      // Two hundred decks are too many to draw at once; each group fills when opened.
      const fill=()=>{if(!list.children.length)list.append(...rows.map(deck=>deckRow({deck,missing:[]},key+'-',level)));};
      const sum=el('summary','',title+' ');sum.append(el('span','my-kind-count',rows.length+'개'));
      // Filled before it opens, so the unfold has its full height.
      sum.addEventListener('click',fill);box.append(sum,list);if(box.open)fill();return box;
    };
    const tiles=deckShelves(decks,kinds).map(s=>({...s,count:s.decks.length,heading:name(s.title)+' 덱 '+s.decks.length+'개'}));
    const fill=({key,decks:rows})=>{
      if(key===WEEK_KIND)return weekShelves(rows).map(week=>shelf(week,'h4'));
      const list=el('ul','my-decks-list');list.append(...rows.map(deck=>deckRow({deck,missing:[],grouped:true})));return [list];
    };
    $('my-list').replaceChildren(...[1,2].map(n=>shelf({key:'low'+n,title:n+'풀 위주 저컬렙 덱',decks:lowDecks(decks,n)})),shelf({key:'starter',title:'4·5풀 카드 없는 덱',decks:starterDecks(decks)}),shelf({key:'champion',title:'대회 우승 덱',decks:championDecks(decks)}),el('h3','','아키타입별'),
      archetypeGrid(tiles,fill,openKind,key=>{openKind=key;}));
    return;
  }
  $('my-results-title').textContent='만들 수 있는 덱';
  const split=rows=>{const gaps=deckGaps(rows,owned);return {all:gaps.length,ready:gaps.filter(g=>!g.missing.length),near:gaps.filter(g=>g.missing.length&&g.missing.length<=NEAR),far:gaps.filter(g=>g.missing.length>NEAR)};};
  // Ready decks first, then those a few cards short; the rest stay folded.
  const groups=({ready,near,far},kind='')=>{
    const group=(key,title,rows)=>{
      if(!rows.length)return [];
      const list=el('ul','my-decks-list');list.append(...rows.map(row=>deckRow({...row,grouped:kind!==''})));
      if(key!=='far')return [el('h3','',title),list];
      const box=el('details','my-far');box.dataset.key=key+kind;box.open=opened.has(key+kind)||(asked!==''||kind!=='')&&!ready.length&&!near.length;box.append(el('summary','',title+' '+rows.length+'개'),list);return [box];
    };
    return [...group('ready','바로 가능',ready),...group('near','1~3장 모자람',near),...group('far','4장 이상 모자란 덱',far)];
  };
  const found=split(hits());
  $('my-summary').textContent=(only?asked+' 카드가 든 덱 ':asked?'찾은 덱 ':'등록된 덱 ')+found.all+'개 중 바로 가능 '+found.ready.length+'개, 1~3장 모자람 '+found.near.length+'개';
  if(asked){$('my-list').replaceChildren(...groups(found));return;}
  const tiles=deckShelves(decks,kinds).map(s=>{const own=split(s.decks);return {...s,own,count:own.ready.length,heading:name(s.title)+' 덱 '+own.all+'개',label:name(s.title)+' 바로 가능한 덱 '+own.ready.length+'개'};});
  // An open archetype takes the place of the full list, so no deck shows twice.
  const rest=el('div'),grid=archetypeGrid(tiles,({key,own})=>groups(own,key),openKind,key=>{openKind=key;rest.replaceChildren(...(key?[]:groups(found)));});
  $('my-list').replaceChildren(el('h3','','아키타입별 바로 가능한 덱'),grid,rest);
}
function renderShelf(){
  const rows=rootrecordDecks(decks);
  $('rsl').hidden=!rows.length;$('rsl-count').textContent=rows.length+'개';
  $('rsl-list').replaceChildren(...rows.map(deck=>deckRow({deck,missing:owned.size?deck.cards.filter(id=>!owned.has(id)):[]},'rsl-','h3')));
}
function showCard(){
  const id=new URLSearchParams(location.hash.slice(1)).get('card'),card=byId.get(id);if(!card)return;
  only=id;asked=nameOf(card);$('my-deck-query').value=asked;renderDecks();
  $('my-results').scrollIntoView({block:'start'});$('my-results').focus({preventScroll:true});
}
function showShelf(){if(location.hash==='#rsl'&&!$('rsl').hidden){$('rsl-box').open=true;$('rsl').scrollIntoView({block:'start'});$('rsl').focus({preventScroll:true});}}
function renderPasted(){
  $('my-pasted').hidden=!pasted;if(!pasted)return $('my-pasted').replaceChildren();
  const missing=owned.size?pasted.cards.filter(id=>!owned.has(id)):[],li=deckRow({deck:pasted,missing},'paste-','h3');
  if(!owned.size)li.querySelector('.my-deck-head').after(el('p','my-help','위에서 가진 카드를 고르면 모자란 카드를 알려 드립니다.'));
  else if(!missing.length)li.querySelector('.my-deck-head').append(el('span','my-tier','바로 가능'));
  li.querySelector('.my-actions').append(button('','닫기',()=>{pasted=null;renderPasted();$('deck-paste').focus();}));
  $('my-pasted').replaceChildren(li);
}
function usePasted({ids,warning}){
  const set=new Set(ids),same=!warning&&ids.length===12&&decks.find(d=>d.cards.every(id=>set.has(id)));
  pasted=same||{id:'pasted',name:'붙여넣은 덱',cards:ids,warning};
  shown.add('paste-'+pasted.id);renderPasted();$('my-pasted').scrollIntoView({block:'center'});
}
function render(){renderCards();renderPasted();renderDecks();renderShelf();}
function setup(){
  for(const c of cards){const key=seriesOf(c);if(!key)continue;if(!bySeries.has(key))bySeries.set(key,[]);bySeries.get(key).push(c);}
  bySeries=new Map([...bySeries].sort((a,b)=>a[0]-b[0]).map(([k,list])=>[k,sortDeck(list.map(c=>c.id),cards)]));
  setupSeries();$('my-query').addEventListener('input',search);
  $('my-deck-query').addEventListener('input',e=>{asked=e.target.value.trim();only='';renderDecks();});
  setupPaste(()=>cards,usePasted);
  const fold=$('my-card-fold'),options=$('my-card-options');
  const setCardFold=closed=>{options.hidden=closed;fold.setAttribute('aria-expanded',String(!closed));fold.textContent=closed?'펼치기':'접기';};
  setCardFold(matchMedia('(max-width: 899px)').matches && owned.size>0);
  fold.addEventListener('click',()=>setCardFold(!options.hidden));
  $('my-quick-search').addEventListener('click',()=>{$('my-deck-query').focus({preventScroll:true});$('my-results').scrollIntoView({block:'start'});});
  $('my-quick-paste').addEventListener('click',()=>{$('my-results').scrollIntoView({block:'start'});$('deck-paste').focus({preventScroll:true});if($('deck-paste-box').hidden)$('deck-paste').click();else $('deck-code-input').focus();});
  $('my-clear').addEventListener('click',()=>change(new Set(),'내 카드를 비웠습니다.'));
  $('my-bar-open').addEventListener('click',()=>{$('my-results').focus({preventScroll:true});$('my-results').scrollIntoView({block:'start'});});
  addEventListener('storage',e=>{if(e.key===COLLECTION_KEY||e.key===null){owned=readCollection(e.newValue,cards);render();}});
}
try{
  const [a,b,c]=await Promise.all(['cards','card-series','deck-lists'].map(n=>fetch('./data/'+n+'.json?v=dev')));
  if(!a.ok||!b.ok||!c.ok)throw Error();
  cards=applySeries(parseCatalog(await a.json(),{published:true}),await b.json()).cards;byId=new Map(cards.map(x=>[x.id,x]));
  // The finder still works when the past weeks, write-ups or replacements fail to load.
  const [past,how,swaps]=await Promise.all(['tier-weeks','deck-operations','deck-replacements'].map(n=>fetch('./data/'+n+'.json?v=dev').then(r=>r.ok?r.json():null).catch(()=>null)));
  guides=parseGuides(how);replacements=parseReplacements(swaps,cards);
  const lists=await currentDeckLists(await c.json(),cards);decks=parseDeckLists(lists,cards);decks.push(...weekDecks(past,decks,cards));kinds=deckShelves(decks,lists.archetypes).map(s=>s.key);links=synergyLinks(cards);
  let raw=null;try{raw=localStorage.getItem(COLLECTION_KEY);}catch{}
  owned=readCollection(raw,cards);setup();render();$('my-body').hidden=false;showShelf();showCard();addEventListener('hashchange',()=>{showShelf();showCard();});
}catch{$('deck-error').textContent='덱 자료를 열 수 없습니다. 잠시 뒤 새로고침해 주세요.';$('deck-error').hidden=false;}
