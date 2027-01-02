import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHANNEL_ID, validSnapshot, seasonVideoFor, developerSeason, playerUrl, watchUrl, durationLabel, thumbnailUrl, thumbnailFallbackUrl} from '../js/official-video-model.js';
import {selectVideos, fetchOfficialVideos, cachedOfficialVideos, secondsFromDuration,FRESH_MS,RETAIN_SECONDS,CACHE_KEY,RETRY_KEY} from '../lib/official-videos.js';
import {onRequestGet} from '../functions/api/official-videos.js';
import {createVideoEntry,createOfficialVideoController} from '../js/official-video.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const seed=JSON.parse(read('data/official-videos.json'));
const at=Date.parse('2027-01-02T00:00:00Z');
const current='2026년 12월 · Doomsday: Unleashed';
const next='2027년 1월 · Doomsday: Reckoning';
const item=(id,title,publishedAt='2026-12-21T12:00:00Z',duration='PT4M47S',extra={})=>({
  id,snippet:{channelId:CHANNEL_ID,title,publishedAt,liveBroadcastContent:'none'},
  status:{privacyStatus:'public',embeddable:true},contentDetails:{duration},...extra
});
const general=item('Aka5JkpJ7co',seed.general.title);
const season=item('UUZ2upQkJFk',seed.seasons['2026-12'].title,'2026-11-30T12:00:00Z','PT17M13S');
const nextvid=item('abcdefghijk','Doomsday: Reckoning | Developer Update | January 2027','2027-01-01T00:00:00Z','PT5M');
test('verified static seed and exact active-season identity; rollover never mislabels the old video',()=>{
  assert.ok(validSnapshot(seed));assert.equal(seasonVideoFor(seed,current).id,'UUZ2upQkJFk');
  assert.equal(seasonVideoFor(seed,next),null);assert.equal(seasonVideoFor(seed,'2026년 12월 · Another season'),null);
  assert.deepEqual(developerSeason(nextvid.snippet.title),{name:'doomsday: reckoning',key:'2027-01'});
  assert.equal(watchUrl(seed.general.id),'https://www.youtube.com/watch?v=Aka5JkpJ7co');
  assert.match(playerUrl(seed.general.id),/^https:\/\/www\.youtube-nocookie\.com\/embed\/Aka5JkpJ7co\?/);
  assert.match(playerUrl(seed.general.id),/rel=0/);assert.match(thumbnailUrl(seed.general.id),/maxresdefault\.jpg$/);assert.match(thumbnailFallbackUrl(seed.general.id),/mqdefault\.jpg$/);
  assert.throws(()=>playerUrl('../a?x=evil'));assert.equal(durationLabel(1033),'17:13');
  assert.equal(secondsFromDuration('PT1H2M3S'),3723);
});
test('latest general and monthly developer updates are independently selected, filtering shorts, streams, other channels, private and future items',()=>{
  const shorts=item('aaaaaaaaaaa','Short','2027-01-01T00:00:00Z','PT3M');
  const stream=item('bbbbbbbbbbb','Live','2027-01-01T00:00:00Z','PT2H',{liveStreamingDetails:{actualEndTime:'2027-01-01T04:00:00Z'}});
  const wrong=item('ccccccccccc','Other','2027-01-01T00:00:00Z','PT5M');wrong.snippet.channelId='other';
  const privateItem=item('ddddddddddd','Private','2027-01-01T00:00:00Z');privateItem.status.privacyStatus='private';
  const future=item('eeeeeeeeeee','Future','2027-02-01T00:00:00Z');
  const old=item('fffffffffff','Older','2026-12-10T00:00:00Z');
  const result=selectVideos([shorts,stream,wrong,privateItem,future,old,season,general,nextvid],at);
  assert.ok(validSnapshot(result));assert.equal(result.general.id,general.id);
  assert.equal(seasonVideoFor(result,current).id,season.id);assert.equal(seasonVideoFor(result,next).id,nextvid.id);
  const blocked=item('ggggggggggg','Newest','2027-01-01T00:00:00Z');blocked.status.embeddable=false;
  assert.equal(selectVideos([general,blocked],at).general.embeddable,false);
});
function mockAPI(items=[season,general]){
  const calls=[];
  const fetcher=async url=>{
    const u=new URL(url);calls.push(u.pathname);
    assert.equal(u.hostname,'www.googleapis.com');assert.equal(u.searchParams.get('key'),'secret-test');
    const name=u.pathname.split('/').at(-1);
    return Response.json({items:name==='channels'?[{id:CHANNEL_ID,contentDetails:{relatedPlaylists:{uploads:'UU'+CHANNEL_ID.slice(2)}}}]:
      name==='playlistItems'?items.map(x=>({contentDetails:{videoId:x.id}})):items});
  };
  return {calls,fetcher};
}
test('actual API request shapes use fixed official channel, upload list and video details; response excludes the key',async()=>{
  const {fetcher,calls}=mockAPI();
  const result=await fetchOfficialVideos('secret-test',fetcher,at);
  assert.equal(result.general.id,general.id);assert.deepEqual(calls,['/youtube/v3/channels','/youtube/v3/playlistItems','/youtube/v3/videos']);
  assert.doesNotMatch(JSON.stringify(result),/secret-test/);
});
function memoryKV(){
  const data=new Map(),writes=[];
  return {writes,data,get:async(k,kind)=>{const v=data.get(k);return !v?null:kind==='json'?JSON.parse(v):v;},
    put:async(k,v,opts)=>{writes.push({k,opts});data.set(k,v);}};
}
test('cache avoids repeat requests then retains last confirmed data on error, with retry suppression and expiry',async()=>{
  const kv=memoryKV(),env={YOUTUBE_API_KEY:'secret-test',YOUTUBE_VIDEO_CACHE:kv};
  const {fetcher,calls}=mockAPI();
  const first=await cachedOfficialVideos(env,{fetcher,now:at});assert.equal(first.stale,false);
  assert.equal(kv.writes[0].opts.expirationTtl,RETAIN_SECONDS);
  await cachedOfficialVideos(env,{fetcher,now:at+1});assert.equal(calls.length,3);
  let failures=0;const fail=async()=>{failures++;throw new Error('network');};
  const stale=await cachedOfficialVideos(env,{fetcher:fail,now:at+FRESH_MS+1});
  assert.equal(stale.stale,true);assert.deepEqual(stale.snapshot,first.snapshot);
  assert.equal(kv.writes.at(-1).k,RETRY_KEY);
  await cachedOfficialVideos(env,{fetcher:fail,now:at+FRESH_MS+2});assert.equal(failures,1);
  assert.equal(await cachedOfficialVideos(env,{fetcher:fail,now:at+RETAIN_SECONDS*1000}),null);
});
test('missing credential or other host fails without exposing API key or accessing storage',async()=>{
  assert.equal(await cachedOfficialVideos({}),null);
  const response=await onRequestGet({request:new Request('https://example.com/api/official-videos'),env:{YOUTUBE_API_KEY:'private-key'}});
  assert.equal(response.status,503);assert.doesNotMatch(await response.text(),/private-key/);
  assert.equal((await onRequestGet({request:new Request('https://snapguide-kr.pages.dev/api/official-videos'),env:{}})).status,503);
});
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.attributes={};this.dataset={};this.classList={add:()=>{}};this.hidden=false;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,fn){this.handlers[k]=fn;}
  focus(){this.focused=true;}
  click(){this.handlers.click?.();}
  querySelector(){return this.children[0];}
}
const walk=(node,tag)=>node.tag===tag?[node]:node.children.flatMap(n=>walk(n,tag));
const tick=()=>new Promise(r=>setImmediate(r));
test('actual video component creates iframe only on click, stops playback, offers explicit original link, and respects blocked embedding',async t=>{
  const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};t.after(()=>{globalThis.document=original;});
  const entry=createVideoEntry(seed.general);
  assert.equal(walk(entry.root,'iframe').length,0);assert.equal(walk(entry.root,'img').length,1);
  const img=walk(entry.root,'img')[0];assert.equal(img.src,thumbnailUrl(seed.general.id));img.handlers.error();assert.equal(img.src,thumbnailFallbackUrl(seed.general.id));
  assert.equal(walk(entry.root,'a')[0].href,watchUrl(seed.general.id));
  const [play,close]=walk(entry.root,'button');assert.equal(close.hidden,true);play.click();
  const iframe=walk(entry.root,'iframe')[0];assert.equal(iframe.src,playerUrl(seed.general.id));assert.equal(iframe.allowFullscreen,true);
  assert.equal(iframe.referrerPolicy,'strict-origin-when-cross-origin');assert.equal(entry.playing(),true);assert.equal(close.hidden,false);
  close.click();assert.equal(entry.playing(),false);assert.equal(walk(entry.root,'iframe').length,0);assert.equal(play.focused,true);
  const blocked=createVideoEntry({...seed.general,embeddable:false});assert.equal(walk(blocked.root,'button').length,0);assert.ok(walk(blocked.root,'a').length);
});
test('actual controller waits for visible tab, stops media on navigation, and does not reuse a December video in January',async t=>{
  const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};t.after(()=>{globalThis.document=original;});
  const sp=new Element('section'),gp=new Element('section');sp.append(new Element('div'));gp.append(new Element('div'));
  let requests=0;const ctl=createOfficialVideoController({seasonPanel:sp,generalPanel:gp,liveEnabled:false,fetcher:async()=>{requests++;return Response.json(seed);}});
  ctl.showPage('season');await tick();assert.equal(requests,0);
  ctl.setSeason(current,'doomsday');ctl.showPage('home');await tick();assert.equal(requests,1);
  assert.equal(sp.dataset.season,'doomsday');assert.equal(walk(sp,'h3')[0].textContent,seed.seasons['2026-12'].title);
  walk(sp,'button')[0].click();assert.equal(walk(sp,'iframe').length,1);
  ctl.showPage('tools');assert.equal(walk(sp,'iframe').length,0);assert.equal(walk(gp,'h3')[0].textContent,seed.general.title);
  ctl.setSeason(next,'doomsday');ctl.showPage('home');assert.equal(walk(sp,'iframe').length,0);assert.equal(walk(sp,'h3').length,0);
  assert.match(walk(sp,'p')[0].textContent,/아직 확인되지/);assert.equal(requests,1);
});
test('first live response replaces a manual date-only seed even in the first Korean morning; later failure preserves the live data',async t=>{
  const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};t.after(()=>{globalThis.document=original;});
  const sp=new Element('section'),gp=new Element('section');sp.append(new Element('div'));gp.append(new Element('div'));
  let now=Date.parse('2027-01-01T16:00:00Z'),fail=false;
  const live={...seed,checkedAt:'2027-01-01T16:00:00Z',general:{...seed.general,id:'abcdefghijk',title:'Latest general video',publishedAt:'2027-01-01T15:10:00Z'}};
  const ctl=createOfficialVideoController({seasonPanel:sp,generalPanel:gp,liveEnabled:true,now:()=>now,fetcher:async url=>{
    if(String(url).includes('/data/'))return Response.json(seed);
    if(fail)return new Response('',{status:503});
    return Response.json({snapshot:live,stale:false});
  }});
  ctl.showPage('tools');await tick();assert.equal(walk(gp,'h3')[0].textContent,live.general.title);
  now+=FRESH_MS+1;fail=true;await ctl.refresh();
  assert.equal(walk(gp,'h3')[0].textContent,live.general.title);
  assert.ok(walk(gp,'p').some(x=>x.textContent==='마지막 확인 영상'));
});
test('season player is between existing urgent and news panels in home only, and meets embed minimum',()=>{
  const html=read('index.html'),home=html.slice(html.indexOf('id="page-home"'),html.indexOf('id="page-season"'));
  assert.match(home,/id="home-urgent"[\s\S]*id="official-season-video"[\s\S]*id="home-highlights"[\s\S]*id="home-news"/);assert.equal((html.match(/id="official-season-video"/g)||[]).length,1);
  assert.match(html,/id="page-tools"[\s\S]*id="external"[\s\S]*id="official-general-video"/);
  assert.match(read('css/official-video.css'),/aspect-ratio:16\/9; min-height:200px/);
});
