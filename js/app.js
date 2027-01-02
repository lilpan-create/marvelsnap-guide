import {compareHref} from './deck-compare.js?v=dev';
import {previewControl} from './card-preview.js?v=dev';
import { siteMatches, SITE_SEARCH_LIMIT } from './site-search.js?v=dev';
import { sortDeck, deckHash, deckCode, readDecks, nameOf, deckStats, DECK_KEY, DECK_LIMIT, DECK_SIZE } from './deck.js?v=dev';
import { tierDecks, weekDecks } from './collection.js?v=dev';
import { bySeen, countGuide, readCounts, visited } from './views.js?v=dev';
import { homeSeason, newsRows, latestWeekly, latestNotice, activeMainEvent, shortDate } from './home-summary.js?v=dev';
import { categoryTitleIcon, guideTitleIcon, scheduleTitleIcon, serviceTitleIcon, withTitleIcon } from './title-icons.js?v=dev';
import { pageRoute, seasonDateFromHash, tabRoute, turnDirection } from './navigation.js?v=dev';
import { filterGuideResults, searchContext, searchRecovery } from './search.js?v=dev';
import { kstStart, kstEnd, monthWeeks, calendarDay, calendarMarkers, CALENDAR_TYPE_MARKERS, calendarRange, weekBands, eventShades, koreaDate, monthShift, knownInstant, eventState, ddayLabel, timeLeft, activeEvents, sortByEventState, dayCount, eventStatus, upcomingEvents, seasonAt } from './calendar.js?v=dev';
import { guideDisplay } from './presentation.js?v=dev';
import { scheduleTone } from './tones.js?v=dev';
import { reveal, revealSummaries, createFoldState, bindFold, bindDescription } from './disclosures.js?v=dev';
import { STORAGE_KEY, readPreferences, writePreferences, toggleBookmark, recordRecent } from './preferences.js?v=dev';
import { isGuideOpen } from './guide-views.js?v=dev';
import { createOfficialVideoController } from './official-video.js?v=dev';
import { createHomeNewsController } from './home-news.js?v=dev';

const byId = id => document.getElementById(id);
const officialVideos = createOfficialVideoController({seasonPanel:byId('official-season-video'),generalPanel:byId('official-general-video')});
const homeNews = createHomeNewsController({panel:byId('home-highlights')});
const search = byId('query');
const result = byId('results');
const filters = byId('filters');
const previewToggle = byId('guide-preview-toggle');
function syncPreviewVisibility() {
  byId('page-guides').dataset.summary = previewToggle.checked ? 'shown' : 'hidden';
  for (const preview of document.querySelectorAll('.guide-preview')) preview.hidden = !previewToggle.checked;
}
previewToggle.addEventListener('change', syncPreviewVisibility);
byId('sort-seen').addEventListener('change', () => render());
syncPreviewVisibility();
let catalog;
let seasonData = null;
let seasonSource = null;
let calendarController = null;
const news = {updates: [], weekly: [], guides: []};
let boundaryTimer = null;
let categoryNames;
let guides;
let placementsByGuide;
// Guide categories start closed, so the whole list fits on one screen.
const foldState = createFoldState(key => key.startsWith('category:'));
const sectionFolds = new Map();
const descriptionControllers = new WeakMap();
let descriptionSerial = 0;

function expandSection(key) {
  sectionFolds.get(key)?.setClosed(false);
}

function initializeFolds() {
  for (const button of document.querySelectorAll('[data-fold-key]')) {
    const key = button.dataset.foldKey;
    const panel = byId(button.getAttribute('aria-controls'));
    sectionFolds.set(key, bindFold(button, panel, foldState, key, button.dataset.foldTitle));
  }
  revealSummaries();
  // Same-hash clicks do not emit hashchange. Ensure they also reveal the target.
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (hash === '#main') {
      event.preventDefault();
      byId('main').focus({preventScroll: true});
      byId('main').scrollIntoView();
      return;
    }
    if (hash === location.hash && (link.hasAttribute('data-page-link') || link.hasAttribute('data-bottom-link') || (['#personal','#starter','#season','#updates','#external','#feedback'].includes(hash) || seasonDateFromHash(hash)))) {
      event.preventDefault();
      navigate();
    }
    const key = hash.startsWith('#guides=') ? 'guides' : hash.slice(1);
    expandSection(key);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const card of document.querySelectorAll('.has-description-preview')) {
      descriptionControllers.get(card)?.dismiss();
    }
  });
}

function make(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

const initialPreferences = readPreferences();
let preferences = initialPreferences.state;
let storageAvailable = initialPreferences.available;

function showStorageStatus() {
  const status = byId('personal-status');
  status.hidden = storageAvailable;
  status.textContent = storageAvailable ? '' : '브라우저 저장 공간을 사용할 수 없습니다. 새로고침하면 변경 사항이 사라질 수 있습니다.';
}

function savePreferences() {
  storageAvailable = writePreferences(preferences);
  showStorageStatus();
}

function setTheme() {
  document.documentElement.dataset.theme = preferences.theme;
  byId('theme-toggle').textContent = preferences.theme === 'light' ? '어두운 테마' : '밝은 테마';
  byId('theme-toggle').setAttribute('aria-label', byId('theme-toggle').textContent);
}

function updateBookmarkButton(button) {
  const id = button.dataset.bookmarkId;
  const picked = preferences.bookmarks.includes(id);
  const title = guideDisplay(guides.get(id)).title;
  button.textContent = picked ? '★' : '☆';
  button.setAttribute('aria-pressed', String(picked));
  button.setAttribute('aria-label', '즐겨찾기: ' + title);
  button.title = picked ? '즐겨찾기 해제' : '즐겨찾기 추가';
}

function syncBookmarkButtons() {
  for (const button of document.querySelectorAll('[data-bookmark-id]')) updateBookmarkButton(button);
}

function bookmarkButton(id) {
  const button = make('button', '', 'bookmark-toggle');
  button.type = 'button';
  button.dataset.bookmarkId = id;
  updateBookmarkButton(button);
  button.addEventListener('click', () => {
    preferences = toggleBookmark(preferences, id);
    savePreferences();
    syncBookmarkButtons();
    // A rebuilt personal list may remove the focused entry; return focus to its heading.
    const panel = button.closest('.personal-panel');
    renderPersonal();
    if (panel) {
      const replacement = panel.querySelector('[data-bookmark-id="' + id + '"]');
      (replacement ?? byId('personal-title')).focus({ preventScroll: true });
    }
  });
  return button;
}

function wireGuideLink(link, id) {
  const opened = event => {
    if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
    if (isGuideOpen(event)) countGuide(id).then(counted => {
      if (!counted || !publicCounts) return;
      publicCounts.guides[id] = (publicCounts.guides[id] ?? 0) + 1;
      // The order stays put until the list is drawn again.
      document.querySelectorAll('[data-seen]').forEach(showSeen);
    });
    preferences = recordRecent(preferences, id);
    savePreferences();
    // Keep the activated anchor in place until the native navigation has started.
    setTimeout(renderPersonal, 0);
  };
  link.dataset.guideOpenId = id;
  link.addEventListener('click', opened);
  link.addEventListener('auxclick', opened);
}

function personalItem(id) {
  const guide = guides.get(id);
  const item = make('li', '', 'personal-item');
  const view = guideDisplay(guide);
  const link = withTitleIcon(make('a', view.title), guideTitleIcon(guide));
  link.href = guide.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', view.title + ' (원문, 새 탭)');
  if (view.title !== view.originalTitle) link.title = '원문 제목: ' + view.originalTitle;
  wireGuideLink(link, id);
  item.append(link, bookmarkButton(id));
  return item;
}

function renderPersonal() {
  if (!guides) return;
  const saved = preferences.bookmarks.filter(id => guides.has(id));
  const recent = preferences.recent.filter(id => guides.has(id));
  byId('bookmarks-list').replaceChildren(...saved.map(personalItem));
  byId('recent-list').replaceChildren(...recent.map(personalItem));
  byId('bookmarks-empty').hidden = saved.length > 0;
  byId('recent-empty').hidden = recent.length > 0;
  byId('bookmark-count').textContent = String(saved.length);
  byId('recent-count').textContent = String(recent.length);
  byId('clear-recent').disabled = recent.length === 0;
}

function initializePreferences() {
  // Coming back from the deck builder may restore this page as it was.
  window.addEventListener('pageshow', event => { if (event.persisted && location.hash === '#personal') renderSavedDecks(); });
  setTheme();
  byId('theme-toggle').hidden = false;
  showStorageStatus();
  byId('theme-toggle').addEventListener('click', () => {
    preferences = { ...preferences, theme: preferences.theme === 'light' ? 'dark' : 'light' };
    setTheme();
    savePreferences();
  });
  byId('clear-recent').addEventListener('click', () => {
    preferences = { ...preferences, recent: [] };
    savePreferences();
    renderPersonal();
  });
  window.addEventListener('storage', event => {
    if ((event.key === null || event.key === DECK_KEY) && location.hash === '#personal') renderSavedDecks();
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    const loaded = readPreferences();
    if (!loaded.available) return;
    preferences = loaded.state;
    storageAvailable = true;
    setTheme();
    showStorageStatus();
    if (guides) {
      syncBookmarkButtons();
      renderPersonal();
    }
  });
}

function card(item) {
  const guide = guides.get(item.id);
  const view = guideDisplay(guides.get(item.id), item);
  const id = item.category ?? item.categories[0];
  const category = catalog.categories.find(value => value.id === id);
  const node = make('article', '', 'card');
  node.style.setProperty('--category', category.color);
  node.dataset.tone = id;
  const label = make('div', (item.categories ?? [id]).map(value => categoryNames.get(value)).join(' · '), 'category');
  const heading = make('h3', '');
  const link = make('a', '');
  link.append(withTitleIcon(make('span', view.title, 'guide-title-text'), guideTitleIcon(guides.get(item.id))));
  link.href = item.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', view.title + ' (원문, 새 탭)');
  const indicator = make('span', '↗', 'card-link-indicator');
  indicator.setAttribute('aria-hidden', 'true');
  link.append(indicator);
  wireGuideLink(link, item.id);
  heading.append(link);
  const meta = make('div', '', 'card-meta');
  const actions = make('div', '', 'card-actions');
  let detail, context, preview;
  const descriptionIds = [];
  const serial = ++descriptionSerial;
  if (view.preview) {
    preview = make('p', view.preview, 'guide-preview');
    preview.hidden = !previewToggle.checked;
  }
  if (view.context) {
    context = make('p', view.context, 'guide-context');
    context.id = 'guide-context-' + serial;
    const seen = make('span', '', 'guide-seen');
    seen.dataset.seen = item.id;
    context.append(seen);
    showSeen(seen);
    descriptionIds.push(context.id);
  }
  if (view.description) {
    const id = 'guide-description-' + serial;
    const button = make('button', '설명', 'description-toggle');
    button.type = 'button';
    button.setAttribute('aria-label', '세부 설명: ' + view.title);
    button.setAttribute('aria-controls', id);
    button.setAttribute('aria-expanded', 'false');
    detail = make('div', '', 'guide-description');
    detail.append(make('p', view.description, 'guide-summary'));
    if (guide?.freshnessNote) detail.append(make('p', '최신성·검증: ' + guide.freshnessNote, 'guide-freshness-note'));
    if (view.title !== view.originalTitle) {
      detail.append(make('p', '원문 제목: ' + view.originalTitle, 'guide-original-title'));
    }
    detail.id = id;
    detail.hidden = true;
    descriptionIds.push(id);
    actions.append(button);
    descriptionControllers.set(node, bindDescription(node, link, button, detail, view.title));
  }
  actions.append(bookmarkButton(item.id));
  const stats = make('div', '', 'card-stats');
  stats.append(label);
  meta.append(stats, actions);
  node.append(heading);
  if (preview) node.append(preview);
  if (context) node.append(context);
  node.append(meta);
  if (guide?.freshnessWarning) node.append(make('p', guide.freshnessWarning, 'guide-freshness-warning'));
  if (detail) node.append(detail);
  if (descriptionIds.length) link.setAttribute('aria-describedby', descriptionIds.join(' '));
  return node;
}

// Counts from every visitor arrive after the list, or not at all.
let publicCounts = null;
const seenText = n => n.toLocaleString('ko-KR');
function showSeen(node) {
  node.textContent = publicCounts ? ' · 누적\u00a0조회\u00a0' + seenText(publicCounts.guides[node.dataset.seen] ?? 0) : '';
}
async function showPublicCounts() {
  await visited;
  publicCounts = await readCounts();
  if (!publicCounts) return;
  document.querySelectorAll('[data-seen]').forEach(showSeen);
  byId('sort-seen').closest('label').hidden = false;
  byId('site-visits').textContent = '방문 오늘 ' + seenText(publicCounts.today) + ' · 전체 ' + seenText(publicCounts.total);
  byId('site-visits').append(make('small', ' (브라우저별 하루 1회 · KST)', 'visit-basis'));
  byId('site-visits').hidden = false;
}

// Card and deck data load with the first query, not with the page.
let siteData = null;
async function loadSiteData() {
  const [cards, decks, modes, past] = await Promise.all([...['cards', 'deck-lists', 'modes'].map(loadData), loadData('tier-weeks').catch(() => null)]);
  return { cards: cards.cards, decks: [...decks.decks, ...weekDecks(past, decks.decks, cards.cards)], modes: modes.modes };
}
const getSiteData = () => siteData ??= loadSiteData().catch(() => { siteData = null; return {}; });

// Decks saved in the deck builder. The names come from the same browser store.
async function renderSavedDecks() {
  let raw = null;
  try { raw = localStorage.getItem(DECK_KEY); } catch {}
  const list = byId('saved-decks-list'), empty = byId('saved-decks-empty');
  let any = false;
  try { any = JSON.parse(raw)?.decks?.length > 0; } catch {}
  const { cards } = any ? await getSiteData() : { cards: [] };
  if (!cards) { empty.hidden = false; empty.textContent = '저장한 덱을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.'; return; }
  const { decks } = readDecks(raw, cards);
  byId('saved-deck-count').textContent = decks.length + '/' + DECK_LIMIT;
  empty.hidden = decks.length > 0;
  // The latest deck is the one most likely wanted.
  list.replaceChildren(...decks.map((deck, index) => savedDeckRow(deck, index, cards, index === decks.length - 1)).reverse());
}
// The colour says what the deck is about: the word most of its cards share.
const DECK_TONES = { 파괴:'destroy', 버리기:'discard', 이동:'move', 지속:'ongoing', 출현:'reveal', 활성화:'activate' };
function savedDeckRow(deck, index, cards, isLatest) {
  const sorted = sortDeck(deck.cards, cards), row = make('li', '', 'saved-deck');
  const stats = deckStats(sorted.map(card => ({ ...card, keywords: card.keywords ?? [], abilities: card.abilities ?? [] })));
  // Many decks lean on 출현 or 지속, so a rarer theme wins when four cards share it.
  const themes = stats.words.filter(([word, n]) => DECK_TONES[word] && n >= 3);
  const theme = themes.find(([word, n]) => !['출현', '지속'].includes(word) && n >= 4) ?? themes[0];
  if (theme) row.dataset.theme = DECK_TONES[theme[0]];
  const head = make('div', '', 'saved-deck-head'), body = make('div', '', 'saved-deck-body');
  const actions = make('div', '', 'saved-deck-actions'), names = make('ul', '', 'saved-deck-cards');
  head.append(make('strong', deck.name), make('span', sorted.length + '장'));
  const info = make('div', '', 'saved-deck-info'), facts = make('div', '', 'saved-deck-facts'), curve = make('div', '', 'saved-deck-curve');
  const average = make('p', '평균 에너지 '); average.append(make('b', stats.average === null ? '-' : stats.average.toFixed(1)));
  const words = make('ul', '', 'saved-deck-words'); words.append(...stats.words.slice(0, 3).map(([word, n]) => make('li', word + ' ' + n)));
  facts.append(average, words);
  curve.setAttribute('role', 'img');
  curve.setAttribute('aria-label', '에너지별 카드 수: ' + stats.curve.map((n, cost) => (cost === 6 ? '6 이상' : cost) + ' ' + n + '장').join(', '));
  const top = Math.max(1, ...stats.curve);
  curve.append(...stats.curve.map((n, cost) => {
    const bar = make('span', ''), fill = make('i', '');
    fill.style.height = n / top * 32 + 'px'; bar.append(fill, make('small', cost === 6 ? '6+' : String(cost)));
    return bar;
  }));
  info.append(facts, curve);
  for (const card of sorted) {
    const item = make('li', ''), cost = make('span', String(card.cost ?? ''));
    const title=make('b',nameOf(card));item.append(cost,title,previewControl(card.id,nameOf(card),{thumbnail:true,anchor:title})); names.append(item);
  }
  names.id = 'saved-deck-' + index; names.hidden = !isLatest;
  const open = make('a', '덱 열기'), view = make('button', '카드 보기'), code = make('button', '코드 복사'), note = make('p', '', 'saved-deck-note');
  open.href = './deck.html?v=dev#saved=' + encodeURIComponent(deck.name);
  open.setAttribute('aria-label', deck.name + ' 덱 열기');
  view.type = code.type = 'button';
  view.setAttribute('aria-controls', names.id); view.setAttribute('aria-expanded', String(isLatest)); view.setAttribute('aria-label', deck.name + ' 카드 보기');
  view.addEventListener('click', () => {
    names.hidden = !names.hidden; view.setAttribute('aria-expanded', String(!names.hidden));
    if (!names.hidden) reveal(names);
  });
  code.disabled = sorted.length !== DECK_SIZE; code.setAttribute('aria-label', deck.name + ' 덱 코드 복사');
  note.setAttribute('role', 'status'); note.hidden = true;
  code.addEventListener('click', async () => {
    const text = deckCode(sorted.map(card => card.id));
    note.hidden = false;
    try { await navigator.clipboard.writeText(text); note.textContent = '복사했습니다. 게임의 덱 편집 화면에서 붙여넣으세요.'; }
    catch { note.textContent = '복사하지 못했습니다. 길게 눌러 복사하세요: ' + text; }
  });
  actions.append(open, view, code);
  if(sorted.length===DECK_SIZE){const c=make('a','비교하기');c.href=compareHref(sorted.map(v=>v.id),deck.name);c.setAttribute('aria-label',deck.name+' 덱 비교');actions.append(c);}
  body.append(info, names, actions, note);
  row.append(head, body);
  return row;
}

async function renderSiteSearch() {
  const box = byId('search-more'), query = search.value;
  if (!query.trim()) { box.hidden = true; box.replaceChildren(); delete box.dataset.query; delete box.dataset.signature; return; }
  const data = await getSiteData();
  if (search.value !== query) return;
  const href = {
    카드: c => ['./cards.html?v=dev#card=' + c.id, c.nameKo || c.nameEn, c.type === 'skill' ? c.cost + '비용 스킬' : c.cost + '비용 ' + c.power + '파워', c.effectSummary],
    덱: d => ['./deck.html?v=dev' + deckHash(sortDeck(d.cards, data.cards).map(c => c.id)), d.name, d.source?.shelf === 'week' ? d.source.title : '카드 12장', ''],
    모드: m => ['./modes.html?v=dev#' + m.id, m.name, '모드 요약', ''],
    일정: e => ['#season=' + (eventState(e) === 'active' ? koreaDate() : calendarRange(e)[0]), e.title, eventStatus(e).label, eventDate(e).split(' · ')[0]],
  };
  const groups = siteMatches(query, { ...data, events: seasonData?.events ?? [] }, { limit: Infinity });
  const signature = JSON.stringify(groups.map(({title,items})=>[title,items.map(item=>title==='일정' ? [item.id, ...href[title](item)] : item.id)]));
  if (box.dataset.query === query && box.dataset.signature === signature) return;
  const preserve = box.dataset.query === query;
  const opened = new Set(preserve ? [...box.querySelectorAll('.search-expand[aria-expanded="true"]')].map(b=>b.closest('.search-group').dataset.kind) : []);
  const focused = preserve && box.contains(document.activeElement) ? document.activeElement : null;
  const focusGroup = focused?.closest('.search-group')?.dataset.kind;
  const focusHref = focused?.getAttribute('href');
  box.replaceChildren(...groups.map(({ title, total, items }, index) => {
    const part = make('div', '', 'search-group'), list = make('ul', '');
    part.dataset.kind = title;
    const head = make('h2', title + ' ' + total + '건');
    part.append(head, list);
    const rowFor = item => {
      const [url, name, side, text] = href[title](item), row = make('li', ''), link = make('a', '');
      link.href = url;
      link.append(make('strong', name), make('span', side));
      if (text) link.append(make('small', text));
      row.append(link); return row;
    };
    list.append(...items.slice(0, SITE_SEARCH_LIMIT).map(rowFor));
    if (total > SITE_SEARCH_LIMIT) {
      const extra = make('ul', '', 'search-extra'), toggle = make('button', '', 'search-expand');
      extra.id = 'site-search-extra-' + index;
      extra.hidden = true;
      toggle.type = 'button';
      toggle.setAttribute('aria-controls', extra.id);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = title + ' 전체 ' + total + '건 보기';
      toggle.addEventListener('click', () => {
        if (extra.hidden && !extra.children.length) extra.append(...items.slice(SITE_SEARCH_LIMIT).map(rowFor));
        extra.hidden = !extra.hidden;
        toggle.setAttribute('aria-expanded', String(!extra.hidden));
        toggle.textContent = extra.hidden ? title + ' 전체 ' + total + '건 보기' : title + ' 접기';
        // Keep the disclosure control in view; the remaining rows follow it.
      });
      part.append(toggle, extra);
      if (opened.has(title)) toggle.click();
    }
    return part;
  }));
  box.dataset.query = query;
  box.dataset.signature = signature;
  box.hidden = !groups.length;
  if (focusGroup) {
    const part = [...box.children].find(node=>node.dataset.kind===focusGroup);
    const replacement = focusHref ? [...(part?.querySelectorAll('a')??[])].find(a=>a.getAttribute('href')===focusHref) : part?.querySelector('button');
    (replacement ?? search).focus({preventScroll:true});
  }
}

function categoryGroup(category, items) {
  const group = make('section', '', 'guide-group');
  group.style.setProperty('--category', category.color);
  group.dataset.tone = category.id;
  const head = make('div', '', 'section-heading group-heading');
  const title = withTitleIcon(make('h3', category.name, 'group-title'), categoryTitleIcon(category.id));
  title.id = 'guide-category-title-' + category.id;
  group.setAttribute('aria-labelledby', title.id);
  title.append(make('span', ' · ' + items.length + '건', 'group-count'));
  const button = make('button', '접기', 'section-toggle');
  button.type = 'button';
  const body = make('div', '', 'grid group-body');
  body.id = 'guide-category-' + category.id;
  button.setAttribute('aria-controls', body.id);
  button.dataset.categoryFold = category.id;
  head.append(title, button);
  body.append(...items.map(card));
  group.append(head, body);
  bindFold(button, body, foldState, 'category:' + category.id, category.name + ' 공략');
  head.addEventListener('click', event => { if (!button.contains(event.target)) button.click(); });
  return group;
}

function render() {
  const query = search.value.trim();
  const active = location.hash === '#starter' ? 'beginner' : location.hash.startsWith('#guides=') ? location.hash.slice(8) : '';
  const selected = categoryNames.has(active) ? active : '';
  const popular = Boolean(publicCounts) && byId('sort-seen').checked;
  const { shown: found, counts } = filterGuideResults(catalog, placementsByGuide, categoryNames, query, selected);
  const shown = popular ? bySeen(found, publicCounts.guides) : found;
  for (const button of filters.children) {
    const id = button.dataset.category;
    button.setAttribute('aria-pressed', String(id === selected));
    button.querySelector('.filter-count').textContent = String(counts.get(id) ?? 0);
  }
  const context = searchContext(query, categoryNames.get(selected));
  byId('search-context').textContent = context;
  byId('search-context').hidden = !context;
  byId('reset-search').hidden = !context;
  byId('discovery').hidden = Boolean(query);
  if (query) expandSection('guides');
  const recovery = searchRecovery(query, selected, shown.length, counts.get('') ?? 0);
  byId('count').textContent = shown.length ? `${shown.length}건` : recovery?.count || '조건에 맞는 공략이 없습니다.';
  const recoveryButton = byId('search-recovery');
  recoveryButton.hidden = !recovery;
  recoveryButton.textContent = recovery?.label || '';
  recoveryButton.dataset.action = recovery?.action || '';
  // Keep the announced result and the visible recovery action in sync.
  // Keep search results unique and filtered results flat, as before. The
  // unfiltered catalogue exposes its existing contiguous categories.
  const grouped = !query && !selected && !popular;
  result.classList.toggle('grouped-results', grouped);
  result.classList.toggle('reading-order', selected === 'beginner' && !query && !popular);
  if (grouped) {
    result.replaceChildren(...catalog.categories.map(category => ({
      category, items: shown.filter(item => item.category === category.id)
    })).filter(({items}) => items.length).map(({category,items}) => categoryGroup(category,items)));
  } else result.replaceChildren(...shown.map(card));
}


let shownHash = '';
let turning = null;

function showPage() {
  const hash = location.hash;
  const page = pageRoute(hash);
  for (const panel of document.querySelectorAll('[data-page]')) panel.hidden = panel.dataset.page !== page;
  officialVideos.showPage(page);
  homeNews.showPage(page);
  for (const link of document.querySelectorAll('[data-page-link]')) {
    if (link.dataset.pageLink === (hash === '#personal' ? 'personal' : page)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  // 내 저장 is a screen of its own, though it shares the guide data.
  byId('page-guides').toggleAttribute('data-mine', hash === '#personal');
  if (hash === '#personal') renderSavedDecks();
  shownHash = hash;
  const bottom = tabRoute(hash);
  for (const link of document.querySelectorAll('[data-bottom-link]')) {
    if (link.dataset.bottomLink === bottom) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('feedback').hidden = hash !== '#feedback';
  const key = hash.startsWith('#guides=') ? 'guides' : hash.slice(1);
  expandSection(key);
  document.title = (hash === '#personal' ? '내 저장' : ({home:'시즌·홈',season:'시즌 캘린더',guides:'공략',tools:'데이터·도구'})[page]) + ' | 마블스냅 통합 가이드';
}

function navigate() {
  showPage();
  if (['#personal','#starter'].includes(location.hash)) { search.value = ''; renderSiteSearch(); }
  if (catalog) render();
  const hash = location.hash;
  if (pageRoute(hash)==='season') {
    const requested=seasonDateFromHash(hash);
    if (requested && calendarController) calendarController.select(requested);
    window.scrollTo(0,0);
    return;
  }
  const target = hash === '#starter' || hash.startsWith('#guides=') ? byId('guides') : ['#season','#updates','#personal','#external','#feedback'].includes(hash) ? byId(hash.slice(1)) : null;
  if (target) target.scrollIntoView();
  else window.scrollTo(0, 0);
}

// Slide to another tab. Browsers without view transitions switch at once.
function turnPage() {
  const direction = turnDirection(shownHash, location.hash);
  if (!direction || !document.startViewTransition) { navigate(); return; }
  const root = document.documentElement;
  root.dataset.turn = direction;
  const turn = turning = document.startViewTransition(navigate);
  turn.ready.catch(() => {}); // Skipped by a faster tap; the screen still changes.
  turn.finished.catch(() => {}).then(() => { if (turning === turn) delete root.dataset.turn; });
}

async function loadData(name) {
  const url = new URL('../data/' + name + '.json', import.meta.url);
  url.search = new URL(import.meta.url).search;
  const response = await fetch(url);
  if (!response.ok) throw new Error(name + ': HTTP ' + response.status);
  return response.json();
}

function showLinks(id, links) {
  byId(id).replaceChildren(...links.map(({ title, url }) => {
    const item = make('li', '');
    const link = make('a', '');
    link.append(withTitleIcon(make('span', title), serviceTitleIcon(id,url)));
    link.href = url;
    item.append(link);
    return item;
  }));
}


function sourceDate(value) {
  return value.replaceAll('-', '.');
}

// Explicit timestamps are stored in KST; date-only notices remain source dates.
function koreaTime(value) {
  return value.slice(0, 10).replaceAll('-', '.') + ' ' + value.slice(11, 16);
}

function eventDate(item) {
  if (item.startsAt || item.endsAt) {
    const basis = ({'server-reset':' · 공지 리셋 기준','weekly-reset':' · 주간 교체 기준','reported-utc':' · 외부 기록 기준','ota-schedule':' · 업데이트 일정표 기준'})[item.timeBasis] ?? '';
    return [item.startsAt, item.endsAt].filter(Boolean).map(value => koreaTime(value) + (item.timeBasis === 'ota-schedule' ? '경' : '')).join(' ~ ') + ' (KST)' + basis + (item.endDate && (!item.startsAt || !item.endsAt) ? ' · 일부 시각 미확인' : '');
  }
  return [kstStart(item), kstEnd(item)].filter(Boolean).map(sourceDate).join(' ~ ') + ' (한국 날짜 · 시각 미확인)';
}

function eventLinks(item) {
  const links=[];
  if (item.mode) links.push(['모드 요약 ›','./modes.html?v=dev#'+item.mode]);
  if (item.card) links.push([item.kind==='신규 카드'?'카드 보기 ›':'보상 카드 보기 ›','./cards.html?v=dev#card='+item.card]);
  if (!links.length) return null;
  const box=make('p','','schedule-more');
  for (const [text,href] of links) {
    const link=make('a',text); link.href=href;
    link.setAttribute('aria-label',item.title+' '+text.replace(' ›',''));
    box.append(link);
    if(item.card&&href.startsWith('./cards.html'))box.append(previewControl(item.card,item.title,{anchor:link}));
  }
  return box;
}

function scheduleRow(item, date) {
  const row = make('li', '', 'schedule-row');
  row.dataset.tone = scheduleTone(item.kind);
  const shade = eventShades(seasonData?.events ?? [], seasonData?.mainEventIds ?? []).get(item.id);
  if (shade) row.dataset.shade = shade;
  const value = make('div', date, 'schedule-date');
  const body = make('div', '', 'schedule-body');
  const kind = make('span', item.kind, 'schedule-kind');
  const title = withTitleIcon(make('a', item.title, 'schedule-title'), scheduleTitleIcon(item.kind));
  title.href = item.url;
  if (item.startDate) {
    const {state,label}=eventStatus(item);
    row.dataset.status=state;
    row.dataset.eventId=item.id;
    body.append(make('span',label,'schedule-status'));
  }
  body.append(kind, title);
  if (item.titleEn) body.append(make('p', '영어 이름: ' + item.titleEn, 'schedule-title-en'));
  if (item.note) body.append(make('p', item.note));
  if (item.timeNote) body.append(make('p', item.timeNote, 'schedule-time-note'));
  const more=eventLinks(item);
  if (more) body.append(more);
  if (item.timeSource) {
    const link=make('a','시각 근거 ↗','schedule-time-source');
    link.href=item.timeSource; body.append(link);
  }
  row.append(value, body);
  return row;
}

function scheduleList(items, dateFor) {
  const list = make('ul', '', 'schedule-list');
  list.append(...items.map(item => scheduleRow(item, dateFor(item))));
  return list;
}

// A day shows one line per event; the dates and sources open on a tap.
function briefList(items) {
  const list = make('ul', '', 'brief-list');
  for (const item of items) {
    const row = make('li', ''), box = make('details', ''), head = make('summary', ''), name = make('span', '', 'brief-name');
    row.dataset.tone = scheduleTone(item.kind);
    row.dataset.eventId = item.id;
    const shade = eventShades(seasonData?.events ?? [], seasonData?.mainEventIds ?? []).get(item.id);
    if (shade) row.dataset.shade = shade;
    const active = eventState(item) === 'active', left = active ? timeLeft(item) : null;
    name.append(make('strong', item.title), make('small', [item.kind, item.note].filter(Boolean).join(' · ')));
    const side = make('span', left ? left.label : eventStatus(item).label, 'brief-side');
    if (active) side.dataset.state = left.soon ? 'soon' : 'active';
    head.append(name, side);
    const full = scheduleList([item], eventDate);
    // The line above already says how long is left.
    full.querySelector('.schedule-status')?.remove();
    full.querySelector('.schedule-title').textContent = '원문 보기 ↗';
    full.querySelector('.schedule-title').setAttribute('aria-label', item.title + ' 원문 보기');
    box.append(head, full);
    row.append(box); list.append(row);
  }
  return list;
}

function seasonCalendar(events, verifiedAt, mainIds=[]) {
  const wrapper = make('div', '', 'season-calendar');
  const panel = make('div', '', 'calendar-panel');
  const header = make('div', '', 'calendar-header');
  const prev = make('button', '‹', 'calendar-nav');
  const next = make('button', '›', 'calendar-nav');
  const todayButton = make('button', '오늘', 'calendar-nav calendar-today');
  todayButton.type='button';
  prev.type = next.type = 'button';
  prev.setAttribute('aria-label', '이전 달');
  next.setAttribute('aria-label', '다음 달');
  const title = make('h3', '', 'calendar-month');
  title.id = 'calendar-month';
  header.append(prev, title, next, todayButton);
  const weekdays = make('div', '', 'calendar-weekdays');
  weekdays.setAttribute('aria-hidden', 'true');
  weekdays.append(...['일','월','화','수','목','금','토'].map(day => make('span', day)));
  const grid = make('div', '', 'calendar-days');
  grid.setAttribute('role','group');
  grid.setAttribute('aria-labelledby',title.id);
  const detailHeading = make('h3', '', 'calendar-detail-heading');
  detailHeading.setAttribute('aria-live','polite');
  detailHeading.tabIndex = -1;
  const detail = make('div', '', 'calendar-detail');
  detail.id = 'calendar-detail';
  const toneLabels = new Map([['','전체'],['modes','모드·이벤트'],['updates','신규·OTA'],['economy','상점·보상']]);
  const typeFilters = make('div', '', 'calendar-filters');
  typeFilters.setAttribute('role','group');
  typeFilters.setAttribute('aria-label','일정 종류');
  let activeTone = '';
  for (const [tone, label] of toneLabels) {
    const button = make('button', label, 'calendar-filter');
    button.type = 'button';
    button.dataset.calendarFilter = tone;
    if (tone) button.dataset.tone = tone;
    button.setAttribute('aria-pressed', String(tone === activeTone));
    button.addEventListener('click', () => {
      activeTone = tone;
      for (const filter of typeFilters.children) {
        filter.setAttribute('aria-pressed', String(filter.dataset.calendarFilter === activeTone));
      }
      showMonth();
    });
    typeFilters.append(button);
  }
  let today = koreaDate();
  const initialDate=seasonDateFromHash(location.hash)??today;
  let selected=initialDate;
  let month=selected.slice(0,7);
  let selectedEvent=null;

  function setCalendarSelection(date, eventId) {
    for (const button of grid.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(eventId ? button.dataset.eventId === eventId : button.dataset.date === date));
    }
  }

  function showDate(date) {
    selected = date;
    selectedEvent=null;
    setCalendarSelection(date, null);
    const { items } = calendarDay(events, date, activeTone);
    detailHeading.textContent = sourceDate(date) + ' · ' + dayCount(items,date).label;
    // The one-minute refresh must not close what the reader has open.
    const open = new Set([...detail.querySelectorAll('.brief-list > li:has(> details[open])')].map(row => row.dataset.eventId));
    detail.replaceChildren(items.length ? briefList(sortByEventState(items)) : make('p', activeTone ? '선택한 종류의 등록된 일정이 없습니다.' : '등록된 일정이 없습니다.'));
    for (const row of detail.querySelectorAll('.brief-list > li')) row.firstElementChild.open = open.has(row.dataset.eventId);
  }

  function showEvent(item, moveFocus=true) {
    selectedEvent=item;
    setCalendarSelection(null, item.id);
    detailHeading.textContent = '선택한 이벤트';
    const back = make('button', '날짜별 일정으로 돌아가기', 'calendar-detail-back');
    back.type = 'button';
    back.addEventListener('click', () => {
      showDate(selected);
      grid.querySelector('[data-date="' + selected + '"]')?.focus();
    });
    detail.replaceChildren(scheduleList([item], eventDate), back);
    if (moveFocus) {detailHeading.focus({preventScroll:true}); detailHeading.scrollIntoView({block:'nearest'});}
  }

  function calendarWordmark(type) {
    const image = make('img','','calendar-type-marker');
    image.src = 'assets/calendar-markers/' + type + '.png?v=dev';
    image.alt = '';
    image.dataset.markerType = type;
    return image;
  }

  function showMonth() {
    today=koreaDate();
    const weeks = monthWeeks(month);
    title.textContent = month.slice(0, 4) + '년 ' + Number(month.slice(5)) + '월';
    const monthCells=[], shades=eventShades(events,mainIds);
    const shortLabels={arena:'아레나','team-clash':'팀 클래시',draft:'드래프트',winterverse:'윈터버스 출석',twitch:'트위치'};
    for (const week of weeks) {
      const row=make('div','','calendar-week');
      for (const [col,day] of week.entries()) {
        if (!day) {
          const blank=make('span','','calendar-blank');
          blank.setAttribute('aria-hidden','true');
          blank.style.gridColumn=String(col+1);
          blank.style.gridRow='1';
          row.append(blank);
          continue;
        }
        const { items } = calendarDay(events, day, activeTone);
        // Long main events appear as lanes, not duplicated category dots.
        const dayMarkers=calendarMarkers(items,mainIds);
        const total = dayCount(items,day), count = total.count;
        const button = make('button', '', 'calendar-day');
        button.type = 'button';
        button.dataset.date = day;
        button.style.gridColumn=String(col+1);
        button.style.gridRow='1';
        if(day===today)button.setAttribute('aria-current','date');
        const labels = [...new Set([...items.map(item=>toneLabels.get(scheduleTone(item.kind))), ...dayMarkers.filter(marker=>marker.type).map(marker=>marker.label)])].join(', ');
        button.setAttribute('aria-label', sourceDate(day) + ' 일정 ' + total.label + (labels ? ' (' + labels + ')' : ''));
        button.setAttribute('aria-controls', detail.id);
        const markers = make('span', '', 'calendar-markers');
        markers.setAttribute('aria-hidden','true');
        for (const marker of dayMarkers) {
          if (marker.type) {
            markers.append(calendarWordmark(marker.type));
          } else {
            const dot = make('span', '', 'calendar-marker');
            dot.dataset.tone = marker.tone;
            markers.append(dot);
          }
        }
        button.append(make('span', String(Number(day.slice(8)))),make('span', count ? String(count) : '—', 'calendar-count'),markers);
        button.addEventListener('click', () => showDate(day));
        row.append(button);
      }
      for (const band of weekBands(events,week,mainIds,activeTone)) {
        const {item,from,to,lane}=band;
        const unknown=knownInstant(item.startsAt)===null||knownInstant(item.endsAt)===null;
        const stripe=make('button','','calendar-event-band');
        stripe.type='button';
        stripe.dataset.eventId=item.id;
        stripe.dataset.tone=scheduleTone(item.kind);
        stripe.dataset.shade=shades.get(item.id);
        stripe.dataset.uncertain=String(unknown);
        stripe.style.gridColumn=from+' / '+(to+1);
        stripe.style.gridRow=String(lane+2);
        stripe.title=item.title+' · '+eventDate(item);
        stripe.setAttribute('aria-label',stripe.title+' · 이벤트 상세 보기');
        stripe.setAttribute('aria-controls',detail.id);
        stripe.addEventListener('click',()=>showEvent(item));
        const narrow=to-from<3;
        const name=make('span',item.title,'band-full');
        const compact=make('span',shortLabels[item.id]??item.title,'band-short');
        compact.setAttribute('aria-hidden','true');
        stripe.append(name,compact);
        if(narrow)stripe.classList.add('band-compact');
        if(band.continuesBefore)stripe.classList.add('continues-before');
        if(band.continuesAfter)stripe.classList.add('continues-after');
        row.append(stripe);
      }
      monthCells.push(row);
    }
    grid.replaceChildren(...monthCells);
    if (!selected.startsWith(month)) selected = weeks.flat().find(Boolean);
    showDate(selected);
  }
  prev.addEventListener('click',()=>{month=monthShift(month,-1);showMonth();});
  next.addEventListener('click',()=>{month=monthShift(month,1);showMonth();});
  todayButton.addEventListener('click',()=>select(koreaDate()));
  function select(date) { selected=date;month=date.slice(0,7);showMonth(); }
  function refresh() {
    if(today!==koreaDate()) {
      const event=selectedEvent;
      showMonth();
      if(event)showEvent(event,false);
      return;
    }
    // Keep today's number in step when an event ends while the page is open.
    const cell=grid.querySelector('[data-date="'+today+'"]');
    if(cell) {
      const {count,label}=dayCount(calendarDay(events,today,activeTone).items,today);
      cell.querySelector('.calendar-count').textContent=count?String(count):'—';
      cell.setAttribute('aria-label',cell.getAttribute('aria-label').replace(/일정 \d+건(?: · 종료 \d+건)?/,'일정 '+label));
    }
    if(selectedEvent)showEvent(selectedEvent,false);
    else showDate(selected);
  }
  const calendarGrid = make('div', '', 'calendar-grid-panel');
  const calendarHint = make('p', '날짜·띠 선택: 상세 보기 · KST · 점선: 시각 미확인', 'calendar-hint');
  const calendarHelp = make('details', '', 'calendar-help');
  calendarHelp.append(make('summary', '일정 표시 및 시각 기준'),
    make('p', '날짜 또는 이벤트 띠를 선택하세요. 한국 표준시(KST). 모든 날짜는 한국 날짜이고, 시각을 모르는 메인 이벤트는 점선 띠로 표시합니다. 등록 일정은 실제 운영 상태가 아닙니다. 리셋/주간 교체 환산 및 시각 미확인 일정은 구분합니다.', 'schedule-meta'));
  const markerLegend = make('div','','calendar-marker-legend');
  markerLegend.setAttribute('role','group');
  markerLegend.setAttribute('aria-label','일정 글자형 표시 안내');
  for (const marker of CALENDAR_TYPE_MARKERS) {
    const entry = make('span','','calendar-marker-legend-item');
    entry.append(calendarWordmark(marker.type), make('span',marker.legend));
    markerLegend.append(entry);
  }
  calendarGrid.append(header, typeFilters, calendarHint, weekdays, grid, markerLegend, calendarHelp);
  const detailPanel = make('div', '', 'calendar-day-panel');
  detailPanel.append(detailHeading, detail);
  panel.append(calendarGrid, detailPanel);
  wrapper.append(panel);
  showMonth();
  calendarController={select,refresh,showEvent};
  return wrapper;
}

// All home summaries share the same registered season and the Korean clock.
function renderUrgent(now=Date.now()) {
  if(!seasonData)return;
  const active=activeMainEvent(seasonData,now);
  const burst=byId('home-event');
  burst.hidden=!active;
  if(active) {
    byId('home-event-name').textContent=active.title;
    const left=timeLeft(active,now).label;
    byId('home-event-date').textContent=left.replace(' 남음','');
    burst.href='#season='+koreaDate(new Date(knownInstant(active.endsAt)));
    burst.setAttribute('aria-label',active.title+' '+left+' · 종료일 캘린더 보기');
    burst.title='등록된 일정 기준 · 실제 서버 운영 여부와 구분';
  }
  const list=make('ul','','home-urgent-list');
  for(const item of activeEvents(seasonData.events??[],now).slice(0,3)) {
    const row=make('li','','urgent-item');
    const a=make('a',item.title);
    a.href='#season='+koreaDate(new Date(knownInstant(item.endsAt)));
    a.append(make('small',koreaTime(item.endsAt)+' KST 종료'));
    const left=timeLeft(item,now),label=make('span',left.label,'comic-dday');
    row.dataset.soon=String(left.soon);
    const progress=make('progress','','urgent-track');
    progress.max=100; progress.value=left.value;
    progress.setAttribute('aria-label',item.title+' 남은 시간, 7일 기준');
    row.append(a,label,progress); list.append(row);
  }
  byId('home-urgent-content').replaceChildren(list.children.length?list:make('p','확인된 진행 중 일정이 없습니다.'));
}
// What is on now is in the chosen day; this box looks ahead.
function renderSeasonToday(now=Date.now()) {
  const box=byId('season-today');
  if(!box||!seasonData)return;
  const events=seasonData.events??[], focused=box.contains(document.activeElement)?document.activeElement.dataset.eventId:null;
  const end=events.find(item=>item.kind==='시즌'), shades=eventShades(events,seasonData.mainEventIds??[]);
  const head=make('div','','today-head');
  head.append(make('h3','다음 일정'));
  const left=end?ddayLabel(end,now):'';
  if(left)head.append(make('p','시즌 종료 '+(left==='오늘 종료'?'오늘':left),'today-season'));
  const group=(name,items,empty)=>{
    const part=make('div','','today-group'),list=make('ul','');
    if(name)part.append(make('h4',name));
    for(const item of items) {
      const li=make('li',''),button=make('button','','today-event');
      li.dataset.tone=scheduleTone(item.kind);
      const shade=shades.get(item.id);if(shade)li.dataset.shade=shade;
      button.type='button';button.dataset.eventId=item.id;
      button.setAttribute('aria-controls','calendar-detail');
      const active=eventState(item,now)==='active';
      const at=item.startsAt??item.endsAt;
      const when=active?koreaTime(item.endsAt).slice(5)+'까지':at?koreaTime(at).slice(5)+(item.startsAt?' 시작':' 종료'):sourceDate(kstStart(item)).slice(5);
      button.append(make('strong',item.title),make('small',when+(item.forecast?' · 예상':'')));
      if(active)button.append(make('span',timeLeft(item,now).label,'today-dday'));
      button.addEventListener('click',()=>calendarController?.showEvent(item));
      li.append(button);
      if(item.mode){const link=make('a','모드 요약 ›');link.href='./modes.html?v=dev#'+item.mode;link.setAttribute('aria-label',item.title+' 모드 요약');li.append(link);}
      list.append(li);
    }
    part.append(items.length?list:make('p',empty));
    return part;
  };
  const all=make('a','모든 모드 한 장 요약 ›','today-modes');
  all.href='./modes.html?v=dev';
  box.replaceChildren(head,group('',upcomingEvents(events.filter(item=>item!==end),now,5),'등록된 다음 일정이 없습니다.'),all);
  if(focused)box.querySelector('[data-event-id="'+focused+'"]')?.focus({preventScroll:true});
}
function refreshSeasonClock() {
  void officialVideos.refresh();
  homeNews.refresh();
  if(!seasonData)return;
  if(seasonAt(seasonSource).title!==seasonData.title) {
    byId('hero-week').hidden=true;
    showSeason(seasonSource);
    if(search.value.trim())renderSiteSearch();
    return;
  }
  renderUrgent(); renderSeasonToday();
  if(search.value.trim() && pageRoute(location.hash)==='guides')renderSiteSearch();
  if(calendarController)calendarController.refresh();
  // Refresh the older disclosure lists in place, preserving their open state
  // and keyboard focus while moving newly ended events to the end.
  const events=new Map((seasonData.events??[]).map(item=>[item.id,item]));
  for(const list of document.querySelectorAll('#season .schedule-history .schedule-list')) {
    const rows=new Map([...list.children].map(row=>[row.dataset.eventId,row]));
    const items=sortByEventState([...rows.keys()].map(id=>events.get(id)).filter(Boolean));
    for(const item of items) {
      const row=rows.get(item.id), {state,label}=eventStatus(item);
      row.dataset.status=state;
      row.querySelector('.schedule-status').textContent=label;
    }
    // Reorder only when necessary, not on every one-minute tick.
    if(items.some((item,index)=>list.children[index]!==rows.get(item.id))) {
      const focused=document.activeElement;
      for(const item of items)list.append(rows.get(item.id));
      if(focused && list.contains(focused))focused.focus({preventScroll:true});
    }
  }
  scheduleNextBoundary();
}
function scheduleNextBoundary() {
  clearTimeout(boundaryTimer);
  if(!seasonData)return;
  const now=Date.now();
  const boundary=(seasonData.events??[]).flatMap(item=>[knownInstant(item.startsAt),knownInstant(item.endsAt)])
    .filter(time=>time!==null&&time>now).sort((a,b)=>a-b)[0];
  if(boundary!==undefined)boundaryTimer=setTimeout(refreshSeasonClock,Math.min(2147483647,boundary-now+5));
}
function showSeason(source) {
  seasonSource=source;
  const data=seasonData=seasonAt(source);
  showLinks('season-links',data.links??[]);
  const summary=homeSeason(data);
  officialVideos.setSeason(data.title,summary.theme);
  byId('hero-season').textContent=summary.label;
  const title=byId('home-title');
  const parts=summary.title.split(/:\s*/);
  title.replaceChildren();
  if(parts.length===2) { title.append(document.createTextNode(parts[0]+':'),document.createElement('br'),document.createTextNode(parts[1])); }
  else title.textContent=summary.title;
  title.closest('.season-hero').dataset.season=summary.theme;
  renderUrgent();
  const target = byId('season-content');
  target.replaceChildren(make('h2', data.title || '시즌 자료 없음', 'schedule-heading'),
    make('p', '일정 확인일 ' + (data.verifiedAt?sourceDate(data.verifiedAt):'미확인') + (data.timingVerifiedAt ? ' · 시각 근거 확인일 '+sourceDate(data.timingVerifiedAt) : '') + ' · KST', 'schedule-meta'));
  if (data.upcoming) target.append(make('p', '다음 시즌: ' + data.upcoming.title.replace(/^[^·]*·\s*/,'') + ' · ' + koreaTime(data.upcoming.startsAt).slice(5) + ' 시작 예상', 'schedule-meta'));
  const cards = make('ul', '', 'season-cards');
  for (const item of data.passCards ?? []) {const row=withTitleIcon(make('li', item.kind + ': ' + item.title),'cards');if(item.card)row.append(previewControl(item.card,item.title));cards.append(row);}
  for (const item of data.otherCards ?? []) {const row=withTitleIcon(make('li', item.title + ' · ' + item.note),'cards');if(item.card)row.append(previewControl(item.card,item.title));cards.append(row);}
  const sorted = [...(data.events??[])].sort((a, b) => kstStart(a).localeCompare(kstStart(b)));
  const today=make('section','','season-today');
  today.id='season-today';
  today.setAttribute('aria-label','다음 일정');
  const calendar=seasonCalendar(sorted, data.verifiedAt, data.mainEventIds??[]);
  calendar.querySelector('.calendar-day-panel').after(today);
  target.append(calendar);
  renderSeasonToday();
  if (cards.children.length) target.append(withTitleIcon(make('h3', '시즌 패스 및 신규 카드', 'schedule-subheading'),'cards'), cards);
  const lastDate = item => calendarRange(item)[1];
  const remaining = sorted.filter(item => lastDate(item) >= data.verifiedAt);
  const earlier = sorted.filter(item => lastDate(item) < data.verifiedAt);
  if (remaining.length) {
    const details = make('details', '', 'schedule-history');
    details.append(make('summary', '확인일 이후까지 이어지는 일정 ' + remaining.length + '건'), scheduleList(sortByEventState(remaining), eventDate));
    target.append(details);
  }
  if (earlier.length) {
    const details = make('details', '', 'schedule-history');
    details.append(make('summary', '이전 일정 ' + earlier.length + '건'), scheduleList(sortByEventState(earlier), eventDate));
    target.append(details);
  }
  scheduleNextBoundary();
}

// One dated list, newest first, instead of a separate box for every source.
function renderNews() {
  const rows=newsRows(news);
  byId('home-news-list').replaceChildren(...rows.map(row=>{
    const li=make('li',''),link=make('a',''),tag=make('span',row.tag,'board-tag'),date=make('time',shortDate(row.date));
    if(row.tone)tag.dataset.tone=row.tone;date.dateTime=row.date;link.href=row.url;
    link.append(tag,make('span',row.title,'board-title'),date);
    if(/^https:/.test(row.url)){link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label',row.tag+' '+row.title+' '+shortDate(row.date)+' (새 탭)');}
    if(row.guide)wireGuideLink(link,row.guide);
    li.append(link);return li;
  }));
  byId('home-news-status').hidden=rows.length>0;
}
function showUpdates(data) {
  news.updates=[['밸런스 조정 (OTA)','OTA','./ota.html?v=dev'],['클라이언트 패치','패치','./patch-notes.html?v=dev']].flatMap(([kind,tag,url])=>{
    const date=latestNotice(data,kind),record=(data.entries??[]).find(e=>e.kind===kind&&e.date===date);
    return record?[{tag,tone:'updates',url,date,title:record.note?.split(/[,，]/)[0]?.trim()||record.title}]:[];
  });
  renderNews();
}

// The home line names the same decks the tier page opens with.
function showTierNews(lists) {
  const {week,tiers}=tierDecks(lists.decks);
  if(!week)return;
  news.weekly=[{tag:'덱',tone:'strategy',url:'./meta.html?v=dev',date:week,title:'이번 주 1티어: '+tiers[0].decks.map(deck=>deck.name).join(', ')}];
  renderNews();
}
function showWeeklySummary(data) {
  const summary=latestWeekly(data);
  if(!summary)return;
  // Do not display an unmatched older report as a new season's week.
  if(byId('hero-season').textContent.startsWith(summary.date.slice(0,4)+'년 '+Number(summary.date.slice(5,7))+'월')) {
    byId('hero-week').textContent=summary.season;
    byId('hero-week').hidden=false;
  }
}
function supplementaryFailure(file) {
  if(file==='season') {
    byId('hero-season').textContent='시즌 정보 불러오기 실패';
    officialVideos.setSeason('');
    byId('home-urgent-content').replaceChildren(make('p','진행 일정을 불러오지 못했습니다.'));
    byId('season-content').replaceChildren(make('p','시즌 일정을 불러오지 못했습니다.'));
  }
  if(file==='updates'&&!byId('home-news-list').children.length)byId('home-news-status').textContent='소식을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.';
}
function loadSupplementary() {
  return Promise.all([
    ['season-links','season'],[null,'updates'],['external-links','external-links']
  ].map(([id,file])=>loadData(file).then(data=>{
    if(id)showLinks(id,data.links??[]);
    if(file==='external-links')showLinks('external-sites',data.externalSites??[]);
    if(file==='season'){showSeason(data); if(search.value.trim())renderSiteSearch();}
    if(file==='updates')showUpdates(data);
  }).catch(()=>{
    if(id)byId(id).replaceChildren(make('li','링크를 불러오지 못했습니다.'));
    if(file==='external-links')byId('external-sites').replaceChildren(make('li','링크를 불러오지 못했습니다.'));
    supplementaryFailure(file);
  })).concat(loadData('weekly-decks').catch(()=>null)))
    .then(results=>{
      showWeeklySummary(results.at(-1));
      return loadData('deck-lists').then(showTierNews).catch(()=>null);
    });
}
window.setInterval(refreshSeasonClock,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshSeasonClock();});
window.addEventListener('pageshow',refreshSeasonClock);

async function initialize() {
  const [data, categories] = await Promise.all([
    loadData('guides'), loadData('categories')
  ]);
  catalog = { ...data, categories };
  guides = new Map(catalog.guides.map(guide => [guide.id, guide]));
  categoryNames = new Map(catalog.categories.map(category => [category.id, category.name]));
  placementsByGuide = new Map(catalog.guides.map(guide => [guide.id, []]));
  for (const item of catalog.placements) placementsByGuide.get(item.id).push(item);
  for (const { id, name, color } of [{ id: '', name: '전체' }, ...catalog.categories]) {
    const button = make('button', '', 'category-filter');
    button.append(make('span', name), make('span', '', 'filter-count'));
    if (color) {
      button.style.setProperty('--category', color);
      button.dataset.tone = id;
    }
    button.type = 'button';
    button.dataset.category = id;
    button.addEventListener('click', () => { expandSection('guides'); location.hash = id ? 'guides=' + id : 'guides'; });
    filters.append(button);
  }
  news.guides = catalog.guides.filter(guide => guide.publishedAt).map(guide => {
    return {tag: '공략', url: guide.url, date: guide.publishedAt.slice(0, 10), title: guideDisplay(guide).title, guide: guide.id};
  });
  renderNews();
  for (const link of document.querySelectorAll('[data-guide]')) {
    link.href = guides.get(link.dataset.guide).url;
    wireGuideLink(link, link.dataset.guide);
  }
  renderPersonal();
  byId('personal-link').addEventListener('click', () => {
    search.value = '';
    renderSiteSearch();
    render();
    if (location.hash === '#personal') byId('personal').scrollIntoView();
  });
  byId('reset-search').addEventListener('click', () => {
    search.value = '';
    renderSiteSearch();
    if (location.hash !== '#guides') location.hash = 'guides';
    expandSection('guides');
    render();
    byId('guides-title').focus({ preventScroll: true });
    byId('guides').scrollIntoView();
  });
  byId('search-recovery').addEventListener('click', () => {
    const action = byId('search-recovery').dataset.action;
    if (action === 'all') {
      location.hash = 'guides';
      expandSection('guides');
      render();
      byId('guides-title').focus({preventScroll: true});
      byId('guides').scrollIntoView();
    } else if (action === 'edit') {
      search.focus({preventScroll: true});
      byId('search-form').scrollIntoView({block:'nearest'});
    }
  });
  search.addEventListener('input', () => { render(); renderSiteSearch(); });
  byId('search-form').addEventListener('submit', event => {
    event.preventDefault();
    expandSection('guides');
    byId('guides').scrollIntoView();
  });
  byId('load-status').hidden = true;
  navigate();
}

initializeFolds();
initializePreferences();
document.querySelector('.header-search').addEventListener('click', event => {
  event.preventDefault();
  if (location.hash !== '#guides') location.hash = 'guides';
  showPage();
  search.focus({preventScroll:true});
  byId('search-form').scrollIntoView({block:'start'});
});
window.addEventListener('hashchange', turnPage);
showPage();
const initialHash = location.hash;
const supplementaryReady = loadSupplementary();
const guidesReady = initialize().catch(() => {
  byId('load-status').textContent = '공략 데이터를 불러오지 못했습니다. 새로고침하거나 하단의 가이드 모음 원문을 이용해 주세요.';
});

// Initial deep links must wait for the asynchronous list heights to settle.
Promise.all([supplementaryReady, guidesReady]).then(() => {
  if (initialHash === location.hash && initialHash) navigate();
});
showPublicCounts();
