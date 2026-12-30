import {parseDeckCode} from './deck.js?v=dev';
// One paste control for the builder and the finder. Browsers may refuse to
// read the clipboard, so the text box is always the way that works.
export function setupPaste(getCards,use){
  const $=id=>document.getElementById(id),button=$('deck-paste'),box=$('deck-paste-box'),field=$('deck-code-input'),error=$('deck-error');
  const show=open=>{box.hidden=!open;button.setAttribute('aria-expanded',String(open));};
  const say=text=>{error.textContent=text;error.hidden=!text;};
  const load=text=>{
    try{const found=parseDeckCode(text,getCards());field.value='';show(false);say('');use(found);return true;}
    catch(err){say(err.message);return false;}
  };
  button.addEventListener('click',async()=>{
    if(!box.hidden){show(false);say('');return;}
    let text='';try{text=await navigator.clipboard.readText();}catch{}
    if(text.trim()){
      let known=true;try{parseDeckCode(text,getCards());}catch{known=false;}
      if(known)return void load(text);
    }
    show(true);field.focus();
  });
  $('deck-code-load').addEventListener('click',()=>{if(!load(field.value))field.focus();});
  field.addEventListener('paste',()=>setTimeout(()=>load(field.value)));
}
