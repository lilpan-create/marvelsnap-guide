import { normalize } from './search.js?v=dev';
import { calendarRange, eventState, knownInstant } from './calendar.js?v=dev';
// One query over cards, decks, modes and events. Guides keep their own list.
const compact = value => normalize(String(value ?? '')).replace(/[^\p{L}\p{N}]/gu, '');
const LIMIT = 5;

// 0: same name, 1: starts with it, 2: contains it, null: no match.
function rank(names, q) {
  const found = names.filter(Boolean).map(compact).map(name => name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : null).filter(n => n !== null);
  return found.length ? Math.min(...found) : null;
}
function best(items, score) {
  return items.map((item, index) => ({ item, index, score: score(item) })).filter(row => row.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index).map(row => row.item);
}
export const SITE_SEARCH_LIMIT = LIMIT;
export function siteMatches(query, { cards = [], decks = [], modes = [], events = [] }, { now = Date.now(), limit = LIMIT } = {}) {
  const q = compact(query);
  if (q.length < (/\p{Script=Hangul}/u.test(q) ? 2 : 3)) return [];
  const card = best(cards, c => rank([c.nameKo, c.nameEn, ...(c.aliases ?? [])], q));
  // A deck counts when its name fits, or when it holds the card that was typed.
  const named = new Set(card.filter(c => rank([c.nameKo, c.nameEn, ...(c.aliases ?? [])], q) < 2).slice(0, 3).map(c => c.id));
  const deck = best(decks, d => rank([d.name, d.archetype], q) ?? (d.cards.some(id => named.has(id)) ? 3 : null));
  const seen = new Set();
  const states = { active: 0, upcoming: 1, unknown: 2, ended: 3 };
  // Same title does not imply same occurrence. Keep its registered date and ID.
  const event = best(events, e => rank([e.title, e.titleEn], q)).filter(e => {
    const key = e.id || JSON.stringify([e.title, ...calendarRange(e)]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => {
    const as = eventState(a, now), bs = eventState(b, now);
    const status = states[as] - states[bs];
    if (status) return status;
    const relevance = rank([a.title, a.titleEn], q) - rank([b.title, b.titleEn], q);
    if (relevance) return relevance;
    const when = e => (knownInstant(as === 'active' || as === 'ended' ? e.endsAt : e.startsAt)
      ?? Date.parse(calendarRange(e)[as === 'active' || as === 'ended' ? 1 : 0] + 'T00:00:00+09:00'));
    return (as === 'ended' ? when(b) - when(a) : when(a) - when(b)) || 0;
  });
  return [['카드', card], ['덱', deck], ['모드', best(modes, m => rank([m.name, m.nameEn], q))], ['일정', event]]
    .filter(([, items]) => items.length).map(([title, items]) => ({ title, total: items.length, items: items.slice(0, limit) }));
}
