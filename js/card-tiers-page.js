import {previewControl} from './card-preview.js?v=dev';
// One player's tier list for the year's new cards. Names and costs come from
// the catalog; the order inside a tier is the order in the original post.
import {parseCatalog} from './cards.js?v=dev';
import {nameOf} from './deck.js?v=dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
const get=name=>fetch('./data/'+name+'.json?v=dev').then(r=>{if(!r.ok)throw Error();return r.json();});
// A short tier is open from the start; a long one waits for a tap.
const OPEN=12;
function tierBox({tier,cards:ids},byId){
  const box=el('details','card-tier'),sum=el('summary'),list=el('ul','card-tier-cards'),mark=el('strong','card-tier-mark',tier);
  box.dataset.tier=tier;box.open=ids.length<=OPEN;mark.setAttribute('aria-hidden','true');
  sum.append(mark,el('span','card-tier-name',tier+' 티어'),el('small','',ids.length+'장'));
  list.append(...ids.map(id=>{
    const card=byId.get(id),li=el('li'),a=el('a'),cost=el('span','tier-cost',card.cost??'');
    a.href='./cards.html?v=dev#card='+encodeURIComponent(id);cost.setAttribute('aria-hidden','true');a.append(cost,el('span','',nameOf(card)));li.append(a,previewControl(id,nameOf(card),{anchor:a}));return li;
  }));
  box.append(sum,list);return box;
}
// The decks above load on their own, so a link straight here waits for them.
function arrive(){
  if(location.hash!=='#card-tiers')return;
  const go=()=>{$('card-tiers').scrollIntoView({block:'start'});$('card-tiers').focus({preventScroll:true});},decks=$('tier-decks');
  if(!decks||decks.children.length)return go();
  const wait=new MutationObserver(()=>{wait.disconnect();go();});wait.observe(decks,{childList:true});go();
}
try{
  const [a,b]=await Promise.all([get('cards'),get('card-tiers')]),byId=new Map(parseCatalog(a,{published:true}).cards.map(c=>[c.id,c])),list=b.lists[0];
  const total=list.tiers.reduce((n,t)=>n+t.cards.length,0),source=$('card-tiers-source'),link=el('a','',list.author+'의 디시 글 ↗');
  $('card-tiers-list').replaceChildren(...list.tiers.map(t=>tierBox(t,byId)));
  $('card-tiers-note').textContent='2026년에 나온 카드 '+total+'장에 대한 한 이용자의 평가입니다. 승률 통계나 공식 순위가 아닙니다. 카드를 누르면 도감이 열립니다.';
  link.href=list.url;link.target='_blank';link.rel='noopener noreferrer';source.replaceChildren('출처: ',link,' · '+list.date.replaceAll('-','.'));source.hidden=false;
  arrive();
}catch{$('card-tiers-note').textContent='카드 티어를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';}
