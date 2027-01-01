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
    return {id:d.id,name:d.name,summary:typeof d.summary==='string'?d.summary:'',archetype:d.archetype??'',tier:d.tier??null,cards:ids,source:sources.get(d.source),...(d.liveDetails?{liveDetails:d.liveDetails}:{})};
  });
}
export function deckGaps(decks,owned){
  return decks.map((deck,order)=>({deck,order,missing:deck.cards.filter(id=>!owned.has(id))}))
    .sort((a,b)=>a.missing.length-b.missing.length||a.order-b.order);
}
// Every registered deck by what it does, before any card is picked. Decks in
// the current tier list lead their group; the rest follow, newest first.
export const latestWeek=decks=>decks.reduce((week,d)=>d.tier?.week>week?d.tier.week:week,'');
export function tierDecks(decks){
  const week=latestWeek(decks),now=decks.filter(d=>week&&d.tier?.week===week);
  return {week,tiers:[...new Set(now.map(d=>d.tier.rank))].sort((a,b)=>a-b).map(rank=>({rank,decks:now.filter(d=>d.tier.rank===rank)}))};
}
// Past weeks keep only a name, a rank and twelve cards. A deck registered with
// the same cards lends its archetype and description.
export function weekTiers(entry,decks=[]){
  const key=list=>[...list].sort().join(),known=new Map(decks.map(d=>[key(d.cards),d]));
  const rows=entry.decks.map(d=>{const same=known.get(key(d.cards));return {name:d.name,rank:d.rank,cards:d.cards,archetype:same?.archetype??'',summary:same?.summary??''};});
  return [...new Set(rows.map(d=>d.rank))].sort((a,b)=>(a||9)-(b||9)).map(rank=>({rank,decks:rows.filter(d=>d.rank===rank)}));
}
// Tier decks nobody registered yet, for the finder and the search. The same
// twelve cards count once, under the newest week that listed them.
export const WEEK_KIND='주차별 티어 덱';
export function weekDecks(file,decks,cards){
  const key=list=>[...list].sort().join(),seen=new Set(decks.map(d=>key(d.cards))),known=new Set(cards.map(c=>c.id)),found=[];
  for(const {week,url,decks:list} of [...(file?.weeks??[])].sort((a,b)=>b.week.localeCompare(a.week)))list.forEach((d,i)=>{
    const k=key(d.cards);if(seen.has(k)||new Set(d.cards).size!==DECK_SIZE||!d.cards.every(id=>known.has(id)))return;seen.add(k);
    const title=Number(week.slice(5,7))+'월 '+Number(week.slice(8))+'일 티어표 '+(d.rank?d.rank+'티어':'주목할 덱');
    found.push({id:'tier-'+week+'-'+(i+1),name:d.name,summary:'',archetype:WEEK_KIND,tier:null,cards:d.cards,source:{id:'tier-'+week,title,author:'lilpan',date:week,url,shelf:'week'}});
  });
  return found;
}
// The weekly decks again, one group per week, newest first.
export function weekShelves(decks){
  const weeks=[...new Set(decks.map(d=>d.source.date))].sort().reverse();
  return weeks.map(week=>({key:'week-'+week,title:Number(week.slice(5,7))+'월 '+Number(week.slice(8))+'일 티어표',decks:decks.filter(d=>d.source.date===week)}));
}
export function deckShelves(decks,archetypes=[]){
  const week=latestWeek(decks),rank=d=>d.tier?.week===week?d.tier.rank:9;
  const latest=list=>[...list].sort((a,b)=>rank(a)-rank(b)||b.source.date.localeCompare(a.source.date));
  const kinds=[...new Set([...archetypes,...decks.map(d=>d.archetype)])].filter(Boolean);
  return kinds.map(kind=>({key:kind,title:kind,decks:latest(decks.filter(d=>d.archetype===kind))})).filter(s=>s.decks.length);
}
// Every typed word must fit the deck's name, archetype, description or one of its cards.
export function searchDecks(decks,query,cards){
  const plain=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const words=String(query??'').split(/\s+/).map(plain).filter(Boolean);if(!words.length)return decks;
  const names=new Map(cards.map(c=>[c.id,[c.nameKo,c.nameEn,...(c.aliases??[])].map(plain)]));
  const every=(list,test)=>words.every(w=>list.some(t=>test(t,w)));
  // A deck called 서퍼 comes before one that merely holds a card with 서퍼 in its name.
  const rank=d=>{
    const title=[d.name,d.archetype].map(plain),held=d.cards.flatMap(id=>names.get(id)??[]);
    return every(title,(t,w)=>t.includes(w))?0:every([...title,...held],(t,w)=>t===w||title.includes(t)&&t.includes(w))?1:every([...title,...held,plain(d.summary)],(t,w)=>t.includes(w))?2:3;
  };
  return decks.map(d=>[rank(d),d]).filter(([r])=>r<3).sort((a,b)=>a[0]-b[0]).map(([,d])=>d);
}
export const starterDecks=decks=>decks.filter(d=>d.source.shelf==='starter');
// Decks for a small collection, grouped by the series most of their cards come from.
export const lowDecks=(decks,series)=>decks.filter(d=>d.source.shelf==='low'+series);
export const championDecks=decks=>decks.filter(d=>d.source.shelf==='champion').sort((a,b)=>b.source.date.localeCompare(a.source.date));
export const rootrecordDecks=decks=>decks.filter(d=>d.source.id.startsWith('rsl-')).sort((a,b)=>b.source.date.localeCompare(a.source.date));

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
