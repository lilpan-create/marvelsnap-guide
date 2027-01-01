import {record,reply} from '../../lib/deck-admin-store.js';
import {LIVE_HOST} from '../../js/deck-admin-model.js';
export async function onRequestGet({request,env}){
  if(new URL(request.url).hostname!==LIVE_HOST )return reply({error:'unavailable'},503);
  if(!env.DECKS)return reply({records:[]});
  try{
    const {results}=await env.DECKS.prepare('SELECT * FROM deck_live WHERE published=1 ORDER BY updated_at,id').all();
    return reply({records:results.map(record)});
  }catch{return reply({error:'unavailable'},503);}
}
