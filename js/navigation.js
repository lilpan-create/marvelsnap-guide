export function pageRoute(hash) {
  if (hash === '#guides' || hash.startsWith('#guides=') || ['#personal', '#starter'].includes(hash)) return 'guides';
  if (['#tools', '#external'].includes(hash)) return 'tools';
  return 'home';
}

