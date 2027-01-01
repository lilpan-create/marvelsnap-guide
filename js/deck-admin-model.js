// Deck-only data contract. Shared by the operator, public overlay and the API.
export const LIVE_HOST='snapguide-kr.pages.dev';
export const signature=cards=>[...cards].sort().join(',');
export const baseToken=(d,source)=>JSON.stringify([d.id,d.name,d.archetype,d.summary??'',d.cards,d.tier??null,source??null]);
export const shortName=id=>id.replace(/[aeiouy]/g,'')+id.length.toString(16).toUpperCase();
export const encodeDeck=ids=>btoa(ids.map(shortName).join(','));
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const ID=/^[a-zA-Z0-9_-]{1,100}$/;
export class DeckError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const fail=(m,status)=>{throw new DeckError(m,status);};
const text=(v,label,max,required=false)=>{
  if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))fail(label+' 형식을 확인해 주세요.');
  const s=v.trim();if(required&&!s)fail(label+'을(를) 입력해 주세요.');return s;
};
const date=v=>{if(typeof v!=='string'||!DAY.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail('출처 날짜를 확인해 주세요.');return v;};
const url=v=>{
  if(v==='')return '';const s=text(v,'원문 주소',1000);try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw Error();return u.href;}catch{fail('원문 주소는 HTTPS 링크로 입력해 주세요.');}
};
const list=(v,label,max)=>{if(!Array.isArray(v)||v.length>max)fail(label+' 항목 수를 확인해 주세요.');return v;};
export function decodeDeck(value,cards){
  const input=text(value,'덱 코드',20000,true);
  // A bare code, or one code on its own line in a game export. Never silently pick one of multiple codes.
  const candidates=/^[A-Za-z0-9+/]+={0,2}$/.test(input)?[input]:input.split(/\r?\n/).map(x=>x.trim()).filter(x=>/^[A-Za-z0-9+/]{40,}={0,2}$/.test(x));
  if(candidates.length!==1||candidates[0].length>5000)fail('덱 코드 하나를 게임에서 복사해 붙여넣어 주세요.');
  let raw;try{raw=atob(candidates[0]);}catch{fail('올바른 덱 코드를 입력해 주세요.');}
  let ids;
  const byId=new Map(cards.map(c=>[c.id.toLowerCase(),c.id])),byShort=new Map();
  for(const c of cards){const s=shortName(c.id);byShort.set(s,byShort.has(s)?null:c.id);}
  if(raw.trimStart().startsWith('{')){
    try{const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));if(!Array.isArray(v.Cards))throw Error();ids=v.Cards.map(c=>typeof c?.CardDefId==='string'?byId.get(c.CardDefId.toLowerCase()):null);}catch{fail('올바른 덱 코드를 입력해 주세요.');}
  }else ids=raw.split(',').map(s=>byShort.get(s.trim()));
  if(ids.some(x=>!x))fail('신규카드/코드 길이 문제로 온전히 불러오지 못했습니다.');
  if(ids.length!==12||new Set(ids).size!==12)fail('덱은 서로 다른 카드 12장으로 구성되어야 합니다.');
  // The existing copy function uses short codes; reject ambiguous encodings rather than corrupt a deck.
  if(ids.some(id=>byShort.get(shortName(id))!==id))fail('해당 카드의 덱 코드가 중복되어 확인이 필요합니다.');
  return ids;
}
export function validateDeck(input,cards,archetypes,{ownAuthor='lilpan'}={}){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('덱 자료 형식을 확인해 주세요.');
  const ids=decodeDeck(input.code,cards),set=new Set(ids),known=new Set(cards.map(c=>c.id));
  const name=text(input.name,'덱 이름',60,true),archetype=text(input.archetype,'아키타입',80,true);
  if(!archetypes.includes(archetype))fail('등록된 아키타입을 선택해 주세요.');
  const summary=text(input.summary??'','덱 설명',500);
  const synergies=list(input.synergies??[],'시너지',12).map(x=>{
    if(!x||!set.has(x.a)||!set.has(x.b)||x.a===x.b)fail('시너지 카드 두 장은 서로 다른 덱 구성 카드여야 합니다.');
    return {a:x.a,b:x.b,reason:text(x.reason,'시너지 설명',400,true)};
  });
  const pairs=synergies.map(x=>signature([x.a,x.b]));if(new Set(pairs).size!==pairs.length)fail('같은 시너지 조합이 중복되었습니다.');
  const replacements=list(input.replacements??[],'대체 카드',12).map(x=>{
    if(!x||!set.has(x.out)||!known.has(x.in)||set.has(x.in))fail('대체 카드는 덱의 카드와 덱에 없는 등록 카드여야 합니다.');
    return {out:x.out,in:x.in,reason:text(x.reason??'','대체 설명',400)};
  });
  if(new Set(replacements.map(x=>x.out+':'+x.in)).size!==replacements.length)fail('같은 대체 카드가 중복되었습니다.');
  const steps=list(input.steps??[],'운영법',12).map(x=>text(x,'운영법',500,true));
  const caution=text(input.caution??'','주의사항',500);
  const source=input.source??{};
  const author=text(source.author??'','작성자',100,true),sourceDate=date(source.date),sourceUrl=url(source.url??'');
  if(author!==ownAuthor&&!sourceUrl)fail('다른 작성자의 덱은 원문 주소를 입력해 주세요.');
  if(typeof input.published!=='boolean')fail('공개 상태를 선택해 주세요.');
  return {name,archetype,summary,cards:ids,code:encodeDeck(ids),synergies,replacements,steps,caution,source:{author,date:sourceDate,url:sourceUrl,...(!sourceUrl&&author!=='lilpan'?{self:true}:{})},published:input.published};
}
export const overlap=(a,b)=>a.filter(id=>b.includes(id)).length;
export function matches(cards,all,self){
  return all.filter(d=>d.id!==self&&Array.isArray(d.cards)).map(d=>({id:d.id,name:d.name,same:overlap(cards,d.cards)})).filter(d=>d.same>=11).sort((a,b)=>b.same-a.same);
}
// Reject stale overlays and conflicting registrations when the next static deployment changes the base.
// Original sources/tier/shelf are retained unchanged; existing static compositions cannot be replaced.
export function mergeLiveDecks(base,records,cards){
  const known=new Set(cards.map(c=>c.id)),sources=new Map(base.sources.map(s=>[s.id,s])),rows=new Map(base.decks.map(d=>[d.id,d])),used=new Set(base.decks.map(d=>signature(d.cards))),ids=new Set(rows.keys());
  const addedSources=[],all=[...base.decks],positions=new Map(all.map((d,i)=>[d.id,i]));
  for(const record of Array.isArray(records)?records:[]){
    try{
      const d=record.deck;if(!record||!ID.test(record.id)||record.published!==true||!d||!Array.isArray(d.cards)||d.cards.length!==12||new Set(d.cards).size!==12||!d.cards.every(c=>known.has(c)))continue;
      // Revalidate the public payload: no untrusted link or malformed array reaches a renderer.
      const clean=validateDeck({...d,published:true},cards,base.archetypes,{ownAuthor:d.source?.self===true?d.source.author:'lilpan'});
      if(signature(clean.cards)!==signature(d.cards))continue;
      const original=rows.get(record.id);
      if(original){
        if(record.baseToken!==baseToken(original,sources.get(original.source))||signature(original.cards)!==signature(clean.cards))continue;
        all[positions.get(record.id)]={...original,name:clean.name,archetype:clean.archetype,summary:clean.summary,liveDetails:clean}; // source, tier, cards preserved
      }else{
        if(record.baseToken||!record.id.startsWith('live-')||ids.has(record.id)||used.has(signature(clean.cards)))continue;
        const sourceId='source-'+record.id;if(sources.has(sourceId))continue;
        const source={id:sourceId,title:'운영자 등록 덱',...clean.source};sources.set(sourceId,source);addedSources.push(source);
        all.push({id:record.id,name:clean.name,archetype:clean.archetype,summary:clean.summary,cards:clean.cards,source:sourceId,liveDetails:clean});ids.add(record.id);used.add(signature(clean.cards));
      }
    }catch{ /* malformed data never replaces an existing deck */ }
  }
  return {...base,sources:[...base.sources,...addedSources],decks:all};
}
