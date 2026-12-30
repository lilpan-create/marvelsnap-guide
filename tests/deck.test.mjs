import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog} from '../js/cards.js';
import {DECK_SIZE,DECK_LIMIT,cleanDeck,sortDeck,deckStats,synergyLinks,recommend,deckHash,readDeckHash,shortName,deckCode,longDeckCode,parseDeckCode,readDecks,cleanName,nameOf} from '../js/deck.js';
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

test('codes match the operator table taken from in-game deck codes, at every alignment',()=>{
 const rows=`Abomination QWJtbnRuQ LEFibW50bkI xBYm1udG5C
Agony QWduN LEFnbjU xBZ241
Apocalypse QXBjbHBzQ LEFwY2xwc0E xBcGNscHNB
Agent13 QWdudDEzN LEFnbnQxMzc xBZ250MTM3
AuntMay QW50TTc LEFudE03 xBbnRNN
BuckyBarnes QmNrQnJuc0I LEJja0JybnNC xCY2tCcm5zQ
DrDoomDoomsday RHJEbURtc2RF LERyRG1EbXNkR xEckRtRG1zZEU
EbonyMaw RWJuTXc4 LEVibk13O xFYm5Ndzg
HighEvolutionary SGdoRXZsdG5yMTA LEhnaEV2bHRucjEw xIZ2hFdmx0bnIxM
HydraBob SGRyQmI4 LEhkckJiO xIZHJCYjg
FriendlyNeighborhoodCarnage RnJuZGxOZ2hicmhkQ3JuZzFC LEZybmRsTmdoYnJoZENybmcxQ xGcm5kbE5naGJyaGRDcm5nMUI
USAgent VVNBZ250N LFVTQWdudDc xVU0FnbnQ3
X23 WDIzM LFgyMzM xYMjMz
KidOmega S2RPbWc4 LEtkT21nO xLZE9tZzg
MsMarvel TXNNcnZsO LE1zTXJ2bDg xNc01ydmw4
Magneto TWdudDc LE1nbnQ3 xNZ250N
Mystique TXN0cTg LE1zdHE4 xNc3RxO
RogueScionOfDivision UmdTY25PZkR2c24xN LFJnU2NuT2ZEdnNuMTQ xSZ1Njbk9mRHZzbjE0
ScarletWitchQueenOfChaos U2NybHRXdGNoUW5PZkNoczE4 LFNjcmx0V3RjaFFuT2ZDaHMxO xTY3JsdFd0Y2hRbk9mQ2hzMTg
SpiderMan2099 U3Bkck1uMjA5OUQ LFNwZHJNbjIwOTlE xTcGRyTW4yMDk5R
TheAncientOne VGhBbmNudE9uR LFRoQW5jbnRPbkQ xUaEFuY250T25E
Yellowjacket WWxsd2pja3RD LFlsbHdqY2t0Q xZbGx3amNrdEM
YelenaBelovaDoomsday WWxuQmx2RG1zZDE0 LFlsbkJsdkRtc2QxN xZbG5CbHZEbXNkMTQ
Zero WnI0 LFpyN xacjQ`.split('\n').map(l=>l.split(' '));
 assert.equal(rows.length,24);
 for(const [id,...parts] of rows){
  const n=shortName(id),whole=[btoa(n),btoa(','+n),btoa('?,'+n).slice(2)];
  parts.forEach((part,i)=>assert.ok(whole[i].startsWith(part),id+' '+part));
 }
});
test('the long code for other sites round trips, Korean deck names included',()=>{
 const code=longDeckCode(twelve,'타노스 덱');
 assert.deepEqual(parseDeckCode(code,cards),{ids:twelve,missing:0});
 assert.equal(JSON.parse(Buffer.from(code,'base64').toString('utf8')).Name,'타노스 덱');
 assert.throws(()=>longDeckCode(twelve.slice(1)));
});
test('a pasted code is found inside a post, a share link or the game export',()=>{
 const code=deckCode(twelve),long=longDeckCode(twelve,'덱');
 for(const text of ['인피 달성 덱입니다\n'+code+'\n추천 부탁','덱코드: '+code,'# (1) Ant Man\n'+long+'\n#','https://snapguide-kr.pages.dev/deck.html?v=1'+deckHash(twelve)+' 이거 써보세요'])assert.deepEqual(parseDeckCode(text,cards),{ids:twelve,missing:0},text.slice(0,20));
 for(const bad of ['그냥 글입니다','https://snapguide-kr.pages.dev/deck.html','AAAAAAAAAAAAAAAAAAAAAAAA'])assert.throws(()=>parseDeckCode(bad,cards),/덱 코드를 읽지 못했습니다/);
 for(const page of ['deck.html','my-decks.html'])assert.match(read(page),/id="deck-paste"[\s\S]*id="deck-code-input"[\s\S]*id="deck-code-load"/);
});

test('a game export whose line breaks were copied as \\n text still opens',()=>{
  const all=JSON.parse(readFileSync(new URL('../data/cards.json',import.meta.url),'utf8')).cards,ids=all.slice(0,12).map(c=>c.id);
  assert.deepEqual(new Set(parseDeckCode('# (1) A\\n#\\n'+deckCode(ids)+'\\n#\\n# 붙여넣으세요.',all).ids),new Set(ids));
});
