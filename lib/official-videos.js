import { CHANNEL_ID, VIDEO_ID, developerSeason, validVideo, validSnapshot } from '../js/official-video-model.js';

export const FRESH_MS=6*60*60*1000;
export const RETAIN_SECONDS=29*24*60*60;
export const RETRY_SECONDS=15*60;
export const CACHE_KEY='official-videos:v1';
export const RETRY_KEY='official-videos:retry:v1';
const API='https://www.googleapis.com/youtube/v3/';
export function secondsFromDuration(value) {
  const m=/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value??'');
  return m ? (+m[1]||0)*86400+(+m[2]||0)*3600+(+m[3]||0)*60+(+m[4]||0) : 0;
}
export function selectVideos(items, now=Date.now()) {
  const videos=[];
  for(const item of items??[]){
    const snippet=item?.snippet;
    if(snippet?.channelId!==CHANNEL_ID || snippet.liveBroadcastContent!=='none' ||
       item?.status?.privacyStatus!=='public' || item.liveStreamingDetails ||
       typeof item.status.embeddable!=='boolean')continue;
    const video={id:item.id,title:snippet.title,publishedAt:snippet.publishedAt,
      durationSeconds:secondsFromDuration(item.contentDetails?.duration),embeddable:item.status.embeddable};
    // Data API has no reliable public Shorts field. Conservatively exclude <=3 minutes.
    if(validVideo(video) && Date.parse(video.publishedAt)<=now)videos.push(video);
  }
  videos.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||a.id.localeCompare(b.id));
  const snapshot={channelId:CHANNEL_ID,checkedAt:new Date(now).toISOString(),general:null,seasons:{}};
  for(const video of videos){
    const season=developerSeason(video.title);
    if(season){snapshot.seasons[season.key]??=video;}
    else if(!/\bDeveloper Update\b/i.test(video.title))snapshot.general??=video;
  }
  return snapshot;
}
async function requestApi(resource, params, key, fetcher) {
  const url=new URL(resource,API);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  url.searchParams.set('key',key);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4500);
  try {
    const response=await fetcher(url,{signal:controller.signal});
    if(!response.ok)throw new Error('YouTube unavailable');
    const data=await response.json();
    if(!Array.isArray(data.items))throw new Error('Invalid YouTube response');
    return data;
  } finally {clearTimeout(timer);}
}
export async function fetchOfficialVideos(key, fetcher=fetch, now=Date.now()) {
  const channel=await requestApi('channels',{part:'contentDetails',id:CHANNEL_ID},key,fetcher);
  const uploads=channel.items.find(x=>x.id===CHANNEL_ID)?.contentDetails?.relatedPlaylists?.uploads;
  if(typeof uploads!=='string'||!/^UU[A-Za-z0-9_-]{22}$/.test(uploads))throw new Error('Official channel unavailable');
  const list=await requestApi('playlistItems',{part:'contentDetails',playlistId:uploads,maxResults:'50'},key,fetcher);
  const ids=[...new Set(list.items.map(x=>x.contentDetails?.videoId).filter(x=>typeof x==='string'&&VIDEO_ID.test(x)))];
  if(!ids.length)throw new Error('Official uploads unavailable');
  const data=await requestApi('videos',{part:'snippet,contentDetails,status,liveStreamingDetails',id:ids.join(',')},key,fetcher);
  return selectVideos(data.items,now);
}
function retained(snapshot,now) {
  const age=now-Date.parse(snapshot?.checkedAt);
  return validSnapshot(snapshot) && age>=0 && age<RETAIN_SECONDS*1000 ? snapshot : null;
}
// KV is required for refresh so the previous confirmed data survives individual requests.
export async function cachedOfficialVideos(env, {fetcher=fetch,now=Date.now()}={}) {
  const kv=env?.YOUTUBE_VIDEO_CACHE, key=env?.YOUTUBE_API_KEY;
  if(!kv||typeof key!=='string'||!key.trim())return null;
  let old;
  try {
    old=retained(await kv.get(CACHE_KEY,'json'),now);
    if(old && now-Date.parse(old.checkedAt)<FRESH_MS)return {snapshot:old,stale:false};
    if(await kv.get(RETRY_KEY))return old?{snapshot:old,stale:true}:null;
  } catch {return null;}
  try {
    const snapshot=await fetchOfficialVideos(key,fetcher,now);
    if(!validSnapshot(snapshot))throw new Error('Invalid selection');
    await kv.put(CACHE_KEY,JSON.stringify(snapshot),{expirationTtl:RETAIN_SECONDS});
    return {snapshot,stale:false};
  } catch {
    try {await kv.put(RETRY_KEY,'1',{expirationTtl:RETRY_SECONDS});}catch{}
    return old?{snapshot:old,stale:true}:null;
  }
}
