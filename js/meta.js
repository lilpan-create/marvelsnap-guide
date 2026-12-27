// Pure validation and comparison. Records represent manually verified input only.
const DAY=86400000;
const isObject=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const text=(v,max=200)=>typeof v==='string' && v.trim()===v && v.length>0 && v.length<=max;
const id=v=>typeof v==='string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const optionalText=(v,max)=>v===null || text(v,max);
const date=v=>{
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)) return NaN;
  const n=Date.parse(v+'T00:00:00Z');
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:NaN;
};
const url=v=>{
  if(!text(v,2048))return false;
  try {const u=new URL(v);return u.protocol==='https:' && !u.username && !u.password;}catch{return false;}
};
const rate=v=>v===null || (typeof v==='number' && Number.isFinite(v)&&v>=0&&v<=100);
const cube=v=>v===null || (typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=100);
const sample=v=>v===null || (Number.isSafeInteger(v)&&v>0);
export const FILTER_KEYS=['rank','collection','region','population','archetypeDefinition'];
export const MODES={ranked:'랭크',conquest:'정복전',other:'기타'};
export const RIGHTS={own:'자체 수집',licensed:'명시적 사용 허가'};
function exact(obj,keys){return isObject(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))}
const recordKeys=['id','sourceId','sourceName','sourceUrl','rights','periodStart','periodEnd','mode','filters','patch','archetypeId','archetype','tier','sampleSize','winRate','averageCubes','playRate','cards','deckCode','observations','analysis'];
const rightsKeys=['basis','evidence','verifiedAt'];
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
export function conditionKey(r){
  return JSON.stringify([r.sourceId,r.sourceName,r.mode,...FILTER_KEYS.map(k=>r.filters[k]),r.archetypeId]);
}
export function validateMeta(data,now=today()){
  const errors=[];
  if(!exact(data,['schemaVersion','records'])||data.schemaVersion!==1||!Array.isArray(data.records)){
    return ['schemaVersion: 1 및 records 배열 필요'];
  }
  if(data.records.length>5000)return ['records: 최대 5000개'];
  const ids=new Set(),slots=new Set();
  data.records.forEach((r,i)=>{
    const err=s=>errors.push('기록 '+(i+1)+': '+s);
    if(!exact(r,recordKeys)){err('필드 누락 또는 미지원 필드');return;}
    if(!id(r.id)||ids.has(r.id))err('ID 형식 또는 중복');else ids.add(r.id);
    if(!id(r.sourceId)||!text(r.sourceName,100))err('출처 ID/이름');
    if(!(r.sourceUrl===null||url(r.sourceUrl)))err('출처 URL은 HTTPS 또는 null');
    if(!exact(r.rights,rightsKeys)||!Object.hasOwn(RIGHTS,r.rights.basis)||!text(r.rights.evidence,500)||!Number.isFinite(date(r.rights.verifiedAt))||r.rights.verifiedAt>now)err('사용 권한 근거 및 확인일 필요');
    else if(r.rights.basis==='licensed'&&!url(r.sourceUrl))err('허가 자료는 출처 URL 필요');
    const start=date(r.periodStart),end=date(r.periodEnd);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||end-start>6*DAY||r.periodEnd>=now)err('완료된 1~7일 집계 기간 필요');
    if(!Object.hasOwn(MODES,r.mode))err('게임 모드');
    if(!exact(r.filters,FILTER_KEYS)||!FILTER_KEYS.every(k=>optionalText(r.filters[k],160)))err('필터 형식: 미확인 값은 null');
    else{
      const slot=JSON.stringify([conditionKey(r),r.periodStart,r.periodEnd]);
      if(slots.has(slot))err('동일 출처·조건·아키타입·기간 중복');
      slots.add(slot);
    }
    if(!id(r.archetypeId)||!text(r.archetype,100))err('아키타입 ID/이름');
    if(!optionalText(r.patch,100)||!optionalText(r.tier,40))err('패치/티어 형식');
    if(!sample(r.sampleSize)||!rate(r.winRate)||!rate(r.playRate)||!cube(r.averageCubes))err('통계 범위/표본 형식');
    if(r.cards!==null&&(!Array.isArray(r.cards)||r.cards.length!==12||!r.cards.every(c=>text(c,100))||new Set(r.cards.map(c=>typeof c==='string'?c.normalize('NFKC').toLowerCase():c)).size!==12))err('덱은 서로 다른 카드 12장 또는 null');
    if(!optionalText(r.deckCode,2048)||!optionalText(r.observations,1000)||!optionalText(r.analysis,1000))err('덱 코드/관찰/분석 형식');
  });
  return errors;
}
export function compareRecord(current,all){
  if(!FILTER_KEYS.every(k=>text(current.filters[k],160)))return {reason:'집계 조건 미확인'};
  const old=all.find(r=>conditionKey(r)===conditionKey(current)&&date(current.periodStart)-date(r.periodStart)===7*DAY&&date(current.periodEnd)-date(r.periodEnd)===7*DAY);
  if(!old)return {reason:'동일 조건의 직전 주차 기록 없음'};
  const metrics=['winRate','averageCubes','playRate'];
  const delta=Object.fromEntries(metrics.map(k=>[k,current.sampleSize!==null&&old.sampleSize!==null&&current[k]!==null&&old[k]!==null?Number((current[k]-old[k]).toFixed(4)):null]));
  const cardKey=c=>c.normalize('NFKC').toLowerCase();
  const oldCards=new Set((old.cards??[]).map(cardKey)),newCards=new Set((current.cards??[]).map(cardKey));
  const deck=current.cards&&old.cards?{added:current.cards.filter(c=>!oldCards.has(cardKey(c))),removed:old.cards.filter(c=>!newCards.has(cardKey(c)))}:null;
  return {previous:old,delta,deck,patchChanged:current.patch!==null&&old.patch!==null&&current.patch!==old.patch};
}
export function sortRecords(records){
  return [...records].sort((a,b)=>b.periodEnd.localeCompare(a.periodEnd)||b.periodStart.localeCompare(a.periodStart)||a.sourceName.localeCompare(b.sourceName,'ko')||a.archetype.localeCompare(b.archetype,'ko'));
}
