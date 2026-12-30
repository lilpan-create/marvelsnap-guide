// What a tap opens settles in from just above. Closing, page load, search and
// the calendar's own refresh stay instant.
export function reveal(element) {
  if (!element?.animate) return;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  element.animate([{ opacity:0, transform:still ? 'none' : 'translateY(-8px)' }, { opacity:1, transform:'none' }],
    { duration:200, easing:'cubic-bezier(.23,1,.32,1)' });
}

// Folding state is scoped to the current page. Rendering a category again
// must not lose the user's choices for the other categories.
export function createFoldState(startsClosed = () => false) {
  const chosen = new Map();
  return {
    isClosed: key => chosen.get(key) ?? startsClosed(key),
    setClosed(key, value) { chosen.set(key, value); }
  };
}

export function bindFold(button, panel, state, key, title) {
  const sync = () => {
    const closed = state.isClosed(key);
    panel.hidden = closed;
    button.textContent = closed ? '펼치기' : '접기';
    button.setAttribute('aria-expanded', String(!closed));
    button.setAttribute('aria-label', title + (closed ? ' 펼치기' : ' 접기'));
  };
  const setClosed = value => { state.setClosed(key, value); sync(); };
  button.addEventListener('click', () => {
    setClosed(!state.isClosed(key));
    if (!panel.hidden) reveal(panel);
  });
  button.hidden = false;
  sync();
  return { setClosed, sync };
}

// Mouse preview does not move the grid. Clicking the explicit button pins the
// text inline; no pointer hover is required for touch or keyboard operation.
export function bindDescription(card, anchor, button, description, title) {
  let over = false, focused = false, pinned = false, suppressed = false;
  const sync = () => {
    const visible = pinned || (!suppressed && (over || focused));
    description.hidden = !visible;
    description.classList.toggle('description-preview', visible && !pinned);
    description.classList.toggle('description-pinned', pinned);
    card.classList.toggle('has-description-preview', visible && !pinned);
    button.setAttribute('aria-expanded', String(visible));
    button.textContent = pinned ? '접기' : visible ? '고정' : '설명';
    button.setAttribute('aria-label', (pinned ? '설명 접기' : visible ? '설명 고정' : '세부 설명') + ': ' + title);
  };
  const dismiss = () => { pinned = false; suppressed = true; sync(); };
  card.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    over = true; suppressed = false; sync();
  });
  card.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    over = false;
    if (!focused) suppressed = false;
    sync();
  });
  anchor.addEventListener('focus', () => {
    if (!anchor.matches(':focus-visible')) return;
    focused = true; suppressed = false; sync();
  });
  anchor.addEventListener('blur', () => {
    focused = false;
    if (!over) suppressed = false;
    sync();
  });
  button.addEventListener('click', () => {
    if (pinned) dismiss();
    else {
      const wasHidden = description.hidden;
      pinned = true; suppressed = false; sync();
      if (wasHidden) reveal(description);
    }
  });
  card.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !description.hidden) {
      dismiss(); event.preventDefault();
    }
  });
  sync();
  return { dismiss };
}
