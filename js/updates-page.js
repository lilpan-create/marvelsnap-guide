import {previewControl} from './card-preview.js?v=dev';
import { selectUpdates, updateSourceLinks } from './update-records.js?v=dev';
import { withTitleIcon } from './title-icons.js?v=dev';

const byId = id => document.getElementById(id);
const make = (tag, text = '', cls = '') => {
  const element = document.createElement(tag);
  element.className = cls;
  element.textContent = text;
  return element;
};
const type = document.querySelector('[data-update-type]').dataset.updateType;
const target = byId('update-content');
const GROUPS = [['nerf', '하향'], ['buff', '상향'], ['adjust', '조정']];
function changeRow({card, name, from, to, text}) {
  const row = make('li', '', 'change-row'), title = make(card ? 'a' : 'strong', name, 'change-name');
  if (card) title.href = './cards.html?v=dev#card=' + card;
  if(card){const wrap=make('span','','change-name-wrap');wrap.append(title,previewControl(card,name,{historical:true,anchor:title}));row.append(wrap);}else row.append(title);
  if (from) {
    const stats = make('span', '', 'change-stats'), [[c1, p1], [c2, p2]] = [from, to].map(value => value.split('/'));
    stats.append(from + ' → ', make('b', to));
    stats.setAttribute('aria-label', '비용 ' + c1 + ' 파워 ' + p1 + '에서 비용 ' + c2 + ' 파워 ' + p2 + '로');
    row.append(stats);
  }
  if (text) row.append(make('small', text));
  return row;
}
function changeList(changes) {
  const box = make('div', '', 'change-groups');
  box.append(make('p', '비용/파워 · 카드 ' + changes.length + '장', 'change-key'));
  for (const [type, label] of GROUPS) {
    const rows = changes.filter(change => change.type === type);
    if (!rows.length) continue;
    const list = make('ul', '', 'change-list'), head = make('h3', label + ' ' + rows.length + '장', 'change-head');
    head.dataset.type = type;
    list.append(...rows.map(changeRow));
    box.append(head, list);
  }
  return box;
}
function notice(item) {
  const row = make('li', '', 'schedule-row');
  row.dataset.tone = 'updates';
  row.dataset.updateId = item.id;
  const date = make('time', item.date.replaceAll('-', '.'), 'schedule-date');
  date.dateTime = item.date;
  const body = make('div', '', 'schedule-body');
  const link = withTitleIcon(make('a', item.title, 'schedule-title'), 'calendar');
  link.href = item.url;
  body.append(make('span', item.kind, 'schedule-kind'), link, item.changes?.length ? changeList(item.changes) : make('p', item.note));
  row.append(date, body);
  return row;
}
try {
  const url = new URL('../data/updates.json', import.meta.url);
  url.search = new URL(import.meta.url).search;
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json();
  const items = selectUpdates(data, type);
  const sources = updateSourceLinks(data, type);
  byId('update-count').textContent = items.length + '건';
  if (data.verifiedAt) {
    byId('update-date').textContent = '확인일 ' + data.verifiedAt.replaceAll('-', '.') + ' · 한국 날짜 기준';
    byId('update-date').hidden = false;
  }
  const list = make('ul', '', 'schedule-list');
  list.append(...items.map(notice));
  target.replaceChildren(items.length ? list : make('p', '등록된 기록이 없습니다.'));
  byId('update-links').replaceChildren(...sources.map(({title,url}) => {
    const item = make('li');
    const link = withTitleIcon(make('a',title),'calendar');
    link.href = url;
    item.append(link);
    return item;
  }));
} catch {
  target.replaceChildren(make('p', '업데이트 기록을 불러오지 못했습니다.'));
  byId('update-count').textContent = '';
  byId('update-date').hidden = true;
  byId('update-links').replaceChildren(make('li','관련 원문을 불러오지 못했습니다.'));
} finally {
  target.setAttribute('aria-busy','false');
}
