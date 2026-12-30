import { parseCatalog, applySeries } from './cards.js?v=dev';
import { nameOf, sortDeck } from './deck.js?v=dev';
import { seriesOf } from './collection.js?v=dev';
import { koreaDate } from './calendar.js?v=dev';
import { revealSummaries } from './disclosures.js?v=dev';
import { recentDays, openChecks, findDecks } from './operator.js?v=dev';
revealSummaries();
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; };
const load = async name => { const response = await fetch('./data/' + name + '.json?v=dev'); if (!response.ok) throw Error(name); return response.json(); };
const number = value => value.toLocaleString('ko-KR');
// Kept for this tab only, so a shared phone does not stay open.
const KEY = 'marvelsnap-guide:operator';
let guides = new Map(), cards = [], lists = null, found = [];

function showStats(data) {
  const today = koreaDate(), days = recentDays(data.days, today), top = Math.max(1, ...days.map(day => day.n)), week = days.slice(-7).reduce((sum, day) => sum + day.n, 0);
  const facts = el('dl', 'op-facts');
  for (const [name, value] of [['오늘', days.at(-1).n], ['어제', days.at(-2).n], ['최근 7일', week], ['전체', data.total]]) { const box = el('div'); box.append(el('dt', '', name), el('dd', '', number(value))); facts.append(box); }
  const chart = el('ol', 'op-days'); chart.setAttribute('aria-label', '최근 14일 방문');
  for (const { day, n } of days) {
    const row = el('li'), bar = el('span', 'op-bar'), fill = el('i'); fill.style.width = n / top * 100 + '%'; bar.append(fill);
    row.append(el('span', 'op-day', day.slice(5).replace('-', '.')), bar, el('b', '', number(n))); chart.append(row);
  }
  const rank = Object.entries(data.guides).sort((a, b) => b[1] - a[1]).slice(0, 15), list = el('ol', 'op-rank');
  for (const [id, n] of rank) { const row = el('li'); row.append(el('span', '', guides.get(id) ?? id), el('b', '', number(n))); list.append(row); }
  $('op-stats').replaceChildren(facts, el('h3', '', '최근 14일'), chart, el('h3', '', '많이 본 공략'), rank.length ? list : el('p', 'op-help', '아직 열어 본 공략이 없습니다.'));
  $('op-stats').hidden = false; $('op-login').hidden = true; $('op-lock').hidden = false;
}
async function openStats(key) {
  const note = $('op-login-note'); note.textContent = '확인하는 중입니다.';
  let status = 0, data = null;
  try { const response = await fetch('/api/operator', { headers: { Authorization: 'Bearer ' + encodeURIComponent(key) } }); status = response.status; if (response.ok) data = await response.json(); } catch {}
  if (data?.days) { try { sessionStorage.setItem(KEY, key); } catch {} note.textContent = ''; showStats(data); return; }
  try { sessionStorage.removeItem(KEY); } catch {}
  note.textContent = status === 401 ? '열쇠가 맞지 않습니다.' : status === 503 ? '아직 열쇠가 설정되지 않았습니다. Cloudflare에 OPERATOR_KEY를 16자 이상으로 넣고 다시 배포하세요.' : '이 주소에서는 방문 현황을 볼 수 없습니다. 대표 주소에서 열어 주세요.';
}
function showChecks(checks) {
  $('op-check-count').textContent = checks.length + '가지';
  $('op-checks').replaceChildren(...checks.map(({ title, why, items }) => {
    const box = el('details', 'op-check'), head = el('summary', '', title + ' '), list = el('ul');
    head.append(el('span', 'op-count', items.length + '건')); list.append(...items.map(item => el('li', '', item)));
    const body = el('div'); body.append(el('p', 'op-help', why), list); box.append(head, body); return box;
  }));
}
const STATES = { new: '새 덱', known: '이미 있음', short: '카드 부족' };
function showFound() {
  const count = state => found.filter(deck => deck.state === state).length;
  $('op-found-note').textContent = found.length ? '찾은 덱 ' + found.length + '개 · 새 덱 ' + count('new') + '개, 이미 있음 ' + count('known') + '개' + (count('short') ? ', 카드 부족 ' + count('short') + '개' : '') : '덱 코드를 찾지 못했습니다.';
  $('op-found').replaceChildren(...found.map((deck, index) => {
    const row = el('li', 'op-deck'), head = el('div', 'op-deck-head'), ids = sortDeck(deck.cards, cards), high = ids.filter(card => ['4', '5'].includes(seriesOf(card))).length;
    row.dataset.state = deck.state;
    head.append(el('strong', '', deck.name || '이름 없는 덱 ' + (index + 1)), el('span', 'op-state', STATES[deck.state])); row.append(head);
    row.append(el('p', 'op-help', (deck.state === 'known' ? '「' + deck.near.name + '」과 ' + deck.near.same + '장이 같습니다.' : deck.state === 'short' ? '12장 가운데 ' + deck.cards.length + '장만 읽었습니다.' : '가장 비슷한 덱: ' + deck.near.name + ' (' + deck.near.same + '장)') + (high ? ' · 4·5풀 ' + high + '장' : ' · 4·5풀 카드 없음')));
    row.append(el('p', 'op-cards', ids.map(nameOf).join(', ')));
    if (deck.state === 'new') {
      const fields = el('div', 'op-fields'), field = (label, node) => { const box = el('label', '', label); box.append(node); return box; };
      const name = el('input'), kind = el('select'), summary = el('input');
      name.value = deck.name; name.maxLength = 40; name.addEventListener('input', () => { deck.name = name.value; });
      kind.append(...['', ...lists.archetypes].map(value => { const option = el('option', '', value || '고르세요'); option.value = value; return option; })); kind.value = deck.archetype ?? ''; kind.addEventListener('change', () => { deck.archetype = kind.value; });
      summary.value = deck.summary ?? ''; summary.maxLength = 80; summary.placeholder = '어떤 카드로 이기는지 한 줄'; summary.addEventListener('input', () => { deck.summary = summary.value; });
      fields.append(field('덱 이름', name), field('아키타입', kind), field('한 줄 설명', summary)); row.append(fields);
    }
    return row;
  }));
  $('op-copy').hidden = !count('new');
}
async function copyFound() {
  const source = { author: $('op-author').value.trim(), date: $('op-date').value, url: $('op-url').value.trim() };
  const text = JSON.stringify({ source, decks: found.filter(deck => deck.state === 'new').map(({ name, archetype = '', summary = '', cards: ids }) => ({ name, archetype, summary, cards: ids })) }, null, 1);
  const note = $('op-copy-note');
  try { await navigator.clipboard.writeText(text); note.textContent = '복사했습니다. 채팅에 붙여 넣으면 등록할 수 있습니다.'; }
  catch { const field = el('textarea'); field.readOnly = true; field.rows = 6; field.value = text; field.setAttribute('aria-label', '복사할 덱 자료'); note.replaceChildren('복사하지 못했습니다. 아래 내용을 길게 눌러 복사하세요.', field); }
}
$('op-login').addEventListener('submit', event => { event.preventDefault(); const key = $('op-key').value; if (key) openStats(key); });
$('op-lock').addEventListener('click', () => { try { sessionStorage.removeItem(KEY); } catch {} $('op-key').value = ''; $('op-stats').replaceChildren(); $('op-stats').hidden = $('op-lock').hidden = true; $('op-login').hidden = false; });
$('op-find').addEventListener('click', () => { found = findDecks($('op-text').value, cards, lists.decks); $('op-copy-note').textContent = ''; showFound(); });
$('op-copy').addEventListener('click', copyFound);
try {
  const [catalog, series, decks, season, updates, weekly, guideData] = await Promise.all(['cards', 'card-series', 'deck-lists', 'season', 'updates', 'weekly-decks', 'guides'].map(load));
  cards = applySeries(parseCatalog(catalog, { published: true }), series).cards; lists = decks;
  guides = new Map(guideData.guides.map(guide => [guide.id, guide.title]));
  showChecks(openChecks({ season, decks, updates, weekly, cards: catalog.cards })); $('op-find').disabled = false;
} catch { $('op-checks').replaceChildren(el('p', '', '자료를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.')); }
let kept = null; try { kept = sessionStorage.getItem(KEY); } catch {}
if (kept) openStats(kept);
