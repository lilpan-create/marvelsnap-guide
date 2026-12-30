// Deck rules shared by the page and its tests. Nothing here touches the DOM.
export const DECK_SIZE=12;
export const DECK_LIMIT=30;
export const nameOf=card=>card.nameKo||card.nameEn;

// Keeps known cards only, once each, up to a full deck.
export function cleanDeck(ids,cards){
  const known=new Map(cards.map(c=>[c.id.toLowerCase(),c.id])),seen=new Set();
  for(const raw of Array.isArray(ids)?ids:[]){
    const id=typeof raw==='string'?known.get(raw.toLowerCase()):undefined;
    if(id&&seen.size<DECK_SIZE)seen.add(id);
  }
  return [...seen];
}
export function sortDeck(ids,cards){
  const byId=new Map(cards.map(c=>[c.id,c]));
  return ids.map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>(a.cost??99)-(b.cost??99)||nameOf(a).localeCompare(nameOf(b),'ko'));
}
export function deckStats(deck){
  const costs=deck.map(c=>c.cost).filter(v=>v!==null),curve=Array(7).fill(0),words=new Map();
  for(const v of costs)curve[Math.min(v,6)]++;
  for(const c of deck)for(const w of [...c.keywords,...c.abilities])words.set(w,(words.get(w)??0)+1);
  return {
    count:deck.length,average:costs.length?costs.reduce((a,b)=>a+b,0)/costs.length:null,curve,
    skills:deck.filter(c=>c.type==='skill').length,
    words:[...words].filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko')).slice(0,6)
  };
}

// The catalog writes synergies as "reason: name, name". Links work both ways:
// a card that names a deck card is as useful as one the deck card names.
export function synergyLinks(cards){
  const byName=new Map(cards.map(c=>[nameOf(c),c.id])),links=new Map(cards.map(c=>[c.id,new Map()]));
  for(const card of cards)for(const line of card.synergies.split('\n')){
    const at=line.indexOf(': ');if(at<0)continue;
    for(const name of line.slice(at+2).split(', ')){
      const other=byName.get(name.trim());if(!other||other===card.id)continue;
      links.get(card.id).set(other,line.slice(0,at));
      if(!links.get(other).has(card.id))links.get(other).set(card.id,'');
    }
  }
  return links;
}
export function recommend(ids,cards,links,limit=6){
  const inDeck=new Set(ids),found=new Map();
  for(const id of ids)for(const [other,reason] of links.get(id)??[]){
    if(inDeck.has(other))continue;
    const row=found.get(other)??{with:[],reason:''};
    row.with.push(id);row.reason||=reason;found.set(other,row);
  }
  const byId=new Map(cards.map(c=>[c.id,c]));
  return [...found].map(([id,row])=>({card:byId.get(id),...row}))
    .sort((a,b)=>b.with.length-a.with.length||(a.card.cost??99)-(b.card.cost??99)||nameOf(a.card).localeCompare(nameOf(b.card),'ko')).slice(0,limit);
}

// Share links keep the deck in the fragment, so it never reaches a server.
export const deckHash=ids=>ids.length?'#deck='+ids.join('.'):'';
export function readDeckHash(hash,cards){
  const found=/^#deck=([\w.-]+)$/.exec(hash??'');
  return found?cleanDeck(found[1].split('.'),cards):null;
}

// Game deck codes: base64 of comma separated short names. A short name is the
// card id without lowercase vowels and y, followed by its length in hex. The
// rule matches the operator's table taken from in-game codes (DC post 665242).
export const shortName=id=>id.replace(/[aeiouy]/g,'')+id.length.toString(16).toUpperCase();
export function deckCode(ids){
  if(ids.length!==DECK_SIZE)throw Error('덱 코드는 12장을 모두 채워야 만들 수 있습니다.');
  return btoa(ids.map(shortName).join(','));
}
// Untapped reads the longer form, a JSON list of card ids.
export function longDeckCode(ids,name=''){
  if(ids.length!==DECK_SIZE)throw Error('덱 코드는 12장을 모두 채워야 만들 수 있습니다.');
  const text=JSON.stringify({Name:cleanName(name)||'Deck',Cards:ids.map(CardDefId=>({CardDefId}))});
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}
// People paste a bare code, the game's export, a share link or a whole post.
export function parseDeckCode(value,cards){
  const text=String(value??'').slice(0,20000).replaceAll('\\n','\n'),link=/#deck=[\w.-]+/.exec(text),shared=link&&readDeckHash(link[0],cards);
  if(shared?.length)return {ids:shared,missing:Math.max(0,link[0].slice(6).split('.').length-shared.length)};
  const lines=text.split('\n').map(v=>v.trim()).filter(v=>v&&!v.startsWith('#')).join('');
  let first;
  for(const code of [lines,...text.match(/[A-Za-z0-9+/]{16,}={0,2}/g)??[]])try{return readCode(code,cards);}catch(err){first??=err;}
  throw first;
}
function readCode(code,cards){
  const fail=()=>Error('덱 코드를 읽지 못했습니다. 게임에서 복사한 내용을 그대로 붙여넣어 주세요.');
  if(!code||code.length>5000)throw fail();
  let raw;try{raw=atob(code);}catch{throw fail();}
  let names;
  if(raw.trimStart().startsWith('{')){
    try{names=JSON.parse(raw).Cards.map(c=>c.CardDefId);}catch{throw fail();}
  }else{
    const byShort=new Map(cards.map(c=>[shortName(c.id),c.id]));
    names=raw.split(',').map(v=>byShort.get(v.trim())??'');
  }
  const ids=cleanDeck(names,cards);
  if(!ids.length)throw fail();
  return {ids,missing:Math.max(0,names.length-ids.length)};
}

export const DECK_KEY='marvelsnap-guide:v1:decks';
export function readDecks(raw,cards){
  let input;try{input=JSON.parse(raw);}catch{input=null;}
  const saved=Array.isArray(input?.decks)?input.decks:[];
  return {
    draft:cleanDeck(input?.draft,cards),
    decks:saved.slice(0,DECK_LIMIT).map(d=>({name:cleanName(d?.name),cards:cleanDeck(d?.cards,cards)})).filter(d=>d.cards.length)
  };
}
export const cleanName=value=>(typeof value==='string'?value:'').replace(/\s+/g,' ').trim().slice(0,30);
