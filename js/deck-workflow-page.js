const $=id=>document.getElementById(id);
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
const cls=(tag,name,text='')=>{const n=el(tag,text);n.className=name;return n;};
const STATUS={pending:'승인 대기',approved:'배포 대기',rejected:'반려',published:'배포 완료'};
const roleName={admin:'관리자',reviewer:'승인자',guest:'게스트'};
const koTime=value=>value?new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(value)):'';
function button(text,fn,primary=false){const b=el('button',text);b.type='button';if(primary)b.className='da-primary';b.addEventListener('click',fn);return b;}
function field(label,value='',type='text',max=500){const l=el('label',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;else i.rows=2;i.value=value;i.maxLength=max;l.append(i);return [l,i];}
const row=(...nodes)=>{const r=cls('div','da-workflow-actions');r.append(...nodes);return r;};
const item=()=>cls('article','da-workflow-item');
function statusBadge(status){const b=cls('span','da-state',STATUS[status]??status);b.setAttribute('data-status',status);return b;}
function keyRow(value,copy){const wrap=cls('div','da-workflow-key'),i=el('input');i.type='text';i.value=value;i.readOnly=true;i.autocomplete='off';i.spellcheck=false;i.setAttribute('aria-label','전용 열쇠');wrap.append(i,button('복사',()=>copy(value)));return wrap;}
const random=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
export function createWorkflow({api,openEditor,cardName,cardTiles,canLeave,onData,onLock,isEditorBusy=()=>false}){
 let data=null,mode='',filter='pending',busy=false,selected=new Set(),draftKey='',generation=0,localChange=false;
 const setStatus=(message,state='ready')=>{const n=$('workflow-status');n.hidden=!message;n.textContent=message;n.setAttribute('data-state',state);};
 const tabs=()=>data?.account.role==='admin'? [['editor','덱 관리'],['review','승인 관리'],['publish','일괄 배포'],['accounts','계정·키'],['history','처리 기록']]:data?.account.role==='reviewer'?[['review','승인 관리'],['publish','일괄 배포'],['keys','게스트 키'],['history','내 기록']]:[['editor','신규 덱'],['mine','내 덱 목록']];
 const clearSecrets=()=>{draftKey='';localChange=false;$('workflow-content').replaceChildren();};
 async function refresh(message='목록을 갱신했습니다.'){
  if(busy)return;const gen=generation;busy=true;setStatus('목록을 확인 중입니다.','loading');
  try{const next=await api();if(gen!==generation)return;data=next;selected.clear();onData(next);render();setStatus(message,'success');}
  catch(e){if(gen!==generation)return;setStatus(e.message,'error');if(e.status===401){onLock(e.message);}}
  finally{if(gen===generation)busy=false;}
 }
 async function mutate(body,onSuccess,message){
  if(busy)return;
  const gen=generation;busy=true;setStatus('처리 중입니다.','loading');
  try{const response=await api('',body);if(gen!==generation)return;const next=await api();if(gen!==generation)return;data=next;selected.clear();onData(data);render();onSuccess?.(response);setStatus(message,'success');}
  catch(e){if(gen!==generation)return;setStatus(e.message+' 목록을 갱신하여 처리 상태를 확인해 주세요.','error');if(e.status===401&&body.action!=='reveal_key'&&body.action!=='rotate_key')onLock(e.message);}
  finally{if(gen===generation)busy=false;}
 }
 async function copy(value){try{await navigator.clipboard.writeText(value);setStatus('복사했습니다.','success');}catch{setStatus('복사할 수 없습니다. 열쇠 입력칸에서 직접 복사해 주세요.','error');}}
 function switchTo(next,force=false){
  if(busy||!data||(!force&&isEditorBusy()))return;if(!force&&mode==='editor'&&next!=='editor'&&!canLeave())return;
  if(!force&&['accounts','keys'].includes(mode)&&localChange&&!confirm('저장하지 않은 계정 입력을 버릴까요?'))return;
  clearSecrets();mode=next;filter=next==='mine'?'all':'pending';selected.clear();setStatus('');render();
 }
 function render(){
  if(!data)return;const nav=$('workflow-tabs');nav.hidden=false;nav.replaceChildren(...tabs().map(([k,t])=>{const b=button(t,()=>switchTo(k));b.setAttribute('aria-pressed',String(k===mode));return b;}));
  $('editor').hidden=mode!=='editor';$('workflow-panel').hidden=mode==='editor';if(mode==='editor'){openEditor();return;}
  const content=$('workflow-content');content.replaceChildren();draftKey='';localChange=false;
  $('workflow-title').textContent=mode==='review'?'덱 승인 관리':mode==='publish'?'일괄 배포':mode==='accounts'?'계정·키 관리':mode==='keys'?'게스트 키 발급':mode==='history'?(data.account.role==='admin'?'처리 기록':'내 발급·처리 기록'):'내 덱 목록';
  if(mode==='accounts')renderAccounts(content);else if(mode==='keys')renderGuestKeys(content);else if(mode==='history')renderHistory(content);else if(mode==='publish')renderPublish(content);else renderList(content);
 }
 function renderList(root){
  const options=mode==='mine'?['all','pending','approved','published','rejected']:['pending','approved','published','rejected'];
  const nav=cls('div','da-workflow-filter');
  for(const k of options){const b=button((STATUS[k]??'전체')+' '+data.submissions.filter(s=>k==='all'||s.status===k).length,()=>{filter=k;render();},filter===k);nav.append(b);}root.append(nav);
  const list=cls('div','da-workflow-list'),rows=data.submissions.filter(s=>filter==='all'||s.status===filter);
  if(!rows.length)list.append(el('p','해당 상태의 덱이 없습니다.'));
  for(const s of rows){
   const box=item(),top=cls('div','da-between');top.append(el('h3',s.deck.name),statusBadge(s.status));box.append(top,cls('p','da-help',s.ownerName+' · '+koTime(s.createdAt)));
   if(s.reviewedAt)box.append(cls('p','da-help','승인 처리: '+s.reviewerName+' · '+koTime(s.reviewedAt)));
   if(s.reason)box.append(el('p','반려 사유: '+s.reason));
   if(s.publishedAt)box.append(cls('p','da-help','배포: '+koTime(s.publishedAt)));
   const detail=cls('details','da-workflow-detail');detail.append(el('summary','덱 상세 정보'));
   const tiles=cls('ul','da-cards');tiles.append(...cardTiles(s.deck.cards));detail.append(tiles,el('p','아키타입: '+s.deck.archetype),el('p',s.deck.summary||'덱 설명 없음'));
   if(s.deck.synergies?.length)detail.append(el('h3','핵심 시너지'),...s.deck.synergies.map(x=>el('p',cardName(x.a)+' + '+cardName(x.b)+' · '+x.reason)));
   if(s.deck.replacements?.length)detail.append(el('h3','대체 카드'),...s.deck.replacements.map(x=>el('p',cardName(x.out)+' → '+cardName(x.in)+' · '+x.reason)));
   if(s.deck.steps?.length)detail.append(el('h3','운영법'),...s.deck.steps.map((x,i)=>el('p',(i+1)+'. '+x)));
   if(s.deck.caution)detail.append(el('p','주의: '+s.deck.caution));
   detail.append(el('p','작성자: '+s.deck.source.author+' · '+s.deck.source.date));
   if(s.deck.source.url){try{const url=new URL(s.deck.source.url);if(url.protocol==='https:'){const a=el('a','원문 보기');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';detail.append(a);}}catch{}}
   box.append(detail);
   if(mode==='review'&&s.status==='pending'){
    box.append(cls('p','da-help','제출 단계에서 카드 12장·ID·필수 항목·중복을 서버 검증했습니다. 승인 시 다시 검증합니다.'));
    const [l,reason]=field('반려 사유','','textarea',500);box.append(l,row(button('반려',()=>{if(!reason.value.trim()){setStatus('반려 사유를 입력해 주세요.','error');return;}if(confirm('이 덱을 반려할까요?'))mutate({action:'reject',id:s.id,revision:s.revision,reason:reason.value},null,'덱을 반려했습니다.');}),button('승인',()=>{if(confirm('승인하고 배포 대기에 넣을까요?'))mutate({action:'approve',id:s.id,revision:s.revision},null,'승인했습니다. 아직 공개되지 않습니다.');},true)));
   }
   if(mode==='mine'&&s.status==='rejected')box.append(button('다시 제출 준비',()=>{switchTo('editor',true);openEditor(s.deck);}));
   list.append(box);
  }root.append(list);
 }
 function renderPublish(root){
  const approved=data.submissions.filter(s=>s.status==='approved');
  root.append(cls('p','da-help','승인된 덱만 선택하여 한 번에 공개합니다. 한 번에 최대 50개입니다. 실패하면 전체 반영을 취소합니다.'));
  const count=el('p'),selectAll=button('전체 선택 (최대 50개)',()=>{selected=new Set(approved.slice(0,50).map(s=>s.id));renderPublishInto();});
  function renderPublishInto(){root.replaceChildren();renderPublish(root);}
  const clear=button('선택 해제',()=>{selected.clear();renderPublishInto();});
  root.append(row(selectAll,clear),count);
  for(const s of approved){const box=item(),label=cls('label','da-check'),check=el('input');check.type='checkbox';check.checked=selected.has(s.id);check.addEventListener('change',()=>{if(check.checked&&selected.size===50){check.checked=false;setStatus('한 번에 최대 50개입니다.','error');return;}check.checked?selected.add(s.id):selected.delete(s.id);update();});label.append(check,el('span',s.deck.name+' · '+s.ownerName));box.append(label,cls('p','da-help',s.reviewedAt?'승인: '+koTime(s.reviewedAt):'승인 완료'));root.append(box);}
  if(!approved.length)root.append(el('p','배포 대기 중인 덱이 없습니다.'));
  const publish=button('선택한 덱 일괄 배포',()=>{const items=approved.filter(s=>selected.has(s.id)).map(({id,revision})=>({id,revision}));if(items.length&&confirm(items.length+'개 덱을 공개 사이트에 일괄 배포할까요?'))mutate({action:'publish',items},null,items.length+'개 덱을 공개했습니다.');},true);
  root.append(publish);function update(){count.textContent=selected.size+'개 선택 / '+approved.length+'개 배포 대기';publish.disabled=selected.size===0;}update();
  root.append(el('h3',data.account.role==='reviewer'?'내 배포 이력 (최근 100건)':'배포 이력 (최근 100건)'));if(!data.batches?.length)root.append(cls('p','da-help','배포 이력이 없습니다.'));
  else for(const b of data.batches)root.append(cls('p','da-help',koTime(b.createdAt)+' · '+b.count+'개'));
 }
 function showIssued(root,key){
  const notice=item();notice.append(el('h3','발급된 게스트 키'),cls('p','da-help','이 화면을 벗어나면 다시 확인할 수 없습니다. 게스트에게 전달할 키를 복사해 주세요.'),keyRow(key,copy),button('숨기기',()=>{notice.replaceChildren();notice.remove();}));root.prepend(notice);
 }
 function renderGuestKeys(root){
  const form=item(),[nl,nick]=field('게스트 닉네임','','text',60);
  form.append(cls('p','da-help','닉네임으로 게스트 전용 키를 생성하고 등록합니다. 다른 승인자와 관리자 계정은 만들 수 없습니다.'),nl);
  nick.addEventListener('input',()=>{localChange=true;});
  form.append(button('게스트 키 생성·등록',async()=>{
   if(busy)return;
   if(!nick.value.trim()){setStatus('닉네임을 입력해 주세요.','error');return;}
   if(!confirm(nick.value.trim()+' 게스트 키를 발급할까요?'))return;
   const gen=generation;busy=true;setStatus('키 발급 중입니다.','loading');
   let response;
   try{
    response=await api('',{action:'create_account',role:'guest',nickname:nick.value});
    if(gen!==generation)return;
    if(!/^[a-f0-9]{64}$/.test(response.key??''))throw Error('발급 응답을 확인할 수 없습니다.');
    // Display the one-time key before refreshing; a lost snapshot must not lose a successful issuance.
    nick.value='';localChange=false;render();showIssued(root,response.key);
    setStatus('게스트 키를 발급했습니다.','success');
    try{const next=await api();if(gen!==generation)return;data=next;onData(next);}
    catch(e){if(gen===generation){if(e.status===401)onLock(e.message);else setStatus('키를 발급했습니다. 복사한 뒤 목록을 갱신해 주세요.','error');}}
   }catch(e){if(gen===generation){setStatus(e.message+' 목록을 갱신해 처리 상태를 확인해 주세요.','error');if(e.status===401)onLock(e.message);}}
   finally{if(gen===generation)busy=false;}
  },true));root.append(form);
 }
 function renderHistory(root){
  const labels={create_account:'키 발급',approve:'승인',reject:'반려',publish:'일괄 배포'};
  const rows=data.history??[];
  root.append(cls('p','da-help',data.account.role==='admin'?'전체 발급·승인·반려·배포 기록':'본인이 발급하거나 처리한 기록만 표시합니다.'));
  if(!rows.length)root.append(el('p','처리 기록이 없습니다.'));
  for(const h of rows){
   const box=item(),title=labels[h.action]??h.action;
   box.append(el('h3',title+' · '+(h.action==='publish'?h.count+'개 덱':h.targetName??'')),cls('p','da-help',h.actorName+' · '+koTime(h.occurredAt)));
   if(h.action==='create_account')box.append(cls('p','da-help',roleName[h.targetRole]??''));
   if(h.reason)box.append(el('p','반려 사유: '+h.reason));root.append(box);
  }
 }
 function renderAccounts(root){
  const form=item();form.append(el('h3','사용자 키 발급'));
  const role=el('select');for(const [v,n] of [['guest','게스트'],['reviewer','승인자']]){const o=el('option',n);o.value=v;role.append(o);}const rl=el('label','계정 권한');rl.append(role);
  const [nl,nick]=field('닉네임','','text',60),[ml,memo]=field('관리자 메모 (비공개)','','textarea',500);
  for(const n of [role,nick,memo])n.addEventListener('input',()=>{localChange=true;});
  const generated=el('div'),generate=button('키 생성',()=>{if(busy)return;draftKey=random();localChange=true;generated.replaceChildren(keyRow(draftKey,copy));register.disabled=false;});
  const register=button('키 등록',()=>{if(!nick.value.trim()||!draftKey){setStatus('닉네임과 키를 입력해 주세요.','error');return;}const raw=draftKey;mutate({action:'create_account',role:role.value,nickname:nick.value,note:memo.value,key:raw},()=>{const notice=item();notice.append(el('h3','등록된 키'),keyRow(raw,copy),button('숨기기',()=>notice.remove()));root.prepend(notice);},'계정을 등록했습니다.');},true);register.disabled=true;
  form.append(rl,nl,ml,generate,generated,register);root.append(form,el('h3','발급된 계정 '+data.accounts.length+'명'));
  for(const a of data.accounts){
   const box=item(),top=cls('div','da-between');top.append(el('h3',a.nickname),el('span',a.active?'활성':'폐기됨'));box.append(top,cls('p','da-help',roleName[a.role]+' · 발급 '+koTime(a.createdAt)));
   const secret=el('div'),[l,m]=field('관리자 메모 (비공개)',a.note,'textarea',500);m.addEventListener('input',()=>{localChange=true;});box.append(secret,l);
   function reauth(action,cb){const [lab,key]=field('관리자 열쇠 재입력','','password',128);key.autocomplete='off';const go=button('확인',()=>{const entered=key.value.trim();key.value='';if(!entered){setStatus('관리자 열쇠를 입력해 주세요.','error');return;}
    if(action==='reveal_key'){if(busy)return;const gen=generation;busy=true;api('',{action,id:a.id,revision:a.revision,adminKey:entered}).then(r=>{if(gen!==generation)return;secret.replaceChildren(keyRow(r.key,copy),button('키 숨기기',()=>secret.replaceChildren(view)));setStatus('키 조회 기록을 남겼습니다.','success');}).catch(e=>{if(gen===generation)setStatus(e.message,'error');}).finally(()=>{if(gen===generation)busy=false;});}
    else mutate({action,id:a.id,revision:a.revision,adminKey:entered},cb,'새 키를 발급했습니다. 이전 키는 폐기되었습니다.');
   },true);secret.replaceChildren(lab,row(go,button('취소',()=>secret.replaceChildren(...(a.active?[view]:[])))));}
   const view=button('사용자 키 보기',()=>reauth('reveal_key'));if(a.active)secret.append(view);
   const rotate=button('재발급',()=>{if(confirm('기존 키를 폐기하고 새 키를 발급할까요?'))reauth('rotate_key',r=>{const n=item();n.append(el('h3','재발급된 키'),keyRow(r.key,copy),button('숨기기',()=>n.remove()));root.prepend(n);});});
   box.append(row(button('메모 저장',()=>mutate({action:'save_note',id:a.id,revision:a.revision,note:m.value},null,'메모를 저장했습니다.')),rotate,...(a.active?[button('키 폐기',()=>{if(confirm('이 키를 폐기할까요?'))mutate({action:'revoke_key',id:a.id,revision:a.revision},null,'계정 키를 폐기했습니다.');})]:[])));
   root.append(box);
  }
 }
 $('workflow-refresh').addEventListener('click',()=>{if(!localChange||confirm('저장하지 않은 입력을 버리고 목록을 갱신할까요?'))refresh();});
 return {
  start(next){generation++;data=next;busy=false;mode='';switchTo(next.account.role==='reviewer'?'review':'editor',true);},
  stop(){generation++;data=null;busy=false;mode='';selected.clear();clearSecrets();$('workflow-tabs').hidden=true;$('workflow-panel').hidden=true;setStatus('');},
  async submitted(message='승인 요청을 등록했습니다. 아직 공개되지 않습니다.'){const gen=generation;try{const next=await api();if(gen!==generation)return;data=next;onData(next);switchTo(data.account.role==='guest'?'mine':'review',true);setStatus(message,'success');}catch(e){if(gen===generation){setStatus(e.message,'error');if(e.status===401)onLock(e.message);}}},
  busy:()=>busy,
  canLock:()=>!localChange||confirm('저장하지 않은 계정 입력을 버리고 잠글까요?')
 };
}
