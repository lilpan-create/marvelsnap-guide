import {EVAL_MODES,evalToday,evalKey,evaluationData,validateEvaluations,previousEvaluation,sortEvaluations,mergeEvaluations,splitEvaluationAttribution} from './meta-evaluations.js?v=137';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const form=$('eval-form'),status=$('eval-status');
let published=[],drafts=[],editing=null;
const formFields=['periodStart','periodEnd','mode','archetypeId','archetype','tier','rationale','core','tech','patch'];
const optional=new Set(['core','tech','patch']);
const control=k=>form.elements.namedItem(k);
function note(text){status.textContent=text;}
function button(text,handler){const b=el('button',text);b.type='button';b.addEventListener('click',handler);return b;}
function line(card,label,value,kind){if(value!==null){const p=el('p',undefined,'eval-field eval-'+kind);p.append(el('strong',label+' '),document.createTextNode(value));card.append(p);}}
function recordCard(r,records,draft){
 const card=el('article',undefined,'meta-record eval-record'),header=el('div',undefined,'eval-card-head');
 header.append(el('h3',r.archetype),el('span',r.tier,'eval-tier'));
 card.append(header,el('p',r.periodStart+' ~ '+r.periodEnd+' · '+EVAL_MODES[r.mode]+(r.patch?' · '+r.patch:''),'meta-muted eval-period'));
 const previous=previousEvaluation(r,records);
 if(previous)line(card,'직전 주차 티어:',previous.tier+' → '+r.tier,'previous');
 const display=draft?{rationale:r.rationale,attribution:false}:splitEvaluationAttribution(r.rationale);
 line(card,'평가 근거:',display.rationale,'rationale');line(card,'덱 코어:',r.core,'core');line(card,'테크 변화:',r.tech,'tech');
 if(display.attribution){const label=el('small',undefined,'eval-attribution'),icon=el('span','✦','eval-attribution-icon');icon.setAttribute('aria-hidden','true');label.append(icon,document.createTextNode('AI 작성 · 운영자 승인'));card.append(label);}
 if(draft){const actions=el('div',undefined,'meta-actions');actions.append(button('수정',()=>edit(r)),button('제거',()=>{drafts=drafts.filter(x=>evalKey(x)!==evalKey(r));if(editing===evalKey(r))clearForm();renderDrafts();note('초안에서 제거했습니다.');}));card.append(actions);}
 return card;
}
function renderPublished(){
 const query=$('eval-query').value.normalize('NFKC').toLowerCase().trim(),mode=$('eval-mode-filter').value;
 const visible=sortEvaluations(published).filter(r=>(!mode||r.mode===mode)&&(!query||r.archetype.normalize('NFKC').toLowerCase().includes(query)));
 $('eval-count').textContent=published.length?visible.length+'건 / 전체 '+published.length+'건':'등록된 주간 메타 평가가 없습니다.';
 $('eval-public').replaceChildren(...visible.map(r=>recordCard(r,published,false)));
}
function renderDrafts(){
 $('eval-draft-count').textContent='비공개 초안 '+drafts.length+'건';
 $('eval-drafts').replaceChildren(...sortEvaluations(drafts).map(r=>recordCard(r,drafts,true)));
 $('eval-download').disabled=!drafts.length;
}
function clearForm(){editing=null;form.reset();$('eval-save').textContent='초안 추가';$('eval-cancel').hidden=true;}
function edit(r){
 editing=evalKey(r);for(const key of formFields)control(key).value=r[key]??'';
 $('eval-save').textContent='초안 수정 저장';$('eval-cancel').hidden=false;form.scrollIntoView({block:'start'});control('archetype').focus({preventScroll:true});
}
form.addEventListener('submit',e=>{
 e.preventDefault();
 const r=Object.fromEntries(formFields.map(k=>{const v=control(k).value.trim();return [k,optional.has(k)&&!v?null:v];}));
 const existing=editing===null?drafts:drafts.filter(x=>evalKey(x)!==editing);
 const result=mergeEvaluations(existing,[r]);if(result.errors.length){note(result.errors.join(' / '));return;}
 drafts=result.records;clearForm();renderDrafts();note('비공개 초안에 저장했습니다. 파일로 내보내야 다시 사용할 수 있습니다.');
});
$('eval-cancel').addEventListener('click',()=>{clearForm();note('수정을 취소했습니다. 기존 초안은 유지합니다.');});
$('eval-file').addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{if(file.size>3000000)throw new Error('파일 최대 3MB');const data=JSON.parse(await file.text()),errors=validateEvaluations(data);if(errors.length)throw new Error(errors.slice(0,8).join(' / '));
 const merged=mergeEvaluations(drafts,data.records);if(merged.errors.length)throw new Error(merged.errors.slice(0,8).join(' / '));drafts=merged.records;renderDrafts();note('파일에서 '+data.records.length+'건을 추가했습니다.');}
 catch(err){note('파일 오류: '+err.message+' · 기존 초안 유지');}finally{e.target.value='';}
});
$('eval-download').addEventListener('click',()=>{
 const data=evaluationData(sortEvaluations(drafts));const errors=validateEvaluations(data);if(errors.length){note(errors.join(' / '));return;}
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
 const a=el('a');a.href=url;a.download='meta-evaluations-'+evalToday()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 note('초안 JSON 다운로드를 요청했습니다. 공개 등록은 별도 검토가 필요합니다.');
});
$('eval-query').addEventListener('input',renderPublished);$('eval-mode-filter').addEventListener('change',renderPublished);
for(const key of ['periodStart','periodEnd'])control(key).max=evalToday();
renderDrafts();
try{const res=await fetch('./data/meta-evaluations.json?v=137');if(!res.ok)throw new Error('HTTP '+res.status);const data=await res.json(),errors=validateEvaluations(data);if(errors.length)throw new Error(errors[0]);published=data.records;renderPublished();}
catch(e){$('eval-count').textContent='평가 기록을 불러오지 못했습니다: '+e.message;}
