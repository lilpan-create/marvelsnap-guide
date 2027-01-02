// Read-only comparison. Card IDs, never deck titles or array positions, define equality.
import {DECK_SIZE,cleanDeck,sortDeck,deckStats,synergyLinks} from './deck.js?v=dev';
import {resolvePaste} from './deck-paste.js?v=dev';
const comparisonName=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,120);
export const incomplete='신규카드/코드 길이 문제로 온전히 불러오지 못했습니다.';
export function validComparisonDeck(ids,cards){
  if(!Array.isArray(ids)||ids.length!==DECK_SIZE)throw Error(incomplete);
  const clean=cleanDeck(ids,cards);
  if(clean.length!==DECK_SIZE)throw Error(incomplete);
  return clean;
}
export function pastedComparisonDeck(text,cards){
  const result=resolvePaste(text,cards);
  if(result.missing||result.warning)throw Error(incomplete);
  return validComparisonDeck(result.ids,cards);
}
export function compareDecks(a,b,cards,links=synergyLinks(cards)){
  a=validComparisonDeck(a,cards);b=validComparisonDeck(b,cards);
  const as=new Set(a),bs=new Set(b),sortedA=sortDeck(a,cards),sortedB=sortDeck(b,cards);
  const pairs=ids=>{
    const inDeck=new Set(ids),found=new Map();
    for(const id of ids)for(const [other,reason] of links.get(id)??[]){
      if(!inDeck.has(other)||id===other)continue;
      const pair=[id,other].sort(),key=pair.join('.');
      const row=found.get(key)??{ids:pair,reasons:new Set()};
      if(reason)row.reasons.add(reason);found.set(key,row);
    }
    return found;
  };
  const pa=pairs(a),pb=pairs(b),diff=(x,y)=>[...x].filter(([key])=>!y.has(key)).sort(([l],[r])=>l.localeCompare(r)).map(([,row])=>({ids:row.ids,reasons:[...row.reasons].sort()}));
  const stats=deck=>({...deckStats(deck),unknownCost:deck.filter(c=>c.cost===null).length});
  return {common:sortedA.filter(c=>bs.has(c.id)),aOnly:sortedA.filter(c=>!bs.has(c.id)),bOnly:sortedB.filter(c=>!as.has(c.id)),a:stats(sortedA),b:stats(sortedB),synergyA:diff(pa,pb),synergyB:diff(pb,pa)};
}
export function comparisonHash(a,b){
  const p=new URLSearchParams();
  for(const [key,d] of [['a',a],['b',b]])if(d?.cards?.length===DECK_SIZE){
    p.set(key,d.cards.join('.'));if(d.name)p.set(key+'n',comparisonName(d.name));
    if(d.sourceId)p.set(key+'s',String(d.sourceId).slice(0,150));
  }
  return p.size?'#'+p:'';
}
export function readComparisonHash(hash,cards){
  const p=new URLSearchParams(String(hash??'').replace(/^#/,''));
  return ['a','b'].map(key=>{
    if(!p.has(key))return null;
    try{return {cards:validComparisonDeck(p.get(key).split('.'),cards),name:comparisonName(p.get(key+'n')),sourceId:(p.get(key+'s')??'').slice(0,150)};}
    catch{return {error:incomplete};}
  });
}
export function compareHref(ids,name='',sourceId=''){
  return './deck-compare.html?v=dev'+comparisonHash({cards:ids,name,sourceId});
}
