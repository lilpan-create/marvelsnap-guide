// How a deck is played, matched to it by its exact twelve cards.
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
export const deckKey=ids=>[...ids].sort().join();
export function parseGuides(data){
  const map=new Map();
  for(const g of data?.operations??[]){
    if(!Array.isArray(g.cards)||!g.steps?.length||!g.source?.url?.startsWith('https://'))continue;
    map.set(deckKey(g.cards),g);
  }
  return map;
}
// Card effects change with patches, so an older write-up says so.
export function isOldGuide(date,now=new Date()){return now-new Date(date+'T00:00:00+09:00')>90*864e5;}
export function guideBox(name,guide){
  const box=el('details','deck-guide'),sum=el('summary','','운영법'),steps=el('ol'),from=el('p','deck-guide-from'),a=el('a','','원문 ↗');
  sum.setAttribute('aria-label',name+' 운영법');steps.append(...guide.steps.map(s=>el('li','',s)));box.append(sum,steps);
  if(guide.caution){const p=el('p','deck-guide-caution');p.append(el('strong','','주의 '),guide.caution);box.append(p);}
  a.href=guide.source.url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',name+' 운영법 원문, 새 창');
  from.append(guide.source.author+' · '+guide.source.date.replaceAll('-','.')+(isOldGuide(guide.source.date)?' 글이라 지금 카드 효과와 다를 수 있습니다. ':' '),a);
  box.append(from);return box;
}
