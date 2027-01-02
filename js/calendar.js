import { scheduleTone } from './tones.js?v=dev';

// Only explicit KST timestamps change a published date. A single timestamp
// marks its own boundary day, not an inferred period using another time basis.
// startDate and endDate keep the date of the source. What a reader sees comes
// from here: the KST timestamp, or the KST date when no time was published.
export const kstStart = item => item.startsAt?.slice(0, 10) ?? item.kstStartDate ?? item.startDate;
export const kstEnd = item => item.endsAt?.slice(0, 10) ?? item.kstEndDate ?? item.endDate;
export function calendarRange(item) {
  const start = item.startsAt?.slice(0, 10);
  const end = item.endsAt?.slice(0, 10);
  if (start || end) return [start ?? end, end ?? start];
  return [kstStart(item), kstEnd(item) ?? kstStart(item)];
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

// Main events of one type get their own shade, in registered order, so that
// neighbouring stripes never share a color. The hue family still tells the type.
export function eventShades(events, mainIds) {
  const kinds=new Map(events.map(e=>[e.id,scheduleTone(e.kind)])), used={}, shades=new Map();
  for (const id of mainIds) {
    const tone=kinds.get(id);
    if (!tone) continue;
    used[tone]=(used[tone]??-1)+1;
    shades.set(id,String(used[tone]%3));
  }
  return shades;
}

// Presentation only: these wordmarks replace the generic updates diamond.
export const CALENDAR_TYPE_MARKERS = Object.freeze([
  Object.freeze({type:'card',kind:'신규 카드',label:'신카',legend:'신규 카드'}),
  Object.freeze({type:'location',kind:'구역',label:'구역',legend:'신규 구역'}),
  Object.freeze({type:'ota',kind:'밸런스 조정 (OTA)',label:'OTA',legend:'밸런스 조정'})
]);
export function calendarMarkers(items, mainIds = []) {
  const ordinary = items.filter(item => !mainIds.includes(item.id));
  const special = CALENDAR_TYPE_MARKERS
    .filter(marker => ordinary.some(item => item.kind === marker.kind));
  const tones = ['updates','modes','economy'].filter(tone =>
    ordinary.some(item => scheduleTone(item.kind) === tone) && (tone !== 'updates' || !special.length));
  return [...special.map(marker => ({tone:'updates',type:marker.type,label:marker.kind})),
    ...tones.map(tone => ({tone}))];
}

// KST civil-day arithmetic uses UTC only to number civil dates, never to
// infer missing event instants or use the device's local timezone.
export function dateNumber(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? Date.parse(day + 'T00:00:00Z') / 86400000 : NaN;
}
export function addCivilDays(day, count) {
  return new Date((dateNumber(day)+count)*86400000).toISOString().slice(0,10);
}
export function weekDates(day) {
  const start=addCivilDays(day,-new Date(day+'T00:00:00Z').getUTCDay());
  return Array.from({length:7},(_,i)=>addCivilDays(start,i));
}
export function monthShift(month, offset) {
  const date=new Date(month+'-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth()+offset);
  return date.toISOString().slice(0,7);
}
export function knownInstant(value) {
  // A date or timezone-less ISO string must not turn into a local instant.
  if (typeof value!=='string' || !/T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const time=Date.parse(value);
  return Number.isFinite(time)?time:null;
}
export function eventState(item, now=Date.now()) {
  const start=knownInstant(item.startsAt), end=knownInstant(item.endsAt);
  const today=koreaDate(new Date(now));
  const first=start!==null?koreaDate(new Date(start)):kstStart(item);
  const last=end!==null?koreaDate(new Date(end)):(kstEnd(item)??(start!==null?koreaDate(new Date(start)):kstStart(item)));
  if (end!==null && now>=end) return 'ended';
  if (start!==null && now<start) return 'upcoming';
  // A date from before the official notice never says that something is on.
  if (item.forecast) return 'unknown';
  if (start!==null && end!==null && start<=now && now<end) return 'active';
  if (start===null && first && today<first) return 'upcoming';
  if (end===null && last && today>last) return 'ended';
  // Date-only and one-sided schedules cannot establish an active interval.
  return 'unknown';
}
export function eventDDay(item, now=Date.now()) {
  const end=knownInstant(item.endsAt);
  if (end===null || now>=end) return null;
  return dateNumber(koreaDate(new Date(end)))-dateNumber(koreaDate(new Date(now)));
}
export function ddayLabel(item, now=Date.now()) {
  const d=eventDDay(item,now);
  return d===null?'':d===0?'오늘 종료':'D-'+d;
}
// One scale for every event: a full gauge is seven days or more left, so the
// shortest gauge is always the one that ends first.
const FULL=7*86400000;
export function timeLeft(item, now=Date.now()) {
  const end=knownInstant(item.endsAt);
  if (end===null || now>=end) return null;
  const left=end-now, soon=left<86400000, hours=Math.floor(left/3600000);
  return {value:Math.min(100,left/FULL*100), soon,
    label:!soon?ddayLabel(item,now):hours?hours+'시간 남음':Math.max(1,Math.floor(left/60000))+'분 남음'};
}
export function activeEvents(events, now=Date.now()) {
  return events.filter(item=>eventState(item,now)==='active')
    .sort((a,b)=>knownInstant(a.endsAt)-knownInstant(b.endsAt)||a.id.localeCompare(b.id));
}
export function sortByEventState(events, now=Date.now()) {
  const rank={active:0,upcoming:1,unknown:2,ended:3};
  return [...events].sort((a,b)=>rank[eventState(a,now)]-rank[eventState(b,now)]||
    (knownInstant(a.endsAt)??knownInstant(a.startsAt)??Infinity)-(knownInstant(b.endsAt)??knownInstant(b.startsAt)??Infinity)||
    calendarRange(a)[0].localeCompare(calendarRange(b)[0])||a.id.localeCompare(b.id));
}
// Today counts only what is not over yet; other days keep their full record.
export function dayCount(items, day, now=Date.now()) {
  const ended=day===koreaDate(new Date(now)) ? items.filter(item=>eventState(item,now)==='ended').length : 0;
  return {count:items.length-ended, ended,
    label:(items.length-ended)+'건'+(ended?' · 종료 '+ended+'건':'')};
}

// A release or a balance change has no end time to wait for, so its known
// start is enough to say what happened. Other gaps stay marked as unconfirmed.
const STARTED={'신규 카드':'출시됨','밸런스 조정 (OTA)':'적용됨'};
export function eventStatus(item, now=Date.now()) {
  const state=eventState(item,now), dday=ddayLabel(item,now);
  const start=knownInstant(item.startsAt), today=koreaDate(new Date(now));
  if (item.forecast) return {state,label:state==='upcoming'?'예상':'예상일 지남 · 공식 확인 전'};
  if (state==='active') return {state,label:'진행 중 · '+dday};
  if (state==='upcoming') return {state,label:start===null&&dday?dday:'예정'};
  if (start!==null && !item.endsAt && !item.endDate) {
    // The OTA time is approximate, so its own day is not called finished yet.
    if (item.timeBasis==='ota-schedule' && state!=='ended') return {state,label:'오늘 적용 예정'};
    return {state:'released',label:STARTED[item.kind]??'시작됨'};
  }
  if (state==='ended') return {state,label:'종료'};
  if (dday) return {state,label:dday};
  if (kstStart(item)<today && kstEnd(item)>today) return {state,label:'기간 중 · 시각 미확인'};
  return {state,label:'시각 미확인'};
}
export function upcomingEvents(events, now=Date.now(), limit=3) {
  return events.filter(item=>eventState(item,now)==='upcoming')
    .sort((a,b)=>calendarRange(a)[0].localeCompare(calendarRange(b)[0])||
      (knownInstant(a.startsAt??a.endsAt)??Infinity)-(knownInstant(b.startsAt??b.endsAt)??Infinity)||a.id.localeCompare(b.id))
    .slice(0,limit);
}

// season.json may hold the next season. Its dates are listed ahead of time, and
// it becomes the current one at its own start, without another release.
export function seasonAt(data, now=Date.now()) {
  const next=data?.next, start=knownInstant(next?.startsAt);
  if (start===null) return data;
  const events=data.events??[], coming=next.events??[], main=data.mainEventIds??[], nextMain=next.mainEventIds??[];
  if (now<start) return {...data,upcoming:{title:next.title,startsAt:next.startsAt},events:[...events,...coming],mainEventIds:[...main,...nextMain]};
  // Longer events, such as a login calendar, carry over into the new season.
  const day=koreaDate(new Date(start));
  const kept=events.filter(item=>{const end=knownInstant(item.endsAt);return end!==null?end>start:calendarRange(item)[1]>=day;})
    .filter(item=>item.endsAt||item.endDate);
  const ids=new Set(kept.map(item=>item.id));
  return {...next,events:[...coming,...kept],mainEventIds:[...nextMain,...main.filter(id=>ids.has(id))]};
}
