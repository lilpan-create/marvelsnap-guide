import {DECK_SIZE,parseDeckCode} from './deck.js?v=dev';
// Ignore copy/paste-only invisible characters and repair whitespace inside a
// standalone Base64 string. Never rewrite a card token or guess a card ID.
export function resolvePaste(value,cards){
  let text=String(value??'').replaceAll('\\n','\n').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'');
  if(/^[A-Za-z0-9+/=\s]+$/.test(text))text=text.replace(/\s/g,'');
  const result=parseDeckCode(text,cards);
  const share=/#deck=([\w.-]+)/.exec(text)?.[1].split('.');
  // A deliberately shared unfinished deck needs no warning. Keep all known
  // cards from incomplete game codes without guessing unresolved IDs.
  const sharedExactly=share?.length===result.ids.length&&share.every((id,i)=>id.toLowerCase()===result.ids[i].toLowerCase());
  if(result.missing||result.ids.length!==DECK_SIZE&&!sharedExactly){
    return {...result,warning:'신규카드/코드 길이 문제로 온전히 불러오지 못했습니다.'};
  }
  return result;
}

// One paste control for the builder and the finder. Browsers may refuse to
// read the clipboard, so the text box is always the way that works.
export function setupPaste(getCards,use){
  const $=id=>document.getElementById(id),button=$('deck-paste'),box=$('deck-paste-box'),field=$('deck-code-input'),error=$('deck-error');
  const show=open=>{box.hidden=!open;button.setAttribute('aria-expanded',String(open));};
  const say=text=>{error.textContent=text;error.hidden=!text;};
  const load=text=>{
    try{const found=resolvePaste(text,getCards());field.value='';show(false);say('');use(found);// The finder prints the warning on the pasted deck itself.
      if(found.warning&&$('deck-panel')){say(found.warning);error.scrollIntoView({block:'center'});}return true;}
    catch(err){say(err.message);return false;}
  };
  button.addEventListener('click',async()=>{
    if(!box.hidden){show(false);say('');return;}
    let text='';try{text=await navigator.clipboard.readText();}catch{}
    if(text.trim()){
      field.value=text;
      if(load(text))return;
      // Keep the rejected clipboard text visible so the user can correct it.
      show(true);field.focus();return;
    }
    show(true);field.focus();
  });
  $('deck-code-load').addEventListener('click',()=>{if(!load(field.value))field.focus();});
  field.addEventListener('paste',()=>setTimeout(()=>load(field.value)));
}
