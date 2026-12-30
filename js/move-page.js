import {parseCatalog} from './cards.js?v=dev';
import {NEW_SITE,OLD_HOST,OLD_PATH,isOldHost,collectSaved,decodeSaved,readSaved,savedCounts,hasSaved,mergeSaved,writeSaved} from './move.js?v=dev';
const $=id=>document.getElementById(id);
const say=text=>{$('move-text').textContent=text;};
async function start(){
  const data=decodeSaved(location.hash);
  // The saved data should not stay in the address bar or the history.
  if(location.hash)history.replaceState(null,'',location.pathname);
  if(!data){say('옮길 내용이 없습니다. 옛 주소에서 "저장한 내용 옮기기"를 누르면 이 화면으로 이어집니다.');$('move-old').hidden=false;return;}
  try{
    const res=await fetch('./data/cards.json?v=dev');if(!res.ok)throw Error();
    const {cards}=parseCatalog(await res.json(),{published:true}),there=readSaved(data,cards);
    if(!hasSaved(there)){say('옛 주소에 저장한 내용이 없습니다.');return;}
    const n=savedCounts(there);
    say('옛 주소에 저장한 내용입니다. 이 주소에 이미 있는 내용은 그대로 두고 더합니다.');
    $('move-list').replaceChildren(...[['즐겨찾기',n.bookmarks,'개'],['덱',n.decks,'개'],['내 카드',n.cards,'장'],['최근 열람',n.recent,'개']].filter(r=>r[1]).map(([name,count,unit])=>{const li=document.createElement('li');li.textContent=name+' '+count+unit;return li;}));
    $('move-list').hidden=false;$('move-run').hidden=false;
    $('move-run').addEventListener('click',()=>{
      try{writeSaved(localStorage,mergeSaved(readSaved(collectSaved(localStorage),cards),there));}
      catch{say('이 브라우저에 저장하지 못했습니다. 비공개 창이라면 일반 창에서 다시 시도해 주세요.');return;}
      say('모두 옮겼습니다. 앞으로는 이 주소를 이용해 주세요.');$('move-run').hidden=true;$('move-list').hidden=true;$('move-home').hidden=false;$('move-home').focus();
    });
  }catch{say('카드 자료를 열 수 없습니다. 옛 주소에서 다시 눌러 주세요.');$('move-old').hidden=false;}
}
$('move-old').href='https://'+OLD_HOST+OLD_PATH;
if(isOldHost(location.hostname))location.replace(NEW_SITE+'move.html'+location.hash);else start();
