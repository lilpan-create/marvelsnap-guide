// Shared validation and selection. Only the verified MarvelSnap channel is accepted.
export const CHANNEL_ID = 'UCgsbO683Z1-_FknDdKmyrMA';
export const CHANNEL_URL = 'https://www.youtube.com/@MarvelSnap';
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DEVELOPER_UPDATE = /^(.+?)\s*\|\s*Developer Update\s*\|\s*([A-Za-z]+)\s+(\d{4})\s*$/i;
const normalize = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
export function developerSeason(title) {
  const m = DEVELOPER_UPDATE.exec(title ?? '');
  const month = m && MONTHS.findIndex(x => normalize(x) === normalize(m[2]));
  return m && month >= 0 ? {name: normalize(m[1]), key: m[3]+'-'+String(month+1).padStart(2,'0')} : null;
}
export function seasonIdentity(title) {
  const m = /^(\d{4})년\s*(\d{1,2})월\s*·\s*(.+)$/.exec(title ?? '');
  if (!m || +m[2]<1 || +m[2]>12) return null;
  return {key: m[1]+'-'+m[2].padStart(2,'0'),name:normalize(m[3])};
}
export function validVideo(v) {
  return !!v && typeof v.id==='string' && VIDEO_ID.test(v.id) &&
    typeof v.title==='string' && v.title.trim().length>0 && v.title.length<=300 &&
    typeof v.publishedAt==='string' && /^\d{4}-\d{2}-\d{2}(?:T.*Z)?$/.test(v.publishedAt) && Number.isFinite(Date.parse(v.publishedAt)) &&
    Number.isInteger(v.durationSeconds) && v.durationSeconds>180 &&
    (v.embeddable===true || v.embeddable===false || v.embeddable===null);
}
export function validSnapshot(value) {
  return !!value && value.channelId===CHANNEL_ID && typeof value.checkedAt==='string' && Number.isFinite(Date.parse(value.checkedAt)) &&
    (value.general===null || validVideo(value.general) && !developerSeason(value.general.title)) &&
    !!value.seasons && typeof value.seasons==='object' && !Array.isArray(value.seasons) &&
    Object.entries(value.seasons).every(([key,v])=> validVideo(v) && developerSeason(v.title)?.key===key);
}
export function seasonVideoFor(snapshot,title) {
  const season=seasonIdentity(title);
  const video=season && snapshot?.seasons?.[season.key];
  return validVideo(video) && developerSeason(video.title)?.name===season.name ? video : null;
}
export function watchUrl(id) {
  if (!VIDEO_ID.test(id)) throw new Error('invalid video ID');
  return 'https://www.youtube.com/watch?v='+id;
}
export function thumbnailUrl(id) {
  if (!VIDEO_ID.test(id)) throw new Error('invalid video ID');
  return 'https://i.ytimg.com/vi/'+id+'/maxresdefault.jpg';
}
export function thumbnailFallbackUrl(id) {
  if (!VIDEO_ID.test(id)) throw new Error('invalid video ID');
  return 'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';
}
export function playerUrl(id) {
  if (!VIDEO_ID.test(id)) throw new Error('invalid video ID');
  // Playback is requested only from an explicit user click.
  return 'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1&rel=0';
}
export function durationLabel(seconds) {
  const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=String(seconds%60).padStart(2,'0');
  return h ? h+':'+String(m).padStart(2,'0')+':'+s : m+':'+s;
}
