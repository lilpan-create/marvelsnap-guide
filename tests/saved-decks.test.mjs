import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DECK_LIMIT} from '../js/deck.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('saved decks lead the saved screen and the written limit is the real one',()=>{
 const home=read('index.html'),deck=read('deck.html');
 assert.ok(home.indexOf('id="saved-decks-list"')<home.indexOf('id="bookmarks-list"'));
 for(const page of [home,deck]) assert.ok(page.includes(DECK_LIMIT+'개까지 저장할 수 있'));
 assert.match(deck,/id="deck-saved-jump" href="\.\/\?v=dev#personal"/);
});
