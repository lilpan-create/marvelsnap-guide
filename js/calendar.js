import { scheduleTone } from './tones.js?v=117';

// Only explicit KST timestamps change a published date. A single timestamp
// marks its own boundary day, not an inferred period using another time basis.
export function calendarRange(item) {
  const start = item.startsAt?.slice(0, 10);
  const end = item.endsAt?.slice(0, 10);
  if (start || end) return [start ?? end, end ?? start];
  return [item.startDate, item.endDate ?? item.startDate];
}

export function eventsOnDay(events, day, tone = '') {
  return events.filter(item => {
    const [start, end] = calendarRange(item);
    return start <= day && day <= end && (!tone || scheduleTone(item.kind) === tone);
  });
}

export function calendarMonths(events) {
  if (!events.length) return [];
  const starts = events.map(item => calendarRange(item)[0]).sort();
  const ends = events.map(item => calendarRange(item)[1]).sort();
  let cursor = new Date(starts[0].slice(0, 7) + '-01T00:00:00Z');
  const last = ends.at(-1).slice(0, 7);
  const months = [];
  while (cursor.toISOString().slice(0, 7) <= last) {
    months.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export function monthDays(month) {
  const cursor = new Date(month + '-01T00:00:00Z');
  const blanks = cursor.getUTCDay();
  const days = [];
  while (cursor.toISOString().slice(0, 7) === month) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { blanks, days };
}

// Stable tone order, independent of the source event ordering.
export function calendarDay(events, day, tone = '') {
  const items = eventsOnDay(events, day, tone);
  const present = new Set(items.map(item => scheduleTone(item.kind)));
  return { items, tones: ['updates','modes','economy'].filter(key => present.has(key)) };
}

// Calendar is displayed in Korean civil dates; explicit unknown source dates
// remain distinct and are never silently shifted.
export function koreaDate(now = new Date()) {
  const fields = new Intl.DateTimeFormat('en-CA', {
    timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'
  }).formatToParts(now);
  const value = key => fields.find(field => field.type === key)?.value;
  return [value('year'),value('month'),value('day')].join('-');
}

export function monthWeeks(month) {
  const { blanks, days } = monthDays(month);
  const slots = [...Array(blanks).fill(null), ...days];
  while (slots.length % 7) slots.push(null);
  return Array.from({length:slots.length / 7}, (_,i) => slots.slice(i*7,i*7+7));
}

// Each stripe is clipped at the week and month boundaries. Independent
// nonoverlapping ranges reuse lanes; overlapping ranges never cover each other.
export function weekBands(events, week, mainIds, tone = '') {
  const allowed = new Set(mainIds);
  const first = week.find(Boolean), last = week.filter(Boolean).at(-1);
  if (!first || !last) return [];
  const bands = events.filter(e=>allowed.has(e.id) && (!tone || scheduleTone(e.kind)===tone))
    .map(item=>{
      const [start,end]=calendarRange(item);
      return {item,start,end};
    }).filter(b=>b.start<=last && b.end>=first)
    .map(b=>({...b,from:week.indexOf(b.start<first?first:b.start)+1,to:week.indexOf(b.end>last?last:b.end)+1}))
    .sort((a,b)=>a.start.localeCompare(b.start)||b.end.localeCompare(a.end)||a.item.id.localeCompare(b.item.id));
  const laneEnds=[];
  return bands.map(b=>{
    let lane=laneEnds.findIndex(end=>end<b.from);
    if(lane<0)lane=laneEnds.length;
    laneEnds[lane]=b.to;
    return {...b,lane,continuesBefore:b.start<first,continuesAfter:b.end>last};
  });
}
