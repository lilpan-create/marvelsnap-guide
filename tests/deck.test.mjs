import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog} from '../js/cards.js';
import {DECK_SIZE,DECK_LIMIT,cleanDeck,sortDeck,deckStats,synergyLinks,recommend,deckHash,readDeckHash,shortName,deckCode,parseDeckCode,readDecks,cleanName,nameOf} from '../js/deck.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {cards}=parseCatalog(JSON.parse(read('data/cards.json')),{published:true});
const twelve=['AntMan','Agent13','Quinjet','Angela','Okoye','Armor','Falcon','Mystique','Lockjaw','KaZar','DevilDinosaur','Thanos'];

test('a deck keeps known cards once each, up to twelve',()=>{
 assert.deepEqual(cleanDeck(['AntMan','antman','NoSuchCard',null,7],cards),['AntMan']);
 assert.equal(cleanDeck(cards.map(c=>c.id),cards).length,DECK_SIZE);
 assert.deepEqual(cleanDeck(undefined,cards),[]);
});
test('statistics count every card once and keep an empty deck without an average',()=>{
 const deck=sortDeck(twelve,cards),stats=deckStats(deck);
 assert.equal(deck.length,12);assert.equal(stats.curve.reduce((a,b)=>a+b),12);
 assert.equal(stats.average,deck.reduce((a,c)=>a+c.cost,0)/12);
 assert.ok(deck.every((c,i)=>!i||deck[i-1].cost<=c.cost));
 assert.ok(stats.words.every(([,n])=>n>1));
 assert.equal(deckStats([]).average,null);
});
test('every catalog synergy name resolves, and recommendations are linked cards outside the deck',()=>{
 const names=new Set(cards.map(nameOf));assert.equal(names.size,cards.length);
 for(const c of cards)for(const line of c.synergies.split('\n')){
  const at=line.indexOf(': ');if(at<0)continue;
  for(const name of line.slice(at+2).split(', '))assert.ok(names.has(name),c.id+': '+name);
 }
 const links=synergyLinks(cards),ids=['Carnage','Venom'],tips=recommend(ids,cards,links);
 assert.ok(tips.length);assert.equal(tips.length<=6,true);
 for(const t of tips){assert.ok(!ids.includes(t.card.id));for(const id of t.with)assert.ok(links.get(t.card.id).has(id)&&links.get(id).has(t.card.id));}
 assert.ok(tips.every((t,i)=>!i||tips[i-1].with.length>=t.with.length));
 assert.deepEqual(recommend([],cards,links),[]);
});
test('share links restore the deck and leave other fragments alone',()=>{
 assert.deepEqual(readDeckHash(deckHash(twelve),cards),twelve);
 assert.equal(deckHash([]),'');assert.equal(readDeckHash('#main',cards),null);assert.equal(readDeckHash('',cards),null);
 assert.deepEqual(readDeckHash('#deck=Nope',cards),[]);
});
test('short names are unique and deck codes survive a round trip in both formats',()=>{
 for(const [id,name] of [['Apocalypse','ApclpsA'],['Agent13','Agnt137'],['HighEvolutionary','HghEvltnr10'],['USAgent','USAgnt7']])assert.equal(shortName(id),name);
 assert.equal(new Set(cards.map(c=>shortName(c.id))).size,cards.length);
 const code=deckCode(twelve);
 assert.deepEqual(parseDeckCode(code,cards),{ids:twelve,missing:0});
 assert.deepEqual(parseDeckCode('# (1) Ant Man\n#\n'+code+'\n#\n# To use this deck, copy it',cards).ids,twelve);
 const long=btoa(JSON.stringify({Name:'Thanos',Cards:twelve.map(CardDefId=>({CardDefId}))}));
 assert.deepEqual(parseDeckCode(long,cards).ids,twelve);
 assert.deepEqual(parseDeckCode(btoa('AntMn6,Nope4'),cards),{ids:['AntMan'],missing:1});
 for(const bad of ['','???','abcd',btoa('{"Cards":3}'),btoa('{oops')])assert.throws(()=>parseDeckCode(bad,cards),/덱 코드를 읽지 못했습니다/);
 assert.throws(()=>deckCode(twelve.slice(1)));
});
test('damaged saved decks never stop the page',()=>{
 for(const raw of [null,'','{',"[]",'{"draft":5,"decks":[null,{"cards":"x"}]}'])assert.deepEqual(readDecks(raw,cards),{draft:[],decks:[]});
 const many={draft:['AntMan'],decks:Array(40).fill({name:'  가  나 ',cards:['Thanos','Gone']})},state=readDecks(JSON.stringify(many),cards);
 assert.equal(state.decks.length,DECK_LIMIT);assert.deepEqual(state.decks[0],{name:'가 나',cards:['Thanos']});assert.deepEqual(state.draft,['AntMan']);
 assert.equal(cleanName('가'.repeat(50)).length,30);
});
test('the page credits its source and is linked from tools and the catalog',()=>{
 const page=read('deck.html');
 assert.match(page,/class="deck-credit">[^\n]*<a href="https:\/\/snapcomplete\.com">SnapComplete<\/a>/);
 assert.match(page,/승률이 아닙니다/);assert.match(read('cards.html'),/href="\.\/deck\.html\?v=dev"/);
 assert.doesNotMatch(read('js/deck-page.js'),/innerHTML/);
});
