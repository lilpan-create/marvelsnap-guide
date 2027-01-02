// Shared, published-catalog-only card preview. Existing buttons and links keep
// their original actions; the preview always has its own explicit control.
import {parseCatalog,parseArt,displayValue} from './cards.js?v=dev';

export const IMAGE_PREF='marvelsnap-guide:v1:card-thumbnails';
const nameOf=c=>c.nameKo||c.nameEn;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const sourceUrl=file=>new URL('../'+file+'?v=dev',import.meta.url).href;
export function previewCatalog(raw,index){
  const cards=parseCatalog(raw,{published:true}).cards;
  return {cards:new Map(cards.map(c=>[c.id,c])),art:parseArt(index,cards)};
}
export function previewRecord(catalog,id){
  const card=catalog?.cards.get(id);
  return card?{card,art:catalog.art.get(id)??null}:null;
}
const get=name=>fetch(new URL('../data/'+name+'.json?v=dev',import.meta.url)).then(r=>{if(!r.ok)throw Error();return r.json();});
let pending;
function catalog(){
  return pending??=Promise.all([get('cards'),get('card-art').catch(()=>null)]).then(([raw,index])=>previewCatalog(raw,index)).catch(()=>{pending=null;return null;});
}
let images=true,initialized=false,dialog,hover,hoverTimer,hoverRequest=0,modalRequest=0,active=null,backdrop=false,observer;
const slots=new WeakMap(), slotArrows=new WeakMap();
function init(){
  if(initialized||!document.documentElement)return;
  initialized=true;
  try{images=localStorage.getItem(IMAGE_PREF)!=='off';}catch{}
  applyPreference();
  window.addEventListener('resize',closeHover);
  window.addEventListener('scroll',closeHover,{passive:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeHover();});
  if(typeof MutationObserver!=='undefined')new MutationObserver(records=>{
    if(!observer)return;
    for(const record of records)for(const node of record.removedNodes)if(node.nodeType===1){
      if(node.matches('.cp-thumb')&&!node.isConnected)observer.unobserve(node);
      for(const slot of node.querySelectorAll('.cp-thumb'))if(!slot.isConnected)observer.unobserve(slot);
    }
  }).observe(document.body,{childList:true,subtree:true});
  window.addEventListener('storage',e=>{if(e.key===IMAGE_PREF||e.key===null){images=e.newValue!=='off';applyPreference();}});
}
function applyPreference(){
  document.documentElement.toggleAttribute('data-card-thumbnails-off',!images);
  for(const input of document.querySelectorAll('.cp-setting input'))input.checked=images;
  if(images)for(const slot of document.querySelectorAll('.cp-thumb:not([data-cp-loaded])'))observeThumb(slot);
}
function imageLink(record,cls){
  if(!record.art)return null;
  const {card,art}=record,a=el('a',cls),img=el('img');
  a.href=art.page;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',nameOf(card)+' 카드 이미지, SnapComplete 새 창');
  img.width=192;img.height=252;img.alt=nameOf(card)+' 카드 이미지';img.loading='lazy';img.decoding='async';img.src=sourceUrl(art.file);
  a.title=nameOf(card)+' · SnapComplete';
  const credit=el('small','cp-source-arrow','↗');credit.setAttribute('aria-hidden','true');
  a.append(img,credit);
  img.addEventListener('error',()=>{a.remove();});
  return a;
}
async function fillThumb(slot){
  if(!images||slot.hasAttribute('data-cp-loaded'))return;
  slot.setAttribute('data-cp-loaded','');
  const info=previewRecord(await catalog(),slots.get(slot));
  if(!slot.isConnected)return;
  if(!info?.art){slot.hidden=true;return;}
  const arrow=slotArrows.get(slot);
  if(arrow){
    // Selected or compared card: the sibling arrow is the per-card
    // attribution link. Keep fallback text until the image loads.
    const img=el('img');img.width=192;img.height=252;img.alt=nameOf(info.card)+' 카드 이미지';img.loading='lazy';img.decoding='async';
    img.addEventListener('load',()=>{slot.setAttribute('data-cp-ready','');arrow.hidden=false;});
    img.addEventListener('error',()=>{slot.hidden=true;slot.removeAttribute('data-cp-ready');arrow.hidden=true;});
    arrow.href=info.art.page;img.src=sourceUrl(info.art.file);slot.append(img);return;
  }
  const a=imageLink(info,'cp-art-link');
  // No space or broken icon remains if a registered file cannot load.
  a.querySelector('img').addEventListener('error',()=>{slot.hidden=true;});
  slot.append(a);
}
function observeThumb(slot){
  if(!images||slot.hasAttribute('data-cp-loaded'))return;
  if(typeof IntersectionObserver==='undefined'){void fillThumb(slot);return;}
  observer??=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);void fillThumb(e.target);}},{rootMargin:'150px'});
  observer.observe(slot);
}
export function previewStats(card,{compact=false}={}){
  const box=el('div','cp-stats'+(compact?' cp-stats-compact':''));
  for(const [label,value,cls] of [['에너지',card.cost,'cp-energy'],['파워',card.power,'cp-power']]){
    if(cls==='cp-power'&&card.type==='skill'){box.append(el('span','cp-skill','스킬'));continue;}
    const item=el('span','cp-stat');item.append(el('small','',label),el('strong',cls,displayValue(value)||'–'));box.append(item);
  }
  return box;
}
function details(record,historical=false,compact=false){
  const {card}=record,body=el('div','cp-body'),image=imageLink(record,'cp-detail-art'),text=el('div','cp-info');
  if(image){body.append(image);body.classList.add('cp-has-art');image.querySelector('img').addEventListener('error',()=>body.classList.remove('cp-has-art'));}
  text.append(el('h2','cp-name',nameOf(card)));
  if(card.nameEn&&card.nameKo)text.append(el('p','cp-en',card.nameEn));
  text.append(previewStats(card));
  if(historical)text.append(el('p','cp-basis','현재 도감 기준 · 과거 변경 수치와 다를 수 있음'));
  text.append(el('p','cp-effect',card.effectSummary||'효과 요약 미등록'));
  const link=el('a','cp-catalog-link','도감에서 보기 ›');
  link.href='./cards.html?v=dev#card='+encodeURIComponent(card.id);
  text.append(link);body.append(text);
  if(!compact){
    const label=el('label','cp-setting'),input=el('input');
    input.type='checkbox';input.checked=images;input.addEventListener('change',()=>{images=input.checked;try{if(!document.querySelector('.compare-page'))localStorage.setItem(IMAGE_PREF,images?'on':'off');}catch{}applyPreference();});
    label.append(input,document.querySelector('.compare-page')?'이 화면에 카드 이미지 표시':'덱 목록에 카드 이미지 표시');body.append(label);
  }
  return body;
}
function closeHover(){
  clearTimeout(hoverTimer);hoverRequest++;
  if(hover){hover.hidden=true;hover.replaceChildren();}
}
function deferHoverClose(){clearTimeout(hoverTimer);hoverTimer=setTimeout(closeHover,180);}
async function showHover(trigger,id,historical){
  if(!matchMedia('(hover: hover) and (pointer: fine)').matches||trigger.closest('dialog[open]')||active)return;
  clearTimeout(hoverTimer);const request=++hoverRequest;
  const record=previewRecord(await catalog(),id);
  if(!record||request!==hoverRequest||!trigger.isConnected||!trigger.matches(':hover'))return;
  if(!hover){
    hover=el('aside','cp-hover');hover.hidden=true;hover.setAttribute('aria-label','카드 미리보기');
    hover.addEventListener('pointerenter',()=>clearTimeout(hoverTimer));hover.addEventListener('pointerleave',deferHoverClose);
    hover.addEventListener('focusin',()=>clearTimeout(hoverTimer));hover.addEventListener('focusout',deferHoverClose);
    document.body.append(hover);
  }
  hover.replaceChildren(details(record,historical,true));hover.hidden=false;
  const r=trigger.getBoundingClientRect(),box=hover.getBoundingClientRect();
  hover.style.left=Math.max(8,Math.min(r.left,innerWidth-box.width-8))+'px';
  hover.style.top=Math.max(8,Math.min(r.bottom+5,innerHeight-box.height-8))+'px';
}
function attachHover(anchor,id,historical){
  if(!anchor)return;
  anchor.addEventListener('pointerenter',()=>{void showHover(anchor,id,historical);});
  anchor.addEventListener('pointerleave',deferHoverClose);
}
function outside(host,event){
  const r=host.getBoundingClientRect();
  return event.target===host&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom);
}
function closePreview(){
  modalRequest++;if(!active)return;
  const {host,trigger,panel,original,children,cleanup}=active;active=null;cleanup?.();
  if(children){
    panel.remove();for(const [node,wasHidden] of children)node.hidden=wasHidden;
    if(original==null)host.removeAttribute('aria-labelledby');else host.setAttribute('aria-labelledby',original);
  }else{if(host.open)host.close();host.replaceChildren();}
  if(trigger.isConnected)trigger.focus({preventScroll:true});
}
function ensureDialog(){
  if(dialog)return dialog;
  dialog=el('dialog','cp-dialog');dialog.id='card-image-preview';dialog.setAttribute('aria-labelledby','cp-modal-title');
  dialog.addEventListener('cancel',e=>{e.preventDefault();closePreview();});
  dialog.addEventListener('pointerdown',e=>{backdrop=outside(dialog,e);});
  dialog.addEventListener('click',e=>{if(backdrop&&outside(dialog,e))closePreview();backdrop=false;});
  dialog.addEventListener('close',()=>{if(active?.host===dialog&&!dialog.open)closePreview();});
  document.body.append(dialog);return dialog;
}
async function openPreview(trigger,id,historical){
  closeHover();closePreview();const request=++modalRequest;
  const record=previewRecord(await catalog(),id);
  if(request!==modalRequest||!trigger.isConnected)return;
  if(!record){const status=el('span','cp-error','카드 자료를 불러오지 못했습니다.');status.setAttribute('role','status');trigger.after(status);setTimeout(()=>status.remove(),4000);return;}
  const name='카드 정보',panel=el('div','cp-panel'),bar=el('div','cp-bar'),heading=el('strong','',name),close=el('button','cp-close','닫기 ×');
  heading.id='cp-modal-title';close.type='button';close.addEventListener('click',closePreview);bar.append(heading,close);panel.append(bar,details(record,historical));
  const current=trigger.closest('dialog[open]');
  if(current){
    // Replace the current dialog's contents temporarily, not the dialog itself.
    // Restoring them leaves the original disclosure, scroll and trigger intact.
    const children=[...current.children].map(node=>[node,node.hidden]),original=current.getAttribute('aria-labelledby');
    const savedScroll=current.querySelector('.book-modal-body')?.scrollTop??0;
    for(const [node] of children)node.hidden=true;
    current.setAttribute('aria-labelledby',heading.id);current.append(panel);
    const cancel=e=>{e.preventDefault();e.stopImmediatePropagation();closePreview();};
    const down=e=>{backdrop=outside(current,e);};
    const click=e=>{if(backdrop&&outside(current,e)){e.stopImmediatePropagation();closePreview();}backdrop=false;};
    const closed=()=>{if(active?.host===current)closePreview();};
    current.addEventListener('cancel',cancel,true);current.addEventListener('pointerdown',down,true);current.addEventListener('click',click,true);current.addEventListener('close',closed);
    active={host:current,trigger,panel,original,children,cleanup:()=>{current.removeEventListener('cancel',cancel,true);current.removeEventListener('pointerdown',down,true);current.removeEventListener('click',click,true);current.removeEventListener('close',closed);requestAnimationFrame(()=>{const b=current.querySelector('.book-modal-body');if(b)b.scrollTop=savedScroll;});}};
  }else{
    const host=ensureDialog();if(typeof host.showModal!=='function')return;
    host.replaceChildren(panel);active={host,trigger,panel};host.showModal();
  }
  close.focus({preventScroll:true});
}
// The ID is supplied by the existing structured renderer; never match text
// fragments or infer cards from a name in patch/calendar prose.
export function previewControl(id,label,{thumbnail=false,historical=false,anchor=null,textButton=false}={}){
  const wrap=el('span','cp-control'+(thumbnail?' cp-with-thumb':''));
  if(!id)return wrap;
  const button=el('button','cp-open'+(textButton?' cp-title-open':''),textButton?(label||id):null);button.type='button';button.setAttribute('aria-label',(label||id)+' 카드 미리보기');button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('data-cp-id',id);
  button.addEventListener('click',e=>{e.stopPropagation();void openPreview(button,id,historical);});
  attachHover(button,id,historical);attachHover(anchor,id,historical);
  if(thumbnail){
    const slot=el('span','cp-thumb');slots.set(slot,id);wrap.append(slot);
    if(document.documentElement){init();observeThumb(slot);}
  }else if(document.documentElement)init();
  wrap.append(button);return wrap;
}

// The builder removes a selected card; read-only comparison opens its preview.
// The sibling attribution arrow never changes the deck.
export function selectedDeckCard(card,{comparison=false}={}){
  const name=nameOf(card),button=el('button','deck-slot deck-slot-picture'),slot=el('span','cp-thumb cp-slot-image'),fallback=el('span','cp-slot-fallback');
  button.type='button';
  if(comparison){
    button.setAttribute('aria-label',name+' 카드 미리보기');button.setAttribute('aria-haspopup','dialog');
    button.addEventListener('click',()=>void openPreview(button,card.id,false));
  }else{
    button.dataset.card=card.id;button.setAttribute('aria-label',name+', 에너지 '+card.cost+', 덱에서 빼기');
  }
  const cost=el('span','deck-cost',card.cost??'');cost.setAttribute('aria-hidden','true');
  fallback.append(cost,el('span','deck-slot-name',name));button.append(slot,fallback);
  const arrow=el('a','cp-slot-source','↗');arrow.hidden=true;arrow.target='_blank';arrow.rel='noopener noreferrer';arrow.setAttribute('aria-label',name+' SnapComplete 출처, 새 창');arrow.title=name+' · SnapComplete';
  slots.set(slot,card.id);slotArrows.set(slot,arrow);
  if(document.documentElement){init();observeThumb(slot);}
  return {button,arrow};
}
