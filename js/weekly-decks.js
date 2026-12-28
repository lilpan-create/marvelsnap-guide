// This archive stores only reviewed source references, not deck lists or stats.
const reportKeys=['id','date','season','sourceId','sourceName','author','mode','tierSystem','sourceUrl','decks'];
const deckKeys=['archetypeId','name','tier','url'];
const isShape=(x,keys)=>x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).length===keys.length && keys.every(k=>Object.hasOwn(x,k));
const label=x=>typeof x==='string' && x.trim()===x && x.length>0 && x.length<=180;
const id=x=>typeof x==='string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(x);
const validDate=x=>{
  if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
  const dt=new Date(x+'T00:00:00Z');
  return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,10)===x;
};
const safeUrl=x=>{
  if(typeof x!=='string'||x.length>2048||x.trim()!==x)return false;
  try{const u=new URL(x);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}
};
const series=r=>JSON.stringify([r.sourceId,r.sourceName,r.author,r.mode,r.tierSystem]);
export function validateWeekly(data){
  if(!isShape(data,['schemaVersion','reports'])||data.schemaVersion!==1||!Array.isArray(data.reports))return ['아카이브 형식 오류'];
  const errors=[],ids=new Set(),urls=new Set(),groups=new Set();
  for(const [i,r] of data.reports.entries()){
    const where='리포트 '+(i+1)+': ';
    if(!isShape(r,reportKeys)){errors.push(where+'필드 형식 오류');continue;}
    if(!id(r.id)||!validDate(r.date)||!label(r.season)||!id(r.sourceId)||!label(r.sourceName)||!label(r.author)||!['ranked','conquest','other'].includes(r.mode)||!id(r.tierSystem)||!safeUrl(r.sourceUrl))errors.push(where+'메타데이터 형식 오류');
    const key=JSON.stringify([r.date,r.sourceId,r.author,r.mode,r.tierSystem]);
    if(ids.has(r.id)||urls.has(r.sourceUrl)||groups.has(key))errors.push(where+'중복 리포트');
    ids.add(r.id);urls.add(r.sourceUrl);groups.add(key);
    if(!Array.isArray(r.decks)||r.decks.length===0){errors.push(where+'덱 목록 형식 오류');continue;}
    const deckIds=new Set(),deckUrls=new Set();
    for(const [j,d] of r.decks.entries()){
      if(!isShape(d,deckKeys)||!id(d.archetypeId)||!label(d.name)||![1,2,3].includes(d.tier)||!safeUrl(d.url)){errors.push(where+'덱 '+(j+1)+' 형식 오류');continue;}
      if(deckIds.has(d.archetypeId)||deckUrls.has(d.url))errors.push(where+'중복 덱');
      deckIds.add(d.archetypeId);deckUrls.add(d.url);
    }
  }
  return errors;
}
export function sortedReports(reports){
  return [...reports].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
function priorDate(date){
  const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-7);return d.toISOString().slice(0,10);
}
export function compareWeekly(report,reports){
  const previous=reports.find(r=>r.date===priorDate(report.date)&&series(r)===series(report))??null;
  if(!previous)return {previous:null,changes:new Map(),previousOnly:[]};
  const older=new Map(previous.decks.map(d=>[d.archetypeId,d]));
  const now=new Set(report.decks.map(d=>d.archetypeId));
  const changes=new Map(report.decks.map(d=>{
    const old=older.get(d.archetypeId);
    return [d.archetypeId,old?{type:old.tier===d.tier?'same':'changed',from:old.tier,to:d.tier}:{type:'current-only',to:d.tier}];
  }));
  return {previous,changes,previousOnly:previous.decks.filter(d=>!now.has(d.archetypeId))};
}
