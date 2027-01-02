import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCardDetailModal} from '../js/card-detail-modal.js';

// A small DOM double exercises the actual controller. Native dialog rendering,
// focus trapping, and responsive layout still require a real browser.
function fixture(desktop=true){
  let focused=null;
  class Node{
    constructor(tag,cls='',text=''){
      this.tag=tag;this.cls=cls;this.text=text;this.children=[];this.dataset={};
      this.attrs=new Map();this.events=new Map();this.open=false;this.isConnected=true;
      this.classList={contains:c=>cls.split(' ').includes(c)};
      if(tag==='dialog'){this.showModal=()=>{this.open=true;};this.close=()=>{this.open=false;};}
    }
    append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
    after(node){this.sibling=node;}
    replaceChildren(...nodes){this.children=[];this.append(...nodes);}
    setAttribute(k,v){this.attrs.set(k,v);}
    removeAttribute(k){this.attrs.delete(k);}
    addEventListener(k,fn,capture){this.events.set(k,{fn,capture});}
    fire(k,e={}){this.events.get(k)?.fn(e);}
    focus(){focused=this;}
    getBoundingClientRect(){return {left:100,top:100,right:900,bottom:700};}
    closest(k){return k==='summary'?(this.tag==='summary'?this:this.parentElement?.closest(k)):null;}
    querySelector(k){return this.querySelectorAll(k)[0]??null;}
    querySelectorAll(k){
      const all=this.children.flatMap(n=>[n,...n.descendants()]);
      if(k==='.book-card > .book-detail')return all.filter(n=>n.classList.contains('book-detail')&&n.parentElement.classList.contains('book-card'));
      if(k==='.book-name h2')return all.filter(n=>n.tag==='h2'&&n.parentElement.classList.contains('book-name'));
      if(k==='summary')return all.filter(n=>n.tag==='summary');
      if(k==='.card-decks')return all.filter(n=>n.classList.contains('card-decks'));
      if(k==='.book-detail:not(.card-decks)')return all.filter(n=>n.classList.contains('book-detail')&&!n.classList.contains('card-decks'));
      return [];
    }
    descendants(){return this.children.flatMap(n=>[n,...n.descendants()]);}
  }
  const el=(...a)=>new Node(...a);
  const list=el('div','book-list'),data={id:'A'},renderCard=c=>{
    const card=el('article','book-card');card.dataset.cardId=c.id;
    const name=el('div','book-name');name.append(el('h2','','카드 A'));
    const strategy=el('details','book-detail');strategy.append(el('summary','','전략 정보'));
    const decks=el('details','book-detail card-decks');decks.append(el('summary','','추천 덱'));
    decks.fill=()=>{decks.filled=true;};
    card.append(name,strategy,decks);return card;
  };
  const card=renderCard(data);list.append(card);
  const strategy=card.querySelector('.book-detail:not(.card-decks)'),decks=card.querySelector('.card-decks');
  const media={matches:desktop,addEventListener(k,fn){this.change=fn;}};
  const controller=createCardDetailModal({list,findCard:id=>id===data.id?data:null,renderCard,el,desktopFolds:media});
  const click=fold=>{
    const e={target:fold.querySelector('summary'),preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};
    list.fire('click',e);return e;
  };
  return {list,card,strategy,decks,media,controller,click,focus:()=>focused};
}

test('PC opens only the requested fold in a separately rendered native dialog',()=>{
  const {list,card,strategy,decks,controller,click,focus}=fixture();
  controller.sync();
  assert.equal(strategy.querySelector('summary').attrs.get('aria-haspopup'),'dialog');
  assert.equal(list.events.get('click').capture,true);
  const e=click(strategy);assert.ok(e.prevented&&e.stopped);
  assert.equal(controller.dialog.open,true);
  const copy=controller.body.children[0];assert.notEqual(copy,card);
  assert.equal(copy.querySelector('.book-detail:not(.card-decks)').open,true);
  assert.equal(copy.querySelector('.card-decks').open,false);
  assert.equal(strategy.open,false);assert.equal(decks.open,false);
  assert.equal(list.children[0],card);
  assert.equal(focus().cls,'book-modal-close');
  controller.close();assert.equal(focus(),strategy.querySelector('summary'));
  click(decks);
  const modalDecks=controller.body.children[0].querySelector('.card-decks');
  assert.equal(modalDecks.open,true);assert.equal(modalDecks.filled,true);
  assert.equal(decks.filled,undefined);assert.equal(decks.open,false);
});

test('close button, native cancel and backdrop close without changing the source card',()=>{
  const {strategy,controller,click,focus}=fixture();
  for(const close of [
    ()=>controller.dialog.children[0].children[0].fire('click'),
    ()=>{let prevented=false;controller.dialog.fire('cancel',{preventDefault(){prevented=true;}});assert.equal(prevented,true);},
    ()=>{const e={target:controller.dialog,clientX:1,clientY:1};controller.dialog.fire('pointerdown',e);controller.dialog.fire('click',e);}
  ]){
    click(strategy);assert.equal(controller.dialog.open,true);close();
    assert.equal(controller.dialog.open,false);assert.equal(controller.body.children.length,0);
    assert.equal(focus(),strategy.querySelector('summary'));assert.equal(strategy.open,false);
  }
  click(strategy);
  const inside={target:controller.dialog,clientX:200,clientY:200};
  controller.dialog.fire('pointerdown',inside);controller.dialog.fire('click',inside);
  assert.equal(controller.dialog.open,true);
});

test('mobile preserves native disclosure, breakpoint transition clears desktop modal',()=>{
  const {strategy,decks,media,controller,click}=fixture(false);
  strategy.open=true;decks.open=true;controller.sync();
  assert.equal(strategy.open,true);assert.equal(decks.open,true);
  assert.equal(click(strategy).prevented,undefined);assert.equal(controller.dialog.open,false);
  media.matches=true;media.change();assert.equal(strategy.open,false);assert.equal(decks.open,false);
  click(decks);assert.equal(controller.dialog.open,true);
  media.matches=false;media.change();assert.equal(controller.dialog.open,false);
  assert.equal(decks.querySelector('summary').attrs.has('aria-haspopup'),false);
  assert.equal(click(decks).prevented,undefined);
});

test('modal visual rules use exactly the existing desktop breakpoint and keep body scroll local',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const css=read('css/cards.css').split('/* PC-only detail dialog.')[1],js=read('js/card-detail-modal.js');
  assert.match(js,/matchMedia\('\(width > 50rem\)'\)/);
  assert.match(css,/@media \(width > 50rem\)/);
  assert.match(css,/max-height:85dvh/);
  assert.match(css,/\.book-modal-body\s*\{[^}]*overflow:auto/);
  assert.match(css,/\.book-modal\[open\]\) \{ overflow-y:hidden;/);
  assert.match(read('js/cards-page.js'),/from '\.\/card-detail-modal\.js\?v=dev'/);
});
