import {previewControl} from './card-preview.js?v=dev';
import {parseCatalog,applySeries,viewHash,readView,synergyRows,parseLocal,selectCards,facetOptions,TYPE_LABELS,displayValue,roleTitle,paginateCards,parseArt} from './cards.js?v=dev';
import {loadDecks,deckFold} from './card-decks.js?v=dev';
import {revealSummaries} from './disclosures.js?v=dev';
import {createCardDetailModal} from './card-detail-modal.js?v=dev';
revealSummaries();
const $=id=>document.getElementById(id);
const FACETS={energy:'에너지',powerGroup:'파워',type:'카드 유형',keywords:'키워드',abilities:'능력',acquisition:'시리즈'};
const keys=Object.keys(FACETS);
let chosen={};
const facetLabel=(k,v)=>k==='type'?TYPE_LABELS[v]??v:k==='acquisition'?v.replace(/^시리즈 /,''):v;
const numbered=(k,v)=>k==='energy'||k==='powerGroup'||(k==='acquisition'&&v.startsWith('시리즈 '));
const SAVED_KEY='marvelsnap-guide:v1:card-catalog';
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const maxSize=8*1024*1024;
let published={cards:[]},active=published,local=false,page=1;
let art=new Map(),decks=[],requestId=0,saved=false,focusId='',starting=true;
$('book-filter-panel').open = !matchMedia('(max-width: 600px)').matches;
function error(message){$('book-error').textContent=message;$('book-error').hidden=!message;}
function status(message){$('book-status').textContent=message;$('book-status').hidden=!message;}
function fillOptions(){
  const values=facetOptions(active.cards);
  for(const k of keys){
    if(k==='type')continue;
    const box=$('facet-'+k);box.hidden=!values[k].length;
    const head=el('h3','',FACETS[k]);head.id='facet-title-'+k;
    if(k==='keywords'||k==='abilities')head.append(el('small','',' 고른 것을 모두 가진 카드'));
    const group=el('div','book-chips');group.setAttribute('role','group');group.setAttribute('aria-labelledby',head.id);
    group.append(...values[k].map(({value,count})=>{
      const chip=el('button','book-chip',facetLabel(k,value));chip.type='button';chip.dataset.facet=k;chip.dataset.value=value;
      chip.setAttribute('aria-label',FACETS[k]+' '+facetLabel(k,value)+', '+count+'장');
      if(k!=='energy')chip.append(el('small','',String(count)));return chip;
    }));
    box.replaceChildren(head,group);
  }
}
// Characters and skills are two kinds of card, so this switch picks one at a time.
function fillTypes(){
  const counts=new Map(facetOptions(active.cards).type.map(o=>[o.value,o.count])),box=$('book-types');
  box.hidden=counts.size<2;
  box.replaceChildren(...[['','전체',active.cards.length],...[...counts].map(([v,n])=>[v,TYPE_LABELS[v],n])].map(([value,label,count])=>{
    const button=el('button','book-type',label);button.type='button';button.dataset.type=value;
    button.setAttribute('aria-label',label+', '+count+'장');button.append(el('small','',String(count)));return button;
  }));
}
// Each button sorts by one thing; pressing the active one turns the order around.
const SORTS=[['에너지',['cost','낮은순'],['cost-high','높은순']],['파워',['power-high','높은순'],['power','낮은순']],['출시일',['release-new','최신순'],['release-old','오래된순']],['이름',['name','가나다순']]];
$('book-sorts').append(...SORTS.map(([label],i)=>{
  const button=el('button','book-sort-button',label);button.type='button';button.dataset.sort=i;button.append(el('small'));return button;
}));
function showSort(){
  for(const button of $('book-sorts').children){
    const [label,...ways]=SORTS[button.dataset.sort],at=ways.findIndex(([v])=>v===$('book-sort').value),now=ways[Math.max(at,0)][1];
    button.setAttribute('aria-pressed',String(at>=0));button.lastChild.textContent=now;
    button.setAttribute('aria-label',label+' '+now+(at>=0&&ways.length>1?', 누르면 '+ways[1-at][1]:''));
  }
}
function toggleFacet(k,v){
  const list=chosen[k]??[];
  chosen={...chosen,[k]:list.includes(v)?list.filter(x=>x!==v):[...list,v]};page=1;render();
}
function clearFilters(){
  $('book-query').value='';$('book-sort').value='cost';
  chosen={};page=1;
}
function stat(label,value,cls){
  const wrapper=el('div','book-stat '+cls);wrapper.append(el('small','',label),el('strong','',displayValue(value)));return wrapper;
}
// One line per link. Each known card name opens that card.
function synergyText(value){
  const dd=el('dd','book-synergy');
  for(const {reason,names} of synergyRows(value,active.cards)){
    const row=el('div','book-synergy-row');if(reason)row.append(el('strong','',reason));
    const list=el('ul');
    for(const {name,id} of names){
      const li=el('li');
      if(id){const a=el('a','',name);a.href=viewHash({card:id});a.dataset.card=id;li.append(a);if(!local)li.append(previewControl(id,name,{anchor:a}));}else li.textContent=name;
      list.append(li);
    }
    row.append(list);dd.append(row);
  }
  return dd;
}
// One counter per line, written as "card: how it stops this card".
function counterText(value){
  const ids=new Map(active.cards.map(c=>[c.nameKo||c.nameEn,c.id])),dd=el('dd','book-counter');
  for(const line of value.split('\n').filter(Boolean)){
    const at=line.indexOf(': '),id=at>0?ids.get(line.slice(0,at)):'',row=el('p');
    if(id){const a=el('a','',line.slice(0,at));a.href=viewHash({card:id});a.dataset.card=id;row.append(a);if(!local)row.append(previewControl(id,line.slice(0,at),{anchor:a}));row.append(' '+line.slice(at+2));}else row.textContent=line;
    dd.append(row);
  }
  return dd;
}
function artLink(c,{file,page}){
  const a=el('a','book-art'),img=el('img');
  a.href=page;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',(c.nameKo||c.nameEn)+' 카드 페이지, SnapComplete 새 창');
  img.src='./'+file+'?v=dev';img.alt='';img.width=192;img.height=252;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>a.remove());
  a.title=(c.nameKo||c.nameEn)+' · SnapComplete';
  const arrow=el('span','','↗');arrow.setAttribute('aria-hidden','true');a.append(img,arrow);return a;
}
function renderCard(c){
  const card=el('article','book-card');card.dataset.cardId=c.id;if(c.type)card.dataset.type=c.type;
  const heading=el('div','book-card-title');
  const names=el('div','book-name');names.append(el('h2','',c.nameKo||c.nameEn));
  if(c.nameKo&&c.nameEn)names.append(el('p','book-en',c.nameEn));
  heading.append(stat('에너지',c.cost,'book-cost'),names,c.type==='skill'?el('strong','book-skill-mark',TYPE_LABELS.skill):stat('파워',c.power,'book-power'));
  if(!local&&art.has(c.id))card.append(artLink(c,art.get(c.id)));
  card.append(heading);if(c.effectSummary)card.append(el('p','book-effect',c.effectSummary));
  else if(!local)card.append(el('p','book-effect book-unverified','효과 요약 미등록'));
  const origin=[...(c.acquisition.length?c.acquisition:[c.series]),c.releasedDate&&c.releasedDate.replaceAll('-','.')+' 출시'].filter(Boolean);
  if(origin.length)card.append(el('div','book-series',origin.join(' · ')));
  const own=[...c.keywords,...c.abilities];
  const tags=[...new Set([...(own.length?own:c.tags),...c.roles.map(roleTitle),...c.archetypes])];
  if(tags.length){const ul=el('ul','book-tags');for(const v of tags)ul.append(el('li','',v));card.append(ul);}
  const info=[['시너지',c.synergies],['제약 조건',c.constraints],['카운터',c.counter],['기존 티어',c.tier],['기준일',c.observedDate]].filter(([,v])=>v);
  if(info.length){
    const details=el('details','book-detail');details.append(el('summary','','전략 정보'));const dl=el('dl');
    for(const [k,v] of info){const part=el('div');part.append(el('dt','',k),k==='시너지'?synergyText(v):k==='카운터'?counterText(v):el('dd','',v));dl.append(part);}details.append(dl);card.append(details);
  }
  addDecks(card,c);return card;
}
function addDecks(node,c){
  if(local||!decks.length||node.querySelector('.card-decks'))return;
  const fold=deckFold(c,decks,published.cards);if(fold)node.append(fold);
}
const detailModal=createCardDetailModal({
  list:$('book-list'),findCard:id=>active.cards.find(c=>c.id===id),renderCard,el
});
function render(){
  detailModal.close();
  const filters={query:$('book-query').value,sort:$('book-sort').value,facets:chosen};
  const found=focusId?active.cards.filter(c=>c.id===focusId):selectCards(active.cards,filters);
  const pagination=paginateCards(found,page);page=pagination.page;
  $('book-list').replaceChildren(...pagination.items.map(renderCard));
  detailModal.sync();
  $('book-count').textContent=active.cards.length?found.length.toLocaleString('ko-KR')+'장':'';
  const empty=!active.cards.length;
  $('book-start').hidden=!empty;$('book-load').hidden=empty;$('book-controls').hidden=empty||!!focusId;$('book-focus').hidden=!focusId;$('book-result-head').hidden=empty;
  $('book-empty').hidden=empty||found.length>0;
  $('book-empty').textContent='검색 조건에 맞는 카드가 없습니다. 필터를 초기화해 보세요.';
  for(const chip of document.querySelectorAll('.book-chip'))chip.setAttribute('aria-pressed',String((chosen[chip.dataset.facet]??[]).includes(chip.dataset.value)));
  for(const button of $('book-types').children)button.setAttribute('aria-pressed',String((chosen.type?.[0]??'')===button.dataset.type));
  const picked=keys.filter(k=>k!=='type').flatMap(k=>(chosen[k]??[]).map(v=>[k,v])),extra=picked.filter(([k])=>k!=='energy'&&k!=='acquisition').length;
  $('book-more-count').textContent=extra?' '+extra+'개 적용':'';
  const filterCount=picked.length+(chosen.type?.length??0);
  $('book-filter-count').textContent=filterCount?filterCount+'개 적용':'';
  $('book-chosen').hidden=!picked.length;
  $('book-chosen').replaceChildren(...picked.map(([k,v])=>{
    const li=el('li'),off=el('button','',(numbered(k,v)?FACETS[k]+' ':'')+facetLabel(k,v)+' ×');
    off.type='button';off.dataset.facet=k;off.dataset.value=v;off.setAttribute('aria-label',FACETS[k]+' '+facetLabel(k,v)+' 필터 빼기');li.append(off);return li;
  }));
  $('book-clear').hidden=!(filters.query||picked.length||chosen.type?.length);
  showSort();
  if(!starting)writeHash();
  for(const suffix of ['', '-top']){
    $('book-pagination'+suffix).hidden=pagination.pages<=1;
    $('book-page-number'+suffix).textContent=page+' / '+pagination.pages;
    $('book-prev'+suffix).disabled=page<=1;
    $('book-next'+suffix).disabled=page>=pagination.pages;
  }
}
const view=()=>({query:$('book-query').value,sort:$('book-sort').value,chosen,card:focusId});
const address=hash=>location.pathname+location.search+hash;
function writeHash(){
  const hash=viewHash(view());
  if(hash!==location.hash&&(hash||location.hash.includes('=')))try{history.replaceState(history.state,'',address(hash));}catch{}
}
function applyView(next){
  focusId=next?.card??'';if(focusId)return;
  clearFilters();$('book-query').value=next?.query??'';$('book-sort').value=next?.sort??'cost';chosen=next?.chosen??{};
}
// Keeps the place in the list, so the back button returns to it.
function openCard(id){
  const list=$('book-list'),opened=[...list.querySelectorAll('.book-detail[open]')].map(d=>[d.closest('article').dataset.cardId,d.classList.contains('card-decks')]);
  const depth=history.state?.depth??0;
  history.replaceState({depth,page,y:scrollY,opened},'',address(location.hash));
  history.pushState({depth:depth+1},'',address(viewHash({card:id})));
  focusId=id;render();showFocus();
}
function showFocus(){
  const details=$('book-list').querySelector('details');
  if(details&&!detailModal.enabled())details.open=true;
  $('book-focus').focus({preventScroll:true});$('book-focus').scrollIntoView({block:'start',behavior:'auto'});
  if(details&&detailModal.enabled())detailModal.show(details.closest('.book-card'),details.querySelector('summary'));
}
addEventListener('popstate',event=>{
  const next=readView(location.hash,active.cards);if(!next&&location.hash)return;
  applyView(next);page=event.state?.page??1;render();
  if(focusId){showFocus();if(event.state?.y!=null)scrollTo(0,event.state.y);return;}
  for(const [id,isDecks] of detailModal.enabled()?[]:(event.state?.opened??[])){
    const box=$('book-list').querySelector('[data-card-id="'+CSS.escape(id)+'"] > .book-detail'+(isDecks?'.card-decks':':not(.card-decks)'));
    if(box){box.fill?.();box.open=true;}
  }
  if(event.state?.y!=null)scrollTo(0,event.state.y);
});
function changePage(delta){
  const previous=page;
  page+=delta;render();
  if(page===previous)return;
  // Both navigation bars start the resulting list at the same point.
  // Move keyboard focus too, without stealing focus from ordinary filters.
  const start=$('book-result-head');
  start.focus({preventScroll:true});
  start.scrollIntoView({block:'start',behavior:'auto'});
}
function activate(catalog,isLocal){
  active=catalog;local=isLocal;fillOptions();fillTypes();focusId='';clearFilters();
  if(starting)applyView(readView(location.hash,active.cards));
  render();error('');if(focusId)showFocus();
  showSaved();
  const dates=[active.snapshotDate&&'카드 목록 '+active.snapshotDate,active.seriesDate&&'시리즈 '+active.seriesDate,active.namesDate&&'한글명 '+active.namesDate,active.analysisDate&&'능력치·분석 '+active.analysisDate].filter(Boolean);
  $('book-date').textContent=dates.join(' · ');$('book-date').hidden=!dates.length;
}
function showSaved(){
  $('book-reset').hidden=!local;$('book-save').hidden=!local;
  $('book-save').textContent=saved?'저장 삭제':'이 기기에 저장';
  $('book-source').textContent=local?(saved?'이 기기에 저장됨':'개인 자료'):'';
}
// Only the normalized card fields are stored, and only after the user asks.
function toggleSaved(){
  try{
    if(saved){localStorage.removeItem(SAVED_KEY);saved=false;status('저장한 자료를 삭제했습니다. 이 화면을 닫을 때까지는 계속 볼 수 있습니다.');}
    else{localStorage.setItem(SAVED_KEY,JSON.stringify({schemaVersion:1,kind:'private-card-catalog',...active}));saved=true;status('저장했습니다. 다음부터 자동으로 열립니다.');}
    error('');
  }catch{error(saved?'저장한 자료를 삭제하지 못했습니다.':'브라우저 저장 공간을 쓸 수 없어 저장하지 못했습니다.');}
  showSaved();
}
function restoreSaved(){
  let raw;try{raw=localStorage.getItem(SAVED_KEY);}catch{return;}
  if(!raw)return;
  try{const catalog=parseCatalog(JSON.parse(raw));saved=true;activate(catalog,true);}
  catch{error('저장한 자료를 읽지 못했습니다. 파일을 다시 불러와 주세요.');}
}
function loadText(value){
  if(value.length>maxSize)throw Error('파일 크기는 8MB 이하여야 합니다.');
  const catalog=parseLocal(JSON.parse(value.replace(/^\uFEFF/,'')));
  const replaced=saved;saved=false;activate(catalog,true);
  status(catalog.cards.length.toLocaleString('ko-KR')+'장을 불러왔습니다.'+(replaced?' 이전에 저장한 자료는 그대로이며, 바꾸려면 이 기기에 저장을 누르세요.':''));
}
$('book-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  const req=++requestId;
  try{if(file.size>maxSize)throw Error('파일 크기는 8MB 이하여야 합니다.');const raw=await file.text();if(req===requestId)loadText(raw);}
  catch(err){if(req===requestId)error(err instanceof SyntaxError?'올바른 JSON 파일을 선택해 주세요.':err.message);}
  finally{event.target.value='';}
});
$('book-apply').addEventListener('click',()=>{++requestId;try{loadText($('book-json').value);$('book-json').value='';$('book-import').open=false;}catch(err){error(err instanceof SyntaxError?'올바른 JSON을 입력해 주세요.':err.message);}});
$('book-reset').addEventListener('click',()=>{++requestId;activate(published,false);$('book-json').value='';status('');});
$('book-save').addEventListener('click',toggleSaved);
$('book-controls').addEventListener('click',event=>{const chip=event.target.closest('[data-facet]');if(chip)toggleFacet(chip.dataset.facet,chip.dataset.value);});
$('book-types').addEventListener('click',event=>{const button=event.target.closest('[data-type]');if(button){chosen={...chosen,type:button.dataset.type?[button.dataset.type]:[]};page=1;render();}});
$('book-clear').addEventListener('click',()=>{clearFilters();render();$('book-query').focus({preventScroll:true});});
$('book-all').addEventListener('click',()=>{
  if(history.state?.depth)return history.go(-history.state.depth);
  focusId='';clearFilters();render();$('book-result-head').focus({preventScroll:true});scrollTo(0,0);
});
function followCardLink(event){
  const link=event.target.closest('a[data-card]');
  if(!link||event.metaKey||event.ctrlKey||event.shiftKey)return;
  event.preventDefault();detailModal.close();openCard(link.dataset.card);
}
$('book-list').addEventListener('click',followCardLink);
detailModal.dialog.addEventListener('click',followCardLink);
$('book-query').addEventListener('input',()=>{page=1;render();});
$('book-sorts').addEventListener('click',event=>{
  const button=event.target.closest('[data-sort]');if(!button)return;
  const ways=SORTS[button.dataset.sort].slice(1),at=ways.findIndex(([v])=>v===$('book-sort').value);
  $('book-sort').value=ways[(at+1)%ways.length][0];page=1;render();
});
for(const suffix of ['', '-top']){
  $('book-prev'+suffix).addEventListener('click',()=>changePage(-1));
  $('book-next'+suffix).addEventListener('click',()=>changePage(1));
}
restoreSaved();
try{
  const res=await fetch('./data/cards.json?v=dev');if(!res.ok)throw Error('카드 자료를 열 수 없습니다.');
  published=parseCatalog(await res.json(),{published:true});
  // Without the series file the rest of the catalog still works.
  try{const extra=await fetch('./data/card-series.json?v=dev');if(extra.ok)published=applySeries(published,await extra.json());}catch{}
  try{const pics=await fetch('./data/card-art.json?v=dev');if(pics.ok)art=parseArt(await pics.json(),published.cards);}catch{}
  if(!local)activate(published,false);
}catch(err){if(!local){activate({cards:[]},false);error('기본 카드 자료를 열 수 없습니다. 개인 파일은 불러올 수 있습니다.');}}
starting=false;if(active.cards.length)writeHash();
// Decks arrive after the cards, so the catalog itself never waits for them.
try{
  decks=await loadDecks(published.cards);
  const byId=new Map(published.cards.map(c=>[c.id,c]));
  for(const node of $('book-list').children)if(byId.has(node.dataset.cardId))addDecks(node,byId.get(node.dataset.cardId));
  const shown=detailModal.body.querySelector('.book-card');
  if(shown&&byId.has(shown.dataset.cardId))addDecks(shown,byId.get(shown.dataset.cardId));
  detailModal.sync();
}catch{}
