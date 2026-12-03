import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');

test('Only the homepage loads the pre-palette styles and graphic assets',()=>{
 const home=read('index.html');
 const assets=[...home.matchAll(/(?:href|src)="(home-before-palette-[^"?]+\.(?:css|js|mjs))/g)].map(m=>m[1]);
 assert.ok(assets.length>=20);
 assert.match(home,/href="home-before-palette-site-valorant-theme\.css\?v=3"/);
 assert.doesNotMatch(home,/palette=1/);
 const worker=read('sw-v6.js'), manifest=new Set(read('scripts/public-assets.txt').split(/\r?\n/));
 for(const asset of [...assets,'home-before-palette-aimroutine-arena.svg']){
  assert.ok(read(asset).length>0,asset);assert.ok(manifest.has(asset),asset);
  assert.ok(worker.includes('./'+asset),'offline asset: '+asset);
 }
 for(const path of readdirSync(root).filter(p=>p.endsWith('.html')&&p!=='index.html')){
  const html=read(path);
  assert.doesNotMatch(html,/home-before-palette-/);
  assert.match(html,/site-valorant-theme\.css\?v=3&amp;palette=1/,path);
 }
});
