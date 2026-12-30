// The newest tier list with every deck's twelve cards on the page itself.
import {parseCatalog} from './cards.js?v=dev';
import {nameOf,sortDeck,deckCode,deckHash} from './deck.js?v=dev';
import {parseDeckLists,tierDecks} from './collection.js?v=dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const day=v=>Number(v.slice(5,7))+'월 '+Number(v.slice(8))+'일';
async function copy(deck,code,note){
  try{await navigator.clipboard.writeText(code);note.textContent='덱 코드를 복사했습니다. 게임의 덱 편집 화면에서 붙여넣으세요.';}
  catch{
    const field=el('textarea','tier-code');field.readOnly=true;field.value=code;field.rows=3;field.setAttribute('aria-label',deck.name+' 덱 코드');
    note.replaceChildren('복사하지 못했습니다. 아래 코드를 길게 눌러 복사하세요.',field);field.select();
  }
}
function row(deck,cards,open){
  const li=el('li'),box=el('details','tier-deck'),sum=el('summary'),list=el('ul','tier-cards'),sorted=sortDeck(deck.cards,cards);
  box.open=open;sum.append(el('strong','',deck.name));if(deck.archetype)sum.append(el('small','',deck.archetype));
  list.setAttribute('aria-label',deck.name+' 카드 '+sorted.length+'장');
  list.append(...sorted.map(c=>{const item=el('li');item.append(el('span','tier-cost',c.cost??''),el('span','',nameOf(c)));return item;}));
  const actions=el('div','tier-actions'),code=deckCode(sorted.map(c=>c.id)),note=el('p','meta-muted tier-note'),b=el('button','','코드 복사'),a=el('a','','덱 열기');
  note.setAttribute('role','status');b.type='button';b.setAttribute('aria-label',deck.name+' 덱 코드 복사');b.addEventListener('click',()=>copy(deck,code,note));
  a.href='./deck.html?v=dev'+deckHash(sorted.map(c=>c.id));a.setAttribute('aria-label',deck.name+' 덱 만들기에서 열기');
  actions.append(b,a);box.append(sum);if(deck.summary)box.append(el('p','tier-summary',deck.summary));box.append(list,actions,note);li.append(box);return li;
}
try{
  const [a,b]=await Promise.all(['cards','deck-lists'].map(n=>fetch('./data/'+n+'.json?v=dev')));
  if(!a.ok||!b.ok)throw Error();
  const {cards}=parseCatalog(await a.json(),{published:true}),{week,tiers}=tierDecks(parseDeckLists(await b.json(),cards));
  if(!week)throw Error();
  const total=tiers.reduce((n,t)=>n+t.decks.length,0);
  $('tier-decks-note').textContent=day(week)+' 티어표 '+total+'개입니다. 덱을 누르면 카드 12장이 펼쳐집니다.';
  $('tier-decks').replaceChildren(...tiers.map(({rank,decks})=>{
    const part=el('section','tier-part'),title=el('h3','','티어 '+rank+' '),list=el('ul','tier-list');
    title.append(el('span','weekly-count',decks.length+'개'));list.append(...decks.map(d=>row(d,cards,rank===1)));part.append(title,list);return part;
  }));
}catch{$('tier-decks-note').textContent='티어 덱을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';}
