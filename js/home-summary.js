import { activeEvents } from "./calendar.js?v=dev";
// The home page reads the same registered data as the archive pages.
export function homeSeason(data) {
  const title = typeof data?.title === 'string' ? data.title : '';
  const parts = /^(\d{4}년\s+\d{1,2}월)\s*·\s*(.+)$/.exec(title);
  return {
    label: parts ? parts[1] + ' 시즌' : '마블스냅 시즌',
    title: parts ? parts[2] : title || '마블스냅 통합 가이드',
    poster: parts?.[2].toLowerCase() === 'doomsday: unleashed',
    // Seasons of one story share a look; any other season has the plain hero.
    theme: /^doomsday\b/i.test(parts?.[2] ?? '') ? 'doomsday' : ''
  };
}
export function latestWeekly(data) {
  const reports = Array.isArray(data?.reports) ? data.reports : [];
  const report = reports.filter(r => r.mode === 'ranked' && r.date && r.season && r.sourceName && Array.isArray(r.decks))
    .sort((a,b) => b.date.localeCompare(a.date))[0];
  if (!report) return null;
  const minimum = Math.min(...report.decks.map(d => Number(d.tier)).filter(Number.isFinite));
  return { date: report.date, season: report.season, source: report.sourceName,
    decks: report.decks.filter(d => Number(d.tier) === minimum).slice(0,2).map(d => d.name),
    tierOne: report.decks.filter(d => Number(d.tier) === 1 && typeof d.url === "string" && d.url).slice(0,2), sourceUrl: report.sourceUrl };
}
export function latestNotice(data, kind) {
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  return entries.filter(e => e.kind === kind && /^\d{4}-\d{2}-\d{2}$/.test(e.date)).sort((a,b) => b.date.localeCompare(a.date))[0]?.date ?? null;
}
export function activeMainEvent(data, now=Date.now()) {
  const ids = data?.mainEventIds ?? [];
  // Never infer active status from dates without explicit KST instants.
  return activeEvents((data?.events ?? []).filter(e => ids.includes(e.id)), now)[0] ?? null;
}
export function shortDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? '');
  return match ? Number(match[2])+'.'+Number(match[3]) : '';
}
// Notices stay on the list; guides fill what is left, newest first.
export function newsRows({updates=[],weekly=[],guides=[]},limit=7) {
  const newest=rows=>[...rows].sort((a,b)=>b.date.localeCompare(a.date));
  const fixed=[...updates,...weekly];
  return newest([...fixed,...newest(guides).slice(0,Math.max(0,limit-fixed.length))]);
}
