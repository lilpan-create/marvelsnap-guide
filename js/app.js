import { matches } from './search.js';

const byId = id => document.getElementById(id);
const search = byId('query');
const result = byId('results');
const filters = byId('filters');
let catalog;
let categoryNames;
let guides;
let placementsByGuide;

function make(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function card(item) {
  const id = item.category ?? item.categories[0];
  const category = catalog.categories.find(value => value.id === id);
  const node = make('article', '', 'card');
  node.style.setProperty('--category', category.color);
  const label = make('div', (item.categories ?? [id]).map(value => categoryNames.get(value)).join(' · '), 'category');
  const heading = make('h3', '');
  const link = make('a', item.title);
  link.href = item.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', item.title + ' (원문, 새 탭)');
  const indicator = make('span', '↗', 'card-link-indicator');
  indicator.setAttribute('aria-hidden', 'true');
  link.append(indicator);
  heading.append(link);
  node.append(label, heading);
  if (item.description) node.append(make('p', item.description));
  return node;
}

function render() {
  const query = search.value.trim();
  const active = location.hash.startsWith('#guides=') ? location.hash.slice(8) : '';
  const selected = categoryNames.has(active) ? active : '';
  const items = selected
    ? catalog.placements.filter(item => item.category === selected)
    : query ? catalog.guides : catalog.placements;
  const shown = items.filter(item => matches(
    guides.get(item.id), placementsByGuide.get(item.id), categoryNames, query
  ));
  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.dataset.category === selected));
  }
  byId('discovery').hidden = Boolean(query);
  byId('count').textContent = shown.length ? `${shown.length}건` : '조건에 맞는 공략이 없습니다.';
  result.replaceChildren(...shown.map(card));
}

function navigate() {
  render();
  if (location.hash.startsWith('#guides=')) byId('guides').scrollIntoView();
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
    const link = make('a', title);
    link.href = url;
    item.append(link);
    return item;
  }));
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
  const categoryCounts = new Map();
  for (const { category } of catalog.placements) {
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
  for (const { id, name, color } of [{ id: '', name: '전체' }, ...catalog.categories]) {
    const count = id ? categoryCounts.get(id) ?? 0 : catalog.placements.length;
    const button = make('button', '', 'category-filter');
    button.append(make('span', name), make('span', String(count), 'filter-count'));
    if (color) button.style.setProperty('--category', color);
    button.type = 'button';
    button.dataset.category = id;
    button.addEventListener('click', () => { location.hash = id ? 'guides=' + id : 'guides'; });
    filters.append(button);
  }
  byId('starter').replaceChildren(...catalog.placements
    .filter(item => item.category === 'beginner').map(card));
  for (const link of document.querySelectorAll('[data-guide]')) {
    link.href = guides.get(link.dataset.guide).url;
  }
  for (const [id, file] of [
    ['season-links', 'season'], ['update-links', 'updates'], ['external-links', 'external-links']
  ]) {
    loadData(file).then(data => {
      showLinks(id, data.links);
      if (data.shortcuts) showLinks('tool-shortcuts', data.shortcuts);
    }).catch(() => {
      byId(id).replaceChildren(make('li', '링크를 불러오지 못했습니다.'));
    });
  }
  search.addEventListener('input', render);
  byId('search-form').addEventListener('submit', event => {
    event.preventDefault();
    byId('guides').scrollIntoView();
  });
  window.addEventListener('hashchange', navigate);
  byId('load-status').hidden = true;
  navigate();
}

initialize().catch(() => {
  byId('load-status').textContent = '공략 데이터를 불러오지 못했습니다. 새로고침하거나 하단의 가이드 모음 원문을 이용해 주세요.';
});
