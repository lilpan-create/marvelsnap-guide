import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet,onRequestPost} from '../functions/api/deck-workflow.js';
import {onRequestGet as publicGet} from '../functions/api/live-decks.js';
import {onRequestPost as legacyPost} from '../functions/api/deck-admin.js';
import {encodeDeck,mergeLiveDecks,signature} from '../js/deck-admin-model.js';
import {randomKey} from '../lib/deck-workflow-store.js';
const rd=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {cards}=JSON.parse(rd('data/cards.json')),base=JSON.parse(rd('data/deck-lists.json'));
const host='https://snapguide-kr.pages.dev',admin='A'.repeat(40),key1='1'.repeat(64),key2='2'.repeat(64),review='3'.repeat(64);
const validByCost=n=>cards.filter(c=>c.cost===n).slice(0,12).map(c=>c.id);
const makeDeck=(ids,author='테스트 게스트',name='검증 덱')=>({code:encodeDeck(ids),name,archetype:base.archetypes[0],summary:'설명',source:{author,date:'2027-01-01',url:''},published:true,steps:['첫 단계'],synergies:[],replacements:[],caution:''});
function fixture(){
 const raw=new DatabaseSync(':memory:');raw.exec(rd('migrations/deck-admin.sql'));raw.exec(rd('migrations/deck-workflow.sql'));raw.exec(rd('migrations/deck-workflow.sql'));
 const db={raw,prepare(sql){const s=raw.prepare(sql);let args=[];return {bind(...v){args=v;return this;},async first(){return s.get(...args)??null;},async all(){return {results:s.all(...args)};},async run(){return {meta:s.run(...args)};},runSync(){return {meta:s.run(...args)};}};},async batch(stmts){raw.exec('BEGIN');try{const result=stmts.map(s=>s.runSync());raw.exec('COMMIT');return result;}catch(e){raw.exec('ROLLBACK');throw e;}}};
 const env={DECKS:db,DECK_ADMIN_KEY:admin,DECK_ADMIN_WRITE_ENABLED:'true',DECK_WORKFLOW_ENABLED:'true',DECK_WORKFLOW_ENCRYPTION_KEY:'a'.repeat(64),ASSETS:{fetch:async u=>Response.json(u.pathname.endsWith('cards.json')?{cards}:base)}};
 const req=(key=admin,body,origin=host,url=host+'/api/deck-workflow')=>new Request(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{Origin:origin,'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const get=async(key=admin)=>{const r=await onRequestGet({request:req(key),env});return {status:r.status,data:await r.json()};};
 const post=async(key,body,origin)=>{const r=await onRequestPost({request:req(key,body,origin),env});return {status:r.status,data:await r.json()};};
 const pub=async()=>{const r=await publicGet({request:req(admin,null,host,host+'/api/live-decks'),env});return (await r.json()).records;};
 return {raw,env,req,get,post,pub};
}
async function accounts(f){
 const a=(await f.post(admin,{action:'create_account',role:'guest',nickname:'테스트 게스트',note:'비공개 메모',key:key1}));
 assert.equal(a.status,200,JSON.stringify(a.data));
 const b=await f.post(admin,{action:'create_account',role:'guest',nickname:'다른 게스트',note:'다른 메모',key:key2});assert.equal(b.status,200);
 const r=await f.post(admin,{action:'create_account',role:'reviewer',nickname:'검수자',note:'검수 메모',key:review});assert.equal(r.status,200);
 return {a:a.data.account,b:b.data.account,r:r.data.account};
}
async function submit(f,ids,key=key1,author='테스트 게스트'){
 const r=await f.post(key,{action:'submit',deck:makeDeck(ids,author),ackNear:true});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.submission;
}
async function approve(f,s,key=review){
 const r=await f.post(key,{action:'approve',id:s.id,revision:s.revision});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.submission;
}
const list=(...a)=>a.map(({id,revision})=>({id,revision}));
test('account keys are encrypted, role-gated, admin-reauthenticated, revocable; notes survive rotation',async()=>{
 const f=fixture(),{a}=await accounts(f);
 const row=f.raw.prepare('SELECT * FROM deck_accounts WHERE id=?').get(a.id);
 assert.notEqual(row.key_hash,key1);assert.ok(!row.key_cipher.includes(key1));
 assert.equal((await f.get(key1)).data.account.nickname,'테스트 게스트');
 for(const k of [key1,review]){
  const data=(await f.get(k)).data;
  assert.equal(data.accounts,undefined);assert.deepEqual(data.batches,k===review?[]:undefined);assert.deepEqual(data.history,k===review?[]:undefined);
  assert.ok(!JSON.stringify(data).includes('비공개 메모'));
  assert.equal((await f.post(k,{action:'reveal_key',id:a.id,revision:a.revision,adminKey:admin})).status,403);
  assert.equal((await f.post(k,{action:'create_account',role:'admin',key:randomKey(),nickname:'악용'})).status,403);
 }
 assert.ok(!JSON.stringify((await f.get()).data).includes(row.key_cipher));
 assert.ok(!JSON.stringify((await f.get()).data).includes(row.key_hash));
 assert.equal((await f.post(admin,{action:'reveal_key',id:a.id,revision:a.revision,adminKey:'wrong'})).status,401);
 const opened=await f.post(admin,{action:'reveal_key',id:a.id,revision:a.revision,adminKey:admin});assert.equal(opened.data.key,key1);
 const noted=await f.post(admin,{action:'save_note',id:a.id,revision:a.revision,note:'변경 메모'});assert.equal(noted.status,200);
 const rotated=await f.post(admin,{action:'rotate_key',id:a.id,revision:noted.data.account.revision,adminKey:admin});assert.equal(rotated.status,200);assert.match(rotated.data.key,/^[a-f0-9]{64}$/);assert.notEqual(rotated.data.key,key1);
 assert.equal((await f.get(key1)).status,401);assert.equal((await f.get(rotated.data.key)).status,200);
 assert.equal(rotated.data.account.note,'변경 메모');assert.equal(rotated.data.account.id,a.id);
 assert.equal((await f.post(admin,{action:'revoke_key',id:a.id,revision:rotated.data.account.revision})).status,200);
 assert.equal((await f.get(rotated.data.key)).status,401);
 const revoked=f.raw.prepare('SELECT * FROM deck_accounts WHERE id=?').get(a.id);assert.equal(revoked.key_hash,null);assert.equal(revoked.key_cipher,null);assert.equal(revoked.note,'변경 메모');
 assert.ok(f.raw.prepare("SELECT 1 FROM deck_workflow_audit WHERE action='reveal_key'").get());
 assert.ok(!JSON.stringify(f.raw.prepare('SELECT * FROM deck_workflow_audit').all()).includes(key1));
});
test('guest can submit own author without URL; only own status; reviewer decides and publishes batch',async()=>{
 const f=fixture();await accounts(f);
 const a=await submit(f,validByCost(1)),b=await submit(f,validByCost(2),key2,'다른 게스트');
 assert.equal(a.status,'pending');assert.equal(a.deck.source.self,true);
 assert.equal((await f.get(key1)).data.submissions.length,1);assert.equal((await f.get(key2)).data.submissions[0].id,b.id);
 assert.equal((await f.get(review)).data.submissions.length,2);
 assert.equal((await f.pub()).length,0);
 assert.equal((await f.post(key1,{action:'approve',id:a.id,revision:a.revision})).status,403);
 assert.equal((await f.post(review,{action:'submit',deck:makeDeck(validByCost(3),'검수자')})).status,403);
 const aa=await approve(f,a),bb=await approve(f,b);
 assert.equal(aa.status,'approved');assert.equal((await f.pub()).length,0);
 assert.equal((await f.post(key1,{action:'publish',items:list(aa,bb)})).status,403);
 const p=await f.post(review,{action:'publish',items:list(aa,bb)});assert.equal(p.status,200,JSON.stringify(p.data));assert.equal(p.data.batch.count,2);
 const pub=await f.pub();assert.equal(pub.length,2);assert.ok(pub.every(r=>r.published&&r.deck.published));
 assert.equal((await f.get(key1)).data.submissions[0].status,'published');
 assert.equal((await f.get()).data.batches[0].count,2);assert.equal((await f.get(review)).data.batches[0].count,2);
 const merged=mergeLiveDecks(base,pub,cards);assert.equal(merged.decks.length,base.decks.length+2);assert.deepEqual(merged.decks.slice(0,base.decks.length),base.decks);
 assert.equal((await f.post(admin,{action:'publish',items:list(aa,bb)})).status,409);assert.equal((await f.pub()).length,2);
});
test('pending/rejected never publicly visible; invalid decks, impersonation, duplicate, stale review, missing rejection reason fail',async()=>{
 const f=fixture();await accounts(f);
 assert.equal((await f.post(key1,{action:'submit',deck:makeDeck(validByCost(1),'다른 게스트')})).status,400);
 assert.equal((await f.post(key1,{action:'submit',deck:makeDeck(base.decks[0].cards)})).status,409);
 const a=await submit(f,validByCost(1));
 assert.equal((await f.post(key2,{action:'submit',deck:makeDeck(validByCost(1),'다른 게스트'),ackNear:true})).status,409);
 assert.equal((await f.post(review,{action:'reject',id:a.id,revision:a.revision,reason:''})).status,400);
 const r=await f.post(review,{action:'reject',id:a.id,revision:a.revision,reason:'카드 확인 필요'});assert.equal(r.status,200);assert.equal(r.data.submission.reason,'카드 확인 필요');
 assert.equal((await f.post(review,{action:'approve',id:a.id,revision:a.revision})).status,409);
 assert.equal((await f.get(key1)).data.submissions[0].status,'rejected');assert.equal((await f.pub()).length,0);
 assert.equal((await submit(f,validByCost(1))).status,'pending');
});
test('all-or-nothing batch: stale selection, duplicated selection, history insert failure and concurrent publish leave no partial data',async()=>{
 const f=fixture();await accounts(f);
 const a=await approve(f,await submit(f,validByCost(1))),b=await approve(f,await submit(f,validByCost(2)));
 assert.equal((await f.post(admin,{action:'publish',items:[{id:a.id,revision:a.revision},{id:b.id,revision:1}]})).status,409);
 assert.equal((await f.post(admin,{action:'publish',items:list(a,a)})).status,400);assert.equal((await f.pub()).length,0);
 f.raw.exec("CREATE TRIGGER test_failure BEFORE INSERT ON deck_live_history WHEN NEW.signature='"+signature(b.deck.cards)+"' BEGIN SELECT RAISE(ABORT,'test history unavailable'); END;");
 assert.equal((await f.post(review,{action:'publish',items:list(a,b)})).status,503);
 assert.equal((await f.pub()).length,0);assert.ok((await f.get()).data.submissions.every(s=>s.status==='approved'));assert.equal((await f.get()).data.batches.length,0);
 f.raw.exec('DROP TRIGGER test_failure');
 const [x,y]=await Promise.all([f.post(admin,{action:'publish',items:list(a,b)}),f.post(review,{action:'publish',items:list(a,b)})]);assert.equal([x,y].filter(r=>r.status===200).length,1);
 assert.equal((await f.pub()).length,2);assert.equal((await f.get()).data.batches.length,1);
});
test('same-origin and production gate, disabled workflow, legacy direct new record blocked only when enabled',async()=>{
 const f=fixture();await accounts(f);
 assert.equal((await f.post(key1,{action:'submit',deck:makeDeck(validByCost(1))},'https://evil.example')).status,403);
 assert.equal((await onRequestGet({request:f.req(admin,null,host,'https://preview.pages.dev/api/deck-workflow'),env:f.env})).status,503);
 assert.equal((await onRequestGet({request:f.req(admin),env:{...f.env,DECK_WORKFLOW_ENCRYPTION_KEY:''}})).status,503);
 const off=await onRequestGet({request:f.req(admin),env:{...f.env,DECK_WORKFLOW_ENABLED:'false'}});assert.equal((await off.json()).code,'WORKFLOW_DISABLED');
 const old=await legacyPost({request:f.req(admin,{action:'save',id:'',expectedRevision:0,deck:makeDeck(validByCost(1),'lilpan')},host,host+'/api/deck-admin'),env:f.env});assert.equal(old.status,409);assert.equal((await f.pub()).length,0);
 assert.equal((await legacyPost({request:f.req(key1,{action:'save',id:'',expectedRevision:0,deck:makeDeck(validByCost(1))},host,host+'/api/deck-admin'),env:f.env})).status,401);
});

test('reviewer issues guest key once; issuer history scoped, admin alone can see or manage stored keys',async()=>{
 const f=fixture(),{a,r}=await accounts(f),otherKey='4'.repeat(64);
 const other=(await f.post(admin,{action:'create_account',role:'reviewer',nickname:'별도 승인자',note:'다른 승인자 메모',key:otherKey})).data.account;
 const issue=await f.post(review,{action:'create_account',role:'guest',nickname:'신규 게스트'});
 assert.equal(issue.status,200,JSON.stringify(issue.data));const k=issue.data.key,g=issue.data.account;
 assert.match(k,/^[a-f0-9]{64}$/);assert.equal(g.role,'guest');assert.equal(g.note,undefined);
 assert.equal((await f.get(k)).data.account.nickname,'신규 게스트');
 const second=await f.post(otherKey,{action:'create_account',role:'guest',nickname:'외부 발급 게스트'});
 assert.equal(second.status,200);
 for(const body of [
  {action:'create_account',role:'reviewer',nickname:'다른 승인자'},
  {action:'create_account',role:'guest',nickname:'임의 키',key:key1},
  {action:'create_account',role:'guest',nickname:'메모',note:'비밀'},
  ...['reveal_key','save_note','rotate_key','revoke_key'].map(action=>({action,id:g.id,revision:1,adminKey:admin,note:'메모'})),
  {action:'reveal_key',id:other.id,revision:1,adminKey:admin}
 ])assert.equal((await f.post(review,body)).status,403,JSON.stringify(body));
 assert.equal((await f.post(key1,{action:'create_account',role:'guest',nickname:'실패'})).status,403);
 assert.equal((await f.post(review,{action:'create_account',role:'guest',nickname:'신규 게스트'})).status,409);
 assert.equal((await f.post(admin,{action:'reveal_key',id:g.id,revision:1,adminKey:admin})).data.key,k);
 const snapshot=(await f.get(review)).data;
 assert.equal(snapshot.accounts,undefined);assert.deepEqual(snapshot.history.map(h=>[h.action,h.targetName,h.actorName,h.targetRole]),[['create_account','신규 게스트','검수자','guest']]);
 assert.ok(!JSON.stringify(snapshot).includes(k));assert.ok(!JSON.stringify(snapshot).includes('외부 발급 게스트'));
 assert.equal((await f.get(otherKey)).data.history[0].targetName,'외부 발급 게스트');
 const all=(await f.get()).data;assert.equal(all.history.filter(h=>h.action==='create_account').length,6);assert.ok(all.accounts.some(x=>x.id===a.id&&x.note==='비공개 메모'));
 assert.ok(!JSON.stringify(all).includes(k));assert.equal((await f.get(k)).data.history,undefined);
 const rotated=await f.post(admin,{action:'rotate_key',id:r.id,revision:r.revision,adminKey:admin});
 assert.equal((await f.get(rotated.data.key)).data.history[0].targetName,'신규 게스트');
 assert.equal((await f.get(review)).status,401);
});
test('reviewer can publish decks approved by others; only own processing records and approval metadata',async()=>{
 const f=fixture();await accounts(f);const otherKey='4'.repeat(64);
 await f.post(admin,{action:'create_account',role:'reviewer',nickname:'다른 승인자',key:otherKey});
 const a=await submit(f,validByCost(1)),b=await submit(f,validByCost(2)),c=await submit(f,validByCost(3)),d=await submit(f,validByCost(4));
 const aa=await approve(f,a,otherKey),bb=await approve(f,b,review),dd=await approve(f,d,otherKey);
 const reject=await f.post(otherKey,{action:'reject',id:c.id,revision:c.revision,reason:'다른 승인자 사유'});assert.equal(reject.status,200);
 let self=(await f.get(review)).data;
 assert.deepEqual(new Set(self.submissions.map(s=>s.id)),new Set([a.id,b.id,d.id]));
 assert.equal(self.submissions.find(s=>s.id===a.id).reviewerName,null);assert.equal(self.submissions.find(s=>s.id===a.id).reviewedAt,null);
 assert.equal(self.submissions.find(s=>s.id===b.id).reviewerName,'검수자');assert.equal(self.history.length,1);
 assert.equal((await f.post(review,{action:'publish',items:list(aa,bb)})).status,200);
 assert.equal((await f.post(otherKey,{action:'publish',items:list(dd)})).status,200);
 self=(await f.get(review)).data;assert.deepEqual(new Set(self.submissions.map(s=>s.id)),new Set([a.id,b.id]));
 assert.equal(self.batches.length,1);assert.equal(self.batches[0].count,2);
 assert.deepEqual(self.history.map(h=>h.action),['publish','approve']);assert.equal(self.history[0].count,2);
 assert.ok(!JSON.stringify(self).includes('다른 승인자 사유'));assert.equal((await f.get()).data.batches.length,2);
 assert.equal((await f.get(otherKey)).data.history.length,4);assert.equal((await f.pub()).length,3);
});
test('revocation after authentication prevents reviewer issuance and publication at mutation time',async()=>{
 for(const action of ['create_account','publish']){
  const f=fixture(),{r}=await accounts(f);
  const a=await approve(f,await submit(f,validByCost(1)));
  const realPrepare=f.env.DECKS.prepare;let triggered=false;
  f.env.DECKS.prepare=function(sql){
   if(!triggered&&(action==='create_account'?sql.startsWith('INSERT INTO deck_accounts SELECT'):sql.startsWith('INSERT INTO deck_publish_batches')&&sql.includes('WHERE'))){
    triggered=true;f.raw.prepare('UPDATE deck_accounts SET active=0,key_hash=NULL,key_cipher=NULL WHERE id=?').run(r.id);
   }
   return realPrepare.call(this,sql);
  };
  const body=action==='publish'?{action,items:list(a)}:{action,role:'guest',nickname:'폐기 중 발급'};
  assert.equal((await f.post(review,body)).status,409);assert.ok(triggered);assert.equal((await f.pub()).length,0);
  assert.equal(f.raw.prepare("SELECT count(*) n FROM deck_accounts WHERE nickname='폐기 중 발급'").get().n,0);
  assert.equal(f.raw.prepare("SELECT count(*) n FROM deck_workflow_audit WHERE actor_id=? AND action=?").get(r.id,action).n,0);
 }
});
