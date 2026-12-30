import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parseCatalog} from '../js/cards.js';
import {NEW_SITE,isOldHost,servesVersion,newAddress,collectSaved,encodeSaved,decodeSaved,readSaved,mergeSaved,writeSaved,savedCounts,hasSaved} from '../js/move.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {cards}=parseCatalog(JSON.parse(read('data/cards.json')),{published:true});
const store=(init={})=>{const m=new Map(Object.entries(init));return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),map:m};};
const P='marvelsnap-guide:v1:',ids=cards.slice(0,12).map(c=>c.id);

test('an old link keeps its page, query and fragment',()=>{
 assert.equal(newAddress({pathname:'/marvelsnap-guide/deck.html',search:'?v=310',hash:'#deck=Cosmo'}),NEW_SITE+'deck.html?v=310#deck=Cosmo');
 assert.equal(newAddress({pathname:'/marvelsnap-guide/',hash:'#season'}),NEW_SITE+'#season');
 assert.equal(newAddress({pathname:'/deck.html',hash:'#deck=Cosmo'}),NEW_SITE+'deck.html#deck=Cosmo');
 assert.equal(newAddress({pathname:'//evil.example/x'}),NEW_SITE+'evil.example/x');
});
test('both old addresses send people on, once the new one is at least as new',()=>{
 for(const h of ['lilpan-create.github.io','snapguide-kr.netlify.app'])assert.ok(isOldHost(h),h);
 for(const h of [new URL(NEW_SITE).hostname,'abc.snapguide-kr.pages.dev','localhost'])assert.equal(isOldHost(h),false,h);
 assert.ok(servesVersion('323\n','323\n'));assert.ok(servesVersion('323','400'));
 for(const [a,b] of [['323','322'],['323',''],['323','<!doctype html>'],['','323']])assert.equal(servesVersion(a,b),false);
});
test('saved data survives the trip and joins what is already there',()=>{
 const old=store({[P+'preferences']:JSON.stringify({bookmarks:['a','b'],recent:['b'],theme:'light'}),[P+'decks']:JSON.stringify({draft:ids.slice(0,3),decks:[{name:'파괴 덱',cards:ids}]}),[P+'collection']:JSON.stringify({cards:ids}),[P+'opens:dc-1']:'4',other:'x'});
 const there=readSaved(decodeSaved('#data='+encodeSaved(collectSaved(old))),cards);
 assert.deepEqual(savedCounts(there),{bookmarks:2,decks:2,cards:12,recent:1});
 const here=store({[P+'preferences']:JSON.stringify({bookmarks:['c'],recent:[],theme:'dark'}),[P+'collection']:JSON.stringify({cards:[cards[20].id]}),[P+'opens:dc-1']:'9'});
 const merge=()=>writeSaved(here,mergeSaved(readSaved(collectSaved(here),cards),there));merge();
 const once=JSON.stringify([...here.map]);merge();assert.equal(JSON.stringify([...here.map]),once);
 const now=readSaved(collectSaved(here),cards);
 assert.deepEqual(now.preferences.bookmarks,['c','a','b']);assert.equal(now.preferences.theme,'dark');
 assert.equal(now.decks[0].name,'파괴 덱');assert.equal(now.owned.size,13);assert.deepEqual(now.opens,[['dc-1',9]]);
});
test('a broken or made-up link adds nothing unknown',()=>{
 for(const h of ['','#data=','#data=%%','#data=e30','#season'])assert.equal(decodeSaved(h),null);
 const bad=readSaved({v:1,preferences:{bookmarks:[3]},decks:{decks:[{name:'x',cards:['<img>']}]},collection:{cards:['Nobody']},opens:{'../x':5,ok:-1}},cards);
 assert.equal(hasSaved(bad),false);
});
test('every page names the new address and carries the notice',()=>{
 for(const file of readdirSync(new URL('../',import.meta.url)).filter(f=>f.endsWith('.html'))){
  const page=read(file);assert.ok(page.includes('<link rel="canonical" href="'+NEW_SITE+(file==='index.html'?'':file)+'">'),file);
  assert.ok(page.includes('./js/move-notice.js?v=dev'),file);assert.doesNotMatch(page,/github\.io/,file);
 }
 const toml=read('netlify.toml');assert.match(toml,/for = "\/VERSION"[\s\S]*Access-Control-Allow-Origin/);assert.match(toml,/stamp_version\.py/);
 assert.match(read('_headers'),/^\/VERSION\n  Access-Control-Allow-Origin: \*$/m);
});
