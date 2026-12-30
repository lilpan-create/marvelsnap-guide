import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageRoute } from '../js/navigation.js';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('all legacy share links and new navigation map to the intended view', () => {
  for (const hash of ['', '#home', '#updates', '#feedback']) assert.equal(pageRoute(hash),'home');
  for (const hash of ['#guides','#guides=beginner','#guides=economy','#guides=tools','#guides=strategy','#guides=archetype','#guides=updates','#guides=modes','#guides=lore','#personal','#starter']) assert.equal(pageRoute(hash),'guides');
  for (const hash of ['#season','#season=2027-01-03']) assert.equal(pageRoute(hash),'season');
  for (const hash of ['#tools','#external']) assert.equal(pageRoute(hash),'tools');
});
test('approved season banner is the first home content; all prior anchors remain', () => {
  assert.match(html, /id="page-home" data-page="home">\s*<section class="hero season-hero"/);
  assert.match(html, /id="page-guides" data-page="guides" hidden/);
  assert.match(html, /id="page-tools" data-page="tools" hidden/);
  assert.equal([...html.matchAll(/data-page-link="/g)].length,5);
  assert.deepEqual([...html.matchAll(/data-bottom-link="([^"]+)"/g)].map(m=>m[1]),['home','season','guides','tools','personal']);
  assert.match(html,/id="page-season" data-page="season" hidden/);
  assert.ok(html.indexOf('id="season"')>html.indexOf('id="page-season"'));
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
});
test('guide and data sections reside in separate page containers', () => {
  const guide = html.slice(html.indexOf('id="page-guides"'),html.indexOf('id="page-tools"'));
  const tool = html.slice(html.indexOf('id="page-tools"'),html.indexOf('id="feedback"'));
  for (const id of ['search-form','search-more','guides','personal']) assert.ok(guide.includes('id="'+id+'"'));
  for (const url of ['cards.html','meta.html','currency.html']) assert.ok(tool.includes(url));
  // The operator's own deck maker is private, so visitors get no link to it.
  assert.doesNotMatch(html,/snap-deck-maker/);
  assert.ok(tool.includes('id="external"'));
  assert.ok(!guide.includes('id="season"'));
});
