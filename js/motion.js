// Small touches shared by every page. Nothing here is needed for the page to work.
const EASE = 'cubic-bezier(.23,1,.32,1)';
const calm = matchMedia('(prefers-reduced-motion:reduce)');

function reveal(element) {
  if (!element?.animate || element.hidden) return;
  // Very long lists only fade; moving them costs too much on a phone.
  const still = calm.matches || element.offsetHeight > innerHeight * 3;
  element.animate(still ? [{opacity:0},{opacity:1}] : [{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}], {duration:180,easing:EASE});
}

// Opening eases in, closing is instant. Runs after the page's own click handlers.
document.addEventListener('click', event => {
  const summary = event.target.closest?.('summary');
  if (summary) {
    const box = summary.parentElement;
    if (!box.open) setTimeout(() => { if (box.open) for (const child of box.children) if (child !== summary) reveal(child); });
    return;
  }
  const button = event.target.closest?.('button[aria-controls][aria-expanded="true"]');
  if (button) reveal(document.getElementById(button.getAttribute('aria-controls')));
});

// The button itself says that the copy worked, then returns to its label.
const labels = new WeakMap();
export function showDone(button, text = '✓ 복사됨') {
  if (!button) return;
  const before = labels.get(button) ?? {label:button.textContent,width:button.style.minWidth};
  clearTimeout(before.timer);
  button.style.minWidth = button.offsetWidth + 'px';
  button.textContent = text;
  button.dataset.done = '';
  before.timer = setTimeout(() => {
    button.textContent = before.label; button.style.minWidth = before.width; delete button.dataset.done; labels.delete(button);
  }, 1400);
  labels.set(button, before);
}

export function pop(element) {
  if (!element?.animate || calm.matches) return;
  element.animate([{transform:'scale(1)'},{transform:'scale(1.18)'},{transform:'scale(1)'}], {duration:220,easing:EASE});
}
