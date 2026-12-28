// A device-local count of activated original-article links, not public views.
export const GUIDE_VIEW_PREFIX = 'marvelsnap-guide:v1:opens:';
const MAX = Number.MAX_SAFE_INTEGER;
const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(id);
const increment = n => Math.min(MAX, n + 1);
function parseCount(raw) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return 0;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}
export function isGuideOpen(event) {
  if (event.defaultPrevented || event.isTrusted === false) return false;
  return (event.type === 'click' && event.button === 0) ||
    (event.type === 'auxclick' && event.button === 1);
}
export function createGuideViews(getStorage = () => window.localStorage) {
  let persistent = true;
  const session = new Map();
  function read(id) {
    if (!validId(id)) return { count: 0, persistent: false };
    if (persistent) {
      try {
        return { count: parseCount(getStorage().getItem(GUIDE_VIEW_PREFIX + id)), persistent: true };
      } catch { persistent = false; }
    }
    return { count: session.get(id) ?? 0, persistent: false };
  }
  function record(id) {
    if (!validId(id)) return read(id);
    const previous = read(id);
    session.set(id, increment(session.get(id) ?? 0));
    if (previous.persistent) {
      try {
        const count = increment(previous.count);
        getStorage().setItem(GUIDE_VIEW_PREFIX + id, String(count));
        return { count, persistent: true };
      } catch { persistent = false; }
    }
    return read(id);
  }
  return { read, record, isPersistent: () => persistent };
}
export const guideViewLabel = ({count, persistent}) =>
  (persistent ? '내 열람 ' : '이 탭 ') + count.toLocaleString('ko-KR') + '회';
