import {parseCatalog,parseLocal,selectCards,filterOptions,displayValue,roleTitle,paginateCards} from './cards.js?v=231';
const $=id=>document.getElementById(id);
const keys=['power','series','tag','role'];
const SAVED_KEY='marvelsnap-guide:v1:card-catalog';
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const maxSize=8*1024*1024;
let published={cards:[]},active=published,local=false,page=1;
let requestId=0,cost='',saved=false;
function error(message){$('book-error').textContent=message;$('book-error').hidden=!message;}
function status(message){$('book-status').textContent=message;$('book-status').hidden=!message;}
function fillOptions(){
  const values=filterOptions(active.cards);
  $('book-costs').replaceChildren(...['',...values.cost].map(v=>{
    const chip=el('button','book-cost-chip',v||'전체');chip.type='button';chip.dataset.cost=v;
    chip.setAttribute('aria-label',v?'비용 '+v:'모든 비용');return chip;
  }));
  for(const k of keys){const sel=$('book-'+k);sel.replaceChildren(new Option('전체',''),...values[k].map(v=>new Option(k==='role'?roleTitle(v):v,v)));}
}
function clearFilters(){
  $('book-query').value='';$('book-sort').value='name';
  for(const k of keys)$('book-'+k).value='';
  cost='';page=1;
}
function stat(label,value,cls){
  const wrapper=el('div','book-stat '+cls);wrapper.append(el('small','',label),el('strong','',displayValue(value)));return wrapper;
}
function renderCard(c){
  const card=el('article','book-card');card.dataset.cardId=c.id;
  const heading=el('div','book-card-title');
  const names=el('div','book-name');names.append(el('h2','',c.nameKo||c.nameEn));
  if(c.nameKo&&c.nameEn)names.append(el('p','book-en',c.nameEn));
  heading.append(stat('비용',c.cost,'book-cost'),names,stat('파워',c.power,'book-power'));
  card.append(heading);if(c.effectSummary)card.append(el('p','book-effect',c.effectSummary));
  if(c.series)card.append(el('div','book-series',c.series));
  const tags=[...new Set([...c.tags,...c.roles.map(roleTitle),...c.archetypes])];
  if(tags.length){const ul=el('ul','book-tags');for(const v of tags)ul.append(el('li','',v));card.append(ul);}
  const info=[['시너지',c.synergies],['제약 조건',c.constraints],['카운터',c.counter],['기존 티어',c.tier],['기준일',c.observedDate]].filter(([,v])=>v);
  if(info.length){
    const details=el('details','book-detail');details.append(el('summary','','전략 정보'));const dl=el('dl');
    for(const [k,v] of info){const part=el('div');part.append(el('dt','',k),el('dd','',v));dl.append(part);}details.append(dl);card.append(details);
  }
  return card;
}
function render(){
  const filters={query:$('book-query').value,sort:$('book-sort').value,cost};
  for(const k of keys)filters[k]=$('book-'+k).value;
  const found=selectCards(active.cards,filters);
  const pagination=paginateCards(found,page);page=pagination.page;
  $('book-list').replaceChildren(...pagination.items.map(renderCard));
  $('book-count').textContent=active.cards.length?found.length.toLocaleString('ko-KR')+'장':'';
  const empty=!active.cards.length;
  $('book-start').hidden=!empty;$('book-load').hidden=empty;$('book-controls').hidden=empty;$('book-result-head').hidden=empty;
  $('book-empty').hidden=empty||found.length>0;
  $('book-empty').textContent='검색 조건에 맞는 카드가 없습니다. 필터를 초기화해 보세요.';
  for(const chip of $('book-costs').children)chip.setAttribute('aria-pressed',String(chip.dataset.cost===cost));
  const extra=keys.filter(k=>filters[k]).length;
  $('book-more-count').textContent=extra?' '+extra+'개 적용':'';
  $('book-clear').disabled=!(filters.query||cost||extra||filters.sort!=='name');
  for(const suffix of ['', '-top']){
    $('book-pagination'+suffix).hidden=pagination.pages<=1;
    $('book-page-number'+suffix).textContent=page+' / '+pagination.pages;
    $('book-prev'+suffix).disabled=page<=1;
    $('book-next'+suffix).disabled=page>=pagination.pages;
  }
}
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
  active=catalog;local=isLocal;fillOptions();clearFilters();render();error('');
  showSaved();
  const dates=[active.snapshotDate&&'카드 목록 '+active.snapshotDate,active.namesDate&&'한글명 '+active.namesDate,active.analysisDate&&'능력치·분석 '+active.analysisDate].filter(Boolean);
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
$('book-costs').addEventListener('click',event=>{const chip=event.target.closest('[data-cost]');if(chip){cost=chip.dataset.cost;page=1;render();}});
$('book-clear').addEventListener('click',()=>{clearFilters();render();});
$('book-query').addEventListener('input',()=>{page=1;render();});
for(const k of [...keys,'sort'])$('book-'+k).addEventListener('change',()=>{page=1;render();});
for(const suffix of ['', '-top']){
  $('book-prev'+suffix).addEventListener('click',()=>changePage(-1));
  $('book-next'+suffix).addEventListener('click',()=>changePage(1));
}
restoreSaved();
try{
  const res=await fetch('./data/cards.json?v=231');if(!res.ok)throw Error('카드 자료를 열 수 없습니다.');
  published=parseCatalog(await res.json(),{published:true});if(!local)activate(published,false);
}catch(err){if(!local){activate({cards:[]},false);error('기본 카드 자료를 열 수 없습니다. 개인 파일은 불러올 수 있습니다.');}}
