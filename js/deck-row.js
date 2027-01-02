import {compareHref} from './deck-compare.js?v=dev';
import {previewControl} from './card-preview.js?v=dev';
import {liveDetails} from './live-decks.js?v=dev';
// One deck as a line that opens to its twelve cards.
import {nameOf,sortDeck,deckCode,deckHash} from './deck.js?v=dev';
import {guideBox} from './deck-guide.js?v=dev';
import {replacementLines} from './deck-replacements.js?v=dev';
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
async function copy(deck,code,note){
  try{await navigator.clipboard.writeText(code);note.textContent='덱 코드를 복사했습니다. 게임의 덱 편집 화면에서 붙여넣으세요.';}
  catch{
    const field=el('textarea','tier-code');field.readOnly=true;field.value=code;field.rows=3;field.setAttribute('aria-label',deck.name+' 덱 코드');
    note.replaceChildren('복사하지 못했습니다. 아래 코드를 길게 눌러 복사하세요.',field);field.select();
  }
}
export function deckRow(deck,cards,open=false,guide=null,replacements=[],{side,mark}={}){
  const li=el('li'),box=el('details','tier-deck'),sum=el('summary'),list=el('ul','tier-cards'),sorted=sortDeck(deck.cards,cards);
  box.open=open;sum.append(el('strong','',deck.name));const label=side??(deck.tier?.alternateOf?'대체 덱':deck.archetype);if(label)sum.append(el('small','',label));
  list.setAttribute('aria-label',deck.name+' 카드 '+sorted.length+'장');
  list.append(...sorted.map(c=>{const item=el('li',c.id===mark?'is-this':'');const title=el('span','',nameOf(c));item.append(el('span','tier-cost',c.cost??''),title,previewControl(c.id,nameOf(c),{thumbnail:true,anchor:title}));return item;}));
  const actions=el('div','tier-actions'),code=deckCode(sorted.map(c=>c.id)),note=el('p','meta-muted tier-note'),b=el('button','','코드 복사'),a=el('a','','덱 열기');
  note.setAttribute('role','status');b.type='button';b.setAttribute('aria-label',deck.name+' 덱 코드 복사');b.addEventListener('click',()=>copy(deck,code,note));
  a.href='./deck.html?v=dev'+deckHash(sorted.map(c=>c.id));a.setAttribute('aria-label',deck.name+' 덱 만들기에서 열기');
  actions.append(b,a);if(sorted.length===12){const c=el('a','','비교하기');c.href=compareHref(sorted.map(v=>v.id),deck.name,deck.id);c.setAttribute('aria-label',deck.name+' 덱 비교');actions.append(c);}box.append(sum);if(deck.summary)box.append(el('p','tier-summary',deck.summary));box.append(...liveDetails(deck,cards,'tier-summary'));box.append(...replacementLines(deck.name,replacements,cards,'tier-summary'));box.append(list);if(guide)box.append(guideBox(deck.name,guide));box.append(actions,note);li.append(box);return li;
}
