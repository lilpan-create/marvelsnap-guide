// A temporary greeting; no assets or storage access outside the campaign.
export const START = Date.parse('2027-01-01T00:00:00+09:00');
export const END = Date.parse('2027-01-04T00:00:00+09:00');
export const STORAGE_KEY = 'marvelsnap-guide:v1:newyear-2027';

export function koreaDay(now) {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function inCampaign(now) {
  return Number.isFinite(now) && now >= START && now < END;
}

export function isHome(hash) {
  return hash === '' || hash === '#home';
}

export function parseGreetingState(value) {
  try {
    const state = JSON.parse(value);
    if (state && typeof state === 'object' && !Array.isArray(state)) {
      return {lastShown: typeof state.lastShown === 'string' ? state.lastShown : '',
        dismissed: state.dismissed === true};
    }
  } catch {}
  return {lastShown: '', dismissed: false};
}

export function mayShow(now, hash, state) {
  return inCampaign(now) && isHome(hash) && !state.dismissed && state.lastShown !== koreaDay(now);
}

export function markShown(now, state) {
  return {...state, lastShown: koreaDay(now)};
}

// A denied/quota-limited persistent store falls back to session storage.
// If neither store is writable, do not display a popup that would recur.
export function writableStorage(host) {
  for (const key of ['localStorage', 'sessionStorage']) {
    try {
      const storage = host[key];
      const probe = STORAGE_KEY + ':probe';
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return storage;
    } catch {}
  }
  return null;
}

export function installGreeting(host = window, doc = document) {
  let pending = false;
  let dialog = null;
  let expiryTimer = null;
  let stopped = false;
  const clock = () => Date.now();

  function dismiss() {
    if (dialog?.open) dialog.close();
  }
  function closeIfOutOfScope() {
    if (dialog && (!inCampaign(clock()) || !isHome(host.location.hash))) dismiss();
  }
  function readState(storage) {
    return parseGreetingState(storage.getItem(STORAGE_KEY));
  }
  function stopListening() {
    if (stopped) return;
    stopped = true;
    host.removeEventListener('hashchange', onNavigation);
    host.removeEventListener('pageshow', onNavigation);
    doc.removeEventListener('visibilitychange', onVisibility);
    if (expiryTimer !== null) host.clearTimeout(expiryTimer);
    expiryTimer = null;
  }

  async function maybeShow() {
    const now = clock();
    if (now >= END) { closeIfOutOfScope(); stopListening(); return; }
    if (pending || dialog || !inCampaign(now) || !isHome(host.location.hash) || doc.hidden ||
        typeof host.HTMLDialogElement !== 'function') return;
    const storage = writableStorage(host);
    if (!storage) return;
    let state;
    try { state = readState(storage); } catch { return; }
    if (!mayShow(now, host.location.hash, state)) return;

    pending = true;
    const image = doc.createElement('img');
    image.alt = '';
    image.width = 880;
    image.height = 495;
    image.className = 'ny27-image';
    try {
      // Load only after the date, route and per-browser checks pass.
      const loaded = new Promise((resolve, reject) => {
        image.addEventListener('load', resolve, {once:true});
        image.addEventListener('error', reject, {once:true});
      });
      image.src = new URL('../assets/events/newyear-2027.webp?v=dev', import.meta.url).href;
      const brushReady = doc.fonts?.load('400 40px FestiveBrush2027', '새해 복 많이 받으세요!2027년에도 즐스냅!');
      await Promise.all([loaded, brushReady]);
      if (doc.hidden || stopped || dialog) return;
      state = readState(storage);
      const showAt = clock();
      if (!mayShow(showAt, host.location.hash, state)) return;
      const next = markShown(showAt, state);
      const previousFocus = doc.activeElement;
      const modal = doc.createElement('dialog');
      modal.className = 'ny27-dialog';
      modal.setAttribute('aria-labelledby', 'ny27-title');
      modal.innerHTML = '<div class="ny27-art"><h2 class="ny27-title" id="ny27-title"><span>새해 복 많이</span><span>받으세요!</span></h2><p class="ny27-subtitle">2027년에도 즐스냅!</p></div><div class="ny27-controls"><label class="ny27-optout"><input type="checkbox">다시 보지 않기</label><button class="ny27-close" type="button" autofocus>닫기</button></div>';
      modal.querySelector('.ny27-art').prepend(image);
      const checkbox = modal.querySelector('input');
      const closeButton = modal.querySelector('button');
      closeButton.addEventListener('click', () => modal.close());
      modal.addEventListener('close', () => {
        if (checkbox.checked) {
          try { storage.setItem(STORAGE_KEY, JSON.stringify({...readState(storage), dismissed:true})); } catch {}
        }
        doc.documentElement.classList.remove('ny27-open');
        if (expiryTimer !== null) host.clearTimeout(expiryTimer);
        expiryTimer = null;
        modal.remove();
        dialog = null;
        if (previousFocus && previousFocus !== doc.body && previousFocus.isConnected) previousFocus.focus({preventScroll:true});
        else doc.getElementById('main')?.focus({preventScroll:true});
        if (clock() >= END) stopListening();
      }, {once:true});
      doc.body.append(modal);
      try {
        modal.showModal();
        // If saving fails after the probe, close rather than repeatedly interrupt.
        storage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        if (modal.open) modal.close();
        else modal.remove();
        return;
      }
      dialog = modal;
      doc.documentElement.classList.add('ny27-open');
      expiryTimer = host.setTimeout(closeIfOutOfScope, Math.max(0, END - clock()));
    } catch {
      // A blocked/missing seasonal asset must not affect the main site.
    } finally { pending = false; }
  }
  function onNavigation() {
    closeIfOutOfScope();
    void maybeShow();
  }
  function onVisibility() {
    if (!doc.hidden) onNavigation();
  }

  // Do not register anything once the holiday is over.
  if (clock() >= END) return;
  host.addEventListener('hashchange', onNavigation);
  host.addEventListener('pageshow', onNavigation);
  doc.addEventListener('visibilitychange', onVisibility);
  void maybeShow();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') installGreeting();
