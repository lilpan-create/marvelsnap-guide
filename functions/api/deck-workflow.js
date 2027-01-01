import {reply} from '../../lib/deck-admin-store.js';
import {DeckError} from '../../js/deck-admin-model.js';
import {enabled,principal,snapshot,command,workflowError} from '../../lib/deck-workflow-store.js';
const off=()=>reply({error:'덱 승인 시스템이 아직 활성화되지 않았습니다.',code:'WORKFLOW_DISABLED'},503);
export async function onRequestGet({request,env}){
 if(!enabled(env))return off();
 try{return reply(await snapshot(env,await principal(request,env)));}catch(e){return workflowError(e);}
}
export async function onRequestPost({request,env}){
 if(!enabled(env))return off();
 try{
  const p=await principal(request,env);
  if(request.headers.get('Origin')!==new URL(request.url).origin)throw new DeckError('같은 사이트에서만 등록할 수 있습니다.',403);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')??''))throw new DeckError('등록 자료 형식을 확인해 주세요.');
  const reader=request.body?.getReader();if(!reader)throw new DeckError('등록 자료를 입력해 주세요.');
  const chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>50000){await reader.cancel();throw new DeckError('등록 자료가 너무 큽니다.',413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new DeckError('등록 자료 형식을 확인해 주세요.');}
  return reply(await command(request,env,p,input));
 }catch(e){return workflowError(e);}
}
