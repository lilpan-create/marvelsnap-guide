import {previewControl} from './card-preview.js?v=dev';
import {currentDeckLists} from './live-decks.js?v=dev';
// The registered decks that hold one card, shown under that card.
import {parseDeckLists,weekDecks,latestWeek,WEEK_KIND} from './collection.js?v=dev';
import {deckRow} from './deck-row.js?v=dev';
import {viewHash} from './cards.js?v=dev';
import {nameOf} from './deck.js?v=dev';
export const SHOWN=3;
// The current tier list first, by rank; the rest newest first.
export function decksWith(decks,id){
  const week=latestWeek(decks),rank=d=>d.tier?.week===week&&!d.tier.alternateOf?d.tier.rank:9;
  return decks.filter(d=>d.cards.includes(id)).sort((a,b)=>rank(a)-rank(b)||b.source.date.localeCompare(a.source.date));
}
// Cards that share a deck with this one at least twice. A card every deck holds counts a little less.
export function partners(decks,id,limit=5){
  const total=new Map(),shared=new Map();
  for(const d of decks){const here=d.cards.includes(id);for(const c of d.cards){total.set(c,(total.get(c)??0)+1);if(here&&c!==id)shared.set(c,(shared.get(c)??0)+1);}}
  const weight=([c,n])=>n*Math.sqrt(n/total.get(c));
  return [...shared].filter(([,n])=>n>1).sort((a,b)=>weight(b)-weight(a)).slice(0,limit).map(([c,count])=>({id:c,count}));
}
const get=name=>fetch('./data/'+name+'.json?v=dev').then(r=>{if(!r.ok)throw Error();return r.json();});
export async function loadDecks(cards){
  const [lists,past]=await Promise.all([get('deck-lists'),get('tier-weeks').catch(()=>null)]),decks=parseDeckLists(await currentDeckLists(lists,cards),cards);
  return [...decks,...weekDecks(past,decks,cards)];
}
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const short=date=>Number(date.slice(5,7))+'.'+Number(date.slice(8));
function sideOf(deck,week){
  if(deck.source.shelf==='week')return deck.source.title;
  return (deck.tier?.week===week&&!deck.tier.alternateOf?short(week)+' 티어표 '+deck.tier.rank+'티어':deck.archetype+' · '+(deck.source.date.slice(0,4)===week.slice(0,4)?'':deck.source.date.slice(0,4)+'.')+short(deck.source.date));
}
export function deckFold(card,decks,cards){
  const found=decksWith(decks,card.id);if(!found.length)return null;
  const box=el('details','book-detail card-decks'),sum=el('summary','','추천 덱 '+Math.min(found.length,SHOWN)+'개'),week=latestWeek(decks);
  // Twenty cards share a page, so each one draws its decks only when opened.
  const fill=()=>{
    if(box.children.length>1)return;
    const body=el('div','card-decks-body'),list=el('ul','tier-list'),name=nameOf(card);
    body.append(el('p','card-decks-note','이 카드가 든 덱 '+found.length+'개'+(found.length>SHOWN?' 중 최신 티어 덱과 최근 덱입니다.':'입니다.')));
    list.append(...found.slice(0,SHOWN).map(d=>deckRow(d,cards,false,null,[],{side:sideOf(d,week),mark:card.id})));body.append(list);
    if(found.length>SHOWN){const all=el('a','card-decks-all','덱 '+found.length+'개 모두 보기 ›');all.href='./my-decks.html?v=dev#card='+encodeURIComponent(card.id);all.setAttribute('aria-label',name+' 카드가 든 '+all.textContent);body.append(all);}
    const mates=partners(decks,card.id);
    if(mates.length){
      const part=el('div','book-synergy'),chips=el('ul');part.append(el('strong','','같이 많이 쓰는 카드'));
      chips.append(...mates.map(({id,count})=>{const li=el('li'),a=el('a','',nameOf(cards.find(c=>c.id===id))+' ');a.href=viewHash({card:id});a.dataset.card=id;a.append(el('small','',count+'개'));a.setAttribute('aria-label',a.textContent+' 덱에서 함께 씀');li.append(a,previewControl(id,nameOf(cards.find(c=>c.id===id)),{anchor:a}));return li;}));
      part.append(chips);body.append(part);
    }
    box.append(body);
  };
  // Filled before it opens, so the unfold has its full height.
  sum.addEventListener('click',fill);box.fill=fill;box.append(sum);return box;
}
