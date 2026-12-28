import { withTitleIcon } from './title-icons.js?v=219';
import {EVAL_MODES,evalToday,evalKey,validateEvaluations,previousEvaluation,sortEvaluations,mergeDraftBackup,serializeDraftBackup,importDraftBackup,DRAFT_BACKUP_MAX_BYTES,splitEvaluationAttribution,draftNavigationTarget} from './meta-evaluations.js?v=219';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const form=$('eval-form'),status=$('eval-status');
let published=[],drafts=[],editing=null;
const formFields=['periodStart','periodEnd','mode','archetypeId','archetype','tier','rationale','core','tech','patch'];
const optional=new Set(['core','tech','patch']);
const control=k=>form.elements.namedItem(k);
function note(text){status.textContent=text;}
const backupStatus=$('eval-backup-status'),importText=$('eval-import-text'),backupText=$('eval-backup-text');
const backupNote=text=>{backupStatus.textContent=text;};
const formSnapshot=()=>JSON.stringify(formFields.map(k=>control(k).value));
let cleanForm=formSnapshot(),guarded=false,leavingExplicitly=false;
const formDirty=()=>formSnapshot()!==cleanForm;
const discardForm=()=>!formDirty()||window.confirm('저장하지 않은 입력을 버리시겠습니까?');
const warnOnLeave=e=>{if(leavingExplicitly)return;e.preventDefault();e.returnValue='';};
const hasDraftWork=()=>Boolean(drafts.length||formDirty()||importText.value.trim());
function updateGuard(){
 const needed=hasDraftWork()&&!leavingExplicitly;
 if(needed&&!guarded)window.addEventListener('beforeunload',warnOnLeave);
 else if(!needed&&guarded)window.removeEventListener('beforeunload',warnOnLeave);
 guarded=needed;
}
function invalidateBackup(){
 backupText.value='';$('eval-backup-panel').hidden=true;backupNote('');
}
function commitDrafts(records){
 drafts=records;invalidateBackup();renderDrafts();updateGuard();
}
function backupWarning(){return formDirty()?' · 저장하지 않은 양식 입력은 제외됩니다.':'';}
function addBackup(raw){
 const result=importDraftBackup(drafts,raw);
 if(result.errors.length){backupNote('가져오기 실패: '+result.errors.slice(0,8).join(' / ')+' · 기존 초안 유지');return false;}
 if(result.added)commitDrafts(result.records);
 backupNote('기록 '+result.added+'건 추가 · 전체 '+drafts.length+'건'+backupWarning());return true;
}
function button(text,handler){const b=el('button',text);b.type='button';b.addEventListener('click',handler);return b;}
function line(card,label,value,kind){if(value!==null){const p=el('p',undefined,'eval-field eval-'+kind);p.append(el('strong',label+' '),document.createTextNode(value));card.append(p);}}
function recordCard(r,records,draft){
 const card=el('article',undefined,'meta-record eval-record'),header=el('div',undefined,'eval-card-head');
 header.append(withTitleIcon(el('h3',r.archetype),'stats'),el('span',r.tier,'eval-tier'));
 card.append(header,el('p',r.periodStart+' ~ '+r.periodEnd+' · '+EVAL_MODES[r.mode]+(r.patch?' · '+r.patch:''),'meta-muted eval-period'));
 const previous=previousEvaluation(r,records);
 if(previous)line(card,'직전 주차 티어:',previous.tier+' → '+r.tier,'previous');
 const display=draft?{rationale:r.rationale,attribution:false}:splitEvaluationAttribution(r.rationale);
 line(card,'평가 근거:',display.rationale,'rationale');line(card,'덱 코어:',r.core,'core');line(card,'테크 변화:',r.tech,'tech');
 if(display.attribution){const label=el('small',undefined,'eval-attribution'),icon=el('span','✦','eval-attribution-icon');icon.setAttribute('aria-hidden','true');label.append(icon,document.createTextNode('AI 작성 · 운영자 승인'));card.append(label);}
 if(draft){const actions=el('div',undefined,'meta-actions');actions.append(button('수정',()=>edit(r)),button('제거',()=>{if(!window.confirm('이 초안을 제거하시겠습니까?'+(editing===evalKey(r)&&formDirty()?' 저장하지 않은 수정 내용도 사라집니다.':'')))return;if(editing===evalKey(r))clearForm();commitDrafts(drafts.filter(x=>evalKey(x)!==evalKey(r)));note('초안에서 제거했습니다.');}));card.append(actions);}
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
 $('eval-download').disabled=$('eval-show-backup').disabled=!drafts.length;
}
function clearForm(){editing=null;form.reset();cleanForm=formSnapshot();$('eval-save').textContent='초안 추가';$('eval-cancel').hidden=true;updateGuard();}
function edit(r){
 if(editing===evalKey(r))return;
 if(!discardForm())return;
 editing=evalKey(r);for(const key of formFields)control(key).value=r[key]??'';cleanForm=formSnapshot();updateGuard();
 $('eval-save').textContent='초안 수정 저장';$('eval-cancel').hidden=false;form.scrollIntoView({block:'start'});control('archetype').focus({preventScroll:true});
}
form.addEventListener('submit',e=>{
 e.preventDefault();
 const r=Object.fromEntries(formFields.map(k=>{const v=control(k).value.trim();return [k,optional.has(k)&&!v?null:v];}));
 const existing=editing===null?drafts:drafts.filter(x=>evalKey(x)!==editing);
 const result=mergeDraftBackup(existing,[r]);if(result.errors.length){note(result.errors.join(' / '));return;}
 clearForm();commitDrafts(result.records);note('비공개 초안에 저장했습니다. JSON으로 백업하면 다시 사용할 수 있습니다.');
});
$('eval-cancel').addEventListener('click',()=>{if(!discardForm())return;clearForm();note('수정을 취소했습니다. 기존 초안은 유지합니다.');});
form.addEventListener('input',updateGuard);form.addEventListener('change',updateGuard);
importText.addEventListener('input',updateGuard);
$('eval-import-apply').addEventListener('click',()=>{
 if(addBackup(importText.value)){importText.value='';updateGuard();}
});
$('eval-file').addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;
 e.target.disabled=true;
 try{if(file.size>DRAFT_BACKUP_MAX_BYTES)throw new Error('파일 최대 3MB');addBackup(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));}
 catch(err){backupNote('파일 오류: '+err.message+' · 기존 초안 유지');}
 finally{e.target.value='';e.target.disabled=false;}
});
function downloadDrafts(){
 const backup=serializeDraftBackup(drafts);if(backup.errors.length){backupNote(backup.errors.join(' / '));return false;}
 const url=URL.createObjectURL(new Blob([backup.text],{type:'application/json'}));
 const a=el('a');a.href=url;a.download='meta-evaluations-'+evalToday()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 backupNote('JSON 다운로드를 요청했습니다. 저장된 파일을 확인하세요.'+backupWarning());return true;
}
$('eval-download').addEventListener('click',downloadDrafts);
const leaveDialog=$('eval-leave-dialog'),leaveStatus=$('eval-leave-status');
let leaveTarget=null,leaveTrigger=null;
function leaveWarning(){
 const pending=[];
 if(drafts.length)pending.push('저장된 초안 '+drafts.length+'건');
 if(formDirty())pending.push('미저장 양식 입력');
 if(importText.value.trim())pending.push('가져오지 않은 JSON');
 return pending.join(' · ')+'이 이 탭을 벗어나면 사라질 수 있습니다.';
}
function navigateFromDrafts(url){
 leavingExplicitly=true;updateGuard();
 // Restore protection if navigation is interrupted or this page returns from history.
 setTimeout(()=>{leavingExplicitly=false;updateGuard();},1500);
 try{window.location.assign(url);}
 catch{leavingExplicitly=false;updateGuard();leaveStatus.textContent='이동에 실패했습니다. 초안은 유지됩니다.';}
}
window.addEventListener('pageshow',()=>{leavingExplicitly=false;updateGuard();});
document.addEventListener('click',e=>{
 if(e.defaultPrevented||!hasDraftWork()||leavingExplicitly)return;
 const link=e.target.closest?.('a[href]');if(!link)return;
 const url=draftNavigationTarget({href:link.getAttribute('href'),target:link.getAttribute('target')||'',download:link.hasAttribute('download'),button:e.button,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,altKey:e.altKey},window.location.href);
 if(!url)return;
 e.preventDefault();
 if(leaveDialog.open)return;
 if(typeof leaveDialog.showModal!=='function'){
  if(window.confirm(leaveWarning()+' 백업하지 않고 이동하시겠습니까?'))navigateFromDrafts(url);
  return;
 }
 leaveTarget=url;leaveTrigger=link;
 $('eval-leave-description').textContent=leaveWarning();
 $('eval-leave-backup').disabled=!drafts.length;
 leaveStatus.textContent='';
 leaveDialog.showModal();
 $('eval-leave-stay').focus();
});
$('eval-leave-stay').addEventListener('click',()=>leaveDialog.close());
leaveDialog.addEventListener('close',()=>{
 if(!leavingExplicitly&&leaveTrigger?.isConnected)leaveTrigger.focus({preventScroll:true});
 leaveTarget=null;leaveTrigger=null;
});
$('eval-leave-backup').addEventListener('click',()=>{
 try{leaveStatus.textContent=downloadDrafts()?'다운로드를 요청했습니다. 저장된 파일을 확인한 뒤 이동하세요.':'백업 실패: '+backupStatus.textContent;}
 catch{leaveStatus.textContent='다운로드에 실패했습니다. 계속 작성하거나 복사용 JSON을 이용하세요.';}
});
$('eval-leave-confirm').addEventListener('click',()=>{
 if(leaveTarget)navigateFromDrafts(leaveTarget);
});
$('eval-show-backup').addEventListener('click',()=>{
 const backup=serializeDraftBackup(drafts);if(backup.errors.length){backupNote(backup.errors.join(' / '));return;}
 backupText.value=backup.text;$('eval-backup-panel').hidden=false;backupText.focus();backupText.select();
 backupNote('전체 초안 JSON을 선택했습니다.'+backupWarning());
});
$('eval-copy-backup').addEventListener('click',async()=>{
 const text=backupText.value;if(!text)return;
 // A pending clipboard request is not proof of a current backup.
 try{await navigator.clipboard.writeText(text);if(backupText.value===text)backupNote('JSON을 복사했습니다. 안전한 파일이나 메모에 보관하세요.'+backupWarning());}
 catch{if(backupText.value===text){backupText.focus();backupText.select();backupNote('자동 복사에 실패했습니다. 선택한 JSON을 직접 복사하세요.'+backupWarning());}}
});
$('eval-query').addEventListener('input',renderPublished);$('eval-mode-filter').addEventListener('change',renderPublished);
for(const key of ['periodStart','periodEnd'])control(key).max=evalToday();
renderDrafts();updateGuard();
try{const res=await fetch('./data/meta-evaluations.json?v=137');if(!res.ok)throw new Error('HTTP '+res.status);const data=await res.json(),errors=validateEvaluations(data);if(errors.length)throw new Error(errors[0]);published=data.records;renderPublished();}
catch(e){$('eval-count').textContent='평가 기록을 불러오지 못했습니다: '+e.message;}
