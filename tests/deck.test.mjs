import {test} from 'node:test';
import {resolvePaste,setupPaste} from '../js/deck-paste.js';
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
 assert.match(page,/class="deck-credit">[^\n]*SnapComplete의 허락을 받아 사용합니다\. <a href="https:\/\/snapcomplete\.com" aria-label="SnapComplete 출처 사이트" title="SnapComplete">↗<\/a>/);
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

// Regression tests for partial deck paste and warning (operator report 2026-12-30).
{
// Operator-reported 1228 deck, exact source code, not a generated round trip.
const reported='WmI0LFNyZzUsQ3B0bkJydG5FLE1yRm50c3RjRnJzdFN0cHMxNSxTaG5nQ2g4LEFydGhyUG5kcmduRixNdGhyQXNrbkMsTmdzbmNUbmdXcmhkMTcsV2x2cm5IcnNtbjExLExuY2x0OCxMZ242LFNyUHJjQmxja0tuZ2h0MTM=';
const twelve=['Zabu','Surge','CaptainBritain','MrFantasticFirstSteps','ShangChi','ArthurPendragon','MotherAskani','NegasonicTeenageWarhead','WolverineHorseman','Lancelot','Legion','SirPercyBlackKnight'];
const expected={ids:twelve,missing:0};
const broken=atob(reported).replace('CptnBrtnE','CptnBrtnF');
const warning='신규카드/코드 길이 문제로 온전히 불러오지 못했습니다.';
const eleven=twelve.filter(id=>id!=='CaptainBritain');
test('operator-reported source code including Captain Britain resolves all twelve',()=>{
  assert.deepEqual(resolvePaste(reported,cards),expected);
  assert.deepEqual(resolvePaste(longDeckCode(twelve,'4코 굿스터프'),cards),expected);
  assert.deepEqual(resolvePaste('덱 코드: '+reported,cards),expected);
});
test('wrapped and invisible clipboard characters do not lose a card',()=>{
  assert.deepEqual(resolvePaste(reported.match(/.{1,23}/g).join('\n'),cards),expected);
  assert.deepEqual(resolvePaste(reported.match(/.{1,23}/g).join(' '),cards),expected);
  assert.deepEqual(resolvePaste(reported.slice(0,24)+'\u200B'+reported.slice(24),cards),expected);
  assert.deepEqual(resolvePaste(reported.slice(0,24)+'\\n'+reported.slice(24),cards),expected);
});
test('unknown, short, duplicated and oversized game codes load known cards and show a warning',()=>{
  for(const [raw,ids,missing] of [[broken,eleven,1],[atob(reported).split(',').slice(1).join(','),twelve.slice(1),0],[atob(reported).replace('CptnBrtnE','Srg5'),eleven,1],[atob(reported)+',AntMn6',twelve,1]]){
    assert.deepEqual(resolvePaste(btoa(raw),cards),{ids,missing,warning});
  }
  const unknownLong=btoa(JSON.stringify({Cards:twelve.map(CardDefId=>({CardDefId:CardDefId==='CaptainBritain'?'NoSuchCard':CardDefId}))}));
  assert.deepEqual(resolvePaste(unknownLong,cards),{ids:eleven,missing:1,warning});
  assert.throws(()=>resolvePaste('???',cards),/덱 코드를 읽지 못했습니다/);
  assert.throws(()=>resolvePaste(btoa('NoSuchCard'),cards),/덱 코드를 읽지 못했습니다/);
});
test('valid unfinished share links stay supported, damaged links warn',()=>{
  const partial=twelve.slice(0,5);
  assert.deepEqual(resolvePaste(deckHash(partial),cards),{ids:partial,missing:0});
  assert.deepEqual(resolvePaste(deckHash([...partial,'NoSuchCard']),cards),{ids:partial,missing:1,warning});
  assert.deepEqual(resolvePaste(deckHash(twelve),cards),expected);
});
test('every published card can round-trip in both valid twelve-card code formats',()=>{
  assert.equal(new Set(cards.map(c=>shortName(c.id))).size,cards.length);
  for(let i=0;i<cards.length;i+=12){
    const start=Math.min(i,cards.length-12),ids=cards.slice(start,start+12).map(c=>c.id);
    for(const code of [deckCode(ids),longDeckCode(ids,'테스트')])assert.deepEqual(resolvePaste(code,cards),{ids,missing:0});
  }
});
test('the shared UI loads partial input, warns after rendering, and preserves existing deck on unreadable input',async()=>{
  const map=new Map();
  for(const id of ['deck-paste','deck-paste-box','deck-code-input','deck-error','deck-code-load','deck-panel']){
    map.set(id,{hidden:true,value:'',textContent:'',listeners:{},scrolled:false,setAttribute(){},focus(){},scrollIntoView(){this.scrolled=true;},addEventListener(name,fn){this.listeners[name]=fn;}});
  }
  let clip=btoa(broken),loaded=['AntMan'];
  const beforeDoc=Object.getOwnPropertyDescriptor(globalThis,'document'),beforeNav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try{
    Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:id=>map.get(id)}});
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{readText:async()=>clip}}});
    setupPaste(()=>cards,r=>{loaded=r.ids;map.get('deck-error').textContent='';map.get('deck-error').hidden=true;});
    await map.get('deck-paste').listeners.click();
    assert.deepEqual(loaded,eleven);
    assert.equal(map.get('deck-paste-box').hidden,true);
    assert.equal(map.get('deck-code-input').value,'');
    assert.equal(map.get('deck-error').textContent,warning);
    assert.equal(map.get('deck-error').hidden,false);
    assert.equal(map.get('deck-error').scrolled,true);
    clip='???';
    await map.get('deck-paste').listeners.click();
    assert.deepEqual(loaded,eleven);
    assert.equal(map.get('deck-paste-box').hidden,false);
    assert.equal(map.get('deck-code-input').value,clip);
    assert.match(map.get('deck-error').textContent,/덱 코드를 읽지 못했습니다/);
    map.get('deck-code-input').value=btoa(atob(reported).split(',').slice(1).join(','));
    map.get('deck-code-load').listeners.click();
    assert.deepEqual(loaded,twelve.slice(1));
    assert.equal(map.get('deck-error').textContent,warning);
    assert.equal(map.get('deck-error').hidden,false);
    map.get('deck-code-input').value=reported;
    map.get('deck-code-load').listeners.click();
    assert.deepEqual(loaded,twelve);
    assert.equal(map.get('deck-paste-box').hidden,true);
    assert.equal(map.get('deck-error').hidden,true);
  }finally{
    if(beforeDoc)Object.defineProperty(globalThis,'document',beforeDoc);else delete globalThis.document;
    if(beforeNav)Object.defineProperty(globalThis,'navigator',beforeNav);else delete globalThis.navigator;
  }
});
}
