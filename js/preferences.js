export const STORAGE_KEY = 'marvelsnap-guide:v1:preferences';
export const MAX_RECENT = 10;

const uniqueIds = value => Array.isArray(value)
  ? [...new Set(value.filter(id => typeof id === 'string' && id.length > 0))] : [];

export function normalizePreferences(value) {
  return {
    bookmarks: uniqueIds(value?.bookmarks),
    recent: uniqueIds(value?.recent).slice(0, MAX_RECENT),
    theme: value?.theme === 'light' ? 'light' : 'dark'
  };
}

export function readPreferences(getStorage = () => window.localStorage) {
  try {
    const raw = getStorage().getItem(STORAGE_KEY);
    let value;
    try { value = JSON.parse(raw); } catch { value = null; }
    return { state: normalizePreferences(value), available: true };
  } catch {
    return { state: normalizePreferences(null), available: false };
  }
}

export function writePreferences(state, getStorage = () => window.localStorage) {
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify(normalizePreferences(state)));
    return true;
  } catch { return false; }
}

export function toggleBookmark(state, id) {
  return { ...state, bookmarks: state.bookmarks.includes(id)
    ? state.bookmarks.filter(value => value !== id) : [id, ...state.bookmarks] };
}

export function recordRecent(state, id) {
  return { ...state, recent: [id, ...state.recent.filter(value => value !== id)].slice(0, MAX_RECENT) };
}
