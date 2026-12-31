import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {parseArt} from '../js/cards.js';
const root=new URL('../',import.meta.url),read=n=>JSON.parse(readFileSync(new URL(n,root),'utf8'));
const data=read('data/card-art.json'),art=parseArt(data),known=new Set(read('data/cards.json').cards.map(c=>c.id));
test('only the approved cards have a picture, each linked to its SnapComplete page',()=>{
  assert.deepEqual([...art.keys()].sort(),['Wasp','Yellowjacket']);
  assert.equal(art.size,Object.keys(data.cards).length);
  for(const id of art.keys())assert.ok(known.has(id));
});
test('every picture file is small and listed',()=>{
  const files=[...art.values()].map(v=>v.file);
  for(const f of files)assert.ok(statSync(new URL(f,root)).size<30_000,f);
  assert.deepEqual(readdirSync(new URL('assets/cards/',root)).map(f=>'assets/cards/'+f).sort(),files.sort());
});
test('a picture without a valid link or local file is dropped',()=>{
  const ok={file:'assets/cards/a.webp',page:'https://snapcomplete.com/cards/a'};
  assert.equal(parseArt({cards:{A:ok}}).size,1);
  assert.equal(parseArt({cards:{A:{...ok,page:''},B:{...ok,file:'https://snapcomplete.com/a.webp'},C:null}}).size,0);
  assert.equal(parseArt(null).size,0);
});
