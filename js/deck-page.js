import {compareHref} from './deck-compare.js?v=dev';
import {previewControl,previewStats,selectedDeckCard} from './card-preview.js?v=dev';
import {parseCatalog,applySeries,selectCards,facetOptions,TYPE_LABELS} from './cards.js?v=dev';
import {DECK_SIZE,DECK_LIMIT,DECK_KEY,nameOf,sortDeck,deckStats,synergyLinks,recommend,deckHash,readDeckHash,deckCode,longDeckCode,readDecks,cleanName} from './deck.js?v=dev';
import {setupPaste} from './deck-paste.js?v=dev';
import {revealSummaries} from './disclosures.js?v=dev';
revealSummaries();
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const STEP=20;
let cards=[],links=new Map(),deck=[],decks=[],draft=[],shared=false,shown=STEP,energy='';

function error(message){$('deck-error').textContent=message;$('deck-error').hidden=!message;}
let timer=0,panelSeen=true;
function status(message,action,run){
  clearTimeout(timer);if(message&&!action)timer=setTimeout(()=>status(''),6000);
  const box=$('deck-status');box.replaceChildren(message);box.hidden=!message;
  if(action){const b=el('button','',action);b.type='button';b.addEventListener('click',run);box.append(' ',b);}
}
function store(){
  try{localStorage.setItem(DECK_KEY,JSON.stringify({draft,decks}));return true;}
  catch{return false;}
}
// A deck opened from a link stays apart from the deck being built here.
function change(next){
  deck=next;
  if(shared)history.replaceState(null,'',deckHash(deck)||location.pathname+location.search);
  else{draft=deck;store();}
  error('');render();
}
function openDeck(next,message){
  const before=deck,wasShared=shared,hash=location.hash;
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  shared=false;change(next);
  status(message,before.length?'되돌리기':'',()=>{shared=wasShared;if(wasShared)history.replaceState(null,'',hash);change(before);status('');});
}
function toggle(id){
  if(deck.includes(id)){change(deck.filter(v=>v!==id));status('');}
  else if(deck.length>=DECK_SIZE)status('덱이 가득 찼습니다. 한 장을 빼고 넣어 주세요.');
  else{change([...deck,id]);status('');}
}
function row(card,note){
  const li=el('li','deck-card-row'),inDeck=deck.includes(card.id),body=el('div','deck-row-body');
  const preview=previewControl(card.id,nameOf(card),{thumbnail:true,textButton:true});
  body.append(previewStats(card,{compact:true}));
  if(note)body.append(el('p','deck-note',note));
  if(card.effectSummary)body.append(el('p','',card.effectSummary));
  const button=el('button','deck-toggle',inDeck?'빼기':'넣기');button.type='button';button.dataset.card=card.id;
  button.setAttribute('aria-label',nameOf(card)+(inDeck?' 덱에서 빼기':' 덱에 넣기'));
  if(inDeck)li.classList.add('is-in');
  else if(deck.length>=DECK_SIZE){button.disabled=true;button.setAttribute('aria-describedby','deck-full-note');}
  li.append(preview,body,button);return li;
}
function renderDeck(){
  const sorted=sortDeck(deck,cards),stats=deckStats(sorted),average=stats.average===null?'':stats.average.toFixed(1);
  $('deck-count').textContent=stats.count+' / '+DECK_SIZE;
  $('deck-full-note').hidden=stats.count!==DECK_SIZE;
  $('deck-slots').replaceChildren(...Array.from({length:DECK_SIZE},(_,i)=>{
    const card=sorted[i],li=el('li');
    if(!card){li.className='is-empty';li.setAttribute('aria-hidden','true');return li;}
    li.className='deck-picture-cell';
    const {button,arrow}=selectedDeckCard(card);li.append(button,arrow);return li;
  }));
  $('deck-slot-credit').hidden=!stats.count;
  $('deck-analysis').hidden=!stats.count;
  $('deck-average').textContent=average;
  $('deck-skills').textContent=stats.skills?'스킬 '+stats.skills+'장':'';
  const top=Math.max(1,...stats.curve);
  $('deck-curve').replaceChildren(...stats.curve.map((n,i)=>{
    const li=el('li'),label=i===6?'6+':String(i),bar=el('span','deck-bar-fill');
    li.setAttribute('aria-label','에너지 '+(i===6?'6 이상':i)+', '+n+'장');bar.style.height=n/top*100+'%';
    const track=el('span','deck-bar-track');track.append(bar);
    li.append(el('b','',n||''),track,el('span','',label));return li;
  }));
  $('deck-words').replaceChildren(...stats.words.map(([w,n])=>el('li','',w+' '+n)));
  $('deck-words').hidden=!stats.words.length;
  $('deck-clear').disabled=$('deck-link').disabled=!stats.count;
  $('deck-code').disabled=$('deck-long').disabled=stats.count!==DECK_SIZE;
  const compare=$('deck-compare-link');compare.hidden=stats.count!==DECK_SIZE;
  if(!compare.hidden)compare.href=compareHref(deck,$('deck-name').value||'현재 덱');
  $('deck-save').querySelector('button').disabled=!stats.count;
  $('deck-bar').hidden=panelSeen||!stats.count;
  $('deck-bar-count').textContent=stats.count+' / '+DECK_SIZE;
  $('deck-bar-average').textContent='평균 '+average;
}
function renderTips(){
  const tips=deck.length<DECK_SIZE?recommend(deck,cards,links):[],byId=new Map(cards.map(c=>[c.id,c]));
  $('deck-tips').hidden=!tips.length;
  $('deck-tip-list').replaceChildren(...tips.map(t=>row(t.card,(t.reason?t.reason+' · ':'')+'연결된 내 카드: '+t.with.map(id=>nameOf(byId.get(id))).join(', '))));
}
function renderList(){
  const type=$('deck-type').value,series=$('deck-series').value,word=$('deck-word').value;
  const found=selectCards(cards,{query:$('deck-query').value,sort:'cost',facets:{energy:energy?[energy]:[],type:type?[type]:[],acquisition:series?[series]:[]}})
    .filter(c=>!word||c.keywords.includes(word)||c.abilities.includes(word));
  $('deck-found').textContent=found.length?found.length.toLocaleString('ko-KR')+'장':'조건에 맞는 카드가 없습니다.';
  $('deck-list').replaceChildren(...found.slice(0,shown).map(c=>row(c)));
  $('deck-more').hidden=found.length<=shown;
  for(const b of $('deck-energy').children)b.setAttribute('aria-pressed',String(b.dataset.energy===energy));
}
function renderSaved(){
  $('deck-saved-count').textContent=decks.length+'/'+DECK_LIMIT;$('deck-saved-jump').textContent='저장한 덱 '+decks.length+'/'+DECK_LIMIT+' ›';
  $('deck-saved-empty').hidden=decks.length>0;
  $('deck-saved-list').replaceChildren(...decks.map((d,i)=>{
    const li=el('li'),open=el('button','deck-saved-open'),off=el('button','','삭제');
    open.type=off.type='button';open.dataset.open=off.dataset.remove=i;
    open.append(el('strong','',d.name),el('small','',d.cards.length+'장'));
    open.setAttribute('aria-label',d.name+', '+d.cards.length+'장 열기');off.setAttribute('aria-label',d.name+' 삭제');
    li.append(open,off);if(d.cards.length===DECK_SIZE){const c=el('a','deck-saved-compare','비교하기');c.href=compareHref(d.cards,d.name);c.setAttribute('aria-label',d.name+' 덱 비교');li.append(c);}return li;
  }));
}
function render(){renderDeck();renderTips();renderList();renderSaved();}
// Re-rendering replaces the pressed button, so return focus to its successor.
function press(event){
  const button=event.target.closest('[data-card]');if(!button)return;
  const box=button.closest('ul'),index=[...box.querySelectorAll('[data-card]')].indexOf(button),id=button.dataset.card;
  toggle(id);
  const next=[...box.querySelectorAll('[data-card]')];
  const target=next.find(b=>b.dataset.card===id)??next[Math.min(index,next.length-1)];
  (target??$('deck-panel')).focus({preventScroll:true});
}
async function copy(text,done){
  try{await navigator.clipboard.writeText(text);status(done);}
  catch{
    const field=el('textarea','deck-copy');field.readOnly=true;field.value=text;field.rows=3;field.setAttribute('aria-label','복사할 내용');
    status('자동으로 복사하지 못했습니다. 아래 내용을 길게 눌러 복사해 주세요.');clearTimeout(timer);$('deck-status').append(field);field.focus();field.select();
  }
}
function setup(){
  const options=facetOptions(cards),option=(v,t)=>{const o=el('option','',t);o.value=v;return o;};
  $('deck-energy').append(...options.energy.map(({value,count})=>{
    const b=el('button','',value);b.type='button';b.dataset.energy=value;b.setAttribute('aria-label','에너지 '+value+', '+count+'장');return b;
  }));
  $('deck-type').append(option('','전체'),...options.type.map(o=>option(o.value,TYPE_LABELS[o.value])));
  $('deck-series').append(option('','전체'),...options.acquisition.map(o=>option(o.value,o.value)));$('deck-series').parentElement.hidden=!options.acquisition.length;
  const group=(label,list)=>{const g=el('optgroup');g.label=label;g.append(...list.map(o=>option(o.value,o.value+' ('+o.count+')')));return g;};
  $('deck-word').append(option('','전체'),group('키워드',options.keywords),group('능력',options.abilities));
  for(const id of ['deck-slots','deck-tip-list','deck-list'])$(id).addEventListener('click',press);
  $('deck-energy').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;energy=energy===b.dataset.energy?'':b.dataset.energy;shown=STEP;renderList();});
  $('deck-query').addEventListener('input',()=>{shown=STEP;renderList();});
  for(const id of ['deck-series','deck-type','deck-word'])$(id).addEventListener('change',()=>{shown=STEP;renderList();});
  $('deck-more').addEventListener('click',()=>{const first=shown;shown+=STEP;renderList();$('deck-list').children[first]?.querySelector('button').focus({preventScroll:true});});
  $('deck-clear').addEventListener('click',()=>{const before=deck;change([]);status('덱을 비웠습니다.','되돌리기',()=>{change(before);status('');});});
  $('deck-link').addEventListener('click',()=>copy(new URL(location.pathname+deckHash(sortDeck(deck,cards).map(c=>c.id)),location.href).href,'공유 링크를 복사했습니다.'));
  $('deck-code').addEventListener('click',()=>copy(deckCode(sortDeck(deck,cards).map(c=>c.id)),'덱 코드를 복사했습니다. 게임의 덱 편집 화면에서 붙여넣으세요.'));
  $('deck-name').addEventListener('input',()=>{if(deck.length===DECK_SIZE)$('deck-compare-link').href=compareHref(deck,$('deck-name').value||'현재 덱');});
  $('deck-long').addEventListener('click',()=>copy(longDeckCode(sortDeck(deck,cards).map(c=>c.id),$('deck-name').value),'언탭용 덱 코드를 복사했습니다.'));
  $('deck-save').addEventListener('submit',event=>{
    event.preventDefault();if(!deck.length)return;
    let n=1;while(decks.some(d=>d.name==='덱 '+n))n++;
    const name=cleanName($('deck-name').value)||'덱 '+n,old=decks,same=decks.findIndex(d=>d.name===name);
    if(same<0&&decks.length>=DECK_LIMIT)return status('덱은 '+DECK_LIMIT+'개까지 저장할 수 있습니다. 저장한 덱을 하나 삭제해 주세요.');
    const item={name,cards:[...deck]};decks=same<0?[...decks,item]:decks.with(same,item);
    if(!store()){decks=old;return error('브라우저 저장 공간을 쓸 수 없어 저장하지 못했습니다.');}
    $('deck-name').value='';error('');renderSaved();
    if(same<0)status('저장했습니다: '+name+' ('+decks.length+'/'+DECK_LIMIT+')','내 저장 보기',()=>{location.href='./?v=dev#personal';});
    else status('같은 이름의 덱을 새 내용으로 바꿨습니다: '+name,'되돌리기',()=>{decks=old;store();renderSaved();status('');});
  });
  $('deck-saved-list').addEventListener('click',event=>{
    const open=event.target.closest('[data-open]'),off=event.target.closest('[data-remove]');
    if(open){const d=decks[Number(open.dataset.open)];openDeck([...d.cards],'열었습니다: '+d.name);showDeck();}
    if(off){
      const old=decks,d=decks[Number(off.dataset.remove)];decks=decks.filter(v=>v!==d);store();renderSaved();$('deck-saved-title').focus();
      status('삭제했습니다: '+d.name,'되돌리기',()=>{decks=old;store();renderSaved();status('');});
    }
  });
  setupPaste(()=>cards,({ids})=>{
    openDeck(ids,ids.length+'장을 불러왔습니다.');showDeck();
  });
  // The shortcut is only useful once the deck itself has scrolled away.
  new IntersectionObserver(([entry])=>{panelSeen=entry.isIntersecting;$('deck-bar').hidden=panelSeen||!deck.length;}).observe($('deck-slots'));
  $('deck-bar-open').addEventListener('click',showDeck);
  addEventListener('hashchange',openShared);
  // Another tab may have saved a deck; keep the newest list.
  addEventListener('storage',event=>{
    if(event.key!==DECK_KEY&&event.key!==null)return;
    const latest=readDecks(event.newValue,cards);decks=latest.decks;draft=latest.draft;
    if(!shared)deck=draft;render();
  });
}
function showDeck(){$('deck-panel').focus({preventScroll:true});$('deck-panel').scrollIntoView({block:'start'});}
function openShared(){
  const saved=/^#saved=(.+)$/.exec(location.hash);
  if(saved){
    let name='';try{name=decodeURIComponent(saved[1]);}catch{}
    const found=decks.find(d=>d.name===name);
    if(!found){history.replaceState(null,'',location.pathname+location.search);return error('저장한 덱을 찾지 못했습니다.');}
    return openDeck([...found.cards],'열었습니다: '+found.name);
  }
  const ids=readDeckHash(location.hash,cards);if(ids===null)return;
  if(!ids.length)return error('공유 링크에서 카드를 찾지 못했습니다.');
  shared=true;deck=ids;render();
  status('공유받은 덱입니다. 남기려면 저장하세요.',draft.length?'만들던 덱 열기':'',()=>{
    history.replaceState(null,'',location.pathname+location.search);shared=false;deck=draft;render();status('');
  });
}
try{
  const res=await fetch('./data/cards.json?v=dev');if(!res.ok)throw Error();
  let catalog=parseCatalog(await res.json(),{published:true});
  // Without the series file only the series filter is missing.
  try{const extra=await fetch('./data/card-series.json?v=dev');if(extra.ok)catalog=applySeries(catalog,await extra.json());}catch{}
  cards=catalog.cards;links=synergyLinks(cards);
  let raw=null;try{raw=localStorage.getItem(DECK_KEY);}catch{}
  ({draft,decks}=readDecks(raw,cards));deck=draft;
  setup();render();$('deck-body').hidden=false;openShared();
}catch{error('카드 자료를 열 수 없습니다. 잠시 뒤 새로고침해 주세요.');}
