// Archetypes as a grid of four; the chosen one opens its decks under its own row.
import {reveal} from './disclosures.js?v=dev';
// The order of the pictures in assets/archetypes.webp.
export const ART=['파괴','버리기','이동','지속','출현 콤보','버프','서퍼','좀비','탕노스·타노스','손패·생성','빅덱·4코','컨트롤·방해','오로라','망치','갤럭투스','세레브로','하이 에볼루셔너리','아리솀'];
export const COLUMNS=4;
// The last tile on the same row, so the list opens under the whole row.
export const rowEnd=(index,length)=>Math.min(length,(Math.floor(index/COLUMNS)+1)*COLUMNS)-1;
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!=null)node.textContent=txt;return node;};
// Each shelf brings its key, title, the count on its tile and the panel's heading; fill(shelf) gives the panel's contents.
export function archetypeGrid(shelves,fill,opened='',onOpen=()=>{}){
  const grid=el('div','kind-grid'),panel=el('div','kind-panel');panel.id='kind-panel';
  const tiles=shelves.map((shelf,i)=>{
    const tile=el('button','kind-tile'),at=ART.indexOf(shelf.title),name=el('span','kind-name');tile.type='button';tile.append(name);
    if(at>=0){const art=el('span','kind-art');art.style.setProperty('--at',at);art.setAttribute('aria-hidden','true');tile.append(art);}else tile.classList.add('is-wide');
    // Safari never breaks these names by itself, so the places are marked.
    shelf.title.replace(/·|에볼루/g,'$&\n').split('\n').forEach((part,n)=>name.append(...(n?[el('wbr')]:[]),part));
    if(shelf.title.includes('에볼루'))name.classList.add('is-long');
    tile.append(el('span','kind-count',shelf.count+'개'));tile.setAttribute('aria-label',shelf.label??shelf.heading);if(!shelf.count)tile.classList.add('is-none');
    tile.addEventListener('click',()=>show(tile.getAttribute('aria-expanded')==='true'?-1:i,true));return tile;
  });
  function show(index,tapped){
    // Measured first: a long list closing above must not move the tapped tile.
    const top=tiles[index]?.getBoundingClientRect().top;
    tiles.forEach((tile,i)=>{tile.setAttribute('aria-expanded',String(i===index));if(i===index)tile.setAttribute('aria-controls',panel.id);else tile.removeAttribute('aria-controls');});
    const shelf=shelves[index];onOpen(shelf?.key??'');
    if(!shelf){panel.remove();return;}
    const close=el('button','kind-close',shelf.title+' 접기');close.type='button';
    close.addEventListener('click',()=>{show(-1);tiles[index].focus({preventScroll:true});tiles[index].scrollIntoView({block:'center'});});
    panel.replaceChildren(el('h3','',shelf.heading),...fill(shelf),close);
    tiles[rowEnd(index,tiles.length)].after(panel);
    if(tapped){scrollBy({top:tiles[index].getBoundingClientRect().top-top,behavior:'instant'});reveal(panel);}
  }
  grid.append(...tiles);show(shelves.findIndex(s=>s.key===opened));return grid;
}
