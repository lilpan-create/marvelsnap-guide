import { STORAGE_KEY, readPreferences, writePreferences } from './preferences.js?v=110';

// Same preference record as the guide; read the latest bookmarks/recent before
// writing only a changed theme. If storage fails, retain the in-tab theme.
export function bindToolTheme({ root, button, read = readPreferences, write = writePreferences, listen }) {
  let theme = root.dataset.theme === 'light' ? 'light' : 'dark';
  function render() {
    root.dataset.theme = theme;
    button.textContent = theme === 'light' ? '어두운 테마' : '밝은 테마';
    button.setAttribute('aria-label', button.textContent);
    button.hidden = false;
  }
  function sync() {
    const loaded = read();
    if (loaded.available) theme = loaded.state.theme;
    render();
  }
  sync();
  button.addEventListener('click', () => {
    const latest = read();
    theme = theme === 'light' ? 'dark' : 'light';
    if (latest.available) write({ ...latest.state, theme });
    render();
  });
  listen('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) sync();
  });
  listen('pageshow', sync);
}
if (typeof document !== 'undefined') {
  const button = document.getElementById('theme-toggle');
  if (button) bindToolTheme({
    root: document.documentElement, button, listen: (...args) => window.addEventListener(...args)
  });
}
