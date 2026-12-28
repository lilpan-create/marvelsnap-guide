import { homeSeason, latestWeekly, latestNotice, activeMainEvent, shortDate } from './home-summary.js?v=221';
import { categoryTitleIcon, guideTitleIcon, scheduleTitleIcon, serviceTitleIcon, withTitleIcon } from './title-icons.js?v=221';
import { pageRoute } from './navigation.js?v=129';
import { filterGuideResults, searchContext, searchRecovery } from './search.js?v=221';
import { calendarMonths, monthWeeks, calendarDay, calendarRange, weekBands, koreaDate } from './calendar.js?v=131';
import { guideDisplay } from './presentation.js?v=203';
import { scheduleTone } from './tones.js?v=117';
import { createFoldState, bindFold, bindDescription } from './disclosures.js?v=116';
import { STORAGE_KEY, readPreferences, writePreferences, toggleBookmark, recordRecent } from './preferences.js?v=110';
import { GUIDE_VIEW_PREFIX, createGuideViews, guideViewLabel, isGuideOpen } from './guide-views.js?v=221';

const byId = id => document.getElementById(id);
const search = byId('query');
const result = byId('results');
const filters = byId('filters');
const previewToggle = byId('guide-preview-toggle');
function syncPreviewVisibility() {
  byId('page-guides').dataset.summary = previewToggle.checked ? 'shown' : 'hidden';
  for (const preview of document.querySelectorAll('.guide-preview')) preview.hidden = !previewToggle.checked;
}
previewToggle.addEventListener('change', syncPreviewVisibility);
syncPreviewVisibility();
let catalog;
let categoryNames;
let guides;
let placementsByGuide;
const foldState = createFoldState();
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
    if (hash === location.hash && (link.hasAttribute('data-page-link') || link.hasAttribute('data-bottom-link') || ['#personal','#starter','#season','#updates','#external','#feedback'].includes(hash))) {
      event.preventDefault();
      navigate();
    }
    const key = hash.startsWith('#guides=') ? 'guides' : hash.slice(1);
    expandSection(key);
    if (hash === '#season') { const calendar = document.querySelector('.season-calendar'); if (calendar) calendar.open = true; }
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
const guideViews = createGuideViews();

function updateGuideViewCount(node) {
  const state = guideViews.read(node.dataset.viewCountId);
  node.textContent = guideViewLabel(state);
  node.title = state.persistent ? '이 브라우저에서 원문 링크를 연 횟수' : '브라우저 저장이 불가능하여 현재 탭의 원문 열람 횟수만 표시';
}

function syncGuideViewCounts() {
  const nodes = document.querySelectorAll('[data-view-count-id]');
  const wasPersistent = guideViews.isPersistent();
  for (const node of nodes) updateGuideViewCount(node);
  if (wasPersistent && !guideViews.isPersistent()) for (const node of nodes) updateGuideViewCount(node);
}

function guideViewCount(id) {
  const node = make('span', '', 'guide-view-count');
  node.dataset.viewCountId = id;
  updateGuideViewCount(node);
  return node;
}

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
    if (isGuideOpen(event)) {
      guideViews.record(id);
      syncGuideViewCounts();
    }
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
    if (event.key === null || event.key?.startsWith(GUIDE_VIEW_PREFIX)) syncGuideViewCounts();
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
  stats.append(label, guideViewCount(item.id));
  meta.append(stats, actions);
  node.append(heading);
  if (preview) node.append(preview);
  if (context) node.append(context);
  node.append(meta);
  if (detail) node.append(detail);
  if (descriptionIds.length) link.setAttribute('aria-describedby', descriptionIds.join(' '));
  return node;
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
  return group;
}

function render() {
  const query = search.value.trim();
  const active = location.hash.startsWith('#guides=') ? location.hash.slice(8) : '';
  const selected = categoryNames.has(active) ? active : '';
  const { shown, counts } = filterGuideResults(catalog, placementsByGuide, categoryNames, query, selected);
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
  // unfiltered catalogue exposes its existing seven contiguous categories.
  const grouped = !query && !selected;
  result.classList.toggle('grouped-results', grouped);
  if (grouped) {
    result.replaceChildren(...catalog.categories.map(category => ({
      category, items: shown.filter(item => item.category === category.id)
    })).filter(({items}) => items.length).map(({category,items}) => categoryGroup(category,items)));
  } else result.replaceChildren(...shown.map(card));
}


function showPage() {
  const hash = location.hash;
  const page = pageRoute(hash);
  for (const panel of document.querySelectorAll('[data-page]')) panel.hidden = panel.dataset.page !== page;
  for (const link of document.querySelectorAll('[data-page-link]')) {
    if (link.dataset.pageLink === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const bottom = hash === '#personal' ? 'personal' : page;
  for (const link of document.querySelectorAll('[data-bottom-link]')) {
    if (link.dataset.bottomLink === bottom) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('feedback').hidden = hash !== '#feedback';
  const key = hash.startsWith('#guides=') ? 'guides' : hash.slice(1);
  expandSection(key);
  if (hash === '#starter') expandSection('starter');
  document.title = ({home:'시즌·홈',guides:'공략',tools:'데이터·도구'})[page] + ' | 마블스냅 통합 가이드';
}

function navigate() {
  showPage();
  if (['#personal','#starter'].includes(location.hash)) search.value = '';
  if (catalog) render();
  const hash = location.hash;
  const target = hash === '#starter' ? byId('starter-section') : hash.startsWith('#guides=') ? byId('guides') : ['#season','#updates','#personal','#external','#feedback'].includes(hash) ? byId(hash.slice(1)) : null;
  if (target) target.scrollIntoView();
  else window.scrollTo(0, 0);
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
    const basis = ({'server-reset':' · 공지 리셋 기준','weekly-reset':' · 주간 교체 기준','reported-utc':' · UTC 기록 환산','ota-schedule':' · OTA 일정표 기준'})[item.timeBasis] ?? '';
    return [item.startsAt, item.endsAt].filter(Boolean).map(value => koreaTime(value) + (item.timeBasis === 'ota-schedule' ? '경' : '')).join(' ~ ') + ' (KST)' + basis;
  }
  return [item.startDate, item.endDate].filter(Boolean).map(sourceDate).join(' ~ ') + ' · 원문 날짜 (한국 시각 미확인)';
}

function scheduleRow(item, date) {
  const row = make('li', '', 'schedule-row');
  row.dataset.tone = scheduleTone(item.kind);
  const value = make('div', date, 'schedule-date');
  const body = make('div', '', 'schedule-body');
  const kind = make('span', item.kind, 'schedule-kind');
  const title = withTitleIcon(make('a', item.title, 'schedule-title'), scheduleTitleIcon(item.kind));
  title.href = item.url;
  body.append(kind, title);
  if (item.note) body.append(make('p', item.note));
  if (item.timeNote) body.append(make('p', item.timeNote, 'schedule-time-note'));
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

function seasonCalendar(events, verifiedAt, mainIds=[]) {
  const months = calendarMonths(events);
  const wrapper = make('details', '', 'season-calendar');
  wrapper.open = true;
  wrapper.append(make('summary', '월간 달력 보기'));
  const panel = make('div', '', 'calendar-panel');
  const header = make('div', '', 'calendar-header');
  const prev = make('button', '‹ 이전', 'calendar-nav');
  const next = make('button', '다음 ›', 'calendar-nav');
  prev.type = next.type = 'button';
  prev.setAttribute('aria-label', '이전 달');
  next.setAttribute('aria-label', '다음 달');
  const title = make('h4', '', 'calendar-month');
  title.id = 'calendar-month';
  header.append(prev, title, next);
  const weekdays = make('div', '', 'calendar-weekdays');
  weekdays.setAttribute('aria-hidden', 'true');
  weekdays.append(...['일','월','화','수','목','금','토'].map(day => make('span', day)));
  const grid = make('div', '', 'calendar-days');
  grid.setAttribute('role','group');
  grid.setAttribute('aria-labelledby',title.id);
  const detailHeading = make('h4', '', 'calendar-detail-heading');
  detailHeading.setAttribute('role','status');
  detailHeading.tabIndex = -1;
  const detail = make('div', '', 'calendar-detail');
  detail.id = 'calendar-detail';
  const toneLabels = new Map([['','전체'],['updates','신규 콘텐츠·OTA'],['modes','게임 모드·이벤트'],['economy','상점·보상']]);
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
  const today = koreaDate();
  const initialDate = months.includes(today.slice(0,7)) ? today : verifiedAt;
  let index = Math.max(0, months.indexOf(initialDate.slice(0,7)));
  let selected = initialDate.startsWith(months[index]) ? initialDate : months[index] + '-01';

  function setCalendarSelection(date, eventId) {
    for (const button of grid.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(eventId ? button.dataset.eventId === eventId : button.dataset.date === date));
    }
  }

  function showDate(date) {
    selected = date;
    setCalendarSelection(date, null);
    const { items } = calendarDay(events, date, activeTone);
    detailHeading.textContent = sourceDate(date) + ' · ' + items.length + '건';
    detail.replaceChildren(items.length ? scheduleList(items, eventDate) : make('p', activeTone ? '선택한 종류의 등록된 일정이 없습니다.' : '등록된 일정이 없습니다.'));
  }

  function showEvent(item) {
    setCalendarSelection(null, item.id);
    detailHeading.textContent = '선택한 이벤트';
    const back = make('button', '날짜별 일정으로 돌아가기', 'calendar-detail-back');
    back.type = 'button';
    back.addEventListener('click', () => {
      showDate(selected);
      grid.querySelector('[data-date="' + selected + '"]')?.focus();
    });
    detail.replaceChildren(scheduleList([item], eventDate), back);
    detailHeading.focus({preventScroll:true});
    detailHeading.scrollIntoView({block:'nearest'});
  }

  function showMonth() {
    const month = months[index];
    const weeks = monthWeeks(month);
    title.textContent = month.slice(0, 4) + '년 ' + Number(month.slice(5)) + '월';
    prev.disabled = index === 0;
    next.disabled = index === months.length - 1;
    const monthCells=[];
    const shortLabels={arena:'아레나','team-clash':'팀 클래시',draft:'드래프트',winterverse:'윈터버스',twitch:'트위치'};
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
        const { items, tones } = calendarDay(events, day, activeTone);
        const count = items.length;
        const button = make('button', '', 'calendar-day');
        button.type = 'button';
        button.dataset.date = day;
        button.style.gridColumn=String(col+1);
        button.style.gridRow='1';
        if(day===today)button.setAttribute('aria-current','date');
        const labels = tones.map(tone => toneLabels.get(tone)).join(', ');
        button.setAttribute('aria-label', sourceDate(day) + ' 일정 ' + count + '건' + (labels ? ' (' + labels + ')' : ''));
        button.setAttribute('aria-controls', detail.id);
        const markers = make('span', '', 'calendar-markers');
        markers.setAttribute('aria-hidden','true');
        for (const tone of tones) {
          const dot = make('span', '', 'calendar-marker');
          dot.dataset.tone = tone;
          markers.append(dot);
        }
        button.append(make('span', String(Number(day.slice(8)))),make('span', count ? String(count) : '—', 'calendar-count'),markers);
        button.addEventListener('click', () => showDate(day));
        row.append(button);
      }
      for (const band of weekBands(events,week,mainIds,activeTone)) {
        const {item,from,to,lane}=band;
        const unknown=!item.startsAt&&!item.endsAt;
        const stripe=make('button','','calendar-event-band');
        stripe.type='button';
        stripe.dataset.eventId=item.id;
        stripe.dataset.tone=scheduleTone(item.kind);
        stripe.dataset.uncertain=String(unknown);
        stripe.style.gridColumn=from+' / '+(to+1);
        stripe.style.gridRow=String(lane+2);
        stripe.title=item.title+' · '+eventDate(item);
        stripe.setAttribute('aria-label',stripe.title+' · 이벤트 상세 보기');
        stripe.setAttribute('aria-controls',detail.id);
        stripe.addEventListener('click',()=>showEvent(item));
        const narrow=to-from<2;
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
  prev.addEventListener('click', () => { if (index > 0) { index--; showMonth(); if (prev.disabled) next.focus(); } });
  next.addEventListener('click', () => { if (index < months.length - 1) { index++; showMonth(); if (next.disabled) prev.focus(); } });
  const calendarGrid = make('div', '', 'calendar-grid-panel');
  const calendarHint = make('p', '날짜·띠 선택: 상세 보기 · KST · 점선: 시각 미확인', 'calendar-hint');
  const calendarHelp = make('details', '', 'calendar-help');
  calendarHelp.append(make('summary', '일정 표시 및 시각 기준'),
    make('p', '날짜 또는 이벤트 띠를 선택하세요. 한국 표준시(KST). 시각 미확인 일정은 원문 날짜로, 해당 메인 이벤트는 점선 띠로 표시합니다. 등록 일정은 실제 운영 상태가 아닙니다. 리셋/주간 교체 환산 및 시각 미확인 일정은 구분합니다.', 'schedule-meta'));
  calendarGrid.append(header, typeFilters, calendarHint, weekdays, grid, calendarHelp);
  const detailPanel = make('div', '', 'calendar-day-panel');
  detailPanel.append(detailHeading, detail);
  panel.append(calendarGrid, detailPanel);
  wrapper.append(panel);
  showMonth();
  return wrapper;
}

function showSeason(data) {
  const summary = homeSeason(data);
  byId('hero-season').textContent = summary.label;
  byId('home-title').textContent = summary.title;
  const hero = document.querySelector('.season-hero');
  hero.dataset.poster = String(summary.poster);
  if (!summary.poster) {
    const img=byId('hero-image');
    img.src='./assets/banners/home-banner-wide.jpg';
    img.width=1920; img.height=640;
  }
  const active = activeMainEvent(data);
  byId('home-event').hidden = !active;
  if (active) {
    byId('home-event-name').textContent = active.title + ' 진행 중';
    byId('home-event-date').textContent = shortDate(active.endsAt) + ' ' + active.endsAt.slice(11,16) + ' KST';
    byId('home-event').title = '등록된 일정 기준 · 실제 서버 운영 여부와 구분';
  }
  const target = byId('season-content');
  if (!data.events?.length) {
    target.replaceChildren(make('p', '확인된 일정이 아직 등록되지 않았습니다.'));
    return;
  }
  target.replaceChildren(withTitleIcon(make('h3', data.title, 'schedule-heading'),'calendar'),
    make('p', '일정 확인일 ' + sourceDate(data.verifiedAt) + (data.timingVerifiedAt ? ' · 시각 근거 확인일 '+sourceDate(data.timingVerifiedAt) : '') + ' · KST', 'schedule-meta'));
  const cards = make('ul', '', 'season-cards');
  for (const item of data.passCards ?? []) cards.append(withTitleIcon(make('li', item.kind + ': ' + item.title),'cards'));
  for (const item of data.otherCards ?? []) cards.append(withTitleIcon(make('li', item.title + ' · ' + item.note),'cards'));
  const sorted = [...data.events].sort((a, b) => a.startDate.localeCompare(b.startDate));
  target.append(seasonCalendar(sorted, data.verifiedAt, data.mainEventIds));
  if (cards.children.length) target.append(withTitleIcon(make('h4', '시즌 패스 및 신규 카드', 'schedule-subheading'),'cards'), cards);
  const lastDate = item => calendarRange(item)[1];
  const remaining = sorted.filter(item => lastDate(item) >= data.verifiedAt);
  const earlier = sorted.filter(item => lastDate(item) < data.verifiedAt);
  if (remaining.length) {
    const details = make('details', '', 'schedule-history');
    details.append(make('summary', '확인일 이후까지 이어지는 일정 ' + remaining.length + '건'), scheduleList(remaining, eventDate));
    target.append(details);
  }
  if (earlier.length) {
    const details = make('details', '', 'schedule-history');
    details.append(make('summary', '이전 일정 ' + earlier.length + '건'), scheduleList(earlier, eventDate));
    target.append(details);
  }
}

function showUpdates(data) {
  for (const [id, kind] of [['home-ota-date','밸런스 조정 (OTA)'],['home-patch-date','클라이언트 패치']]) {
    const date = latestNotice(data,kind);
    const time = byId(id);
    time.textContent = shortDate(date);
    if (date) time.dateTime=date;
  }
  const target = byId('update-content');
  if (!data.entries?.length) {
    target.replaceChildren(make('p', '등록된 업데이트가 없습니다.'));
    return;
  }
  target.replaceChildren(make('p', '확인일 ' + sourceDate(data.verifiedAt) + ' · 공식 패치 공지 날짜 기준', 'schedule-meta'),
    scheduleList([...data.entries].sort((a, b) => b.date.localeCompare(a.date)), item => sourceDate(item.date)));
}

function showWeeklySummary(data) {
  const summary = latestWeekly(data);
  if (!summary) return;
  byId('home-meta-source').textContent = shortDate(summary.date) + ' · ' + summary.source;
  byId('home-meta-name').textContent = summary.season + ' 티어 덱';
  byId('home-meta-chips').replaceChildren(...summary.decks.map(name => make('span', name)));
  // Do not display an old month's week as a new season's week.
  if (byId('hero-season').textContent.startsWith(summary.date.slice(0,4)+'년 '+Number(summary.date.slice(5,7))+'월')) {
    byId('hero-week').textContent = summary.season;
    byId('hero-week').hidden = false;
  }
}
function loadSupplementary() {
  return Promise.all([
    ['season-links', 'season'], ['update-links', 'updates'], ['external-links', 'external-links']
  ].map(([id, file]) => loadData(file).then(data => {
      showLinks(id, data.links);
      if (data.shortcuts) showLinks('tool-shortcuts', data.shortcuts);
      if (file === 'season') showSeason(data);
      if (file === 'updates') showUpdates(data);
    }).catch(() => {
      byId(id).replaceChildren(make('li', '링크를 불러오지 못했습니다.'));
      if (file === 'season') byId('season-content').replaceChildren(make('p', '시즌 일정을 불러오지 못했습니다.'));
      if (file === 'updates') byId('update-content').replaceChildren(make('p', '패치 정보를 불러오지 못했습니다.'));
    })).concat(loadData('weekly-decks').catch(() => null))).then(results => showWeeklySummary(results.at(-1)));
}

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
  byId('starter').replaceChildren(...catalog.placements
    .filter(item => item.category === 'beginner').map(card));
  for (const link of document.querySelectorAll('[data-guide]')) {
    link.href = guides.get(link.dataset.guide).url;
    wireGuideLink(link, link.dataset.guide);
  }
  renderPersonal();
  byId('personal-link').addEventListener('click', () => {
    search.value = '';
    render();
    if (location.hash === '#personal') byId('personal').scrollIntoView();
  });
  byId('reset-search').addEventListener('click', () => {
    search.value = '';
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
  search.addEventListener('input', render);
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
window.addEventListener('hashchange', navigate);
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
