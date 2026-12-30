// Moving from an old address to the new one. A browser keeps saved data per
// address, so it travels in the link fragment, which no server ever receives.
import {STORAGE_KEY,normalizePreferences,MAX_RECENT} from './preferences.js?v=dev';
import {GUIDE_VIEW_PREFIX} from './guide-views.js?v=dev';
import {DECK_KEY,DECK_LIMIT,readDecks} from './deck.js?v=dev';
import {COLLECTION_KEY,readCollection,writeCollection} from './collection.js?v=dev';
export const NEW_SITE='https://snapguide-kr.pages.dev/';
export const OLD_HOST='lilpan-create.github.io';
export const OLD_PATH='/marvelsnap-guide/';
// snapguide-kr.netlify.app was the main address for part of 2026-12-30.
export const isOldHost=host=>host===OLD_HOST||host==='snapguide-kr.netlify.app';

export function newAddress({pathname,search='',hash=''}){
  return NEW_SITE+(pathname.startsWith(OLD_PATH)?pathname.slice(OLD_PATH.length):pathname.replace(/^\/+/,''))+search+hash;
}
// An old address that stopped updating must still point here, so newer is fine.
export const servesVersion=(here,there)=>/^\d+$/.test(here.trim())&&/^\d+$/.test(there.trim())&&Number(there)>=Number(here);
const parse=raw=>{try{return JSON.parse(raw);}catch{return null;}};
export function collectSaved(storage){
  const opens={};
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key.startsWith(GUIDE_VIEW_PREFIX))opens[key.slice(GUIDE_VIEW_PREFIX.length)]=Number(storage.getItem(key));
  }
  return {v:1,preferences:parse(storage.getItem(STORAGE_KEY)),decks:parse(storage.getItem(DECK_KEY)),collection:parse(storage.getItem(COLLECTION_KEY)),opens};
}
export function encodeSaved(data){
  const bytes=new TextEncoder().encode(JSON.stringify(data));let text='';
  for(const b of bytes)text+=String.fromCharCode(b);
  return btoa(text).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decodeSaved(hash){
  const found=/^#data=([\w-]{1,200000})$/.exec(hash??'');if(!found)return null;
  try{
    const text=atob(found[1].replaceAll('-','+').replaceAll('_','/'));
    const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(text,c=>c.charCodeAt(0))));
    return data?.v===1?data:null;
  }catch{return null;}
}
// Everything goes through the same readers as the pages, so a broken or made-up
// link can add only known cards and well-formed names.
export function readSaved(data,cards){
  const decks=readDecks(JSON.stringify(data?.decks??null),cards),opens=[];
  for(const [id,n] of Object.entries(data?.opens??{}))if(/^[a-z0-9][a-z0-9-]{0,99}$/.test(id)&&Number.isSafeInteger(n)&&n>0)opens.push([id,n]);
  return {preferences:normalizePreferences(data?.preferences),draft:decks.draft,decks:decks.decks,owned:readCollection(JSON.stringify(data?.collection??null),cards),opens:opens.slice(0,500)};
}
export const savedCounts=s=>({bookmarks:s.preferences.bookmarks.length,decks:s.decks.length+(s.draft.length?1:0),cards:s.owned.size,recent:s.preferences.recent.length});
export const hasSaved=s=>Object.values(savedCounts(s)).some(Boolean)||s.opens.length>0;

// Adds to what is already here. Nothing on this side is replaced or removed.
export function mergeSaved(here,there){
  const both=(a,b)=>[...new Set([...a,...b])],same=d=>[...d.cards].sort().join();
  const known=new Set(here.decks.map(same)),decks=[...here.decks];
  for(const d of there.decks)if(!known.has(same(d))&&decks.length<DECK_LIMIT){known.add(same(d));decks.push(d);}
  const opens=new Map(here.opens);for(const [id,n] of there.opens)opens.set(id,Math.max(n,opens.get(id)??0));
  return {
    preferences:{...here.preferences,bookmarks:both(here.preferences.bookmarks,there.preferences.bookmarks),recent:both(here.preferences.recent,there.preferences.recent).slice(0,MAX_RECENT)},
    draft:here.draft.length?here.draft:there.draft,decks,owned:new Set([...here.owned,...there.owned]),opens:[...opens]
  };
}
export function writeSaved(storage,s){
  storage.setItem(STORAGE_KEY,JSON.stringify(s.preferences));
  storage.setItem(DECK_KEY,JSON.stringify({draft:s.draft,decks:s.decks}));
  storage.setItem(COLLECTION_KEY,writeCollection(s.owned));
  for(const [id,n] of s.opens)storage.setItem(GUIDE_VIEW_PREFIX+id,String(n));
}
