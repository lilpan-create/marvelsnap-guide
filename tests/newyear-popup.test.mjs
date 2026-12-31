import test from 'node:test';
import assert from 'node:assert/strict';
import { START, END, STORAGE_KEY, koreaDay, inCampaign, isHome,
  parseGreetingState, mayShow, markShown, writableStorage } from '../js/newyear-popup.js';

const empty = {lastShown:'', dismissed:false};
test('campaign opens at Korean New Year, closes exactly at Jan 4 midnight', () => {
  assert.equal(koreaDay(START), '2027-01-01');
  assert.equal(koreaDay(END), '2027-01-04');
  assert.equal(inCampaign(START-1), false);
  assert.equal(inCampaign(START), true);
  assert.equal(inCampaign(END-1), true);
  assert.equal(inCampaign(END), false);
  assert.equal(inCampaign(NaN), false);
});
test('only actual home entry qualifies, not deep links or feedback', () => {
  for (const hash of ['', '#home']) assert.equal(isHome(hash), true);
  for (const hash of ['#season','#guides','#tools','#personal','#feedback','#guides=beginner','#main']) {
    assert.equal(isHome(hash), false);
    assert.equal(mayShow(START,hash,empty),false);
  }
});
test('one impression per KST calendar day, even with refresh or home navigation', () => {
  assert.equal(mayShow(START,'',empty),true);
  const saved = markShown(START,empty);
  assert.equal(mayShow(START+23*3600000,'#home',saved),false);
  assert.equal(mayShow(START+24*3600000,'#home',saved),true);
  assert.equal(mayShow(END,'#home',saved),false);
});
test('opt-out persists across all campaign dates', () => {
  const state = {...markShown(START,empty),dismissed:true};
  for (const t of [START, START+86400000, END-1]) assert.equal(mayShow(t,'',state),false);
});
test('invalid or malformed storage does not break the site', () => {
  for(const v of [null,'oops','[]','null','{"lastShown":2,"dismissed":"true"}']) {
    assert.deepEqual(parseGreetingState(v),empty);
  }
  assert.deepEqual(parseGreetingState('{"lastShown":"2027-01-02","dismissed":true}'),{lastShown:'2027-01-02',dismissed:true});
});
test('storage probe falls back to session, fails closed if both are blocked', () => {
  const map = new Map();
  const session = {setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const denied={setItem(){throw new Error('blocked');}};
  assert.equal(writableStorage({localStorage:denied,sessionStorage:session}),session);
  assert.equal(map.has(STORAGE_KEY+':probe'),false);
  assert.equal(writableStorage({localStorage:denied,sessionStorage:denied}),null);
  assert.equal(writableStorage({get localStorage(){throw new Error('blocked')},sessionStorage:session}),session);
});
