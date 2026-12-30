import { normalize } from './search.js?v=dev';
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
export function siteMatches(query, { cards = [], decks = [], modes = [], events = [] }) {
  const q = compact(query);
  if (q.length < (/\p{Script=Hangul}/u.test(q) ? 2 : 3)) return [];
  const card = best(cards, c => rank([c.nameKo, c.nameEn, ...(c.aliases ?? [])], q));
  // A deck counts when its name fits, or when it holds the card that was typed.
  const named = new Set(card.filter(c => rank([c.nameKo, c.nameEn, ...(c.aliases ?? [])], q) < 2).slice(0, 3).map(c => c.id));
  const deck = best(decks, d => rank([d.name, d.archetype], q) ?? (d.cards.some(id => named.has(id)) ? 3 : null));
  const seen = new Set();
  const event = best(events, e => rank([e.title, e.titleEn], q)).filter(e => !seen.has(e.title) && seen.add(e.title));
  return [['카드', card], ['덱', deck], ['모드', best(modes, m => rank([m.name, m.nameEn], q))], ['일정', event]]
    .filter(([, items]) => items.length).map(([title, items]) => ({ title, total: items.length, items: items.slice(0, LIMIT) }));
}
