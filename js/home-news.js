import {parseCatalog,parseArt,viewHash} from './cards.js?v=dev';

const kinds={card:'신규 카드',reward:'웹상점 보상',event:'이벤트',update:'업데이트'};
const shop='https://shop.marvelsnap.com/ko-KR';
const text=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;
const timestamp=v=>v===null?null:typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):NaN;
const source=v=>{try{return typeof v==='string'&&new URL(v).protocol==='https:';}catch{return false;}};
const el=(tag,content='',className='')=>{const n=document.createElement(tag);n.textContent=content;if(className)n.className=className;return n;};
const link=(label,href,className='')=>{const a=el('a',label,className);a.href=href;a.draggable=false;return a;};

export function selectHomeNews(data,catalog,artIndex,now=Date.now()){
  if(data?.schemaVersion!==1||!Array.isArray(data.items)||data.items.length>100)throw Error('소식 자료 형식을 확인해 주세요.');
  const byId=new Map(catalog.map(c=>[c.id,c])),art=parseArt(artIndex,catalog),seen=new Set();
  return data.items.flatMap(item=>{
    if(!item||!text(item.id,80)||!/^[a-z0-9-]+$/.test(item.id)||seen.has(item.id)||!Object.hasOwn(kinds,item.kind)||
      !text(item.title,100)||typeof item.enabled!=='boolean'||!source(item.source))throw Error('소식 항목을 확인해 주세요.');
    seen.add(item.id);
    const start=timestamp(item.startsAt),end=timestamp(item.endsAt);
    if(Number.isNaN(start)||Number.isNaN(end)||start!==null&&end!==null&&start>=end)throw Error('소식 노출 기간이 올바르지 않습니다.');
    const card=item.cardId?byId.get(item.cardId):null;
    if(item.cardId&&!card||item.kind==='card'&&!card||item.skillTitle!=null&&!text(item.skillTitle,80)||
      item.code!=null&&(item.kind!=='reward'||typeof item.code!=='string'||!/^[A-Z0-9_-]{1,64}$/.test(item.code))||
      item.note!=null&&!text(item.note,200))throw Error('소식 카드 또는 보상 정보를 확인해 주세요.');
    if(!item.enabled||start!==null&&now<start||end!==null&&now>=end)return [];
    return [{...item,card,art:card?(art.get(card.id)??null):null}];
  });
}

// The effect comes from the catalog. Only its presentation is split into lines.
export function effectParts(summary,skillTitle){
  const raw=String(summary??'').trim();
  if(!raw)return [];
  const m=skillTitle&&raw.match(/^(.*?)\s*\((\d+비용 스킬),\s*([^()]+)\)$/s);
  return m?[{body:m[1].trim()},{heading:skillTitle+' · '+m[2],body:m[3]}]:[{body:raw}];
}
function effectLine(part){
  const row=el('div','','highlights-effect-line');
  if(part.heading)row.append(el('span',part.heading,'highlights-skill'));
  const p=el('p'),match=part.body.match(/^(턴 시작|턴 종료|출현|지속|활성화|게임 시작|게임 종료|목표)\s*:\s*(.*)$/s);
  if(match)p.append(el('strong',match[1]+': ','highlights-keyword'),document.createTextNode(match[2]));
  else p.textContent=part.body;
  row.append(p);return row;
}
const dataUrl=name=>{const u=new URL('../data/'+name+'.json',import.meta.url);u.search=new URL(import.meta.url).search;return u;};
async function getJson(fetcher,name){const r=await fetcher(dataUrl(name));if(!r.ok)throw Error('소식 자료를 불러오지 못했습니다.');return r.json();}
function makeSlide(item,copy){
  const slide=el('article','','highlights-slide');
  slide.dataset.kind=item.kind;slide.setAttribute('aria-label',item.title);
  const body=el('div','','highlights-copy');body.append(el('span',kinds[item.kind],'highlights-kind'),el('h3',item.title));
  const parts=effectParts(item.card?.effectSummary,item.skillTitle);
  if(parts.length){
    const effect=el('div','','highlights-effect');effect.append(...parts.map(effectLine));body.append(effect);
  }
  if(item.code){
    const row=el('div','','highlights-code'),code=el('code',item.code),button=el('button','복사');
    button.type='button';button.setAttribute('aria-label','보상 코드 '+item.code+' 복사');
    button.addEventListener('click',()=>copy(item.code));row.append(code,button);body.append(row);
  }
  if(item.note)body.append(el('p',item.note,'highlights-note'));
  const action=item.kind==='reward'?link('웹상점 바로가기 ↗',shop,'highlights-action'):
    item.kind==='card'?link('카드 도감에서 보기 →','./cards.html?v=dev'+viewHash({card:item.card.id}),'highlights-action'):
    item.kind==='event'?link('캘린더 보기 →','#season','highlights-action'):link('OTA 보기 →','./ota.html?v=dev','highlights-action');
  body.append(action);slide.append(body);
  if(item.art){
    const a=link('',item.art.page,'highlights-art'),img=el('img');
    a.setAttribute('aria-label',item.card.nameKo+' 이미지 출처 SnapComplete');
    img.src='./'+item.art.file;img.alt=item.card.nameKo+' 카드 이미지';img.width=192;img.height=252;img.decoding='async';img.draggable=false;
    a.title=item.card.nameKo+' · SnapComplete';
    const arrow=el('small','↗');arrow.setAttribute('aria-hidden','true');a.append(img,arrow);slide.append(a);
  }
  return slide;
}

export function createHomeNewsController({panel,fetcher=fetch,now=Date.now,copyText=v=>navigator.clipboard.writeText(v)}){
  const viewport=panel.querySelector('[data-highlights-viewport]'),position=panel.querySelector('[data-highlights-position]'),
    controls=panel.querySelector('[data-highlights-controls]'),dots=panel.querySelector('[data-highlights-dots]'),
    prev=panel.querySelector('[data-highlights-prev]'),next=panel.querySelector('[data-highlights-next]'),status=panel.querySelector('[data-highlights-status]');
  let visible=false,data=null,pending=null,attemptedAt=null,items=[],slides=[],dotButtons=[],index=0,signature='',gesture=null,suppressClick=false;
  const say=t=>{status.textContent=t;};
  const copy=async code=>{try{await copyText(code);say('보상 코드를 복사했습니다.');}catch{say('복사하지 못했습니다. 코드를 직접 선택해 복사해 주세요.');}};
  function setIndex(i){
    if(!items.length)return;
    const old=index;index=Math.max(0,Math.min(items.length-1,i));
    if(old!==index&&slides[old]?.contains?.(document.activeElement))viewport.focus({preventScroll:true});
    for(let n=0;n<slides.length;n++){
      const active=n===index;
      slides[n].dataset.active=String(active);slides[n].inert=!active;
      slides[n].setAttribute('aria-hidden',String(!active));
      dotButtons[n].setAttribute('aria-current',active?'true':'false');
    }
    position.textContent=(index+1)+' / '+items.length;
    prev.disabled=index===0;next.disabled=index===items.length-1;
    say('');
  }
  function resetGesture(){
    if(gesture&&slides[index])slides[index].style.transform='';
    gesture=null;
  }
  function render(){
    if(!data||!visible)return;
    const fresh=selectHomeNews(data.news,data.cards,data.art,now()),key=fresh.map(x=>x.id).join('|');
    if(key===signature){panel.hidden=!fresh.length;return;}
    resetGesture();const current=items[index]?.id;signature=key;items=fresh;index=0;
    slides=items.map(item=>makeSlide(item,copy));dotButtons=items.map((item,n)=>{
      const b=el('button');b.type='button';b.setAttribute('aria-label',(n+1)+'번 소식: '+item.title);
      b.append(el('span'));b.addEventListener('click',()=>setIndex(n));return b;
    });
    viewport.replaceChildren(...slides);dots.replaceChildren(...dotButtons);
    panel.hidden=!items.length;controls.hidden=items.length<2;
    position.hidden=items.length<2;
    viewport.tabIndex=items.length>1?0:-1;
    if(items.length)setIndex(Math.max(0,items.findIndex(x=>x.id===current)));
    else{position.textContent='';say('');}
  }
  async function refresh(){
    if(!visible)return;
    if(data){render();return;}
    if(pending||attemptedAt!==null&&now()-attemptedAt<60000)return pending;
    attemptedAt=now();
    pending=(async()=>{
      try{
        const [news,rawCards,art]=await Promise.all([getJson(fetcher,'home-news'),getJson(fetcher,'cards'),getJson(fetcher,'card-art')]);
        const {cards}=parseCatalog(rawCards,{published:true});
        // Validate the full data, including entries not currently visible.
        selectHomeNews(news,cards,art,now());
        data={news,cards,art};render();
      }catch{panel.hidden=true;data=null;}
      finally{pending=null;}
    })();return pending;
  }
  prev.addEventListener('click',()=>setIndex(index-1));next.addEventListener('click',()=>setIndex(index+1));
  viewport.addEventListener('keydown',event=>{
    if(event.target!==viewport||items.length<2)return;
    const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:items.length-1}[event.key];
    if(target!==undefined){event.preventDefault();setIndex(target);}
  });
  viewport.addEventListener('dragstart',event=>event.preventDefault());
  viewport.addEventListener('click',event=>{
    if(suppressClick){event.preventDefault();event.stopPropagation();suppressClick=false;}
  },true);
  viewport.addEventListener('pointerdown',event=>{
    suppressClick=false;
    if(items.length<2||event.isPrimary===false||event.button!==0)return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,drag:false};
  });
  viewport.addEventListener('pointermove',event=>{
    if(!gesture||gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if(!gesture.drag){
      if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){resetGesture();return;}
      if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy))return;
      gesture.drag=true;viewport.setPointerCapture?.(event.pointerId);
    }
    if(event.cancelable)event.preventDefault();
    const edge=dx>0&&index===0||dx<0&&index===items.length-1;
    slides[index].style.transform='translateX('+Math.max(-85,Math.min(85,dx*(edge ? 0.2 : 0.7)))+'px)';
  });
  viewport.addEventListener('pointerup',event=>{
    if(!gesture||gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,drag=gesture.drag;
    resetGesture();
    if(drag){suppressClick=true;if(Math.abs(dx)>=36)setIndex(index+(dx<0?1:-1));}
  });
  viewport.addEventListener('pointercancel',resetGesture);
  viewport.addEventListener('lostpointercapture',resetGesture);
  return {
    showPage(page){visible=page==='home';if(visible)void refresh();else resetGesture();},
    refresh
  };
}
