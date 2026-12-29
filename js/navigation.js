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
