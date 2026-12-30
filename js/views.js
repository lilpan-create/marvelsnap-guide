// Shared visit and guide view counts. Each browser counts once a day per item.
// Any failure leaves the page as it is, just without the numbers.
export const COUNT_HOST = 'snapguide-kr.pages.dev';
const API = '/api/views', KEY = 'marvelsnap-guide:v1:counted';
const koreaDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

// Marks an item as counted today; false when it already was, or when it cannot be remembered.
export function claim(item, storage, day = koreaDay()) {
  try {
    let saved; try { saved = JSON.parse(storage.getItem(KEY)); } catch { saved = null; }
    const items = saved?.day === day && Array.isArray(saved.items) ? saved.items : [];
    if (items.includes(item)) return false;
    storage.setItem(KEY, JSON.stringify({ day, items: [...items, item] }));
    return true;
  } catch { return false; }
}
const live = () => typeof location !== 'undefined' && location.hostname === COUNT_HOST;
const storage = () => { try { return window.localStorage; } catch { return null; } };
const send = body => fetch(API, { method: 'POST', body: JSON.stringify(body), keepalive: true }).catch(() => null);

// True once the server has counted this open.
export async function countGuide(id) {
  return live() && claim('guide:' + id, storage()) ? Boolean((await send({ guide: id }))?.ok) : false;
}
// Most opened first, each guide once; ties keep the usual order.
export const bySeen = (items, seen) => [...new Map(items.map(item => [item.id, item])).values()]
  .sort((a, b) => (seen[b.id] ?? 0) - (seen[a.id] ?? 0));
export async function readCounts() {
  if (!live()) return null;
  try { const response = await fetch(API); return response.ok ? await response.json() : null; } catch { return null; }
}
export const visited = live() && claim('visit', storage()) ? send({ visit: true }) : Promise.resolve();
