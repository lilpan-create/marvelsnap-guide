import {parseCatalog} from './cards.js?v=dev';
import {DECK_KEY,cleanName,deckCode,nameOf,synergyLinks} from './deck.js?v=dev';
import {parseDeckLists,weekDecks} from './collection.js?v=dev';
import {currentDeckLists,liveDetails} from './live-decks.js?v=dev';
import {parseGuides,deckKey,guideBox} from './deck-guide.js?v=dev';
import {selectedDeckCard} from './card-preview.js?v=dev';
import {compareDecks,validComparisonDeck,pastedComparisonDeck,comparisonHash,readComparisonHash} from './deck-compare.js?v=dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const keys=['a','b'],letters={a:'A',b:'B'};
let cards=[],sources=[],registered=[],guides=new Map(),links=new Map(),byId=new Map(),selections={a:null,b:null},errors={a:'',b:''};
let guideDataAvailable=false;
const json=async name=>{const r=await fetch('./data/'+name+'.json?v=dev');if(!r.ok)throw Error(name);return r.json();};
// No localStorage writes. Keep invalid saved entries visible but never compare them.
function localSources(){
  let data;try{data=JSON.parse(localStorage.getItem(DECK_KEY));}catch{}
  const draft=Array.isArray(data?.draft)?data.draft:[];
  return [{name:'현재 덱',cards:draft,group:'덱 만들기',id:'draft'},...(Array.isArray(data?.decks)?data.decks:[]).slice(0,30).map((d,i)=>({name:cleanName(d?.name)||'이름 없는 덱',cards:Array.isArray(d?.cards)?d.cards:[],group:'저장한 덱',id:'saved-'+i}))];
}
function sourceLabel(d){
  const detail=d.source?.date?d.source.date+' · '+(d.source.author||d.group):d.group;
  return d.name+' · '+detail+' · '+d.cards.length+'장'+(d.distinguish?' · '+d.distinguish:'');
}
function options(key){
  const select=$(key+'-select'),query=$(key+'-search').value.trim().toLocaleLowerCase('ko');
  const empty=el('option','','덱 선택');empty.value='';select.replaceChildren(empty);
  const groups=new Map();
  sources.forEach((d,i)=>{
    if(query&&!sourceLabel(d).toLocaleLowerCase('ko').includes(query)&&!(d.archetype??'').toLocaleLowerCase('ko').includes(query))return;
    let group=groups.get(d.group);
    if(!group){group=el('optgroup');group.label=d.group;groups.set(d.group,group);select.append(group);}
    const opt=el('option','',sourceLabel(d));opt.value=String(i);group.append(opt);
  });
  const selected=selections[key]?.index;
  if(selected!=null&&select.querySelector('option[value="'+selected+'"]'))select.value=String(selected);
  else if(selections[key]){
    const opt=el('option','',selections[key].name+' · 선택한 덱');opt.value='selected';select.append(opt);select.value='selected';
  }
}
function choose(key,d,index=null){
  errors[key]='';selections[key]=null;
  if(d)try{
    const ids=validComparisonDeck(d.cards,cards);
    selections[key]={cards:ids,name:d.name||'덱 '+letters[key],sourceId:d.group==='등록된 덱'||d.group==='주차별 덱'?d.id:d.sourceId,index,record:d.group==='등록된 덱'||d.group==='주차별 덱'?d:null};
  }catch(e){errors[key]=e.message;}
  render();
}
function restore(){
  const decoded=readComparisonHash(location.hash,cards);
  keys.forEach((key,i)=>{
    const d=decoded[i];errors[key]=d?.error||'';selections[key]=null;
    if(!d||d.error)return;
    const matched=d.sourceId?registered.find(r=>r.id===d.sourceId&&deckKey(r.cards)===deckKey(d.cards)):null;
    selections[key]={...d,name:d.name||matched?.name||'덱 '+letters[key],record:matched??null};
  });
  render();
}
function cardList(id,list){
  $(id).replaceChildren(...list.map(card=>{
    const li=el('li','deck-picture-cell');const {button,arrow}=selectedDeckCard(card,{comparison:true});li.append(button,arrow);return li;
  }));
}
function synergies(id,rows){
  const list=$(id);
  list.replaceChildren(...rows.map(row=>{
    const li=el('li');li.append(el('strong','',row.ids.map(v=>nameOf(byId.get(v))).join(' + ')));
    if(row.reasons.length)li.append(el('p','compare-muted',row.reasons.join(' · ')));return li;
  }));
  if(!rows.length)list.append(el('li','compare-muted','기록된 차이 없음'));
}
// Exact card set only. If more than one registered description exists, require an
// explicit selection or unambiguous matching title; never pick a random record.
function recordFor(d){
  if(d.record)return d.record;
  const same=registered.filter(r=>deckKey(r.cards)===deckKey(d.cards));
  const named=same.filter(r=>r.name===d.name);
  return named.length===1?named[0]:same.length===1?same[0]:null;
}
function describe(key,d){
  $(key+'-guide-title').textContent=letters[key]+' · '+d.name;
  const box=$(key+'-guide'),record=recordFor(d),guide=guides.get(deckKey(d.cards));
  box.replaceChildren();
  if(record?.summary)box.append(el('p','',record.summary));
  if(record?.source?.url){
    const a=el('a','compare-source','덱 출처 ↗');a.href=record.source.url;a.target='_blank';a.rel='noopener noreferrer';box.append(a);
  }
  // Existing registered live descriptions, not generated estimates.
  if(record?.liveDetails)box.append(...liveDetails(record,cards,'compare-live'));
  if(guide)box.append(guideBox(d.name,guide));
  if(!record?.summary&&!record?.liveDetails&&!guide)box.append(el('p','compare-muted',guideDataAvailable?'동일한 카드 구성의 설명·운영법 자료 없음':'운영법 자료를 불러오지 못했습니다.'));
}
function render(){
  for(const key of keys){
    options(key);
    const d=selections[key],status=$(key+'-status');
    status.textContent=errors[key]||(d?d.name+' · 12/12장':'선택하지 않음');
    status.classList.toggle('compare-invalid',!!errors[key]);
  }
  const ready=!!(selections.a&&selections.b);
  $('compare-result').hidden=!ready;$('compare-empty').hidden=ready;$('compare-share').disabled=!ready;
  $('compare-swap').disabled=!(selections.a||selections.b||errors.a||errors.b);
  $('compare-feedback').replaceChildren();
  if(!ready){$('compare-empty').textContent=errors.a||errors.b?'불완전한 덱은 비교할 수 없습니다. 12장을 확인하세요.':'12장으로 구성된 두 덱을 선택하세요.';return;}
  const a=selections.a,b=selections.b,r=compareDecks(a.cards,b.cards,cards,links);
  $('compare-counts').textContent=r.common.length===12?'같은 카드 구성입니다.':'공통 '+r.common.length+'장 · A/B 각각 '+r.aOnly.length+'장 차이';
  $('common-count').textContent=r.common.length+'장';$('a-count').textContent=r.aOnly.length+'장';$('b-count').textContent=r.bOnly.length+'장';
  cardList('common-cards',r.common);cardList('a-cards',r.aOnly);cardList('b-cards',r.bOnly);
  $('compare-common').hidden=$('compare-diff').checked||!r.common.length;
  for(const key of keys)$(key+'-average').textContent=r[key].unknownCost||r[key].average===null?'자료 없음':r[key].average.toFixed(2);
  const max=Math.max(1,...r.a.curve,...r.b.curve);
  $('compare-curve').replaceChildren(...r.a.curve.map((n,i)=>{
    const li=el('li'),bars=el('div','compare-bars'),label=el('span','compare-cost',i===6?'6+':String(i));
    li.setAttribute('aria-label','에너지 '+(i===6?'6 이상':i)+' · A '+n+'장 · B '+r.b.curve[i]+'장');
    for(const key of keys){
      const count=r[key].curve[i],col=el('div','compare-bar-col side-'+key),track=el('span','compare-track'),fill=el('span','compare-fill');
      fill.style.height=(count/max*100)+'%';track.append(fill);col.append(el('b','',count),track);bars.append(col);
    }
    li.append(bars,label);return li;
  }));
  synergies('a-synergies',r.synergyA);synergies('b-synergies',r.synergyB);describe('a',a);describe('b',b);
}
async function copy(text,label){
  const note=$('compare-feedback');
  try{await navigator.clipboard.writeText(text);note.textContent=label+' 복사했습니다.';}
  catch{const field=el('textarea');field.value=text;field.readOnly=true;field.rows=3;field.setAttribute('aria-label',label);note.replaceChildren('복사하지 못했습니다. 아래 내용을 복사하세요.',field);field.select();}
  note.scrollIntoView({block:'nearest'});
}
async function start(){
  // Theme changes are in-tab only; this read-only tool writes no preference record.
  const theme=$('theme-toggle'),root=document.documentElement;
  const themeLabel=()=>{theme.textContent=root.dataset.theme==='light'?'어두운 테마':'밝은 테마';theme.setAttribute('aria-label',theme.textContent);theme.hidden=false;};
  themeLabel();theme.addEventListener('click',()=>{root.dataset.theme=root.dataset.theme==='light'?'dark':'light';themeLabel();});
  try{
    const data=await json('cards');cards=parseCatalog(data,{published:true}).cards;byId=new Map(cards.map(c=>[c.id,c]));links=synergyLinks(cards);
    const [base,past,how,weekly,weeklyCards]=await Promise.all(['deck-lists','tier-weeks','deck-operations','weekly-decks','weekly-cards'].map(n=>json(n).catch(()=>null)));
    if(base)try{
      const current=await currentDeckLists(base,cards);
      const list=parseDeckLists(current,cards);
      registered=[...list.map(d=>({...d,group:'등록된 덱'})),...weekDecks(past,list,cards).map(d=>({...d,group:'주차별 덱'}))];
    }catch{/* The other input methods remain usable. */}
    // Only existing locally recorded 12-card weekly lists, not link-only reports.
    for(const report of weekly?.reports??[])for(const deck of report.decks??[]){
      const ids=weeklyCards?.reports?.[report.id]?.[deck.archetypeId];
      try{
        const full=validComparisonDeck(ids,cards);
        registered.push({id:report.id+'-'+deck.archetypeId,name:deck.name,cards:full,group:'주차별 덱',source:{date:report.date,author:report.author,url:deck.url||report.sourceUrl}});
      }catch{/* No full card list: do not invent one. */}
    }
    guideDataAvailable=!!how;guides=parseGuides(how);sources=[...localSources(),...registered];
    const labels=new Map();
    for(const d of sources){const label=sourceLabel(d);if(!labels.has(label))labels.set(label,[]);labels.get(label).push(d);}
    for(const same of labels.values())if(same.length>1)same.forEach((d,i)=>{
      const contrast=d.cards.filter(id=>same.some(other=>!other.cards.includes(id))).slice(0,2).map(id=>byId.has(id)?nameOf(byId.get(id)):id);
      d.distinguish=(i+1)+'번'+(contrast.length?' · '+contrast.join(', '):'');
    });
    $('compare-loading').textContent=base&&registered.length?'': '등록 덱 목록을 불러오지 못했습니다. 저장한 덱과 코드는 사용할 수 있습니다.';
    $('compare-loading').hidden=!$('compare-loading').textContent;$('compare-inputs').hidden=false;
    for(const key of keys){
      $(key+'-search').addEventListener('input',()=>options(key));
      $(key+'-select').addEventListener('change',e=>{const v=e.target.value;if(v==='selected')return;choose(key,v===''?null:sources[Number(v)],v===''?null:Number(v));});
      $(key+'-load').addEventListener('click',()=>{
        try{const ids=pastedComparisonDeck($(key+'-code').value,cards);choose(key,{cards:ids,name:'입력한 덱 '+letters[key]});}
        catch(e){selections[key]=null;errors[key]=e.message;render();}
      });
      $(key+'-copy').addEventListener('click',()=>{const d=selections[key];if(d)void copy(deckCode(d.cards),letters[key]+' 덱 코드');});
    }
    $('compare-diff').addEventListener('change',()=>{$('compare-common').hidden=$('compare-diff').checked||!$('common-cards').children.length;});
    $('compare-swap').addEventListener('click',()=>{[selections.a,selections.b]=[selections.b,selections.a];[errors.a,errors.b]=[errors.b,errors.a];render();});
    $('compare-share').addEventListener('click',()=>{if(selections.a&&selections.b)void copy(location.origin+location.pathname+location.search+comparisonHash(selections.a,selections.b),'비교 링크');});
    window.addEventListener('hashchange',restore);restore();
  }catch{$('compare-loading').textContent='카드 자료를 불러오지 못했습니다. 새로고침해 주세요.';}
}
void start();
