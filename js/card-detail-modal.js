// The existing 50rem shell breakpoint keeps the mobile disclosure unchanged.
export function createCardDetailModal({list,findCard,renderCard,el,desktopFolds=matchMedia('(width > 50rem)')}){
  const modal=el('dialog','book-modal'),modalBar=el('div','book-modal-bar'),modalBody=el('div','book-modal-body'),modalClose=el('button','book-modal-close','닫기 ×');
  modal.id='book-detail-modal';modal.setAttribute('aria-labelledby','book-modal-card-name');
  modalClose.type='button';modalClose.autofocus=true;modalClose.setAttribute('aria-label','카드 상세 닫기');
  modalBar.append(modalClose);modal.append(modalBar,modalBody);list.after(modal);
  const useModal=()=>desktopFolds.matches&&typeof modal.showModal==='function';
  let modalTrigger=null,backdropPress=false;
  function closeModal(){
    if(!modal.open)return;
    modal.close();modalBody.replaceChildren();
    const trigger=modalTrigger;modalTrigger=null;backdropPress=false;
    if(trigger?.isConnected)trigger.focus({preventScroll:true});
  }
  function showModalFor(card,trigger){
    const c=findCard(card.dataset.cardId);
    if(!c||!useModal())return;
    closeModal();
    const detailCard=renderCard(c);
    detailCard.querySelector('.book-name h2').id='book-modal-card-name';
    const selector=trigger.parentElement.classList.contains('card-decks')?'.card-decks':'.book-detail:not(.card-decks)';
    const fold=detailCard.querySelector(selector);
    if(fold){fold.fill?.();fold.open=true;}
    modalBody.replaceChildren(detailCard);modalTrigger=trigger;
    modal.showModal();modalBody.scrollTop=0;modalClose.focus({preventScroll:true});
  }
  function syncDesktopFolds(){
    const desktop=useModal();
    for(const fold of list.querySelectorAll('.book-card > .book-detail')){
      const summary=fold.querySelector('summary');
      if(desktop){fold.open=false;summary.setAttribute('aria-haspopup','dialog');summary.setAttribute('aria-controls',modal.id);}
      else{summary.removeAttribute('aria-haspopup');summary.removeAttribute('aria-controls');}
    }
  }
  modalClose.addEventListener('click',closeModal);
  modal.addEventListener('cancel',event=>{event.preventDefault();closeModal();});
  function outsideModal(event){
    const rect=modal.getBoundingClientRect();
    return event.target===modal&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom);
  }
  modal.addEventListener('pointerdown',event=>{backdropPress=outsideModal(event);});
  modal.addEventListener('click',event=>{if(backdropPress&&outsideModal(event))closeModal();backdropPress=false;});
  desktopFolds.addEventListener('change',()=>{closeModal();syncDesktopFolds();});
  // Capture before deckFold's lazy fill and the shared inline reveal listener.
  list.addEventListener('click',event=>{
    if(!useModal())return;
    const summary=event.target.closest('summary'),fold=summary?.parentElement,card=fold?.parentElement;
    if(!fold?.classList.contains('book-detail')||!card?.classList.contains('book-card'))return;
    event.preventDefault();event.stopPropagation();showModalFor(card,summary);
  },true);
  return {dialog:modal,body:modalBody,enabled:useModal,show:showModalFor,close:closeModal,sync:syncDesktopFolds};
}
