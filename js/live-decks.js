import {previewControl} from './card-preview.js?v=dev';
import {LIVE_HOST,mergeLiveDecks} from './deck-admin-model.js?v=dev';
let pending;
export async function currentDeckLists(base,cards){
  if(typeof location==='undefined'||location.hostname!==LIVE_HOST)return base;
  try{
    pending??=fetch('/api/live-decks',{cache:'no-store',signal:AbortSignal.timeout(2500)}).then(async r=>{
      if(!r.ok)throw Error();const result=await r.json();if(!Array.isArray(result.records))throw Error();return result.records;
    });
    return mergeLiveDecks(base,await pending,cards);
  }catch{
    if(typeof document!=='undefined'&&!document.getElementById('live-deck-fallback')){const p=document.createElement('p');p.id='live-deck-fallback';p.setAttribute('role','status');p.textContent='최신 운영자 덱을 불러오지 못해 기존 목록을 표시합니다.';document.querySelector('main')?.prepend(p);}
    return base;
  } // no outage can remove the static catalog
}
export function liveDetails(deck,cards,cls){
  const d=deck.liveDetails;if(!d)return [];
  const name=new Map(cards.map(c=>[c.id,c.nameKo||c.nameEn])),make=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el;};
  const parts=[];
  const line=(title,body)=>{const p=make('p','');p.className=cls;p.append(make('strong',title+' '),body);parts.push(p);};
  const pair=(title,a,separator,b,reason)=>{const p=make('p','');p.className=cls;const left=make('span',name.get(a)),right=make('span',name.get(b));p.append(make('strong',title+' '),left,previewControl(a,name.get(a),{anchor:left}),separator,right,previewControl(b,name.get(b),{anchor:right}));if(reason)p.append(' : '+reason);parts.push(p);};
  for(const x of d.synergies??[])pair('시너지',x.a,' + ',x.b,x.reason);
  for(const x of d.replacements??[])pair('대체 카드',x.out,' → ',x.in,x.reason);
  if(d.steps?.length){const p=make('p','운영법');p.className=cls;const ol=document.createElement('ol');ol.className=cls;for(const s of d.steps)ol.append(make('li',s));parts.push(p,ol);}
  if(d.caution)line('주의사항',d.caution);
  return parts;
}
