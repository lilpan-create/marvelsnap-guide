// Qualitative author evaluations, deliberately independent of measured statistics.
export const EVAL_MODES={ranked:'랭크',conquest:'정복전',other:'기타'};
const DAY=86400000;
const fields=['periodStart','periodEnd','mode','archetypeId','archetype','tier','rationale','core','tech','patch'];
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const txt=(v,max)=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=max;
const optional=(v,max)=>v===null||txt(v,max);
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return NaN;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:NaN;};
export const evalToday=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
export const evalKey=r=>JSON.stringify([r.periodStart,r.periodEnd,r.mode,r.archetypeId]);
export const evaluationData=records=>({schemaVersion:1,author:'lilpan',records});
export function validateEvaluations(d,now=evalToday()){
 const errors=[];
 if(!exact(d,['schemaVersion','author','records'])||d.schemaVersion!==1||d.author!=='lilpan'||!Array.isArray(d.records))return ['기존 작성자 식별자와 schemaVersion 1, records 배열 필요'];
 if(d.records.length>5000)return ['최대 5000개 평가'];
 const used=new Set();
 d.records.forEach((r,i)=>{
  const err=m=>errors.push('평가 '+(i+1)+': '+m);
  if(!exact(r,fields)){err('필드 누락 또는 지원하지 않는 필드');return;}
  const a=day(r.periodStart),b=day(r.periodEnd);
  if(!Number.isFinite(a)||!Number.isFinite(b)||a>b||b-a>6*DAY||r.periodEnd>now)err('한국 날짜 기준 1~7일, 종료일은 오늘까지');
  if(!Object.hasOwn(EVAL_MODES,r.mode))err('게임 모드');
  if(typeof r.archetypeId!=='string'||!/^[a-z0-9][a-z0-9-]{0,59}$/.test(r.archetypeId)||!txt(r.archetype,100))err('아키타입 ID 및 이름');
  if(!txt(r.tier,30)||!txt(r.rationale,1500))err('티어 및 평가 근거 필수');
  if(!optional(r.core,1000)||!optional(r.tech,1000)||!optional(r.patch,100))err('코어/테크/패치 형식');
  const key=evalKey(r);if(used.has(key))err('동일 기간·모드·아키타입 중복');used.add(key);
 });
 return errors;
}
export function previousEvaluation(r,all){
 return all.find(x=>x.mode===r.mode&&x.archetypeId===r.archetypeId&&day(r.periodStart)-day(x.periodStart)===7*DAY&&day(r.periodEnd)-day(x.periodEnd)===7*DAY)??null;
}
export function sortEvaluations(records){
 return [...records].sort((a,b)=>b.periodEnd.localeCompare(a.periodEnd)||b.periodStart.localeCompare(a.periodStart)||a.mode.localeCompare(b.mode)||a.archetype.localeCompare(b.archetype,'ko'));
}
export function mergeEvaluations(existing,incoming,now=evalToday()){
 const records=[...existing,...incoming],errors=validateEvaluations(evaluationData(records),now);
 return errors.length?{errors}:{records,errors:[]};
}

// Separate only explicitly recorded AI provenance; never infer authorship.
export function splitEvaluationAttribution(rationale){
 const marker='AI 작성·운영자 승인 정성 평가.';
 const parts=rationale.split(marker);
 if(parts.length!==2||(!/\s$/.test(parts[0])&&parts[0])||(!/^\s/.test(parts[1])&&parts[1]))return {rationale,attribution:false};
 const body=[parts[0].trimEnd(),parts[1].trimStart()].filter(Boolean).join(' ');
 return body?{rationale:body,attribution:true}:{rationale,attribution:false};
}

// A backup exported by the editor must be accepted by the same import path.
export const DRAFT_BACKUP_MAX_BYTES=3000000;
const backupBytes=raw=>new TextEncoder().encode(raw).byteLength;
export function serializeDraftBackup(records,now=evalToday()){
 const errors=validateEvaluations(evaluationData(records),now);
 if(errors.length)return {errors};
 const text=JSON.stringify(evaluationData(sortEvaluations(records)),null,2)+'\n';
 if(backupBytes(text)>DRAFT_BACKUP_MAX_BYTES)return {errors:['전체 초안 백업은 UTF-8 기준 최대 3MB입니다. 기존 초안을 백업하고 일부 제거한 뒤 계속 작성하세요.']};
 return {text,errors:[]};
}
export function mergeDraftBackup(existing,incoming,now=evalToday()){
 const result=mergeEvaluations(existing,incoming,now);
 if(result.errors.length)return result;
 const backup=serializeDraftBackup(result.records,now);
 return backup.errors.length?{errors:backup.errors}:result;
}
export function importDraftBackup(existing,raw,now=evalToday()){
 if(typeof raw!=='string'||backupBytes(raw)>DRAFT_BACKUP_MAX_BYTES)return {errors:['JSON 파일 또는 텍스트 최대 3MB']};
 let data;
 try{data=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{return {errors:['JSON 형식 오류']};}
 const errors=validateEvaluations(data,now);
 if(errors.length)return {errors};
 const merged=mergeDraftBackup(existing,data.records,now);
 return merged.errors.length?merged:{...merged,added:data.records.length};
}

// Only intercept primary, same-tab document navigation, never downloads or local anchors.
export function draftNavigationTarget({href,target='',download=false,button=0,ctrlKey=false,metaKey=false,shiftKey=false,altKey=false},currentUrl){
 if(!href||download||button!==0||ctrlKey||metaKey||shiftKey||altKey||(target&&target.toLowerCase()!=='_self'))return null;
 try{
  const from=new URL(currentUrl),to=new URL(href,from);
  if(!['http:','https:'].includes(to.protocol)||to.username||to.password)return null;
  if(from.origin===to.origin&&from.pathname===to.pathname&&from.search===to.search&&(to.hash||href.includes('#')))return null;
  return to.href;
 }catch{return null;}
}
