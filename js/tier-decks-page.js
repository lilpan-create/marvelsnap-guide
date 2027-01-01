import {currentDeckLists} from './live-decks.js?v=dev';
// Every week's tier list, with each deck's twelve cards on the page itself.
import {parseCatalog} from './cards.js?v=dev';
import {deckRow} from './deck-row.js?v=dev';
import {parseDeckLists,tierDecks,weekTiers} from './collection.js?v=dev';
import {parseGuides,deckKey} from './deck-guide.js?v=dev';
import {parseReplacements} from './deck-replacements.js?v=dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const day=v=>Number(v.slice(5,7))+'월 '+Number(v.slice(8))+'일';
const get=name=>fetch('./data/'+name+'.json?v=dev').then(r=>{if(!r.ok)throw Error();return r.json();});
let cards=[],guides=new Map(),replacements=new Map();
function show(week,tiers,url,newest){
  const all=tiers.flatMap(t=>t.decks),spare=all.filter(d=>d.tier?.alternateOf).length,total=all.length-spare;
  $('tier-decks-note').textContent=day(week)+' 티어표 '+total+'개'+(spare?'와 대체 덱 '+spare+'개':'')+'입니다. 덱을 누르면 카드 12장이 펼쳐집니다.';
  $('tier-decks').replaceChildren(...tiers.map(({rank,decks})=>{
    const part=el('section','tier-part'),title=el('h3','',rank?'티어 '+rank+' ':'주목할 덱 '),list=el('ul','tier-list');
    title.append(el('span','weekly-count',decks.length+'개'));list.append(...decks.map(d=>deckRow(d,cards,newest&&rank===1,guides.get(deckKey(d.cards)),replacements.get(deckKey(d.cards)))));part.append(title,list);return part;
  }));
  const source=$('tier-source');source.hidden=!url;
  if(url){const a=el('a','','Marvel Snap Zone ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';source.replaceChildren('티어 기준: ',a,' · 덱 정리: lilpan');}
}
try{
  // The page still opens on the newest list when the past weeks fail to load.
  const [a,b,past,how,swaps]=await Promise.all([get('cards'),get('deck-lists'),get('tier-weeks').catch(()=>({weeks:[]})),get('deck-operations').catch(()=>null),get('deck-replacements').catch(()=>null)]);
  guides=parseGuides(how);
  cards=parseCatalog(a,{published:true}).cards;replacements=parseReplacements(swaps,cards);
  const decks=parseDeckLists(await currentDeckLists(b,cards),cards),{week,tiers}=tierDecks(decks);
  if(!week)throw Error();
  const weeks=[...past.weeks].sort((x,y)=>y.week.localeCompare(x.week)),pick=$('tier-week');
  const open=value=>{const entry=weeks.find(w=>w.week===value);show(value,value===week?tiers:weekTiers(entry,decks),entry?.url,value===week);};
  if(!weeks.some(w=>w.week===week))weeks.unshift({week,decks:[]});
  pick.replaceChildren(...weeks.map(w=>{const o=el('option','',day(w.week)+(w.week===week?' (최신)':''));o.value=w.week;return o;}));
  pick.value=week;pick.addEventListener('change',()=>open(pick.value));$('tier-controls').hidden=weeks.length<2;
  open(week);
}catch{$('tier-decks-note').textContent='티어 덱을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';}
