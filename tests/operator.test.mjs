import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recentDays,openChecks,findDecks} from '../js/operator.js';
import {deckCode} from '../js/deck.js';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),read=f=>JSON.parse(text('data/'+f+'.json'));
const {onRequestGet}=await import('data:text/javascript,'+encodeURIComponent(text('functions/api/operator.js')));
const rows=[{name:'total',n:9},{name:'day:2026-12-30',n:4},{name:'guide:dc-1',n:2}],VIEWS={prepare:()=>({all:async()=>({results:rows})})};
const ask=(env,key)=>onRequestGet({env,request:new Request('https://x.test/api/operator',{headers:key?{Authorization:'Bearer '+encodeURIComponent(key)}:{}})});
test('visits open only with the right key, and never without one set',async()=>{
 const env={VIEWS,OPERATOR_KEY:'긴 열쇠 1234567890 abc'};
 assert.equal((await ask(env)).status,401);assert.equal((await ask(env,'wrong')).status,401);
 const ok=await ask(env,env.OPERATOR_KEY);assert.deepEqual(await ok.json(),{total:9,days:{'2026-12-30':4},guides:{'dc-1':2}});assert.equal(ok.headers.get('Cache-Control'),'no-store');
 assert.equal((await ask({VIEWS},'')).status,503);assert.equal((await ask({VIEWS,OPERATOR_KEY:'short'},'short')).status,503);
});
test('quiet days are zero, not missing',()=>{assert.deepEqual(recentDays({'2026-12-30':4},'2026-12-31',3),[{day:'2026-12-29',n:0},{day:'2026-12-30',n:4},{day:'2026-12-31',n:0}]);});
test('checks name what is due and drop what is over',()=>{
 const data={season:read('season'),decks:read('deck-lists'),updates:read('updates'),weekly:read('weekly-decks'),cards:read('cards').cards};
 const at=t=>Object.fromEntries(openChecks(data,Date.parse(t)).map(c=>[c.title,c.items]));
 const now=at('2026-12-30T12:00:00+09:00');assert.ok(now['아직 예상인 일정'].length);assert.ok(!now['주간 티어표']);assert.ok(now['하향된 카드가 든 옛 덱'].length);
 assert.ok(at('2027-01-10T12:00:00+09:00')['주간 티어표']);assert.ok(!at('2027-03-01T12:00:00+09:00')['아직 예상인 일정']);
});
test('pasted text gives decks, with known ones marked',()=>{
 const cards=read('cards').cards,decks=read('deck-lists').decks,known=decks[0],fresh=cards.filter(c=>c.cost===2).slice(0,12).map(c=>c.id);
 const got=findDecks('1. 아는 덱\n'+deckCode(known.cards)+'\n\n새 덱: '+deckCode(fresh)+'\n'+deckCode(fresh)+'\n아무 글자',cards,decks);
 assert.deepEqual(got.map(d=>[d.name,d.state]),[['새 덱','new'],['1. 아는 덱','known']]);assert.equal(findDecks('',cards,decks).length,0);
});
test('the operator page stays out of menus, search and visit counts',()=>{
 const page=text('operator.html');assert.match(page,/noindex/);assert.doesNotMatch(page,/js\/views\.js/);
 for(const f of ['index.html','cards.html','deck.html','my-decks.html','meta.html'])assert.doesNotMatch(text(f),/operator\.html/);
});
