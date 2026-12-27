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
