import {access,rows,baseData,saveDeck,record,reply,errors} from '../../lib/deck-admin-store.js';
import {DeckError} from '../../js/deck-admin-model.js';
export async function onRequestGet({request,env}){
  try{
    await access(request,env);const id=new URL(request.url).searchParams.get('history');
    if(id!==null){
      if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw new DeckError('덱 ID를 확인해 주세요.');
      const r=await env.DECKS.prepare('SELECT * FROM deck_live_history WHERE id=? ORDER BY revision DESC LIMIT 100').bind(id).all();
      return reply({history:r.results.map(record)});
    }
    return reply({records:await rows(env.DECKS)});
  }catch(err){return errors(err);}
}
export async function onRequestPost({request,env}){
  try{
    await access(request,env);
    if(request.headers.get('Origin')!==new URL(request.url).origin)throw new DeckError('같은 사이트에서만 등록할 수 있습니다.',403);
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')??''))throw new DeckError('등록 자료 형식을 확인해 주세요.');
    // Enforce a byte limit even without a Content-Length header.
    const reader=request.body?.getReader();if(!reader)throw new DeckError('등록 자료를 입력해 주세요.');
    let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>50000){await reader.cancel();throw new DeckError('등록 자료가 너무 큽니다.',413);}chunks.push(value);}
    const bytes=new Uint8Array(size);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
    let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new DeckError('등록 자료 형식을 확인해 주세요.');}
    if(env.DECK_WORKFLOW_ENABLED==='true'&&input?.action==='save'&&!input.id)throw new DeckError('신규 덱은 승인 요청으로 등록해 주세요.',409);
    const {base,cards}=await baseData(env,request);
    return reply({record:await saveDeck(env.DECKS,input,base,cards)});
  }catch(err){return errors(err);}
}
