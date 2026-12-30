// Which registered decks can be built from the cards a player owns.
// Nothing here touches the DOM.
import {DECK_SIZE,recommend} from './deck.js?v=dev';
export const COLLECTION_KEY='marvelsnap-guide:v1:collection';

export function readCollection(raw,cards){
  let input;try{input=JSON.parse(raw);}catch{input=null;}
  const known=new Set(cards.map(c=>c.id));
  return new Set((Array.isArray(input?.cards)?input.cards:[]).filter(id=>known.has(id)));
}
// The series file writes 'series n' into each card's acquisition list.
export const seriesOf=card=>/^시리즈 ([1-5])$/.exec(card.acquisition[0]??'')?.[1]??'';
export const writeCollection=owned=>JSON.stringify({cards:[...owned].sort()});

// A deck with an unknown or repeated card is a data mistake, not a longer gap.
export function parseDeckLists(data,cards){
  const known=new Set(cards.map(c=>c.id)),sources=new Map((data?.sources??[]).map(s=>[s.id,s])),seen=new Set();
  return (data?.decks??[]).map(d=>{
    const ids=Array.isArray(d.cards)?d.cards:[];
    if(!d.id||seen.has(d.id)||!d.name||!sources.has(d.source)||new Set(ids).size!==DECK_SIZE||ids.length!==DECK_SIZE||!ids.every(id=>known.has(id)))throw Error('덱 자료 오류: '+(d.id||d.name));
    seen.add(d.id);
    return {id:d.id,name:d.name,summary:typeof d.summary==='string'?d.summary:'',cards:ids,source:sources.get(d.source)};
  });
}
export function deckGaps(decks,owned){
  return decks.map((deck,order)=>({deck,order,missing:deck.cards.filter(id=>!owned.has(id))}))
    .sort((a,b)=>a.missing.length-b.missing.length||a.order-b.order);
}
// Every registered deck, newest first, before any card is picked.
export function deckShelves(decks){
  const latest=list=>[...list].sort((a,b)=>b.source.date.localeCompare(a.source.date));
  const starter=decks.filter(d=>d.source.shelf==='starter'),rsl=decks.filter(d=>d.source.id.startsWith('rsl-')),rest=decks.filter(d=>!starter.includes(d)&&!rsl.includes(d));
  return [{key:'starter',title:'4·5풀 카드 없는 덱',decks:latest(starter)},{key:'rsl',title:'루트레코드 소개 덱',decks:latest(rsl)},{key:'dc',title:'디시 덱 글',decks:latest(rest)}].filter(s=>s.decks.length);
}
// Cards that finish a deck on their own, the ones finishing most decks first.
export function nextCards(gaps,limit=5){
  const found=new Map();
  for(const {deck,missing} of gaps)if(missing.length===1){
    if(!found.has(missing[0]))found.set(missing[0],[]);
    found.get(missing[0]).push(deck);
  }
  return [...found].map(([id,decks])=>({id,decks})).sort((a,b)=>b.decks.length-a.decks.length).slice(0,limit);
}
// Owned cards linked to the rest of the deck. It is a synergy hint, not a win rate.
export function standIns(deck,owned,cards,links,limit=3){
  const have=deck.cards.filter(id=>owned.has(id)),inDeck=new Set(deck.cards);
  return recommend(have,cards,links,cards.length).filter(r=>owned.has(r.card.id)&&!inDeck.has(r.card.id)).slice(0,limit).map(r=>r.card);
}
