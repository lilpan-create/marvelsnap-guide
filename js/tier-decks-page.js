// The newest tier list with every deck's twelve cards on the page itself.
import {parseCatalog} from './cards.js?v=dev';
import {deckRow} from './deck-row.js?v=dev';
import {parseDeckLists,tierDecks} from './collection.js?v=dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const day=v=>Number(v.slice(5,7))+'월 '+Number(v.slice(8))+'일';
try{
  const [a,b]=await Promise.all(['cards','deck-lists'].map(n=>fetch('./data/'+n+'.json?v=dev')));
  if(!a.ok||!b.ok)throw Error();
  const {cards}=parseCatalog(await a.json(),{published:true}),{week,tiers}=tierDecks(parseDeckLists(await b.json(),cards));
  if(!week)throw Error();
  const all=tiers.flatMap(t=>t.decks),spare=all.filter(d=>d.tier.alternateOf).length,total=all.length-spare;
  $('tier-decks-note').textContent=day(week)+' 티어표 '+total+'개'+(spare?'와 대체 덱 '+spare+'개':'')+'입니다. 덱을 누르면 카드 12장이 펼쳐집니다.';
  $('tier-decks').replaceChildren(...tiers.map(({rank,decks})=>{
    const part=el('section','tier-part'),title=el('h3','','티어 '+rank+' '),list=el('ul','tier-list');
    title.append(el('span','weekly-count',decks.length+'개'));list.append(...decks.map(d=>deckRow(d,cards,rank===1)));part.append(title,list);return part;
  }));
}catch{$('tier-decks-note').textContent='티어 덱을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';}
