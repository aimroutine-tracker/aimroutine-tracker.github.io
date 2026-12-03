import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Interior pages load only warm, coral and near-neutral stylesheet colors',()=>{
 const css=new Set();
 for(const path of readdirSync(new URL('../',import.meta.url)).filter(p=>p.endsWith('.html')&&p!=='index.html')){
  const html=read(path);
  for(const [,name] of html.matchAll(/<link[^>]*\brel="stylesheet"[^>]*\bhref="([^"?]+\.css)/gi))css.add(name);
 }
 assert.ok(css.size>=30);
 const failures=[];
 for(const name of css){
  const source=read(name).replace(/\/\*[\s\S]*?\*\//g,'');
  for(const hit of source.matchAll(/#([\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])|rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)){
   const [r,g,b]=hit[1]?(hit[1].length<5?[...hit[1].slice(0,3)].map(c=>parseInt(c+c,16)):hit[1].slice(0,6).match(/../g).map(c=>parseInt(c,16))):hit.slice(2,5).map(Number);
   const shift=Math.max(r,g,b)-Math.min(r,g,b);
   if(b>r+5||g>r+5||shift>28&&g-b>17&&g-b>shift*.45) failures.push(name+':'+hit[0]);
  }
 }
 assert.equal(failures.length,0,failures.slice(0,14).join(', '));
});
