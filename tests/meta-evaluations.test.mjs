import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluationData,validateEvaluations,previousEvaluation,sortEvaluations,mergeEvaluations,splitEvaluationAttribution} from '../js/meta-evaluations.js';
const now='2026-12-27';
const record=(o={})=>({periodStart:'2026-12-21',periodEnd:'2026-12-27',mode:'ranked',archetypeId:'fixture',archetype:'Synthetic fixture',tier:'A',rationale:'Synthetic test only',core:null,tech:null,patch:null,...o});
const prev=record({periodStart:'2026-12-14',periodEnd:'2026-12-20',tier:'B'});
const validate=(...r)=>validateEvaluations(evaluationData(r),now);
test('public evaluation records and synthetic valid record accepted',()=>{assert.deepEqual(validateEvaluations(JSON.parse(readFileSync(new URL('../data/meta-evaluations.json',import.meta.url))),now),[]);assert.deepEqual(validate(record(),prev),[]);});
test('reject invalid dates, modes, duplicate slots, unapproved schema or missing text',()=>{for(const o of [{periodEnd:'2026-12-28'},{periodStart:'2026-12-20'},{periodStart:'2026-02-30'},{mode:'invalid'},{archetypeId:'Invalid ID'},{rationale:''},{tier:''},{winRate:90}])assert.ok(validate(record(o)).length);assert.ok(validate(record(),record({tier:'B'})).length);assert.ok(validateEvaluations({...evaluationData([]),author:'unknown'},now).length);});
test('same mode/id and exact prior week only',()=>{assert.equal(previousEvaluation(record(),[prev]),prev);for(const p of [{...prev,mode:'other'},{...prev,archetypeId:'other'},{...prev,periodEnd:'2026-12-19'}])assert.equal(previousEvaluation(record(),[p]),null);assert.deepEqual(sortEvaluations([prev,record()]).map(r=>r.tier),['A','B']);});
test('merge rejects duplicate or invalid batch without changing original draft',()=>{const old=[prev];const copy=JSON.stringify(old);assert.ok(mergeEvaluations(old,[prev],now).errors.length);assert.ok(mergeEvaluations(old,[record({tier:''})],now).errors.length);assert.deepEqual(mergeEvaluations(old,[record()],now).records,[prev,record()]);assert.equal(JSON.stringify(old),copy);});
test('public and draft lists separate and statistics schema not changed',()=>{const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');for(const id of ['eval-public','eval-drafts','eval-form','eval-download','meta-records'])assert.match(page,new RegExp('id="'+id+'"'));const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');assert.doesNotMatch(app,/localStorage|sessionStorage|fetch\([^)]*,/);assert.match(app,/mergeEvaluations\(drafts,data.records\)/);});

test('weekly evaluation naming is generic while legacy author schema stays compatible',()=>{
 const page=readFileSync(new URL('../meta.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../js/meta-evaluations-page.js',import.meta.url),'utf8');
 assert.match(page,/id="eval-title">주간 메타 평가</);
 assert.doesNotMatch(page,/lilpan/i);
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
 assert.match(page,/id="records-title">공개 통계 기록<\/h2>/);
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
