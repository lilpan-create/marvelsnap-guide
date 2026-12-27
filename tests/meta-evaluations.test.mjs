import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluationData,validateEvaluations,previousEvaluation,sortEvaluations,mergeEvaluations} from '../js/meta-evaluations.js';
const now='2026-12-27';
const record=(o={})=>({periodStart:'2026-12-21',periodEnd:'2026-12-27',mode:'ranked',archetypeId:'fixture',archetype:'Synthetic fixture',tier:'A',rationale:'Synthetic test only',core:null,tech:null,patch:null,...o});
const prev=record({periodStart:'2026-12-14',periodEnd:'2026-12-20',tier:'B'});
const validate=(...r)=>validateEvaluations(evaluationData(r),now);
test('public baseline empty and synthetic valid record accepted',()=>{assert.deepEqual(validateEvaluations(JSON.parse(readFileSync(new URL('../data/meta-evaluations.json',import.meta.url))),now),[]);assert.deepEqual(validate(record(),prev),[]);});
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
