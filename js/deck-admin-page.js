import {decodeDeck,encodeDeck,validateDeck,signature,baseToken,matches} from './deck-admin-model.js?v=dev';
import {createWorkflow} from './deck-workflow-page.js?v=dev';
import {parseArt} from './cards.js?v=dev';
const $=id=>document.getElementById(id),el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
if(window.top!==window.self)throw Error('운영자 화면은 독립 탭에서만 열 수 있습니다.');
let key='',base=null,cards=[],art=new Map(),records=[],id='',revision=0,baseOriginal=null,ids=[],busy=false,uncertain=false,ready=false,cleanForm='',account=null,workflowEnabled=false,serverNear=false;
const note=(id,value)=>{$(id).textContent=value;};
const authNote=(value,state='ready')=>{note('auth-status',value);$('auth-status').setAttribute('data-state',state);};
const koreaDay=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
async function timed(task){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{return await task(controller.signal);}catch(e){if(controller.signal.aborted)throw Error('서버 응답이 지연되었습니다. 잠시 후 다시 시도해 주세요.');throw e;}finally{clearTimeout(timer);}
}
const get=name=>timed(async signal=>{const r=await fetch('./data/'+name+'.json?v=dev',{signal});if(!r.ok)throw Error('기준 자료를 열 수 없습니다. 새로고침해 주세요.');return r.json();});
const option=(value,label)=>{const n=el('option',label);n.value=value;return n;};
const label=(name,field)=>{const l=el('label',name);l.append(field);return l;};
const cardName=id=>{const c=cards.find(c=>c.id===id);return c?.nameKo||c?.nameEn||id;};
const sourceOf=d=>base.sources.find(s=>s.id===d.source);
function api(query='',body,route='deck-admin'){
  return timed(async signal=>{
    let r;try{r=await fetch('/api/'+route+query,{signal,method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}catch{throw Error('서버 연결에 실패했습니다. 네트워크를 확인해 주세요.');}
    let data;try{data=await r.json();}catch{throw Error('서버 응답 형식이 올바르지 않습니다. (HTTP '+r.status+')');}
    if(!r.ok){const e=Error((typeof data?.error==='string'?data.error:'요청에 실패했습니다.')+' (HTTP '+r.status+')');e.status=r.status;e.code=data?.code;throw e;}return data;
  });
}
const stale=r=>{if(!r)return false;const original=base.decks.find(x=>x.id===r.id);return r.baseToken?(!original||r.baseToken!==baseToken(original,sourceOf(original))):!!original||base.decks.some(x=>signature(x.cards)===signature(r.deck.cards));};
const known=()=>[...base.decks.filter(d=>!records.some(r=>r.id===d.id)),...records.map(r=>({id:r.id,...r.deck}))];
function listExisting(){
  if(!base)return;const term=$('search').value.trim().toLowerCase(),chosen=$('existing').value;
  const all=known().filter(d=>(d.name+' '+d.archetype).toLowerCase().includes(term)).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  $('existing').replaceChildren(option('','덱을 선택하세요'),...all.map(d=>option(d.id,d.name+' · '+d.archetype+(records.find(r=>r.id===d.id)?.published===false?' (비공개)':'')+(stale(records.find(r=>r.id===d.id))?' (기준 충돌)':''))));
  $('existing').value=chosen;
}
function cardOptions(select,values,selected,keep=true){
  const old=selected??select.value;select.replaceChildren(option('','카드 선택'),...values.map(id=>option(id,cardName(id))));
  if(old&&!values.includes(old)&&keep)select.append(option(old,cardName(old)+' (다시 선택 필요)'));
  select.value=old;
}
function addPair(kind,init={}){
  const box=el('div');box.className='da-note';const fields=el('div');fields.className='da-fields';
  const a=el('select'),b=el('select'),why=el('textarea');a.className='da-a';b.className='da-b';why.className='da-reason';why.rows=2;why.maxLength=400;why.value=init.reason??'';
  const synergy=kind==='synergies';
  cardOptions(a,ids,synergy?init.a:init.out);
  cardOptions(b,synergy?ids:cards.map(c=>c.id).filter(x=>!ids.includes(x)),synergy?init.b:init.in);
  fields.append(label(synergy?'카드 1':'기존 카드',a),label(synergy?'카드 2':'대체 카드',b));box.append(fields,label('설명',why));
  const remove=el('button','삭제');remove.type='button';remove.addEventListener('click',()=>{box.remove();check();});box.append(remove);$(kind).append(box);check();
}
function selectedPairs(kind){return [...$(kind).children].map(n=>{const a=n.querySelector('.da-a').value,b=n.querySelector('.da-b').value,reason=n.querySelector('.da-reason').value;return kind==='synergies'?{a,b,reason}:{out:a,in:b,reason};});}
function input(){
  return {code:$('code').value,name:$('name').value,archetype:$('kind').value,summary:$('summary').value,synergies:selectedPairs('synergies'),replacements:selectedPairs('replacements'),steps:$('steps').value.split('\n').map(x=>x.trim()).filter(Boolean),caution:$('caution').value,source:{author:$('author').value,date:$('date').value,url:$('url').value},published:$('published').checked};
}
const changed=()=>ready&&JSON.stringify(input())!==cleanForm;
const queued=()=>workflowEnabled&&!id;
const ownAuthor=()=>records.find(r=>r.id===id)?.deck.source?.self===true?records.find(r=>r.id===id).deck.source.author:account?.nickname??'lilpan';
const mayDiscard=()=>!changed()||confirm('등록하지 않은 입력을 버리고 다른 덱을 열까요?');
window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue='';}});
function check(){
  let msg='',near=[];
  if(!ready||!key||busy||uncertain){$('save').disabled=true;return;}
  try{
    if(stale(records.find(r=>r.id===id)))throw Error('GitHub 기준 자료와 충돌하여 저장할 수 없습니다. 기준본 검토가 필요합니다.');
    near=ids.length===12?matches(ids,known(),id):[];const same=near.find(x=>x.same===12);
    if(same)throw Error('이미 등록된 덱입니다: '+same.name);
    const d=validateDeck(input(),cards,base.archetypes,{ownAuthor:ownAuthor()});
    if(baseOriginal&&signature(d.cards)!==signature(baseOriginal.cards))throw Error('GitHub 기준 덱의 카드 구성은 변경할 수 없습니다.');
    if((near.length||serverNear)&&!baseOriginal&&(!id||signature(d.cards)!==signature(records.find(r=>r.id===id)?.deck.cards??[]))&&!$('ack-near').checked)throw Error('11장 일치 덱을 확인해 주세요.');
  }catch(e){msg=e.message;}
  $('near').hidden=!near.length;$('near-label').hidden=(!near.length&&!serverNear)||!!baseOriginal;
  note('near',near.map(d=>d.same+'장 일치: '+d.name).join(' · '));note('validation',msg);
  $('near-actions').replaceChildren(...(!id&&account?.role!=='guest'?near.filter(n=>n.same===11).map(n=>{const b=el('button',n.name+' 대체 카드로 준비');b.type='button';b.addEventListener('click',()=>{const current=known().find(d=>d.id===n.id);if(!current||!confirm('현재 덱 입력 대신 기존 덱의 대체 카드로 준비할까요?'))return;const out=current.cards.find(c=>!ids.includes(c)),added=ids.find(c=>!current.cards.includes(c));editDeck(n.id);addPair('replacements',{out,in:added,reason:''});note('save-status','대체 카드와 설명을 확인한 뒤 저장하세요.');});return b;}):[]));
  $('save').disabled=!!msg;$('save').textContent=queued()?'승인 요청':$('published').checked?'검증 후 즉시 공개':'검증 후 비공개 저장';
}
function cardTiles(cardIds){return cardIds.map(id=>{
    const li=el('li'),pic=art.get(id);
    if(pic){const a=el('a');a.href=pic.page;a.target='_blank';a.rel='noopener noreferrer';const img=el('img');img.src=pic.file;img.alt=cardName(id);img.addEventListener('error',()=>{const p=el('div');p.className='da-card-placeholder';a.replaceWith(p);},{once:true});a.append(img);li.append(a);}else{const p=el('div');p.className='da-card-placeholder';li.append(p);}
    li.append(el('span',cardName(id)));return li;
  });}
function preview(){
  let error='';try{ids=decodeDeck($('code').value,cards);}catch(e){ids=[];error=e.message;}
  note('code-status',ids.length?'카드 12장 확인':$('code').value?error:'덱 코드를 붙여넣어 주세요.');
  $('cards-preview').replaceChildren(...cardTiles(ids));
  for(const kind of ['synergies','replacements'])for(const box of $(kind).children){cardOptions(box.querySelector('.da-a'),ids);cardOptions(box.querySelector('.da-b'),kind==='synergies'?ids:cards.map(c=>c.id).filter(x=>!ids.includes(x)));}
  $('add-synergy').disabled=!ids.length;$('add-replacement').disabled=!ids.length;check();
}
function editDeck(selected='',draft=null){
  id=selected;const r=records.find(x=>x.id===id);baseOriginal=base.decks.find(x=>x.id===id)??null;revision=r?.revision??0;
  const d=draft??r?.deck??(baseOriginal?{...baseOriginal,code:encodeDeck(baseOriginal.cards),source:sourceOf(baseOriginal),published:true}:null);
  const defaults={code:'',name:'',archetype:'',summary:'',steps:[],caution:'',source:{author:account?.nickname??'lilpan',date:koreaDay(),url:''},published:true};const value=d??defaults;
  uncertain=false;serverNear=false;ready=false;for(const k of ['code','name','summary','caution'])$(k).value=value[k]??'';
  $('kind').value=value.archetype??'';$('steps').value=(value.steps??[]).join('\n');$('author').value=value.source?.author??account?.nickname??'lilpan';$('date').value=value.source?.date??koreaDay();$('url').value=value.source?.url??'';$('published').checked=value.published!==false;
  for(const k of ['code','author','date','url'])$(k).readOnly=!!baseOriginal;$('published').disabled=!!baseOriginal||queued();
  $('check-submissions').hidden=!queued();$('published-label').hidden=queued();$('source-title').textContent=queued()?'출처 및 제출':'출처 및 공개';$('public-help').textContent=queued()?'승인 및 일괄 배포 전까지 공개되지 않습니다.':'공개 등록하면 덱 찾기와 카드 도감 추천 덱에 반영됩니다. GitHub 데이터나 사이트 버전은 수정하지 않습니다.';
  $('synergies').replaceChildren();$('replacements').replaceChildren();$('ack-near').checked=false;$('history-list').replaceChildren();$('history').hidden=!r||account?.role==='guest';
  note('edit-status',baseOriginal?'GitHub 기준 덱: 이름·설명·분류·덱별 정보를 추가할 수 있습니다. 구성·출처·공개 상태는 유지합니다.':r?'수정 버전 '+revision:'신규 덱');note('save-status','');
  preview();for(const x of value.synergies??[])addPair('synergies',x);for(const x of value.replacements??[])addPair('replacements',x);ready=true;cleanForm=JSON.stringify(input());check();
}
async function reload(){
  const data=await api();if(!Array.isArray(data?.records))throw Error('등록 목록 응답이 올바르지 않습니다.');records=data.records;listExisting();uncertain=false;
}
const workflowApi=(query='',body)=>api(query,body,'deck-workflow');
function applyWorkflow(next){account=next.account;if(Array.isArray(next.records)){records=next.records;listExisting();}}
const workflow=createWorkflow({api:workflowApi,cardName,cardTiles,isEditorBusy:()=>busy,canLeave:()=>!changed()||confirm('등록하지 않은 입력을 유지한 채 다른 화면으로 이동할까요?'),onData:applyWorkflow,onLock:message=>lockPage(true,message),openEditor:d=>{
  $('admin-library').hidden=account?.role==='guest';
  if(d)editDeck('',d);else if(!ready)editDeck();
}});
function setBusy(value){busy=value;for(const n of $('editor').querySelectorAll('button,input,textarea,select'))if(value)n.dataset.wasDisabled=String(n.disabled),n.disabled=true;else if(n.dataset.wasDisabled!==undefined){n.disabled=n.dataset.wasDisabled==='true';delete n.dataset.wasDisabled;}check();}
async function save(body){
  setBusy(true);
  try{
    if(queued()){
      const data=await workflowApi('',{action:'submit',deck:body.deck,ackNear:body.ackNear});
      if(!data?.submission||data.submission.status!=='pending')throw Error('제출 응답을 확인할 수 없습니다.');
      editDeck();note('save-status','승인 요청을 등록했습니다. 아직 공개되지 않습니다.');
      await workflow.submitted();return;
    }
    const data=await api('',body);records=[data.record,...records.filter(x=>x.id!==data.record.id)];listExisting();editDeck(data.record.id);note('save-status',data.record.published?'공개 등록 요청이 서버에 반영되었습니다.':'비공개로 저장했습니다.');}
  catch(e){
    // 409 or a lost response might be stale: retain text, do not auto-retry or claim failure was certainly not committed.
    if(e.status===409&&queued()&&e.message.includes('11장 일치')){serverNear=true;uncertain=false;}else if(!e.status||e.status>=500||e.status===409)uncertain=true;
    note('save-status',e.message+(uncertain?' 입력은 유지되었습니다. 등록 목록·이력을 확인한 후 다시 시도해 주세요.':' 데이터가 등록되지 않았습니다.'));
  }finally{setBusy(false);}
}
$('unlock').addEventListener('submit',async e=>{
  e.preventDefault();const form=$('unlock'),button=form.querySelector('button');
  if(busy||button.disabled)return;
  const entered=$('admin-key').value.trim();$('admin-key').blur();
  if(!entered){authNote('전용 열쇠를 입력해 주세요.','error');$('admin-key').setAttribute('aria-invalid','true');return;}
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(entered)){authNote('열쇠는 영문·숫자·하이픈(-)·밑줄(_) 32~128자입니다.','error');$('admin-key').setAttribute('aria-invalid','true');return;}
  busy=true;key=entered;$('admin-key').value='';button.disabled=true;button.textContent='확인 중…';$('admin-key').removeAttribute('aria-invalid');form.setAttribute('aria-busy','true');authNote('인증 확인 중입니다…','loading');
  try{
    let result;
    try{result=await workflowApi();}
    catch(e){if(e.code!=='WORKFLOW_DISABLED')throw e;await reload();}
    if(result){
      if(!['admin','reviewer','guest'].includes(result.account?.role)||!Array.isArray(result.submissions)||(result.account.role==='admin'&&(!Array.isArray(result.accounts)||!Array.isArray(result.batches))))throw Error('계정 목록 응답이 올바르지 않습니다.');
      workflowEnabled=true;applyWorkflow(result);ready=false;workflow.start(result);
      $('workspace-title').textContent=result.account.role==='admin'?'덱 등록 관리':result.account.role==='reviewer'?'덱 승인 관리':'내 덱 등록';
      authNote('인증 완료 · '+({admin:'관리자',reviewer:'검수자',guest:'게스트'}[account.role])+' · '+account.nickname,'success');
    }else{workflowEnabled=false;account=null;$('admin-library').hidden=false;editDeck();$('editor').hidden=false;authNote('인증 완료','success');}
    form.hidden=true;$('locked-actions').hidden=false;
  }catch(err){key='';records=[];ready=false;workflowEnabled=false;account=null;workflow.stop();form.hidden=false;$('locked-actions').hidden=true;$('editor').hidden=true;authNote(err.message||'인증에 실패했습니다.','error');if(err.status===401)$('admin-key').setAttribute('aria-invalid','true');}
  finally{busy=false;button.disabled=false;button.textContent='인증하기';form.removeAttribute('aria-busy');check();}
});
function lockPage(force=false,message='잠겼습니다.'){
 if(!force&&(busy||workflow.busy()||!mayDiscard()||!workflow.canLock()))return;
 key='';records=[];ready=false;workflowEnabled=false;account=null;workflow.stop();
 $('editor').hidden=true;$('locked-actions').hidden=true;$('unlock').hidden=false;$('history-list').replaceChildren();$('deck-form').reset();$('synergies').replaceChildren();$('replacements').replaceChildren();$('cards-preview').replaceChildren();$('admin-key').removeAttribute('aria-invalid');$('workspace-title').textContent='덱 등록';authNote(message,force?'error':'ready');
}
$('lock').addEventListener('click',()=>lockPage());
$('check-submissions').addEventListener('click',async()=>{if(!workflowEnabled||busy||workflow.busy())return;if(changed()&&!confirm('입력 중인 덱을 버리고 제출 상태를 확인할까요?'))return;ready=false;uncertain=false;await workflow.submitted('제출 상태를 확인했습니다.');});
$('admin-key').addEventListener('input',()=>{$('admin-key').removeAttribute('aria-invalid');});
$('search').addEventListener('input',listExisting);
$('export').addEventListener('click',()=>{if(!key||busy||account?.role==='guest'||account?.role==='reviewer')return;const link=el('a');link.href=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),records},null,2)],{type:'application/json'}));link.download='deck-admin-backup-'+koreaDay()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);});
$('edit').addEventListener('click',()=>{if(account?.role!=='guest'&&account?.role!=='reviewer'&&$('existing').value&&mayDiscard())editDeck($('existing').value);});
$('new').addEventListener('click',()=>{if(mayDiscard())editDeck();});
$('reload').addEventListener('click',async()=>{if(account?.role==='guest'||account?.role==='reviewer')return;setBusy(true);try{await reload();const latest=records.find(r=>r.id===id);
  // Never overwrite the draft on refresh. Explicit Open loads the newest version after conflict.
  uncertain=(latest?.revision??0)!==revision;note('save-status',uncertain?'최신 수정 버전이 있습니다. 입력을 따로 복사한 뒤 선택 덱 열기로 다시 여세요.':'목록을 갱신했습니다. 입력 내용은 유지됩니다.');
}catch(e){note('save-status',e.message);}finally{setBusy(false);}});
$('code').addEventListener('input',()=>{serverNear=false;$('ack-near').checked=false;preview();});
$('deck-form').addEventListener('input',check);
$('deck-form').addEventListener('change',check);
$('add-synergy').addEventListener('click',()=>{if($('synergies').children.length<12)addPair('synergies');});
$('add-replacement').addEventListener('click',()=>{if($('replacements').children.length<12)addPair('replacements');});
$('deck-form').addEventListener('submit',async e=>{e.preventDefault();check();if($('save').disabled)return;await save({action:'save',id,expectedRevision:revision,expectedBaseToken:baseOriginal?baseToken(baseOriginal,sourceOf(baseOriginal)):'',ackNear:$('ack-near').checked,deck:input()});});
$('load-history').addEventListener('click',async()=>{
  try{const data=await api('?history='+encodeURIComponent(id));$('history-list').replaceChildren(...data.history.map(r=>{
    const li=el('li','v'+r.revision+' · '+r.updatedAt+' · '+r.deck.name+' · '+(r.published?'공개':'비공개')+' · '+r.deck.summary);
    if(r.revision!==revision){const b=el('button','이 버전 복원');b.type='button';b.addEventListener('click',()=>{if(!busy&&!uncertain&&confirm('이 버전을 복원해 새 수정 이력으로 저장할까요?'))save({action:'restore',id,expectedRevision:revision,expectedBaseToken:baseOriginal?baseToken(baseOriginal,sourceOf(baseOriginal)):'',revision:r.revision,ackNear:false});});li.append(' ',b);}return li;
  }));}catch(e){note('save-status',e.message);}
});
try{
  const [catalog,lists,pics]=await Promise.all([get('cards'),get('deck-lists'),get('card-art').catch(()=>null)]);
  if(!Array.isArray(catalog?.cards)||!Array.isArray(lists?.decks)||!Array.isArray(lists?.sources)||!Array.isArray(lists?.archetypes))throw Error('기준 자료의 형식이 올바르지 않습니다. 새로고침해 주세요.');
  cards=catalog.cards;base=lists;art=parseArt(pics,cards);$('kind').replaceChildren(option('','선택'),...base.archetypes.map(x=>option(x,x)));$('unlock').querySelector('button').disabled=false;authNote('전용 열쇠를 입력해 주세요.');
}catch(e){$('unlock').querySelector('button').disabled=true;authNote(e.message||'기준 자료를 열 수 없습니다. 새로고침해 주세요.','error');}
