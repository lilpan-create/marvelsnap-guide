// Counts this browser kept before the shared totals; still carried over by 내 저장 이동.
export const GUIDE_VIEW_PREFIX = 'marvelsnap-guide:v1:opens:';
export function isGuideOpen(event) {
  if (event.defaultPrevented || event.isTrusted === false) return false;
  return (event.type === 'click' && event.button === 0) ||
    (event.type === 'auxclick' && event.button === 1);
}
