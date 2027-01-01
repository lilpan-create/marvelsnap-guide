import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { displayValue } from '../js/cards.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url));
test('stat icons are separate small lossless transparent WebP assets',()=>{
  for(const name of ['energy','power']){
    const image=read('assets/icons/stat-'+name+'.webp');
    assert.ok(image.length<20000,name);
    assert.equal(image.toString('ascii',0,4),'RIFF');
    assert.equal(image.toString('ascii',8,16),'WEBPVP8L');
    assert.equal(image[20],0x2f);
    const header=image.readUInt32LE(21);
    assert.equal((header&0x3fff)+1,128);
    assert.equal(((header>>>14)&0x3fff)+1,128);
    assert.equal((header>>>28)&1,1,'transparent badge');
  }
});
test('stat icons keep versioned backgrounds and real numerical values',()=>{
  const css=read('css/cards.css').toString();
  const js=read('js/cards-page.js').toString();
  assert.match(css,/\.book-cost strong\s*\{\s*background-image:url\("\.\.\/assets\/icons\/stat-energy\.webp\?v=dev"\)/);
  assert.match(css,/\.book-power strong\s*\{\s*background-image:url\("\.\.\/assets\/icons\/stat-power\.webp\?v=dev"\)/);
  assert.match(css,/\.book-card \.book-stat strong\s*\{[\s\S]*?color:#fff;[\s\S]*?-webkit-text-stroke:1px #111/);
  assert.match(css,/:root \.book-page \.book-card \.book-power strong\s*\{[^}]*color:#111; -webkit-text-stroke:0;/);
  assert.match(css,/@media\(forced-colors:active\)\s*\{[\s\S]*?background-image:none; border:1px solid CanvasText; color:CanvasText;/);
  assert.match(js,/el\('strong','',displayValue\(value\)\)/);
  assert.match(js,/c\.type==='skill'\?el\('strong','book-skill-mark',TYPE_LABELS\.skill\):stat\('파워',c\.power,'book-power'\)/);
  for(const [value,expected] of [[0,'0'],[-8,'-8'],[22,'22'],[null,'']])assert.equal(displayValue(value),expected);
});
