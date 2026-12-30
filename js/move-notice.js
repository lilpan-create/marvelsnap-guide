import {NEW_SITE,isOldHost,servesVersion,newAddress,collectSaved,encodeSaved} from './move.js?v=dev';
// Shown only at an old address, and only once the new one serves this version or a later one.
async function ready(){
  const read=url=>fetch(url,{cache:'no-store'}).then(r=>r.ok?r.text():Promise.reject());
  const [here,there]=await Promise.all([read('./VERSION'),read(NEW_SITE+'VERSION')]);
  return servesVersion(here,there);
}
function notice(){
  const link=(text,href)=>{const a=document.createElement('a');a.textContent=text;a.href=href;return a;};
  const box=document.createElement('aside'),text=document.createElement('p'),go=link('새 주소로 가기','');
  box.className='move-notice';box.setAttribute('aria-label','주소 변경 안내');
  text.textContent='사이트 주소가 snapguide-kr.pages.dev로 바뀌었습니다.';
  go.addEventListener('click',()=>{go.href=newAddress(location);});go.href=newAddress(location);
  box.append(text,go);
  try{
    const data=collectSaved(localStorage);
    if(data.preferences?.bookmarks?.length||data.decks||data.collection){
      const move=link('저장한 내용 옮기기',NEW_SITE+'move.html');
      move.addEventListener('click',()=>{move.href=NEW_SITE+'move.html#data='+encodeSaved(collectSaved(localStorage));});box.append(move);
    }
  }catch{}
  document.querySelector('main').before(box);
}
if(isOldHost(location.hostname))ready().then(ok=>{if(ok)notice();}).catch(()=>{});
