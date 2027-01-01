import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Small DOM event fixture; this exercises the actual page module, not layout or Safari.
class Element {
  constructor(){this.value='';this.textContent='';this.children=[];this.handlers={};this.attributes={};this.disabled=false;this.hidden=false;this.checked=false;}
  addEventListener(k,fn){this.handlers[k]=fn;}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];}
  querySelector(){return this.button;}
  blur(){}
  reset(){}
  fire(k){return this.handlers[k]({preventDefault(){}});}
}
test('actual page authentication events show progress, reject invalid input, recover from failure and unlock only after valid response',async t=>{
  const original={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch};
  const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  const html=readFileSync(new URL('../deck-admin.html',import.meta.url),'utf8');
  assert.match(html,/<form id="unlock" novalidate>/);assert.match(html,/<p id="auth-status"[^>]+role="status"[^>]*>[^<]+<\/p>/);
  node('unlock').button=new Element();node('unlock').button.disabled=true;node('editor').hidden=true;node('locked-actions').hidden=true;
  globalThis.document={getElementById:node,createElement:()=>new Element()};
  globalThis.window={addEventListener(){}};window.top=window.self=window;
  const key='X'.repeat(40);let hits=0,respond;
  globalThis.fetch=async(url,options)=>{
    if(url.startsWith('./data/')){const name=url.split('/').at(-1).split('?')[0];return new Response(readFileSync(new URL('../data/'+name,import.meta.url),'utf8'));}
    if(url==='/api/deck-workflow')return Response.json({error:'덱 승인 시스템이 아직 활성화되지 않았습니다.',code:'WORKFLOW_DISABLED'},{status:503});
    hits++;assert.equal(options.headers.Authorization,'Bearer '+key);assert.ok(options.signal);return respond(options);
  };
  try{
    await import('../js/deck-admin-page.js');
    const form=node('unlock'),button=form.button,status=node('auth-status'),field=node('admin-key'),editor=node('editor');
    assert.equal(button.disabled,false);assert.match(status.textContent,/열쇠를 입력/);assert.equal(status.attributes['data-state'],'ready');
    await form.fire('submit');assert.match(status.textContent,/열쇠를 입력/);
    field.value='short';await form.fire('submit');assert.match(status.textContent,/32~128/);assert.equal(hits,0);assert.equal(status.attributes['data-state'],'error');assert.equal(field.attributes['aria-invalid'],'true');
    const tryResponse=async (response,pattern)=>{
      respond=async()=>response;field.value=key;await form.fire('submit');
      assert.match(status.textContent,pattern);assert.equal(button.disabled,false);assert.equal(editor.hidden,true);assert.equal(field.value,'');assert.equal(status.attributes['data-state'],'error');
    };
    await tryResponse(Response.json({error:'운영자 열쇠가 맞지 않습니다.'},{status:401}),/맞지 않습니다.*401/);
    await tryResponse(Response.json({error:'덱 관리 서버가 아직 설정되지 않았습니다.'},{status:503}),/설정되지 않았습니다.*503/);
    await tryResponse(new Response('<html>error</html>'),/응답 형식.*200/);
    await tryResponse(Response.json({}),/등록 목록 응답/);
    // The pending request times out, releases the button and preserves the locked state.
    t.mock.timers.enable({apis:['setTimeout']});
    respond=options=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('aborted'))));
    field.value=key;const pending=form.fire('submit');assert.match(status.textContent,/인증 확인 중/);assert.equal(button.disabled,true);assert.equal(form.attributes['aria-busy'],'true');assert.equal(status.attributes['data-state'],'loading');
    t.mock.timers.tick(10000);await pending;assert.match(status.textContent,/응답이 지연/);assert.equal(button.disabled,false);assert.equal(editor.hidden,true);
    t.mock.timers.reset();
    let complete;respond=()=>new Promise(resolve=>{complete=resolve;});field.value=key;const success=form.fire('submit');
    assert.match(status.textContent,/인증 확인 중/);assert.equal(button.disabled,true);
    await new Promise(setImmediate);complete(Response.json({records:[]}));await success;
    assert.equal(status.textContent,'인증 완료');assert.equal(status.attributes['data-state'],'success');assert.equal(editor.hidden,false);assert.equal(form.hidden,true);assert.equal(field.value,'');assert.equal(node('existing').children.length,267);
    await node('lock').fire('click');assert.equal(editor.hidden,true);assert.equal(form.hidden,false);assert.equal(status.textContent,'잠겼습니다.');assert.equal(status.attributes['data-state'],'ready');
  }finally{
    for(const [k,v] of Object.entries(original))if(v===undefined)delete globalThis[k];else globalThis[k]=v;
    t.mock.timers.reset();
  }
});
