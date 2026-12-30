import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bySeen,claim,countGuide} from '../js/views.js';
const source=readFileSync(new URL('../functions/api/views.js',import.meta.url),'utf8');
const {onRequestGet,onRequestPost,koreaDay}=await import('data:text/javascript,'+encodeURIComponent(source));
const site='https://snapguide-kr.pages.dev';
// A stand-in for D1 that knows only the three statements used here.
function database(){
  let table=null;
  const run=(sql,args)=>{
    if(sql.startsWith('CREATE')){table??=new Map();return {};}
    if(!table)throw Error('D1_ERROR: no such table: counts');
    if(sql.startsWith('INSERT')){table.set(args[0],(table.get(args[0])??0)+1);return {};}
    return {results:[...table].filter(([name])=>name==='total'||name===args[0]||name.startsWith('guide:')).map(([name,n])=>({name,n}))};
  };
  const statement=(sql,args=[])=>({bind:(...a)=>statement(sql,a),run:async()=>run(sql,args),all:async()=>run(sql,args)});
  return {prepare:sql=>statement(sql),batch:async list=>{for(const s of list)await s.run();}};
}
const env=()=>({VIEWS:database(),ASSETS:{fetch:async()=>Response.json({guides:[{id:'dc-1'}]})}});
const post=(e,body,origin=site)=>onRequestPost({env:e,request:new Request(site+'/api/views',{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)})});

test('visits and guide views add up, and the table makes itself',async()=>{
  const e=env();
  assert.deepEqual(await (await onRequestGet({env:e})).json(),{day:koreaDay(),today:0,total:0,guides:{}});
  await post(e,{visit:true});await post(e,{visit:true});await post(e,{guide:'dc-1'});
  assert.deepEqual(await (await onRequestGet({env:e})).json(),{day:koreaDay(),today:2,total:2,guides:{'dc-1':1}});
});
test('unknown guides, other sites and odd bodies are not counted',async()=>{
  const e=env();
  assert.equal((await post(e,{guide:'no-such'})).status,400);assert.equal((await post(e,{})).status,400);
  assert.equal((await post(e,{visit:true},'https://example.com')).status,403);
  assert.equal((await post(e,{guide:'x'.repeat(300)})).status,400);
  assert.equal((await (await onRequestGet({env:e})).json()).total,0);
});
test('without a database the counts are off, not broken',async()=>{
  assert.equal((await onRequestGet({env:{}})).status,503);assert.equal((await post({},{visit:true})).status,503);
});
test('a browser counts an item once per Korean day',()=>{
  const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
  assert.equal(claim('visit',storage,'2026-12-30'),true);assert.equal(claim('visit',storage,'2026-12-30'),false);
  assert.equal(claim('guide:dc-1',storage,'2026-12-30'),true);assert.equal(claim('visit',storage,'2026-12-31'),true);
  assert.equal(claim('visit',null),false);assert.equal(koreaDay(Date.parse('2026-12-30T15:00:00Z')),'2026-12-31');
});
test('most opened guides come first, once each, and ties keep their order',()=>{
  const items=['a','b','c','b','d'].map(id=>({id}));
  assert.deepEqual(bySeen(items,{c:5,d:1}).map(x=>x.id),['c','d','a','b']);
});
test('away from the main address nothing is counted',async()=>{assert.equal(await countGuide('dc-1'),false);});
