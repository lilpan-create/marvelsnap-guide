export function pageRoute(hash) {
  if (hash === '#season' || /^#season=\d{4}-\d{2}-\d{2}$/.test(hash)) return 'season';
  if (hash === '#guides' || hash.startsWith('#guides=') || ['#personal', '#starter'].includes(hash)) return 'guides';
  if (['#tools', '#external'].includes(hash)) return 'tools';
  return 'home';
}


export function seasonDateFromHash(hash) {
  const m=/^#season=(\d{4}-\d{2}-\d{2})$/.exec(hash);
  if(!m)return null;
  const date=new Date(m[1]+'T00:00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===m[1]?m[1]:null;
}

// Bottom tab order. A screen further right comes in from the right.
const TABS = ['home','season','guides','tools','personal'];
export const tabRoute = hash => hash === '#personal' ? 'personal' : pageRoute(hash);
// null: both hashes sit on the same screen, so there is nothing to turn.
export function turnDirection(from, to) {
  if (pageRoute(from) === pageRoute(to)) return null;
  return TABS.indexOf(tabRoute(to)) > TABS.indexOf(tabRoute(from)) ? 'next' : 'prev';
}
