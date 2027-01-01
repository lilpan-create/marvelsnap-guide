import {validSnapshot,seasonVideoFor,watchUrl,thumbnailUrl,thumbnailFallbackUrl,playerUrl,durationLabel} from './official-video-model.js?v=dev';

const RETRY_MS=15*60*1000;
const REFRESH_MS=6*60*60*1000;
const CANONICAL_HOST='snapguide-kr.pages.dev';
const make=(tag,text='',className='')=>{
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(className)node.className=className;
  return node;
};
const link=(text,href)=>{const a=make('a',text);a.href=href;return a;};
async function readJson(url,fetcher){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetcher(url,{signal:controller.signal});
    if(!response.ok)throw new Error('Video data unavailable');
    return await response.json();
  }finally{clearTimeout(timer);}
}
function legalLinks(){
  const legal=make('div','','official-video-legal');
  legal.append(link('YouTube 이용약관','https://www.youtube.com/t/terms'),
    link('개인정보처리방침','https://policies.google.com/privacy'));
  return legal;
}
export function createVideoEntry(video,{confirmed=false,onClose=()=>{}}={}){
  const root=make('div','','official-video-entry');
  const copy=make('div','','official-video-copy');
  const title=make('h3',video.title);
  const date=video.publishedAt.slice(0,10).replaceAll('-','.');
  copy.append(title,make('p',date+' · '+durationLabel(video.durationSeconds)));
  if(!confirmed)copy.append(make('p','마지막 확인 영상'));
  const actions=make('div','','official-video-actions');
  const original=link('YouTube에서 보기 ↗',watchUrl(video.id));
  actions.append(original);
  if(video.embeddable===false){
    copy.append(make('p','외부 재생이 제한된 영상입니다.'),actions,legalLinks());
    root.append(copy);
    return {root,playing:()=>false,stop:()=>{}};
  }
  const frame=make('div','','official-video-frame');
  const button=make('button','','official-video-play');
  button.type='button';
  button.setAttribute('aria-label',video.title+' 재생');
  const image=make('img');
  image.alt='';image.loading='lazy';image.decoding='async';
  image.src=thumbnailUrl(video.id);
  let usedFallback=false;
  image.addEventListener('error',()=>{
    if(!usedFallback){usedFallback=true;image.src=thumbnailFallbackUrl(video.id);}
    else image.classList.add('official-video-image-failed');
  });
  const icon=make('span','▶','official-video-icon');
  icon.setAttribute('aria-hidden','true');
  button.append(image,icon);
  frame.append(button);
  const close=make('button','재생 닫기','official-video-close');
  close.type='button';close.hidden=true;actions.append(close);
  copy.append(actions,legalLinks());root.append(frame,copy);
  let iframe=null;
  function stop(restoreFocus=false){
    if(!iframe)return;
    frame.replaceChildren(button);
    iframe=null;close.hidden=true;
    if(restoreFocus)button.focus({preventScroll:true});
  }
  button.addEventListener('click',()=>{
    if(iframe)return;
    iframe=make('iframe');
    iframe.title=video.title;
    iframe.src=playerUrl(video.id);
    iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen=true;
    // YouTube requires an identifying referrer for embedded playback.
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    frame.replaceChildren(iframe);close.hidden=false;
    iframe.focus({preventScroll:true});
  });
  close.addEventListener('click',()=>{stop(true);onClose();});
  return {root,playing:()=>!!iframe,stop};
}

export function createOfficialVideoController({seasonPanel,generalPanel,fetcher=fetch,liveEnabled=location.hostname===CANONICAL_HOST,now=Date.now}){
  const panels={season:seasonPanel,tools:generalPanel};
  const entries=new Map();
  let page='',seasonTitle=null,snapshot=null,hasLiveSnapshot=false,confirmed=false,ready=false,pending=false,lastAttempt=null,lastSuccess=false;
  const seedUrl=new URL('../data/official-videos.json',import.meta.url);
  seedUrl.search=new URL(import.meta.url).search;
  function render(){
    const panel=panels[page];if(!panel)return;
    const body=panel.querySelector('[data-video-body]');
    const existing=entries.get(page);
    // Do not interrupt a video when a background refresh finishes.
    if(existing?.entry?.playing())return;
    const video=page==='season'?seasonVideoFor(snapshot,seasonTitle):snapshot?.general;
    const key=video?JSON.stringify([video,confirmed]):(ready?'empty':'loading')+seasonTitle;
    if(existing?.key===key)return;
    existing?.entry?.stop();
    if(!video){
      const message=!ready || (page==='season'&&seasonTitle===null)?'공식 영상을 확인하는 중입니다.':
        page==='season'?'현재 시즌의 공식 영상이 아직 확인되지 않았습니다.':'최신 일반 영상이 아직 확인되지 않았습니다.';
      const status=make('p',message);status.setAttribute('role','status');
      body.replaceChildren(status);entries.set(page,{key});return;
    }
    const entry=createVideoEntry(video,{confirmed,onClose:render});
    body.replaceChildren(entry.root);entries.set(page,{key,entry});
  }
  async function refresh(){
    if(!panels[page] || pending || lastAttempt!==null && now()-lastAttempt<(lastSuccess?REFRESH_MS:RETRY_MS))return;
    pending=true;lastAttempt=now();
    try{
      if(!snapshot){
        try{
          const seed=await readJson(seedUrl,fetcher);
          if(validSnapshot(seed))snapshot=seed;
        }catch{}
        ready=true;render();
      }
      if(liveEnabled){
        const result=await readJson('/api/official-videos',fetcher);
        if(!validSnapshot(result?.snapshot)||typeof result.stale!=='boolean')throw new Error('Invalid video data');
        // Cache refresh failures preserve the last confirmed result, without calling it current.
        if(!hasLiveSnapshot || Date.parse(result.snapshot.checkedAt)>=Date.parse(snapshot.checkedAt)){snapshot=result.snapshot;hasLiveSnapshot=true;}
        confirmed=!result.stale;lastSuccess=confirmed;
      }else lastSuccess=true;
    }catch{confirmed=false;lastSuccess=false;}
    finally{ready=true;pending=false;render();}
  }
  function showPage(next){
    if(page!==next){
      const old=entries.get(page);old?.entry?.stop();
      // Remove hidden thumbnails/player so revisiting a tab starts without audio.
      if(panels[page]){
        panels[page].querySelector('[data-video-body]').replaceChildren();
        entries.delete(page);
      }
    }
    page=next;
    if(panels[page]){render();void refresh();}
  }
  function setSeason(title,theme=""){
    seasonPanel.dataset.season=theme;
    if(seasonTitle!==title){
      seasonTitle=title;
      // A real season rollover should not continue playing a previous season.
      const old=entries.get('season');old?.entry?.stop();
      if(page==='season'){entries.delete('season');render();}
    }
  }
  return {showPage,setSeason,refresh};
}
