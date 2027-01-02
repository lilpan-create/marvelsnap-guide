import {previewControl} from './card-preview.js?v=dev';
// Observed card swaps, matched to the existing deck by its exact twelve cards.
import {deckKey} from './deck-guide.js?v=dev';
import {nameOf} from './deck.js?v=dev';
const isGalleryUrl=value=>{
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&url.hostname==='gall.dcinside.com'&&url.pathname==='/mgallery/board/view/'&&url.searchParams.get('id')==='marvelsnap'&&/^\d+$/.test(url.searchParams.get('no')??'');
  }catch{return false;}
};
export function parseReplacements(data,cards){
  const map=new Map(),known=new Set(cards.map(c=>c.id));
  if(data?.schemaVersion!==1||!Array.isArray(data.replacements))return map;
  const uniqueKnown=ids=>Array.isArray(ids)&&new Set(ids).size===ids.length&&ids.every(id=>known.has(id));
  for(const item of data.replacements){
    if(!item)continue;
    const {cards:base,out,in:added,source}=item;
    if(!uniqueKnown(base)||base.length!==12||!uniqueKnown(out)||!uniqueKnown(added)||out.length<1||out.length>2||out.length!==added.length||!out.every(id=>base.includes(id))||!added.every(id=>!base.includes(id))||!isGalleryUrl(source?.url))continue;
    const key=deckKey(base),notes=map.get(key)??[],same=other=>deckKey(other.out)===deckKey(out)&&deckKey(other.in)===deckKey(added);
    if(!notes.some(same))map.set(key,[...notes,item]);
  }
  return map;
}
export function replacementLines(name,notes,cards,cls){
  if(!notes?.length)return [];
  const names=new Map(cards.map(c=>[c.id,nameOf(c)]));
  const appendCards=(node,ids)=>ids.forEach((id,i)=>{if(i)node.append(' · ');const name=document.createElement('span');name.textContent=names.get(id);node.append(name,previewControl(id,names.get(id),{anchor:name}));});
  return notes.map(item=>{
    const p=document.createElement('p'),a=document.createElement('a'),head=document.createElement('strong');
    p.className=cls+' deck-swap';head.textContent='대체 카드'+(item.out.length>1?' (2장 함께)':'')+': ';
    p.append(head);appendCards(p,item.out);p.append(' → ');appendCards(p,item.in);p.append(' ');
    a.textContent='원문 ↗';a.href=item.source.url;a.target='_blank';a.rel='noopener noreferrer';
    a.setAttribute('aria-label',name+' 대체 카드 원문, 새 창');
    p.append(a);
    return p;
  });
}
