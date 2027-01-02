import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('css/unify.css'),home=read('index.html');
function luminance(hex){
  const c=hex.match(/[0-9a-f]{2}/gi).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
test('two tool update links keep separate semantic colors and accessible normal text contrast',()=>{
  for(const [position,bg,ink] of [['first-of-type','#F4A340','#111111'],['last-of-type','#3567B8','#FFFFFF']]){
    const selector='.guide-shell #page-tools .tool-update-links a:'+position;
    const block=css.split(selector+' {')[1]?.split('}')[0];
    assert.ok(block,selector);assert.ok(block.includes('background:'+bg));assert.ok(block.includes('color:'+ink));
    assert.ok(block.includes('border-color:#111111'));assert.ok(block.includes('box-shadow:'));
    const a=luminance(bg),b=luminance(ink);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);
  }
});
test('tool update destinations, two columns and 44px controls remain in place',()=>{
  const links=home.match(/<nav class="tool-update-links"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...links.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(m=>m.slice(1)),[['./ota.html?v=dev','OTA 기록 ›'],['./patch-notes.html?v=dev','패치노트 ›']]);
  assert.match(css,/#page-tools \.tool-update-links \{[^}]*repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/\.tool-update-links a \{[^}]*min-height:44px/);
});
