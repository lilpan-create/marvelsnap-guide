import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encodeDeck} from '../js/deck-admin-model.js';
class Element {
 constructor(tag='div'){this.tag=tag;this.value='';this.textContent='';this.children=[];this.handlers={};this.attributes={};this.dataset={};this.disabled=false;this.hidden=false;this.checked=false;}
 addEventListener(k,fn){this.handlers[k]=fn;}
 replaceChildren(...c){this.children=c;}
 append(...c){this.children.push(...c);}
 prepend(...c){this.children.unshift(...c);}
 setAttribute(k,v){this.attributes[k]=v;}
 removeAttribute(k){delete this.attributes[k];}
 querySelector(){return this.button;}
 querySelectorAll(){return [];}
 blur(){}
 reset(){}
 fire(k){return this.handlers[k]?.({preventDefault(){}});}
}
const rd=n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url),'utf8'));
const {cards}=rd('cards'),base=rd('deck-lists'),ids=cards.filter(c=>c.cost===1).slice(0,12).map(c=>c.id);
const guest='1'.repeat(64),review='2'.repeat(64),admin='X'.repeat(40);
const state={id:'sample-1',ownerId:'guest-1',ownerName:'테스트 게스트',status:'pending',revision:1,createdAt:'2027-01-01T00:00:00Z',deck:{name:'테스트 덱',archetype:base.archetypes[0],summary:'설명',cards:ids,code:encodeDeck(ids),source:{author:'테스트 게스트',date:'2027-01-01',url:'',self:true},synergies:[],replacements:[],steps:[],caution:'',published:false}};
const flatten=n=>[n,...(n?.children??[]).flatMap(c=>typeof c==='string'?[]:flatten(c))];
const find=(n,v)=>flatten(n).find(c=>c.textContent===v);
const delay=()=>new Promise(setImmediate);
test('actual page dispatches role tabs, submits guest draft, updates processing statuses, and reviewer issues guest key and batches selected approval',async()=>{
 const original={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,confirm:globalThis.confirm};const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
 node('unlock').button=new Element('button');node('unlock').button.disabled=true;node('editor').hidden=true;node('workflow-panel').hidden=true;
 globalThis.document={getElementById:node,createElement:tag=>new Element(tag)};globalThis.window={addEventListener(){}};window.top=window.self=window;globalThis.confirm=()=>true;
 let submissions=[],calls=[],batches=[],history=[];const issuedKey='f'.repeat(64);
 globalThis.fetch=async (url,options)=>{
  if(url.startsWith('./data/'))return Response.json(rd(url.split('/').at(-1).split('.')[0]));
  assert.equal(url,'/api/deck-workflow');const k=options.headers.Authorization.slice(7);
  const account=k===guest?{role:'guest',id:'guest-1',nickname:'테스트 게스트'}:k===review?{role:'reviewer',id:'review-1',nickname:'검수자'}:{role:'admin',id:'admin',nickname:'lilpan'};
  if(options.method==='GET')return Response.json({account,submissions,records:[],...(account.role==='admin'?{accounts:[],batches,history}:account.role==='reviewer'?{batches,history}:{})});
  const body=JSON.parse(options.body);calls.push({k,body});
  if(body.action==='submit'){submissions=[{...state,deck:{...state.deck,...body.deck,cards:ids}}];return Response.json({submission:submissions[0]});}
  if(body.action==='create_account'){assert.equal(k,review);assert.deepEqual(body,{action:'create_account',role:'guest',nickname:'발급 게스트'});history.unshift({action:'create_account',targetName:body.nickname,targetRole:'guest',actorName:'검수자',occurredAt:'2027-01-01T00:00:00Z'});return Response.json({key:issuedKey,account:{nickname:body.nickname,role:'guest'}});}
  if(body.action==='approve'){history.unshift({action:'approve',targetName:state.deck.name,actorName:'검수자',occurredAt:'2027-01-01T00:00:00Z'});submissions=submissions.map(s=>({...s,status:'approved',revision:2,reviewerName:'검수자',reviewedAt:'2027-01-01T00:00:00Z'}));return Response.json({submission:submissions[0]});}
  if(body.action==='publish'){assert.equal(k,review);history.unshift({action:'publish',count:1,actorName:'검수자',occurredAt:'2027-01-01T00:10:00Z'});assert.deepEqual(body.items,[{id:state.id,revision:2}]);submissions=submissions.map(s=>({...s,status:'published',revision:3,publishedAt:'2027-01-01T00:10:00Z'}));batches=[{id:'batch-1',createdAt:'2027-01-01T00:10:00Z',count:1}];return Response.json({batch:batches[0]});}
  throw Error('unexpected action');
 };
 try{
  await import('../js/deck-admin-page.js?role-test');
  const login=async key=>{node('admin-key').value=key;await node('unlock').fire('submit');};
  await login(guest);assert.equal(node('editor').hidden,false);assert.equal(node('admin-library').hidden,true);assert.equal(node('author').value,'테스트 게스트');assert.deepEqual(node('workflow-tabs').children.map(x=>x.textContent),['신규 덱','내 덱 목록']);
  node('code').value=encodeDeck(ids);node('name').value='테스트 덱';node('kind').value=base.archetypes[0];await node('code').fire('input');assert.equal(node('save').disabled,false);assert.equal(node('save').textContent,'승인 요청');
  await node('deck-form').fire('submit');assert.equal(calls[0].body.action,'submit');assert.equal(node('editor').hidden,true);assert.ok(find(node('workflow-content'),'승인 대기'));assert.equal(node('workflow-title').textContent,'내 덱 목록');
  await node('lock').fire('click');assert.equal(node('workflow-panel').hidden,true);assert.equal(node('workflow-content').children.length,0);
  await login(review);assert.equal(node('editor').hidden,true);assert.deepEqual(node('workflow-tabs').children.map(x=>x.textContent),['승인 관리','일괄 배포','게스트 키','내 기록']);assert.ok(find(node('workflow-content'),'승인'));find(node('workflow-content'),'승인').fire('click');await delay();await delay();assert.equal(calls[1].body.action,'approve');
  assert.ok(find(node('workflow-content'),'배포 대기 1'));
  find(node('workflow-tabs'),'게스트 키').fire('click');assert.equal(node('workflow-title').textContent,'게스트 키 발급');
  assert.ok(!find(node('workflow-content'),'관리자 메모 (비공개)'));const nick=find(node('workflow-content'),'게스트 닉네임').children[0];nick.value='발급 게스트';nick.fire('input');
  find(node('workflow-content'),'게스트 키 생성·등록').fire('click');await delay();await delay();assert.equal(calls[2].body.action,'create_account');
  assert.ok(flatten(node('workflow-content')).some(n=>n.value===issuedKey));
  find(node('workflow-tabs'),'내 기록').fire('click');assert.ok(find(node('workflow-content'),'키 발급 · 발급 게스트'));assert.ok(!flatten(node('workflow-content')).some(n=>n.value===issuedKey));
  find(node('workflow-tabs'),'일괄 배포').fire('click');assert.equal(node('workflow-title').textContent,'일괄 배포');
  find(node('workflow-content'),'전체 선택 (최대 50개)').fire('click');assert.ok(find(node('workflow-content'),'1개 선택 / 1개 배포 대기'));
  find(node('workflow-content'),'선택한 덱 일괄 배포').fire('click');await delay();await delay();assert.equal(calls[3].body.action,'publish');assert.ok(find(node('workflow-content'),'배포 대기 중인 덱이 없습니다.'));
  find(node('workflow-tabs'),'내 기록').fire('click');assert.ok(find(node('workflow-content'),'일괄 배포 · 1개 덱'));await node('lock').fire('click');
  await login(admin);assert.deepEqual(node('workflow-tabs').children.map(x=>x.textContent),['덱 관리','승인 관리','일괄 배포','계정·키','처리 기록']);find(node('workflow-tabs'),'처리 기록').fire('click');assert.ok(find(node('workflow-content'),'키 발급 · 발급 게스트'));await node('lock').fire('click');await login(guest);find(node('workflow-tabs'),'내 덱 목록').fire('click');assert.ok(find(node('workflow-content'),'배포 완료'));
 }finally{for(const [k,v] of Object.entries(original))if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
});
