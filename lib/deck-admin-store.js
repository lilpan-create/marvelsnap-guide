import {LIVE_HOST,DeckError,signature,baseToken,validateDeck,matches} from '../js/deck-admin-model.js';
export const reply=(body,status=200)=>Response.json(body,{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer'}});
export const record=r=>({id:r.id,revision:r.revision,baseToken:r.base_token,published:r.published===1,deck:JSON.parse(r.payload),updatedAt:r.updated_at});
const hash=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
export async function access(request,env){
  if(new URL(request.url).hostname!==LIVE_HOST||env.DECK_ADMIN_WRITE_ENABLED!=='true'||!env.DECKS||!env.DECK_ADMIN_KEY||!/^[A-Za-z0-9_-]{32,128}$/.test(env.DECK_ADMIN_KEY))throw new DeckError('덱 관리 서버가 아직 설정되지 않았습니다.',503);
  const given=/^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get('Authorization')??'')?.[1];
  if(!given)throw new DeckError('운영자 열쇠가 필요합니다.',401);
  const [a,b]=await Promise.all([hash(given),hash(env.DECK_ADMIN_KEY)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  if(diff)throw new DeckError('운영자 열쇠가 맞지 않습니다.',401);
}
export const rows=async db=>(await db.prepare('SELECT * FROM deck_live ORDER BY updated_at DESC,id').all()).results.map(record);
export async function baseData(env,request){
  const get=async name=>{const r=await env.ASSETS.fetch(new URL('/data/'+name+'.json',request.url));if(!r.ok)throw Error('base unavailable');return r.json();};
  const [catalog,base]=await Promise.all([get('cards'),get('deck-lists')]);
  if(!Array.isArray(catalog.cards)||!Array.isArray(base.decks)||!Array.isArray(base.sources)||!Array.isArray(base.archetypes))throw Error('base invalid');
  return {cards:catalog.cards,base};
}
export async function saveDeck(db,input,base,cards,makeId=()=> 'live-'+crypto.randomUUID()){
  if(!input||!['save','restore'].includes(input.action))throw new DeckError('등록 방법을 확인해 주세요.');
  const {id,expectedRevision}=input;
  if(typeof id!=='string'||(id&&!/^[a-zA-Z0-9_-]{1,100}$/.test(id))||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new DeckError('수정 버전을 확인해 주세요.');
  const all=await rows(db),existing=all.find(r=>r.id===id),original=base.decks.find(d=>d.id===id);
  if(id&&!existing&&!original)throw new DeckError('등록된 덱을 찾을 수 없습니다.',404);
  if((existing?.revision??0)!==expectedRevision)throw new DeckError('다른 변경 사항이 반영되었습니다. 최신 자료를 다시 열어 주세요.',409);
  let raw=input.deck;
  if(input.action==='restore'){
    if(!existing||!Number.isSafeInteger(input.revision))throw new DeckError('복원할 이력을 선택해 주세요.');
    const old=await db.prepare('SELECT * FROM deck_live_history WHERE id=? AND revision=?').bind(id,input.revision).first();
    if(!old)throw new DeckError('복원할 이력이 없습니다.',404);
    raw=JSON.parse(old.payload);
  }
  const deck=validateDeck(raw,cards,base.archetypes,{ownAuthor:existing?.deck.source?.self===true?existing.deck.source.author:'lilpan'}),sig=signature(deck.cards);
  const token=original?baseToken(original,base.sources.find(s=>s.id===original.source)):'';
  if(original&&input.expectedBaseToken!==token)throw new DeckError('GitHub 기준 덱이 변경되었습니다. 목록을 다시 열어 주세요.',409);
  if(existing&&existing.baseToken!==token)throw new DeckError('GitHub 기준 덱이 변경되었습니다. 자동 덮어쓰기를 중단했습니다.',409);
  if(original&&(signature(original.cards)!==sig||!deck.published))throw new DeckError('기존 GitHub 덱의 카드 구성과 공개 상태는 변경할 수 없습니다. 신규 덱 등록 또는 일반 PR을 이용해 주세요.');
  // Static sources remain canonical, including author, shelf and tier.
  if(original){const s=base.sources.find(s=>s.id===original.source);if(!s)throw Error('missing source');deck.source={author:s.author,date:s.date,url:s.url??''};}
  const candidates=[...base.decks,...all.filter(r=>!base.decks.some(d=>d.id===r.id)||signature(base.decks.find(d=>d.id===r.id).cards)!==signature(r.deck.cards)).map(r=>({id:r.id,name:r.deck.name,cards:r.deck.cards}))];
  const near=matches(deck.cards,candidates,id),same=near.find(x=>x.same===12);
  if(same)throw new DeckError('이미 등록된 덱입니다: '+same.name,409);
  if(near.length&&(!id||(!original&&signature(existing.deck.cards)!==sig))&&input.ackNear!==true)throw new DeckError('11장 일치 덱: '+near.map(x=>x.name).join(', ')+'. 대체 카드 또는 별도 덱인지 확인해 주세요.',409);
  const finalId=id||makeId(),revision=expectedRevision+1,now=new Date().toISOString(),payload=JSON.stringify(deck);
  try{
    if(existing){
      const result=await db.prepare('UPDATE deck_live SET signature=?,base_token=?,revision=?,published=?,payload=?,updated_at=? WHERE id=? AND revision=? RETURNING id').bind(sig,token,revision,+deck.published,payload,now,finalId,expectedRevision).first();
      if(!result)throw new DeckError('다른 변경 사항이 반영되었습니다. 최신 자료를 다시 열어 주세요.',409);
    }else await db.prepare('INSERT INTO deck_live(id,signature,base_token,revision,published,payload,updated_at) VALUES(?,?,?,?,?,?,?)').bind(finalId,sig,token,revision,+deck.published,payload,now).run();
  }catch(err){if(err instanceof DeckError)throw err;if(/UNIQUE|constraint failed/i.test(String(err?.message)))throw new DeckError('동일 덱 또는 새 수정이 이미 등록되었습니다. 목록을 새로고침해 주세요.',409);throw err;}
  return {id:finalId,revision,deck,published:deck.published,baseToken:token,updatedAt:now};
}
export const errors=err=>err instanceof DeckError?reply({error:err.message,code:err.status===401?'UNAUTHORIZED':err.status===503?'NOT_CONFIGURED':'REQUEST_REJECTED'},err.status):reply({error:'저장 또는 조회에 실패했습니다. 등록 결과를 새로고침으로 확인해 주세요.',code:'DATABASE_UNAVAILABLE'},503);
