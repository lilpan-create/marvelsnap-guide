import { guideTitleIcon, withTitleIcon } from './title-icons.js?v=dev';
import {validateMeta,compareRecord,sortRecords,MODES,RIGHTS,FILTER_KEYS} from './meta.js?v=dev';
import {readPreferences,STORAGE_KEY} from './preferences.js?v=dev';
import {revealSummaries} from './disclosures.js?v=dev';
revealSummaries();
const $=id=>document.getElementById(id);
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
const version=new URL(import.meta.url).search;
const state={published:[],active:[],preview:false,ready:false};
const labels={rank:'랭크 범위',collection:'컬렉션 범위',region:'지역',population:'집계 대상/방식',archetypeDefinition:'아키타입 분류 기준'};
const format=(v,suffix='')=>v===null?'미확인':v.toLocaleString('ko-KR',{maximumFractionDigits:4})+suffix;
const deltaFormat=(v,suffix)=>v===null?'비교 불가':(v>0?'+':'')+format(v,suffix);
const period=r=>r.periodStart+' ~ '+r.periodEnd;
const objLink=(label,url)=>{const a=node('a',label);a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a};
const para=(root,label,value)=>{if(value!==null)root.append(node('p',label+value));};
function metric(label,value,delta){
  const e=node('div',undefined,'meta-metric');e.append(node('span',label),node('strong',value));
  if(delta!==undefined)e.append(node('small','직전 주차 '+delta));return e;
}
function card(r){
  const e=node('article',undefined,'meta-record'),cmp=compareRecord(r,state.active);
  e.append(withTitleIcon(node('h3',r.archetype),'stats'),node('p',period(r)+' · '+MODES[r.mode]+' · '+r.sourceName,'meta-muted'));
  const grid=node('div',undefined,'meta-metrics');
  grid.append(metric('티어',r.tier??'미확인',cmp.previous?(cmp.previous.tier??'미확인')+' → '+(r.tier??'미확인'):undefined),
    metric('승률',format(r.winRate,'%'),cmp.previous?deltaFormat(cmp.delta.winRate,'%p'):undefined),
    metric('평균 큐브',format(r.averageCubes),cmp.previous?deltaFormat(cmp.delta.averageCubes,''):undefined),
    metric('사용률',format(r.playRate,'%'),cmp.previous?deltaFormat(cmp.delta.playRate,'%p'):undefined));
  e.append(grid,node('p','표본 '+(r.sampleSize===null?'미확인':format(r.sampleSize)+'경기')+' · '+(cmp.previous?'비교 기간: '+period(cmp.previous):cmp.reason),'meta-muted'));
  if(cmp.previous){
    e.append(node('p','직전 표본 '+(cmp.previous.sampleSize===null?'미확인':format(cmp.previous.sampleSize)+'경기')+(cmp.patchChanged?' · 패치 변경: '+cmp.previous.patch+' → '+r.patch:''),'meta-muted'));
    if(cmp.deck){e.append(node('p','추가: '+(cmp.deck.added.join(' · ')||'없음')),node('p','제외: '+(cmp.deck.removed.join(' · ')||'없음')));}
    else e.append(node('p','덱 비교: 한쪽 또는 양쪽 구성 미확인','meta-muted'));
  }
  para(e,'관찰: ',r.observations);para(e,'작성자 분석: ',r.analysis);
  const detail=node('details');detail.append(node('summary','집계 조건 · 덱 · 사용 근거'));
  for(const k of FILTER_KEYS)para(detail,labels[k]+': ',r.filters[k]??'미확인');
  para(detail,'패치: ',r.patch??'미확인');
  para(detail,'덱 구성: ',r.cards?r.cards.join(' · '):'미확인');
  para(detail,'덱 코드: ',r.deckCode??'미확인');
  para(detail,'자료 사용 근거: ',RIGHTS[r.rights.basis]+' · '+r.rights.evidence+' · 확인 '+r.rights.verifiedAt);
  if(r.sourceUrl)detail.append(objLink('자료 원문 ↗',r.sourceUrl));
  e.append(detail);return e;
}
function options(id,values,placeholder){const s=$(id);s.replaceChildren(new Option(placeholder,''));for(const [value,label] of values)s.append(new Option(label,value));}
function refreshFilters(){
  const a=sortRecords(state.active),periods=[...new Set(a.map(period))],sources=new Map(a.map(r=>[JSON.stringify([r.sourceId,r.sourceName]),r.sourceName]));
  options('meta-period',periods.map(x=>[x,x]),'전체 기간');
  options('meta-source',sources,'전체 출처');
  options('meta-mode',Object.entries(MODES),'전체 모드');
  $('meta-query').value='';$('meta-filters').hidden=!a.length;
}
function render(){
  const p=$('meta-period').value,s=$('meta-source').value,m=$('meta-mode').value,q=$('meta-query').value.normalize('NFKC').toLowerCase().trim();
  const a=sortRecords(state.active).filter(r=>(!p||period(r)===p)&&(!s||JSON.stringify([r.sourceId,r.sourceName])===s)&&(!m||r.mode===m)&&(!q||r.archetype.normalize('NFKC').toLowerCase().includes(q)));
  $('records-title').textContent=state.preview?'로컬 미리보기':'공개 통계 기록';$('record-origin').textContent=state.preview?'비공개 · 미저장':'공개 데이터';
  $('record-count').textContent=state.active.length?a.length+'건 / 전체 '+state.active.length+'건':state.preview?'미리보기 기록 없음':'등록된 공개 통계가 아직 없습니다. 사용 권한 및 원자료 확인 후 등록합니다.';
  $('meta-records').replaceChildren(...a.map(card));if(state.active.length&&!a.length)$('meta-records').append(node('p','검색 조건에 맞는 기록이 없습니다.','meta-muted'));
}
// Input tools are for the operator: they show at meta.html#operator only.
const operator=()=>location.hash==='#operator';
function showOperator(){document.documentElement.toggleAttribute('data-operator',operator());$('records-title').closest('section').hidden=!operator()&&!state.active.length;}
function setRecords(records,preview){state.active=records;state.preview=preview;refreshFilters();render();showOperator();}
function error(e){$('meta-error').textContent=e;$('meta-error').hidden=false;}
async function get(name){const r=await fetch('./data/'+name+'.json'+version);if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
async function init(){
  showOperator();addEventListener('hashchange',showOperator);
  document.documentElement.dataset.theme=readPreferences().state.theme;window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY)document.documentElement.dataset.theme=readPreferences().state.theme});
  for(const id of ['meta-period','meta-source','meta-mode','meta-query'])$(id).addEventListener(id==='meta-query'?'input':'change',render);
  $('preview-apply').addEventListener('click',()=>{
    try{const raw=$('meta-input').value;if(raw.length>3000000)throw new Error('입력 최대 3MB');const d=JSON.parse(raw),errs=validateMeta(d);if(errs.length)throw new Error(errs.slice(0,8).join(' / '));setRecords(d.records,true);$('preview-status').textContent='검증 완료: '+d.records.length+'개. 입력 근거의 진위는 별도 확인이 필요합니다.';}
    catch(e){$('preview-status').textContent='입력 오류: '+e.message+' (이전 기록 유지)';}
  });
  $('preview-reset').addEventListener('click',()=>{if(state.ready)setRecords(state.published,false);else{state.active=[];state.preview=false;$('record-count').textContent='공개 데이터 로드 실패';$('meta-records').replaceChildren();$('meta-filters').hidden=true;$('records-title').textContent='공개 통계 기록';$('record-origin').textContent='공개 데이터';}$('meta-input').value='';$('preview-status').textContent='미리보기를 종료했습니다.';});
  try{const d=await get('meta');const errs=validateMeta(d);if(errs.length)throw new Error(errs[0]);state.published=d.records;state.ready=true;if(!state.preview)setRecords(d.records,false);}catch(e){error('공개 기록 로드 또는 검증 실패: '+e.message);if(!state.preview)$('record-count').textContent='공개 데이터 로드 실패';}
  try{const d=await get('guides');for(const id of ['dc-659445','dc-644938','dc-663005','dc-665234']){const g=d.guides.find(x=>x.id===id);if(!g)throw new Error('기존 공략 참조 누락: '+id);const item=node('li');item.append(withTitleIcon(objLink(g.display?.title??g.title,g.url),guideTitleIcon(g)),node('small',g.display?.context??g.freshnessNote));$('meta-references').append(item);}}catch(e){error('기존 자료 로드 실패: '+e.message);}
}
init();
