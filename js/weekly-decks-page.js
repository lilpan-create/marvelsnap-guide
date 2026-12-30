import {validateWeekly,sortedReports,compareWeekly} from './weekly-decks.js?v=dev';
import {parseCatalog} from './cards.js?v=dev';
import {deckRow as cardRow} from './deck-row.js?v=dev';
import {withTitleIcon} from './title-icons.js?v=dev';

const $=id=>document.getElementById(id);
const content=$('weekly-content'),select=$('weekly-report');
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
const dateText=d=>d.replaceAll('-','.');
const modes={ranked:'랭크',conquest:'정복전',other:'기타'};
const href=(label,url)=>{const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
let reports=[],cards=[],lists={};
// A deck with its cards on file opens here; the rest still go to the source.
function deckRow(d,change,report){
  const ids=lists[report.id]?.[d.archetypeId],li=ids?cardRow({name:d.name,cards:ids},cards):el('li');
  li.dataset.archetypeId=d.archetypeId;
  if(!ids)li.append(href(d.name+' ↗',d.url));
  if(change?.type==='changed'){
    const delta=el('small','Tier '+change.from+' → '+change.to,'weekly-change');
    delta.dataset.change=change.from>change.to?'rise':'fall';li.append(delta);
  }else if(change?.type==='current-only'){
    const flag=el('small','이번 기록에만 포함','weekly-change');flag.dataset.change='current-only';li.append(flag);
  }
  return li;
}
function render(){
  const report=reports.find(r=>r.id===select.value);
  if(!report)return;
  const article=el('article','','weekly-deck-week');article.dataset.week=report.date;
  const heading=withTitleIcon(el('h3'),'calendar'),date=el('time',dateText(report.date));date.dateTime=report.date;
  heading.append(date,document.createTextNode(' · '+report.season));
  const source=el('p','','weekly-source');
  source.append(href(report.sourceName,report.sourceUrl),document.createTextNode(' · '+report.author+' · '+modes[report.mode]+' · '+report.decks.length+'개'));
  article.append(heading,source);
  const cmp=compareWeekly(report,reports);
  const grid=el('div','','weekly-tier-grid');
  for(const tier of [1,2,3]){
    const decks=report.decks.filter(d=>d.tier===tier);
    const group=el('details','','weekly-tier');group.dataset.tier=String(tier);group.open=true;
    const summary=el('summary','Tier '+tier+' ');summary.append(el('span',decks.length+'개','weekly-count'));
    const list=el('ul');list.append(...decks.map(d=>deckRow(d,cmp.changes.get(d.archetypeId),report)));
    group.append(summary,list);grid.append(group);
  }
  article.append(grid);
  article.append(el('p','원문 티어 기준입니다. 덱을 누르면 카드 12장이 펼쳐집니다. ↗ 표시가 있는 덱은 원문으로 이동합니다.','meta-muted weekly-note'));
  const comparison=el('p',cmp.previous?'직전 주차 '+dateText(cmp.previous.date)+' 비교 · 출처 티어 변화':'비교할 직전 주차 기록이 없습니다.','meta-muted weekly-comparison');
  comparison.id='weekly-comparison';article.append(comparison);
  if(cmp.previous){
    const changed=[...cmp.changes.values()].filter(x=>x.type==='changed').length;
    const currentOnly=[...cmp.changes.values()].filter(x=>x.type==='current-only').length;
    article.append(el('p','티어 변경 '+changed+'개 · 이번에만 '+currentOnly+'개 · 직전에만 '+cmp.previousOnly.length+'개','weekly-comparison-count'));
  }
  if(cmp.previousOnly.length){
    const prior=el('details','','weekly-previous-only weekly-tier');
    prior.append(el('summary','직전 기록에만 포함 · '+cmp.previousOnly.length+'개'));
    const list=el('ul');
    list.append(...cmp.previousOnly.map(d=>{const row=deckRow(d,null,cmp.previous);row.append(el('small','직전 Tier '+d.tier,'weekly-change'));return row;}));
    prior.append(list);article.append(prior);
  }
  content.replaceChildren(article);
  $('weekly-report-count').textContent='등록 리포트 '+reports.length+'건 · 선택 '+report.decks.length+'개 덱';
}
try{
  const url=new URL('../data/weekly-decks.json',import.meta.url);url.search=new URL(import.meta.url).search;
  const res=await fetch(url);if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.json();if(validateWeekly(data).length)throw Error('자료 형식 오류');
  reports=sortedReports(data.reports);
  // Without the card lists the page still works as a list of links.
  try{
    const [a,b]=await Promise.all(['cards','weekly-cards'].map(n=>{const u=new URL('../data/'+n+'.json',import.meta.url);u.search=url.search;return fetch(u).then(r=>r.json());}));
    cards=parseCatalog(a,{published:true}).cards;lists=b.reports??{};
  }catch{lists={};}
  if(reports.length){
    select.replaceChildren(...reports.map(r=>new Option(dateText(r.date)+' · '+r.season+' · '+r.sourceName+' / '+modes[r.mode],r.id)));
    $('weekly-controls').hidden=false;select.addEventListener('change',render);render();
  }else content.replaceChildren(el('p','등록된 주간 덱 기록이 없습니다.','meta-muted'));
}catch{
  $('weekly-controls').hidden=true;
  content.replaceChildren(el('p','주간 덱 기록을 불러오지 못했습니다.','meta-muted'));
}finally{content.setAttribute('aria-busy','false');}
