import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluationData,validateEvaluations,previousEvaluation,sortEvaluations,mergeEvaluations,splitEvaluationAttribution,mergeDraftBackup,serializeDraftBackup,importDraftBackup,DRAFT_BACKUP_MAX_BYTES,draftNavigationTarget} from '../js/meta-evaluations.js';
const now='2026-12-27';
const record=(o={})=>({periodStart:'2026-12-21',periodEnd:'2026-12-27',mode:'ranked',archetypeId:'fixture',archetype:'Synthetic fixture',tier:'A',rationale:'Synthetic test only',core:null,tech:null,patch:null,...o});
const prev=record({periodStart:'2026-12-14',periodEnd:'2026-12-20',tier:'B'});
const validate=(...r)=>validateEvaluations(evaluationData(r),now);
test('public evaluation records and synthetic valid record accepted',()=>{assert.deepEqual(validateEvaluations(JSON.parse(readFileSync(new URL('../data/meta-evaluations.json',import.meta.url))),now),[]);assert.deepEqual(validate(record(),prev),[]);});
test('reject invalid dates, modes, duplicate slots, unapproved schema or missing text',()=>{for(const o of [{periodEnd:'2026-12-28'},{periodStart:'2026-12-20'},{periodStart:'2026-02-30'},{mode:'invalid'},{archetypeId:'Invalid ID'},{rationale:''},{tier:''},{winRate:90}])assert.ok(validate(record(o)).length);assert.ok(validate(record(),record({tier:'B'})).length);assert.ok(validateEvaluations({...evaluationData([]),author:'unknown'},now).length);});
test('same mode/id and exact prior week only',()=>{assert.equal(previousEvaluation(record(),[prev]),prev);for(const p of [{...prev,mode:'other'},{...prev,archetypeId:'other'},{...prev,periodEnd:'2026-12-19'}])assert.equal(previousEvaluation(record(),[p]),null);assert.deepEqual(sortEvaluations([prev,record()]).map(r=>r.tier),['A','B']);});
test('merge rejects duplicate or invalid batch without changing original draft',()=>{const old=[prev];const copy=JSON.stringify(old);assert.ok(mergeEvaluations(old,[prev],now).errors.length);assert.ok(mergeEvaluations(old,[record({tier:''})],now).errors.length);assert.deepEqual(mergeEvaluations(old,[record()],now).records,[prev,record()]);assert.equal(JSON.stringify(old),copy);});
test('public and draft lists separate and statistics schema not changed',()=>{const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');for(const id of ['eval-public','eval-drafts','eval-form','eval-download','meta-records'])assert.match(page,new RegExp('id="'+id+'"'));const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');assert.doesNotMatch(app,/localStorage|sessionStorage|fetch\([^)]*,/);assert.match(app,/importDraftBackup\(drafts,raw\)/);});

test('weekly evaluation naming is generic while legacy author schema stays compatible',()=>{
 const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');
 assert.match(page,/id="eval-title" data-title-icon="stats">주간 메타 평가</);
 // The site address in the share tags is not an author label.
 assert.doesNotMatch(page.replaceAll('https://lilpan-create.github.io/',''),/lilpan/i);
 assert.doesNotMatch(app,/lilpan/i);
 assert.match(app,/meta-evaluations-/);
 assert.deepEqual(validateEvaluations({schemaVersion:1,author:'lilpan',records:[record()]},now),[]);
});

test('first provisional records preserve provenance and do not copy stats',()=>{const d=JSON.parse(readFileSync(new URL('../data/meta-evaluations.json',import.meta.url)));const expected=['fin-fang-foom-big','anti-polar-magneto-four-cost'];const r=d.records.filter(x=>x.periodStart==='2026-12-21'&&x.periodEnd==='2026-12-27');assert.deepEqual(r.map(x=>x.archetypeId),expected);for(const x of r){assert.equal(x.tier,'S (잠정)');assert.equal(x.mode,'ranked');assert.match(x.rationale,/AI 작성·운영자 승인/);assert.match(x.rationale,/혼합 기록/);assert.equal(previousEvaluation(x,d.records),null);}const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');assert.match(page,/snapcomplete.com\/play\/decks/);assert.match(page,/잠정 등급은 실측 순위가 아닙니다/);});

 test('explicit published AI attribution separates from rationale without modifying data',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/meta-evaluations.json',import.meta.url)));const before=JSON.stringify(data);
 const first=data.records.filter(r=>r.periodStart==='2026-12-21'&&r.periodEnd==='2026-12-27'&&['fin-fang-foom-big','anti-polar-magneto-four-cost'].includes(r.archetypeId));assert.equal(first.length,2);
 for(const r of first){const result=splitEvaluationAttribution(r.rationale);assert.equal(result.attribution,true);assert.equal(result.rationale,r.rationale.replace('AI 작성·운영자 승인 정성 평가. ',''));assert.match(result.rationale,/혼합 기록/);}
 assert.equal(JSON.stringify(data),before);assert.deepEqual(splitEvaluationAttribution('직접 작성한 평가'),{rationale:'직접 작성한 평가',attribution:false});assert.deepEqual(splitEvaluationAttribution('AI 작성·운영자 승인 정성 평가.'),{rationale:'AI 작성·운영자 승인 정성 평가.',attribution:false});
 const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');assert.match(app,/eval-attribution/);assert.match(app,/AI 작성 · 운영자 승인/);assert.match(app,/aria-hidden/);
 });

test('qualitative evaluation places full rationale and tier alongside provenance, separate from public statistics', () => {
 const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../css/meta.css',import.meta.url),'utf8');
 assert.match(page,/class="eval-caution"><strong>잠정 등급은 실측 순위가 아닙니다\.<\/strong>/);
 assert.match(page,/id="records-title" data-title-icon="stats">공개 통계 기록<\/h2>/);
 const recordsApp=readFileSync(new URL('../js/meta-page.js',import.meta.url),'utf8');
 assert.equal([...recordsApp.matchAll(/'공개 통계 기록'/g)].length,2);
 assert.doesNotMatch(recordsApp,/'공개 기록'/);

 assert.match(page,/id="records-title"[\s\S]*?다른 출처의 통계는 합산하지 않습니다\. 평균 큐브는 경기당 값입니다/);
 assert.match(app,/el\('span',r\.tier,'eval-tier'\)/);
 assert.match(app,/line\(card,'평가 근거:',display\.rationale,'rationale'\)/);
 assert.match(app,/line\(card,'덱 코어:',r\.core,'core'\)/);
 assert.match(app,/line\(card,'테크 변화:',r\.tech,'tech'\)/);
 assert.match(css,/#eval-public\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
 assert.match(css,/\.eval-record \.eval-attribution\s*\{[^}]*font-size:\s*\.8rem/);
});

test('backup round trip preserves legacy author, Korean text, newlines, nulls and every field',()=>{
 const records=[record({archetype:'가상 검사 덱',core:'첫째\n둘째',rationale:'한글 ✦ "인용" \\ 테스트',tech:'테크',patch:'테스트 패치'}),prev];
 const copy=JSON.stringify(records),backup=serializeDraftBackup(records,now);
 assert.deepEqual(backup.errors,[]);
 assert.deepEqual(JSON.parse(backup.text),evaluationData(sortEvaluations(records)));
 const restored=importDraftBackup([],backup.text,now);
 assert.equal(restored.added,2);assert.deepEqual(restored.records,sortEvaluations(records));assert.equal(JSON.stringify(records),copy);
 assert.deepEqual(importDraftBackup([], '\uFEFF'+backup.text,now).records,restored.records);
});
test('backup import rejects entire duplicate/conflicting or invalid batch and keeps original drafts',()=>{
 const old=[prev],before=JSON.stringify(old);
 for(const raw of ['{',JSON.stringify(evaluationData([record({tier:''})])), JSON.stringify(evaluationData([record(),prev])), JSON.stringify(evaluationData([record(),{...prev,tier:'S'}])), JSON.stringify({...evaluationData([record()]),author:'other'})]){
  const result=importDraftBackup(old,raw,now);assert.ok(result.errors.length);assert.equal(result.records,undefined);assert.equal(JSON.stringify(old),before);
 }
 assert.deepEqual(importDraftBackup(old,JSON.stringify(evaluationData([])),now),{records:old,errors:[],added:0});
 assert.deepEqual(importDraftBackup(old,JSON.stringify(evaluationData([record()])),now).records,[prev,record()]);
});
test('UTF-8 byte limit prevents unimportable full backups without overwriting earlier drafts',()=>{
 const large=Array.from({length:320},(_,i)=>record({archetypeId:'large-'+i,rationale:'가'.repeat(1500),core:'나'.repeat(1000),tech:'다'.repeat(1000)}));
 const old=large.slice(0,160),incoming=large.slice(160),before=JSON.stringify(old);
 const a=serializeDraftBackup(old,now),b=serializeDraftBackup(incoming,now);
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
 assert.ok(new TextEncoder().encode(a.text).length<DRAFT_BACKUP_MAX_BYTES);
 assert.ok(serializeDraftBackup(large,now).errors.length);
 assert.ok(mergeDraftBackup(old,incoming,now).errors.length);
 assert.ok(importDraftBackup(old,b.text,now).errors.length);
 assert.equal(JSON.stringify(old),before);
 const raw='한'.repeat(1000001);assert.ok(raw.length<DRAFT_BACKUP_MAX_BYTES);assert.match(importDraftBackup([],raw,now).errors[0],/3MB/);
 assert.ok(serializeDraftBackup([record({rationale:''})],now).errors.length);
});
test('editor guards pending input, destructive controls, stale backup display and private-only data',()=>{
 const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');
 const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 for(const id of ['eval-import-text','eval-import-apply','eval-show-backup','eval-copy-backup','eval-backup-status'])assert.match(page,new RegExp('id="'+id+'"'));
 assert.match(page,/id="eval-backup-text"[^>]*readonly/);
 assert.match(app,/drafts.length\|\|formDirty\(\)\|\|importText.value.trim\(\)/);
 assert.match(app,/addEventListener\('beforeunload',warnOnLeave\)/);
 assert.match(app,/removeEventListener\('beforeunload',warnOnLeave\)/);
 assert.match(app,/window.confirm\('이 초안을 제거/);
 assert.match(app,/if\(!discardForm\(\)\)return/);
 assert.match(app,/drafts=records;invalidateBackup\(\);renderDrafts\(\);updateGuard\(\)/);
 assert.match(app,/if\(addBackup\(importText.value\)\)/);
 assert.match(app,/serializeDraftBackup\(drafts\)/);
 assert.doesNotMatch(app,/localStorage|sessionStorage|fetch\([^)]*,/);
});

test('draft exit guard intercepts only same-tab document destinations',()=>{
 const current='https://example.test/guide/meta.html?v=dev';
 for(const [href,expected] of [['./','https://example.test/guide/'],['./#guides=strategy','https://example.test/guide/#guides=strategy'],['https://other.test/','https://other.test/'],[current,current],['?v=dev','https://example.test/guide/meta.html?v=dev']])assert.equal(draftNavigationTarget({href},current),expected);
 for(const href of ['#main','#',current+'#main','mailto:a@example.test','blob:https://example.test/fixture','javascript:void(0)',''])assert.equal(draftNavigationTarget({href},current),null);
 for(const o of [{target:'_blank'},{target:'other'},{download:true},{button:1},{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true}])assert.equal(draftNavigationTarget({href:'./',...o},current),null);
 assert.equal(draftNavigationTarget({href:'./',target:'_SELF'},current),'https://example.test/guide/');
 assert.equal(draftNavigationTarget({href:current},current+'#main'),current);
});
test('draft leave dialog is accessible and only explicit confirmation navigates',()=>{
 const html=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');
 assert.match(html,/<dialog id="eval-leave-dialog" aria-labelledby="eval-leave-title" aria-describedby="eval-leave-description eval-leave-note">/);
 assert.match(html,/<button id="eval-leave-stay" type="button" autofocus>/);
 assert.match(app,/if\(e.defaultPrevented\|\|!hasDraftWork\(\)\|\|leavingExplicitly\)return/);
 assert.match(app,/e.preventDefault\(\);\s*if\(leaveDialog.open\)return/);
 assert.match(app,/if\(leaveTarget\)navigateFromDrafts\(leaveTarget\)/);
 assert.match(app,/leaveDialog.showModal\(\)/);
 assert.match(app,/leaveDialog.close\(\)/);
});
