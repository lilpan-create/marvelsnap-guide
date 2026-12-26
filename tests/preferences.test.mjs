import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, normalizePreferences, readPreferences, writePreferences, toggleBookmark, recordRecent, MAX_RECENT } from '../js/preferences.js';

test('default, malformed and duplicate values normalize safely', () => {
  assert.deepEqual(normalizePreferences(null), {bookmarks:[], recent:[], theme:'dark'});
  assert.deepEqual(normalizePreferences({bookmarks:['a','a',null,2,''], recent:['b','b','a'], theme:'bad'}), {bookmarks:['a'], recent:['b','a'], theme:'dark'});
  assert.deepEqual(readPreferences(() => ({getItem:()=>'{not json'})), {state:normalizePreferences(null),available:true});
});

test('bookmark toggle by guide ID, independent of placement', () => {
  let state = normalizePreferences(null);
  state = toggleBookmark(state,'dc-644250');
  state = toggleBookmark(state,'dc-123');
  assert.deepEqual(state.bookmarks,['dc-123','dc-644250']);
  assert.deepEqual(toggleBookmark(state,'dc-644250').bookmarks,['dc-123']);
});

test('recent list newest first, unique, capped at ten', () => {
  let state = normalizePreferences(null);
  for (let i=0;i<12;i++) state=recordRecent(state,'id-'+i);
  assert.equal(state.recent.length,MAX_RECENT);
  assert.equal(state.recent[0],'id-11');
  assert.equal(state.recent.at(-1),'id-2');
  state=recordRecent(state,'id-4');
  assert.equal(state.recent[0],'id-4');
  assert.equal(new Set(state.recent).size,MAX_RECENT);
  assert.deepEqual(state.bookmarks,[]);
});

test('persistence round trip including theme, removal and clearing', () => {
  const map = new Map();
  const storage=()=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)});
  let state = {...normalizePreferences(null),theme:'light'};
  state=recordRecent(toggleBookmark(state,'dc-1'),'dc-1');
  assert.equal(writePreferences(state,storage),true);
  assert.ok(map.has(STORAGE_KEY));
  assert.deepEqual(readPreferences(storage),{state,available:true});
  state={...toggleBookmark(state,'dc-1'),recent:[]};
  assert.equal(writePreferences(state,storage),true);
  assert.deepEqual(readPreferences(storage).state,{bookmarks:[],recent:[],theme:'light'});
});

test('blocked storage and quota failure do not throw', () => {
  const blocked=()=>{throw new Error('blocked');};
  assert.equal(readPreferences(blocked).available,false);
  assert.equal(writePreferences(normalizePreferences(null),blocked),false);
  assert.equal(writePreferences(normalizePreferences(null),()=>({setItem:()=>{throw new Error('quota');}})),false);
});
