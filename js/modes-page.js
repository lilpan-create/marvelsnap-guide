import {activeEvents,eventState,koreaDate,knownInstant,seasonAt,timeLeft} from './calendar.js?v=dev';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};

// Modes on now come first; the rest keep the order of the data file.
export function orderModes(modes,events,now=Date.now()){
  const active=activeEvents(events.filter(e=>e.mode),now).map(e=>e.mode);
  const rank=id=>active.includes(id)?active.indexOf(id):active.length;
  return [...modes].sort((a,b)=>rank(a.id)-rank(b.id));
}
// Only modes with an operator-supplied original banner are mapped.
const bannerIds=new Set(['draft','team-clash','arena','sanctum-surge','diner','high-voltage']);
function modeBanner(mode){
  if(!bannerIds.has(mode.id))return null;
  const img=el('img','mode-banner');
  // The adjacent heading already provides the name; don't announce it twice.
  img.alt='';img.width=850;img.height=283;img.loading='lazy';img.decoding='async';
  img.addEventListener('error',()=>img.remove(),{once:true});
  img.src='./assets/modes/'+mode.id+'.png?v=dev';
  return img;
}
export function modeCard(mode,event){
  const card=el('article','mode-card');card.id=mode.id;card.tabIndex=-1;
  const head=el('header'),title=el('h2','',mode.name);
  title.id=mode.id+'-title';card.setAttribute('aria-labelledby',title.id);
  head.append(title,el('p','mode-en',mode.nameEn));
  if(event)head.append(el('p','mode-now','진행 중 · '+timeLeft(event).label));
  const facts=el('dl','mode-facts');
  for(const f of mode.facts){const row=el('div');row.append(el('dt','',f.label),el('dd','',f.value));facts.append(row);}
  const tips=el('ul','mode-tips');for(const t of mode.tips)tips.append(el('li','',t));
  const foot=el('footer');foot.append(el('p','','기준: '+mode.basis));
  const links=el('p','mode-sources');
  for(const s of mode.sources){const a=el('a','',s.label+' ↗');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',mode.name+' '+s.label+' (새 탭)');links.append(a);}
  foot.append(links);
  const banner=modeBanner(mode);if(banner)card.append(banner);
  card.append(head,el('p','mode-summary',mode.summary),facts,el('h3','','알아 두기'),tips,foot);
  return card;
}
// Everything on now, modes and mini events alike, before the full list.
function showOn(events){
  const on=activeEvents(events);if(!on.length)return;
  $('mode-on-list').replaceChildren(...on.map(e=>{
    const li=el('li'),a=el('a'),left=timeLeft(e);
    a.href=e.mode?'#'+e.mode:'./?v=dev#season='+koreaDate(new Date(knownInstant(e.endsAt)));
    const name=el('span','',e.title);name.append(el('small','',e.mode?'아래 요약 보기':e.kind+' · 캘린더에서 보기'));
    const tag=el('strong','',left.label);if(left.soon)tag.dataset.soon='true';
    a.append(name,tag);li.append(a);return li;
  }));
  $('mode-on').hidden=false;
}
function openHash(){
  const card=document.querySelector('.mode-card[id="'+CSS.escape(location.hash.slice(1))+'"]');
  if(card){card.focus({preventScroll:true});card.scrollIntoView({block:'start'});}
}
async function start(){
  try{
    const res=await fetch('./data/modes.json?v=dev');if(!res.ok)throw Error();
    const {modes}=await res.json();
    // Without the season file only the "on now" label is missing.
    let events=[];try{const s=await fetch('./data/season.json?v=dev');if(s.ok)events=seasonAt(await s.json()).events??[];}catch{}
    showOn(events);
    const live=id=>events.find(e=>e.mode===id&&eventState(e)==='active');
    const ordered=orderModes(modes,events);
    $('mode-jumps').replaceChildren(...ordered.map(m=>{const a=el('a','',m.name);a.href='#'+m.id;if(live(m.id))a.dataset.live='true';return a;}));
    $('mode-jumps').hidden=false;
    $('mode-list').replaceChildren(...ordered.map(m=>modeCard(m,live(m.id))));
    addEventListener('hashchange',openHash);openHash();
  }catch{$('mode-list').replaceChildren(el('p','','모드 자료를 열 수 없습니다. 잠시 뒤 새로고침해 주세요.'));}
}
if(typeof document!=='undefined')start();
