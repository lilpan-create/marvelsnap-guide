// What the operator page works out from the public data. No DOM here.
import { parseDeckCode } from './deck.js?v=dev';
import { addCivilDays, dateNumber, koreaDate, kstStart } from './calendar.js?v=dev';

export function recentDays(days, today, count = 14) {
  return Array.from({ length: count }, (_, i) => addCivilDays(today, i - count + 1)).map(day => ({ day, n: days[day] ?? 0 }));
}
// Things that go stale by themselves, with the reason to look at each.
export function openChecks({ season, decks, updates, weekly, cards }, now = Date.now()) {
  const today = koreaDate(new Date(now)), checks = [], add = (title, why, items) => { if (items.length) checks.push({ title, why, items }); };
  const names = new Map(cards.map(card => [card.id, card.nameKo || card.nameEn])), sources = new Map(decks.sources.map(source => [source.id, source]));
  const events = [...season.events, ...(season.next?.events ?? [])].filter(event => (event.kstEndDate ?? event.endsAt?.slice(0, 10) ?? kstStart(event)) >= today);
  add('아직 예상인 일정', '공식 공지가 나오면 날짜를 확인하고 예상을 떼세요.', events.filter(event => event.forecast).map(event => kstStart(event).slice(5).replace('-', '.') + ' ' + event.title));
  add('시각을 모르는 일정', '시각이 확인되면 넣으세요.', events.filter(event => !event.forecast && !event.startsAt && !event.endsAt).map(event => event.title));
  const latest = weekly.reports.map(report => report.date).sort().at(-1), age = dateNumber(today) - dateNumber(latest);
  add('주간 티어표', '7일이 지나면 새 티어표를 넣을 때입니다.', age > 7 ? ['마지막 ' + latest.replaceAll('-', '.') + ' · ' + age + '일 전'] : []);
  const ota = updates.entries.filter(entry => entry.changes).sort((a, b) => b.date.localeCompare(a.date));
  const touched = decks.decks.map(deck => {
    const date = sources.get(deck.source).date;
    const hit = [...new Set(ota.filter(entry => entry.date > date).flatMap(entry => entry.changes.filter(change => change.type !== 'buff' && deck.cards.includes(change.card)).map(change => change.name)))];
    return { deck, hit };
  }).filter(row => row.hit.length).sort((a, b) => b.hit.length - a.hit.length);
  add('하향된 카드가 든 옛 덱', '덱이 올라온 뒤 OTA로 약해지거나 바뀐 카드가 들어 있습니다.', touched.map(({ deck, hit }) => deck.name + ': ' + hit.join(', ')));
  add('작성자를 모르는 덱', '작성자를 알게 되면 적으세요.', decks.decks.filter(deck => sources.get(deck.source).author.includes('댓글')).map(deck => deck.name));
  add('한글 이름이 없는 카드', '게임 표기를 확인해 넣으세요.', cards.filter(card => !card.nameKo).map(card => names.get(card.id)));
  return checks;
}
// Finds every deck code in pasted text; a deck eleven cards alike is the same deck.
export function findDecks(text, cards, decks) {
  const found = [], seen = new Set(), known = decks.map(deck => ({ name: deck.name, cards: new Set(deck.cards) }));
  const lines = String(text ?? '').split('\n');
  lines.forEach((line, at) => {
    for (const match of line.matchAll(/[A-Za-z0-9+/]{60,}={0,2}/g)) {
      let result;
      try { result = parseDeckCode(match[0], cards); } catch { continue; }
      if (result.ids.length < 8) continue;
      const key = [...result.ids].sort().join();
      if (seen.has(key)) continue;
      seen.add(key);
      const near = known.map(deck => ({ name: deck.name, same: result.ids.filter(id => deck.cards.has(id)).length })).sort((a, b) => b.same - a.same)[0];
      const above = lines.slice(Math.max(0, at - 3), at).map(value => value.trim()).filter(value => value && !/[A-Za-z0-9+/]{60,}/.test(value) && !/^(출처|#|https?:)/.test(value));
      const before = line.slice(0, match.index).replace(/^\d+[.)|]?\s*/, '').replace(/[:|]\s*$/, '').trim();
      found.push({ name: (before || above[0] || '').slice(0, 40), cards: result.ids, missing: result.missing, near, state: result.ids.length < 12 ? 'short' : near?.same >= 11 ? 'known' : 'new' });
    }
  });
  // New decks are the ones to work on.
  const order = ['new', 'short', 'known'];
  return found.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
}
