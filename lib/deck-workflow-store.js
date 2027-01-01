import {access,rows,reply,baseData} from './deck-admin-store.js';
import {LIVE_HOST,DeckError,validateDeck,signature,matches} from '../js/deck-admin-model.js';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const HEX=/^[a-f0-9]{64}$/,ID=/^[a-zA-Z0-9_-]{1,100}$/;
const fail=(m,s=400)=>{throw new DeckError(m,s);};
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
export const randomKey=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const keyFor=async env=>crypto.subtle.importKey('raw',unhex(env.DECK_WORKFLOW_ENCRYPTION_KEY),'AES-GCM',false,['encrypt','decrypt']);
async function seal(env,key,id,role){
 const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id+':'+role)},await keyFor(env),enc.encode(key));
 return hex(iv)+':'+hex(new Uint8Array(cipher));
}
async function reveal(env,a){
 const [iv,cipher]=a.key_cipher.split(':');const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv),additionalData:enc.encode(a.id+':'+a.role)},await keyFor(env),unhex(cipher));
 const key=dec.decode(raw);if(!HEX.test(key)||await digest(key)!==a.key_hash)throw Error('key integrity');return key;
}
const now=()=>new Date().toISOString();
const all=async (db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
const one=async (db,sql,...args)=>db.prepare(sql).bind(...args).first();
const audit=(db,actor,action,target,at)=>db.prepare('INSERT INTO deck_workflow_audit(actor_id,action,target_id,occurred_at) VALUES(?,?,?,?)').bind(actor,action,target,at);
const safeText=(v,label,max,required=false)=>{
 if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)||required&&!v.trim())fail(label+'을(를) 확인해 주세요.');
 return v.trim();
};
const safeID=v=>{if(typeof v!=='string'||!ID.test(v))fail('ID를 확인해 주세요.');return v;};
const safeRev=v=>{if(!Number.isSafeInteger(v)||v<1)fail('최신 버전을 확인해 주세요.');return v;};
const allowed=(p,...roles)=>{if(!roles.includes(p.role))fail('이 작업을 할 권한이 없습니다.',403);};
export function enabled(env){return env.DECK_WORKFLOW_ENABLED==='true';}
export async function principal(request,env){
 if(!enabled(env))fail('덱 승인 시스템이 아직 설정되지 않았습니다.',503);
 if(new URL(request.url).hostname!==LIVE_HOST||env.DECK_ADMIN_WRITE_ENABLED!=='true'||!env.DECKS||
    !/^[A-Za-z0-9_-]{32,128}$/.test(env.DECK_ADMIN_KEY??'')||(!HEX.test(env.DECK_WORKFLOW_ENCRYPTION_KEY??'')||env.DECK_WORKFLOW_ENCRYPTION_KEY===env.DECK_ADMIN_KEY))fail('덱 승인 서버가 아직 설정되지 않았습니다.',503);
 const given=/^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get('Authorization')??'')?.[1];
 if(!given)fail('전용 열쇠가 필요합니다.',401);
 try{await access(request,env);return {id:'admin',role:'admin',nickname:'lilpan'};}catch(e){if(!(e instanceof DeckError)||e.status!==401)throw e;}
 if(!HEX.test(given))fail('전용 열쇠가 맞지 않습니다.',401);
 const keyHash=await digest(given);
 const a=await one(env.DECKS,'SELECT id,role,nickname FROM deck_accounts WHERE key_hash=? AND active=1',keyHash);
 if(!a)fail('전용 열쇠가 맞지 않거나 폐기되었습니다.',401);return {...a,keyHash};
}
const identity=p=>({id:p.id,role:p.role,nickname:p.nickname});
const account=a=>({id:a.id,nickname:a.nickname,role:a.role,note:a.note,active:a.active===1,revision:a.revision,createdAt:a.created_at,updatedAt:a.updated_at});
const submission=s=>({id:s.id,ownerId:s.owner_id,ownerName:s.owner_name,deck:JSON.parse(s.payload),status:s.status,revision:s.revision,createdAt:s.created_at,updatedAt:s.updated_at,reviewerName:s.reviewer_name,reviewedAt:s.reviewed_at,reason:s.reason,publishedAt:s.published_at,batchId:s.batch_id});
const conflict=()=>fail('다른 변경 사항이 반영되었습니다. 목록을 새로고침해 주세요.',409);
// The active key must still match at mutation time. Reviewer/guest revocation blocks in-flight writes too.
const guard="(?='admin' OR EXISTS(SELECT 1 FROM deck_accounts WHERE id=? AND key_hash=? AND active=1))";
const creds=p=>[p.role,p.id,p.keyHash??''];
const dbChanged=r=>(r?.meta?.changes??0)>0;
async function mutateWithAudit(db,stmt,p,action,id,at){
 // Auditing conditional updates via changes() in the same transaction.
 const results=await db.batch([stmt,db.prepare('INSERT INTO deck_workflow_audit(actor_id,action,target_id,occurred_at) SELECT ?,?,?,? WHERE changes()>0').bind(p.id,action,id,at)]);
 if(!dbChanged(results[0]))conflict();
}
async function history(db,p){
 const own=p.role==='reviewer';
 const items=await all(db,`SELECT h.action,h.occurred_at,
  CASE WHEN h.actor_id='admin' THEN 'lilpan' ELSE actor.nickname END AS actor_name,
  CASE WHEN h.action='create_account' THEN target.nickname WHEN h.action IN ('approve','reject') THEN json_extract(s.payload,'$.name') END AS target_name,
  target.role AS target_role, CASE WHEN h.action='reject' THEN s.reason END AS reason,
  json_array_length(b.manifest) AS count
  FROM deck_workflow_audit h
  LEFT JOIN deck_accounts actor ON actor.id=h.actor_id
  LEFT JOIN deck_accounts target ON h.action='create_account' AND target.id=h.target_id
  LEFT JOIN deck_submissions s ON h.action IN ('approve','reject') AND s.id=h.target_id
  LEFT JOIN deck_publish_batches b ON h.action='publish' AND b.id=h.target_id
  WHERE h.action IN ('create_account','approve','reject','publish')`+(own?' AND h.actor_id=?':'')+' ORDER BY h.id DESC',...(own?[p.id]:[]));
 return items.map(h=>({action:h.action,occurredAt:h.occurred_at,actorName:h.actor_name,targetName:h.target_name,targetRole:h.target_role,reason:h.reason,count:h.count}));
}
export async function snapshot(env,p){
 const db=env.DECKS;
 const reviewer=p.role==='reviewer',guest=p.role==='guest';
 const subs=await all(db,'SELECT s.* FROM deck_submissions s'+(guest?' WHERE s.owner_id=?':reviewer?" WHERE s.status IN ('pending','approved') OR s.reviewer_id=? OR EXISTS(SELECT 1 FROM deck_publish_batches b WHERE b.id=s.batch_id AND b.actor_id=?)":'')+' ORDER BY s.created_at DESC,s.id',...(guest?[p.id]:reviewer?[p.id,p.id]:[]));
 const result={account:identity(p),submissions:subs.map(s=>{
  const data=submission(s);
  if(reviewer&&s.reviewer_id!==p.id){data.reviewerName=null;data.reviewedAt=null;data.reason='';}
  return data;
 })};
 if(p.role==='admin')result.accounts=(await all(db,'SELECT * FROM deck_accounts ORDER BY nickname,id')).map(account);
 if(!guest){
  result.batches=(await all(db,'SELECT * FROM deck_publish_batches'+(reviewer?' WHERE actor_id=?':'')+' ORDER BY created_at DESC,id LIMIT 100',...(reviewer?[p.id]:[]))).map(b=>({id:b.id,createdAt:b.created_at,count:JSON.parse(b.manifest).length}));
  result.history=await history(db,p);
 }
 // Guests may see already public decks for local duplicate checking, never other private submissions.
 if(guest)result.records=(await rows(db)).filter(r=>r.published);
 if(p.role==='admin')result.records=await rows(db);
 return result;
}
async function verifyAdminAgain(request,env,input){
 if(typeof input.adminKey!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(input.adminKey))fail('키 확인을 위해 관리자 열쇠를 다시 입력해 주세요.',401);
 const headers=new Headers(request.headers);headers.set('Authorization','Bearer '+input.adminKey);
 await access(new Request(request.url,{headers}),env);
}
async function keyCommand(request,env,p,input){
 const db=env.DECKS,at=now();
 if(input.action==='create_account'){
  allowed(p,'admin','reviewer');
  const reviewer=p.role==='reviewer';
  if(reviewer&&(input.role!=='guest'||Object.hasOwn(input,'key')||Object.hasOwn(input,'note')))fail('승인자는 게스트 키만 자동 발급할 수 있습니다.',403);
  const nickname=safeText(input.nickname,'닉네임',60,true),note=safeText(input.note??'','메모',500),role=input.role;
  if(!['guest','reviewer'].includes(role)||nickname.toLowerCase()==='lilpan')fail('계정 권한 또는 닉네임을 확인해 주세요.');
  const key=reviewer?randomKey():input.key;if(typeof key!=='string'||!HEX.test(key)||key===env.DECK_ADMIN_KEY)fail('무작위 키를 생성해 주세요.');
  const id=crypto.randomUUID(),hash=await digest(key),cipher=await seal(env,key,id,role);
  // Conditional INSERT and audit are one atomic batch; a revoked issuer cannot mint a key.
  const insert=db.prepare('INSERT INTO deck_accounts SELECT ?,?,?,?,?,?,?,1,?,? WHERE '+guard).bind(id,nickname,role,hash,cipher,1,note,at,at,...creds(p));
  await mutateWithAudit(db,insert,p,'create_account',id,at);
  return reviewer?{account:{id,nickname,role,createdAt:at},key}:{account:account(await one(db,'SELECT * FROM deck_accounts WHERE id=?',id))};
 }
 allowed(p,'admin');
 const id=safeID(input.id),a=await one(db,'SELECT * FROM deck_accounts WHERE id=?',id);
 if(!a)fail('계정을 찾을 수 없습니다.',404);
 const rev=safeRev(input.revision);if(a.revision!==rev)conflict();
 if(input.action==='reveal_key'){
  if(!a.active)fail('폐기된 키는 확인할 수 없습니다.',409);
  await verifyAdminAgain(request,env,input);
  const key=await reveal(env,a);await audit(db,p.id,'reveal_key',id,at).run();return {key};
 }
 if(input.action==='save_note'){
  const note=safeText(input.note??'','메모',500);
  await mutateWithAudit(db,db.prepare('UPDATE deck_accounts SET note=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(note,at,id,rev),p,'save_note',id,at);
 }else if(input.action==='revoke_key'){
  await mutateWithAudit(db,db.prepare('UPDATE deck_accounts SET key_hash=NULL,key_cipher=NULL,active=0,revision=revision+1,updated_at=? WHERE id=? AND revision=? AND active=1').bind(at,id,rev),p,'revoke_key',id,at);
 }else if(input.action==='rotate_key'){
  await verifyAdminAgain(request,env,input);
  const key=randomKey(),hash=await digest(key),cipher=await seal(env,key,id,a.role);
  await mutateWithAudit(db,db.prepare('UPDATE deck_accounts SET key_hash=?,key_cipher=?,active=1,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(hash,cipher,at,id,rev),p,'rotate_key',id,at);
  return {key,account:account(await one(db,'SELECT * FROM deck_accounts WHERE id=?',id))};
 }else fail('계정 작업을 확인해 주세요.');
 return {account:account(await one(db,'SELECT * FROM deck_accounts WHERE id=?',id))};
}
function cleanDeck(raw,p,base,cards){
 const source=raw?.source??{};
 return validateDeck({...raw,source:{...source},published:false},cards,base.archetypes,{ownAuthor:p.nickname});
}
async function validateCandidate(db,deck,base,ackNear){
 const live=await rows(db);
 const publicCandidates=[...base.decks,...live.filter(r=>!base.decks.some(d=>d.id===r.id)).map(r=>({id:r.id,...r.deck}))];
 const near=matches(deck.cards,publicCandidates,'');
 if(near.some(d=>d.same===12))fail('동일한 등록 덱이 있습니다.',409);
 if(near.length&&!ackNear)fail('11장 일치 덱이 있습니다. 별도 덱 등록 여부를 확인해 주세요.',409);
}
async function validateStored(db,s,base,cards){
 const d=cleanDeck(JSON.parse(s.payload),{nickname:s.owner_name},base,cards);
 if(signature(d.cards)!==s.signature)fail('덱 데이터가 일치하지 않습니다.',409);
 await validateCandidate(db,d,base,s.ack_near===1);
 return d;
}
export async function command(request,env,p,input){
 if(!input||typeof input!=='object'||Array.isArray(input))fail('등록 자료를 확인해 주세요.');
 const db=env.DECKS,at=now(),action=input.action;
 if(['create_account','reveal_key','save_note','rotate_key','revoke_key'].includes(action))return keyCommand(request,env,p,input);
 if(action==='submit'){
  allowed(p,'guest','admin');const {base,cards}=await baseData(env,request),deck=cleanDeck(input.deck,p,base,cards);
  const ack=input.ackNear===true;await validateCandidate(db,deck,base,ack);
  const id=crypto.randomUUID(),sig=signature(deck.cards);
  const stmt=db.prepare("INSERT INTO deck_submissions(id,owner_id,owner_name,signature,payload,ack_near,status,revision,created_at,updated_at) SELECT ?,?,?,?,?,?,'pending',1,?,? WHERE "+guard+" AND NOT EXISTS(SELECT 1 FROM deck_live WHERE signature=?)").bind(id,p.id,p.nickname,sig,JSON.stringify(deck),+ack,at,at,...creds(p),sig);
  await mutateWithAudit(db,stmt,p,'submit',id,at);
  return {submission:submission(await one(db,'SELECT * FROM deck_submissions WHERE id=?',id))};
 }
 if(action==='approve'||action==='reject'){
  allowed(p,'reviewer','admin');const id=safeID(input.id),rev=safeRev(input.revision),s=await one(db,'SELECT * FROM deck_submissions WHERE id=?',id);
  if(!s)fail('제출 덱을 찾을 수 없습니다.',404);
  if(s.status!=='pending'||s.revision!==rev)conflict();
  const reason=action==='reject'?safeText(input.reason,'반려 사유',500,true):'';
  if(action==='approve'){const {base,cards}=await baseData(env,request);await validateStored(db,s,base,cards);}
  const stmt=db.prepare("UPDATE deck_submissions SET status=?,revision=revision+1,reviewer_id=?,reviewer_name=?,reviewed_at=?,reason=?,updated_at=? WHERE id=? AND revision=? AND status='pending' AND "+guard).bind(action==='approve'?'approved':'rejected',p.id,p.nickname,at,reason,at,id,rev,...creds(p));
  await mutateWithAudit(db,stmt,p,action,id,at);
  return {submission:submission(await one(db,'SELECT * FROM deck_submissions WHERE id=?',id))};
 }
 if(action==='publish'){
  allowed(p,'admin','reviewer');
  if(!Array.isArray(input.items)||input.items.length<1||input.items.length>50)fail('배포할 덱을 1~50개 선택해 주세요.');
  const items=input.items.map(i=>({id:safeID(i?.id),revision:safeRev(i?.revision)}));
  if(new Set(items.map(i=>i.id)).size!==items.length)fail('선택한 덱이 중복되었습니다.');
  const {base,cards}=await baseData(env,request);
  const selected=await all(db,'SELECT * FROM deck_submissions WHERE id IN ('+items.map(()=>'?').join(',')+')',...items.map(x=>x.id));
  if(selected.length!==items.length||selected.some(s=>s.status!=='approved'||items.find(i=>i.id===s.id).revision!==s.revision))conflict();
  for(const s of selected)await validateStored(db,s,base,cards);
  const id=crypto.randomUUID();
  // A single INSERT fires both validation and publication triggers; SQLite makes the statement atomic.
  // Unique signatures and revision checks also reject concurrent writes; no partial publication.
  const result=await db.prepare('INSERT INTO deck_publish_batches(id,actor_id,created_at,manifest) SELECT ?,?,?,? WHERE '+guard).bind(id,p.id,at,JSON.stringify(items),...creds(p)).run();
  if(!dbChanged(result))conflict();
  return {batch:{id,createdAt:at,count:items.length}};
 }
 fail('등록 작업을 확인해 주세요.');
}
export function workflowError(err){
 if(err instanceof DeckError)return reply({error:err.message,code:err.status===401?'UNAUTHORIZED':err.status===503?'NOT_CONFIGURED':'REQUEST_REJECTED'},err.status);
 if(/UNIQUE constraint|stale publish batch/i.test(String(err?.message)))return reply({error:'동일 덱·계정 또는 최신 상태 충돌입니다. 전체 작업이 반영되지 않았습니다. 목록을 새로고침해 주세요.',code:'CONFLICT'},409);
 return reply({error:'처리 실패 또는 응답 유실입니다. 목록을 새로고침해 처리 결과를 확인해 주세요.',code:'DATABASE_UNAVAILABLE'},503);
}
