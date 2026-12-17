import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATALOG,catalogArtwork,agentRole} from '../valorant-catalog-v1.mjs';
import {DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoProfile} from '../riot-demo-core-v1.mjs';
test('match metrics are weighted by totals, not averages of ratios',()=>{
 const rows=[{kills:17,deaths:19,head:12,body:26,leg:2,damage:2860,combat:4400,rounds:22,won:false},{kills:21,deaths:17,head:16,body:29,leg:3,damage:3358,combat:5290,rounds:23,won:true}],m=matchMetrics(rows);
 assert.equal(m.count,2);assert.equal(m.kd,38/36);
 assert.equal(m.hs,28*100/88);assert.equal(m.acs,9690/45);assert.equal(m.adr,6218/45);
 assert.equal(m.winRate,50);assert.equal(matchMetrics([]).hs,null);assert.equal(matchMetrics([]).kd,null);
});
test('filters and separate sharing choices are deterministic',()=>{
 assert.equal(filterMatches(DEMO_MATCHES,{map:'Abyss'}).length,5);
 assert.equal(filterMatches(DEMO_MATCHES,{map:'Abyss',agent:'Jett'}).length,0);
 assert.equal(matchGroups(DEMO_MATCHES,'map',6).length,0);
 assert.equal(demoProfile('Demo#AIM',true,false),null);
 assert.equal(demoProfile('Demo#AIM',false,true),null);
 assert.equal(demoProfile(' demo#aim ',true,true).id,'Demo#AIM');
 assert.equal(demoProfile('someone#real',true,true),null);
});
test('Riot demo is packaged and does not request credentials or network data',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const js=read('riot-demo-v1.mjs');
 assert.doesNotMatch(js,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|WebSocket)\s*[.(]/);
 assert.match(read('riot-integration.html'),/id="rd-link" disabled/);
 assert.match(read('scripts/public-assets.txt'),/riot-demo-v1\.mjs/);
});

test('complete ranked catalog is covered by fictional matches',()=>{
 assert.equal(CATALOG.map.length,7);assert.equal(CATALOG.agent.length,30);assert.equal(CATALOG.weapon.length,21);
 assert.equal(DEMO_MATCHES.length,30);
 for(const key of ['map','agent','weapon'])for(const name of CATALOG[key])assert.ok(filterMatches(DEMO_MATCHES,{[key]:name}).length>0,name);
 assert.ok(CATALOG.weapon.includes('Warden'));assert.ok(CATALOG.agent.includes('Hush'));
 assert.equal(catalogArtwork('weapon','Warden').file,'riot-weapon-warden-v2.webp');
 for(const key of ['agent','map','weapon'])for(const name of CATALOG[key])assert.ok(catalogArtwork(key,name));
});

test('all public pages use the same revised shared motion module',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 for(const p of ['404','account','changelog','index','presentation','privacy','product','progress','releases','riot-integration','terms','training','updates'])
  assert.match(read(p+'.html'),/site\.js\?v=10/);
 assert.match(read('site.js'),/prefers-reduced-motion: reduce/);
});

test('ranked map images are distinct local panoramic files, not tactical atlas crops',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url));
 const files=CATALOG.map.map(name=>{
  const image=catalogArtwork('map',name);
  assert.equal(image.file,'riot-map-'+name.toLowerCase()+'-banner-v2.webp');
  assert.equal(image.width,800);assert.equal(image.height,240);
  const data=read(image.file);assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
  assert.ok(read('scripts/public-assets.txt').toString().split(/\r?\n/).includes(image.file));
  return image.file;
 });
 assert.equal(new Set(files).size,7);
});

test('all main weapons have separate packaged transparent WebP assets',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url));
 const files=CATALOG.weapon.map(name=>{
  const art=catalogArtwork('weapon',name);
  assert.equal(art.file,'riot-weapon-'+name.toLowerCase().replaceAll(' ','-')+'-v2.webp');
  assert.equal(art.width,384);assert.equal(art.height,144);
  const bytes=read(art.file);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.ok(bytes.includes(Buffer.from('ALPH'))||bytes.includes(Buffer.from('VP8L')));
  assert.ok(read('scripts/public-assets.txt').toString().split(/\r?\n/).includes(art.file));
  return art.file;
 });
 assert.equal(new Set(files).size,21);
});

test('all agent portraits are individual transparent local assets with verified roles',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url));
 const files=CATALOG.agent.map(name=>{
  const art=catalogArtwork('agent',name);
  assert.equal(art.file,'riot-agent-'+name.toLowerCase().replaceAll('/','')+'-portrait-v2.webp');
  assert.equal(art.width,256);assert.equal(art.height,256);
  const bytes=read(art.file);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.ok(bytes.includes(Buffer.from('ALPH'))||bytes.includes(Buffer.from('VP8L')));
  assert.ok(read('scripts/public-assets.txt').toString().split(/\r?\n/).includes(art.file));
  assert.ok(['Controller','Initiator','Sentinel','Duelist'].includes(agentRole(name)));
  return art.file;
 });
 assert.equal(new Set(files).size,30);
 assert.equal(agentRole('Hush'),'Duelist');assert.equal(agentRole('Miks'),'Controller');assert.equal(agentRole('KAY/O'),'Initiator');
 assert.equal(agentRole('unknown'),null);assert.equal(catalogArtwork('agent','unknown'),null);
});
